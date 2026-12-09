//! One slot's cell in a record: one word, an address and the edges its
//! site marks changed, whose form is the kind of chunk the address lies in
//! (`Cell::decode`), the same in a record a read wrote and a built one. A
//! decode bounds-checks every word and refuses any word no writer writes,
//! so a malformed cell is an error, never a read outside its record.

use super::side::HolderRows;
use super::site::CellSite;
use super::{Address, ArenaError, ArenaRead, CellShape, ChunkKind, RecordShape};
use crate::layout_kinds::LayoutKinds;
use crate::record::HEADER_WORDS;
use crate::slot::ChangedEdges;
use crate::types::{KindId, Span};

/// The flags a record header holds above its kind field.
pub mod flag {
    /// A link record: it names a parsed node of another tree.
    pub const LINK: u32 = 1;
    /// The bits the flags take above the kind field. The record's layout
    /// codes take the bits above them (`HeaderLayout`).
    pub const BITS: u32 = 1;
}

/// The bit a record's header holds once the record's count reached zero:
/// the word's top bit, above its kind, its flags and its layout codes. A
/// view that reads the record refuses on it.
pub const RELEASED: u32 = 1 << 31;

/// The layout a record's header word holds above its flags, each value a
/// `LayoutKinds::code`: up to three for its leading side, then one for its
/// trailing side. A built record's are the gap members at the head of each
/// side a write gave it, read before what the store's row holds for the
/// side (`TriviaStore`); a read's record's is the blank-line kind its parse
/// set the item after it apart with, as its trailing side's whole
/// (`Hydration::set_apart`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct HeaderLayout {
    pub leading: [LayoutKinds; LEADING_CODES],
    pub trailing: LayoutKinds,
}

/// The layout codes a header holds for a record's leading side
/// (`HeaderLayout::leading`).
pub const LEADING_CODES: usize = 3;

/// The layout codes a header holds for a record's trailing side, its one
/// `HeaderLayout::trailing`.
pub const TRAILING_CODES: usize = 1;

impl HeaderLayout {
    /// The layout `word`, a header whose kind field takes `bits` bits,
    /// holds.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a code past the widest layout kind.
    pub fn of(word: u32, bits: u32) -> Result<Self, ArenaError> {
        let codes = word >> (bits + flag::BITS);
        let at = |n: u32| {
            let code = (codes >> (n * LayoutKinds::CODE_BITS)) & ((1 << LayoutKinds::CODE_BITS) - 1);
            LayoutKinds::of_code(code).ok_or(malformed("header layout code", code))
        };
        Ok(Self { leading: [at(0)?, at(1)?, at(2)?], trailing: at(3)? })
    }

    /// `word`, a header whose kind field takes `bits` bits, holding this
    /// layout in place of its own.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for a value that is not one layout kind, or
    /// codes that would reach the header's released bit (`RELEASED`).
    pub fn onto(self, word: u32, bits: u32) -> Result<u32, ArenaError> {
        let shift = bits + flag::BITS;
        let values = [self.leading[0], self.leading[1], self.leading[2], self.trailing];
        let width = LayoutKinds::CODE_BITS * u32::try_from(values.len()).unwrap_or(u32::MAX);
        if shift + width > RELEASED.trailing_zeros() {
            return Err(ArenaError::Unwritable("a header whose kind field leaves no room for its layout codes below its released bit"));
        }
        let codes = values.iter().enumerate().try_fold(0u32, |codes, (n, value)| {
            let code = value.code().ok_or(ArenaError::Unwritable("a header layout value of more than one kind"))?;
            Ok::<_, ArenaError>(codes | code << (u32::try_from(n).unwrap_or(u32::MAX) * LayoutKinds::CODE_BITS))
        })?;
        Ok((word & (((1 << shift) - 1) | RELEASED)) | codes << shift)
    }

    /// Whether this layout keeps no value on any side.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.leading.iter().all(|gap| gap.is_empty()) && self.trailing.is_empty()
    }

    /// The values this layout keeps for `side`, in order: three for the
    /// leading side, one for the trailing side, none for any other.
    #[must_use]
    pub fn side(&self, side: crate::trivia_table::TriviaSide) -> &[LayoutKinds] {
        match side {
            crate::trivia_table::TriviaSide::Leading => &self.leading,
            crate::trivia_table::TriviaSide::Trailing => std::slice::from_ref(&self.trailing),
            crate::trivia_table::TriviaSide::Inner => &[],
        }
    }

    /// The values this layout keeps for `side`, to write (`side`).
    pub fn side_mut(&mut self, side: crate::trivia_table::TriviaSide) -> &mut [LayoutKinds] {
        match side {
            crate::trivia_table::TriviaSide::Leading => &mut self.leading,
            crate::trivia_table::TriviaSide::Trailing => std::slice::from_mut(&mut self.trailing),
            crate::trivia_table::TriviaSide::Inner => &mut [],
        }
    }
}

/// A link record's words: its header, then the address of the read's
/// record that holds the node it names, that node's site there
/// (`NodeId::packed_site`), 0 for the content that shares the record's own
/// row, and the node's byte span.
pub const LINK_WORDS: u32 = 5;

/// The chunk-0 offset a built blank arm names: all ones, so the arm is apart
/// from word 0, an unset slot, and from every unit's kind.
pub const BLANK_UNIT: u32 = super::CHUNK_WORDS - 1;

/// The kind a packed kind field of `bits` bits in `word` holds: all-ones is
/// `ERROR`.
#[must_use]
pub fn kind_field(word: u32, bits: u32) -> KindId {
    let mask = (1u32 << bits) - 1;
    match word & mask {
        k if k == mask => KindId::ERROR,
        #[allow(clippy::cast_possible_truncation, reason = "a kind field is at most 16 bits")]
        k => KindId(k as u16),
    }
}

/// `kind` as a kind field of `bits` bits.
///
/// # Errors
///
/// `ArenaError::Malformed` for a kind the field cannot hold below all-ones.
pub fn with_kind(kind: KindId, bits: u32) -> Result<u32, ArenaError> {
    let mask = (1u32 << bits) - 1;
    match kind {
        KindId::ERROR => Ok(mask),
        kind if u32::from(kind.0) < mask => Ok(u32::from(kind.0)),
        kind => Err(malformed("kind field", u32::from(kind.0))),
    }
}

/// The kind and the flags of a record header word whose kind field takes
/// `bits` bits; its layout codes above them are `HeaderLayout`'s.
#[must_use]
pub fn header_of(word: u32, bits: u32) -> (KindId, u32) {
    (kind_field(word, bits), (word >> bits) & ((1 << flag::BITS) - 1))
}

/// What one cell holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Cell {
    /// The slot holds nothing.
    Absent,
    /// A leaf, which has no record: its kind and the address of its
    /// `TextRef`, which names its text, a read's slice of its source or a
    /// built whole string; and the edges whose neighbour this holder
    /// changed, a fact of this site, held here and never in the leaf.
    Leaf { kind: KindId, text: Address, changed: ChangedEdges },
    /// Captured text: the address of its `TextRef`, of the blank kind.
    Text { text: Address },
    /// A child with a record of its own: a built record, or a record a read
    /// left, which a built record names as it names a built one for an
    /// untouched parsed child. `changed` is the edges whose neighbour this
    /// holder changed: a fact of this site, held here and never in the
    /// child's record, so two holders of one record can differ.
    Child { kind: KindId, at: Address, changed: ChangedEdges },
    /// A unit, which carries no text. `KindId::BLANK` is a blank arm.
    Unit { kind: KindId },
    /// A parsed leaf as a render names it: the address of its `TextRef`, and
    /// `id`, its holder's own node for a leaf that shares it, else its
    /// holder's cell site.
    NamedLeaf { kind: KindId, text: Address, id: crate::types::NodeId },
    /// A parsed unit as a render names it, by `id` as `NamedLeaf` is.
    NamedUnit { kind: KindId, id: crate::types::NodeId },
    /// A node a read left with no record of its own, which a built record
    /// holds through the link record at `at`: `name`, its holder and its
    /// site there, its byte span, whose text is its source's, and the edges
    /// whose neighbour this holder changed. Its sides are its row's.
    ReadLeaf { kind: KindId, at: Address, name: crate::types::NodeId, span: Span, changed: ChangedEdges },
}

fn malformed(what: &'static str, word: u32) -> ArenaError {
    ArenaError::Malformed { what, word }
}

fn kind(word: u32) -> Result<KindId, ArenaError> {
    u16::try_from(word).map(KindId).map_err(|_| malformed("cell kind", word))
}

/// A kind a leaf, child or coordinate names: never the blank kind, which
/// marks a captured string or a blank arm.
fn named_kind(word: u32) -> Result<KindId, ArenaError> {
    kind(word).and_then(|kind| if kind == KindId::BLANK { Err(malformed("cell kind", word)) } else { Ok(kind) })
}

fn span(start: u32, end: u32) -> Result<Span, ArenaError> {
    if start <= end { Ok(Span { start, end }) } else { Err(malformed("cell span end", end)) }
}

/// A site's changed edges as one word: leading 1 and trailing 2.
fn changed_word(changed: ChangedEdges) -> u32 {
    u32::from(changed.leading) | u32::from(changed.trailing) << 1
}

fn read_changed(word: u32) -> Result<ChangedEdges, ArenaError> {
    if word >= 4 {
        return Err(malformed("child changed edges", word));
    }
    Ok(ChangedEdges { leading: word & 1 != 0, trailing: word & 2 != 0 })
}

fn record(word: u32) -> Result<Address, ArenaError> {
    if word == Address::NONE.0 { Err(malformed("cell record address", word)) } else { Ok(Address(word)) }
}

/// One cell of a record, a builder's or a read's, as its one word holds
/// it (`Cell::decode`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(transparent)]
pub struct CellWord(pub u32);

impl CellWord {
    /// The built cell naming the entry at `at`, a record, a run or a leaf
    /// entry, with the edges `changed` its site marks.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for address 0 or one past what a cell holds.
    pub fn of(at: Address, changed: ChangedEdges) -> Result<CellWord, ArenaError> {
        if at.0 >> 30 != 0 || at == Address::NONE {
            return Err(ArenaError::Unwritable("an address past what a built cell holds"));
        }
        Ok(CellWord(at.0 << 2 | changed_word(changed)))
    }

    /// The built cell of a unit of `kind`: its kind as an address in chunk 0,
    /// and the blank arm the reserved offset (`BLANK_UNIT`).
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for a kind at or past the reserved offset.
    pub fn unit(kind: KindId) -> Result<CellWord, ArenaError> {
        if kind == KindId::BLANK {
            return Ok(CellWord(BLANK_UNIT << 2));
        }
        if u32::from(kind.0) >= BLANK_UNIT {
            return Err(ArenaError::Unwritable("a unit kind past what a built cell holds"));
        }
        Ok(CellWord(u32::from(kind.0) << 2))
    }

    /// The address of what this cell names: a record, a run or a leaf
    /// entry, or in chunk 0 a unit's kind; address 0 for an unset cell.
    #[must_use]
    pub(crate) const fn address(self) -> Address {
        Address(self.0 >> 2)
    }

    /// The edges its site marks, as the word holds them: leading 1,
    /// trailing 2.
    #[must_use]
    pub(crate) const fn edges(self) -> u32 {
        self.0 & 3
    }
}

impl Cell {
    /// The kind a cell names: blank for captured text, none when absent.
    #[must_use]
    pub const fn kind(self) -> Option<KindId> {
        match self {
            Cell::Absent => None,
            Cell::Text { .. } => Some(KindId::BLANK),
            Cell::Leaf { kind, .. } | Cell::Child { kind, .. } | Cell::Unit { kind } | Cell::NamedLeaf { kind, .. } | Cell::NamedUnit { kind, .. } | Cell::ReadLeaf { kind, .. } => Some(kind),
        }
    }

    /// The cell `cell` names in `arena`, a record header's kind field taking
    /// `bits` bits: absent for word 0, an unset slot; a unit for an address
    /// in chunk 0, whose word is the unit's kind, the blank arm at
    /// `BLANK_UNIT`; in a word chunk, a record, or a link record naming a
    /// read's node's record (`Child`) or, with none, the node itself
    /// (`ReadLeaf`); in a `TextRef` chunk, a leaf of the `TextRef`'s kind, or
    /// captured text for the blank kind.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for an address in no chunk or past what the
    /// arena wrote; `ArenaError::Malformed` for any word no writer writes,
    /// a cell naming a pool entry among them.
    pub fn decode(cell: CellWord, arena: &dyn ArenaRead, bits: u32) -> Result<Cell, ArenaError> {
        let CellWord(word) = cell;
        if word == 0 {
            return Ok(Cell::Absent);
        }
        let edges = cell.edges();
        let changed = read_changed(edges)?;
        let at = cell.address();
        match arena.chunk_kind(at.chunk()) {
            Some(ChunkKind::Units) if edges != 0 => Err(malformed("unit cell edges", word)),
            Some(ChunkKind::Units) if at.word() == BLANK_UNIT => Ok(Cell::Unit { kind: KindId::BLANK }),
            Some(ChunkKind::Units) => Ok(Cell::Unit { kind: named_kind(at.word())? }),
            Some(ChunkKind::TextRefs) => match arena.text_ref_kind(at)? {
                KindId::BLANK if edges == 0 => Ok(Cell::Text { text: at }),
                KindId::BLANK => Err(malformed("text cell edges", word)),
                kind => Ok(Cell::Leaf { kind, text: at, changed }),
            },
            Some(ChunkKind::Words) => {
                let header = arena.words(at, HEADER_WORDS)?;
                match header_of(header[0], bits) {
                    (KindId::BLANK, _) => Err(malformed("cell kind", header[0])),
                    (kind, 0) => Ok(Cell::Child { kind, at, changed }),
                    (kind, flag::LINK) => linked(arena, at, kind, changed),
                    (_, flags) => Err(malformed("record flags", flags)),
                }
            }
            Some(ChunkKind::Strings) => Err(malformed("a cell naming a pool entry", word)),
            None => Err(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: 1 }),
        }
    }
}

/// The cell the link record at `at` of `kind` names, with the edges its
/// holder's cell marks.
fn linked(arena: &dyn ArenaRead, at: Address, kind: KindId, changed: ChangedEdges) -> Result<Cell, ArenaError> {
    let words = arena.words(at, LINK_WORDS)?;
    let holder = record(words[1])?.0;
    let name = crate::types::NodeId::of_packed(holder, words[2]).ok_or(malformed("link site", words[2]))?;
    Ok(Cell::ReadLeaf { kind, at, name, span: span(words[3], words[4])?, changed })
}

/// The kind and byte span of the node `name` names, as its holder gives
/// them: its holder's own row for no site; else the `TextRef` of the leaf
/// its holder's cell at its site names, or the row describing the cell, a
/// unit's that keeps one.
///
/// # Errors
///
/// `ArenaError::Malformed` for a site naming no leaf and no kept row, and
/// what reading the holder's cell or rows refuses.
pub(super) fn held_node(arena: &dyn ArenaRead, name: crate::types::NodeId, bits: u32) -> Result<(KindId, Span), ArenaError> {
    let holder = record(name.address())?;
    let mut rows = HolderRows::new(arena, holder, bits);
    let Some([word, item]) = name.site() else { return rows.row(crate::types::NodeIndex(1)) };
    let cell = site_cell(arena, holder, word, item)?;
    if cell.address().chunk() != 0 && arena.chunk_kind(cell.address().chunk()) == Some(ChunkKind::TextRefs) {
        let text = arena.text_ref_at(cell.address())?;
        return Ok((text.kind(), text_span(text).ok_or(malformed("a link site naming a whole string", word))?));
    }
    rows.site(CellSite { word, item })?.map(|(_, kind, span)| (kind, span)).ok_or(malformed("a link site naming no row", word))
}

/// The byte span a read's `TextRef` names in its source: a slice's.
#[must_use]
pub fn text_span(text: super::TextRef) -> Option<Span> {
    match text {
        super::TextRef::Slice { offset, len, .. } => Some(Span { start: offset, end: offset.checked_add(len)? }),
        super::TextRef::Whole { .. } => None,
    }
}

/// The cell at `word`, item `item`, of the record at `holder`: the cell
/// alone in its slot, or an item of the list the slot's cell names, a cell
/// naming a word chunk at a site being a list's, since a site names a node
/// with no record of its own.
fn site_cell(arena: &dyn ArenaRead, holder: Address, word: u32, item: u32) -> Result<CellWord, ArenaError> {
    if word < HEADER_WORDS {
        return Err(malformed("link site word", word));
    }
    let held = CellWord(arena.word(holder.offset(word).ok_or(malformed("link site word", word))?)?);
    if held.0 != 0 && arena.chunk_kind(held.address().chunk()) == Some(ChunkKind::Words) {
        let list = ListCell::of_word(held, arena)?;
        let found = list.items(arena, 1)?.nth(item as usize).and_then(|item| item.first().copied());
        return found.map(CellWord).ok_or(malformed("link site item", item));
    }
    if item != 0 {
        return Err(malformed("link site item", item));
    }
    Ok(held)
}

/// A list slot's cell: the address of its run of item cells and the items
/// in it. An empty list has no run.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ListCell {
    pub run: Address,
    pub len: u32,
}

impl ListCell {
    pub const EMPTY: ListCell = ListCell { run: Address::NONE, len: 0 };

    /// The one word a list cell holds for the run at `run`, whose first word
    /// is the list's length: the run's address above two zero bits.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for an address past what a list cell holds.
    pub fn word(run: Address) -> Result<CellWord, ArenaError> {
        CellWord::of(run, ChangedEdges::default())
    }

    /// The list a list cell `word` names in `arena`: its run's address,
    /// whose first word is the list's length, each item's cell after it (a
    /// built record's one word, a parsed record's its slot's run); word 0
    /// for an empty list.
    ///
    /// # Errors
    ///
    /// What reading the run's length refuses, and `ArenaError::Malformed` for
    /// changed edges on a list cell, a run of no items, or one that names no
    /// word after its length.
    pub fn of_word(cell: CellWord, arena: &dyn ArenaRead) -> Result<ListCell, ArenaError> {
        match run_of(cell)? {
            None => Ok(ListCell::EMPTY),
            Some(run) => Self::of_run(run, arena),
        }
    }

    /// The list whose run starts at `run` in `arena`, its first word the
    /// list's length.
    ///
    /// # Errors
    ///
    /// What reading the run's length refuses, and `ArenaError::Malformed` for
    /// a run of no items, or one that names no word after its length.
    pub(super) fn of_run(run: Address, arena: &dyn ArenaRead) -> Result<ListCell, ArenaError> {
        let len = arena.word(run)?;
        if len == 0 {
            return Err(malformed("list length", len));
        }
        Ok(ListCell { run: run.offset(1).ok_or(malformed("list run address", run.0))?, len })
    }
    /// Each item's `item_width` words, read from the run in `arena`.
    pub fn items(self, arena: &dyn ArenaRead, item_width: u32) -> Result<std::slice::ChunksExact<'_, u32>, ArenaError> {
        if self.len == 0 {
            return Ok([].chunks_exact(item_width.max(1) as usize));
        }
        let total = run_words(self.len, item_width)?;
        Ok(arena.words(self.run, total)?.chunks_exact(item_width as usize))
    }
}

/// The run a list cell names, none for an empty list.
fn run_of(cell: CellWord) -> Result<Option<Address>, ArenaError> {
    match cell {
        CellWord(0) => Ok(None),
        cell if cell.edges() != 0 => Err(malformed("list cell edges", cell.0)),
        cell => Ok(Some(cell.address())),
    }
}

/// What a walk over a built record's cells visits for a list slot.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Lists {
    /// Each item's cell in its run.
    Items,
    /// The list cell naming its run, word 0 for an empty list, its edges
    /// checked as `ListCell::of_word` checks them.
    Runs,
}

/// Visits each cell of the built record at `at`, of shape `record`, with its
/// slot's shape, its item and its word, undecoded: a slot's one word as item
/// 0, and a list slot's as `lists` says.
///
/// # Errors
///
/// What reading the record or a run refuses, and `ArenaError::Malformed`
/// for a cell word past the record or a list cell `ListCell::of_word`
/// refuses; and what `visit` refuses.
pub(super) fn built_cells(arena: &dyn ArenaRead, at: Address, record: RecordShape, lists: Lists, mut visit: impl FnMut(CellShape, u32, CellWord) -> Result<(), ArenaError>) -> Result<(), ArenaError> {
    let words = arena.words(at, record.built_words.max(HEADER_WORDS))?;
    for &shape in record.cells {
        let word = CellWord(*words.get(shape.built as usize).ok_or(malformed("cell word", shape.built))?);
        if shape.run.is_none() {
            visit(shape, 0, word)?;
            continue;
        }
        if lists == Lists::Runs {
            run_of(word)?;
            visit(shape, 0, word)?;
            continue;
        }
        for (item, n) in ListCell::of_word(word, arena)?.items(arena, 1)?.zip(0..) {
            visit(shape, n, CellWord(item[0]))?;
        }
    }
    Ok(())
}

/// What a walk over a parsed record's cells visits: each cell, decoded,
/// with its slot's shape and its item, and each list slot's run, at the
/// entry its list cell names, its length word.
#[derive(Debug, Clone, Copy)]
pub(super) enum ParsedCell {
    Cell(CellShape, u32, Cell),
    Run(Address),
}

/// Visits each cell of the parsed record at `at`, of shape `record`, a
/// record header's kind field taking `bits` bits: a slot's one cell as item
/// 0, and a list slot's run, then each of its items' cells.
///
/// # Errors
///
/// What reading the record or a run or decoding a cell refuses, and
/// `ArenaError::Malformed` for a cell word past the record; and what
/// `visit` refuses.
pub(super) fn parsed_cell_walk(arena: &dyn ArenaRead, at: Address, record: RecordShape, bits: u32, mut visit: impl FnMut(ParsedCell) -> Result<(), ArenaError>) -> Result<(), ArenaError> {
    let words = arena.words(at, record.words.max(HEADER_WORDS))?;
    for &shape in record.cells {
        let word = CellWord(*words.get(shape.word as usize).ok_or(malformed("cell word", shape.word))?);
        let Some(width) = shape.run else {
            visit(ParsedCell::Cell(shape, 0, Cell::decode(word, arena, bits)?))?;
            continue;
        };
        if let Some(run) = run_of(word)? {
            visit(ParsedCell::Run(run))?;
        }
        for (item, n) in ListCell::of_word(word, arena)?.items(arena, width)?.zip(0..) {
            visit(ParsedCell::Cell(shape, n, Cell::decode(CellWord(item[0]), arena, bits)?))?;
        }
    }
    Ok(())
}

fn run_words(len: u32, item_width: u32) -> Result<u32, ArenaError> {
    if item_width == 0 {
        return Err(malformed("list item width", 0));
    }
    len.checked_mul(item_width).ok_or(malformed("list length", len))
}


#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::built_image::{built_cell, BuiltImage};
    use crate::arena::{Arena, TextRef};
    use crate::record::form;

    const BITS: u32 = 9;

    #[test]
    fn a_layout_written_onto_a_released_header_keeps_the_released_bit_below_which_its_codes_stop() {
        let layout = HeaderLayout { leading: [LayoutKinds::NEWLINE; LEADING_CODES], trailing: LayoutKinds::NEWLINE };
        let header = with_kind(KindId(7), BITS).expect("a kind") | RELEASED;
        let written = layout.onto(header, BITS).expect("a layout");
        assert_eq!((written & RELEASED, kind_field(written, BITS), HeaderLayout::of(written, BITS).expect("a layout")), (RELEASED, KindId(7), layout));
        let widest = u32::BITS - 1 - flag::BITS - LayoutKinds::CODE_BITS * u32::try_from(LEADING_CODES + TRAILING_CODES).expect("a count");
        assert!(layout.onto(0, widest).is_ok(), "codes reaching just below the released bit");
        assert!(layout.onto(0, widest + 1).is_err(), "codes that would reach the released bit");
    }

    #[test]
    fn a_cell_words_address_and_edges_read_back_as_it_was_made() {
        let at = Address::new(3, 40).expect("an address");
        let leading = CellWord::of(at, ChangedEdges { leading: true, trailing: false }).expect("a cell");
        assert_eq!((leading.address(), leading.edges()), (at, 1));
        let both = CellWord::of(at, ChangedEdges { leading: true, trailing: true }).expect("a cell");
        assert_eq!((both.address(), both.edges()), (at, 3));
        let unit = CellWord::unit(KindId(5)).expect("a unit");
        assert_eq!((unit.address(), unit.edges()), (Address(5), 0));
        assert_eq!((CellWord(0).address(), CellWord(0).edges()), (Address::NONE, 0));
    }

    #[test]
    fn a_built_records_cells_are_walked_a_list_slots_as_its_items_or_as_the_cell_naming_its_run() {
        const CELLS: &[CellShape] = &[
            CellShape { word: 2, width: 3, run: None, forms: form::NODE, built: 2, key: "_child", ..CellShape::BARE },
            CellShape { word: 5, width: 1, run: Some(3), forms: form::NODE, built: 3, key: "_items", ..CellShape::BARE },
            CellShape { word: 6, width: 3, run: None, forms: form::NODE, built: 4, key: "_unset", ..CellShape::BARE },
        ];
        let record = RecordShape { words: 9, built_words: 5, cells: CELLS, ..RecordShape::BARE };
        let mut image = BuiltImage::new(BITS);
        let leaf = image.record(KindId(6), HEADER_WORDS, &[]);
        let child = built_cell(leaf, ChangedEdges { leading: true, trailing: false });
        let items = [built_cell(leaf, ChangedEdges::default()), built_cell(leaf, ChangedEdges { leading: false, trailing: true })];
        let run = image.run(&items);
        let full = image.record(KindId(5), 5, &[(2, child), (3, run)]);
        let empty = image.record(KindId(5), 5, &[(2, child)]);
        let walk = |at: Address, lists: Lists| {
            let mut cells = Vec::new();
            built_cells(&image, at, record, lists, |shape, item, word| {
                cells.push((shape.key, item, word.0));
                Ok(())
            })
            .expect("a walk");
            cells
        };
        assert_eq!(walk(full, Lists::Items), vec![("_child", 0, child), ("_items", 0, items[0]), ("_items", 1, items[1]), ("_unset", 0, 0)]);
        assert_eq!(walk(full, Lists::Runs), vec![("_child", 0, child), ("_items", 0, run), ("_unset", 0, 0)]);
        assert_eq!(walk(empty, Lists::Items), vec![("_child", 0, child), ("_unset", 0, 0)], "an empty list has no items");
        assert_eq!(walk(empty, Lists::Runs), vec![("_child", 0, child), ("_items", 0, 0), ("_unset", 0, 0)], "and its cell is word 0");
    }

    #[test]
    fn a_run_is_read_from_its_address_as_from_the_list_cell_naming_it() {
        let mut image = BuiltImage::new(BITS);
        let leaf = image.record(KindId(6), HEADER_WORDS, &[]);
        let run = image.run(&[built_cell(leaf, ChangedEdges::default())]);
        assert_eq!(ListCell::of_run(CellWord(run).address(), &image), ListCell::of_word(CellWord(run), &image));
        let empty = BuiltImage::words(&mut image, &[0, 0]);
        assert_eq!(ListCell::of_run(empty, &image), Err(malformed("list length", 0)));
    }

    /// The fixture `cell-forms.json`, which the TypeScript cell decoder is
    /// pinned to as well.
    fn fixture() -> serde_json::Value {
        serde_json::from_str(include_str!("cell-forms.json")).expect("the fixture parses")
    }

    fn fixture_number(entry: &serde_json::Value, key: &str) -> u32 {
        u32::try_from(entry[key].as_u64().unwrap_or_else(|| panic!("{key} in {entry}"))).expect("a word")
    }

    fn fixture_numbers<T: TryFrom<u64>>(entry: &serde_json::Value, key: &str) -> Vec<T> {
        let number = |value: &serde_json::Value| T::try_from(value.as_u64().unwrap_or_else(|| panic!("a number in {key}"))).unwrap_or_else(|_| panic!("a {key} number in range"));
        entry[key].as_array().unwrap_or_else(|| panic!("{key} in {entry}")).iter().map(number).collect()
    }

    fn fixture_entries<'a>(fixture: &'a serde_json::Value, key: &str) -> &'a Vec<serde_json::Value> {
        fixture[key].as_array().unwrap_or_else(|| panic!("{key} in the fixture"))
    }

    fn fixture_changed(entry: &serde_json::Value) -> ChangedEdges {
        ChangedEdges { leading: entry["leading"].as_bool().expect("leading"), trailing: entry["trailing"].as_bool().expect("trailing") }
    }

    /// An entry of the fixture's cells or links: its cell, as its fields
    /// name it.
    fn fixture_cell(entry: &serde_json::Value) -> Cell {
        let n = |key: &str| fixture_number(entry, key);
        let kind = || KindId(u16::try_from(n("kind")).expect("a kind"));
        match entry["form"].as_str().expect("a form") {
            "absent" => Cell::Absent,
            "unit" => Cell::Unit { kind: kind() },
            "child" => Cell::Child { kind: kind(), at: Address(n("at")), changed: fixture_changed(entry) },
            "leaf" => Cell::Leaf { kind: kind(), text: Address(n("text")), changed: fixture_changed(entry) },
            "text" => Cell::Text { text: Address(n("text")) },
            "linkedLeaf" => Cell::ReadLeaf {
                kind: kind(),
                at: Address(n("at")),
                name: match entry["site"].as_array().map(|site| [0, 1].map(|at| u32::try_from(site[at].as_u64().expect("a site number")).expect("a site number"))) {
                    Some([word, item]) => crate::types::NodeId::leaf(n("holder"), word, item),
                    None => crate::types::NodeId::record(n("holder")),
                },
                span: Span { start: n("start"), end: n("spanEnd") },
                changed: fixture_changed(entry),
            },
            other => panic!("no cell form {other}"),
        }
    }

    fn cell_of(at: Address) -> u32 {
        built_cell(at, ChangedEdges::default())
    }

    /// The arena the fixture's cells name, as a test writes it: its pool
    /// entries, a read's source first; its `TextRef`s, built leaves' and
    /// captured text's whole, a read's leaves' and captured text's slices of
    /// its source, a missing leaf's of no bytes; then a built record naming
    /// a whole leaf, the run of a built list, the run of a read's list of two
    /// leaves, the read's record holding a leaf, that list and captured
    /// text, and the links naming that record's nodes. Its chunks are the
    /// fixture's.
    fn fixture_arena() -> (serde_json::Value, BuiltImage) {
        let fixture = fixture();
        let mut image = BuiltImage::new(fixture_number(&fixture, "kindBits"));
        let entries: Vec<Address> = fixture_entries(&fixture, "entries")
            .iter()
            .map(|entry| {
                let at = image.entry(entry["text"].as_str().expect("a text"));
                assert_eq!(at.0, fixture_number(entry, "entry"), "{entry}");
                at
            })
            .collect();
        let [source, name, ab, error] = entries[..] else { panic!("the fixture's four entries") };
        let whole = |kind: KindId, entry: Address| TextRef::Whole { kind, entry };
        let slice = |kind: u16, offset: u32, len: u32| TextRef::Slice { kind: KindId(kind), entry: source, offset, len };
        let [name, ab, _, fn_name, param, missing, keyword] = [whole(KindId(16), name), whole(KindId::BLANK, ab), whole(KindId::ERROR, error), slice(12, 3, 4), slice(16, 8, 2), slice(17, 13, 0), slice(0, 0, 2)].map(|text| image.text_ref(&text));
        let child = image.record(KindId(14), 3, &[(2, built_cell(name, ChangedEdges { leading: true, trailing: false }))]);
        image.run(&[cell_of(child), cell_of(ab)]);
        let list = image.run(&[cell_of(param), cell_of(missing)]);
        let holder = image.record(KindId(20), HEADER_WORDS + 3, &[(2, cell_of(fn_name)), (3, list), (4, cell_of(keyword))]);
        for entry in fixture_entries(&fixture, "links") {
            let Cell::ReadLeaf { kind, at, name, span, .. } = fixture_cell(entry) else { panic!("{entry} is no link") };
            assert_eq!(name.address(), holder.0, "{entry}");
            assert_eq!(image.link(kind, name, span), at, "{entry}");
            assert_eq!(ArenaRead::words(&image, at, LINK_WORDS).map(<[u32]>::to_vec), Ok(fixture_numbers(entry, "words")), "{entry}");
        }
        for chunk in fixture_entries(&fixture, "chunks") {
            let n = fixture_number(chunk, "chunk");
            if chunk.get("words").is_some() {
                assert_eq!(image.chunk(n).map(<[u32]>::to_vec), Some(fixture_numbers(chunk, "words")), "{chunk}");
            } else if chunk.get("textRefs").is_some() {
                assert_eq!(image.text_ref_chunk(n).map(<[u32]>::to_vec), Some(fixture_numbers(chunk, "textRefs")), "{chunk}");
            } else {
                assert_eq!(image.string_chunk(n).map(<[u8]>::to_vec), Some(fixture_numbers(chunk, "bytes")), "{chunk}");
            }
        }
        (fixture, image)
    }

    #[test]
    fn every_cell_form_is_decoded_as_the_shared_fixture_holds_it() {
        let (fixture, image) = fixture_arena();
        assert_eq!(fixture["linkFlag"].as_u64(), Some(u64::from(flag::LINK)));
        assert_eq!(fixture["linkWords"].as_u64(), Some(u64::from(LINK_WORDS)));
        let bits = fixture_number(&fixture, "kindBits");
        let cells = fixture_entries(&fixture, "cells");
        for entry in cells.iter().chain(fixture_entries(&fixture, "links")) {
            assert_eq!(Cell::decode(CellWord(fixture_number(entry, "word")), &image, bits), Ok(fixture_cell(entry)), "{entry}");
        }
        for entry in cells.iter().filter(|entry| entry.get("textRef").is_some()) {
            let at = Address(fixture_number(entry, "text"));
            let text = image.text_ref_at(at).unwrap_or_else(|refusal| panic!("{entry}: {refusal}"));
            let mut words = vec![0; text.words() as usize];
            text.write(&mut words);
            assert_eq!(words, fixture_numbers::<u32>(entry, "textRef"), "{entry}");
            assert_eq!(image.resolve_text(at), Ok(entry["string"].as_str().expect("a string")), "{entry}");
        }
        let forms: std::collections::BTreeSet<&str> = cells.iter().map(|entry| entry["form"].as_str().expect("a form")).collect();
        assert_eq!(forms, ["absent", "child", "leaf", "text", "unit"].into(), "the fixture holds every form");
        for entry in fixture_entries(&fixture, "refused") {
            let decoded = Cell::decode(CellWord(fixture_number(entry, "word")), &image, bits);
            assert!(decoded.is_err(), "{entry}: {decoded:?}");
        }
        for entry in fixture_entries(&fixture, "lists") {
            let list = ListCell { run: Address(fixture_number(entry, "run")), len: fixture_number(entry, "len") };
            assert_eq!(ListCell::of_word(CellWord(fixture_number(entry, "word")), &image), Ok(list), "{entry}");
        }
    }

    #[test]
    #[cfg(feature = "read-debug-checks")]
    fn a_cell_naming_a_word_inside_a_text_ref_is_refused_under_read_debug_checks() {
        let (fixture, image) = fixture_arena();
        let whole = fixture_entries(&fixture, "cells").iter().find(|entry| entry["name"] == "a whole leaf").expect("a whole leaf");
        let inside = Address(fixture_number(whole, "text") + 1);
        let decoded = Cell::decode(CellWord::of(inside, ChangedEdges::default()).expect("a cell"), &image, fixture_number(&fixture, "kindBits"));
        assert!(matches!(decoded, Err(ArenaError::Malformed { .. })), "{decoded:?}");
    }

    #[test]
    fn a_cell_no_writer_writes_is_refused() {
        let (fixture, mut image) = fixture_arena();
        let bits = fixture_number(&fixture, "kindBits");
        let blank = image.record(KindId::BLANK, HEADER_WORDS, &[]);
        let past = Address(blank.0 + HEADER_WORDS);
        let blank_unit_edges = CellWord::unit(KindId::BLANK).expect("a blank arm").0 | 2;
        for word in [cell_of(blank), cell_of(past), blank_unit_edges] {
            let decoded = Cell::decode(CellWord(word), &image, bits);
            assert!(decoded.is_err(), "{word}: {decoded:?}");
        }
    }

    #[test]
    fn an_address_past_thirty_bits_is_refused() {
        let none = ChangedEdges::default();
        assert_eq!(CellWord::of(Address(1 << 30), none), Err(ArenaError::Unwritable("an address past what a built cell holds")));
        assert_eq!(CellWord::of(Address((1 << 30) - 1), none).map(|cell| cell.0), Ok(((1 << 30) - 1) << 2));
        assert_eq!(CellWord::of(Address::NONE, none), Err(ArenaError::Unwritable("an address past what a built cell holds")));
    }

    #[test]
    fn every_address_packs_as_the_shared_fixture_holds_it() {
        for entry in fixture_entries(&fixture(), "addresses") {
            let address = Address::new(fixture_number(entry, "chunk"), fixture_number(entry, "word")).expect("in range");
            assert_eq!(address.0, fixture_number(entry, "address"), "{entry}");
        }
    }

    fn link_limits(key: &str) -> Vec<serde_json::Value> {
        fixture()["linkLimits"][key].as_array().expect("link limits").clone()
    }

    #[test]
    fn a_link_at_the_limits_of_a_node_s_id_is_read() {
        let (fixture, mut image) = fixture_arena();
        let bits = fixture_number(&fixture, "kindBits");
        for entry in link_limits("read") {
            let at = BuiltImage::words(&mut image, &fixture_numbers(&entry, "words"));
            let decoded = Cell::decode(CellWord::of(at, ChangedEdges::default()).expect("a cell"), &image, bits);
            let Ok(Cell::ReadLeaf { name, span, .. }) = decoded else { panic!("{entry}: {decoded:?}") };
            let site = entry["site"].as_array().map(|_| {
                let site = fixture_numbers(&entry, "site");
                [site[0], site[1]]
            });
            assert_eq!((name.address(), name.site()), (fixture_number(&entry, "holder"), site), "{entry}");
            assert_eq!(span, Span { start: fixture_number(&entry, "start"), end: fixture_number(&entry, "spanEnd") }, "{entry}");
        }
    }

    #[test]
    fn a_malformed_link_is_refused() {
        let (fixture, mut image) = fixture_arena();
        let bits = fixture_number(&fixture, "kindBits");
        for entry in link_limits("refused") {
            let at = BuiltImage::words(&mut image, &fixture_numbers(&entry, "words"));
            let decoded = Cell::decode(CellWord::of(at, ChangedEdges::default()).expect("a cell"), &image, bits);
            assert!(matches!(decoded, Err(ArenaError::Malformed { .. })), "{entry}: {decoded:?}");
        }
    }

    #[test]
    fn a_list_reads_its_run_of_item_cells_back() {
        let (fixture, image) = fixture_arena();
        let bits = fixture_number(&fixture, "kindBits");
        let cells = fixture_entries(&fixture, "cells");
        let named = |name: &str| fixture_cell(cells.iter().find(|entry| entry["name"] == name).unwrap_or_else(|| panic!("{name} in the fixture")));
        let entry = &fixture_entries(&fixture, "lists")[1];
        let list = ListCell::of_word(CellWord(fixture_number(entry, "word")), &image).expect("a list");
        let read: Vec<Cell> = list.items(&image, 1).expect("its run").map(|item| Cell::decode(CellWord(item[0]), &image, bits).expect("an item")).collect();
        assert_eq!(read, [named("a slice leaf in a list"), named("a missing leaf: a zero-length slice at its position")]);
    }

    #[test]
    fn an_empty_list_has_no_run() {
        let arena = Arena::new();
        assert_eq!(ListCell::of_word(CellWord(0), &arena), Ok(ListCell::EMPTY));
        assert_eq!(ListCell::EMPTY.items(&arena, 3).expect("no run").len(), 0);
    }

    #[test]
    fn a_list_cell_no_writer_writes_is_refused() {
        let mut arena = Arena::new();
        let empty = arena.push(&[0]).expect("room");
        assert!(ListCell::of_word(CellWord(empty.0 << 2 | 1), &arena).is_err(), "a list cell marks no changed edges");
        assert!(ListCell::of_word(ListCell::word(empty).expect("a list cell"), &arena).is_err(), "a run of no items");
        assert!(ListCell { run: Address(1), len: 1_000 }.items(&arena, 3).is_err());
        assert!(ListCell { run: Address(1), len: u32::MAX }.items(&arena, 3).is_err());
        assert!(ListCell { run: Address(1), len: 1 }.items(&arena, 0).is_err());
    }
}
