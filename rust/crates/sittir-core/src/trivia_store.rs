//! The sides of the nodes of an engine's built arena, built or read, keyed
//! by the node and the side: rows of compact entries (`CompactEntry`) in the
//! arena's chunks, in a side record of rows the record's header names
//! (`RowFields`). A node a read left has the sides its parse placed; a
//! builder writes a built node's.
//!
//! Setting or replacing a side never edits a node's cells. A record that
//! shares a child with another names it by the same cell, and the child's
//! sides at its site are each holder's own row.

#[cfg(feature = "arena")]
use std::sync::{Arc, PoisonError, RwLock};

#[cfg(feature = "arena")]
use crate::arena::{Address, ArenaError, ArenaRead};
#[cfg(feature = "arena")]
use crate::trivia::TriviaEntry;
#[cfg(feature = "arena")]
use crate::trivia_table::TriviaSide;
#[cfg(feature = "arena")]
use crate::types::KindId;

/// What a write of entries to the inner side of a unit or a leaf, which has
/// no record and no inside, is refused with.
#[cfg(feature = "arena")]
const NO_INSIDE: &str = "an inner side on a node with no record, which has no inside";
#[cfg(feature = "arena")]
const READ_SIDE: &str = "a side of a read's node, which an edit gives a record of its own";

/// Where a node's sides are kept.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Place {
    /// A node of the built arena, built or read, by its name: a record, or
    /// a unit or leaf at its site in its holder's record, so a holder's
    /// sides and those of the nodes it keeps at its sites are one range.
    #[cfg(feature = "arena")]
    Node(crate::types::NodeId),
    /// The lone built leaf a render roots at, which has no holder and so
    /// no id: its sides are the ones the render is given.
    #[cfg(feature = "arena")]
    RootLeaf,
}

#[cfg(feature = "arena")]
impl Place {
    /// The record at `at`.
    #[must_use]
    pub const fn record(at: crate::arena::Address) -> Place {
        Place::Node(crate::types::NodeId::record(at.0))
    }

    /// The unit or leaf at `site` in its holder's record.
    #[must_use]
    pub const fn site(site: Site<crate::arena::Address>) -> Place {
        Place::Node(crate::types::NodeId::leaf(site.holder.0, site.word, site.item.0))
    }

    /// The record whose sides this place keeps; none for a node with no
    /// record of its own, a tree's node and the root leaf.
    #[must_use]
    pub const fn as_record(self) -> Option<crate::arena::Address> {
        match self {
            Place::Node(id) => match id.as_record() {
                Some(at) => Some(crate::arena::Address(at)),
                None => None,
            },
            Place::RootLeaf => None,
        }
    }
}

/// A position in a holder: the holder, the slot's stamped word and the
/// item in that slot, 0 for a slot holding one value. A built unit's place
/// is its site in a built record; a fact a holder writes about the child it
/// holds there is keyed by its site in any holder's place.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Site<H> {
    pub holder: H,
    pub word: u32,
    pub item: crate::types::ItemIndex,
}

/// One entry of a side as the engine's store keeps it, in order, in 8
/// bytes: a built record, a read's among them, by its kind and address; a
/// layout member by its kind, as it carries nothing else; and an entry that
/// holds text by its kind and the `TextRef` naming the text, of its kind or
/// the blank kind. A side holds a count of each `TextRef` it names and of
/// each record a value of it was written as.
#[cfg(feature = "arena")]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CompactEntry {
    Record { kind: KindId, at: Address },
    Layout { kind: KindId },
    Text { kind: KindId, at: Address },
}

#[cfg(feature = "arena")]
impl CompactEntry {
    /// The entry of the built arena it names, a record or a `TextRef`;
    /// none for a layout member.
    #[must_use]
    pub fn at(self) -> Option<Address> {
        match self {
            Self::Record { at, .. } | Self::Text { at, .. } => Some(at),
            Self::Layout { .. } => None,
        }
    }

    /// The entry the built cell `cell` names in `arena`, whose kind fields
    /// take `bits` bits: a record by its kind and address, a unit as a
    /// layout member, a leaf's or captured text's `TextRef` as text.
    ///
    /// # Errors
    ///
    /// What decoding the cell refuses, and `ArenaError::Unwritable` for a
    /// cell of any other form.
    pub fn of_cell(cell: crate::arena::CellWord, arena: &dyn ArenaRead) -> Result<CompactEntry, ArenaError> {
        use crate::arena::Cell;
        match Cell::decode(cell, arena)? {
            Cell::Unit { kind } if kind != KindId::BLANK => Ok(CompactEntry::Layout { kind }),
            Cell::Child { kind, at, .. } => Ok(CompactEntry::Record { kind, at }),
            Cell::Leaf { kind, .. } => Ok(CompactEntry::Text { kind, at: cell.address() }),
            Cell::Text { .. } => Ok(CompactEntry::Text { kind: KindId::BLANK, at: cell.address() }),
            _ => Err(ArenaError::Unwritable("a trivia value written as no record, layout member or text")),
        }
    }

    /// The built cell naming the entry (`of_cell`).
    ///
    /// # Errors
    ///
    /// What making the cell refuses.
    pub fn cell(self) -> Result<crate::arena::CellWord, ArenaError> {
        match self {
            Self::Record { at, .. } | Self::Text { at, .. } => crate::arena::CellWord::of(at, crate::slot::ChangedEdges::default()),
            Self::Layout { kind } => crate::arena::CellWord::unit(kind),
        }
    }
}

/// The text of the `TextRef` of `kind` at `at` in `arena`, whose kind
/// fields take `bits` bits.
#[cfg(feature = "arena")]
fn leaf_text(arena: &dyn ArenaRead, at: Address, kind: KindId) -> Result<&[u8], ArenaError> {
    use crate::arena::{Cell, CellWord};
    match Cell::decode(CellWord::of(at, crate::slot::ChangedEdges::default())?, arena)? {
        Cell::Leaf { kind: found, text, .. } if found == kind => arena.resolve_text(text),
        Cell::Text { text } if kind == KindId::BLANK => arena.resolve_text(text),
        _ => Err(ArenaError::Malformed { what: "trivia text entry", word: at.0 }),
    }
}

/// One engine's sides of built nodes. Every handle cloned from it shares
/// them: the engine holds one, and each tree it parses another.
///
/// A built record's sides, and those of the units and leaves at its sites,
/// are rows in the built arena's chunks, in a side record of rows its
/// header names (`RowFields`), released with the record. The store keeps the
/// sides of the lone leaf a render roots at (`Place::RootLeaf`).
#[derive(Debug)]
pub struct TriviaStore<T> {
    /// The leading, trailing and inner sides of the lone leaf a render
    /// roots at (`root_leaf`).
    #[cfg(feature = "arena")]
    root: Option<Box<[Option<Vec<CompactEntry>>; 3]>>,
    /// The chunks of the arena the engine's builders write, which a record
    /// entry this store answers renders from.
    #[cfg(feature = "arena")]
    built: Arc<RwLock<crate::arena::ArenaChunks>>,
    /// How the grammar lays a record of each kind out, the one the built
    /// arena takes, by which a holder's cells tell what its sites hold.
    #[cfg(feature = "arena")]
    shape: crate::arena::ShapeOf,
    /// The grammar's whitespace table, by which a built record's header
    /// keeps a side of gap members alone as layout codes (`HeaderLayout`);
    /// none for a store that keeps every side in its rows.
    #[cfg(feature = "arena")]
    whitespace: Option<&'static crate::render::WhitespaceTable>,
    /// The buffers JavaScript reads the built arena's chunks through, which
    /// whatever frees a chunk detaches in the same call.
    #[cfg(all(feature = "arena", feature = "napi-bindings"))]
    buffers: Arc<std::sync::Mutex<crate::napi_engine::Buffers>>,
    trivia: std::marker::PhantomData<fn() -> T>,
}

impl<T> Clone for TriviaStore<T> {
    fn clone(&self) -> Self {
        Self {
            #[cfg(feature = "arena")]
            root: self.root.clone(),
            #[cfg(feature = "arena")]
            built: Arc::clone(&self.built),
            #[cfg(feature = "arena")]
            shape: self.shape,
            #[cfg(feature = "arena")]
            whitespace: self.whitespace,
            #[cfg(all(feature = "arena", feature = "napi-bindings"))]
            buffers: Arc::clone(&self.buffers),
            trivia: std::marker::PhantomData,
        }
    }
}

/// Two handles are equal when they share one store: a record's address
/// names a record only in the store of the arena that wrote it. A store
/// with no arena holds nothing one handle could tell from another's.
impl<T> PartialEq for TriviaStore<T> {
    #[cfg(feature = "arena")]
    fn eq(&self, other: &Self) -> bool {
        Arc::ptr_eq(&self.built, &other.built)
    }

    #[cfg(not(feature = "arena"))]
    fn eq(&self, _: &Self) -> bool {
        true
    }
}

impl<T> Default for TriviaStore<T> {
    /// A store that knows no record's shape, so it releases no built record.
    fn default() -> Self {
        Self {
            #[cfg(feature = "arena")]
            root: None,
            #[cfg(feature = "arena")]
            built: Arc::new(RwLock::new(crate::arena::ArenaChunks::new(no_shape))),
            #[cfg(feature = "arena")]
            shape: no_shape,
            #[cfg(feature = "arena")]
            whitespace: None,
            #[cfg(all(feature = "arena", feature = "napi-bindings"))]
            buffers: Arc::default(),
            trivia: std::marker::PhantomData,
        }
    }
}

#[cfg(feature = "arena")]
fn no_shape(_: crate::types::KindId) -> Option<crate::arena::RecordShape> {
    None
}

/// The index of `side` among a node's three sides: leading, trailing,
/// inner.
#[cfg(feature = "arena")]
const fn side_index(side: TriviaSide) -> usize {
    match side {
        TriviaSide::Leading => 0,
        TriviaSide::Trailing => 1,
        TriviaSide::Inner => 2,
    }
}

/// A record's header layout (`HeaderLayout`), with the header word it was
/// decoded from.
#[cfg(feature = "arena")]
type Header = (crate::arena::cell::HeaderLayout, u32);

impl<T> TriviaStore<T> {
    /// A store whose records' shapes are `shape`'s: the grammar's stamps.
    #[cfg(feature = "arena")]
    #[must_use]
    pub fn for_records(shape: crate::arena::ShapeOf) -> Self {
        Self {
            root: None,
            built: Arc::new(RwLock::new(crate::arena::ArenaChunks::new(shape))),
            shape,
            whitespace: None,
            #[cfg(feature = "napi-bindings")]
            buffers: Arc::default(),
            trivia: std::marker::PhantomData,
        }
    }

    /// This store, keeping the gap members at the head of a built record's
    /// sides in the record's header as `whitespace`, the grammar's table,
    /// names them.
    #[cfg(feature = "arena")]
    #[must_use]
    pub fn with_whitespace(self, whitespace: &'static crate::render::WhitespaceTable) -> Self {
        Self { whitespace: Some(whitespace), ..self }
    }

    /// Whether this store keeps `side` of the node at `place`: every side
    /// but the inner side of a unit, a leaf or the root leaf, which has no
    /// record and no inside.
    #[cfg(feature = "arena")]
    fn keeps(place: Place, side: TriviaSide) -> bool {
        side != TriviaSide::Inner || place.as_record().is_some()
    }
}

impl<T> TriviaStore<T> {
    /// The chunks of the engine's built arena this store holds.
    #[cfg(feature = "arena")]
    pub fn built(&self) -> std::sync::RwLockReadGuard<'_, crate::arena::ArenaChunks> {
        self.built.read().unwrap_or_else(PoisonError::into_inner)
    }

    /// Marks the engine's built arena as one whose builder chunks JavaScript
    /// opens (`ArenaChunks::open_builder_chunks_in_javascript`), as the
    /// addon does for each engine it constructs.
    pub fn open_builder_chunks_in_javascript(&self) {
        #[cfg(feature = "arena")]
        self.built_mut().open_builder_chunks_in_javascript();
    }

    /// The chunks of the engine's built arena this store holds, to add to or
    /// release.
    #[cfg(feature = "arena")]
    pub fn built_mut(&self) -> std::sync::RwLockWriteGuard<'_, crate::arena::ArenaChunks> {
        self.built.write().unwrap_or_else(PoisonError::into_inner)
    }

    /// The buffers JavaScript reads the built arena's chunks through. Taken
    /// before the chunks' lock wherever both are held.
    #[cfg(all(feature = "arena", feature = "napi-bindings"))]
    pub fn buffers(&self) -> std::sync::MutexGuard<'_, crate::napi_engine::Buffers> {
        self.buffers.lock().unwrap_or_else(PoisonError::into_inner)
    }
}


impl<T: Clone> TriviaStore<T> {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// `kept` as the trivia entries it was written from, under `arena`, the
    /// built arena its caller holds: a record answered by this store, a
    /// layout member and text built by the grammar's trivia type.
    #[cfg(feature = "arena")]
    fn expanded(&self, kept: &[CompactEntry], arena: &dyn ArenaRead) -> Result<Vec<TriviaEntry<T>>, ArenaError>
    where
        T: crate::trivia::FromTriviaText,
    {
        use crate::slot::SlotValue;
        use crate::trivia::{RecordRef, RecordEntry, TriviaText};
        kept.iter()
            .map(|&entry| {
                Ok(match entry {
                    CompactEntry::Record { kind, at } => TriviaEntry::Record(RecordEntry { record: RecordRef { kind, at }, store: Some(self.clone()), as_source: None }),
                    CompactEntry::Layout { kind } => {
                        let member = T::from_layout(TriviaText::of(kind, "")).ok_or(ArenaError::Malformed { what: "layout member kind", word: u32::from(kind.0) })?;
                        TriviaEntry::new(SlotValue::Node(member))
                    }
                    CompactEntry::Text { kind, at } => TriviaEntry::new(SlotValue::Node(T::from_text(TriviaText::of_bytes(kind, leaf_text(arena, at, kind)?)))),
                })
            })
            .collect()
    }

    /// The entries of `side` of the node at `place`, or `None` when none were
    /// placed or written there, read under `arena`, the built arena its
    /// caller holds. A side written with no entry is `Some` of none.
    ///
    /// # Errors
    ///
    /// What reading the node's rows or a text entry's `TextRef` refuses.
    #[cfg(feature = "arena")]
    pub fn side(&self, place: Place, side: TriviaSide, arena: &dyn ArenaRead) -> Result<Option<Vec<TriviaEntry<T>>>, ArenaError>
    where
        T: crate::trivia::FromTriviaText,
    {
        self.kept_of(place, side, arena)?.map(|kept| self.expanded(&kept, arena)).transpose()
    }

    /// The entries `side` of the node at `place` holds as this store keeps
    /// them, its record's header and rows read under `arena` (`kept_side`);
    /// `None` when it holds none.
    #[cfg(feature = "arena")]
    fn kept_of(&self, place: Place, side: TriviaSide, arena: &dyn ArenaRead) -> Result<Option<Vec<CompactEntry>>, ArenaError> {
        if !Self::keeps(place, side) {
            return Ok(None);
        }
        let (header, rows) = self.header_and_rows(place, arena)?;
        self.kept_side(place, side, header.as_ref(), rows.as_ref(), arena)
    }

    /// The header of the record `place` names (`header_of`) and the rows its
    /// node is kept in: the record's own, or its holder's for a unit or a
    /// leaf at its site; none for the root leaf. One lookup of the record's
    /// chunk for a record whose side record lies there and holds no rows
    /// (`RowFields::of_record`).
    #[cfg(feature = "arena")]
    fn header_and_rows(&self, place: Place, arena: &dyn ArenaRead) -> Result<(Option<Header>, Option<crate::arena::RowFields>), ArenaError> {
        let Place::Node(name) = place else { return Ok((None, None)) };
        let holder = Address(name.address());
        let (header, _, rows) = match name.site() {
            Some([word, item]) => crate::arena::RowFields::of_record_at_site(arena, holder, word, item)?,
            None => crate::arena::RowFields::of_record(arena, holder)?,
        };
        Ok((self.header_of(place, header)?, rows))
    }

    /// Whether `side` of the node at `place`, its header's codes and its
    /// row read under `arena` (`kept_side`), ends with the layout member of
    /// `kind`.
    ///
    /// # Errors
    ///
    /// What reading the node's header and rows refuses.
    #[cfg(feature = "arena")]
    pub fn ends_with_layout(&self, place: Place, side: TriviaSide, kind: KindId, arena: &dyn ArenaRead) -> Result<bool, ArenaError> {
        Ok(matches!(self.kept_of(place, side, arena)?.as_deref().and_then(<[CompactEntry]>::last), Some(&CompactEntry::Layout { kind: last }) if last == kind))
    }

    /// Whether the record `place` names holds no side, as its own words say:
    /// its header keeps no layout code and names no side record of rows. False
    /// too for a place with no record and for a side record in another chunk,
    /// which take a read of their own.
    #[cfg(feature = "arena")]
    #[must_use]
    pub fn holds_no_side(place: Place, arena: &dyn ArenaRead) -> bool {
        let Some(at) = place.as_record() else { return false };
        crate::arena::header_side_mask(arena, at).is_ok_and(|(header, side, mask)| {
            crate::arena::cell::HeaderLayout::of(header).is_ok_and(|layout| layout.is_empty()) && (side == Address::NONE || mask.is_some_and(|mask| mask & crate::arena::side::mask::ROWS == 0))
        })
    }

    /// The leading and the trailing side of the node at `place` that hold
    /// an entry, each with its entries as this store keeps them, read under
    /// `arena`.
    ///
    /// # Errors
    ///
    /// As `side`.
    #[cfg(feature = "arena")]
    pub fn kept_sides(&self, place: Place, arena: &dyn ArenaRead) -> Result<Vec<(TriviaSide, Vec<CompactEntry>)>, ArenaError> {
        let mut sides = Vec::new();
        for side in [TriviaSide::Leading, TriviaSide::Trailing] {
            if let Some(kept) = self.kept_of(place, side, arena)?.filter(|kept| !kept.is_empty()) {
                sides.push((side, kept));
            }
        }
        Ok(sides)
    }

    /// The sides of the node at `place`, as its trivia, or `None` when it has
    /// none, read under `arena`.
    ///
    /// # Errors
    ///
    /// As `side`.
    #[cfg(feature = "arena")]
    pub fn sides(&self, place: Place, arena: &dyn ArenaRead) -> Result<Option<crate::trivia::NodeTrivia<T>>, ArenaError>
    where
        T: crate::trivia::FromTriviaText,
    {
        let (header, rows) = self.header_and_rows(place, arena)?;
        self.sides_with(place, header, rows.as_ref(), arena)
    }

    /// `sides` of the record `place` names, `header` its header word and
    /// `rows` the rows of its side record as its caller read them
    /// (`SideRecord::rows`).
    ///
    /// # Errors
    ///
    /// As `side`, and `ArenaError::Malformed` for a header layout code past
    /// the widest layout kind.
    #[cfg(feature = "arena")]
    pub fn sides_under(&self, place: Place, header: u32, rows: &crate::arena::RowFields, arena: &dyn ArenaRead) -> Result<Option<crate::trivia::NodeTrivia<T>>, ArenaError>
    where
        T: crate::trivia::FromTriviaText,
    {
        self.sides_with(place, self.header_of(place, header)?, Some(rows), arena)
    }

    /// `sides`, `header` the record's header (`header_of`) and `rows` the
    /// rows its node is kept in (`header_and_rows`): none at once when they
    /// hold no row and the header keeps no layout code.
    #[cfg(feature = "arena")]
    fn sides_with(&self, place: Place, header: Option<Header>, rows: Option<&crate::arena::RowFields>, arena: &dyn ArenaRead) -> Result<Option<crate::trivia::NodeTrivia<T>>, ArenaError>
    where
        T: crate::trivia::FromTriviaText,
    {
        if rows.is_none_or(|rows| !rows.holds_rows()) && place != Place::RootLeaf && header.as_ref().is_none_or(|(layout, _)| layout.is_empty()) {
            return Ok(None);
        }
        let side = |side| {
            if !Self::keeps(place, side) {
                return Ok(None);
            }
            self.kept_side(place, side, header.as_ref(), rows, arena)?.map(|kept| self.expanded(&kept, arena)).transpose()
        };
        let trivia = crate::trivia::NodeTrivia { leading: side(TriviaSide::Leading)?, trailing: side(TriviaSide::Trailing)?, inner: side(TriviaSide::Inner)? };
        Ok((trivia.leading.is_some() || trivia.trailing.is_some() || trivia.inner.is_some()).then_some(trivia))
    }

    /// The sides of each unit `holder`'s record holds, by the
    /// unit's slot word and its item there, in that order, read under
    /// `arena`.
    ///
    /// # Errors
    ///
    /// As `side`.
    #[cfg(feature = "arena")]
    pub fn units(&self, holder: crate::arena::Address, arena: &dyn ArenaRead) -> Result<Vec<(u32, crate::types::ItemIndex, crate::trivia::NodeTrivia<T>)>, ArenaError>
    where
        T: crate::trivia::FromTriviaText,
    {
        let rows = crate::arena::RowFields::of_record(arena, holder)?.2.unwrap_or_default();
        self.units_in(holder, &rows, arena)
    }

    /// `units` of `holder`, `rows` the rows of its side record as its caller
    /// read them (`SideRecord::rows`).
    ///
    /// # Errors
    ///
    /// As `side`.
    #[cfg(feature = "arena")]
    pub fn units_in(&self, holder: crate::arena::Address, rows: &crate::arena::RowFields, arena: &dyn ArenaRead) -> Result<Vec<(u32, crate::types::ItemIndex, crate::trivia::NodeTrivia<T>)>, ArenaError>
    where
        T: crate::trivia::FromTriviaText,
    {
        let mut units: Vec<(u32, crate::types::ItemIndex, crate::trivia::NodeTrivia<T>)> = Vec::new();
        for (key, cell) in self.unit_sites(rows, holder, arena)? {
            let (word, item, side) = crate::arena::RowFields::site_of(key);
            let item = crate::types::ItemIndex(item);
            if units.last().is_none_or(|unit| (unit.0, unit.1) != (word, item)) {
                units.push((word, item, crate::trivia::NodeTrivia::default()));
            }
            let Some(unit) = units.last_mut() else { continue };
            let held = if side == crate::arena::RowFields::site_side(TriviaSide::Trailing) { &mut unit.2.trailing } else { &mut unit.2.leading };
            *held = Some(self.expanded(&Self::entries(cell, arena)?, arena)?);
        }
        Ok(units)
    }

    /// Each site row of `rows`, the rows of `holder`'s record, whose site's
    /// child is a unit or a set flag's keyword (`site::holds_unit`), in key
    /// order, read under `arena`.
    ///
    /// # Errors
    ///
    /// What reading the holder's cells refuses.
    #[cfg(feature = "arena")]
    fn unit_sites(&self, rows: &crate::arena::RowFields, holder: crate::arena::Address, arena: &dyn ArenaRead) -> Result<Vec<(u32, crate::arena::CellWord)>, ArenaError> {
        let mut units = Vec::new();
        for &(key, cell) in &rows.sites {
            let (word, item, _) = crate::arena::RowFields::site_of(key);
            if crate::arena::site::holds_unit(arena, holder, self.shape, crate::arena::site::CellSite { word, item })? {
                units.push((key, cell));
            }
        }
        Ok(units)
    }

    /// The sides a read placed its source's extras on, each a site, its
    /// side and its entries, written through the read's `writer` before
    /// the read finishes. Every site is named first (`site::site_name`)
    /// and every side checked as one the store keeps, so a refusal comes
    /// before any write. Then, holder by holder, each side's run is placed
    /// and one side record of rows is written over the holder's own side
    /// record (`RowFields::write_over`). A side is kept as a built record's
    /// is (`uncoded_row`), and takes over the one count its read placed each
    /// record it names with.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for a count slot's keyword and for a
    /// non-empty inner side of a node with no inner site, and what
    /// reading the node's records or writing a record's header refuses.
    #[cfg(feature = "arena")]
    pub fn write_read_sides(&self, writer: &mut crate::arena::ParsedWriter<'_>, sides: Vec<(crate::arena::NodeSite, TriviaSide, Vec<CompactEntry>)>) -> Result<(), ArenaError> {
        let mut named = Vec::with_capacity(sides.len());
        for (site, side, kept) in sides {
            let name = crate::arena::site::site_name(site).ok_or(ArenaError::Unwritable("a placed side on a count slot's keyword"))?;
            if Self::keeps(Place::Node(name), side) {
                named.push((name, side, kept));
            } else if !kept.is_empty() {
                return Err(ArenaError::Unwritable(NO_INSIDE));
            }
        }
        named.sort_by_key(|&(name, side, _)| (name, side_index(side)));
        for group in named.chunk_by_mut(|(one, _, _), (next, _, _)| one.address() == next.address()) {
            let holder = Address(group[0].0.address());
            let mut rows = Vec::with_capacity(group.len());
            for (name, side, kept) in group {
                let kept: &[CompactEntry] = kept;
                rows.push((*name, *side, self.uncoded_row(writer.chunks_mut(), Place::Node(*name), *side, kept)?));
            }
            Self::set_rows(writer, holder, rows)?;
        }
        Ok(())
    }

    /// The sides `sides` of the built record at `holder`, its own and those
    /// of the units and leaves at its sites, hold their entries, each
    /// already kept as this store keeps them: for the record, whose words
    /// `chunks` hold, a side of gap members alone as its header's codes
    /// where they fit, and any other side whole as its row (`uncoded_row`),
    /// the rows written once (`set_rows`). What a side's row held is
    /// released.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for a side of a read's record, of a node
    /// other than the record and those at its sites, and a non-empty inner
    /// side of a node with no inside; and what reading or writing the
    /// record refuses. Refused, the record holds no row of `sides`, whose
    /// entries' counts stay with its caller.
    #[cfg(feature = "arena")]
    pub fn write_kept_sides_in(&self, chunks: &mut crate::arena::ArenaChunks, holder: Address, sides: &[(Place, TriviaSide, Vec<CompactEntry>)]) -> Result<(), ArenaError> {
        if crate::arena::stands_as_read(chunks, holder)? {
            return Err(ArenaError::Unwritable(READ_SIDE));
        }
        let mut rows = Vec::with_capacity(sides.len());
        for &(place, side, ref kept) in sides {
            if !Self::keeps(place, side) {
                if kept.is_empty() {
                    continue;
                }
                return Err(ArenaError::Unwritable(NO_INSIDE));
            }
            let name = match place {
                Place::Node(name) if name.address() == holder.0 => name,
                _ => return Err(ArenaError::Unwritable("a side of a node neither the record written nor at one of its sites")),
            };
            rows.push((name, side, self.uncoded_row(chunks, place, side, kept)?));
        }
        Self::set_rows(&mut crate::arena::ParsedWriter::new(chunks), holder, rows)
    }

    /// The record at `holder` holds `rows`, each the row of a side of the
    /// node it names, the record's own or a unit or leaf's at its site
    /// (`set_row_of`), or none: its rows read and written over once
    /// (`RowFields::write_over`), each row's entries placed as a run that
    /// holds the count each of them holds, over the run it replaces
    /// (`place_row_over`).
    ///
    /// # Errors
    ///
    /// What placing a row or reading or writing the record's rows refuses.
    #[cfg(feature = "arena")]
    fn set_rows(writer: &mut crate::arena::ParsedWriter<'_>, holder: Address, rows: Vec<(crate::types::NodeId, TriviaSide, Option<&[CompactEntry]>)>) -> Result<(), ArenaError> {
        let (_, at, old) = crate::arena::RowFields::of_record(&*writer, holder)?;
        let mut written = old.clone().unwrap_or_default();
        for (name, side, row) in rows {
            let was = old.as_ref().and_then(|old| Self::row_of(old, name, side));
            let cell = row.map(|row| Self::place_row_over(writer, was, row)).transpose()?;
            Self::set_row_of(&mut written, name, side, cell);
        }
        crate::arena::RowFields::write_over(writer, holder, at, old.as_ref(), written)
    }

    /// `row` as a run of its entries' cells, written over the run `old` or
    /// placed anew (`RowFields::place_row_over`).
    #[cfg(feature = "arena")]
    fn place_row_over(writer: &mut crate::arena::ParsedWriter<'_>, old: Option<crate::arena::CellWord>, row: &[CompactEntry]) -> Result<crate::arena::CellWord, ArenaError> {
        let cells = row.iter().map(|entry| entry.cell()).collect::<Result<Vec<_>, _>>()?;
        crate::arena::RowFields::place_row_over(writer, old, &cells)
    }

    /// The row `rows` holds for `side` of the node `name`: the record's own
    /// when `name` names no site, else its site's.
    #[cfg(feature = "arena")]
    fn row_of(rows: &crate::arena::RowFields, name: crate::types::NodeId, side: TriviaSide) -> Option<crate::arena::CellWord> {
        match name.site() {
            None => rows.side_row(side),
            Some([word, item]) => rows.at_site(word, item, side),
        }
    }

    /// `rows` holds `cell` as the row of `side` of the node `name`: the
    /// record's own when `name` names no site, else its site's.
    #[cfg(feature = "arena")]
    fn set_row_of(rows: &mut crate::arena::RowFields, name: crate::types::NodeId, side: TriviaSide, cell: Option<crate::arena::CellWord>) {
        match name.site() {
            None => *rows.side_row_mut(side) = cell,
            Some([word, item]) => rows.set_site_row(crate::arena::RowFields::site_key(word, item, crate::arena::RowFields::site_side(side)), cell),
        }
    }

    /// The entries of the row `rows` (`header_and_rows`) holds for `side` of the
    /// node at `place`, read under `arena`; the root leaf's sides from this
    /// store; `None` for no row.
    #[cfg(feature = "arena")]
    fn row(&self, place: Place, side: TriviaSide, rows: Option<&crate::arena::RowFields>, arena: &dyn ArenaRead) -> Result<Option<Vec<CompactEntry>>, ArenaError> {
        let name = match place {
            Place::Node(name) => name,
            Place::RootLeaf => return Ok(self.root.as_ref().and_then(|root| root[side_index(side)].clone())),
        };
        let Some(rows) = rows else { return Ok(None) };
        let cell = match name.site() {
            None => rows.side_row(side),
            Some([word, item]) => rows.at_site(word, item, side),
        };
        cell.map(|cell| Self::entries(cell, arena)).transpose()
    }

    /// The entries of the row whose list cell is `cell`, read under `arena`.
    #[cfg(feature = "arena")]
    fn entries(cell: crate::arena::CellWord, arena: &dyn ArenaRead) -> Result<Vec<CompactEntry>, ArenaError> {
        crate::arena::RowFields::row_cells(arena, cell)?.map(|cell| CompactEntry::of_cell(cell, arena)).collect()
    }

    /// `kept`, the entries `side` of the node at `place` is written with, as
    /// the row it is kept in, or none where the header of a record, built or
    /// a read's, whose words `chunks` hold, keeps the whole side as its
    /// codes for it (`HeaderLayout::side`): a side of gap members alone, no
    /// more than there are codes. Any other side is a row, whole, and has no
    /// codes; a side with no entry is an empty row. A store with no
    /// whitespace table and an address that holds no words keep every side
    /// as its row.
    #[cfg(feature = "arena")]
    fn uncoded_row<'k>(&self, chunks: &mut crate::arena::ArenaChunks, place: Place, side: TriviaSide, kept: &'k [CompactEntry]) -> Result<Option<&'k [CompactEntry]>, ArenaError> {
        let (Some(at), Some(table)) = (place.as_record(), self.whitespace) else { return Ok(Some(kept)) };
        let Ok(header) = chunks.words_mut(at, 1) else { return Ok(Some(kept)) };
        let gap = |entry: &CompactEntry| match *entry {
            CompactEntry::Layout { kind } => table.gap_of(kind),
            _ => None,
        };
        let coded = crate::arena::rewrite_layout(header, |layout| {
            let codes = layout.side_mut(side);
            let coded = !kept.is_empty() && kept.len() <= codes.len() && kept.iter().all(|entry| gap(entry).is_some());
            for (n, code) in codes.iter_mut().enumerate() {
                *code = kept.get(n).filter(|_| coded).and_then(gap).unwrap_or(crate::layout_kinds::LayoutKinds::NONE);
            }
            coded
        })?;
        Ok((!coded).then_some(kept))
    }

    /// The header `word` of the record `place` names, with the word it was
    /// decoded from: what `kept_side` reads a side's gap members from.
    /// `None` for a place with no record and a store that keeps no gap
    /// members.
    #[cfg(feature = "arena")]
    fn header_of(&self, place: Place, word: u32) -> Result<Option<Header>, ArenaError> {
        let (Some(_), Some(_)) = (place.as_record(), self.whitespace) else { return Ok(None) };
        Ok(Some((crate::arena::cell::HeaderLayout::of(word)?, word)))
    }

    /// The entries `side` of the node at `place` holds as this store keeps
    /// them, `header` its record's (`header_of`) and `rows` the rows it is
    /// kept in (`header_and_rows`), read under `arena`: its row, or, for a
    /// record with no row for the side, built or a read's, the gap members
    /// its header's codes name (`uncoded_row`); `None` when it holds
    /// neither.
    #[cfg(feature = "arena")]
    fn kept_side(&self, place: Place, side: TriviaSide, header: Option<&Header>, rows: Option<&crate::arena::RowFields>, arena: &dyn ArenaRead) -> Result<Option<Vec<CompactEntry>>, ArenaError> {
        let row = self.row(place, side, rows, arena)?;
        let (None, Some((layout, word)), Some(table)) = (&row, header, self.whitespace) else { return Ok(row) };
        let gaps: Vec<CompactEntry> = layout
            .side(side)
            .iter()
            .take_while(|gap| !gap.is_empty())
            .map(|&gap| table.gap_kind(gap).map(|kind| CompactEntry::Layout { kind }).ok_or(ArenaError::Malformed { what: "header layout code naming no gap kind of the grammar", word: *word }))
            .collect::<Result<_, _>>()?;
        Ok((!gaps.is_empty()).then_some(gaps))
    }

    /// Takes in `chunks` what each entry of `kept` holds for a second
    /// holder: one more count of a record, and a copy of a `TextRef`, which
    /// the entry names from then on (`copy_text_ref`); refused, takes none,
    /// giving back those taken before the refusal.
    #[cfg(feature = "arena")]
    pub(crate) fn hold_kept_in(chunks: &mut crate::arena::ArenaChunks, kept: &mut [CompactEntry]) -> Result<(), ArenaError> {
        let mut taken = 0;
        kept.iter_mut()
            .try_for_each(|entry| {
                match entry {
                    CompactEntry::Record { at, .. } => chunks.hold(*at),
                    CompactEntry::Text { at, .. } => chunks.copy_text_ref(*at, None).map(|copy| *at = copy),
                    CompactEntry::Layout { .. } => Ok(()),
                }?;
                taken += 1;
                Ok(())
            })
            .inspect_err(|_| {
                let _first_refusal_answered = chunks.release_cells(kept[..taken].iter().filter_map(|entry| entry.at()));
            })
    }

    /// Releases a count of `held` (`ArenaChunks::release`), and with each
    /// record it releases the sides its rows hold.
    ///
    /// # Errors
    ///
    /// What `ArenaChunks::release` refuses.
    #[cfg(feature = "arena")]
    pub fn release(&self, held: crate::arena::count::Held, owned: bool) -> Result<(), ArenaError> {
        self.built_mut().release(held, owned)
    }

    /// Releases each entry of `batch` (`ArenaChunks::release_batch`) under
    /// one lock of the built arena, as `release` does.
    ///
    /// # Errors
    ///
    /// What `ArenaChunks::release_batch` refuses.
    #[cfg(feature = "arena")]
    pub fn release_batch(&self, batch: impl IntoIterator<Item = (crate::arena::count::Held, bool)>) -> Result<(), ArenaError> {
        self.built_mut().release_batch(batch)
    }

    /// A store over this one's built arena that holds `sides` alone, as the
    /// sides of the lone leaf a render roots at (`Place::RootLeaf`), which
    /// has no site in this store to key them by: each side the cells its
    /// entries are kept as, in that arena, whose counts their caller holds
    /// while the store is read.
    ///
    /// # Errors
    ///
    /// What reading the arena or a cell refuses.
    #[cfg(feature = "arena")]
    pub fn root_leaf(&self, sides: impl IntoIterator<Item = (TriviaSide, Vec<u32>)>) -> Result<Self, ArenaError> {
        let mut root: [Option<Vec<CompactEntry>>; 3] = Default::default();
        {
            let chunks = self.built();
            let arena = chunks.readable()?;
            for (side, cells) in sides {
                root[side_index(side)] = Some(cells.into_iter().map(|cell| CompactEntry::of_cell(crate::arena::CellWord(cell), arena)).collect::<Result<_, _>>()?);
            }
        }
        let store = Self {
            root: Some(Box::new(root)),
            built: Arc::clone(&self.built),
            shape: self.shape,
            whitespace: self.whitespace,
            #[cfg(feature = "napi-bindings")]
            buffers: Arc::clone(&self.buffers),
            trivia: std::marker::PhantomData,
        };
        Ok(store)
    }

    /// How many handles of the store are held.
    #[cfg(all(test, feature = "arena"))]
    pub(crate) fn handles(&self) -> usize {
        Arc::strong_count(&self.built)
    }
}

#[cfg(all(test, feature = "arena"))]
mod tests {
    use super::*;
    use crate::arena::Address;
    use crate::slot::SlotValue;
    use crate::trivia::TriviaText;
    use crate::types::{KindId, NodeIndex};

    #[test]
    fn a_refused_hold_of_a_side_s_entries_takes_none() {
        let mut chunks = crate::arena::ArenaChunks::new(|_| None);
        let at = chunks.built_text_ref(KindId(1), "// a").expect("a TextRef");
        let (before, entry) = (chunks.text_live(at.chunk()), chunks.live_text_ref(at).expect("live").entry());
        let gone = CompactEntry::Record { kind: KindId(1), at: Address::new(9, 1).expect("an address") };
        assert!(TriviaStore::<TriviaText>::hold_kept_in(&mut chunks, &mut [CompactEntry::Text { kind: KindId(1), at }, gone]).is_err());
        assert_eq!(chunks.text_live(at.chunk()), before, "the copy made for the refused hold is freed");
        assert_eq!(chunks.text_holds(entry), Ok(1), "its entry held by the one TextRef alone");
    }

    /// The entries `side` of `place` holds, read under the store's own
    /// built arena.
    fn read_side<T: Clone + crate::trivia::FromTriviaText>(store: &TriviaStore<T>, place: Place, side: TriviaSide) -> Option<Vec<TriviaEntry<T>>> {
        store.side(place, side, &*store.built()).expect("read")
    }

    /// `entries` as `store` keeps them (`RecordSink::kept`), each value
    /// written into its built arena.
    fn compact<T: Clone + crate::arena::WriteCell<T>>(store: &TriviaStore<T>, entries: &[TriviaEntry<T>]) -> Result<Vec<CompactEntry>, ArenaError> {
        let mut chunks = store.built_mut();
        let mut unlinked = |_: &crate::slot::NodeCoordinate| Err::<crate::arena::Linked, _>(ArenaError::Unwritable("a coordinate in a side"));
        crate::arena::RecordSink::built(&mut chunks, store, &mut unlinked).kept(entries)
    }

    /// Writes `kept` to `side` of `place`, a built record or a site of one.
    fn write_kept<T: Clone>(store: &TriviaStore<T>, chunks: &mut crate::arena::ArenaChunks, place: Place, side: TriviaSide, kept: Vec<CompactEntry>) -> Result<(), ArenaError> {
        let Place::Node(name) = place else { panic!("{place:?} has no record") };
        store.write_kept_sides_in(chunks, Address(name.address()), &[(place, side, kept)])
    }

    /// Writes `entries` to `side` of `place` as the store keeps them
    /// (`compact`, `write_kept`), taking no count of a record they name.
    fn write<T: Clone + crate::arena::WriteCell<T>>(store: &TriviaStore<T>, place: Place, side: TriviaSide, entries: &[TriviaEntry<T>]) -> Result<(), ArenaError> {
        let kept = compact(store, entries)?;
        write_kept(store, &mut store.built_mut(), place, side, kept)
    }

    /// As `write`, each record `entries` name held by the side.
    fn write_held<T: Clone + crate::arena::WriteCell<T>>(store: &TriviaStore<T>, place: Place, side: TriviaSide, entries: &[TriviaEntry<T>]) -> Result<(), ArenaError> {
        let kept = compact(store, entries)?;
        let mut chunks = store.built_mut();
        for entry in &kept {
            if let CompactEntry::Record { at, .. } = entry {
                crate::arena::count::tests::adopt(&mut chunks, *at);
            }
        }
        write_kept(store, &mut chunks, place, side, kept)
    }

    fn entry(text: &str) -> TriviaEntry<TriviaText> {
        TriviaEntry::new(SlotValue::Node(TriviaText { kind: KindId(1), text: text.to_owned(), span: None, before: None, after: None, facts: None }))
    }

    #[test]
    fn a_built_place_keeps_its_sides_in_its_record_s_rows_for_every_handle() {
        let store = TriviaStore::<TriviaText>::for_records(holder_shape);
        let at = holder(&store);
        let record = Place::record(at);
        let unit = Place::site(Site { holder: at, word: 2, item: crate::types::ItemIndex(0) });
        let other = store.clone();
        write(&store, record, TriviaSide::Leading, &[entry("// a")]).expect("kept");
        write(&other, record, TriviaSide::Leading, &[entry("// r")]).expect("kept");
        write(&store, unit, TriviaSide::Trailing, &[entry("// u")]).expect("kept");
        assert_eq!(read_side(&store, record, TriviaSide::Leading), Some(vec![entry("// r")]), "every handle writes the one store");
        assert_eq!(read_side(&store, unit, TriviaSide::Trailing), Some(vec![entry("// u")]));
        let rows = rows_of(&store, at).expect("a side record of rows");
        assert!(rows.leading.is_some() && rows.site_row(crate::arena::RowFields::site_key(2, 0, 1)).is_some(), "the record's own row and its unit's, in the side record of rows its header names: {rows:?}");
    }

    const HOLDER: KindId = KindId(2);

    /// A holder's record: a single slot at word 2 and one at word 3.
    fn holder_shape(kind: KindId) -> Option<crate::arena::RecordShape> {
        const CELLS: &[crate::arena::CellShape] = &[
            crate::arena::CellShape { word: 2, run: false, key: "unit", ..crate::arena::CellShape::BARE },
            crate::arena::CellShape { word: 3, run: false, key: "leaf", ..crate::arena::CellShape::BARE },
        ];
        (kind == HOLDER).then_some(crate::arena::RecordShape { words: 4, cells: CELLS, ..crate::arena::RecordShape::BARE })
    }

    /// A built record of `store`'s arena of `holder_shape`'s kind, a unit
    /// in its slot at word 2 and its slot at word 3 empty.
    fn holder<T>(store: &TriviaStore<T>) -> Address {
        let mut chunks = store.built_mut();
        let mut writer = crate::arena::BuiltWriter::new(&mut chunks);
        let header = crate::arena::header(HOLDER, 0);
        let unit = crate::arena::CellWord::unit(KindId(9)).expect("a unit").0;
        writer.record(&[header, 0, unit, 0], true).expect("a built record")
    }

    #[test]
    fn a_node_s_written_sides_read_as_its_trivia_and_a_holder_s_units_as_theirs() {
        use crate::trivia::NodeTrivia;
        use crate::types::ItemIndex;
        let store = TriviaStore::<TriviaText>::for_records(holder_shape);
        let (one, other, none) = (holder(&store), holder(&store), holder(&store));
        let record = Place::record(one);
        assert_eq!(store.sides(record, &*store.built()).expect("read"), None, "it holds no side");
        write(&store, record, TriviaSide::Leading, &[]).expect("kept");
        assert_eq!(store.sides(record, &*store.built()).expect("read"), Some(NodeTrivia { leading: Some(Vec::new()), trailing: None, inner: None }));
        let site = |holder, word| Place::site(Site { holder, word, item: ItemIndex(0) });
        write(&store, site(one, 2), TriviaSide::Trailing, &[entry("// b")]).expect("kept");
        write(&store, site(one, 2), TriviaSide::Leading, &[entry("// a")]).expect("kept");
        write(&store, site(one, 3), TriviaSide::Leading, &[entry("// leaf")]).expect("kept");
        write(&store, site(other, 2), TriviaSide::Leading, &[entry("// other")]).expect("kept");
        assert_eq!(
            store.units(one, &*store.built()).expect("read"),
            [(2, ItemIndex(0), NodeTrivia { leading: Some(vec![entry("// a")]), trailing: Some(vec![entry("// b")]), inner: None })],
            "the sides at a site whose cell holds no unit are not a unit's"
        );
        assert_eq!(store.units(none, &*store.built()).expect("read"), []);
    }

    /// A holder's record: a list slot at word 2 and a single slot at word 3.
    fn list_holder_shape(kind: KindId) -> Option<crate::arena::RecordShape> {
        const CELLS: &[crate::arena::CellShape] = &[
            crate::arena::CellShape { word: 2, run: true, key: "units", ..crate::arena::CellShape::BARE },
            crate::arena::CellShape { word: 3, run: false, key: "unit", ..crate::arena::CellShape::BARE },
        ];
        (kind == HOLDER).then_some(crate::arena::RecordShape { words: 4, cells: CELLS, ..crate::arena::RecordShape::BARE })
    }

    #[test]
    fn a_holder_s_units_come_by_their_slot_word_then_their_item() {
        use crate::types::ItemIndex;
        let store = TriviaStore::<TriviaText>::for_records(list_holder_shape);
        let at = {
            let mut chunks = store.built_mut();
            let mut writer = crate::arena::BuiltWriter::new(&mut chunks);
            let header = crate::arena::header(HOLDER, 0);
            let unit = crate::arena::CellWord::unit(KindId(9)).expect("a unit").0;
            let units = writer.run(&[unit, unit]).expect("a run").0;
            writer.record(&[header, 0, units, unit], true).expect("a built record")
        };
        let site = |word, item| Place::site(Site { holder: at, word, item: ItemIndex(item) });
        write(&store, site(3, 0), TriviaSide::Leading, &[entry("// single")]).expect("kept");
        write(&store, site(2, 1), TriviaSide::Leading, &[entry("// second item")]).expect("kept");
        let order: Vec<_> = store.units(at, &*store.built()).expect("read").into_iter().map(|(word, item, _)| (word, item)).collect();
        assert_eq!(order, [(2, ItemIndex(1)), (3, ItemIndex(0))]);
    }

    fn record(at: u32, store: Option<TriviaStore<TriviaText>>) -> TriviaEntry<TriviaText> {
        TriviaEntry::Record(crate::trivia::RecordEntry { record: crate::trivia::RecordRef { kind: KindId(1), at: crate::arena::Address(at) }, store, as_source: None })
    }

    fn store_of(entry: &TriviaEntry<TriviaText>) -> Option<&TriviaStore<TriviaText>> {
        match entry {
            TriviaEntry::Record(record) => record.store.as_ref(),
            TriviaEntry::Value(_) => None,
        }
    }

    #[test]
    fn a_record_entry_is_answered_by_the_store_that_holds_it_and_no_store_holds_itself() {
        let (one, two) = (TriviaStore::<TriviaText>::for_records(holder_shape), TriviaStore::<TriviaText>::new());
        let handle = one.clone();
        assert!(one == handle && one != two, "a handle equals another only when they share one store");
        let [four, five, six, seven] = [(); 4].map(|()| holder(&one));
        write(&one, Place::record(four), TriviaSide::Leading, &[record(five.0, Some(one.clone())), entry("// x"), record(seven.0, None)]).expect("kept");
        let read = read_side(&one, Place::record(four), TriviaSide::Leading).expect("written");
        assert_eq!(store_of(&read[1]), None, "an entry that names no record holds no store");
        assert_eq!((store_of(&read[0]), store_of(&read[2])), (Some(&one), Some(&one)), "a record is answered by the store that holds it");
        write(&one, Place::record(five), TriviaSide::Trailing, &[record(six.0, None)]).expect("kept");
        let trailing = one.sides(Place::record(five), &*one.built()).expect("read").and_then(|sides| sides.trailing).expect("written");
        assert_eq!(store_of(&trailing[0]), Some(&one), "a record's own sides answer with their store too");
        drop((read, trailing));
        assert_eq!(one.handles(), 2, "no store holds itself: the handles are `one` and `handle`");
    }

    const NEWLINE: KindId = KindId(3);

    /// A trivia type with one layout member and text.
    #[derive(Debug, Clone, PartialEq)]
    enum Probe {
        Newline,
        Text(TriviaText),
    }

    impl crate::trivia::FromTriviaText for Probe {
        fn from_text(text: TriviaText) -> Self {
            Probe::Text(text)
        }

        fn from_layout(text: TriviaText) -> Option<Self> {
            (text.kind == NEWLINE).then_some(Probe::Newline)
        }
    }

    impl crate::arena::WriteCell<Probe> for Probe {
        fn write_cell(&self, sink: &mut crate::arena::RecordSink<'_, Probe>) -> Result<crate::arena::CellWord, crate::arena::ArenaError> {
            match self {
                Probe::Newline => crate::arena::CellWord::unit(NEWLINE),
                Probe::Text(text) => text.write_cell(sink),
            }
        }
    }

    fn member() -> TriviaEntry<Probe> {
        TriviaEntry::new(SlotValue::Node(Probe::Newline))
    }

    fn text(text: &str) -> TriviaEntry<Probe> {
        TriviaEntry::new(SlotValue::Node(Probe::Text(TriviaText::of(KindId(1), text))))
    }

    /// The side record of rows the record at `at` names in `store`'s built
    /// arena.
    fn rows_of<T>(store: &TriviaStore<T>, at: Address) -> Option<crate::arena::RowFields> {
        crate::arena::RowFields::of_record(&*store.built(), at).expect("its rows").2
    }

    /// The row `side` of `place` holds in `store`, its header's codes aside.
    fn kept_row<T: Clone>(store: &TriviaStore<T>, place: Place, side: TriviaSide) -> Option<Vec<CompactEntry>> {
        let built = store.built();
        store.row(place, side, store.header_and_rows(place, &*built).expect("its rows").1.as_ref(), &*built).expect("a row")
    }

    /// The string chunk the first text entry of `side` at `place` lies in.
    fn text_chunk<T: Clone>(store: &TriviaStore<T>, place: Place, side: TriviaSide) -> u32 {
        let kept = kept_row(store, place, side).expect("written");
        kept.iter()
            .find_map(|entry| match *entry {
                CompactEntry::Text { at, .. } => Some(at.chunk()),
                _ => None,
            })
            .expect("a text entry")
    }

    static PROBE_WHITESPACE: crate::render::WhitespaceTable = crate::render::WhitespaceTable { text_of: |_| "\n", indent: KindId(0), dedent: KindId(0), leaf_edges: &[], gaps: &[(crate::layout_kinds::LayoutKinds::NEWLINE.0, NEWLINE)] };

    /// A built record of `store`'s arena, its header written as a builder
    /// writes it.
    fn built_record(store: &TriviaStore<Probe>) -> Address {
        let mut chunks = store.built_mut();
        crate::arena::BuiltWriter::new(&mut chunks).record(&[crate::arena::header(KindId(2), 0), 0], true).expect("a built record")
    }

    /// A built record of `store`'s arena (`built_record`), and a read's
    /// record, its header carrying a set-apart trailing code as a parse
    /// writes it.
    fn records(store: &TriviaStore<Probe>) -> (Address, Address) {
        let built = built_record(store);
        let mut chunks = store.built_mut();
        let header = crate::arena::header(KindId(2), 0);
        let layout = crate::arena::cell::HeaderLayout { trailing: crate::layout_kinds::LayoutKinds::BLANKLINE, ..crate::arena::cell::HeaderLayout::default() };
        let stamped = layout.onto(header).expect("a header");
        let entry = chunks.intern("a read's text").expect("a text");
        let mut writer = crate::arena::ParsedWriter::new(&mut chunks);
        let bytes = crate::arena::TextRef::Slice { kind: KindId::BLANK, entry, offset: 0, len: 1 };
        let side = crate::arena::SideRecord { at: Some(bytes), ..crate::arena::SideRecord::default() }.write_in(&mut writer).expect("its side record");
        let read = crate::arena::RecordSpace::push(&mut writer, &[stamped, side.0]).expect("a read's record");
        (built, read)
    }

    #[test]
    fn a_unit_keeps_no_inner_side() {
        use crate::types::ItemIndex;
        let store = TriviaStore::<TriviaText>::for_records(holder_shape);
        let at = holder(&store);
        let unit = Place::site(Site { holder: at, word: 2, item: ItemIndex(0) });
        let refused = |result: Result<(), ArenaError>| matches!(result, Err(ArenaError::Unwritable("an inner side on a node with no record, which has no inside")));
        assert!(refused(write(&store, unit, TriviaSide::Inner, &[entry("// in")])), "an entry inside a unit is refused");
        write(&store, unit, TriviaSide::Inner, &[]).expect("a write of nothing");
        assert_eq!(read_side(&store, unit, TriviaSide::Inner), None, "and keeps nothing");
    }

    #[test]
    fn a_built_record_s_inner_side_is_its_own_inner_row_and_a_read_s_record_takes_no_written_row() {
        let store = TriviaStore::<Probe>::new();
        let (built, read) = records(&store);
        let record = Place::record(built);
        write_held(&store, record, TriviaSide::Inner, &[text("// in")]).expect("kept");
        let rows = rows_of(&store, built).expect("a side record of rows");
        assert!(rows.inner.is_some() && rows.sites.is_empty(), "the record's own inner row keeps it, at no site: {rows:?}");
        assert_eq!(read_side(&store, record, TriviaSide::Inner), Some(vec![text("// in")]));
        assert_eq!(store.sides(record, &*store.built()).expect("read").and_then(|sides| sides.inner), Some(vec![text("// in")]));
        assert_eq!(store.units(built, &*store.built()).expect("read"), [], "a record's inside is no unit's side");
        write_held(&store, record, TriviaSide::Inner, &[]).expect("a write of nothing");
        assert_eq!(read_side(&store, record, TriviaSide::Inner), Some(Vec::new()), "a write of nothing replaces it");
        assert_eq!(write_held(&store, Place::record(read), TriviaSide::Inner, &[text("// in")]), Err(ArenaError::Unwritable(READ_SIDE)), "a read's record keeps the rows its parse placed");
        assert_eq!(rows_of(&store, read), None);
    }

    #[test]
    fn a_built_record_s_header_keeps_a_side_of_gap_members_whole_and_its_row_any_other() {
        let store = TriviaStore::<Probe>::new().with_whitespace(&PROBE_WHITESPACE);
        let (built, read) = records(&store);
        let place = Place::record(built);
        let row = |side| kept_row(&store, place, side);
        let leading = [member(), text("// x")];
        write_held(&store, place, TriviaSide::Leading, &leading).expect("kept");
        write(&store, place, TriviaSide::Trailing, &[member()]).expect("kept");
        assert!(matches!(row(TriviaSide::Leading).as_deref(), Some([CompactEntry::Layout { kind: NEWLINE }, CompactEntry::Text { .. }])), "a side with a comment is a row, its members with it: {:?}", row(TriviaSide::Leading));
        assert_eq!(row(TriviaSide::Trailing), None, "a side the header holds whole keeps no row");
        assert_eq!(read_side(&store, place, TriviaSide::Leading), Some(leading.to_vec()));
        assert_eq!(read_side(&store, place, TriviaSide::Trailing), Some(vec![member()]));
        write_held(&store, place, TriviaSide::Trailing, &[]).expect("kept");
        assert_eq!(read_side(&store, place, TriviaSide::Trailing), Some(Vec::new()), "a side replaced with nothing is written, and its codes cleared");
        write_held(&store, place, TriviaSide::Leading, &[text("// y")]).expect("kept");
        assert_eq!(read_side(&store, place, TriviaSide::Leading), Some(vec![text("// y")]), "a write replaces the side whole");
        write_held(&store, place, TriviaSide::Leading, &[member(), member(), member()]).expect("kept");
        assert_eq!((row(TriviaSide::Leading), read_side(&store, place, TriviaSide::Leading)), (None, Some(vec![member(), member(), member()])), "as many members as there are codes are codes, and the row before them is gone");
        write_held(&store, place, TriviaSide::Leading, &[member(), member(), member(), member()]).expect("kept");
        assert_eq!((row(TriviaSide::Leading).map(|row| row.len()), read_side(&store, place, TriviaSide::Leading)), (Some(4), Some(vec![member(), member(), member(), member()])), "one more is a row, whole, and the codes before it are gone");
        let header = |at| crate::arena::ArenaRead::word(&*store.built(), at).expect("a header");
        let stamp = header(read);
        assert_eq!(write_held(&store, Place::record(read), TriviaSide::Trailing, &[member()]), Err(ArenaError::Unwritable(READ_SIDE)), "a read's record keeps the rows its parse placed");
        assert_eq!(header(read), stamp, "a read's record keeps the codes its parse stamped");
    }

    /// The side writes `arena/side-writes.json` holds, each written to a
    /// built record through the kept core and read back as the fixture
    /// holds it; the TypeScript built arena's writer reads the same fixture.
    #[test]
    fn every_side_write_is_kept_as_the_shared_fixture_holds_it() {
        use serde_json::{json, Value};
        let fixture: Value = serde_json::from_str(include_str!("arena/side-writes.json")).expect("the fixture parses");
        let side_of = |name: &str| match name {
            "leading" => TriviaSide::Leading,
            "trailing" => TriviaSide::Trailing,
            "inner" => TriviaSide::Inner,
            other => panic!("no side {other}"),
        };
        let gap = |kinds: crate::layout_kinds::LayoutKinds| -> Value {
            assert_eq!(kinds, crate::layout_kinds::LayoutKinds::NEWLINE, "the probe keeps only newline");
            json!("newline")
        };
        for case in fixture["cases"].as_array().expect("cases") {
            let name = case["name"].as_str().expect("a name");
            let store = TriviaStore::<Probe>::new().with_whitespace(&PROBE_WHITESPACE);
            let at = built_record(&store);
            let own = case["own"].as_bool().expect("own").then(|| {
                let mut chunks = store.built_mut();
                let side = crate::arena::RecordSpace::push(&mut crate::arena::ParsedWriter::new(&mut chunks), &[crate::arena::side::mask::SEPARATOR_KIND, 7]).expect("a side record");
                crate::arena::set_side_of(&mut crate::arena::ParsedWriter::new(&mut chunks), at, side).expect("its header");
                side
            });
            let writes = case["writes"].as_array().expect("writes");
            let entries_of = |write: &Value| -> Vec<TriviaEntry<Probe>> { write["entries"].as_array().expect("entries").iter().map(|entry| entry.as_str().map_or_else(|| text(entry["text"].as_str().expect("a text")), |_| member())).collect() };
            for write in writes {
                write_held(&store, Place::record(at), side_of(write["side"].as_str().expect("a side")), &entries_of(write)).expect("kept");
            }
            let expect = &case["expect"];
            let check = |store: &TriviaStore<Probe>, at: Address, how: &str| {
                let header = crate::arena::cell::HeaderLayout::of(crate::arena::ArenaRead::word(&*store.built(), at).expect("a header")).expect("its layout");
                for side in ["leading", "trailing"] {
                    let codes: Vec<Value> = header.side(side_of(side)).iter().take_while(|kinds| !kinds.is_empty()).map(|&kinds| gap(kinds)).collect();
                    assert_eq!(Value::from(codes), expect["codes"][side], "{name} ({how}): {side} codes");
                }
                for (side, row) in expect["rows"].as_object().expect("rows") {
                    let built = store.built();
                    let kept = kept_row(store, Place::record(at), side_of(side)).map(|kept| {
                        kept.iter()
                            .map(|entry| match *entry {
                                CompactEntry::Layout { kind } if kind == NEWLINE => json!("newline"),
                                CompactEntry::Text { kind, at } => json!({ "text": crate::utf8::string(leaf_text(&*built, at, kind).expect("its text")) }),
                                other => panic!("{name} ({how}): {other:?} is no entry the fixture writes"),
                            })
                            .collect::<Vec<_>>()
                    });
                    assert_eq!(kept.map_or(Value::Null, Value::from), *row, "{name} ({how}): {side} row");
                }
                let side = crate::arena::side_of(&*store.built(), at).expect("its header");
                let rows = rows_of(store, at);
                assert_eq!(rows.is_some(), expect["rowsRecord"].as_bool().expect("rowsRecord"), "{name} ({how}): a side record of rows");
                let under = rows.map_or(Some(side).filter(|&side| side != Address::NONE), |rows| rows.next);
                assert_eq!(under, if expect["under"] == "own" { own } else { None }, "{name} ({how}): the side record under its rows");
            };
            check(&store, at, "side writes");
            if let ([write], None) = (writes.as_slice(), own) {
                let store = TriviaStore::<Probe>::new().with_whitespace(&PROBE_WHITESPACE);
                let entries = Some(entries_of(write));
                let trivia = match side_of(write["side"].as_str().expect("a side")) {
                    TriviaSide::Leading => crate::trivia::NodeTrivia { leading: entries, ..crate::trivia::NodeTrivia::default() },
                    TriviaSide::Trailing => crate::trivia::NodeTrivia { trailing: entries, ..crate::trivia::NodeTrivia::default() },
                    TriviaSide::Inner => crate::trivia::NodeTrivia { inner: entries, ..crate::trivia::NodeTrivia::default() },
                };
                let layout = crate::layout::NodeLayout { trivia: Some(trivia), ..crate::layout::NodeLayout::default() };
                let mut unlinked = |_: &crate::slot::NodeCoordinate| Err::<crate::arena::Linked, _>(ArenaError::Unwritable("a coordinate in a side"));
                let cell = crate::arena::write_record(&mut crate::arena::RecordSink::built(&mut store.built_mut(), &store, &mut unlinked), KindId(2), 2, Some(&layout), |_, _| None, |_, _, _| Ok(())).expect("a record written");
                check(&store, cell.address(), "a record write");
            }
        }
    }

    #[test]
    fn a_side_s_entry_is_kept_in_eight_bytes() {
        assert_eq!(std::mem::size_of::<CompactEntry>(), 8);
    }

    #[test]
    fn a_record_a_layout_member_and_a_text_entry_read_back_as_they_were_written() {
        use crate::trivia::{RecordRef, RecordEntry};
        let store = TriviaStore::<Probe>::new();
        let (place, named) = (Place::record(built_record(&store)), built_record(&store));
        let record = RecordRef { kind: KindId(2), at: named };
        write(&store, place, TriviaSide::Leading, &[TriviaEntry::Record(RecordEntry { record, store: None, as_source: None }), member(), text("// x")]).expect("kept");
        let kept = kept_row(&store, place, TriviaSide::Leading).expect("written");
        assert!(
            matches!(kept[..], [CompactEntry::Record { kind: KindId(2), at }, CompactEntry::Layout { kind: NEWLINE }, CompactEntry::Text { kind: KindId(1), .. }] if at == named),
            "a record by its kind and address, a member by its kind, text by its kind and its TextRef: {kept:?}"
        );
        let read = read_side(&store, place, TriviaSide::Leading);
        assert_eq!(read, Some(vec![TriviaEntry::Record(RecordEntry { record, store: Some(store), as_source: None }), member(), text("// x")]));
    }

    #[test]
    fn a_coordinate_is_refused_and_the_side_keeps_what_it_held() {
        use crate::types::{Span, TreeId};
        let store = TriviaStore::<Probe>::new();
        let place = Place::record(built_record(&store));
        write_held(&store, place, TriviaSide::Leading, &[text("// a")]).expect("kept");
        let coordinate = crate::slot::NodeCoordinate::new(TreeId(1), NodeIndex::new(2), NodeIndex::new(3), Span { start: 0, end: 4 });
        let refused = write_held(&store, place, TriviaSide::Leading, &[member(), TriviaEntry::new(SlotValue::Coord(coordinate))]);
        assert!(matches!(refused, Err(crate::arena::ArenaError::Unwritable(_))), "{refused:?}");
        assert_eq!(read_side(&store, place, TriviaSide::Leading), Some(vec![text("// a")]));
    }

    #[test]
    fn a_coordinate_naming_a_read_s_record_is_kept_as_that_record() {
        use crate::arena::{ParsedWriter, RecordSpace};
        use crate::trivia::{RecordRef, RecordEntry};
        use crate::types::{NodeId, Span, TreeId};
        let store = TriviaStore::<Probe>::new();
        let read = ParsedWriter::new(&mut store.built_mut()).push(&[u32::from(KindId(2).0), 0]).expect("a read's record");
        let mut coordinate = crate::slot::NodeCoordinate::new(TreeId(1), NodeIndex::new(2), NodeIndex::new(3), Span { start: 0, end: 4 }).named(Some(NodeId::record(read.0)));
        coordinate.kind = Some(KindId(2));
        let place = Place::record(built_record(&store));
        write_held(&store, place, TriviaSide::Leading, &[TriviaEntry::new(SlotValue::Coord(coordinate))]).expect("kept");
        assert_eq!(read_side(&store, place, TriviaSide::Leading), Some(vec![TriviaEntry::Record(RecordEntry { record: RecordRef { kind: KindId(2), at: read }, store: Some(store.clone()), as_source: None })]));
    }

    #[test]
    fn a_text_entry_s_text_ref_lives_until_its_side_is_replaced() {
        let store = TriviaStore::<Probe>::new();
        let place = Place::record(built_record(&store));
        write_held(&store, place, TriviaSide::Leading, &[text("// a"), text("// b")]).expect("kept");
        let chunk = text_chunk(&store, place, TriviaSide::Leading);
        assert_eq!(store.built().text_live(chunk), Some(2));
        write_held(&store, place, TriviaSide::Leading, &[member()]).expect("kept");
        assert_eq!(store.built().text_live(chunk), Some(0), "the replaced side frees its TextRefs, the chunk left with none live");
    }

    #[test]
    fn a_first_written_side_is_a_side_record_of_rows_over_the_record_s_own() {
        let store = TriviaStore::<Probe>::new();
        let at = built_record(&store);
        let own = {
            let mut chunks = store.built_mut();
            let side = crate::arena::RecordSpace::push(&mut crate::arena::ParsedWriter::new(&mut chunks), &[crate::arena::side::mask::SEPARATOR_KIND, 7]).expect("a side record");
            crate::arena::set_side_of(&mut crate::arena::ParsedWriter::new(&mut chunks), at, side).expect("its header");
            side
        };
        write_held(&store, Place::record(at), TriviaSide::Leading, &[text("// a")]).expect("kept");
        let rows = rows_of(&store, at).expect("a side record of rows");
        assert_eq!(rows.next, Some(own), "it names the side record it was written over");
        let side = crate::arena::SideRecord::read(&*store.built(), crate::arena::side_of(&*store.built(), at).expect("its header")).expect("its fields");
        assert_eq!(side.separator_kind, Some(KindId(7)), "the record reads its other fields through it");
    }

    #[test]
    fn a_rewritten_row_held_once_keeps_its_side_record_and_gives_the_old_row_back() {
        let store = TriviaStore::<Probe>::new();
        let at = built_record(&store);
        let place = Place::record(at);
        write_held(&store, place, TriviaSide::Leading, &[text("// a")]).expect("kept");
        let side = crate::arena::side_of(&*store.built(), at).expect("its header");
        let chunk = text_chunk(&store, place, TriviaSide::Leading);
        write_held(&store, place, TriviaSide::Leading, &[text("// b"), text("// c")]).expect("kept");
        assert_eq!(crate::arena::side_of(&*store.built(), at).expect("its header"), side, "rewritten in place");
        assert_eq!(read_side(&store, place, TriviaSide::Leading), Some(vec![text("// b"), text("// c")]));
        assert_eq!(store.built().text_live(chunk), Some(2), "the old row's TextRef freed, the new row's two live");
    }

    #[test]
    fn a_row_written_again_with_no_more_entries_is_written_over_its_run_and_a_longer_one_pays_one_new_run() {
        let store = TriviaStore::<Probe>::new();
        let at = built_record(&store);
        let place = Place::record(at);
        let run = || rows_of(&store, at).and_then(|rows| rows.leading).expect("a leading row");
        write_held(&store, place, TriviaSide::Leading, &[text("// a"), text("// b")]).expect("kept");
        let (first, chunk) = (run(), text_chunk(&store, place, TriviaSide::Leading));
        write_held(&store, place, TriviaSide::Leading, &[text("// c"), text("// d")]).expect("kept");
        assert_eq!(run(), first, "as many entries: written over");
        assert_eq!(store.built().text_live(chunk), Some(2), "the old entries' TextRefs freed");
        write_held(&store, place, TriviaSide::Leading, &[text("// e")]).expect("kept");
        assert_eq!(run(), first, "fewer entries: written over");
        assert_eq!(read_side(&store, place, TriviaSide::Leading), Some(vec![text("// e")]), "the shorter length stored");
        write_held(&store, place, TriviaSide::Leading, &[text("// f"), text("// g")]).expect("kept");
        let grown = run();
        assert_ne!(grown, first, "more entries than the stored length: one new run");
        assert_eq!(store.built_mut().count_of(first.address()).ok(), Some(0), "the outgrown run released");
        write_held(&store, place, TriviaSide::Leading, &[text("// h"), text("// i")]).expect("kept");
        assert_eq!(run(), grown, "the new run written over in turn");
        assert_eq!(read_side(&store, place, TriviaSide::Leading), Some(vec![text("// h"), text("// i")]));
    }

    #[test]
    fn a_record_left_with_no_row_names_the_side_record_under_its_rows_again() {
        let store = TriviaStore::<Probe>::new().with_whitespace(&PROBE_WHITESPACE);
        let at = built_record(&store);
        write_held(&store, Place::record(at), TriviaSide::Leading, &[text("// a")]).expect("kept");
        assert!(rows_of(&store, at).is_some());
        write_held(&store, Place::record(at), TriviaSide::Leading, &[member()]).expect("kept");
        assert_eq!(crate::arena::side_of(&*store.built(), at).expect("its header"), Address::NONE, "the header's code holds the side whole, so no row is left");
        assert_eq!(read_side(&store, Place::record(at), TriviaSide::Leading), Some(vec![member()]));
    }
}
