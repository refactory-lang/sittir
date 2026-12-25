//! A record's side record: the layout facts beside its slots, in one block.
//! Word 0 is a mask of the fields present, and the fields follow in a fixed
//! order: the link or the rows, `at` (the record's span, a `TextRef`),
//! `edges`, `span`, the replacement table's address, `source`, `delimiter`,
//! `separator_kind`, `flanks`, `slots`, `depth`, `at_site`, then a read's
//! `spans`, its `starts` and the side record that holds both. `changed`, the
//! trailing choice, an opaque token's mark and `breaks_lf` are bits of the
//! mask.
//! The rows of the record's sides and of its unit and leaf sites lie in the
//! block itself, or in a side record of rows alone, which its one link names
//! and it alone holds (`RowFields`).
//! Each field's words are written and read by the primitives of `side`.

use super::cell::CellWord;
use super::side::{self, edge_word, malformed, optional_kind, read_delimiter, read_depth, read_edge, read_kind, read_optional_kind, read_site, read_span, site_word, Fields, SideSlot, SpansAt, StartsAt, Width, SPAN_WORD};
use super::site::CellSite;
use super::{Address, ArenaError, ArenaRead, RecordShape, RecordSpace, TextRef};
use crate::layout_kinds::Flanks;
use crate::options::Edges;
use crate::points::{Point, PointSpan};
use crate::slot::ChangedEdges;
use crate::types::{Delimiter, KindId};

/// The version of the record codec these words are of. JavaScript compares it
/// with its own before it reads a word: the words of one version can read as
/// other fields of another without an error, so no mask tells them apart.
pub const RECORD_CODEC_VERSION: u32 = 2;

pub(crate) mod mask {
    pub use super::super::side::mask::{AT, AT_SITE, BREAKS_LF, CHANGED_LEADING, CHANGED_TRAILING, DELIMITER, DEPTH, EDGES, FLANKS, INNER, LEADING, NEXT, SEPARATOR_KIND, SITES, SLOTS, SOURCE, SPAN, SPANS, SPANS_AND_STARTS, STARTS, TRAILING};
    pub const TABLE: u32 = 1 << 3;
    pub const TRAILING_CHOICE: u32 = 1 << 24;
    pub const TRAILING_CHOICE_VALUE: u32 = 1 << 29;
    pub const OPAQUE_TOKEN: u32 = 1 << 30;
    /// The rows a side record holds itself: all that one a link names may
    /// hold.
    pub const ROWS: u32 = LEADING | TRAILING | INNER | SITES;
    /// Every bit that names a field: bits 10, 11, 14, 17, 18, 26 and 31 name
    /// none.
    pub const ALL: u32 = AT
        | EDGES
        | SPAN
        | TABLE
        | CHANGED_LEADING
        | CHANGED_TRAILING
        | SLOTS
        | DELIMITER
        | SEPARATOR_KIND
        | FLANKS
        | SOURCE
        | DEPTH
        | SPANS
        | STARTS
        | ROWS
        | NEXT
        | TRAILING_CHOICE
        | SPANS_AND_STARTS
        | BREAKS_LF
        | AT_SITE
        | TRAILING_CHOICE_VALUE
        | OPAQUE_TOKEN;
    /// The fields any other of them may stand beside: a mask of these alone
    /// breaks no rule (`super::refused`).
    pub const PLAIN: u32 = ALL & !(NEXT | TABLE | TRAILING_CHOICE_VALUE | OPAQUE_TOKEN);
}

/// Each field's mask bit and the words it takes, which the addon exports for
/// JavaScript's side of the codec.
pub mod field {
    pub use super::super::side::field::{AT, AT_SITE, AT_SITE_WORDS, CHANGED_LEADING, CHANGED_TRAILING, DELIMITER, DEPTH, EDGES, EDGES_WORDS, FLANKS, INNER, LEADING, NEXT, SEPARATOR_KIND, SITES, SITE_WORDS, SLOTS, SLOT_ENTRY_WORDS, SOURCE, SOURCE_WORDS, SPAN, SPAN_WORDS, TRAILING};
    pub use super::mask::{ALL, OPAQUE_TOKEN, TABLE, TRAILING_CHOICE, TRAILING_CHOICE_VALUE};
    pub const TABLE_WORDS: u32 = 1;
}

/// Why no side record holds together the fields the mask `flags` names; none
/// when one may. A mask of `mask::PLAIN` fields takes the first test alone.
fn refused(flags: u32) -> Option<&'static str> {
    if flags != 0 && flags & !mask::PLAIN == 0 {
        return None;
    }
    let has = |bits: u32| flags & bits != 0;
    let opaque = has(mask::OPAQUE_TOKEN);
    let rules = [
        (flags == 0, "an empty side record mask"),
        (has(!mask::ALL), "an unused bit in a side record mask"),
        (has(mask::NEXT) && has(mask::ROWS), "a link beside rows in a side record mask"),
        (has(mask::TRAILING_CHOICE_VALUE) && !has(mask::TRAILING_CHOICE), "a trailing choice's value without the choice in a side record mask"),
        (has(mask::TABLE) && !has(mask::AT), "a replacement table without a base slice in a side record mask"),
        (opaque && !has(mask::AT), "an opaque token without its text in a side record mask"),
        (opaque && has(mask::TABLE), "an opaque token with a replacement table in a side record mask"),
        (opaque && has(mask::AT_SITE), "an opaque token at a site of its own in a side record mask"),
    ];
    rules.into_iter().find_map(|(broken, what)| broken.then_some(what))
}

/// A side record's mask, its first word, refused when no side record holds
/// its fields together (`refused`).
fn read_mask(fields: &mut Fields<'_>) -> Result<u32, ArenaError> {
    let [flags] = fields.array()?;
    refused(flags).map_or(Ok(flags), |what| Err(malformed(what, flags)))
}

/// A record's rows, as `side::RowFields` holds them: those of its own sides
/// and of its unit and leaf sites. `next` is the side record of rows alone
/// that the record's own side record links to and that holds them; none for
/// rows the record's own side record holds beside its other fields.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct RowFields(pub side::RowFields);

impl std::ops::Deref for RowFields {
    type Target = side::RowFields;

    fn deref(&self) -> &side::RowFields {
        &self.0
    }
}

impl std::ops::DerefMut for RowFields {
    fn deref_mut(&mut self) -> &mut side::RowFields {
        &mut self.0
    }
}

impl RowFields {
    /// The header word of the record at `at`, the side record its header
    /// names, and the rows that one holds or links to (`of_side`): one lookup
    /// of the record's chunk for a record whose side record lies there and
    /// leads to no row.
    ///
    /// # Errors
    ///
    /// What reading the record's header and its rows refuses.
    pub fn of_record(arena: &dyn ArenaRead, at: Address) -> Result<(u32, Address, Option<RowFields>), ArenaError> {
        let (header, side, mask) = super::header_side_mask(arena, at)?;
        Ok((header, side, Self::of_side(arena, side, mask)?))
    }

    /// `of_record` for the unit or leaf at item `item` of the slot whose
    /// stamped word is `word`: of the record's sites, only that one's rows,
    /// found by a binary search of its site table (`read_site`).
    ///
    /// # Errors
    ///
    /// As `of_record`.
    pub fn of_record_at_site(arena: &dyn ArenaRead, at: Address, word: u32, item: u32) -> Result<(u32, Address, Option<RowFields>), ArenaError> {
        let (header, side, mask) = super::header_side_mask(arena, at)?;
        let rows = if Self::told_none(side, mask) { None } else { Self::read_site(arena, side, word, item)? };
        Ok((header, side, rows))
    }

    /// The rows the side record at `side` holds or links to, `mask` its mask
    /// when its caller read it: none for address 0 and for a side record of
    /// other fields, which `mask` tells without a read.
    ///
    /// # Errors
    ///
    /// What reading the rows refuses.
    pub fn of_side(arena: &dyn ArenaRead, side: Address, mask: Option<u32>) -> Result<Option<RowFields>, ArenaError> {
        if Self::told_none(side, mask) {
            return Ok(None);
        }
        Self::read(arena, side)
    }

    /// Whether `side` and its mask, where it was read, tell that it leads to
    /// no row.
    fn told_none(side: Address, mask: Option<u32>) -> bool {
        side == Address::NONE || mask.is_some_and(|mask| mask & (mask::NEXT | mask::ROWS) == 0)
    }

    /// The record at `at`, whose header names the side record `side` with
    /// the rows `old` (`of_record`), holds the rows `rows` in their place.
    /// One row alone names a run: a run in both keeps its count, one only in
    /// `rows` is already placed and held once, and one only in `old` is
    /// released. `rows.next` is left aside: the rows stay where the record
    /// kept them, in `side` beside its other fields, whose words stay as
    /// they are, or in the side record it links to. That block is written
    /// over in place when it takes as many words, and is written anew
    /// otherwise: the one written holds what the one it displaces held,
    /// whose words alone are given back. A link goes with the last row.
    /// `side` and the one it links to are held by this record alone, as every
    /// side record is by its one holder.
    ///
    /// # Errors
    ///
    /// What reading or releasing the entries refuses, and what `words`
    /// refuses.
    pub fn write_over(writer: &mut super::ParsedWriter<'_>, at: Address, side: Address, old: Option<&RowFields>, mut rows: RowFields) -> Result<(), ArenaError> {
        use super::count::Held;
        rows.next = None;
        let words = rows.own_words()?;
        let dropped: Vec<CellWord> = old.map_or_else(Vec::new, |old| {
            let mut now: Vec<u32> = rows.cells().map(|cell| cell.0).collect();
            now.sort_unstable();
            old.cells().filter(|was| was.0 != 0 && now.binary_search(&was.0).is_err()).collect()
        });
        let mut displaced = [None; 2];
        match old.and_then(|old| old.next) {
            Some(link) if !words.is_empty() => {
                let put = put_rows(writer, link, words)?;
                if put != link {
                    writer.words_mut(side, 2)?[1] = put.0;
                    displaced[0] = Some(link);
                }
            }
            link => {
                let put = put_rows(writer, side, words)?;
                if put != side {
                    super::set_side_of(writer, at, put)?;
                    displaced = [Some(side).filter(|&side| side != Address::NONE), link];
                }
            }
        }
        for block in displaced.into_iter().flatten() {
            writer.chunks_mut().retire_placed(block..Address(block.0 + 1))?;
        }
        writer.chunks_mut().release_batch(dropped.into_iter().map(|run| (Held::Run(run.address()), false)))
    }

    /// The words of a side record of these rows alone, which a link names:
    /// its mask, then `leading`, `trailing`, `inner` and `sites` (a count,
    /// then each key and cell) where present.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for rows with a `next`, since the side
    /// record a link names has no link of its own, and for a cell that marks
    /// changed edges; and what `side::RowFields::words` refuses, rows that
    /// hold none among it.
    pub fn words(&self) -> Result<Vec<u32>, ArenaError> {
        if self.next.is_some() {
            return Err(ArenaError::Unwritable("a link beside rows in a side record"));
        }
        if self.cells().any(|cell| cell.0 & 3 != 0) {
            return Err(ArenaError::Unwritable("a row cell that marks changed edges"));
        }
        self.0.words()
    }

    /// The word each cell of `cells` is at, in the same order, in the side
    /// record that holds the rows: the record's own, or the one its link
    /// names. No link lies before them in either.
    pub(super) fn cell_words(&self) -> impl Iterator<Item = u32> {
        let link = u32::from(self.next.is_some());
        self.0.cell_words().map(move |word| word - link)
    }

    /// `words`; none for rows that hold none, a link alone among them.
    fn own_words(&self) -> Result<Vec<u32>, ArenaError> {
        if self.holds_rows() { self.words() } else { Ok(Vec::new()) }
    }

    /// The rows the side record at `at` holds or links to; `None` for one of
    /// other fields.
    ///
    /// # Errors
    ///
    /// What `read_mask` refuses, `ArenaError::Malformed` for a row cell that
    /// marks changed edges, sites out of key order, and a link to address 0
    /// or to a side record that holds anything but rows; and what reading its
    /// words refuses.
    pub fn read(arena: &dyn ArenaRead, at: Address) -> Result<Option<RowFields>, ArenaError> {
        Self::read_keys(arena, at, None)
    }

    /// `read`, keeping of its sites only the rows of the unit or leaf at
    /// item `item` of the slot whose stamped word is `word`, found by a
    /// binary search of the site table, which is read no further.
    ///
    /// # Errors
    ///
    /// As `read`, for the rows it reads.
    pub fn read_site(arena: &dyn ArenaRead, at: Address, word: u32, item: u32) -> Result<Option<RowFields>, ArenaError> {
        Self::read_keys(arena, at, Some([side::RowFields::site_key(word, item, 0), side::RowFields::site_key(word, item, (1 << side::RowFields::SIDE_BITS) - 1)]))
    }

    fn read_keys(arena: &dyn ArenaRead, at: Address, keys: Option<[u32; 2]>) -> Result<Option<RowFields>, ArenaError> {
        let mut fields = Fields::of(arena, at);
        let flags = read_mask(&mut fields)?;
        if flags & (mask::NEXT | mask::ROWS) == 0 {
            return Ok(None);
        }
        Self::read_after(arena, &mut fields, flags, Vec::new(), keys).map(Some)
    }

    /// The rows of the side record whose mask is `flags`, from the word after
    /// its mask: its own, or those of the one it links to. Its site rows are
    /// in `sites`, emptied first: every site's, or with `keys` only those
    /// whose keys lie from its first to its last.
    fn read_after(arena: &dyn ArenaRead, fields: &mut Fields<'_>, flags: u32, sites: Vec<(u32, CellWord)>, keys: Option<[u32; 2]>) -> Result<RowFields, ArenaError> {
        if flags & mask::NEXT == 0 {
            return side::RowFields::read_after(fields, flags & mask::ROWS, sites, keys).map(RowFields);
        }
        let (next, mut linked, held) = linked_rows(arena, fields)?;
        let rows = side::RowFields::read_after(&mut linked, held, sites, keys)?;
        Ok(RowFields(side::RowFields { next: Some(next), ..rows }))
    }
}

/// The side record of rows alone that the link at the cursor of `fields`
/// names: its address, its fields past its mask, and its mask. Refuses a link
/// to address 0 and to a side record that holds anything but rows, a link of
/// its own among it.
fn linked_rows<'a>(arena: &'a dyn ArenaRead, fields: &mut Fields<'_>) -> Result<(Address, Fields<'a>, u32), ArenaError> {
    let [next] = fields.array()?;
    let next = Address(next).record()?;
    let mut linked = Fields::of(arena, next);
    let held = read_mask(&mut linked)?;
    if held & !mask::ROWS != 0 {
        return Err(malformed("a link to a side record of more than rows, of mask", held));
    }
    Ok((next, linked, held))
}

/// The side record at `side` with the rows `words` hold, a side record of
/// rows alone or no word for none, in place of its link or its own rows, its
/// other fields' words copied as they lie: `side` itself, written over, when
/// it takes as many words; `Address::NONE` when it holds nothing; else one
/// written anew. `Address::NONE` holds nothing yet.
fn put_rows(writer: &mut super::ParsedWriter<'_>, side: Address, mut words: Vec<u32>) -> Result<Address, ArenaError> {
    let mut len = 0;
    if side != Address::NONE {
        let mut fields = Fields::of(writer, side);
        let flags = read_mask(&mut fields)?;
        pass_rows(&mut fields, flags)?;
        let rest = fields.offset as usize;
        each_field(&mut fields, side, flags, |_| Ok(()))?;
        len = fields.offset;
        if words.is_empty() {
            words.push(0);
        }
        words[0] |= flags & !(mask::NEXT | mask::ROWS);
        words.extend_from_slice(&ArenaRead::words(writer, side, len)?[rest..]);
    }
    match words.first() {
        None | Some(0) => Ok(Address::NONE),
        Some(_) if words.len() == len as usize => {
            writer.words_mut(side, len)?.copy_from_slice(&words);
            Ok(side)
        }
        Some(_) => writer.push(&words),
    }
}

/// Moves `fields` past the link or the rows that the mask `flags` holds, the
/// first words after it.
fn pass_rows(fields: &mut Fields<'_>, flags: u32) -> Result<(), ArenaError> {
    fields.take((flags & (mask::NEXT | mask::LEADING | mask::TRAILING | mask::INNER)).count_ones())?;
    if flags & mask::SITES != 0 {
        let [count] = fields.array()?;
        fields.take(count.checked_mul(field::SITE_WORDS).filter(|&words| words != 0).ok_or(malformed("side record site count", count))?)?;
    }
    Ok(())
}

/// The trailing choice the mask `flags` holds: none, against a separator
/// after the last item, or for one.
const fn trailing_choice(flags: u32) -> Option<bool> {
    if flags & mask::TRAILING_CHOICE == 0 {
        return None;
    }
    Some(flags & mask::TRAILING_CHOICE_VALUE != 0)
}

/// The mask of a read's own side record (`SideRecord::of_read`).
const READ_SIDE_MASK: u32 = mask::SOURCE | mask::SPANS_AND_STARTS;

/// The words of a read's own side record: its mask, its source's entry and
/// the side record of its spans and starts.
const READ_SIDE_WORDS: u32 = 3;

/// What a side record holds.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SideRecord {
    /// The record's span: a slice `TextRef` of the blank kind, extended from
    /// 65,534 bytes, that holds its entry once. Its kind is its record
    /// header's. With `table` it is the base slice the table's rows replace
    /// ranges of, with `opaque_token` the token's exact text.
    pub at: Option<TextRef>,
    pub edges: Option<Edges>,
    pub span: Option<PointSpan>,
    /// The replacement table whose rows are in `at`'s coordinates: borrowed,
    /// never the side record's to release.
    pub table: Option<Address>,
    pub changed: ChangedEdges,
    /// Whether the record is a token interior that no slot holds: `at` is its
    /// whole text, and its model words are all 0 (`admit_opaque`).
    pub opaque_token: bool,
    /// A list's delimiters setting; an explicit empty set is `Some`.
    pub delimiter: Option<Delimiter>,
    /// A list's chosen separator setting, a builder's preference.
    pub separator_kind: Option<KindId>,
    /// A list's own choice for or against a separator after its last item;
    /// none for a list that has made none.
    pub trailing_choice: Option<bool>,
    /// A root's stamped flanks (`layout_kinds::Flanks`).
    pub flanks: Flanks,
    pub slots: Vec<SideSlot>,
    /// A read's own side record: the address of its source's entry.
    pub source: Option<u32>,
    /// The levels the record's subtree opens net of those it closes.
    pub depth: i32,
    /// The site of the record's cell that names the record's own node, when
    /// one does.
    pub at_site: Option<CellSite>,
    /// The addresses a read's records lie in, one range for each run of
    /// chunks its writer wrote in turn (`ParsedWriter::spans`). Only
    /// `SideRecord::spans_at` reads them back; every other read leaves them
    /// where they lie.
    pub spans: Vec<std::ops::Range<Address>>,
    /// The byte offsets, sorted, at which a read's parse placed a side or
    /// kept a header gap, each within the node that side is the side of; none
    /// for a read that does not keep them. Only `SideRecord::starts_at` reads
    /// them back.
    pub starts: Option<Vec<u32>>,
    /// The record's rows. A read fills them from the side record itself or
    /// from the one its link names, which is then `next`. A write puts a
    /// `next` as the link and rows into the side record itself, and refuses
    /// both together: a copy has rows of its own, and a side record that
    /// takes over a link names it alone.
    pub rows: RowFields,
    /// A read's own side record: the side record holding the read's spans
    /// and starts, which the read's end writes; `Address::NONE` until then
    /// (`SideRecord::fill_spans_and_starts`).
    pub spans_and_starts: Option<Address>,
    /// A read's own side record: whether its source spells every line
    /// break `\n`.
    pub breaks_lf: bool,
}

impl SideRecord {
    /// Whether the record holds nothing, so its record names no side record.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        *self == SideRecord::default()
    }

    /// Writes the side record through `place`, which places words at a fresh
    /// address, and answers its address: `Address::NONE` when it holds
    /// nothing.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` and `ArenaError::Malformed` for what no read
    /// of it would take, each before `place` is called; and what `place`
    /// refuses.
    pub fn write(&self, place: &mut dyn FnMut(&[u32]) -> Result<Address, ArenaError>) -> Result<Address, ArenaError> {
        if self.is_empty() {
            return Ok(Address::NONE);
        }
        let rows = self.rows.own_words()?;
        let mut words = vec![0];
        let flags = self.fields(&rows, &mut |word| words.push(word))?;
        words[0] = flags;
        place(&words)
    }

    /// Writes the side record in place in `arena`, and answers its address:
    /// `Address::NONE` when it holds nothing.
    ///
    /// # Errors
    ///
    /// As `write`, each before a word of `arena` is taken.
    pub fn write_in(&self, arena: &mut dyn RecordSpace) -> Result<Address, ArenaError> {
        if self.is_empty() {
            return Ok(Address::NONE);
        }
        let rows = self.rows.own_words()?;
        let mut len = 1;
        self.fields(&rows, &mut |_| len += 1)?;
        let at = arena.alloc(len)?;
        let out = arena.words_mut(at, len)?;
        let mut n = 1;
        let flags = self.fields(&rows, &mut |word| {
            out[n] = word;
            n += 1;
        })?;
        out[0] = flags;
        Ok(at)
    }

    /// Hands `put` each word after the mask, in field order, `rows` the words
    /// of the record's rows (`RowFields::own_words`), and answers the mask.
    fn fields(&self, rows: &[u32], put: &mut dyn FnMut(u32)) -> Result<u32, ArenaError> {
        let mut flags = 0;
        let mut words = |words: &[u32]| words.iter().for_each(|&word| put(word));
        if let Some(next) = self.rows.next {
            flags |= mask::NEXT;
            words(&[next.record()?.0]);
        }
        if let Some((held, cells)) = rows.split_first() {
            flags |= held;
            words(cells);
        }
        if let Some(span) = self.at {
            if span.kind() != KindId::BLANK || span.entry() == Address::NONE || super::text_span(span).is_none() {
                return Err(ArenaError::Unwritable("a record's span that is not a slice of the blank kind, of an entry and ending where an offset reaches"));
            }
            flags |= mask::AT;
            let mut held = [0; 4];
            let held = &mut held[..span.words() as usize];
            span.write(held);
            words(held);
        }
        if let Some(edges) = self.edges {
            flags |= mask::EDGES;
            words(&[edge_word(edges.before), edge_word(edges.after)]);
        }
        if let Some(PointSpan { start, end }) = self.span {
            flags |= mask::SPAN;
            words(&[start.row, start.column, end.row, end.column]);
        }
        if let Some(table) = self.table {
            flags |= mask::TABLE;
            words(&[table.record()?.0]);
        }
        if let Some(source) = self.source {
            flags |= mask::SOURCE;
            words(&[Address(source).record()?.0]);
        }
        let bits = [
            (self.changed.leading, mask::CHANGED_LEADING),
            (self.changed.trailing, mask::CHANGED_TRAILING),
            (self.opaque_token, mask::OPAQUE_TOKEN),
            (self.trailing_choice.is_some(), mask::TRAILING_CHOICE),
            (self.trailing_choice == Some(true), mask::TRAILING_CHOICE_VALUE),
            (self.breaks_lf, mask::BREAKS_LF),
        ];
        flags = bits.into_iter().filter(|&(set, _)| set).fold(flags, |flags, (_, bit)| flags | bit);
        if let Some(delimiter) = self.delimiter {
            flags |= mask::DELIMITER;
            words(&[u32::from(read_delimiter(u32::from(delimiter.0))?.0)]);
        }
        if let Some(kind) = self.separator_kind {
            flags |= mask::SEPARATOR_KIND;
            words(&[u32::from(kind.0)]);
        }
        if !self.flanks.is_none() {
            flags |= mask::FLANKS;
            let word = self.flanks.word();
            Flanks::of_word(word).ok_or(ArenaError::Unwritable("a flank of more than one kind"))?;
            words(&[word]);
        }
        if !self.slots.is_empty() {
            flags |= mask::SLOTS;
            words(&[u32::try_from(self.slots.len()).map_err(|_| ArenaError::Full)?]);
            for slot in &self.slots {
                words(&[slot.word, optional_kind(slot.before), optional_kind(slot.after), optional_kind(slot.separator), optional_kind(slot.space_before), optional_kind(slot.space_after)]);
            }
        }
        if self.depth != 0 {
            flags |= mask::DEPTH;
            words(&[self.depth.cast_unsigned()]);
        }
        if let Some(site) = self.at_site {
            flags |= mask::AT_SITE;
            words(&[site_word(site)?]);
        }
        if !self.spans.is_empty() {
            flags |= mask::SPANS;
            words(&[u32::try_from(self.spans.len()).map_err(|_| ArenaError::Full)?]);
            for span in &self.spans {
                if span.is_empty() {
                    return Err(ArenaError::Unwritable("a range of a read's records that holds no address"));
                }
                words(&[span.start.0 | SPAN_WORD, span.end.0 | SPAN_WORD]);
            }
        }
        if let Some(starts) = &self.starts {
            flags |= mask::STARTS;
            if starts.windows(2).any(|pair| pair[0] >= pair[1]) {
                return Err(ArenaError::Unwritable("a read's entry starts out of order"));
            }
            words(&[u32::try_from(starts.len()).map_err(|_| ArenaError::Full)?]);
            words(starts);
        }
        if let Some(at) = self.spans_and_starts {
            flags |= mask::SPANS_AND_STARTS;
            words(&[at.0]);
        }
        refused(flags).map_or(Ok(flags), |what| Err(ArenaError::Unwritable(what)))
    }

    /// The side record at `at`, its spans and starts left where they lie; an
    /// empty one at `Address::NONE`.
    ///
    /// # Errors
    ///
    /// What `read_mask` and `RowFields::read` refuse, `ArenaError::Malformed`
    /// for a field no writer writes, and what reading its words refuses.
    pub fn read(arena: &dyn ArenaRead, at: Address) -> Result<SideRecord, ArenaError> {
        let mut record = SideRecord::default();
        record.read_into(arena, at)?;
        Ok(record)
    }

    /// Reads the side record at `at` into this one in place of what it
    /// held, as `read` reads it and refusing what `read` refuses, keeping
    /// the room its slots and site rows took for the next read.
    pub(super) fn read_over(&mut self, arena: &dyn ArenaRead, at: Address) -> Result<(), ArenaError> {
        let mut slots = std::mem::take(&mut self.slots);
        let mut sites = std::mem::take(&mut self.rows.sites);
        slots.clear();
        sites.clear();
        *self = SideRecord { slots, rows: RowFields(side::RowFields { sites, ..side::RowFields::default() }), ..SideRecord::default() };
        self.read_into(arena, at)
    }

    /// The spans the side record at `at` holds (`SideRecord::spans`); none
    /// at `Address::NONE`.
    pub(super) fn spans_at(arena: &dyn ArenaRead, at: Address) -> Result<Vec<std::ops::Range<Address>>, ArenaError> {
        Self::lists_at(arena, at)?.spans.map_or(Ok(Vec::new()), |spans| spans.spans(arena)?.collect())
    }

    /// Whether `address` lies in one of the spans the side record at `at`
    /// holds, each read and refused as `spans_at` reads it.
    fn spans_hold(arena: &dyn ArenaRead, at: Address, address: Address) -> Result<bool, ArenaError> {
        let Some(spans) = Self::lists_at(arena, at)?.spans else { return Ok(false) };
        spans.spans(arena)?.try_fold(false, |held, span| Ok(held | span?.contains(&address)))
    }

    /// The starts the side record at `at` holds (`SideRecord::starts`); none,
    /// read from its mask alone, for one that holds none, and at
    /// `Address::NONE`.
    pub(super) fn starts_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<&[u32]>, ArenaError> {
        match SideFacts::fields_at(arena, at)? {
            Some((_, flags)) if flags & mask::STARTS != 0 => Self::lists_at(arena, at)?.starts.map(|starts| starts.starts(arena)).transpose(),
            _ => Ok(None),
        }
    }

    /// A read's own side record as the read opens: its source's entry
    /// `source`, whether the source spells every line break `\n`, and the
    /// word its end fills with the side record of its spans and starts.
    #[must_use]
    pub fn of_read(source: Address, breaks_lf: bool) -> SideRecord {
        SideRecord { source: Some(source.0), spans_and_starts: Some(Address::NONE), breaks_lf, ..SideRecord::default() }
    }

    /// Fills the read's own side record at `read` (`SideRecord::of_read`)
    /// with the side record of its spans and starts at `at`.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a side record `of_read` did not write,
    /// and what reaching its words refuses.
    pub fn fill_spans_and_starts(arena: &mut dyn RecordSpace, read: Address, at: Address) -> Result<(), ArenaError> {
        let words = arena.words_mut(read, READ_SIDE_WORDS)?;
        if words[0] & !mask::BREAKS_LF != READ_SIDE_MASK || words[READ_SIDE_WORDS as usize - 1] != Address::NONE.0 {
            return Err(malformed("read side record", words[0]));
        }
        words[READ_SIDE_WORDS as usize - 1] = at.0;
        Ok(())
    }

    /// The side record of the spans and starts of the read whose own side
    /// record is at `read`; `Address::NONE` before the read's end.
    ///
    /// # Errors
    ///
    /// What reading the read's side record refuses.
    pub(super) fn spans_and_starts_of(arena: &dyn ArenaRead, read: Address) -> Result<Address, ArenaError> {
        Ok(Self::lists_at(arena, read)?.spans_and_starts.unwrap_or(Address::NONE))
    }

    /// Where the lists of the side record at `at` lie, stepping over every
    /// field before them undecoded.
    fn lists_at(arena: &dyn ArenaRead, at: Address) -> Result<ListsAt, ArenaError> {
        let mut found = ListsAt::default();
        let Some((mut fields, flags)) = SideFacts::fields_at(arena, at)? else { return Ok(found) };
        each_field(&mut fields, at, flags, #[inline(always)] |field| {
            match field {
                Field::Spans(spans) => found.spans = Some(spans),
                Field::Starts(starts) => found.starts = Some(starts),
                Field::SpansAndStarts(at) => found.spans_and_starts = Some(Address(at)),
                _ => {}
            }
            Ok(())
        })?;
        Ok(found)
    }

    /// Reads the side record at `at` into `self`, which is empty.
    fn read_into(&mut self, arena: &dyn ArenaRead, at: Address) -> Result<(), ArenaError> {
        if at == Address::NONE {
            return Ok(());
        }
        let record = self;
        let mut fields = Fields::of(arena, at);
        let flags = read_mask(&mut fields)?;
        if flags & (mask::NEXT | mask::ROWS) != 0 {
            record.rows = RowFields::read_after(arena, &mut fields, flags, std::mem::take(&mut record.rows.sites), None)?;
        }
        let has = |bit: u32| flags & bit != 0;
        record.changed = ChangedEdges { leading: has(mask::CHANGED_LEADING), trailing: has(mask::CHANGED_TRAILING) };
        record.opaque_token = has(mask::OPAQUE_TOKEN);
        record.trailing_choice = trailing_choice(flags);
        record.breaks_lf = has(mask::BREAKS_LF);
        each_field(&mut fields, at, flags, #[inline(always)] |field| {
            match field {
                Field::At(words) => record.at = Some(read_span(words)?),
                Field::Edges([before, after]) => record.edges = Some(Edges { before: read_edge(before)?, after: read_edge(after)? }),
                Field::Span([start_row, start_column, end_row, end_column]) => {
                    record.span = Some(PointSpan { start: Point { row: start_row, column: start_column }, end: Point { row: end_row, column: end_column } });
                }
                Field::Table(table) => record.table = Some(Address(table).record()?),
                Field::Source(source) => record.source = Some(Address(source).record()?.0),
                Field::Delimiter(word) => record.delimiter = Some(read_delimiter(word)?),
                Field::SeparatorKind(kind) => record.separator_kind = Some(read_kind(kind)?),
                Field::Flanks(word) => record.flanks = Flanks::of_word(word).filter(|flanks| !flanks.is_none()).ok_or(malformed("side record flanks", word))?,
                Field::Slots(held) => {
                    record.slots.clear();
                    for &[word, before, after, separator, space_before, space_after] in held {
                        record.slots.push(SideSlot {
                            word,
                            before: read_optional_kind(before)?,
                            after: read_optional_kind(after)?,
                            separator: read_optional_kind(separator)?,
                            space_before: read_optional_kind(space_before)?,
                            space_after: read_optional_kind(space_after)?,
                        });
                    }
                }
                Field::Depth(word) => record.depth = read_depth(word)?,
                Field::AtSite(word) => record.at_site = Some(read_site(word)?),
                Field::Spans(_) | Field::Starts(_) => {}
                Field::SpansAndStarts(at) => record.spans_and_starts = Some(Address(at)),
            }
            Ok(())
        })
    }
}

/// The facts of a side record that naming its node, finding its source and
/// writing its span read, each from its own words: none of its rows and none
/// of its lists.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub(super) struct SideFacts {
    pub at: Option<TextRef>,
    pub table: Option<Address>,
    pub opaque_token: bool,
    pub source: Option<u32>,
    pub delimiter: Option<Delimiter>,
    pub trailing_choice: Option<bool>,
    pub depth: i32,
    pub at_site: Option<CellSite>,
}

impl SideFacts {
    /// The facts of the side record at `at`; none at `Address::NONE`.
    ///
    /// # Errors
    ///
    /// What `read_mask` refuses, `ArenaError::Malformed` for a field it reads
    /// that no writer writes, and what reading its words refuses.
    pub(super) fn read(arena: &dyn ArenaRead, at: Address) -> Result<SideFacts, ArenaError> {
        #[cfg(any(test, feature = "read-counts"))]
        side::SIDE_FACTS_READ.with(|read| read.set(read.get() + 1));
        match Self::fields_at(arena, at)? {
            Some((mut fields, flags)) => Self::read_fields(&mut fields, at, flags),
            None => Ok(SideFacts::default()),
        }
    }

    /// The source of the side record at `at`, read from its word alone;
    /// none when it holds none.
    ///
    /// # Errors
    ///
    /// What `SideFacts::read` refuses of its mask and its source, and what
    /// reading its words refuses.
    pub(super) fn source_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<u32>, ArenaError> {
        Self::fixed_field(arena, at, mask::SOURCE)?.map(|[source]| Address(source).record().map(|source| source.0)).transpose()
    }

    /// The site of the cell naming its record's own node, of the side
    /// record at `at`; none, read from its mask alone, when no cell names
    /// it.
    ///
    /// # Errors
    ///
    /// What `SideFacts::read` refuses.
    pub(super) fn at_site_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<CellSite>, ArenaError> {
        let Some((mut fields, flags)) = Self::fields_at(arena, at)? else { return Ok(None) };
        if flags & mask::AT_SITE == 0 {
            return Ok(None);
        }
        Ok(Self::read_fields(&mut fields, at, flags)?.at_site)
    }

    /// The span of the side record at `at`, read from its words alone; none
    /// when it holds none. With a replacement table (`SideFacts::table`) it
    /// is the base slice, and the bytes it names are those from before the
    /// table's edits.
    ///
    /// # Errors
    ///
    /// What `SideFacts::read` refuses of its mask and its span, and what
    /// reading its words refuses.
    pub(super) fn span_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<TextRef>, ArenaError> {
        let Some((mut fields, flags)) = Self::fields_at(arena, at)? else { return Ok(None) };
        if flags & mask::AT == 0 {
            return Ok(None);
        }
        pass_fields_before(&mut fields, flags, mask::AT)?;
        let head = fields.head()?;
        read_span(fields.take(TextRef::words_of(head))?).map(Some)
    }

    /// The words of the field `bit`, one of the fields before a side
    /// record's slots, of the side record at `at`: none when its mask does
    /// not hold it.
    fn fixed_field<const N: usize>(arena: &dyn ArenaRead, at: Address, bit: u32) -> Result<Option<[u32; N]>, ArenaError> {
        let Some((mut fields, flags)) = Self::fields_at(arena, at)? else { return Ok(None) };
        if flags & bit == 0 {
            return Ok(None);
        }
        pass_fields_before(&mut fields, flags, bit)?;
        fields.array().map(Some)
    }

    /// The fields of the side record at `at`, past its mask and its link or
    /// its rows, with its mask; none at `Address::NONE`.
    fn fields_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<(Fields<'_>, u32)>, ArenaError> {
        if at == Address::NONE {
            return Ok(None);
        }
        let mut fields = Fields::of(arena, at);
        let flags = read_mask(&mut fields)?;
        if flags & (mask::NEXT | mask::ROWS) != 0 {
            pass_rows(&mut fields, flags)?;
        }
        Ok(Some((fields, flags)))
    }

    fn read_fields(fields: &mut Fields<'_>, at: Address, flags: u32) -> Result<SideFacts, ArenaError> {
        let mut facts = SideFacts { opaque_token: flags & mask::OPAQUE_TOKEN != 0, trailing_choice: trailing_choice(flags), ..SideFacts::default() };
        each_field(fields, at, flags, #[inline(always)] |field| {
            match field {
                Field::At(words) => facts.at = Some(read_span(words)?),
                Field::Table(table) => facts.table = Some(Address(table).record()?),
                Field::Source(source) => facts.source = Some(Address(source).record()?.0),
                Field::Delimiter(word) => facts.delimiter = Some(read_delimiter(word)?),
                Field::Depth(word) => facts.depth = read_depth(word)?,
                Field::AtSite(word) => facts.at_site = Some(read_site(word)?),
                _ => {}
            }
            Ok(())
        })?;
        Ok(facts)
    }
}

/// The fields after a side record's rows and before its slots, in the order
/// it holds them: each one's mask bit and its width.
const BEFORE_SLOTS: [(u32, Width); 8] = [
    (mask::AT, Width::TextRef),
    (mask::EDGES, Width::Words(field::EDGES_WORDS)),
    (mask::SPAN, Width::Words(field::SPAN_WORDS)),
    (mask::TABLE, Width::Words(field::TABLE_WORDS)),
    (mask::SOURCE, Width::Words(field::SOURCE_WORDS)),
    (mask::DELIMITER, Width::Words(1)),
    (mask::SEPARATOR_KIND, Width::Words(1)),
    (mask::FLANKS, Width::Words(1)),
];

/// Moves `fields`, past the rows, past each field before the slots that comes
/// before the field `bit` and that the mask `flags` holds.
fn pass_fields_before(fields: &mut Fields<'_>, flags: u32, bit: u32) -> Result<(), ArenaError> {
    for &(held, width) in BEFORE_SLOTS.iter().take_while(|&&(held, _)| held != bit) {
        if flags & held != 0 {
            let words = match width {
                Width::Words(words) => words,
                Width::TextRef => TextRef::words_of(fields.head()?),
            };
            fields.take(words)?;
        }
    }
    Ok(())
}

/// A field of a side record past its link or its rows, as the words it takes
/// hold it.
enum Field<'a> {
    At(&'a [u32]),
    Edges([u32; field::EDGES_WORDS as usize]),
    Span([u32; field::SPAN_WORDS as usize]),
    Table(u32),
    Source(u32),
    Delimiter(u32),
    SeparatorKind(u32),
    Flanks(u32),
    Slots(&'a [[u32; field::SLOT_ENTRY_WORDS as usize]]),
    Depth(u32),
    AtSite(u32),
    Spans(SpansAt),
    Starts(StartsAt),
    SpansAndStarts(u32),
}

/// Hands `visit` each field the mask `flags` names past the side record's
/// link or rows, in the order the one at `at` holds them, each with the words
/// it takes. The cursor is past the rows, and ends past the side record.
fn each_field<'a>(fields: &mut Fields<'a>, at: Address, flags: u32, mut visit: impl FnMut(Field<'a>) -> Result<(), ArenaError>) -> Result<(), ArenaError> {
    let has = |bit: u32| flags & bit != 0;
    if has(mask::AT) {
        let head = fields.head()?;
        visit(Field::At(fields.take(TextRef::words_of(head))?))?;
    }
    if has(mask::EDGES) {
        visit(Field::Edges(fields.array()?))?;
    }
    if has(mask::SPAN) {
        visit(Field::Span(fields.array()?))?;
    }
    if has(mask::TABLE) {
        let [table] = fields.array()?;
        visit(Field::Table(table))?;
    }
    if has(mask::SOURCE) {
        let [source] = fields.array()?;
        visit(Field::Source(source))?;
    }
    if has(mask::DELIMITER) {
        let [delimiter] = fields.array()?;
        visit(Field::Delimiter(delimiter))?;
    }
    if has(mask::SEPARATOR_KIND) {
        let [kind] = fields.array()?;
        visit(Field::SeparatorKind(kind))?;
    }
    if has(mask::FLANKS) {
        let [word] = fields.array()?;
        visit(Field::Flanks(word))?;
    }
    if has(mask::SLOTS) {
        let [count] = fields.array()?;
        let held = fields.take(count.checked_mul(field::SLOT_ENTRY_WORDS).filter(|&words| words != 0).ok_or(malformed("side record slot count", count))?)?;
        visit(Field::Slots(held.as_chunks::<{ field::SLOT_ENTRY_WORDS as usize }>().0))?;
    }
    if has(mask::DEPTH) {
        let [depth] = fields.array()?;
        visit(Field::Depth(depth))?;
    }
    if has(mask::AT_SITE) {
        let [site] = fields.array()?;
        visit(Field::AtSite(site))?;
    }
    if has(mask::SPANS) {
        let [len] = fields.array()?;
        let words = len.checked_mul(2).filter(|&words| words != 0).ok_or(malformed("side record spans", len))?;
        let start = fields.offset;
        fields.take(words)?;
        visit(Field::Spans(SpansAt { record: at, start, end: fields.offset }))?;
    }
    if has(mask::STARTS) {
        let [len] = fields.array()?;
        let start = fields.offset;
        fields.take(len)?;
        visit(Field::Starts(StartsAt { record: at, start, end: fields.offset }))?;
    }
    if has(mask::SPANS_AND_STARTS) {
        let [written] = fields.array()?;
        visit(Field::SpansAndStarts(written))?;
    }
    Ok(())
}

/// Where a side record's lists lie, as a read of its facts finds them:
/// `spans_and_starts` is the side record that holds a read's, which only a
/// read's own side record names.
#[derive(Default)]
struct ListsAt {
    spans: Option<SpansAt>,
    starts: Option<StartsAt>,
    spans_and_starts: Option<Address>,
}

/// The entry of the source the read whose own side record is at `read` was
/// read from.
///
/// # Errors
///
/// What reading the read's side record refuses, and `ArenaError::Malformed`
/// for a side record that names no source.
pub fn read_source(arena: &dyn ArenaRead, read: Address) -> Result<Address, ArenaError> {
    SideFacts::source_at(arena, read)?.map(Address).ok_or(malformed("read side record source", read.0))
}

/// Whether the source of the read whose own side record is at `read`
/// spells every line break `\n`: a bit of the side record's mask.
///
/// # Errors
///
/// What `read_mask` refuses.
pub fn read_breaks_lf(arena: &dyn ArenaRead, read: Address) -> Result<bool, ArenaError> {
    Ok(read_mask(&mut Fields::of(arena, read))? & mask::BREAKS_LF != 0)
}

/// The entry starts of the read whose own side record is at `read`: the
/// side record of its spans and starts holds them
/// (`SideRecord::spans_and_starts`, `SideRecord::starts`); none for a read
/// that kept none.
///
/// # Errors
///
/// What reading the read's side records refuses.
pub fn read_entry_starts(arena: &dyn ArenaRead, read: Address) -> Result<Option<&[u32]>, ArenaError> {
    SideRecord::starts_at(arena, SideRecord::spans_and_starts_of(arena, read)?)
}

/// The spans of the read whose own side record is at `read`: the addresses
/// the read's records lie in, which the side record of its spans and starts
/// holds (`SideRecord::spans_and_starts`, `SideRecord::spans`).
///
/// # Errors
///
/// What reading the read's side records refuses.
pub fn read_spans(arena: &dyn ArenaRead, read: Address) -> Result<Vec<std::ops::Range<Address>>, ArenaError> {
    SideRecord::spans_at(arena, SideRecord::spans_and_starts_of(arena, read)?)
}

/// Whether `address` lies in one of the spans of the read whose own side
/// record is at `read` (`read_spans`).
///
/// # Errors
///
/// What `read_spans` refuses.
pub(super) fn read_holds(arena: &dyn ArenaRead, read: Address, address: Address) -> Result<bool, ArenaError> {
    SideRecord::spans_hold(arena, SideRecord::spans_and_starts_of(arena, read)?, address)
}

/// One count a side record holds: of the entry its text lies in, of a row's
/// run by its list cell, of the side record of rows alone its link names, or
/// of the side record of a read's spans and starts.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Owned {
    Text(Address),
    Row(CellWord),
    Rows(Address),
    Side(Address),
}

/// Hands `visit` what the side record at `at` owns, each once, in the order
/// it holds them; nothing at `Address::NONE`. Its replacement table is a
/// borrow and is never visited. The rows under a link are the linked side
/// record's own, visited from its address. `arena` stays borrowed for the
/// whole visit, so a release collects what it gives back, and gives back
/// nothing of a side record that does not read.
///
/// # Errors
///
/// What reading the fields that own something refuses, and what `visit`
/// answers.
pub fn owned_by_side(arena: &dyn ArenaRead, at: Address, visit: &mut dyn FnMut(Owned) -> Result<(), ArenaError>) -> Result<(), ArenaError> {
    if at == Address::NONE {
        return Ok(());
    }
    let mut fields = Fields::of(arena, at);
    let flags = read_mask(&mut fields)?;
    if flags & mask::NEXT != 0 {
        visit(Owned::Rows(linked_rows(arena, &mut fields)?.0))?;
    } else if flags & mask::ROWS != 0 {
        let rows = side::RowFields::read_after(&mut fields, flags & mask::ROWS, Vec::new(), None)?;
        rows.cells().filter(|cell| cell.0 != 0).try_for_each(|cell| visit(Owned::Row(cell)))?;
    }
    each_field(&mut fields, at, flags, |field| match field {
        Field::At(words) => visit(Owned::Text(read_span(words)?.entry())),
        Field::Source(source) => visit(Owned::Text(Address(source).record()?)),
        Field::SpansAndStarts(written) if written != Address::NONE.0 => visit(Owned::Side(Address(written))),
        _ => Ok(()),
    })
}

/// Refuses an opaque token the record at `at` contradicts, `shape` its kind's
/// and `side` its side record: the rules no side record tells alone
/// (`refused`). Anything passes that is not marked as one.
///
/// # Errors
///
/// `ArenaError::Malformed` for a kind that is no token interior, for a model
/// word that is not 0, and for a text that is not its entry's whole; and what
/// reading the record and the entry refuses.
pub fn admit_opaque(arena: &dyn ArenaRead, at: Address, shape: RecordShape, side: &SideRecord) -> Result<(), ArenaError> {
    if !side.opaque_token {
        return Ok(());
    }
    if !shape.own_text || shape.slots.is_empty() {
        return Err(malformed("opaque token kind", u32::from(arena.header_kind(at)?.0)));
    }
    let words = arena.words(at, shape.words)?;
    if let Some(&word) = words.iter().skip(crate::record::HEADER_WORDS as usize).find(|&&word| word != 0) {
        return Err(malformed("opaque token model word", word));
    }
    let Some(TextRef::Slice { entry, offset, len, .. }) = side.at else {
        return Err(ArenaError::Unwritable("an opaque token without its text"));
    };
    if offset != 0 || arena.entry_text(entry)?.len() != len as usize {
        return Err(malformed("opaque token text length", len));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::built_image::{unit_cell, BuiltImage};
    use crate::arena::cell::header;
    use crate::arena::{text_ref, Arena, ArenaChunks, BodySlot, CellShape, ListCell, ParsedWriter, CHUNK_SHIFT, CHUNK_WORDS, MAX_BUILT_CHUNKS};
    use crate::layout_kinds::LayoutKinds;
    use crate::options::EdgeArm;
    use crate::spacing::SeamStrength;
    use crate::types::NodeId;
    use serde_json::Value;

    const ENTRY: Address = Address((2 << CHUNK_SHIFT) + 12);
    const TABLE: Address = Address(4 << CHUNK_SHIFT);

    /// The side records both codecs are held to, with the constants a codec
    /// is built from.
    fn forms() -> Value {
        serde_json::from_str(include_str!("side-forms.json")).expect("the fixture parses")
    }

    fn number(value: &Value) -> u32 {
        u32::try_from(value.as_u64().expect("a number")).expect("a word")
    }

    fn numbers(value: &Value) -> Vec<u32> {
        value.as_array().expect("numbers").iter().map(number).collect()
    }

    fn cases<'a>(forms: &'a Value, list: &str) -> &'a [Value] {
        forms[list].as_array().expect("cases")
    }

    /// `words` at the end of `image`'s last word chunk.
    fn put(image: &mut BuiltImage, words: &[u32]) -> Address {
        BuiltImage::words(image, words)
    }

    fn slice(entry: Address, offset: u32, len: u32) -> TextRef {
        TextRef::Slice { kind: KindId::BLANK, entry, offset, len }
    }

    fn linked(next: Address) -> RowFields {
        RowFields(side::RowFields { next: Some(next), ..side::RowFields::default() })
    }

    fn rows_of(case: &Value) -> RowFields {
        let cell = |field: &str| case.get(field).map(|cell| CellWord(number(cell)));
        let sites = case.get("sites").and_then(Value::as_array).into_iter().flatten().map(|site| (number(&site[0]), CellWord(number(&site[1])))).collect();
        RowFields(side::RowFields { next: case.get("next").map(|next| Address(number(next))), leading: cell("leading"), trailing: cell("trailing"), inner: cell("inner"), sites })
    }

    fn record_of(case: &Value) -> SideRecord {
        let word = |field: &str| case.get(field).map(number);
        let words = |field: &str| case.get(field).map(numbers);
        let flag = |value: &Value| value.as_bool().unwrap_or(false);
        let kind = |word: u32| read_optional_kind(word).expect("a kind");
        let edge = |word: u32| read_edge(word).expect("an edge");
        SideRecord {
            at: case.get("at").map(|at| slice(Address(number(&at["entry"])), number(&at["offset"]), number(&at["length"]))),
            edges: words("edges").map(|edges| Edges { before: edge(edges[0]), after: edge(edges[1]) }),
            span: words("span").map(|span| PointSpan { start: Point { row: span[0], column: span[1] }, end: Point { row: span[2], column: span[3] } }),
            table: word("table").map(Address),
            changed: ChangedEdges { leading: flag(&case["changed"]["leading"]), trailing: flag(&case["changed"]["trailing"]) },
            opaque_token: flag(&case["opaqueToken"]),
            delimiter: word("delimiter").map(|set| Delimiter(u8::try_from(set).expect("a delimiters setting"))),
            separator_kind: word("separatorKind").map(|kind| read_kind(kind).expect("a kind")),
            trailing_choice: case["trailingChoice"].as_bool(),
            flanks: word("flanks").map_or(Flanks::default(), |word| Flanks::of_word(word).expect("flanks")),
            slots: case.get("slots").and_then(Value::as_array).into_iter().flatten().map(numbers).map(|slot| SideSlot { word: slot[0], before: kind(slot[1]), after: kind(slot[2]), separator: kind(slot[3]), space_before: kind(slot[4]), space_after: kind(slot[5]) }).collect(),
            source: word("source"),
            depth: case["depth"].as_i64().map_or(0, |depth| i32::try_from(depth).expect("a depth")),
            at_site: case.get("atSite").map(|site| CellSite { word: number(&site["word"]), item: number(&site["item"]) }),
            spans: case.get("spans").and_then(Value::as_array).into_iter().flatten().map(numbers).map(|span| Address(span[0])..Address(span[1])).collect(),
            starts: words("starts"),
            rows: rows_of(case),
            spans_and_starts: word("spansAndStarts").map(Address),
            breaks_lf: flag(&case["breaksLf"]),
        }
    }

    /// What a read of `case`'s side record answers: its spans and starts left
    /// where they lie, and the rows of the one it links to.
    fn read_back(forms: &Value, case: &Value) -> SideRecord {
        let record = record_of(case);
        let rows = match record.rows.next {
            None => record.rows,
            Some(next) => {
                let held = cases(forms, "linked").iter().find(|held| number(&held["at"]) == next.0).expect("a linked side record");
                RowFields(side::RowFields { next: Some(next), ..rows_of(held).0 })
            }
        };
        SideRecord { rows, spans: Vec::new(), starts: None, ..record }
    }

    fn facts_of(record: &SideRecord) -> SideFacts {
        SideFacts { at: record.at, table: record.table, opaque_token: record.opaque_token, source: record.source, delimiter: record.delimiter, trailing_choice: record.trailing_choice, depth: record.depth, at_site: record.at_site }
    }

    /// An image whose first chunk holds the fixture's linked side records at
    /// the addresses it gives them; what is written next follows them.
    fn linked_image(forms: &Value) -> BuiltImage {
        let mut image = BuiltImage::new();
        for held in cases(forms, "linked").iter().chain(cases(forms, "refusedLinked")) {
            assert_eq!(put(&mut image, &numbers(&held["words"])), Address(number(&held["at"])), "{held}");
        }
        image
    }

    fn owned(arena: &dyn ArenaRead, at: Address) -> Vec<Owned> {
        let mut found = Vec::new();
        owned_by_side(arena, at, &mut |owned| {
            found.push(owned);
            Ok(())
        })
        .expect("what it owns");
        found
    }

    /// What a release of the side record at `at` gives back: what it owns,
    /// and what each side record it owns does.
    fn given_back(arena: &dyn ArenaRead, at: Address) -> Vec<Owned> {
        let own = owned(arena, at);
        let under = own.iter().flat_map(|&owned| match owned {
            Owned::Rows(at) | Owned::Side(at) => given_back(arena, at),
            Owned::Text(_) | Owned::Row(_) => Vec::new(),
        });
        own.iter().copied().chain(under).collect()
    }

    /// Each read of the side record at `at`, by what it reads.
    fn every_read(arena: &dyn ArenaRead, at: Address) -> [(&'static str, Result<(), ArenaError>); 13] {
        [
            ("the whole", SideRecord::read(arena, at).map(drop)),
            ("its facts", SideFacts::read(arena, at).map(drop)),
            ("its span", SideFacts::span_at(arena, at).map(drop)),
            ("its source", SideFacts::source_at(arena, at).map(drop)),
            ("its own node's site", SideFacts::at_site_at(arena, at).map(drop)),
            ("its spans", SideRecord::spans_at(arena, at).map(drop)),
            ("an address in its spans", SideRecord::spans_hold(arena, at, Address(1)).map(drop)),
            ("its starts", SideRecord::starts_at(arena, at).map(drop)),
            ("a read's spans and starts", SideRecord::spans_and_starts_of(arena, at).map(drop)),
            ("a read's line breaks", read_breaks_lf(arena, at).map(drop)),
            ("its rows", RowFields::read(arena, at).map(drop)),
            ("a site's rows", RowFields::read_site(arena, at, 2, 0).map(drop)),
            ("what it owns", owned_by_side(arena, at, &mut |_| Ok(()))),
        ]
    }

    /// The reads of `every_read` that refuse the side record at `at`.
    fn refusing(arena: &dyn ArenaRead, at: Address) -> Vec<&'static str> {
        every_read(arena, at).into_iter().filter(|(_, read)| read.is_err()).map(|(what, _)| what).collect()
    }

    #[test]
    fn the_shared_fixture_holds_the_codec_s_constants() {
        let constants = [
            ("RECORD_CODEC_VERSION", RECORD_CODEC_VERSION),
            ("ARENA_CHUNK_SHIFT", CHUNK_SHIFT),
            ("TEXT_REF_LENGTH_BITS", text_ref::LENGTH_BITS),
            ("TEXT_REF_WHOLE", u32::from(text_ref::WHOLE)),
            ("TEXT_REF_EXTENDED", u32::from(text_ref::EXTENDED)),
            ("NODE_ID_HOLDER_BITS", NodeId::HOLDER_BITS),
            ("NODE_ID_ITEM_BITS", NodeId::ITEM_BITS),
            ("NODE_ID_WORD_BITS", NodeId::WORD_BITS),
            ("SIDE_FIELD_ALL", field::ALL),
            ("SIDE_FIELD_NEXT", field::NEXT),
            ("SIDE_FIELD_LEADING", field::LEADING),
            ("SIDE_FIELD_TRAILING", field::TRAILING),
            ("SIDE_FIELD_INNER", field::INNER),
            ("SIDE_FIELD_SITES", field::SITES),
            ("SIDE_WORDS_SITE", field::SITE_WORDS),
            ("SIDE_SITE_SIDE_BITS", side::RowFields::SIDE_BITS),
            ("SIDE_FIELD_AT", field::AT),
            ("SIDE_FIELD_EDGES", field::EDGES),
            ("SIDE_WORDS_EDGES", field::EDGES_WORDS),
            ("SIDE_FIELD_SPAN", field::SPAN),
            ("SIDE_WORDS_SPAN", field::SPAN_WORDS),
            ("SIDE_FIELD_TABLE", field::TABLE),
            ("SIDE_WORDS_TABLE", field::TABLE_WORDS),
            ("SIDE_FIELD_SOURCE", field::SOURCE),
            ("SIDE_WORDS_SOURCE", field::SOURCE_WORDS),
            ("SIDE_FIELD_DELIMITER", field::DELIMITER),
            ("SIDE_FIELD_SEPARATOR_KIND", field::SEPARATOR_KIND),
            ("SIDE_FIELD_FLANKS", field::FLANKS),
            ("SIDE_FIELD_SLOTS", field::SLOTS),
            ("SIDE_WORDS_SLOT_ENTRY", field::SLOT_ENTRY_WORDS),
            ("SIDE_FIELD_DEPTH", field::DEPTH),
            ("SIDE_FIELD_AT_SITE", field::AT_SITE),
            ("SIDE_WORDS_AT_SITE", field::AT_SITE_WORDS),
            ("SIDE_FIELD_CHANGED_LEADING", field::CHANGED_LEADING),
            ("SIDE_FIELD_CHANGED_TRAILING", field::CHANGED_TRAILING),
            ("SIDE_FIELD_TRAILING_CHOICE", field::TRAILING_CHOICE),
            ("SIDE_FIELD_TRAILING_CHOICE_VALUE", field::TRAILING_CHOICE_VALUE),
            ("SIDE_FIELD_OPAQUE_TOKEN", field::OPAQUE_TOKEN),
        ];
        let constants: serde_json::Map<String, Value> = constants.into_iter().map(|(name, value)| (name.to_owned(), Value::from(value))).collect();
        assert_eq!(forms()["constants"], Value::Object(constants));
        assert_eq!(mask::ALL.count_ones(), 25, "the bits that name a field");
        assert_eq!(mask::ALL & (1 << 10 | 1 << 11 | 1 << 14 | 1 << 17 | 1 << 18 | 1 << 26 | 1 << 31), 0, "the bits that name none");
    }

    #[test]
    fn each_side_record_is_written_and_read_as_the_shared_fixture_holds_it() {
        let forms = forms();
        let mut image = linked_image(&forms);
        let mut over = SideRecord::default();
        for case in cases(&forms, "sides") {
            let name = &case["name"];
            let (record, expected, back) = (record_of(case), numbers(&case["words"]), read_back(&forms, case));
            let at = record.write(&mut |words| Ok(put(&mut image, words))).expect("written");
            assert_eq!(image.chunk(at.chunk()).expect("its chunk")[at.word() as usize..], expected, "{name}");
            let mut arena = Arena::new();
            let in_place = record.write_in(&mut arena).expect("written");
            assert_eq!(arena.chunk(in_place.chunk()).expect("its chunk")[in_place.word() as usize..], expected, "{name}, written in place");

            assert_eq!(SideRecord::read(&image, at), Ok(back.clone()), "{name}");
            assert_eq!(over.read_over(&image, at), Ok(()), "{name}");
            assert_eq!(over, back, "{name}, read over the one before it");
            assert_eq!(SideRecord::spans_at(&image, at), Ok(record.spans.clone()), "{name}");
            assert_eq!(SideRecord::starts_at(&image, at), Ok(record.starts.as_deref()), "{name}");
            assert_eq!(SideFacts::read(&image, at), Ok(facts_of(&record)), "{name}");
            assert_eq!(SideFacts::span_at(&image, at), Ok(record.at), "{name}");
            assert_eq!(SideFacts::source_at(&image, at), Ok(record.source), "{name}");
            assert_eq!(SideFacts::at_site_at(&image, at), Ok(record.at_site), "{name}");
            assert_eq!(RowFields::read(&image, at), Ok(Some(back.rows).filter(|rows| !rows.is_empty())), "{name}");

            let (mut fields, flags) = SideFacts::fields_at(&image, at).expect("its fields").expect("a side record");
            each_field(&mut fields, at, flags, |_| Ok(())).expect("its fields");
            assert_eq!(fields.offset as usize, expected.len(), "{name}: the cursor ends past its last word");
        }
    }

    #[test]
    fn a_side_record_of_rows_alone_is_what_a_link_names() {
        let forms = forms();
        let image = linked_image(&forms);
        for held in cases(&forms, "linked") {
            let (rows, at, expected) = (rows_of(held), Address(number(&held["at"])), numbers(&held["words"]));
            assert_eq!(rows.words(), Ok(expected.clone()), "{held}");
            assert_eq!(RowFields::read(&image, at), Ok(Some(rows.clone())), "{held}");
            assert!(rows.cell_words().map(|word| expected[word as usize]).eq(rows.cells().map(|cell| cell.0)), "{held}");
            let through = RowFields(side::RowFields { next: Some(at), ..rows.0.clone() });
            assert!(through.cell_words().eq(rows.cell_words()), "{held}: rows read through a link lie at the words of the side record it names");
            assert!(through.words().is_err(), "{held}: the side record a link names has no link of its own");
        }
        assert!(RowFields::default().words().is_err(), "a side record of rows that holds none");
        assert!(linked(ENTRY).words().is_err(), "a link is no row");
    }

    #[test]
    fn a_side_record_the_format_does_not_hold_is_refused() {
        let forms = forms();
        let mut image = linked_image(&forms);
        for case in cases(&forms, "refused") {
            let at = put(&mut image, &numbers(&case["words"]));
            assert!(SideRecord::read(&image, at).is_err(), "{case}");
            if case["mask"].as_bool() == Some(true) {
                for (what, read) in every_read(&image, at) {
                    assert!(matches!(read, Err(ArenaError::Malformed { .. })), "{what}: {case}");
                }
            }
        }
    }

    #[test]
    fn a_link_to_more_than_rows_is_refused_by_each_read_of_the_rows() {
        let forms = forms();
        let mut image = linked_image(&forms);
        for held in cases(&forms, "refusedLinked") {
            let at = put(&mut image, &[mask::NEXT | mask::AT, number(&held["at"]), 5, ENTRY.0, 3]);
            assert_eq!(refusing(&image, at), ["the whole", "its rows", "a site's rows", "what it owns"], "{held}");
        }
    }

    #[test]
    fn a_field_is_refused_by_each_read_of_it() {
        const SPAN: [u32; 3] = [5, ENTRY.0, 3];
        let with = |flags: u32, before: &[u32], after: &[u32]| [&[flags][..], before, after].concat();
        let past_the_rows = ["the whole", "its facts", "its span", "its source", "its own node's site", "its spans", "an address in its spans", "its starts", "a read's spans and starts", "its rows", "a site's rows", "what it owns"];
        let mut image = BuiltImage::new();
        for (why, words, reads) in [
            ("a link to address 0", with(mask::NEXT | mask::AT, &[0], &SPAN), &["the whole", "its rows", "a site's rows", "what it owns"][..]),
            ("a row marking changed edges", with(mask::INNER | mask::AT, &[2], &SPAN), &["the whole", "its rows", "a site's rows", "what it owns"]),
            ("a site table of no site", with(mask::SITES | mask::AT, &[0], &SPAN), &past_the_rows),
            ("a site table past the words", with(mask::SITES | mask::AT, &[9], &SPAN), &past_the_rows),
            ("a span of a kind", vec![mask::AT, 1 << 16 | 5, ENTRY.0, 3], &["the whole", "its facts", "its span", "what it owns"]),
            ("a replacement table at address 0", with(mask::AT | mask::TABLE, &SPAN, &[0]), &["the whole", "its facts"]),
            ("a source at address 0", with(mask::AT | mask::SOURCE, &SPAN, &[0]), &["the whole", "its facts", "its source", "what it owns"]),
            ("a delimiters setting with a bit that names none", with(mask::AT | mask::DELIMITER, &SPAN, &[8]), &["the whole", "its facts"]),
            ("a depth of none", with(mask::AT | mask::DEPTH, &SPAN, &[0]), &["the whole", "its facts"]),
            ("a site at no word", with(mask::AT | mask::AT_SITE, &SPAN, &[32]), &["the whole", "its facts", "its own node's site"]),
            ("flanks that are none", with(mask::AT | mask::FLANKS, &SPAN, &[0]), &["the whole"]),
        ] {
            let at = put(&mut image, &words);
            assert_eq!(refusing(&image, at), reads, "{why}");
        }
        let at = put(&mut image, &[mask::NEXT, 0]);
        assert_eq!(RowFields::read(&image, at), Err(malformed("record address", 0)), "no side record is read at address 0");
    }

    #[test]
    fn a_field_whose_words_hold_no_value_is_refused() {
        let forms = forms();
        let mut image = BuiltImage::new();
        let past = [vec![mask::SLOTS, u32::MAX], vec![mask::SITES, u32::MAX], vec![mask::STARTS, 1_000], vec![mask::NEXT, (MAX_BUILT_CHUNKS - 1) << CHUNK_SHIFT]];
        for words in cases(&forms, "refusedByNative").iter().map(|case| numbers(&case["words"])).chain(past) {
            let at = put(&mut image, &words);
            assert!(SideRecord::read(&image, at).is_err(), "{words:?}");
        }
        assert!(SideRecord::read(&image, Address::new(40, 0).expect("in range")).is_err(), "an address in no chunk");
    }

    #[test]
    fn a_write_refuses_what_a_read_refuses_before_it_takes_a_word() {
        let text = SideRecord { at: Some(slice(ENTRY, 0, 5)), ..SideRecord::default() };
        let row = RowFields(side::RowFields { leading: Some(CellWord(8)), ..side::RowFields::default() });
        let with_rows = |rows: side::RowFields| SideRecord { rows: RowFields(rows), ..SideRecord::default() };
        let refused = [
            ("a replacement table without a base slice", SideRecord { table: Some(TABLE), ..SideRecord::default() }),
            ("a replacement table at address 0", SideRecord { table: Some(Address::NONE), ..text.clone() }),
            ("an opaque token without its text", SideRecord { opaque_token: true, ..SideRecord::default() }),
            ("an opaque token with a replacement table", SideRecord { opaque_token: true, table: Some(TABLE), ..text.clone() }),
            ("an opaque token at a site of its own", SideRecord { opaque_token: true, at_site: Some(CellSite { word: 4, item: 0 }), ..text.clone() }),
            ("a link beside rows", SideRecord { rows: RowFields(side::RowFields { next: Some(TABLE), ..row.0 }), ..text.clone() }),
            ("a link to address 0", SideRecord { rows: linked(Address::NONE), ..text }),
            ("a whole string for a span", SideRecord { at: Some(TextRef::Whole { kind: KindId::BLANK, entry: ENTRY }), ..SideRecord::default() }),
            ("a span of a kind", SideRecord { at: Some(TextRef::Slice { kind: KindId(1), entry: ENTRY, offset: 0, len: 5 }), ..SideRecord::default() }),
            ("a span naming no entry", SideRecord { at: Some(slice(Address::NONE, 0, 5)), ..SideRecord::default() }),
            ("a span past the last byte an offset reaches", SideRecord { at: Some(slice(ENTRY, u32::MAX, 5)), ..SideRecord::default() }),
            ("a source at address 0", SideRecord { source: Some(0), ..SideRecord::default() }),
            ("a delimiters setting with a bit that names none", SideRecord { delimiter: Some(Delimiter(8)), ..SideRecord::default() }),
            ("a flank of two kinds", SideRecord { flanks: Flanks { before: LayoutKinds(3), after: LayoutKinds::NONE }, ..SideRecord::default() }),
            ("a site past what a node's name holds", SideRecord { at_site: Some(CellSite { word: 4, item: NodeId::SITE_ITEMS }), ..SideRecord::default() }),
            ("a row marking changed edges", with_rows(side::RowFields { inner: Some(CellWord(1)), ..side::RowFields::default() })),
            ("a site's row marking changed edges", with_rows(side::RowFields { sites: vec![(4, CellWord(2))], ..side::RowFields::default() })),
            ("sites out of key order", with_rows(side::RowFields { sites: vec![(4, CellWord(0)), (2, CellWord(0))], ..side::RowFields::default() })),
            ("a span of a read's that ends where it starts", SideRecord { spans: vec![Address(9)..Address(9)], ..SideRecord::default() }),
            ("starts out of order", SideRecord { starts: Some(vec![4, 4]), ..SideRecord::default() }),
        ];
        let mut arena = Arena::new();
        let before = arena.mark();
        for (why, record) in refused {
            assert!(record.write_in(&mut arena).is_err(), "{why}");
            assert_eq!(arena.mark(), before, "{why}: no word is taken");
            assert!(record.write(&mut |_| panic!("{why}: placed")).is_err(), "{why}");
        }
        assert_eq!(SideRecord::default().write_in(&mut arena), Ok(Address::NONE), "an empty side record is none");
        assert_eq!(SideRecord::default().write(&mut |_| panic!("placed")), Ok(Address::NONE));
        assert_eq!(SideRecord::read(&arena, Address::NONE), Ok(SideRecord::default()));
        assert_eq!(owned(&arena, Address::NONE), Vec::new());
    }

    #[test]
    fn a_side_record_s_fields_are_written_and_read_back_in_every_combination_it_holds_and_in_no_other() {
        let mut arena = Arena::new();
        let own = RowFields(side::RowFields { leading: Some(CellWord(8)), sites: vec![(4, CellWord(0))], ..side::RowFields::default() });
        let block = arena.push(&own.words().expect("its words")).expect("room");
        let under = RowFields(side::RowFields { next: Some(block), ..own.0.clone() });
        let written = arena.mark();
        let mut counts = [0; 2];
        for (rows, back) in [(RowFields::default(), RowFields::default()), (own.clone(), own), (linked(block), under)] {
            for at in [None, Some(slice(ENTRY, 3, 5)), Some(slice(ENTRY, 0, 65_534))] {
                for (table, opaque_token) in [(None, false), (None, true), (Some(TABLE), false), (Some(TABLE), true)] {
                    for (trailing_choice, held) in [None, Some(false), Some(true)].into_iter().flat_map(|choice| (0..64_u32).map(move |held| (choice, held))) {
                        let has = |bit: u32| held >> bit & 1 == 1;
                        let record = SideRecord {
                            at,
                            table,
                            opaque_token,
                            trailing_choice,
                            changed: ChangedEdges { leading: has(0), trailing: false },
                            delimiter: has(1).then_some(Delimiter::NONE),
                            separator_kind: has(2).then_some(KindId(12)),
                            slots: if has(3) { vec![SideSlot { word: 2, ..SideSlot::default() }] } else { Vec::new() },
                            depth: if has(4) { -2 } else { 0 },
                            at_site: has(5).then_some(CellSite { word: 4, item: 0 }),
                            rows: rows.clone(),
                            ..SideRecord::default()
                        };
                        let holds = (table.is_none() || at.is_some()) && (!opaque_token || (at.is_some() && table.is_none() && !has(5)));
                        counts[usize::from(holds)] += 1;
                        let side = record.write_in(&mut arena);
                        assert_eq!(side.is_ok(), holds, "{record:?}");
                        if let Ok(side) = side {
                            assert_eq!(SideRecord::read(&arena, side), Ok(SideRecord { rows: back.clone(), ..record }));
                        }
                        arena.rewind(written);
                    }
                }
            }
        }
        assert_eq!(counts, [3_456, 3_456], "those refused, and those held");
    }

    #[test]
    fn a_span_with_a_link_takes_five_words_one_more_with_a_table_and_one_more_extended() {
        for (len, words) in [(5, 5), (65_533, 5), (65_534, 6)] {
            for table in [None, Some(TABLE)] {
                let mut taken = 0;
                let record = SideRecord { at: Some(slice(ENTRY, 3, len)), table, rows: linked(ENTRY), ..SideRecord::default() };
                record.write(&mut |words| {
                    taken = words.len();
                    Ok(ENTRY)
                }).expect("written");
                assert_eq!(taken, words + usize::from(table.is_some()), "{len} bytes, table {table:?}");
            }
        }
    }

    #[test]
    fn each_field_before_the_slots_lies_where_a_whole_read_finds_it() {
        let forms = forms();
        let mut image = linked_image(&forms);
        for name in ["every field of a record with its rows", "every field of a record with a link"] {
            let case = cases(&forms, "sides").iter().find(|case| case["name"] == name).expect("a side record");
            let record = SideRecord { source: Some(ENTRY.0), ..record_of(case) };
            let at = record.write(&mut |words| Ok(put(&mut image, words))).expect("written");
            let firsts = [5, 0, 1, TABLE.0, ENTRY.0, 2, 12, 8];
            for (&(bit, _), first) in BEFORE_SLOTS.iter().zip(firsts) {
                assert_eq!(SideFacts::fixed_field::<1>(&image, at, bit), Ok(Some([first])), "{name}: field {bit:#x}");
            }
        }
    }

    #[test]
    fn a_field_alone_reads_back_as_written() {
        let arm = |strength| Some(EdgeArm { arm: KindId(31), strength });
        for record in [
            SideRecord { edges: Some(Edges::NONE), ..SideRecord::default() },
            SideRecord { edges: Some(Edges { before: arm(None), after: arm(Some(SeamStrength::Trivia)) }), ..SideRecord::default() },
            SideRecord { span: Some(PointSpan { start: Point { row: 0, column: 0 }, end: Point { row: 0, column: 0 } }), ..SideRecord::default() },
            SideRecord { flanks: Flanks { before: LayoutKinds::NEWLINE, after: LayoutKinds::SPACE }, ..SideRecord::default() },
            SideRecord { delimiter: Some(Delimiter::NONE), ..SideRecord::default() },
            SideRecord { changed: ChangedEdges { leading: false, trailing: true }, ..SideRecord::default() },
            SideRecord { starts: Some(Vec::new()), ..SideRecord::default() },
            SideRecord { depth: i32::MIN, ..SideRecord::default() },
            SideRecord { breaks_lf: true, ..SideRecord::default() },
        ] {
            let mut arena = Arena::new();
            let at = record.write_in(&mut arena).expect("written");
            assert_ne!(at, Address::NONE, "{record:?}");
            assert_eq!(SideRecord::starts_at(&arena, at), Ok(record.starts.as_deref()), "{record:?}");
            assert_eq!(SideRecord::read(&arena, at), Ok(SideRecord { starts: None, ..record }));
        }
    }

    #[test]
    fn a_side_record_ending_at_the_packed_word_boundary_reads_back() {
        let mut arena = Arena::new();
        arena.alloc(CHUNK_WORDS).expect("a full chunk");
        arena.alloc(CHUNK_WORDS - 4).expect("leave four words");
        let record = SideRecord { at: Some(slice(ENTRY, 3, 5)), ..SideRecord::default() };
        let at = record.write_in(&mut arena).expect("written");
        assert_eq!(at.word(), CHUNK_WORDS - 4);
        assert_eq!(SideRecord::read(&arena, at), Ok(record));
    }

    #[test]
    fn one_site_s_rows_read_alone_are_the_ones_the_whole_read_holds_for_it() {
        let site_key = side::RowFields::site_key;
        let mut arena = Arena::new();
        let sites: Vec<(u32, CellWord)> = (0..40).flat_map(|item| [(site_key(3, item, 0), CellWord((100 + item) << 2)), (site_key(3, item, 1), CellWord((200 + item) << 2))]).collect();
        let rows = RowFields(side::RowFields { leading: Some(CellWord(8 << 2)), sites, ..side::RowFields::default() });
        let under = arena.push(&rows.words().expect("its words")).expect("room");
        let beside = SideRecord { rows: rows.clone(), depth: 2, ..SideRecord::default() }.write_in(&mut arena).expect("written");
        let over = SideRecord { rows: linked(under), depth: 2, ..SideRecord::default() }.write_in(&mut arena).expect("written");
        for (side, next) in [(under, None), (beside, None), (over, Some(under))] {
            let whole = RowFields::read(&arena, side).expect("read").expect("its rows");
            assert_eq!(whole, RowFields(side::RowFields { next, ..rows.0.clone() }));
            for item in [0, 17, 39] {
                let alone = RowFields::read_site(&arena, side, 3, item).expect("read").expect("its rows");
                assert_eq!((alone.next, alone.leading), (next, whole.leading));
                assert_eq!(alone.sites, whole.sites.iter().copied().filter(|&(key, _)| side::RowFields::site_of(key).1 == item).collect::<Vec<_>>());
            }
            assert_eq!(RowFields::read_site(&arena, side, 3, 40).expect("read").expect("its rows").sites, Vec::new(), "an item past the rows kept has none");
            assert_eq!(RowFields::read_site(&arena, side, 2, 0).expect("read").expect("its rows").sites, Vec::new(), "a slot no row is kept at has none");
        }
        assert_eq!(SideFacts::read(&arena, beside).map(|facts| facts.depth), Ok(2), "the field after a site table");
    }

    #[test]
    fn a_record_s_rows_are_found_through_its_header_wherever_its_side_record_lies() {
        let mut image = BuiltImage::new();
        let far = put(&mut image, &[mask::NEXT, 0]);
        let sites = [0, 1].map(|item| (side::RowFields::site_key(2, item, 0), CellWord(12 + 4 * item)));
        let rows = RowFields(side::RowFields { leading: Some(CellWord(8)), sites: sites.to_vec(), ..side::RowFields::default() });
        let under = put(&mut image, &rows.words().expect("its words"));
        let over = put(&mut image, &[mask::NEXT | mask::DEPTH, under.0, 1]);
        let near = image.open_chunk();
        let of_first_site = |rows: RowFields| RowFields(side::RowFields { sites: sites[..1].to_vec(), ..rows.0 });
        let through = RowFields(side::RowFields { next: Some(under), ..rows.0.clone() });
        for (side, expected) in [(Address::NONE, Ok(None)), (under, Ok(Some(rows))), (over, Ok(Some(through)))] {
            let at = image.record_in(near, KindId(9), 2, &[(1, side.0)]);
            let head = header(KindId(9), 0);
            assert_eq!(RowFields::of_record(&image, at), expected.clone().map(|rows: Option<RowFields>| (head, side, rows)));
            assert_eq!(RowFields::of_record_at_site(&image, at, 2, 0), expected.map(|rows| (head, side, rows.map(of_first_site))));
        }
        let at = image.record_in(near, KindId(9), 2, &[(1, far.0)]);
        assert!(RowFields::of_record(&image, at).is_err(), "a link to address 0");
        assert_eq!(RowFields::of_side(&image, far, Some(mask::DEPTH)), Ok(None), "a mask of other fields tells it without a read");
    }

    #[test]
    fn a_side_record_owns_its_text_and_its_rows_or_its_link_once_and_never_its_table() {
        let forms = forms();
        let mut image = linked_image(&forms);
        for case in cases(&forms, "sides") {
            let at = put(&mut image, &numbers(&case["words"]));
            let rows = rows_of(case);
            let entry = case.get("at").map(|at| Owned::Text(Address(number(&at["entry"]))));
            let source = case.get("source").map(|source| Owned::Text(Address(number(source))));
            let lists = case.get("spansAndStarts").map(number).filter(|&at| at != 0).map(|at| Owned::Side(Address(at)));
            let expected: Vec<Owned> = rows.next.map(Owned::Rows).into_iter().chain(rows.cells().filter(|cell| cell.0 != 0).map(Owned::Row)).chain(entry).chain(source).chain(lists).collect();
            assert_eq!(owned(&image, at), expected, "{}", case["name"]);
        }
    }

    #[test]
    fn a_second_rebuild_links_the_same_rows_and_nothing_names_the_first_side_record() {
        let mut arena = Arena::new();
        let row = |run: u32| CellWord((3 << CHUNK_SHIFT | run) << 2);
        let rows = RowFields(side::RowFields { leading: Some(row(1)), sites: vec![(side::RowFields::site_key(2, 0, 0), row(5))], ..side::RowFields::default() });
        let block = arena.push(&rows.words().expect("its words")).expect("room");
        let entries = [ENTRY, Address(ENTRY.0 + 40), Address(ENTRY.0 + 80)];
        let outer = |entry| SideRecord { at: Some(slice(entry, 0, 5)), table: Some(TABLE), rows: linked(block), ..SideRecord::default() };
        let mut side = outer(entries[0]).write_in(&mut arena).expect("written");
        let mut given: Vec<Owned> = Vec::new();
        for &entry in &entries[1..] {
            let displaced = side;
            side = outer(entry).write_in(&mut arena).expect("written");
            assert!(!arena.words(side, 6).expect("its words").contains(&displaced.0), "nothing names the one it displaces");
            // The rows are the successor's: the displaced one is released with its link taken out.
            let cleared = SideRecord { rows: RowFields::default(), ..SideRecord::read(&arena, displaced).expect("read") };
            cleared.write(&mut |words| {
                arena.words_mut(displaced, u32::try_from(words.len()).expect("a length"))?.copy_from_slice(words);
                Ok(displaced)
            }).expect("one word fewer, written over in place");
            given.extend(given_back(&arena, displaced));
            assert_eq!(RowFields::read(&arena, side), Ok(Some(RowFields(side::RowFields { next: Some(block), ..rows.0.clone() }))), "the rows, still one link away");
        }
        assert_eq!(given, [Owned::Text(entries[0]), Owned::Text(entries[1])], "each displaced one gives back its own text alone");
        given.extend(given_back(&arena, side));
        assert_eq!(given[2..], [Owned::Rows(block), Owned::Text(entries[2]), Owned::Row(row(1)), Owned::Row(row(5))], "the last one gives back the rows once");
    }

    #[test]
    fn a_side_record_placed_twice_has_rows_of_its_own_each_time_and_names_none_of_the_one_it_was_read_from() {
        let mut arena = Arena::new();
        let rows = RowFields(side::RowFields { leading: Some(CellWord(3 << CHUNK_SHIFT << 2)), sites: vec![(4, CellWord(0))], ..side::RowFields::default() });
        let block = arena.push(&rows.words().expect("its words")).expect("room");
        let from = SideRecord { at: Some(slice(ENTRY, 3, 5)), rows: linked(block), depth: 2, ..SideRecord::default() }.write_in(&mut arena).expect("written");
        let read = SideRecord::read(&arena, from).expect("read");
        assert!(read.write_in(&mut arena).is_err(), "as it was read, it names the rows of the one it was read from");
        let copy = SideRecord { rows, ..read };
        for _ in 0..2 {
            let at = copy.write_in(&mut arena).expect("written");
            assert_eq!(SideRecord::read(&arena, at), Ok(copy.clone()));
            assert_eq!(owned(&arena, at), [Owned::Row(CellWord(3 << CHUNK_SHIFT << 2)), Owned::Text(ENTRY)], "no linked side record");
        }
        assert_eq!(given_back(&arena, from), [Owned::Rows(block), Owned::Text(ENTRY), Owned::Row(CellWord(3 << CHUNK_SHIFT << 2))], "the first still gives back its own");
    }

    #[test]
    fn two_holders_of_one_replacement_table_give_back_their_own_texts_in_either_order() {
        let mut arena = Arena::new();
        let holders = [slice(ENTRY, 0, 12), slice(ENTRY, 7, 4)].map(|at| SideRecord { at: Some(at), table: Some(TABLE), ..SideRecord::default() }.write_in(&mut arena).expect("written"));
        for order in [holders, [holders[1], holders[0]]] {
            for side in order {
                assert_eq!(given_back(&arena, side), [Owned::Text(ENTRY)], "one hold of the entry for each holder, and none of the table");
                assert_eq!(SideFacts::read(&arena, side).map(|facts| facts.table), Ok(Some(TABLE)));
            }
        }
    }

    #[test]
    fn a_refusal_of_the_visit_ends_it() {
        let mut arena = Arena::new();
        let rows = RowFields(side::RowFields { leading: Some(CellWord(8)), trailing: Some(CellWord(12)), ..side::RowFields::default() });
        let at = SideRecord { at: Some(slice(ENTRY, 0, 5)), rows, ..SideRecord::default() }.write_in(&mut arena).expect("written");
        let mut visited = 0;
        let refused = owned_by_side(&arena, at, &mut |_| {
            visited += 1;
            Err(ArenaError::Full)
        });
        assert_eq!((refused, visited), (Err(ArenaError::Full), 1));
    }

    /// A record in chunks that count, its side record and its rows' runs
    /// placed by the writer that writes its rows over.
    struct Counted {
        chunks: ArenaChunks,
        record: Address,
    }

    impl Counted {
        /// The record with the side record `side`, whose link names one of
        /// the rows `under`.
        fn new(side: &SideRecord, under: Option<&RowFields>) -> Self {
            let mut chunks = ArenaChunks::new(|_| None);
            let mut writer = ParsedWriter::new(&mut chunks);
            let link = under.map(|rows| writer.push(&rows.words().expect("its words")).expect("room"));
            let rows = link.map_or_else(|| side.rows.clone(), linked);
            let side = SideRecord { rows, ..side.clone() }.write_in(&mut writer).expect("written");
            let record = writer.push(&[header(KindId(9), 0), side.0]).expect("room");
            Self { chunks, record }
        }

        /// A run of `items` spaces, held once.
        fn row(&mut self, items: usize) -> CellWord {
            side::RowFields::place_row(&mut ParsedWriter::new(&mut self.chunks), &vec![CellWord(unit_cell(KindId(5))); items]).expect("placed")
        }

        fn read(&self) -> (Address, SideRecord) {
            let side = crate::arena::side_of(&self.chunks, self.record).expect("its header");
            (side, SideRecord::read(&self.chunks, side).expect("its side record"))
        }

        /// The record holds `rows`, written over the ones it holds, whose
        /// link they carry as a change of the rows read does.
        fn write(&mut self, rows: RowFields) {
            let (_, side, old) = RowFields::of_record(&self.chunks, self.record).expect("its rows");
            let next = old.as_ref().and_then(|old| old.next);
            RowFields::write_over(&mut ParsedWriter::new(&mut self.chunks), self.record, side, old.as_ref(), RowFields(side::RowFields { next, ..rows.0 })).expect("written over");
        }

        fn live(&mut self, at: Address) -> bool {
            self.chunks.count_of(at).expect("an entry") != 0
        }
    }

    fn leading(cell: CellWord) -> RowFields {
        RowFields(side::RowFields { leading: Some(cell), ..side::RowFields::default() })
    }

    #[test]
    fn rows_are_written_over_beside_the_other_fields_which_stay_as_they_are() {
        let other = SideRecord { at: Some(slice(ENTRY, 3, 70_000)), separator_kind: Some(KindId(7)), slots: vec![SideSlot { word: 2, ..SideSlot::default() }], depth: -1, trailing_choice: Some(true), ..SideRecord::default() };
        let mut held = Counted::new(&other, None);
        let (first, _) = held.read();
        let (row, twin, site) = (held.row(1), held.row(2), held.row(3));

        held.write(leading(row));
        let (beside, read) = held.read();
        assert_eq!(read, SideRecord { rows: leading(row), ..other.clone() });
        assert!(!held.live(first), "the side record it displaces is given back");

        held.write(leading(twin));
        assert_eq!(held.read(), (beside, SideRecord { rows: leading(twin), ..other.clone() }), "as many words are written over in place");
        assert!(!held.live(row.address()) && held.live(twin.address()), "the run it no longer names is released");

        let sited = RowFields(side::RowFields { sites: vec![(side::RowFields::site_key(2, 0, 0), site)], ..leading(twin).0 });
        held.write(sited.clone());
        let (longer, read) = held.read();
        assert_eq!(read, SideRecord { rows: sited, ..other.clone() });
        assert!(!held.live(beside) && held.live(twin.address()) && held.live(site.address()), "the kept run moves with its count");

        let turned = RowFields(side::RowFields { trailing: Some(twin), ..leading(site).0 });
        held.write(turned.clone());
        assert_eq!(held.read().1, SideRecord { rows: turned, ..other.clone() });
        assert!(!held.live(longer) && held.live(twin.address()) && held.live(site.address()), "runs that change places keep their counts");

        let last = held.read().0;
        held.write(RowFields::default());
        assert_eq!(held.read().1, other);
        assert_eq!([last, twin.address(), site.address()].map(|at| held.live(at)), [false; 3]);
    }

    #[test]
    fn a_record_with_no_other_field_names_a_side_record_only_while_it_has_a_row() {
        let mut held = Counted::new(&SideRecord::default(), None);
        assert_eq!(held.read().0, Address::NONE);
        held.write(RowFields::default());
        assert_eq!(held.read().0, Address::NONE);
        let row = held.row(1);
        held.write(leading(row));
        let (side, read) = held.read();
        assert_eq!(read, SideRecord { rows: leading(row), ..SideRecord::default() });
        held.write(leading(CellWord(0)));
        assert_eq!(held.read(), (side, SideRecord { rows: leading(CellWord(0)), ..SideRecord::default() }), "an empty row is a row");
        held.write(RowFields::default());
        assert_eq!(held.read().0, Address::NONE);
        assert!(!held.live(side) && !held.live(row.address()));
    }

    #[test]
    fn rows_under_a_link_are_written_over_where_they_lie() {
        let outer = SideRecord { at: Some(slice(ENTRY, 3, 5)), table: Some(TABLE), ..SideRecord::default() };
        let through = |next, rows: RowFields| SideRecord { rows: RowFields(side::RowFields { next: Some(next), ..rows.0 }), ..outer.clone() };
        let mut held = Counted::new(&outer, Some(&leading(CellWord(0))));
        let (side, read) = held.read();
        let link = read.rows.next.expect("a link");
        let (row, site) = (held.row(1), held.row(2));

        held.write(leading(row));
        assert_eq!(held.read(), (side, through(link, leading(row))), "as many words are written over in place");

        let sited = RowFields(side::RowFields { sites: vec![(side::RowFields::site_key(2, 0, 0), site)], ..leading(row).0 });
        held.write(sited.clone());
        let (outer_at, read) = held.read();
        let moved = read.rows.next.expect("a link");
        assert_eq!((outer_at, read), (side, through(moved, sited)), "the side record names the rows written anew");
        assert!(moved != link && !held.live(link) && held.live(row.address()));

        held.write(RowFields::default());
        let (alone, read) = held.read();
        assert_eq!(read, outer, "no row is left, and no link");
        assert_ne!(alone, side);
        assert_eq!([side, moved, row.address(), site.address()].map(|at| held.live(at)), [false; 4]);
    }

    const INTERIOR: RecordShape = RecordShape { words: 4, cells: &[CellShape { word: 2, key: "_content", ..CellShape::BARE }], slots: &[BodySlot::Cell(0), BodySlot::TextFlag { word: 3, bit: 0, spelling: "r" }], own_text: true, ..RecordShape::BARE };

    #[test]
    fn an_opaque_token_is_admitted_with_its_whole_text_and_no_model_word() {
        let mut image = BuiltImage::new();
        let text = "\\q\r\n東";
        let other = image.entry("a longer text beside it");
        let entry = image.entry(text);
        let len = u32::try_from(text.len()).expect("a length");
        let marked = |at| SideRecord { at, opaque_token: true, ..SideRecord::default() };
        let whole = marked(Some(slice(entry, 0, len)));
        let at = image.record(KindId(9), INTERIOR.words, &[]);
        assert_eq!(admit_opaque(&image, at, INTERIOR, &whole), Ok(()));
        assert_eq!(image.text_of(whole.at.expect("its text")).expect("its bytes"), text.as_bytes());

        for (why, shape) in [
            ("a kind whose text is not its own", RecordShape { own_text: false, ..INTERIOR }),
            ("a token with no slot", RecordShape { slots: &[], ..INTERIOR }),
            ("a record its shape runs past", RecordShape { words: CHUNK_WORDS, ..INTERIOR }),
        ] {
            assert!(admit_opaque(&image, at, shape, &whole).is_err(), "{why}");
        }
        for (why, span) in [
            ("no text", None),
            ("a text without its first byte", Some(slice(entry, 1, len - 1))),
            ("a text without its last byte", Some(slice(entry, 0, len - 1))),
            ("a text past its entry", Some(slice(entry, 0, len + 1))),
            ("a text as long as its entry, from its second byte", Some(slice(entry, 1, len))),
            ("another entry's length", Some(slice(other, 0, len))),
            ("a whole string", Some(TextRef::Whole { kind: KindId::BLANK, entry })),
            ("an address in no string chunk", Some(slice(at, 0, len))),
        ] {
            assert!(admit_opaque(&image, at, INTERIOR, &marked(span)).is_err(), "{why}");
        }
        for (word, value) in [(2, unit_cell(KindId(5))), (3, 1)] {
            let held = image.record(KindId(9), INTERIOR.words, &[(word, value)]);
            assert!(admit_opaque(&image, held, INTERIOR, &whole).is_err(), "model word {word} holds {value}");
            assert_eq!(admit_opaque(&image, held, INTERIOR, &SideRecord { opaque_token: false, ..whole.clone() }), Ok(()), "the same bytes without the mark");
        }
        assert_eq!(admit_opaque(&image, at, RecordShape::BARE, &SideRecord::default()), Ok(()), "a record that is no opaque token");
    }

    #[test]
    fn no_mask_tells_the_words_of_another_version_apart() {
        let forms = forms();
        let cells: Value = serde_json::from_str(include_str!("cell-forms.json")).expect("the fixture parses");
        let refused = &forms["refusedByVersion"];
        assert_ne!(number(&refused["version"]), RECORD_CODEC_VERSION);
        assert_eq!(refused["sides"], cases(&cells, "sides").iter().map(|side| side["words"].clone()).collect::<Value>());
        // A read of that version whose list of replaced ranges is not empty.
        let mut image = BuiltImage::new();
        let at = put(&mut image, &[numbers(&refused["sides"][4])[0], 196_612, 3, 0]);
        assert_eq!(SideRecord::read(&image, at), Ok(SideRecord { source: Some(196_612), spans_and_starts: Some(Address(3)), trailing_choice: Some(false), breaks_lf: true, ..SideRecord::default() }));
    }

    #[test]
    fn a_read_s_own_side_record_takes_its_spans_and_starts_once_at_its_end() {
        let mut arena = Arena::new();
        let read = SideRecord::of_read(ENTRY, true).write_in(&mut arena).expect("written");
        assert_eq!(arena.words(read, READ_SIDE_WORDS).expect("its words").len(), 3);
        assert_eq!(SideRecord::spans_and_starts_of(&arena, read), Ok(Address::NONE));
        assert_eq!((read_spans(&arena, read), read_entry_starts(&arena, read)), (Ok(Vec::new()), Ok(None)), "none before the read's end");
        assert_eq!(read_holds(&arena, read, Address(4)), Ok(false), "nothing before the read's end");
        assert_eq!(owned(&arena, read), [Owned::Text(ENTRY)], "its source alone before the read's end");
        let spans = vec![Address(4)..Address(9), Address(20)..Address(24)];
        let written = SideRecord { spans: spans.clone(), starts: Some(vec![3]), ..SideRecord::default() }.write_in(&mut arena).expect("written");
        SideRecord::fill_spans_and_starts(&mut arena, read, written).expect("filled");
        assert_eq!(read_spans(&arena, read), Ok(spans));
        assert_eq!([3, 4, 8, 9, 19, 20, 23, 24].map(|at| read_holds(&arena, read, Address(at))), [false, true, true, false, false, true, true, false].map(Ok), "a span holds its start and not its end");
        assert_eq!(read_entry_starts(&arena, read), Ok(Some(&[3][..])));
        assert_eq!((read_source(&arena, read), read_breaks_lf(&arena, read)), (Ok(ENTRY), Ok(true)));
        let other_breaks = SideRecord::of_read(ENTRY, false).write_in(&mut arena).expect("written");
        assert_eq!(read_breaks_lf(&arena, other_breaks), Ok(false), "a source with another line break");
        assert_eq!(owned(&arena, read), [Owned::Text(ENTRY), Owned::Side(written)]);
        assert!(SideRecord::fill_spans_and_starts(&mut arena, read, written).is_err(), "a read's end fills it once");
        let other = SideRecord { edges: Some(Edges::NONE), ..SideRecord::default() }.write_in(&mut arena).expect("written");
        assert_eq!(arena.words(other, READ_SIDE_WORDS).map(|words| words[2]), Ok(0), "as many words, the last one 0");
        assert!(SideRecord::fill_spans_and_starts(&mut arena, other, written).is_err(), "only a read's own side record takes them");
        assert!(read_source(&arena, written).is_err(), "a side record that names no source");
        assert_eq!(read_breaks_lf(&arena, other), Ok(false));
    }

    #[test]
    fn only_the_reads_of_the_spans_and_of_the_starts_refuse_what_those_hold() {
        let mut image = BuiltImage::new();
        for words in [vec![mask::SPANS, 1, 5, 9], vec![mask::SPANS, 1, SPAN_WORD | 9, 4], vec![mask::SPANS, 1, SPAN_WORD | 9, SPAN_WORD | 4], vec![mask::SPANS, 1, SPAN_WORD | 9, SPAN_WORD | 9]] {
            let at = put(&mut image, &words);
            assert_eq!(refusing(&image, at), ["its spans", "an address in its spans"], "{words:?}");
        }
        for words in [vec![mask::STARTS, 2, 4, 4], vec![mask::STARTS, 2, 9, 3]] {
            let at = put(&mut image, &words);
            assert_eq!(refusing(&image, at), ["its starts"], "{words:?}");
        }
        for words in [vec![mask::SPANS], vec![mask::SPANS, 0], vec![mask::SPANS, 2, SPAN_WORD | 1, SPAN_WORD | 2], vec![mask::SPANS, u32::MAX]] {
            let at = put(&mut image, &words);
            assert_eq!(refusing(&image, at), ["the whole", "its facts", "its spans", "an address in its spans", "a read's spans and starts", "what it owns"], "{words:?}: the reads that go past the spans");
        }
    }

    #[test]
    fn no_word_of_a_read_s_spans_names_a_chunk() {
        let mut arena = Arena::new();
        let root = Address::new(2, 0).expect("an address");
        let record = SideRecord { spans: vec![root..Address(root.0 + 105)], ..SideRecord::default() };
        let at = record.write_in(&mut arena).expect("written");
        let words = arena.words(at, 4).expect("its words");
        assert_eq!(words[1], 1, "one span");
        assert!(words[2..].iter().all(|&word| Address(word).chunk() >= MAX_BUILT_CHUNKS), "{words:?}: a span's address word names no record a header could be read at");
    }

    #[test]
    fn a_run_s_cell_is_what_a_row_holds() {
        let mut held = Counted::new(&SideRecord::default(), None);
        let row = held.row(2);
        held.write(leading(row));
        let (_, read) = held.read();
        let cells: Vec<CellWord> = ListCell::of_word(read.rows.leading.expect("a row"), &held.chunks).and_then(|run| Ok(run.cells(&held.chunks)?.collect())).expect("its cells");
        assert_eq!(cells, vec![CellWord(unit_cell(KindId(5))); 2]);
    }
}
