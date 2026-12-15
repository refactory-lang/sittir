//! The native record writer: a native node's records, children before
//! parents, in a built arena, with the side record of each node's layout and
//! its print settings, and its trivia moved into the store of written sides.
//! A parsed tree's records are written by direct hydration (`hydrate`); this
//! writer writes built records from native nodes, as the record fuzz and the
//! render parity tests build them, in the form the engine's builders write:
//! one word a cell (`Cell::decode`).
//!
//! The derive writes each node type's `WriteCell` through these helpers.

use crate::heap::HeapBytes;
use super::{Address, ArenaError, ArenaChunks, BuiltWriter, Cell, CellWord, SideRecord, SideSlot, Sides};
use crate::layout::{NodeLayout, UnitSides};
use crate::record::HEADER_WORDS;
use crate::slot::{ChangedEdges, NodeCoordinate, SlotValue};
use crate::trivia::{NodeTrivia, TriviaEntry, TriviaText};
use crate::trivia_store::{CompactEntry, Place, Site, TriviaStore};
use crate::trivia_table::TriviaSide;
use crate::types::{ItemIndex, KindId};
use crate::verbatim::VerbatimNode;

/// What a built record's link to an untouched parsed node finds.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Linked {
    /// The node's record in its tree's arena: the one its first read wrote,
    /// written now when it had none.
    Record(Address),
    /// A parsed leaf, which has no record: its text, which the built record
    /// copies.
    Leaf(String),
}

/// The link a built write resolves an untouched parsed node by.
pub type Link<'a> = dyn FnMut(&NodeCoordinate) -> Result<Linked, ArenaError> + 'a;

/// Where a record writer writes: a built arena, the store its trivia moves
/// into, and the link it resolves an untouched parsed node by.
pub struct RecordSink<'a, T> {
    writer: BuiltWriter<'a>,
    store: &'a TriviaStore<T>,
    link: &'a mut Link<'a>,
    /// The cell a trivia value is written as (`WriteCell` of the trivia
    /// type), by which its side is kept (`kept`).
    trivia: fn(&T, &mut RecordSink<'_, T>) -> Result<CellWord, ArenaError>,
    /// Whether a record's cells are being written, so a record written now
    /// is a child, whose changed edges are its holder's cell's.
    nested: bool,
    /// The sides of the leaf whose cell was written last, which its holder
    /// keeps at the leaf's site (`keep_leaf_site`).
    leaf: Option<LeafSides<T>>,
    /// The sides of the leaves the record being written holds, by slot and
    /// item, kept at their sites once it has its address.
    leaves: Vec<(String, ItemIndex, LeafSides<T>)>,
}

/// The sides a leaf brings to its site in its holder's record.
enum LeafSides<T> {
    /// A built leaf's trivia, each side kept as the store keeps one
    /// (`RecordSink::kept`).
    Written(NodeTrivia<T>),
    /// A read's leaf's sides, as the store keeps them (`kept_sides`),
    /// held once more for the site (`keep_sides`); `record` names the read's
    /// record when the leaf is its own node, whose sides are the record's.
    Copied { record: Option<Address>, sides: Vec<(TriviaSide, Vec<CompactEntry>)> },
}

impl<'a, T: Clone + HeapBytes> RecordSink<'a, T> {
    /// A built write's sink into `chunks`, its trivia kept in `store`.
    pub fn built(chunks: &'a mut ArenaChunks, store: &'a TriviaStore<T>, link: &'a mut Link<'a>) -> Self
    where
        T: WriteCell<T>,
    {
        Self { writer: BuiltWriter::new(chunks), store, link, trivia: <T as WriteCell<T>>::write_cell, nested: false, leaf: None, leaves: Vec::new() }
    }

    /// `entries` as the engine's store keeps them (`CompactEntry`): a built
    /// record by its kind and address, a coordinate naming a node a read
    /// left a record of as that record, and a value by the cell it is
    /// written as, which the side holds as a holder holds its child's: a
    /// unit as a layout member, a leaf's `TextRef` as text and a record as
    /// a record.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for a coordinate naming no read's record,
    /// before any entry is written, and for a value written as a cell of any
    /// other form; else what writing a value refuses. A refused side writes
    /// none: the counts its values' cells took are given back.
    pub fn kept(&mut self, entries: &[TriviaEntry<T>]) -> Result<Vec<CompactEntry>, ArenaError> {
        if entries.iter().any(|entry| matches!(entry, TriviaEntry::Value(SlotValue::Coord(coordinate)) if self.read_record(coordinate).is_none())) {
            return Err(ArenaError::Unwritable("a coordinate in a side naming no record a read left"));
        }
        let nested = std::mem::replace(&mut self.nested, true);
        let mut kept = Vec::with_capacity(entries.len());
        let written = entries.iter().try_for_each(|entry| {
            kept.push(self.kept_entry(entry)?);
            Ok(())
        });
        self.nested = nested;
        written
            .inspect_err(|_| {
                let _first_refusal_answered = self.writer.chunks_mut().release_cells(written_by(entries, &kept));
            })
            .map(|()| kept)
    }

    fn kept_entry(&mut self, entry: &TriviaEntry<T>) -> Result<CompactEntry, ArenaError> {
        let value = match entry {
            TriviaEntry::Record(record) => return Ok(CompactEntry::Record { kind: record.record.kind, at: record.record.at }),
            TriviaEntry::Value(SlotValue::Node(value)) => value,
            TriviaEntry::Value(SlotValue::Coord(coordinate)) => return self.read_record(coordinate).ok_or(ArenaError::Unwritable("a coordinate in a side naming no record a read left")),
        };
        let write = self.trivia;
        let cell = write(value, self)?;
        CompactEntry::of_cell(cell, &self.writer)
    }

    /// The record a read left of the node `coordinate` names by its own
    /// record, as an entry; none for a node it names by a site in its
    /// holder's record, or by no record.
    fn read_record(&self, coordinate: &NodeCoordinate) -> Option<CompactEntry> {
        let kind = coordinate.kind?;
        let at = Address(coordinate.name()?.as_record()?);
        super::ArenaRead::read_entry(&self.writer, at).then_some(CompactEntry::Record { kind, at })
    }

    /// Moves a built record's trivia, its units' and its leaves' into the
    /// store, at the record's place and at each unit's and leaf's site, by
    /// the slot's site, each side kept as the store keeps it (`kept`), a
    /// read's leaf's held once more, and the record's rows written once
    /// (`write_kept_sides_in`). Refused, gives back the counts its sides took
    /// (`give_back_sides`).
    fn keep_sides(&mut self, at: Address, trivia: Option<&NodeTrivia<T>>, units: &[(u32, ItemIndex, &UnitSides<T>)], mut leaves: Vec<(u32, ItemIndex, LeafSides<T>)>) -> Result<(), ArenaError> {
        let mut sides = Vec::new();
        let written = written_sides(at, trivia, units, &leaves).try_for_each(|(place, trivia)| self.kept_sides(place, trivia, &mut sides));
        let kept = written.and_then(|()| self.hold_copied(at, &mut leaves, &mut sides)).and_then(|()| if sides.is_empty() { Ok(()) } else { self.store.write_kept_sides_in(self.writer.chunks_mut(), at, &sides) });
        kept.inspect_err(|_| {
            let _first_refusal_answered = self.give_back_sides(written_sides(at, trivia, units, &leaves).map(|(_, trivia)| trivia), &sides);
        })
    }

    /// Each side of a read's leaf in `leaves`, held once more for its site
    /// in the record at `at`, added to `sides`.
    fn hold_copied(&mut self, at: Address, leaves: &mut [(u32, ItemIndex, LeafSides<T>)], sides: &mut Vec<(Place, TriviaSide, Vec<CompactEntry>)>) -> Result<(), ArenaError> {
        for (word, item, leaf) in leaves {
            if let LeafSides::Copied { sides: copied, .. } = leaf {
                for (side, mut kept) in std::mem::take(copied) {
                    for index in 0..kept.len() {
                        kept[index] = self.place_side_entry(kept[index]).inspect_err(|_| {
                            let _first_refusal_answered = self.writer.chunks_mut().release_cells(kept[..index].iter().filter_map(|entry| entry.at()));
                        })?;
                    }
                    sides.push((Place::site(Site { holder: at, word: *word, item: *item }), side, kept));
                }
            }
        }
        Ok(())
    }

    /// A leaf brings a copy of its observed sides. A single captured
    /// spelling can travel independently, preserving its grammar wrapper.
    /// Explicit record attachments still use the store's ordinary holds.
    fn place_side_entry(&mut self, entry: CompactEntry) -> Result<CompactEntry, ArenaError> {
        use super::ArenaRead;
        let arena = self.writer.chunks_mut();
        match entry {
            CompactEntry::Layout { .. } => Ok(entry),
            CompactEntry::Text { at, kind } => {
                let text = arena.text_ref_at(at)?;
                Ok(CompactEntry::Text { kind, at: arena.placed_text_ref(kind, text)? })
            }
            CompactEntry::Record { at, kind } => {
                let Some((text, changed)) = side_capture(arena, kind, at)? else {
                    arena.hold(at)?;
                    return Ok(entry);
                };
                let held = arena.placed_text_ref(text.kind(), text)?;
                let record = CellWord::of(held, changed).and_then(|cell| self.writer.record(&[super::header(kind, 0), 0, cell.0], false));
                record.map(|at| CompactEntry::Record { at, kind }).inspect_err(|_| {
                    let _first_refusal_answered = self.writer.chunks_mut().release_cells([held]);
                })
            }
        }
    }

    /// Gives back what a refused `keep_sides` took a count of for `sides`:
    /// the cells `kept` wrote for the values of each side of the trivia
    /// `written` gives, side by side (`written_by`), then each entry of a
    /// read's leaf's side it held (`hold_copied`).
    fn give_back_sides<'t>(&mut self, written: impl Iterator<Item = &'t NodeTrivia<T>>, sides: &[(Place, TriviaSide, Vec<CompactEntry>)]) -> Result<(), ArenaError>
    where
        T: 't,
    {
        let mut kept = sides.iter().map(|(_, _, kept)| kept.as_slice());
        let mut taken = Vec::new();
        for entries in written.flat_map(|trivia| trivia_sides(trivia).into_iter().filter_map(|(_, entries)| entries)) {
            let Some(side) = kept.next() else { break };
            taken.extend(written_by(entries, side));
        }
        taken.extend(kept.flatten().filter_map(|entry| entry.at()));
        self.writer.chunks_mut().release_cells(taken)
    }

    /// Each side `trivia` gives the node at `place`, kept as the store
    /// keeps it (`kept`), added to `sides`.
    fn kept_sides(&mut self, place: Place, trivia: &NodeTrivia<T>, sides: &mut Vec<(Place, TriviaSide, Vec<CompactEntry>)>) -> Result<(), ArenaError> {
        for (side, entries) in trivia_sides(trivia) {
            if let Some(entries) = entries {
                sides.push((place, side, self.kept(entries)?));
            }
        }
        Ok(())
    }
}

/// The sides of `trivia`, each with the side it is, in the order a write
/// keeps them.
fn trivia_sides<T>(trivia: &NodeTrivia<T>) -> [(TriviaSide, Option<&Vec<TriviaEntry<T>>>); 3] {
    [(TriviaSide::Leading, trivia.leading.as_ref()), (TriviaSide::Trailing, trivia.trailing.as_ref()), (TriviaSide::Inner, trivia.inner.as_ref())]
}

/// The trivia of the built record at `at`, its units' and its built
/// leaves', each with its node's place, in the order `keep_sides` keeps
/// them.
fn written_sides<'t, T>(at: Address, trivia: Option<&'t NodeTrivia<T>>, units: &'t [(u32, ItemIndex, &'t UnitSides<T>)], leaves: &'t [(u32, ItemIndex, LeafSides<T>)]) -> impl Iterator<Item = (Place, &'t NodeTrivia<T>)> + 't {
    let site = move |word, item| Place::site(Site { holder: at, word, item });
    trivia.map(|trivia| (Place::record(at), trivia)).into_iter().chain(units.iter().map(move |&(word, item, unit)| (site(word, item), &unit.trivia))).chain(leaves.iter().filter_map(move |(word, item, leaf)| match leaf {
        LeafSides::Written(trivia) => Some((site(*word, *item), trivia)),
        LeafSides::Copied { .. } => None,
    }))
}

/// The addresses of the entries of `kept`, the side `entries` as
/// `RecordSink::kept` keeps it, whose count writing a value took.
fn written_by<'k, T>(entries: &'k [TriviaEntry<T>], kept: &'k [CompactEntry]) -> impl Iterator<Item = Address> + 'k {
    entries.iter().zip(kept).filter(|(entry, _)| matches!(entry, TriviaEntry::Value(SlotValue::Node(_)))).filter_map(|(_, kept)| kept.at())
}

/// A node's layout field, and the trivia its layout holds: the trivia type
/// a node's record writer writes with.
pub trait LayoutField {
    type Trivia;
    fn layout(&self) -> Option<&NodeLayout<Self::Trivia>>;
}

impl<T> LayoutField for Option<Box<NodeLayout<T>>> {
    type Trivia = T;
    fn layout(&self) -> Option<&NodeLayout<T>> {
        self.as_deref()
    }
}

/// A value a record holds in a cell of its holder's record.
pub trait WriteCell<T> {
    /// The built cell naming this value, writing first the entries it needs.
    ///
    /// # Errors
    ///
    /// What the arena refuses, or `ArenaError::Unwritable` for a value no
    /// record of the sink holds.
    fn write_cell(&self, sink: &mut RecordSink<'_, T>) -> Result<CellWord, ArenaError>;
}

impl<T, C: WriteCell<T>> WriteCell<T> for Option<C> {
    fn write_cell(&self, sink: &mut RecordSink<'_, T>) -> Result<CellWord, ArenaError> {
        self.as_ref().map_or(Ok(CellWord(0)), |value| value.write_cell(sink))
    }
}

impl<T, C: WriteCell<T> + ?Sized> WriteCell<T> for Box<C> {
    fn write_cell(&self, sink: &mut RecordSink<'_, T>) -> Result<CellWord, ArenaError> {
        (**self).write_cell(sink)
    }
}

impl<T: Clone + HeapBytes, C: WriteCell<T>, const ADJACENT: bool> WriteCell<T> for SlotValue<C, ADJACENT> {
    fn write_cell(&self, sink: &mut RecordSink<'_, T>) -> Result<CellWord, ArenaError> {
        match self {
            SlotValue::Coord(coord) => coordinate_cell(sink, coord),
            SlotValue::Node(node) => node.write_cell(sink),
        }
    }
}

/// Bare text is a captured string's cell, a `TextRef` of the blank kind. An
/// `ERROR` node keeps its kind, as a built leaf.
impl<T: Clone + HeapBytes> WriteCell<T> for VerbatimNode {
    fn write_cell(&self, sink: &mut RecordSink<'_, T>) -> Result<CellWord, ArenaError> {
        CellWord::of(sink.writer.text_ref(self.kind, &self.text)?, ChangedEdges::default())
    }
}

/// Detached trivia text is a `TextRef` of its kind, as a verbatim node is:
/// its snapshot span and its adjacency are not kept.
impl<T: Clone + HeapBytes> WriteCell<T> for TriviaText {
    fn write_cell(&self, sink: &mut RecordSink<'_, T>) -> Result<CellWord, ArenaError> {
        CellWord::of(sink.writer.text_ref(self.kind, &self.text)?, ChangedEdges::default())
    }
}

/// Only the parse's coordinates may be dropped from this record. Any
/// additional layout, site, side or child needs its original representation.
pub(super) fn side_capture(arena: &ArenaChunks, kind: KindId, at: Address) -> Result<Option<(super::TextRef, ChangedEdges)>, ArenaError> {
    use super::side::field;
    use super::ArenaRead;
    const METADATA: u32 = field::AT | field::PARENT | field::NODE | field::DEPTH | field::RUN | field::READ | field::SOURCE;
    if kind == KindId::ERROR || !arena.read_entry(at) {
        return Ok(None);
    }
    let (header, side, _) = super::header_side_mask(arena, at)?;
    if header != super::header(kind, 0) || (side != Address::NONE && arena.word(side)? & !METADATA != 0) {
        return Ok(None);
    }
    capture_text(arena, kind, at)
}

pub(super) fn capture_text(arena: &ArenaChunks, kind: KindId, at: Address) -> Result<Option<(super::TextRef, ChangedEdges)>, ArenaError> {
    use super::ArenaRead;
    let Some(shape) = (arena.shape)(kind) else { return Ok(None) };
    let [cell] = shape.cells else { return Ok(None) };
    if shape.words != HEADER_WORDS + 1 || cell.word != HEADER_WORDS || cell.run {
        return Ok(None);
    }
    let words = arena.words(at, shape.words)?;
    match Cell::decode(CellWord(words[cell.word as usize]), arena)? {
        Cell::Leaf { text, changed, .. } => Ok(Some((arena.text_ref_at(text)?, changed))),
        Cell::Text { text } => Ok(Some((arena.text_ref_at(text)?, ChangedEdges::default()))),
        _ => Ok(None),
    }
}

/// The cell of an untouched node a coordinate names, with the edges whose
/// neighbour the holder changed: its record itself when a read left it in
/// the arena the sink writes, of its record's kind; else, for a node with no
/// record of its own that the coordinate names past the call, the `TextRef`
/// of its cell, its sides copied to its site in its holder (`read_text_ref`).
///
/// # Errors
///
/// `ArenaError::Unwritable` for a coordinate with no stamped kind, one
/// naming a node of a tree, and a parsed leaf the link resolves, which only
/// a builder places; else what `read_text_ref` refuses.
pub fn coordinate_cell<T: Clone + HeapBytes>(sink: &mut RecordSink<'_, T>, coord: &NodeCoordinate) -> Result<CellWord, ArenaError> {
    let kind = coord.kind.ok_or(ArenaError::Unwritable("a coordinate with no stamped kind"))?;
    let changed = coord.changed();
    if let Some(name) = coord.name() {
        let holder = Address(name.address());
        let read = super::ArenaRead::read_entry(sink.writer.chunks_mut(), holder);
        if read && (name.site().is_some() || super::ArenaRead::header_kind(sink.writer.chunks_mut(), holder)? != kind) {
            return CellWord::of(read_text_ref(sink, kind, name, coord.span)?, changed);
        }
        if sink.writer.hold_read(holder)? {
            return CellWord::of(holder, changed);
        }
        if name.site().is_some() {
            return Err(ArenaError::Unwritable("a site of a record no read left"));
        }
    }
    match (sink.link)(coord)? {
        Linked::Record(record) if sink.writer.hold_read(record)? => CellWord::of(record, changed),
        Linked::Record(_) => Err(ArenaError::Unwritable("a node of a tree in a built record: a built record names only nodes whose records outlive their tree")),
        Linked::Leaf(_) => Err(ArenaError::Unwritable("a parsed leaf in a built record, which only a builder places")),
    }
}

/// The leaf at `name`'s site, or its record's own node when the site is
/// absent. Its built cell holds a whole spelling of the requested kind,
/// independent of the read's source and descriptor chunks. The sides the leaf
/// holds, its record's own for its record's own node, are kept for its
/// holder to copy to its site (`keep_leaf_site`).
///
/// # Errors
///
/// `ArenaError::Unwritable` for a name with no site whose record names no
/// own node at one, and for a site whose cell names no `TextRef`; under
/// `read-debug-checks`, for a `span` the holder's cell does not give; else
/// what reading the holder's cell, its side record or the leaf's sides, or
/// writing a `TextRef`, refuses.
fn read_text_ref<T: Clone>(sink: &mut RecordSink<'_, T>, kind: KindId, name: crate::types::NodeId, span: crate::types::Span) -> Result<Address, ArenaError> {
    let chunks: &ArenaChunks = sink.writer.chunks_mut();
    let holder = Address(name.address());
    let own = super::side::SideFacts::at_site_at(chunks, super::borrowed::side_of(chunks, holder)?)?.map(|site| [site.word, site.item]);
    let [word, item] = name.site().or(own).ok_or(ArenaError::Unwritable("a read's record named at a kind not its own, which names no own node at a site"))?;
    let site = crate::types::NodeId::leaf(holder.0, word, item);
    let text = super::cell::site_text_ref(chunks, site)?.ok_or(ArenaError::Unwritable("a read's node at a site whose cell names no text"))?;
    let held = super::ArenaRead::text_ref_at(chunks, text)?;
    if crate::read::DEBUG_READ_CHECKS && super::cell::text_span(held) != Some(span) {
        return Err(ArenaError::Unwritable("a placed leaf whose span is not its holder's cell's"));
    }
    let place = if own == Some([word, item]) { Place::record(holder) } else { Place::Node(site) };
    let copied = sink.store.kept_sides(place, chunks)?;
    let text = sink.writer.chunks_mut().placed_text_ref(kind, held)?;
    sink.leaf = (!copied.is_empty()).then_some(LeafSides::Copied { record: (own == Some([word, item])).then_some(holder), sides: copied });
    Ok(text)
}

/// Whether a built leaf's layout holds nothing its cell and its site cannot
/// keep: nothing past its trivia, its changed edges and a snapshot's span. A
/// built leaf keeps no span: its gaps render from the options, as a
/// builder's leaf's do.
fn bare_leaf<T>(layout: &NodeLayout<T>) -> bool {
    layout.edges.is_none()
        && layout.sides.is_none()
        && layout.units.is_empty()
        && layout.slots.is_empty()
        && layout.captures.is_empty()
        && layout.unit_rows.is_empty()
}

/// The cell of a built leaf of `kind` holding `text`: its `TextRef` and its
/// changed edges; its trivia goes to its holder, which keeps it at the
/// leaf's site (`keep_leaf_site`).
///
/// # Errors
///
/// `ArenaError::Unwritable` for a leaf read from a tree, or one with a layout
/// fact its cell and its site cannot hold; else what the arena refuses.
pub fn leaf_cell<T: Clone + HeapBytes>(sink: &mut RecordSink<'_, T>, kind: KindId, text: &str, layout: Option<&NodeLayout<T>>) -> Result<CellWord, ArenaError> {
    let (changed, trivia) = match layout {
        None => (ChangedEdges::default(), None),
        Some(layout) if layout.at.is_some() => return Err(ArenaError::Unwritable("a node read from a tree in a built record")),
        Some(layout) if bare_leaf(layout) => (layout.changed, layout.trivia.clone()),
        Some(_) => return Err(ArenaError::Unwritable("a built leaf's layout past its trivia and changed edges")),
    };
    let at = sink.writer.text_ref(kind, text)?;
    sink.leaf = trivia.map(LeafSides::Written);
    CellWord::of(at, changed)
}

/// Writes a node's record and answers the cell its holder names it by: its
/// header, then the cells `cells` writes into its `words` words, its built
/// width, which also adds the node's print settings to its side record.
/// `slot_site` gives the site, a word and an item, of a slot's item by its
/// wire key: a flag's word and bit for its one item. A record written
/// as a child is held by its holder's cell; a root, by the cell answered.
///
/// The edges whose neighbour a holder changed are a fact of the holder's
/// site: a record written as a child leaves them out of its side record and
/// the answered cell holds them; a record written as a root, with no holder,
/// keeps them in its side record. The node's trivia and its units' move into
/// the store of written sides, keyed by its record.
///
/// # Errors
///
/// `ArenaError::Unwritable` for a node read from a tree;
/// `ArenaError::UnknownSlot` for a layout entry naming a slot with no
/// stamped word; else what `cells` or the arena refuses. A refused write
/// gives back the counts its cells took (`release_cells_of`), and once its
/// record is placed, releases the record.
pub fn write_record<T: Clone + HeapBytes>(
    sink: &mut RecordSink<'_, T>,
    kind: KindId,
    words: u32,
    layout: Option<&NodeLayout<T>>,
    slot_site: impl Fn(&str, u32) -> Option<(u32, u32)>,
    cells: impl FnOnce(&mut RecordSink<'_, T>, &mut [u32], &mut SideRecord) -> Result<(), ArenaError>,
) -> Result<CellWord, ArenaError> {
    if words < HEADER_WORDS {
        return Err(ArenaError::Malformed { what: "record width", word: words });
    }
    if layout.is_some_and(|layout| layout.at.is_some()) {
        return Err(ArenaError::Unwritable("a node read from a tree in a built record"));
    }
    let mut side = SideRecord::of(layout, &slot_site)?;
    let site_changed = if sink.nested { std::mem::take(&mut side.changed) } else { ChangedEdges::default() };
    let units = layout
        .map_or(&[][..], |layout| layout.units.as_slice())
        .iter()
        .map(|unit| slot_site(&unit.slot, unit.item.0).map(|(word, item)| (word, ItemIndex(item), unit)).ok_or_else(|| ArenaError::UnknownSlot(unit.slot.as_str().into())))
        .collect::<Result<Vec<_>, _>>()?;
    let mut record = vec![0; words as usize];
    record[0] = super::header(kind, 0);
    let nested = std::mem::replace(&mut sink.nested, true);
    let outer_leaves = std::mem::take(&mut sink.leaves);
    let written = cells(sink, &mut record, &mut side);
    let leaves = std::mem::replace(&mut sink.leaves, outer_leaves);
    sink.nested = nested;
    let placed = written.and_then(|()| {
        let rebuilt_from = side.sides.and_then(super::side::Sides::name).and_then(crate::types::NodeId::as_record).map(Address);
        let leaves = leaves
            .into_iter()
            .filter(|(_, _, trivia)| !matches!(trivia, LeafSides::Copied { record: Some(record), .. } if Some(*record) == rebuilt_from))
            .map(|(slot, item, trivia)| slot_site(&slot, item.0).map(|(word, item)| (word, ItemIndex(item), trivia)).ok_or_else(|| ArenaError::UnknownSlot(slot.into_boxed_str())))
            .collect::<Result<Vec<_>, _>>()?;
        if !side.is_empty() {
            record[1] = side.write(&mut |words| sink.writer.place(words, 1))?.0;
        }
        Ok((sink.writer.record(&record, !nested)?, leaves))
    });
    let (at, leaves) = placed.inspect_err(|_| {
        let _first_refusal_answered = sink.writer.chunks_mut().release_cells_of(kind, &record);
    })?;
    CellWord::of(at, site_changed).and_then(|cell| sink.keep_sides(at, layout.and_then(|layout| layout.trivia.as_ref()), &units, leaves).map(|()| cell)).inspect_err(|_| {
        let _first_refusal_answered = sink.writer.chunks_mut().release(super::count::Held::Record(at), !nested);
    })
}

/// Writes the cell of the value a single slot holds, the slot `slot` of the
/// node whose layout is `layout` (`keep_leaf_site`).
///
/// # Errors
///
/// What the value's `write_cell` refuses.
pub fn write_slot<T: Clone + HeapBytes, C: WriteCell<T>>(sink: &mut RecordSink<'_, T>, value: &C, slot: &str) -> Result<CellWord, ArenaError> {
    let cell = value.write_cell(sink)?;
    keep_leaf_site(sink, slot, ItemIndex(0));
    Ok(cell)
}

/// Writes the list slot `slot`'s items as a run of one-word cells, after the
/// entries they need, and answers the list's cell (`keep_leaf_site`).
///
/// # Errors
///
/// `ArenaError::LeafItemPastNames` for a leaf, built or a read's, past the
/// items a node's name gives, where it has no site; else what an item's
/// `write_cell` or the arena refuses. A refused list gives back the counts
/// its items' cells took (`release_cells`).
pub fn write_list<'i, T: Clone + HeapBytes, C: WriteCell<T> + 'i>(sink: &mut RecordSink<'_, T>, items: impl IntoIterator<Item = &'i C>, slot: &str) -> Result<CellWord, ArenaError> {
    let items = items.into_iter();
    let mut cells = Vec::with_capacity(items.size_hint().0);
    let written = items.enumerate().try_for_each(|(item, value)| {
        cells.push(value.write_cell(sink)?.0);
        keep_leaf_site(sink, slot, ItemIndex(u32::try_from(item).map_err(|_| ArenaError::Full)?));
        Ok(())
    });
    let run = written.and_then(|()| {
        for (item, &cell) in (crate::types::NodeId::SITE_ITEMS..).zip(cells.get(crate::types::NodeId::SITE_ITEMS as usize..).unwrap_or_default()) {
            if matches!(Cell::decode(CellWord(cell), &sink.writer)?, Cell::Leaf { .. }) {
                return Err(ArenaError::LeafItemPastNames { item });
            }
        }
        sink.writer.run(&cells)
    });
    run.inspect_err(|_| {
        let _first_refusal_answered = sink.writer.chunks_mut().release_cells(cells.iter().map(|&cell| CellWord(cell).address()));
    })
}

/// Keeps the sides of the leaf just written, the value at `item` of the
/// slot `slot`, for its holder to keep at this site.
fn keep_leaf_site<T: Clone + HeapBytes>(sink: &mut RecordSink<'_, T>, slot: &str, item: ItemIndex) {
    if let Some(sides) = sink.leaf.take() {
        sink.leaves.push((slot.to_owned(), item, sides));
    }
}

/// A captured interior string's cell: a `TextRef` of the blank kind.
///
/// # Errors
///
/// What the arena refuses.
pub fn captured_cell<T: Clone + HeapBytes>(sink: &mut RecordSink<'_, T>, text: &str) -> Result<CellWord, ArenaError> {
    CellWord::of(sink.writer.text_ref(KindId::BLANK, text)?, ChangedEdges::default())
}

impl SideRecord {
    /// The side record of a node's layout. `slot_site` gives the site of
    /// the list slot a layout entry names by its wire key, its word the
    /// entry's; the
    /// writer adds the node's print settings after (`slot_mut`).
    ///
    /// # Errors
    ///
    /// `ArenaError::UnknownSlot` for a layout entry whose slot has no stamped
    /// cell in the node's record.
    pub fn of<T>(layout: Option<&NodeLayout<T>>, slot_site: impl Fn(&str, u32) -> Option<(u32, u32)>) -> Result<SideRecord, ArenaError> {
        let Some(layout) = layout else { return Ok(SideRecord::default()) };
        let slots = layout
            .slots
            .iter()
            .map(|slot| {
                let (word, _) = slot_site(&slot.slot, 0).ok_or_else(|| ArenaError::UnknownSlot(slot.slot.as_str().into()))?;
                Ok(SideSlot { word, before: slot.before, after: slot.after, separator: slot.separator, space_before: None, space_after: None })
            })
            .collect::<Result<_, ArenaError>>()?;
        Ok(SideRecord {
            at: None,
            edges: layout.edges,
            span: layout.span,
            sides: layout.sides.as_ref().map(|from| from.name().map_or(Sides { tree: from.tree, index: from.index, end: from.end, span: from.span }, |name| Sides::named(name, from.span))),
            changed: layout.changed,
            delimiter: None,
            separator_kind: None,
            flanks: layout.flanks,
            slots,
            ..SideRecord::default()
        })
    }

    /// The entry of the slot at `word`, added when the record has none.
    pub fn slot_mut(&mut self, word: u32) -> &mut SideSlot {
        super::entry_by_word(&mut self.slots, word, |slot| slot.word, || SideSlot { word, ..SideSlot::default() })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::{ArenaRead, Cell, ListCell};
    use crate::layout::SlotLayout;
    use crate::options::{EdgeArm, Edges};
    use crate::trivia::{TriviaEntry, TriviaText};
    use crate::types::{NodeIndex, Span, TreeId};

    fn coordinate(index: u32, end: u32) -> NodeCoordinate {
        NodeCoordinate { tree: TreeId(3), index: NodeIndex(index), end: NodeIndex(end), span: Span { start: 4, end: 9 }, kind: Some(KindId(5)), edges: None, carried: None }
    }

    fn layout() -> NodeLayout<TriviaText> {
        NodeLayout {
            trivia: None,
            edges: Some(Edges { before: Some(EdgeArm { arm: KindId(2), strength: None }), after: None }),
            at: Some(coordinate(6, 11)),
            span: None,
            flanks: crate::layout_kinds::Flanks::default(),
            sides: Some(coordinate(1, 2)),
            changed: ChangedEdges { leading: false, trailing: true },
            units: Vec::new(),
            slots: vec![SlotLayout { slot: "_items".to_owned(), before: Some(KindId(7)), after: None, separator: Some(KindId(8)) }],
            captures: Vec::new(),
            unit_rows: Vec::new(),
        }
    }

    #[test]
    fn a_layout_s_facts_land_in_its_side_record_by_stamped_word() {
        let record = SideRecord::of(Some(&layout()), |key, item| (key == "_items").then_some((4, item))).expect("every slot is stamped");
        assert_eq!(record.at, None);
        assert_eq!(record.edges, layout().edges);
        assert_eq!(record.sides, Some(Sides { tree: TreeId(3), index: NodeIndex(1), end: NodeIndex(2), span: Span { start: 4, end: 9 } }));
        assert_eq!(record.changed, ChangedEdges { leading: false, trailing: true });
        assert_eq!(
            record.slots,
            vec![SideSlot { word: 4, before: Some(KindId(7)), after: None, separator: Some(KindId(8)), space_before: None, space_after: None }]
        );
        assert!(SideRecord::of::<TriviaText>(None, |_, _| None).expect("no layout").is_empty());
    }

    #[test]
    fn a_layout_slot_with_no_stamped_cell_is_refused_by_name() {
        assert_eq!(SideRecord::of(Some(&layout()), |_, _| None), Err(ArenaError::UnknownSlot("_items".into())));
    }

    #[test]
    fn a_setting_joins_its_slot_s_entry_or_adds_one() {
        let mut record = SideRecord::of(Some(&layout()), |_, item| Some((4, item))).expect("stamped");
        record.slot_mut(4).space_after = Some(KindId(1));
        record.slot_mut(6).space_before = Some(KindId::BLANK);
        let words: Vec<_> = record.slots.iter().map(|slot| (slot.word, slot.before, slot.space_before, slot.space_after)).collect();
        assert_eq!(words, vec![(4, Some(KindId(7)), None, Some(KindId(1))), (6, None, Some(KindId::BLANK), None)]);
    }

    const TREE: TreeId = TreeId(3);
    const NAME: KindId = KindId(5);
    const PAIR: KindId = KindId(6);

    type Layout = Option<Box<NodeLayout<TriviaText>>>;

    fn chunks() -> ArenaChunks {
        ArenaChunks::new(pair_shape)
    }

    fn decode(chunks: &ArenaChunks, cell: CellWord) -> Cell {
        Cell::decode(cell, chunks).expect("a cell the writer writes")
    }

    /// A leaf, written as the derive writes a text node's cell.
    struct Name {
        layout: Layout,
        text: String,
    }

    impl WriteCell<TriviaText> for Name {
        fn write_cell(&self, sink: &mut RecordSink<'_, TriviaText>) -> Result<CellWord, ArenaError> {
            leaf_cell(sink, NAME, &self.text, self.layout.as_deref())
        }
    }

    /// A node with a presence bit at word 2 bit 0, a child slot at parsed
    /// word 3 built at word 3, a list slot at parsed word 6 built at word 4,
    /// and a spacing setting of the list, written as the derive writes a
    /// struct's record.
    struct Pair {
        layout: Layout,
        open: bool,
        left: SlotValue<Name>,
        items: Vec<SlotValue<Name>>,
        items_space: Option<KindId>,
    }

    impl WriteCell<TriviaText> for Pair {
        fn write_cell(&self, sink: &mut RecordSink<'_, TriviaText>) -> Result<CellWord, ArenaError> {
            let slot_site = |key: &str, item: u32| match key {
                "_left" => Some((3, item)),
                "_items" => Some((6, item)),
                _ => None,
            };
            write_record(sink, PAIR, 5, self.layout.as_deref(), slot_site, |sink, words, side| {
                words[2] |= u32::from(self.open);
                words[3] = write_slot(sink, &self.left, "_left")?.0;
                words[4] = write_list(sink, &self.items, "_items")?.0;
                if let Some(space) = self.items_space {
                    side.slot_mut(6).space_after = Some(space);
                }
                Ok(())
            })
        }
    }

    fn at(index: u32, end: u32) -> NodeCoordinate {
        NodeCoordinate { kind: Some(NAME), ..NodeCoordinate::new(TREE, NodeIndex(index), NodeIndex(end), Span { start: index * 10, end: index * 10 + 3 }) }
    }

    fn read_at(index: u32, end: u32) -> Box<NodeLayout<TriviaText>> {
        Box::new(NodeLayout { at: Some(at(index, end)), ..NodeLayout::default() })
    }

    fn name(text: &str, layout: Layout) -> SlotValue<Name> {
        SlotValue::Node(Name { layout, text: text.to_owned() })
    }

    fn pair(layout: Layout, left: SlotValue<Name>, items: Vec<SlotValue<Name>>) -> Pair {
        Pair { layout, open: true, left, items, items_space: None }
    }

    fn entry(text: &str) -> TriviaEntry<TriviaText> {
        TriviaEntry::new(SlotValue::Node(TriviaText { kind: KindId(1), text: text.to_owned(), span: None, before: None, after: None }))
    }

    /// A pair's record: its header's kind and side record, its presence word,
    /// its child cell and its list's item cells.
    fn pair_record(chunks: &ArenaChunks, cell: CellWord) -> (KindId, SideRecord, u32, Cell, Vec<Cell>) {
        let held = decode(chunks, cell);
        let Cell::Child { at, .. } = held else { panic!("a pair is a child cell, not {held:?}") };
        let words = chunks.words(at, 5).expect("its words").to_vec();
        let side = if words[1] == 0 { SideRecord::default() } else { SideRecord::read(chunks, Address(words[1])).expect("its side record") };
        let items = ListCell::of_word(CellWord(words[4]), chunks).expect("a list").cells(chunks).expect("its run").map(|item| decode(chunks, item)).collect();
        (chunks.header_kind(at).expect("a kind"), side, words[2], decode(chunks, CellWord(words[3])), items)
    }

    /// A read's record of `PAIR` whose cell at word 3 names a leaf of `NAME`
    /// over bytes 70 to 73 of its source, the row of its run describing that
    /// cell; answers the leaf's name.
    fn read_pair(chunks: &mut ArenaChunks) -> crate::types::NodeId {
        use crate::arena::RecordSpace;
        let facts = crate::arena::side::NodeFacts { kind: NAME, field: None, alias: None, named: true, extra: false, missing: false, holds_error: false, abuts_next: false };
        let source = chunks.intern(&format!("{}abc{}", " ".repeat(70), " ".repeat(17))).expect("a source");
        let mut read = crate::arena::ParsedWriter::new(chunks);
        read.open_read(source, true).expect("a read");
        let text = read.read_text_ref(NAME, Span { start: 70, end: 73 }).expect("its TextRef");
        let row = crate::arena::side::RunEntry::Row { facts, span: Span { start: 70, end: 73 }, inner: 0, site: Some(crate::arena::site::CellSite { word: 3, item: 0 }) };
        let side = SideRecord { at: Some(read.slice(KindId::BLANK, Span { start: 0, end: 90 }).expect("its span")), run: vec![row], ..SideRecord::default() }
            .write(&mut |words| read.push(words))
            .expect("a side record");
        let cell = CellWord::of(text, ChangedEdges::default()).expect("a cell").0;
        let holder = read.push(&[crate::arena::header(PAIR, 0), side.0, 0, cell, 0]).expect("a read's record");
        crate::types::NodeId::leaf(holder.0, 3, 0)
    }

    fn unlinked(_: &NodeCoordinate) -> Result<Linked, ArenaError> {
        panic!("no coordinate is linked here")
    }

    #[test]
    fn a_built_sink_writes_a_child_as_a_child_cell_with_its_sides() {
        let trivia = Some(NodeTrivia { leading: Some(vec![entry("// child")]), trailing: None, inner: None });
        let child = pair(Some(Box::new(NodeLayout { trivia, ..NodeLayout::default() })), name("a", None), Vec::new());
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let cell = write_record(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), KindId(7), 3, None, |_, item| Some((2, item)), |sink, words, _| {
            words[2] = write_slot(sink, &child, "_child")?.0;
            Ok(())
        })
        .expect("a parent");
        let Cell::Child { at, .. } = decode(&chunks, cell) else { panic!("a parent") };
        let held = decode(&chunks, CellWord(chunks.words(at, 3).expect("its words")[2]));
        let Cell::Child { at: child, .. } = held else { panic!("a child cell, not {held:?}") };
        assert!(child < at, "the child is its own record, written before its holder");
        assert_eq!(store.side(Place::record(child), TriviaSide::Leading, &chunks).expect("read"), Some(vec![entry("// child")]));
    }

    /// An envelope: its content built at word 2, read from the same row.
    struct Envelope {
        layout: Layout,
        content: SlotValue<Pair>,
    }

    impl WriteCell<TriviaText> for Envelope {
        fn write_cell(&self, sink: &mut RecordSink<'_, TriviaText>) -> Result<CellWord, ArenaError> {
            write_record(sink, KindId(8), 3, self.layout.as_deref(), |_, _| None, |sink, words, _| {
                words[2] = self.content.write_cell(sink)?.0;
                Ok(())
            })
        }
    }

    #[test]
    fn a_built_write_moves_its_trivia_and_units_into_the_store() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let trivia = Some(NodeTrivia { leading: Some(vec![entry("// a")]), trailing: None, inner: None });
        let unit = UnitSides { slot: "_items".to_owned(), item: ItemIndex(1), trivia: NodeTrivia { leading: None, trailing: Some(Vec::new()), inner: None } };
        let layout = Some(Box::new(NodeLayout { trivia, units: vec![unit], ..NodeLayout::default() }));
        let leaf = Some(Box::new(NodeLayout { trivia: Some(NodeTrivia { leading: None, trailing: Some(vec![entry("// x")]), inner: None }), ..NodeLayout::default() }));
        let node = Pair { items_space: Some(KindId(2)), ..pair(layout, name("x", leaf), Vec::new()) };
        let cell = node.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)).expect("written");
        let Cell::Child { at: record, .. } = decode(&chunks, cell) else { panic!("a record") };
        assert_eq!(store.side(Place::record(record), TriviaSide::Leading, &chunks).expect("read"), Some(vec![entry("// a")]));
        assert_eq!(store.side(Place::record(record), TriviaSide::Trailing, &chunks).expect("read"), None, "a side no write set stays unwritten");
        assert_eq!(store.side(Place::site(Site { holder: record, word: 6, item: ItemIndex(1) }), TriviaSide::Trailing, &chunks).expect("read"), Some(Vec::new()));
        let (kind, side, open, left, items) = pair_record(&chunks, cell);
        assert_eq!((kind, open), (PAIR, 1));
        assert_eq!(side.slots, vec![SideSlot { word: 6, space_after: Some(KindId(2)), ..SideSlot::default() }], "the setting is in its slot's entry");
        let Cell::Leaf { kind: NAME, text, .. } = left else { panic!("a built leaf, not {left:?}") };
        assert_eq!(chunks.resolve_text(text), Ok("x".as_bytes()));
        assert_eq!(store.side(Place::site(Site { holder: record, word: 3, item: ItemIndex(0) }), TriviaSide::Trailing, &chunks).expect("read"), Some(vec![entry("// x")]), "a leaf has no record: its sides are kept at its site");
        assert_eq!(items, Vec::<Cell>::new());
    }

    #[test]
    fn a_kept_side_takes_the_room_of_its_entries() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let kept = RecordSink::built(&mut chunks, &store, &mut unlinked).kept(&[entry("// a")]).expect("kept");
        assert_eq!(kept.capacity(), 1);
    }

    #[test]
    fn a_built_unit_of_an_unstamped_slot_is_refused_before_any_side_is_kept() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let trivia = Some(NodeTrivia { leading: Some(vec![entry("// a")]), trailing: None, inner: None });
        let unit = UnitSides { slot: "_gone".to_owned(), item: ItemIndex(0), trivia: NodeTrivia::default() };
        let node = pair(Some(Box::new(NodeLayout { trivia, units: vec![unit], ..NodeLayout::default() })), name("x", None), Vec::new());
        assert_eq!(node.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)), Err(ArenaError::UnknownSlot("_gone".into())));
        assert_eq!(chunks.reads, None, "no row was placed");
    }

    #[test]
    fn a_built_record_interns_a_read_leaf_with_no_side_and_refuses_a_node_of_a_tree() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let of_tree = Address::new(0, 1).expect("an address");
        let mut link = |coord: &NodeCoordinate| Ok(if coord.index == NodeIndex(5) { Linked::Record(of_tree) } else { Linked::Leaf("y".to_owned()) });
        let changed = ChangedEdges { leading: true, trailing: false };
        let moved = |index| at(index, index + 1).with_changed(changed);
        let name = read_pair(&mut chunks);
        let node = pair(None, SlotValue::Coord(moved(7).named(Some(name))), Vec::new());
        let cell = node.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut link)).expect("written");
        let (_, _, _, left, _) = pair_record(&chunks, cell);
        let own = crate::arena::cell::site_text_ref(&chunks, name).expect("the read's cell").expect("a leaf's TextRef");
        let Cell::Leaf { kind: NAME, text, changed: edges } = left else { panic!("a leaf, got {left:?}") };
        assert_eq!(edges, changed);
        assert_ne!(text.chunk(), own.chunk());
        assert_eq!(chunks.resolve_text(text), chunks.resolve_text(own));
        assert_eq!(chunks.text_ref_at(text).expect("its TextRef").words(), 2);
        for refused in [pair(None, SlotValue::Coord(moved(5)), Vec::new()), pair(None, SlotValue::Coord(moved(7).named(Some(name))), vec![SlotValue::Coord(moved(6))])] {
            assert!(matches!(refused.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut link)), Err(ArenaError::Unwritable(_))));
        }
    }

    #[test]
    fn a_link_to_a_node_no_read_left_is_refused_and_takes_no_count() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let built = pair(None, name("x", None), Vec::new()).write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)).expect("a built record");
        let Cell::Child { at: holder, .. } = decode(&chunks, built) else { panic!("a record") };
        let before = chunks.count_of(holder).expect("a count");
        let node = pair(None, SlotValue::Coord(at(7, 8).named(Some(crate::types::NodeId::leaf(holder.0, 3, 0)))), Vec::new());
        assert!(matches!(node.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)), Err(ArenaError::Unwritable(_))));
        assert_eq!(chunks.count_of(holder), Ok(before));
    }

    /// A pair's shape, as a release walks its record: its child cell at
    /// word 3 and its list cell at word 4, word 2 its presence word.
    fn pair_shape(kind: KindId) -> Option<crate::arena::RecordShape> {
        use crate::arena::{CellShape, RecordShape};
        const CELLS: &[CellShape] = &[CellShape { word: 3, run: false, key: "_left", ..CellShape::BARE }, CellShape { word: 4, run: true, key: "_items", ..CellShape::BARE }];
        (kind == PAIR).then_some(RecordShape { words: 5, cells: CELLS, ..RecordShape::BARE })
    }

    #[test]
    fn a_refused_write_gives_back_the_counts_its_cells_took_before_the_refusal() {
        let (mut chunks, store) = (ArenaChunks::new(pair_shape), TriviaStore::default());
        let leaf = read_pair(&mut chunks);
        let holder = Address(leaf.address());
        let text = crate::arena::cell::site_text_ref(&chunks, leaf).expect("the read's cell").expect("a leaf's TextRef");
        let counts = |chunks: &mut ArenaChunks| (chunks.text_count(text.chunk()), chunks.count_of(holder));
        let before = counts(&mut chunks);
        let placed = || SlotValue::Coord(at(7, 8).named(Some(leaf)));
        let held = || SlotValue::Coord(NodeCoordinate { kind: Some(PAIR), ..at(7, 8) }.named(Some(crate::types::NodeId::record(holder.0))));
        let unstamped = || SlotValue::Coord(NodeCoordinate { kind: None, ..at(6, 7) });
        let unkept = Some(Box::new(NodeLayout { trivia: Some(NodeTrivia { leading: Some(vec![TriviaEntry::new(SlotValue::Coord(at(1, 2)))]), trailing: None, inner: None }), ..NodeLayout::default() }));
        for (case, refused) in [
            ("a leaf placed in a slot", pair(None, placed(), vec![unstamped()])),
            ("a leaf placed in a list", pair(None, name("x", None), vec![placed(), unstamped()])),
            ("a read's record held in a slot", pair(None, held(), vec![unstamped()])),
            ("a record whose side is refused once it is placed", pair(unkept, placed(), Vec::new())),
        ] {
            assert!(matches!(refused.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)), Err(ArenaError::Unwritable(_))), "{case}");
            assert_eq!(counts(&mut chunks), before, "{case}");
        }
    }

    #[test]
    fn a_refused_write_gives_back_the_counts_its_sides_took_before_the_refusal() {
        let (mut chunks, store) = (ArenaChunks::new(pair_shape), TriviaStore::default());
        let holder = read_own_leaf(&mut chunks, &store);
        let read = crate::arena::cell::site_text_ref(&chunks, crate::types::NodeId::leaf(holder.0, 3, 0)).expect("the read's cell").expect("a leaf's TextRef").chunk();
        let built = chunks.built_text_ref(KindId(1), "// a").expect("a built TextRef").chunk();
        let counts = |chunks: &mut ArenaChunks| (chunks.text_count(read), chunks.text_count(built), chunks.count_of(holder));
        let before = counts(&mut chunks);
        let sides = |trivia| Some(Box::new(NodeLayout { trivia: Some(trivia), ..NodeLayout::default() }));
        let unread = NodeTrivia { leading: Some(vec![TriviaEntry::new(SlotValue::Coord(at(1, 2)))]), trailing: None, inner: None };
        let own = SlotValue::Coord(NodeCoordinate { kind: Some(NAME), ..at(7, 8) }.named(Some(crate::types::NodeId::record(holder.0))));
        let leading = |entries: &[&str]| NodeTrivia { leading: Some(entries.iter().map(|text| entry(text)).collect()), trailing: None, inner: None };
        let inner = NodeTrivia { inner: Some(vec![entry("// i")]), ..leading(&["// a"]) };
        let written: fn(&TriviaText, &mut RecordSink<'_, TriviaText>) -> Result<CellWord, ArenaError> = <TriviaText as WriteCell<TriviaText>>::write_cell;
        let full: fn(&TriviaText, &mut RecordSink<'_, TriviaText>) -> Result<CellWord, ArenaError> = |value, sink| if value.text == "// full" { Err(ArenaError::Full) } else { <TriviaText as WriteCell<TriviaText>>::write_cell(value, sink) };
        for (case, refused, trivia) in [
            ("a read's leaf's sides held for its site, then a leaf's inner side", pair(None, own, vec![name("y", sides(inner))]), written),
            ("a side written for the record, then one naming no read's record", pair(sides(leading(&["// a"])), name("x", None), vec![name("y", sides(unread))]), written),
            ("a side whose second value's write is refused", pair(sides(leading(&["// a", "// full"])), name("x", None), Vec::new()), full),
        ] {
            let mut link = unlinked;
            let mut sink = RecordSink::built(&mut chunks, &store, &mut link);
            sink.trivia = trivia;
            assert!(matches!(refused.write_cell(&mut sink), Err(ArenaError::Unwritable(_) | ArenaError::Full)), "{case}");
            assert_eq!(counts(&mut chunks), before, "{case}");
        }
    }

    #[test]
    #[cfg(feature = "read-debug-checks")]
    fn a_placed_leaf_whose_span_is_not_its_holder_s_is_refused_under_read_debug_checks() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let name = read_pair(&mut chunks);
        let held = pair(None, SlotValue::Coord(at(7, 8).named(Some(name))), Vec::new());
        assert!(held.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)).is_ok());
        let moved = pair(None, SlotValue::Coord(at(6, 8).named(Some(name))), Vec::new());
        assert!(matches!(moved.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)), Err(ArenaError::Unwritable(_))));
    }

    #[test]
    fn a_child_s_changed_edges_are_its_holder_s_cell_s_and_a_root_keeps_its_own() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let changed = |leading, trailing| ChangedEdges { leading, trailing };
        let moved = |edges| Some(Box::new(NodeLayout { changed: edges, ..NodeLayout::default() }));
        let content = pair(moved(changed(true, false)), name("x", moved(changed(false, true))), Vec::new());
        let envelope = Envelope { layout: moved(changed(true, true)), content: SlotValue::Node(content) };
        let root = envelope.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)).expect("written");
        let Cell::Child { at, changed: held, .. } = decode(&chunks, root) else { panic!("a record") };
        assert_eq!(held, ChangedEdges::default(), "a root has no holder's cell to hold them");
        let words = chunks.words(at, 3).expect("its words").to_vec();
        assert_eq!(SideRecord::read(&chunks, Address(words[1])).expect("its side record").changed, changed(true, true), "a root keeps its own");
        let inner = CellWord(words[2]);
        let Cell::Child { changed: held, .. } = decode(&chunks, inner) else { panic!("a record") };
        assert_eq!(held, changed(true, false), "a child's are its holder's cell's");
        let (_, side, _, left, _) = pair_record(&chunks, inner);
        assert_eq!(side.changed, ChangedEdges::default(), "and never its own record's");
        let Cell::Leaf { changed: held, .. } = left else { panic!("a built leaf, not {left:?}") };
        assert_eq!(held, changed(false, true), "a leaf's are its holder's cell's too");
    }

    #[test]
    fn a_built_leaf_keeps_no_snapshot_span_and_refuses_its_edges() {
        let span = crate::points::PointSpan { start: crate::points::Point::ZERO, end: crate::points::Point { row: 0, column: 1 } };
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let snapshot = Some(Box::new(NodeLayout { span: Some(span), ..NodeLayout::default() }));
        let cell = pair(None, name("x", snapshot), Vec::new()).write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)).expect("written");
        let (_, _, _, left, _) = pair_record(&chunks, cell);
        assert!(matches!(left, Cell::Leaf { kind: NAME, changed, .. } if changed == ChangedEdges::default()), "{left:?}");
        let edged = Some(Box::new(NodeLayout { edges: Some(Edges::default()), ..NodeLayout::default() }));
        let refused = pair(None, name("x", edged), Vec::new()).write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked));
        assert_eq!(refused, Err(ArenaError::Unwritable("a built leaf's layout past its trivia and changed edges")));
    }

    #[test]
    fn a_built_write_refuses_a_node_read_from_a_tree() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let node = pair(Some(read_at(1, 2)), name("x", None), Vec::new());
        assert_eq!(node.write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)), Err(ArenaError::Unwritable("a node read from a tree in a built record")));
    }

    #[test]
    fn verbatim_text_is_a_captured_string_and_an_error_keeps_its_kind() {
        let (mut chunks, store) = (chunks(), TriviaStore::<TriviaText>::new());
        let mut link = unlinked;
        let (bare, error) = {
            let mut sink = RecordSink::built(&mut chunks, &store, &mut link);
            let bare = VerbatimNode { text: "a b".to_owned(), kind: KindId::BLANK }.write_cell(&mut sink).expect("written");
            (bare, VerbatimNode { text: "@@".to_owned(), kind: KindId::ERROR }.write_cell(&mut sink).expect("written"))
        };
        let Cell::Text { text } = decode(&chunks, bare) else { panic!("captured text") };
        assert_eq!(chunks.resolve_text(text), Ok("a b".as_bytes()));
        let Cell::Leaf { kind: KindId::ERROR, text, changed } = decode(&chunks, error) else { panic!("an ERROR leaf") };
        assert_eq!((chunks.resolve_text(text), changed), (Ok("@@".as_bytes()), ChangedEdges::default()));
    }

    #[test]
    fn a_placed_leafs_captured_comment_is_independent_of_its_read() {
        use crate::arena::{count::Held, CellShape, ParsedWriter, RecordShape, RecordSpace};
        const COMMENT: KindId = KindId(10);
        const CELLS: &[CellShape] = &[CellShape { word: 2, key: "_content", ..CellShape::BARE }];
        let mut arena = ArenaChunks::new(|kind| (kind == COMMENT).then_some(RecordShape { words: 3, cells: CELLS, ..RecordShape::BARE }));
        let store = TriviaStore::<TriviaText>::new();
        let source = arena.read_source("/*λ*/").expect("a private source");
        let mut writer = ParsedWriter::new(&mut arena);
        let read = writer.open_read(source, true).expect("the read");
        let text = writer.read_text_ref(NAME, Span { start: 2, end: 4 }).expect("the interior");
        let raw = CellWord::of(text, ChangedEdges::default()).expect("a leaf");
        let at = writer.push(&[crate::arena::header(COMMENT, 0), 0, raw.0]).expect("a comment");
        writer.chunks_mut().hold(read).expect("a read holder");
        writer.finish(source, None).expect("a finished read");
        let mut link = unlinked;
        let mut sink = RecordSink::built(&mut arena, &store, &mut link);
        let kept = sink.place_side_entry(CompactEntry::Record { kind: COMMENT, at }).expect("the destination site");
        let CompactEntry::Record { at: copy, kind: COMMENT } = kept else { panic!("the wrapper must survive") };
        assert_ne!(copy, at);
        arena.release(Held::Side(read), false).expect("release the source");
        assert!(arena.freed(source.chunk()));
        let cell = CellWord(arena.words(copy, 3).expect("a placed comment")[2]);
        let Cell::Leaf { text, kind: NAME, .. } = decode(&arena, cell) else { panic!("the interior must keep its kind") };
        assert_eq!(arena.resolve_text(text), Ok("λ".as_bytes()));
        arena.release(Held::Record(copy), false).expect("release the placed comment");
        assert!(arena.freed(text.chunk()));
    }

    #[test]
    fn a_read_s_leaf_past_the_items_a_node_name_gives_is_refused() {
        let (mut chunks, store) = (chunks(), TriviaStore::<TriviaText>::new());
        let limit = crate::types::NodeId::SITE_ITEMS;
        let name = read_pair(&mut chunks);
        let mut items: Vec<SlotValue<Name>> = (0..limit).map(|_| SlotValue::Coord(at(7, 8).named(Some(name)))).collect();
        assert!(write_list(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), &items, "_items").is_ok(), "its last item is named");
        items.push(SlotValue::Coord(at(7, 8).named(Some(name))));
        assert_eq!(write_list(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), &items, "_items"), Err(ArenaError::LeafItemPastNames { item: limit }));
    }

    #[test]
    fn a_read_s_leaf_placed_at_another_kind_is_a_whole_spelling_of_that_kind() {
        const OTHER: KindId = KindId(9);
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let name = read_pair(&mut chunks);
        let retyped = NodeCoordinate { kind: Some(OTHER), ..at(7, 8) }.named(Some(name));
        let cell = pair(None, SlotValue::Coord(retyped), Vec::new()).write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)).expect("written");
        let (_, _, _, left, _) = pair_record(&chunks, cell);
        let Cell::Leaf { kind: OTHER, text, .. } = left else { panic!("a leaf of the placed kind, not {left:?}") };
        let own = crate::arena::cell::site_text_ref(&chunks, name).expect("the read's cell").expect("a leaf's TextRef");
        let (placed, read) = (chunks.text_ref_at(text).expect("its TextRef"), chunks.text_ref_at(own).expect("the read's TextRef"));
        assert!(matches!(placed, crate::arena::TextRef::Whole { kind: OTHER, .. }));
        assert_ne!(placed.entry(), read.entry());
        assert_eq!(chunks.text_of(placed), chunks.text_of(read));
    }

    /// A read's record of `PAIR` whose own node is the leaf of `NAME` its
    /// cell at word 3 names, over bytes 70 to 73 of its source, whose
    /// leading side holds `// own`; answers the record.
    fn read_own_leaf(chunks: &mut ArenaChunks, store: &TriviaStore<TriviaText>) -> Address {
        use crate::arena::RecordSpace;
        let source = chunks.intern(&format!("{}abc{}", " ".repeat(70), " ".repeat(17))).expect("a source");
        let mut read = crate::arena::ParsedWriter::new(chunks);
        read.open_read(source, true).expect("a read");
        let text = read.read_text_ref(NAME, Span { start: 70, end: 73 }).expect("its TextRef");
        let side = SideRecord { at: Some(read.slice(KindId::BLANK, Span { start: 70, end: 73 }).expect("its span")), at_site: Some(crate::arena::site::CellSite { word: 3, item: 0 }), ..SideRecord::default() }
            .write(&mut |words| read.push(words))
            .expect("a side record");
        let cell = CellWord::of(text, ChangedEdges::default()).expect("a cell").0;
        let holder = read.push(&[crate::arena::header(PAIR, 0), side.0, 0, cell]).expect("a read's record");
        let kept = RecordSink::built(read.chunks_mut(), store, &mut unlinked).kept(&[entry("// own")]).expect("kept");
        store.write_read_sides(&mut read, vec![(crate::arena::NodeSite::Record(holder), TriviaSide::Leading, kept)]).expect("its own side");
        holder
    }

    #[test]
    fn a_record_s_own_leaf_placed_at_its_kind_keeps_its_spelling_and_the_record_s_sides() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let holder = read_own_leaf(&mut chunks, &store);
        let own = NodeCoordinate { kind: Some(NAME), ..at(7, 8) }.named(Some(crate::types::NodeId::record(holder.0)));
        let cell = pair(None, SlotValue::Coord(own), Vec::new()).write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)).expect("written");
        let (_, _, _, left, _) = pair_record(&chunks, cell);
        let content = crate::arena::cell::site_text_ref(&chunks, crate::types::NodeId::leaf(holder.0, 3, 0)).expect("the read's cell").expect("a leaf's TextRef");
        let Cell::Leaf { kind: NAME, text, .. } = left else { panic!("a leaf, got {left:?}") };
        assert_ne!(text.chunk(), content.chunk());
        assert_eq!(chunks.resolve_text(text), Ok(b"abc".as_slice()));
        let Cell::Child { at: built, .. } = decode(&chunks, cell) else { panic!("a record") };
        assert_eq!(store.side(Place::site(Site { holder: built, word: 3, item: ItemIndex(0) }), TriviaSide::Leading, &chunks).expect("read"), Some(vec![entry("// own")]));
    }

    #[test]
    fn a_record_s_own_leaf_placed_into_a_rebuild_of_the_record_holds_no_sides_of_its_own() {
        let (mut chunks, store) = (chunks(), TriviaStore::default());
        let holder = read_own_leaf(&mut chunks, &store);
        let record = Some(crate::types::NodeId::record(holder.0));
        let own = NodeCoordinate { kind: Some(NAME), ..at(7, 8) }.named(record);
        let rebuilt = Box::new(NodeLayout { sides: Some(NodeCoordinate { kind: Some(PAIR), ..at(7, 8) }.named(record)), ..NodeLayout::default() });
        let cell = pair(Some(rebuilt), SlotValue::Coord(own), Vec::new()).write_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked)).expect("written");
        let Cell::Child { at: built, .. } = decode(&chunks, cell) else { panic!("a record") };
        assert_eq!(store.side(Place::site(Site { holder: built, word: 3, item: ItemIndex(0) }), TriviaSide::Leading, &chunks).expect("read"), None);
    }

    #[test]
    fn a_built_list_is_refused_at_a_leaf_past_the_items_a_node_name_gives_and_takes_text_there() {
        let (mut chunks, store) = (chunks(), TriviaStore::<TriviaText>::new());
        let limit = crate::types::NodeId::SITE_ITEMS;
        let mut items: Vec<SlotValue<Name>> = (0..limit).map(|_| name("a", None)).collect();
        let list = write_list(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), &items, "_items").expect("its last item is named");
        assert_eq!(ListCell::of_word(list, &chunks).expect("a list").cells(&chunks).expect("its run").count(), limit as usize);
        let text: Vec<VerbatimNode> = (0..=limit).map(|_| VerbatimNode { text: "a".to_owned(), kind: KindId::BLANK }).collect();
        assert!(write_list(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), &text, "_items").is_ok(), "text has no node name");
        items.push(name("a", None));
        assert_eq!(write_list(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), &items, "_items"), Err(ArenaError::LeafItemPastNames { item: limit }));
    }

    #[test]
    fn an_empty_list_has_no_run() {
        let (mut chunks, store) = (chunks(), TriviaStore::<TriviaText>::new());
        let none: [SlotValue<Name>; 0] = [];
        let list = write_list(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), &none, "_items").expect("written");
        assert_eq!(list, CellWord(0));
        assert_eq!(ListCell::of_word(list, &chunks), Ok(ListCell::EMPTY));
    }
}
