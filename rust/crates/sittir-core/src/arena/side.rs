//! A record's side record: the layout facts beside its slots. Word 0 is a
//! mask of the fields present, and the fields follow in a fixed order:
//! `at` (the record's span, a `TextRef`), `edges`, `span`, `source`, `delimiter`, `separator_kind`, `flanks`, `slots`. `changed` is
//! two bits of the mask.
//! The record's sides and its unit and leaf sites' are in a side record of
//! rows (`RowFields`) written over it, which names it.

use super::cell::CellWord;
use super::site::CellSite;
use super::{Address, ArenaError, ArenaRead, RecordSpace, TextRef};
use crate::options::{EdgeArm, Edges};
use crate::points::{Point, PointSpan};
use crate::slot::ChangedEdges;
use crate::spacing::SeamStrength;
use crate::trivia_table::TriviaSide;
use crate::types::{Delimiter, FieldId, KindId, NodeIndex, Span};

/// The fields a reader of a record finds before a list's delimiters
/// setting, in the order the side record holds them after its mask word:
/// each one's mask bit and the words it takes, the span's those of its
/// `TextRef`, then the list settings a builder writes, the delimiters and
/// the chosen separator, one word each. The addon exports them: JavaScript
/// reads a parsed record's span, its source and a list's delimiters setting
/// through them, and writes a built list's
/// settings and the edges a copied leaf's one holder changed, two flags
/// that take no words.
pub mod field {
    pub const AT: u32 = super::mask::AT;
    pub const EDGES: u32 = super::mask::EDGES;
    pub const EDGES_WORDS: u32 = 2;
    pub const SPAN: u32 = super::mask::SPAN;
    pub const SPAN_WORDS: u32 = 4;
    pub const SOURCE: u32 = super::mask::SOURCE;
    pub const SOURCE_WORDS: u32 = 1;
    pub const READ: u32 = super::mask::READ;
    pub const READ_WORDS: u32 = 1;
    pub const CHANGED_LEADING: u32 = super::mask::CHANGED_LEADING;
    pub const CHANGED_TRAILING: u32 = super::mask::CHANGED_TRAILING;
    pub const DELIMITER: u32 = super::mask::DELIMITER;
    pub const SEPARATOR_KIND: u32 = super::mask::SEPARATOR_KIND;
    /// A list's own trailing choice, two bits that take no words: whether it
    /// holds one, and whether that is for a separator after its last item
    /// (`SideRecord::trailing_choice`).
    pub const TRAILING_CHOICE: u32 = super::mask::TRAILING_CHOICE;
    /// An opaque token's mark (`SideRecord::opaque_token`), which takes no
    /// words.
    pub const OPAQUE_TOKEN: u32 = super::mask::OPAQUE_TOKEN;
    /// Whether `AT` is the text the record keeps (`SideRecord::keeps_text`),
    /// a bit that takes no words.
    pub const KEEPS_TEXT: u32 = super::mask::KEEPS_TEXT;
    pub const TRAILING_CHOICE_VALUE: u32 = super::mask::TRAILING_CHOICE_VALUE;
    pub const LEADING: u32 = super::mask::LEADING;
    pub const TRAILING: u32 = super::mask::TRAILING;
    pub const INNER: u32 = super::mask::INNER;
    pub const SITES: u32 = super::mask::SITES;
    pub const SITE_WORDS: u32 = 2;
    pub const NEXT: u32 = super::mask::NEXT;
    pub const REPLACED: u32 = super::mask::REPLACED;
    pub const REPLACED_WORDS: u32 = 4;
    /// The fields after a list's settings, up to a parsed node's run, each
    /// one's mask bit, the words a slot entry takes and the one that holds
    /// its separator (`optional_kind`), and the bits a node's
    /// packed word gives its grammar kind, its alias and a record entry
    /// (`RunEntry`): JavaScript reads a parsed cell's row through them.
    pub const FLANKS: u32 = super::mask::FLANKS;
    pub const SLOTS: u32 = super::mask::SLOTS;
    pub const SLOT_ENTRY_WORDS: u32 = super::SLOT_WORDS;
    pub const SLOT_ENTRY_SEPARATOR: u32 = 3;
    pub const TABLE: u32 = super::mask::TABLE;
    pub const PARENT: u32 = super::mask::PARENT;
    pub const NODE: u32 = super::mask::NODE;
    pub const DEPTH: u32 = super::mask::DEPTH;
    pub const RUN: u32 = super::mask::RUN;
    pub const NODE_KIND_MASK: u32 = super::packed::KIND_MASK;
    pub const NODE_ALIASED: u32 = super::packed::ALIASED;
    pub const NODE_RECORD: u32 = super::packed::RECORD;
    /// The field after a parsed node's run that holds the site of the cell
    /// naming the record's own node, and the inner word's bits of a run row
    /// that tell its site apart (`super::inner`).
    pub const AT_SITE: u32 = super::mask::AT_SITE;
    pub const AT_SITE_WORDS: u32 = 1;
    /// The field of a read's own side record that names the side record of
    /// its spans and positions, that one's positions, and the words of one:
    /// JavaScript finds there where a comment and what lies in it stood.
    pub const SPANS_AND_POSITIONS: u32 = super::mask::SPANS_AND_POSITIONS;
    pub const POSITIONS: u32 = super::mask::POSITIONS;
    pub const POSITION_WORDS: u32 = 3;
    pub const ROW_INNER_SITE: u32 = super::inner::SITE;
    pub const ROW_INNER_COUNT_THEN_SITE: u32 = super::inner::COUNT_THEN_SITE;
}

/// What a run row's inner word holds above its value: the site of the cell
/// the row describes, for a row holding no entries inside it; or the count
/// of the entries inside it, a word after the row holding the site; or, with
/// neither bit, that count alone.
pub(crate) mod inner {
    pub const SITE: u32 = 1 << 31;
    pub const COUNT_THEN_SITE: u32 = 1 << 30;
    pub const VALUE: u32 = COUNT_THEN_SITE - 1;
}

/// The word a run row or a side record holds a cell's site in: the site a
/// node's id packs (`NodeId::packed_site`).
pub(super) fn site_word(site: CellSite) -> Result<u32, ArenaError> {
    crate::types::NodeId::try_leaf(1, site.word, site.item).map(crate::types::NodeId::packed_site).ok_or(ArenaError::Unwritable("a cell site past what a node's id holds"))
}

pub(super) fn read_site(word: u32) -> Result<CellSite, ArenaError> {
    crate::types::NodeId::of_packed(1, word).and_then(crate::types::NodeId::site).map(|[word, item]| CellSite { word, item }).ok_or(malformed("cell site", word))
}

pub(crate) mod mask {
    pub const AT: u32 = 1;
    pub const EDGES: u32 = 1 << 1;
    pub const SPAN: u32 = 1 << 2;
    /// Set only beside `AT`, and never beside `KEEPS_TEXT`
    /// (`super::read_mask`).
    pub const TABLE: u32 = 1 << 3;
    pub const CHANGED_LEADING: u32 = 1 << 4;
    pub const CHANGED_TRAILING: u32 = 1 << 5;
    pub const SLOTS: u32 = 1 << 6;
    pub const DELIMITER: u32 = 1 << 7;
    pub const SEPARATOR_KIND: u32 = 1 << 8;
    pub const FLANKS: u32 = 1 << 9;
    pub const PARENT: u32 = 1 << 10;
    pub const NODE: u32 = 1 << 11;
    pub const SOURCE: u32 = 1 << 12;
    pub const DEPTH: u32 = 1 << 13;
    pub const RUN: u32 = 1 << 14;
    pub const SPANS: u32 = 1 << 15;
    pub const POSITIONS: u32 = 1 << 16;
    pub const READ: u32 = 1 << 17;
    pub const HELD_BY_ERROR: u32 = 1 << 18;
    pub const LEADING: u32 = 1 << 19;
    pub const TRAILING: u32 = 1 << 20;
    pub const INNER: u32 = 1 << 21;
    pub const SITES: u32 = 1 << 22;
    pub const NEXT: u32 = 1 << 23;
    pub const REPLACED: u32 = 1 << 24;
    pub const SPANS_AND_POSITIONS: u32 = 1 << 25;
    pub const TRAILING_CHOICE: u32 = 1 << 26;
    /// Set only beside `AT` (`super::read_mask`).
    pub const KEEPS_TEXT: u32 = 1 << 27;
    pub const AT_SITE: u32 = 1 << 28;
    /// Set only beside `TRAILING_CHOICE` (`super::read_mask`).
    pub const TRAILING_CHOICE_VALUE: u32 = 1 << 29;
    /// Set only beside `KEEPS_TEXT`, and never beside `AT_SITE`
    /// (`super::read_mask`).
    pub const OPAQUE_TOKEN: u32 = 1 << 30;
    /// The fields of a side record of rows (`RowFields`), which holds no
    /// other field.
    pub const ROWS: u32 = LEADING | TRAILING | INNER | SITES | NEXT;
    /// Every field a side record holds.
    pub const ALL: u32 = (1 << 31) - 1;
}

/// A side record of rows: the side record it was written over, which holds
/// the record's other side fields, and the record's rows, each the list cell
/// of a run of the cells a list holds (a record cell for a comment record,
/// a `TextRef`'s cell for a leaf comment, a unit cell for a layout member;
/// 0 for an empty row): its leading, trailing and inner rows, and the rows
/// of its unit and leaf sites, each by its key (`RowFields::site_key`), in
/// key order. It holds a count of each run it names and of the side record
/// under it, and nothing else, so a write of a row copies it alone.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct RowFields {
    pub next: Option<Address>,
    pub leading: Option<CellWord>,
    pub trailing: Option<CellWord>,
    pub inner: Option<CellWord>,
    pub sites: Vec<(u32, CellWord)>,
}

impl RowFields {
    /// The bits of a site's key that hold its side, below its item.
    pub const SIDE_BITS: u32 = 1;

    /// The key of the `side` (0 leading, 1 trailing) of the unit or leaf at
    /// item `item` of the slot whose stamped word is `word`.
    #[must_use]
    pub const fn site_key(word: u32, item: u32, side: u32) -> u32 {
        ((word << crate::types::NodeId::ITEM_BITS) | item) << Self::SIDE_BITS | side
    }

    /// The slot word, the item and the side (0 leading, 1 trailing) a
    /// site's key holds (`site_key`).
    #[must_use]
    pub const fn site_of(key: u32) -> (u32, u32, u32) {
        let site = key >> Self::SIDE_BITS;
        (site >> crate::types::NodeId::ITEM_BITS, site & ((1 << crate::types::NodeId::ITEM_BITS) - 1), key & ((1 << Self::SIDE_BITS) - 1))
    }

    /// Whether the side record holds no row and names no side record.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        *self == RowFields::default()
    }

    /// Each row's list cell, the sites' among them, empty rows included.
    pub fn cells(&self) -> impl Iterator<Item = CellWord> + '_ {
        [self.leading, self.trailing, self.inner].into_iter().flatten().chain(self.sites.iter().map(|&(_, cell)| cell))
    }

    /// Whether it holds a row, `next` aside.
    #[must_use]
    pub fn holds_rows(&self) -> bool {
        self.cells().next().is_some()
    }

    /// The row of the record's own `side`.
    #[must_use]
    pub const fn side_row(&self, side: TriviaSide) -> Option<CellWord> {
        match side {
            TriviaSide::Leading => self.leading,
            TriviaSide::Trailing => self.trailing,
            TriviaSide::Inner => self.inner,
        }
    }

    /// The row of the record's own `side`, to set.
    pub fn side_row_mut(&mut self, side: TriviaSide) -> &mut Option<CellWord> {
        match side {
            TriviaSide::Leading => &mut self.leading,
            TriviaSide::Trailing => &mut self.trailing,
            TriviaSide::Inner => &mut self.inner,
        }
    }

    /// The row of the site whose key is `key` (`site_key`).
    #[must_use]
    pub fn site_row(&self, key: u32) -> Option<CellWord> {
        self.sites.binary_search_by_key(&key, |&(key, _)| key).ok().map(|n| self.sites[n].1)
    }

    /// The row of `side` of the unit or leaf at item `item` of the slot whose
    /// stamped word is `word`. A site has no inside: its inner side reads as
    /// its leading one.
    #[must_use]
    pub fn at_site(&self, word: u32, item: u32, side: TriviaSide) -> Option<CellWord> {
        self.site_row(Self::site_key(word, item, Self::site_side(side)))
    }

    /// The side a site's key holds `side` as (`site_key`).
    pub(crate) fn site_side(side: TriviaSide) -> u32 {
        if side == TriviaSide::Trailing { TriviaSide::Trailing.code() } else { TriviaSide::Leading.code() }
    }

    /// The site whose key is `key` holds the row `cell`, or none, the sites
    /// kept in key order.
    pub fn set_site_row(&mut self, key: u32, cell: Option<CellWord>) {
        match (self.sites.binary_search_by_key(&key, |&(key, _)| key), cell) {
            (Ok(n), Some(cell)) => self.sites[n].1 = cell,
            (Ok(n), None) => {
                self.sites.remove(n);
            }
            (Err(n), Some(cell)) => self.sites.insert(n, (key, cell)),
            (Err(_), None) => {}
        }
    }

    /// The header word of the record at `at`, the side record its header
    /// names, and that side record's rows when it is a side record of rows
    /// (`of_side`): one lookup of the record's chunk for a record whose side
    /// record lies there and holds no rows.
    ///
    /// # Errors
    ///
    /// What reading the record's header and its side record refuses.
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
        if side == Address::NONE || mask.is_some_and(|mask| mask & mask::ROWS == 0) {
            return Ok((header, side, None));
        }
        Ok((header, side, Self::read_site(arena, side, word, item)?))
    }

    /// The rows of the side record at `side`, `mask` its mask when its
    /// caller read it: none for address 0 and for a side record of other
    /// fields, which `mask` tells without a read.
    ///
    /// # Errors
    ///
    /// What reading the side record refuses.
    pub fn of_side(arena: &dyn ArenaRead, side: Address, mask: Option<u32>) -> Result<Option<RowFields>, ArenaError> {
        if side == Address::NONE || mask.is_some_and(|mask| mask & mask::ROWS == 0) {
            return Ok(None);
        }
        Self::read(arena, side)
    }

    /// The cells of the row whose list cell is `cell`: none for an empty
    /// row.
    ///
    /// # Errors
    ///
    /// What reading the run refuses.
    pub fn row_cells(arena: &dyn ArenaRead, cell: CellWord) -> Result<impl Iterator<Item = CellWord> + '_, ArenaError> {
        super::ListCell::of_word(cell, arena)?.cells(arena)
    }

    /// The row of `cells` placed through `space` as a run, held once by the
    /// cell answered; the empty row for none.
    ///
    /// # Errors
    ///
    /// What placing the run refuses.
    pub fn place_row(space: &mut dyn RecordSpace, cells: &[CellWord]) -> Result<CellWord, ArenaError> {
        if cells.is_empty() {
            return Ok(CellWord(0));
        }
        let mut words = Vec::with_capacity(cells.len() + 1);
        words.push(u32::try_from(cells.len()).map_err(|_| ArenaError::Full)?);
        words.extend(cells.iter().map(|cell| cell.0));
        super::ListCell::word(space.push(&words)?)
    }

    /// The row of `cells`, as `place_row` places it, written over the run
    /// `old`, which its side record alone holds, instead when its length is
    /// no less than `cells`': `old`'s items' counts given back and its
    /// length now `cells`'. A later longer row is placed anew.
    ///
    /// # Errors
    ///
    /// What reading or releasing the run refuses, and what `place_row`
    /// refuses.
    pub fn place_row_over(writer: &mut super::ParsedWriter<'_>, old: Option<CellWord>, cells: &[CellWord]) -> Result<CellWord, ArenaError> {
        let Some(run) = old.filter(|run| run.0 != 0 && !cells.is_empty()) else { return Self::place_row(writer, cells) };
        let at = run.address();
        let len = u32::try_from(cells.len()).map_err(|_| ArenaError::Full)?;
        if ArenaRead::word(writer, at)? < len {
            return Self::place_row(writer, cells);
        }
        writer.chunks_mut().release_items(at)?;
        let words = writer.words_mut(at, len + 1)?;
        words[0] = len;
        for (word, cell) in words[1..].iter_mut().zip(cells) {
            *word = cell.0;
        }
        Ok(run)
    }

    /// The record at `at`, whose header names the side record `side` with
    /// the rows `old` (`of_record`), holds the rows `rows` in their place,
    /// each row new to it already placed and held once. A side record of
    /// rows names the side record it was written over, whose count word 1
    /// held, and `at` alone holds it. One of the same fields is rewritten in
    /// place; one of other fields is written anew, and the runs it keeps and
    /// the side record under it move to the new one, the old one's own words
    /// given back without what it names. With no rows left, the side record
    /// under them moves to `at`. A run the record no longer names is
    /// released. Each entry is placed through `writer`.
    ///
    /// # Errors
    ///
    /// What reading or releasing the entries refuses, and what `words`
    /// refuses.
    pub fn write_over(writer: &mut super::ParsedWriter<'_>, at: Address, side: Address, old: Option<&RowFields>, mut rows: RowFields) -> Result<(), ArenaError> {
        use super::count::Held;
        rows.next = match old {
            Some(old) => old.next,
            None => (side != Address::NONE).then_some(side),
        };
        let Some(old) = old else {
            if rows.holds_rows() {
                let new = writer.push(&rows.words()?)?;
                super::set_side_of(writer, at, new)?;
            }
            return Ok(());
        };
        let mut kept: Vec<u32> = rows.cells().map(|now| now.0).collect();
        kept.sort_unstable();
        let dropped: Vec<(Held, bool)> = old.cells().filter(|&was| was.0 != 0 && kept.binary_search(&was.0).is_err()).map(|was| (Held::Run(was.address()), false)).collect();
        if !rows.holds_rows() {
            super::set_side_of(writer, at, rows.next.unwrap_or(Address::NONE))?;
            writer.chunks_mut().retire(side)?;
            return writer.chunks_mut().release_batch(dropped);
        }
        let words = rows.words()?;
        let same_fields = words.len() == old.words()?.len() && old.sites.iter().map(|&(key, _)| key).eq(rows.sites.iter().map(|&(key, _)| key)) && [old.leading, old.trailing, old.inner].map(|row| row.is_some()) == [rows.leading, rows.trailing, rows.inner].map(|row| row.is_some());
        if same_fields {
            writer.words_mut(side, u32::try_from(words.len()).map_err(|_| ArenaError::Full)?)?.copy_from_slice(&words);
        } else {
            let new = writer.push(&words)?;
            super::set_side_of(writer, at, new)?;
            writer.chunks_mut().retire(side)?;
        }
        writer.chunks_mut().release_batch(dropped)
    }

    /// The side record's words: its mask, then `next`, `leading`,
    /// `trailing`, `inner` and `sites` (a count, then each key and cell)
    /// where present.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for a side record that holds nothing or
    /// names address 0, `ArenaError::Malformed` for sites out of key order,
    /// and `ArenaError::Full` for a count past a word.
    pub fn words(&self) -> Result<Vec<u32>, ArenaError> {
        if self.is_empty() {
            return Err(ArenaError::Unwritable("a side record of rows that holds no row and names no side record"));
        }
        if self.next == Some(Address::NONE) {
            return Err(ArenaError::Unwritable("a side record of rows naming address 0"));
        }
        if let Some(pair) = self.sites.windows(2).find(|pair| pair[0].0 >= pair[1].0) {
            return Err(malformed("side record site key order", pair[1].0));
        }
        let mut words = vec![0];
        let mut flags = 0;
        if let Some(next) = self.next {
            flags |= mask::NEXT;
            words.push(next.0);
        }
        for (bit, row) in [(mask::LEADING, self.leading), (mask::TRAILING, self.trailing), (mask::INNER, self.inner)] {
            if let Some(cell) = row {
                flags |= bit;
                words.push(cell.0);
            }
        }
        if !self.sites.is_empty() {
            flags |= mask::SITES;
            words.push(u32::try_from(self.sites.len()).map_err(|_| ArenaError::Full)?);
            words.extend(self.sites.iter().flat_map(|&(key, cell)| [key, cell.0]));
        }
        words[0] = flags;
        Ok(words)
    }

    /// The word of `words` each cell of `cells` is at, in the same order.
    pub(super) fn cell_words(&self) -> impl Iterator<Item = u32> {
        let own = 1 + u32::from(self.next.is_some());
        let count = own + crate::types::narrow([self.leading, self.trailing, self.inner].iter().flatten().count());
        (own..count).chain((0..crate::types::narrow(self.sites.len())).map(move |n| count + 1 + n * field::SITE_WORDS + 1))
    }

    /// The side record of rows at `at`; `None` for a side record of other
    /// fields.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a mask that holds rows beside other
    /// fields, a row cell that marks changed edges, a `next` of address 0 or
    /// sites out of key order; and what reading its words refuses.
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
        Self::read_keys(arena, at, Some([Self::site_key(word, item, 0), Self::site_key(word, item, (1 << Self::SIDE_BITS) - 1)]))
    }

    fn read_keys(arena: &dyn ArenaRead, at: Address, keys: Option<[u32; 2]>) -> Result<Option<RowFields>, ArenaError> {
        let mut fields = Fields::of(arena, at);
        let [flags] = fields.array()?;
        if flags & mask::ROWS == 0 {
            return Ok(None);
        }
        Self::read_after(&mut fields, flags, Vec::new(), keys).map(Some)
    }

    /// The side record that the side record of rows whose mask is `flags`
    /// names, from the word after its mask.
    fn next_after(fields: &mut Fields<'_>, flags: u32) -> Result<Option<Address>, ArenaError> {
        if flags & !mask::ROWS != 0 {
            return Err(malformed("side record rows beside other fields", flags));
        }
        if flags & mask::NEXT == 0 {
            return Ok(None);
        }
        let [next] = fields.array()?;
        if next == Address::NONE.0 {
            return Err(malformed("side record of rows next", next));
        }
        Ok(Some(Address(next)))
    }

    /// The rows of the side record of rows whose mask is `flags`, from the
    /// word after its mask, its site rows in `sites`, emptied first: every
    /// site's, or with `keys` only those whose keys lie from its first to its
    /// last.
    pub(super) fn read_after(fields: &mut Fields<'_>, flags: u32, mut sites: Vec<(u32, CellWord)>, keys: Option<[u32; 2]>) -> Result<RowFields, ArenaError> {
        sites.clear();
        let mut rows = RowFields { next: Self::next_after(fields, flags)?, sites, ..RowFields::default() };
        let row = |fields: &mut Fields<'_>| -> Result<CellWord, ArenaError> {
            let [cell] = fields.array()?;
            if cell & 3 != 0 {
                return Err(malformed("side record row cell", cell));
            }
            Ok(CellWord(cell))
        };
        for (bit, slot) in [(mask::LEADING, &mut rows.leading), (mask::TRAILING, &mut rows.trailing), (mask::INNER, &mut rows.inner)] {
            if flags & bit != 0 {
                *slot = Some(row(fields)?);
            }
        }
        if flags & mask::SITES != 0 {
            let [count] = fields.array()?;
            let words = fields.take(count.checked_mul(field::SITE_WORDS).filter(|&words| words != 0).ok_or(malformed("side record site count", count))?)?;
            let (pairs, _) = words.as_chunks::<{ field::SITE_WORDS as usize }>();
            let pairs = match keys {
                None => pairs,
                Some([first, last]) => {
                    let start = pairs.partition_point(|&[key, _]| key < first);
                    let end = start + pairs[start..].partition_point(|&[key, _]| key <= last);
                    &pairs[start..end]
                }
            };
            for &[key, cell] in pairs {
                if cell & 3 != 0 {
                    return Err(malformed("side record row cell", cell));
                }
                if rows.sites.last().is_some_and(|&(last, _)| last >= key) {
                    return Err(malformed("side record site key order", key));
                }
                rows.sites.push((key, CellWord(cell)));
            }
        }
        Ok(rows)
    }
}

/// The bits of a node's packed facts that hold its field id.
pub const FIELD_BITS: u32 = 9;

/// What a node's packed word holds: its grammar kind in its low
/// `KindId::BITS` bits,
/// its field id above it, then its flags; the kind it is shown as follows
/// in a word of its own when it is an alias. A run entry with `RECORD` set
/// names a child's record, and holds nothing else.
mod packed {
    pub const KIND_MASK: u32 = (1 << crate::types::KindId::BITS) - 1;
    pub const FIELD_SHIFT: u32 = crate::types::KindId::BITS;
    pub const FIELD_MASK: u32 = (1 << super::FIELD_BITS) - 1;
    pub const NAMED: u32 = 1 << 26;
    pub const EXTRA: u32 = 1 << 27;
    pub const MISSING: u32 = 1 << 28;
    pub const HOLDS_ERROR: u32 = 1 << 29;
    pub const ALIASED: u32 = 1 << 30;
    pub const RECORD: u32 = 1 << 31;
}

/// What navigation reads of a parsed node besides its bytes: its kind in
/// the grammar, the field it fills in its parent, the kind the read stamps
/// it as when that is not its grammar kind, and whether it is named, an extra,
/// `MISSING`, or holds an error in its subtree.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NodeFacts {
    pub kind: KindId,
    pub field: Option<FieldId>,
    pub alias: Option<KindId>,
    pub named: bool,
    pub extra: bool,
    pub missing: bool,
    pub holds_error: bool,
}

impl NodeFacts {
    /// The facts of `kid`, `missing` and `holds_error` as its tree answers.
    #[must_use]
    pub fn of(kid: &crate::nodes::Kid, missing: bool, holds_error: bool) -> Self {
        Self { kind: kid.grammar, field: kid.field, alias: (kid.display != kid.grammar).then_some(kid.display), named: kid.named, extra: kid.extra, missing, holds_error }
    }

    /// The kind the read stamps the node as: the kind its row holds.
    #[must_use]
    pub fn stamped_kind(self) -> KindId {
        self.alias.unwrap_or(self.kind)
    }

    fn put(self, put: &mut dyn FnMut(u32)) -> Result<(), ArenaError> {
        put(self.word()?);
        if let Some(alias) = self.alias {
            put(u32::from(alias.0));
        }
        Ok(())
    }

    fn word(self) -> Result<u32, ArenaError> {
        let kind = u32::from(self.kind.0);
        let field = self.field.map_or(0, |field| u32::from(field.0));
        if field > packed::FIELD_MASK {
            return Err(malformed("node field id", field));
        }
        let flags = [(self.named, packed::NAMED), (self.extra, packed::EXTRA), (self.missing, packed::MISSING), (self.holds_error, packed::HOLDS_ERROR), (self.alias.is_some(), packed::ALIASED)];
        Ok(flags.into_iter().filter(|&(set, _)| set).fold(kind | field << packed::FIELD_SHIFT, |word, (_, bit)| word | bit))
    }

    fn of_word(word: u32, alias: Option<KindId>) -> Self {
        let field = (word >> packed::FIELD_SHIFT) & packed::FIELD_MASK;
        Self {
            kind: KindId(u16::try_from(word & packed::KIND_MASK).unwrap_or(u16::MAX)),
            field: (field != 0).then(|| FieldId(u16::try_from(field).unwrap_or(u16::MAX))),
            alias,
            named: word & packed::NAMED != 0,
            extra: word & packed::EXTRA != 0,
            missing: word & packed::MISSING != 0,
            holds_error: word & packed::HOLDS_ERROR != 0,
        }
    }
}

/// One entry of a parsed record's run of children, which holds them in
/// document order.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RunEntry {
    /// A child with a record of its own, which holds its facts.
    Record { at: Address },
    /// A node with no record: its facts and its bytes, how many words of
    /// the run after it hold the entries inside it, and the site of the cell
    /// of its holder that names it, if one does.
    Row { facts: NodeFacts, span: Span, inner: u32, site: Option<CellSite> },
}

/// The words a run entry takes: a record's two, a row's four, and one more
/// for a row shown as an alias.
pub const RUN_RECORD_WORDS: u32 = 2;
pub const RUN_ROW_WORDS: u32 = 4;

impl RunEntry {
    /// The words the entry takes in its run.
    #[must_use]
    pub fn words(self) -> u32 {
        match self {
            RunEntry::Record { .. } => RUN_RECORD_WORDS,
            RunEntry::Row { facts, inner, site, .. } => RUN_ROW_WORDS + u32::from(facts.alias.is_some()) + u32::from(inner != 0 && site.is_some()),
        }
    }

    fn put(self, put: &mut dyn FnMut(u32)) -> Result<(), ArenaError> {
        match self {
            RunEntry::Record { at } => {
                put(packed::RECORD);
                put(at.0);
            }
            RunEntry::Row { facts, span, inner: count, site } => {
                if count & !inner::VALUE != 0 {
                    return Err(ArenaError::Unwritable("a row's inner count past what its inner word holds"));
                }
                let site = site.map(site_word).transpose()?;
                put(facts.word()?);
                put(span.start);
                put(span.end);
                put(match site {
                    Some(site) if count == 0 => inner::SITE | site,
                    Some(_) => inner::COUNT_THEN_SITE | count,
                    None => count,
                });
                if let Some(alias) = facts.alias {
                    put(u32::from(alias.0));
                }
                if let Some(site) = site.filter(|_| count != 0) {
                    put(site);
                }
            }
        }
        Ok(())
    }

    /// The entry at the start of `words` and the words it takes.
    fn take(words: &[u32]) -> Result<(RunEntry, usize), ArenaError> {
        #[cfg(any(test, feature = "read-counts"))]
        RUN_ENTRIES_DECODED.with(|decoded| decoded.set(decoded.get() + 1));
        let &first = words.first().ok_or(malformed("run entry", 0))?;
        if first & packed::RECORD != 0 {
            let &[_, at] = words.first_chunk::<2>().ok_or(malformed("run record entry", first))?;
            if first != packed::RECORD || at == Address::NONE.0 {
                return Err(malformed("run record entry", first));
            }
            return Ok((RunEntry::Record { at: Address(at) }, RUN_RECORD_WORDS as usize));
        }
        let &[_, start, end, inner] = words.first_chunk::<4>().ok_or(malformed("run row", first))?;
        if start > end {
            return Err(malformed("run row span end", end));
        }
        let aliased = first & packed::ALIASED != 0;
        let alias = if aliased { Some(read_kind(*words.get(RUN_ROW_WORDS as usize).ok_or(malformed("run row alias", first))?)?) } else { None };
        let mut taken = RUN_ROW_WORDS as usize + usize::from(aliased);
        let (count, site) = match inner & !inner::VALUE {
            inner::SITE => (0, Some(read_site(inner & inner::VALUE)?)),
            inner::COUNT_THEN_SITE => {
                let site = read_site(*words.get(taken).ok_or(malformed("run row site", inner))?)?;
                taken += 1;
                (inner & inner::VALUE, Some(site))
            }
            0 => (inner, None),
            _ => return Err(malformed("run row inner word", inner)),
        };
        let entry = RunEntry::Row { facts: NodeFacts::of_word(first, alias), span: Span { start, end }, inner: count, site };
        Ok((entry, taken))
    }
}

/// A list slot's stored layout and its separator spacing settings, keyed by
/// its cell's stamped word.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SideSlot {
    pub word: u32,
    pub before: Option<KindId>,
    pub after: Option<KindId>,
    pub separator: Option<KindId>,
    /// The slot's `…_separator_space_before` setting.
    pub space_before: Option<KindId>,
    /// The slot's `…_separator_space` (`…_after`) setting.
    pub space_after: Option<KindId>,
}

/// A range of a read's source that a write replaced: the node whose side
/// it is, by its record's address and its site; the side; where its bytes
/// start in the original source; and the row whose entries now supply
/// them. It is four words, its key word the node's packed site above the
/// side, with a bit kept for a slot.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Replaced {
    pub node: crate::types::NodeId,
    pub side: TriviaSide,
    pub offset: u32,
    pub row: CellWord,
}

impl Replaced {
    /// The bits of the key word that hold the side (`TriviaSide::code`).
    pub const SIDE_BITS: u32 = 2;
    /// The bit of the key word that names a slot rather than a side.
    pub const SLOT: u32 = 1 << Self::SIDE_BITS;
    /// Where the node's packed site starts in the key word, above the side
    /// and the slot bit.
    pub const SITE_SHIFT: u32 = Self::SIDE_BITS + 1;

    /// Its words: the record's address, the key, the offset and the row.
    #[must_use]
    pub fn words(self) -> [u32; field::REPLACED_WORDS as usize] {
        [self.node.address(), self.node.packed_site() << Self::SITE_SHIFT | self.side.code(), self.offset, self.row.0]
    }

    /// The entry `words` hold (`words`).
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a slot's key, which no write makes, and
    /// for a key naming no side or no site.
    pub fn of_words([at, key, offset, row]: [u32; field::REPLACED_WORDS as usize]) -> Result<Self, ArenaError> {
        let side = TriviaSide::of_code(key & ((1 << Self::SITE_SHIFT) - 1)).ok_or(malformed("replaced range side", key))?;
        let node = crate::types::NodeId::of_packed(at, key >> Self::SITE_SHIFT).ok_or(malformed("replaced range node", key))?;
        Ok(Self { node, side, offset, row: CellWord(row) })
    }

    /// The entries of the list whose cell is `list`: none for the empty list.
    ///
    /// # Errors
    ///
    /// What reading the run refuses, and what `of_words` refuses.
    pub fn read(arena: &dyn ArenaRead, list: CellWord) -> Result<Vec<Self>, ArenaError> {
        super::ListCell::of_word(list, arena)?.items(arena, field::REPLACED_WORDS)?.map(|words| Self::of_words(words.try_into().map_err(|_| malformed("replaced range words", list.0))?)).collect()
    }
}

/// The read whose source the record at `holder` was read from: its own
/// side record, and the cell of its list of replaced ranges
/// (`SideRecord::replaced`), the word after its mask; none for a record no
/// read left.
///
/// # Errors
///
/// What reading the record's side record, its source's entry and the
/// read's side record refuses.
pub fn replaced_list(arena: &dyn ArenaRead, holder: Address) -> Result<Option<(Address, CellWord)>, ArenaError> {
    SideFacts::read_at(arena, super::borrowed::side_of(arena, holder)?)?.map_or(Ok(None), |read| replaced_list_of_read(arena, read))
}

/// `replaced_list` of the read whose own side record is at `read`.
///
/// # Errors
///
/// What reading the read's side record refuses.
pub fn replaced_list_of_read(arena: &dyn ArenaRead, read: Address) -> Result<Option<(Address, CellWord)>, ArenaError> {
    if arena.word(read)? & mask::REPLACED == 0 {
        return Ok(None);
    }
    let list = arena.word(read.offset(1).ok_or(malformed("read side record", read.0))?)?;
    Ok(Some((read, CellWord(list))))
}

/// The source side record at `source` takes the list of replaced ranges whose
/// cell is `list`, in place of the empty one it opened with.
///
/// # Errors
///
/// `ArenaError::Malformed` for a side record that holds no empty list, and
/// what reaching its words refuses.
pub(super) fn fill_replaced(space: &mut dyn RecordSpace, source: Address, list: CellWord) -> Result<(), ArenaError> {
    let words = space.words_mut(source, 2)?;
    if words[0] & mask::REPLACED == 0 || words[1] != 0 {
        return Err(malformed("source side record", words[0]));
    }
    words[1] = list.0;
    Ok(())
}

/// Puts into `words` the side record of a parsed record's fields at `at` as
/// a copy of the record holds it: it names the source side record at `to`
/// where the original names the one at `from`, and each record its run names
/// is 0 there, and in `named` with the word that is to name its copy. The
/// parent stays the original's: it only says that the record is not its
/// source's root. Answers the span the copy holds, whose entry's hold is
/// the copy's to take, with whether it is the text the record keeps
/// (`SideRecord::keeps_text`).
///
/// # Errors
///
/// `ArenaError::Malformed` for a side record of rows, and for one that names
/// no source side record or another; and what reading it refuses.
pub(super) fn copied_fields(arena: &dyn ArenaRead, at: Address, from: Address, to: Address, words: &mut Vec<u32>, named: &mut Vec<(u32, Address)>) -> Result<Option<(TextRef, bool)>, ArenaError> {
    words.clear();
    named.clear();
    let mut fields = Fields::of(arena, at);
    let flags = read_mask(&mut fields)?;
    if flags & mask::ROWS != 0 || flags & mask::READ == 0 {
        return Err(malformed("copied record's side record", flags));
    }
    pass_fields_before(&mut fields, flags, mask::READ)?;
    let read = fields.offset as usize;
    let mut fields = Fields { offset: 1, ..Fields::of(arena, at) };
    let (mut span, mut run) = (None, None);
    each_field(&mut fields, at, flags, #[inline(always)] |field| {
        match field {
            Field::At(words) => span = Some(read_span(words)?),
            Field::Run(found) => run = Some(found),
            _ => {}
        }
        Ok(())
    })?;
    words.extend_from_slice(arena.words(at, fields.offset)?);
    if words[read] != from.0 {
        return Err(malformed("copied record's source side record", words[read]));
    }
    words[read] = to.0;
    if let Some(run) = run {
        let first = run.at.0 - at.0;
        let mut entries = run.in_place(arena)?;
        loop {
            let word = first + entries.word() + 1;
            match entries.next().transpose()? {
                None => break,
                Some(RunEntry::Record { at }) => {
                    words[word as usize] = 0;
                    named.push((word, at));
                }
                Some(RunEntry::Row { .. }) => {}
            }
        }
    }
    Ok(span.map(|span| (span, flags & mask::KEEPS_TEXT != 0)))
}

/// The mask of a read's own side record (`SideRecord::of_read`).
const READ_SIDE_MASK: u32 = mask::REPLACED | mask::SOURCE | mask::SPANS_AND_POSITIONS;

/// The words of a read's own side record: its mask, its list of replaced
/// ranges, its source's entry and the side record of its spans and positions.
const READ_SIDE_WORDS: u32 = 4;

/// What a side record holds.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SideRecord {
    /// A parsed record's span: a slice `TextRef` of the blank kind naming
    /// its read's source entry, extended from 65,534 bytes. Its kind is its
    /// record header's. A comment's record and one inside a comment have no
    /// span: their cells hold texts of their own, and the read says where
    /// they stood (`positions`).
    pub at: Option<TextRef>,
    /// Whether `at` is the text the record keeps, and no span of its read's
    /// source: a slice over the whole of an entry of its own, which it prints
    /// until a slot of it changes. A directive's is
    /// (`options::KindFlags::KEEPS_TEXT`), and an opaque token's. A copy of
    /// it that a builder makes has it too, and so has a builder's copy of an
    /// `ERROR`, whose text is its slice of the source it was read in.
    pub keeps_text: bool,
    /// Whether the record is an opaque token: a token its kind's interior
    /// does not read, whose text `at` keeps and whose model words are all 0
    /// (`admit::admit_opaque`), so that none of its slots is available.
    pub opaque_token: bool,
    /// For a changed record, `at` is its base slice, the bytes the record it
    /// was changed from had, and this the table that holds the ranges of them
    /// its edits replaced (`replacement`). None for a record no edit made, and
    /// for one with no base slice.
    pub table: Option<Address>,
    pub edges: Option<Edges>,
    pub span: Option<PointSpan>,
    pub changed: ChangedEdges,
    /// A list's delimiters setting; an explicit empty set is `Some`.
    pub delimiter: Option<Delimiter>,
    /// A list's chosen separator setting, a builder's preference.
    pub separator_kind: Option<KindId>,
    /// A list's own choice for (`true`) or against a separator after its
    /// last item, which its delimiters default takes when no setting says
    /// otherwise: its read takes it from its source (`hydrate::parsed_side`),
    /// and each copy of the record keeps it. None for a list that has made
    /// none.
    pub trailing_choice: Option<bool>,
    /// A root's stamped flanks (`layout_kinds::Flanks`).
    pub flanks: crate::layout_kinds::Flanks,
    pub slots: Vec<SideSlot>,
    /// A parsed node's parent's record; none for a source's root.
    pub parent: Option<Address>,
    /// Whether a parsed record lies under an `ERROR`, whose interior no
    /// view names: navigation rooted at it is refused.
    pub held_by_error: bool,
    /// A parsed node's navigation facts; none where the slot naming its
    /// record and its kind state them, as `RunNodes` then reads them from
    /// the record's header, that slot and the kind.
    pub node: Option<NodeFacts>,
    /// A read's own side record: the address of its source's entry.
    pub source: Option<u32>,
    /// A parsed node's read: the address of the read's own side record.
    pub read: Option<Address>,
    /// The levels a parsed node's subtree opens net of those it closes.
    pub depth: i32,
    /// A parsed node's children, in document order.
    pub run: Vec<RunEntry>,
    /// A read's own side record: the addresses the read's records lie in, one range
    /// for each run of chunks its writer wrote in turn
    /// (`ParsedWriter::spans`). Only `SideRecord::spans_at` reads them back;
    /// every other read leaves them where they lie.
    pub spans: Vec<std::ops::Range<Address>>,
    /// A read's own side record: where in its source each value with a text
    /// of its own stood, by its address and in their order: a comment's
    /// record, each record inside one, and the `TextRef` of each leaf there.
    /// Every other value's own words say it (`record_span`, `leaf_span`).
    /// Only `SideRecord::positions_at` reads them back.
    pub positions: Vec<(Address, Span)>,
    /// The record's rows, from the side record of rows its word 1 names,
    /// whose `next` is the side record that holds the fields above. A
    /// write never writes them: they are a side record of their own
    /// (`RowFields::words`).
    pub rows: RowFields,
    /// A read's own side record: the list of ranges of its source that
    /// writes replaced (`Replaced`), a run of entries; the empty list until
    /// a write replaces one. Every read writes it, one word, first after
    /// the mask.
    pub replaced: Option<CellWord>,
    /// A read's own side record: the side record holding the read's spans
    /// and positions, which the read's end writes; none until then
    /// (`SideRecord::fill_spans_and_positions`).
    pub spans_and_positions: Option<Address>,
    /// A parsed node's record: the site of its cell that names the record's
    /// own node, when one does.
    pub at_site: Option<CellSite>,
}

/// The words of one slot entry: word, before, after, separator and the two
/// spacing settings.
const SLOT_WORDS: u32 = 6;
/// An edge side's word marks a set side with this bit, so a blank arm with
/// no strength still differs from an unset side.
const EDGE_SET: u32 = 1 << 31;
/// A span's two addresses are stored with this bit, which no chunk number a
/// built arena gives reaches, so no word of a read's spans names a record
/// that a header could be read at.
pub(super) const SPAN_WORD: u32 = 1 << 31;

pub(super) fn malformed(what: &'static str, word: u32) -> ArenaError {
    ArenaError::Malformed { what, word }
}

/// An optional kind as one word, plus one so 0 is none.
pub(super) fn optional_kind(kind: Option<KindId>) -> u32 {
    kind.map_or(0, |kind| u32::from(kind.0) + 1)
}

/// The flanks a side record holds as `word`, which has one of the two.
fn read_flanks(word: u32) -> Result<crate::layout_kinds::Flanks, ArenaError> {
    crate::layout_kinds::Flanks::of_word(word).filter(|flanks| !flanks.is_none()).ok_or(malformed("side record flanks", word))
}

pub(super) fn read_optional_kind(word: u32) -> Result<Option<KindId>, ArenaError> {
    match word {
        0 => Ok(None),
        _ => u16::try_from(word - 1).map(|kind| Some(KindId(kind))).map_err(|_| malformed("side record kind", word)),
    }
}

pub(super) fn read_kind(word: u32) -> Result<KindId, ArenaError> {
    u16::try_from(word).map(KindId).map_err(|_| malformed("side record kind", word))
}

pub(super) fn read_delimiter(word: u32) -> Result<Delimiter, ArenaError> {
    let every = Delimiter::LEADING.with(Delimiter::TRAILING).with(Delimiter::TRAILING_IF_BROKEN);
    u8::try_from(word).ok().map(Delimiter).filter(|&set| set.without(every) == Delimiter::NONE).ok_or(malformed("side record delimiter", word))
}

/// One edge side as a word: the set bit, the strength plus one (0 when the
/// stamp has none) above the arm's kind.
pub(super) fn edge_word(edge: Option<EdgeArm>) -> u32 {
    edge.map_or(0, |edge| EDGE_SET | edge.strength.map_or(0, |strength| u32::from(strength as u8) + 1) << 16 | u32::from(edge.arm.0))
}

pub(super) fn read_edge(word: u32) -> Result<Option<EdgeArm>, ArenaError> {
    if word & EDGE_SET == 0 {
        return if word == 0 { Ok(None) } else { Err(malformed("side record edge", word)) };
    }
    let arm = KindId(u16::try_from(word & 0xffff).map_err(|_| malformed("side record edge", word))?);
    let strength = match (word & !EDGE_SET) >> 16 {
        0 => None,
        code => Some(u8::try_from(code - 1).ok().and_then(SeamStrength::from_code).ok_or(malformed("side record edge strength", code))?),
    };
    Ok(Some(EdgeArm { arm, strength }))
}

/// The words of a side record as it is read: a cursor over its fields.
pub(super) struct Fields<'a> {
    arena: &'a dyn ArenaRead,
    at: Address,
    pub(super) offset: u32,
    /// The written words of the record's chunk, from the record on.
    written: &'a [u32],
}

impl<'a> Fields<'a> {
    pub(super) fn of(arena: &'a dyn ArenaRead, at: Address) -> Self {
        let written = arena.chunk(at.chunk()).and_then(|words| words.get(at.word() as usize..)).unwrap_or_default();
        Self { arena, at, offset: 0, written }
    }

    pub(super) fn take(&mut self, n: u32) -> Result<&'a [u32], ArenaError> {
        let past = || ArenaError::OutOfBounds { chunk: self.at.chunk(), word: self.at.word().saturating_add(self.offset), len: n };
        let end = self.offset.checked_add(n).ok_or_else(past)?;
        let Some(words) = self.written.get(self.offset as usize..end as usize) else {
            self.arena.words(self.at, end)?;
            return Err(past());
        };
        self.offset = end;
        Ok(words)
    }

    /// The word the cursor is at, the cursor left there.
    pub(super) fn head(&mut self) -> Result<u32, ArenaError> {
        let [head] = self.array()?;
        self.offset -= 1;
        Ok(head)
    }

    pub(super) fn array<const N: usize>(&mut self) -> Result<[u32; N], ArenaError> {
        let n = u32::try_from(N).map_err(|_| ArenaError::Full)?;
        let words = self.take(n)?;
        <[u32; N]>::try_from(words).map_err(|_| ArenaError::OutOfBounds { chunk: self.at.chunk(), word: self.at.word().saturating_add(self.offset), len: n })
    }
}

impl SideRecord {
    /// Whether the record holds nothing, so its record names no side record.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        *self == SideRecord::default()
    }

    /// Writes the side record through `place`, which places words at a fresh
    /// address, and answers its address:
    /// `Address::NONE` when it holds nothing.
    pub fn write(&self, place: &mut dyn FnMut(&[u32]) -> Result<Address, ArenaError>) -> Result<Address, ArenaError> {
        if self.is_empty() {
            return Ok(Address::NONE);
        }
        let mut words = vec![0];
        let flags = self.fields(&mut |word| words.push(word))?;
        words[0] = flags;
        place(&words)
    }

    /// Writes the side record in place in `arena`, and answers its address:
    /// `Address::NONE` when it holds nothing.
    pub fn write_in(&self, arena: &mut dyn RecordSpace) -> Result<Address, ArenaError> {
        if self.is_empty() {
            return Ok(Address::NONE);
        }
        let mut len = 1;
        self.fields(&mut |_| len += 1)?;
        let at = arena.alloc(len)?;
        let out = arena.words_mut(at, len)?;
        let mut n = 1;
        let flags = self.fields(&mut |word| {
            out[n] = word;
            n += 1;
        })?;
        out[0] = flags;
        Ok(at)
    }

    /// Hands `put` each word after the flags word, in field order, and
    /// answers the flags word.
    fn fields(&self, put: &mut dyn FnMut(u32)) -> Result<u32, ArenaError> {
        if !self.rows.is_empty() {
            return Err(ArenaError::Unwritable("a side record's rows, which are a side record of their own"));
        }
        let mut flags = 0;
        let mut words = |words: &[u32]| words.iter().for_each(|&word| put(word));
        if let Some(list) = self.replaced {
            flags |= mask::REPLACED;
            words(&[list.0]);
        }
        if let Some(span) = self.at {
            if !matches!(span, TextRef::Slice { kind: KindId::BLANK, .. }) {
                return Err(ArenaError::Unwritable("a record's span that is not a slice of the blank kind"));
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
            words(&[table.0]);
        }
        if let Some(source) = self.source {
            flags |= mask::SOURCE;
            words(&[source]);
        }
        if let Some(read) = self.read {
            flags |= mask::READ;
            words(&[read.0]);
        }
        if self.changed.leading {
            flags |= mask::CHANGED_LEADING;
        }
        if self.changed.trailing {
            flags |= mask::CHANGED_TRAILING;
        }
        if self.held_by_error {
            flags |= mask::HELD_BY_ERROR;
        }
        if self.opaque_token {
            flags |= mask::OPAQUE_TOKEN;
        }
        if self.keeps_text {
            flags |= mask::KEEPS_TEXT;
        }
        if let Some(delimiter) = self.delimiter {
            flags |= mask::DELIMITER;
            words(&[u32::from(delimiter.0)]);
        }
        if let Some(kind) = self.separator_kind {
            flags |= mask::SEPARATOR_KIND;
            words(&[u32::from(kind.0)]);
        }
        flags |= match self.trailing_choice {
            None => 0,
            Some(false) => mask::TRAILING_CHOICE,
            Some(true) => mask::TRAILING_CHOICE | mask::TRAILING_CHOICE_VALUE,
        };
        if !self.flanks.is_none() {
            flags |= mask::FLANKS;
            words(&[self.flanks.word()]);
        }
        if !self.slots.is_empty() {
            flags |= mask::SLOTS;
            words(&[u32::try_from(self.slots.len()).map_err(|_| ArenaError::Full)?]);
            for slot in &self.slots {
                words(&[
                    slot.word,
                    optional_kind(slot.before),
                    optional_kind(slot.after),
                    optional_kind(slot.separator),
                    optional_kind(slot.space_before),
                    optional_kind(slot.space_after),
                ]);
            }
        }
        if let Some(parent) = self.parent {
            flags |= mask::PARENT;
            words(&[parent.0]);
        }
        if let Some(node) = self.node {
            flags |= mask::NODE;
            node.put(&mut |word| words(&[word]))?;
        }
        if self.depth != 0 {
            flags |= mask::DEPTH;
            words(&[self.depth.cast_unsigned()]);
        }
        if !self.run.is_empty() {
            flags |= mask::RUN;
            let mut len = 0u32;
            for entry in &self.run {
                entry.put(&mut |_| len += 1)?;
            }
            words(&[len]);
            for entry in &self.run {
                entry.put(&mut |word| words(&[word]))?;
            }
        }
        if let Some(site) = self.at_site {
            flags |= mask::AT_SITE;
            words(&[site_word(site)?]);
        }
        if !self.positions.is_empty() {
            flags |= mask::POSITIONS;
            words(&[u32::try_from(self.positions.len()).map_err(|_| ArenaError::Full)?]);
            for &(at, span) in &self.positions {
                words(&[at.0, span.start, span.end]);
            }
        }
        if !self.spans.is_empty() {
            flags |= mask::SPANS;
            words(&[u32::try_from(self.spans.len()).map_err(|_| ArenaError::Full)?]);
            for span in &self.spans {
                words(&[span.start.0 | SPAN_WORD, span.end.0 | SPAN_WORD]);
            }
        }
        if let Some(at) = self.spans_and_positions {
            flags |= mask::SPANS_AND_POSITIONS;
            words(&[at.0]);
        }
        Ok(flags)
    }

    /// The side record at `at`, its spans left empty; an empty one at
    /// `Address::NONE`.
    pub fn read(arena: &dyn ArenaRead, at: Address) -> Result<SideRecord, ArenaError> {
        Self::read_parts(arena, at, true, true).map(|(record, _)| record)
    }

    /// Reads the side record at `at` into this one in place of what it
    /// held, as `read` reads it and refusing what `read` refuses, keeping
    /// the room its slots, run and site rows took for the next read.
    pub(super) fn read_over(&mut self, arena: &dyn ArenaRead, at: Address) -> Result<(), ArenaError> {
        let mut slots = std::mem::take(&mut self.slots);
        let mut run = std::mem::take(&mut self.run);
        let mut sites = std::mem::take(&mut self.rows.sites);
        slots.clear();
        run.clear();
        sites.clear();
        *self = SideRecord { slots, run, rows: RowFields { sites, ..RowFields::default() }, ..SideRecord::default() };
        self.read_into(arena, at, true, true).map(drop)
    }

    /// The side record at `at` with its slots, its run left where it lies
    /// and its spans left empty: what a render of a record reads.
    pub(crate) fn read_slots(arena: &dyn ArenaRead, at: Address) -> Result<SideRecord, ArenaError> {
        Self::read_parts(arena, at, true, false).map(|(record, _)| record)
    }

    /// The side record at `at` without its lists, its slots, its run and its
    /// spans left empty, and where its run lies: what naming a node and
    /// finding its parent read.
    pub(super) fn read_facts(arena: &dyn ArenaRead, at: Address) -> Result<(SideRecord, Option<RunAt>), ArenaError> {
        Self::read_parts(arena, at, false, false).map(|(record, found)| (record, found.run))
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

    /// The positions the side record at `at` holds
    /// (`SideRecord::positions`); none at `Address::NONE`.
    pub(super) fn positions_at(arena: &dyn ArenaRead, at: Address) -> Result<Vec<(Address, Span)>, ArenaError> {
        Self::lists_at(arena, at)?.positions.map_or(Ok(Vec::new()), |positions| positions.positions(arena))
    }

    /// A source side record as it opens: its source's entry `source`, its
    /// empty list of replaced ranges, and the word its end fills with the
    /// side record of its spans and positions.
    #[must_use]
    pub fn of_read(source: Address) -> SideRecord {
        SideRecord { replaced: Some(CellWord(0)), source: Some(source.0), spans_and_positions: Some(Address::NONE), ..SideRecord::default() }
    }

    /// Fills the read's own side record at `read` (`SideRecord::of_read`)
    /// with the side record of its spans and positions at `at`.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a side record `of_read` did not write,
    /// and what reaching its words refuses.
    pub fn fill_spans_and_positions(arena: &mut dyn RecordSpace, read: Address, at: Address) -> Result<(), ArenaError> {
        let words = arena.words_mut(read, READ_SIDE_WORDS)?;
        if words[0] != READ_SIDE_MASK || words[READ_SIDE_WORDS as usize - 1] != Address::NONE.0 {
            return Err(malformed("read side record", words[0]));
        }
        words[READ_SIDE_WORDS as usize - 1] = at.0;
        Ok(())
    }

    /// The side record of the spans and positions of the read whose own side
    /// record is at `read`; `Address::NONE` before the read's end.
    ///
    /// # Errors
    ///
    /// What reading the read's side record refuses.
    pub(super) fn spans_and_positions_of(arena: &dyn ArenaRead, read: Address) -> Result<Address, ArenaError> {
        Ok(Self::lists_at(arena, read)?.spans_and_positions.unwrap_or(Address::NONE))
    }

    /// Where the lists of the side record at `at` lie, stepping over every
    /// field before them undecoded.
    fn lists_at(arena: &dyn ArenaRead, at: Address) -> Result<ListsAt, ArenaError> {
        let mut found = ListsAt::default();
        let Some((mut fields, at, flags)) = SideFacts::fields_at(arena, at)? else { return Ok(found) };
        each_field(&mut fields, at, flags, #[inline(always)] |field| {
            found.keep(&field);
            Ok(())
        })?;
        Ok(found)
    }

    fn read_parts(arena: &dyn ArenaRead, at: Address, slots: bool, entries: bool) -> Result<(SideRecord, ListsAt), ArenaError> {
        let mut record = SideRecord::default();
        let found = record.read_into(arena, at, slots, entries)?;
        Ok((record, found))
    }

    /// Reads the side record at `at` into `self`, which is empty.
    fn read_into(&mut self, arena: &dyn ArenaRead, at: Address, slots: bool, entries: bool) -> Result<ListsAt, ArenaError> {
        if at == Address::NONE {
            return Ok(ListsAt::default());
        }
        let record = self;
        let mut fields = Fields::of(arena, at);
        let flags = read_mask(&mut fields)?;
        if flags & mask::ROWS != 0 {
            let rows = RowFields::read_after(&mut fields, flags, std::mem::take(&mut record.rows.sites), None)?;
            let found = match rows.next {
                Some(next) => record.read_into(arena, next, slots, entries)?,
                None => ListsAt::default(),
            };
            if !record.rows.is_empty() {
                return Err(malformed("side record of rows over another", flags));
            }
            record.rows = rows;
            return Ok(found);
        }
        let has = |bit: u32| flags & bit != 0;
        record.changed = ChangedEdges { leading: has(mask::CHANGED_LEADING), trailing: has(mask::CHANGED_TRAILING) };
        record.held_by_error = has(mask::HELD_BY_ERROR);
        record.opaque_token = has(mask::OPAQUE_TOKEN);
        record.keeps_text = has(mask::KEEPS_TEXT);
        record.trailing_choice = has(mask::TRAILING_CHOICE).then_some(has(mask::TRAILING_CHOICE_VALUE));
        let mut found = ListsAt::default();
        each_field(&mut fields, at, flags, #[inline(always)] |field| {
            found.keep(&field);
            match field {
                Field::Replaced(list) => record.replaced = Some(CellWord(list)),
                Field::At(words) => record.at = Some(read_span(words)?),
                Field::Edges([before, after]) => record.edges = Some(Edges { before: read_edge(before)?, after: read_edge(after)? }),
                Field::Span([start_row, start_column, end_row, end_column]) => {
                    record.span = Some(PointSpan { start: Point { row: start_row, column: start_column }, end: Point { row: end_row, column: end_column } });
                }
                Field::Source(source) => record.source = Some(source),
                Field::Read(read) => record.read = Some(read_address(read)?),
                Field::Delimiter(word) => record.delimiter = Some(read_delimiter(word)?),
                Field::SeparatorKind(kind) => record.separator_kind = Some(read_kind(kind)?),
                Field::Flanks(word) => record.flanks = read_flanks(word)?,
                Field::Slots(held) => {
                    record.slots.clear();
                    for &[word, before, after, separator, space_before, space_after] in &held[..if slots { held.len() } else { 0 }] {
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
                Field::Table(word) => record.table = Some(read_table(word)?),
                Field::Parent(word) => record.parent = Some(read_parent(word)?),
                Field::Node(word, alias) => record.node = Some(read_node(word, alias)?),
                Field::Depth(word) => record.depth = read_depth(word)?,
                Field::Run(run) => {
                    if entries {
                        record.run.clear();
                        for entry in run.in_place(arena)? {
                            record.run.push(entry?);
                        }
                    }
                }
                Field::AtSite(word) => record.at_site = Some(read_site(word)?),
                Field::Positions(_) | Field::Spans(_) => {}
                Field::SpansAndPositions(at) => record.spans_and_positions = Some(Address(at)),
            }
            Ok(())
        })?;
        Ok(found)
    }
}

/// The facts of a side record that naming its node, finding its parent and
/// its source and walking its run read: its row, source, delimiters
/// setting, parent, node, depth and the place of its run, each read from
/// its own words, none of its lists. A side record of rows answers the
/// facts of the side record under it.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub(super) struct SideFacts {
    pub at: Option<TextRef>,
    pub keeps_text: bool,
    /// The table of a changed record (`SideRecord::table`), whose span
    /// `record_span` gives.
    pub table: Option<Address>,
    pub source: Option<u32>,
    pub read: Option<Address>,
    pub delimiter: Option<Delimiter>,
    pub parent: Option<Address>,
    pub node: Option<NodeFacts>,
    pub held_by_error: bool,
    pub depth: i32,
    pub run: Option<RunAt>,
    pub at_site: Option<CellSite>,
}

impl SideFacts {
    /// The facts of the side record at `at`; none at `Address::NONE`.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a mask or a field it reads that does not
    /// read, and what reading its words refuses.
    pub(super) fn read(arena: &dyn ArenaRead, at: Address) -> Result<SideFacts, ArenaError> {
        #[cfg(any(test, feature = "read-counts"))]
        SIDE_FACTS_READ.with(|read| read.set(read.get() + 1));
        match Self::fields_at(arena, at)? {
            Some((mut fields, at, flags)) => Self::read_fields(&mut fields, at, flags),
            None => Ok(SideFacts::default()),
        }
    }

    /// The source of the side record at `at`, read from its word alone;
    /// none when it holds none.
    ///
    /// # Errors
    ///
    /// What `SideFacts::read` refuses of its mask, and what reading its
    /// words refuses.
    pub(super) fn source_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<u32>, ArenaError> {
        Ok(Self::fixed_field(arena, at, mask::SOURCE)?.map(|[source]| source))
    }

    /// The read the side record at `at` names, read from its word alone;
    /// none when it names none.
    ///
    /// # Errors
    ///
    /// What `SideFacts::read` refuses of its mask and its read, and what
    /// reading its words refuses.
    pub(super) fn read_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<Address>, ArenaError> {
        Self::fixed_field(arena, at, mask::READ)?.map(|[read]| read_address(read)).transpose()
    }

    /// Whether the side record at `at` is a changed record's, which names a
    /// replacement table (`SideRecord::table`), read from its mask alone.
    ///
    /// # Errors
    ///
    /// What `SideFacts::read` refuses of its mask.
    pub(super) fn names_table(arena: &dyn ArenaRead, at: Address) -> Result<bool, ArenaError> {
        Ok(Self::fields_at(arena, at)?.is_some_and(|(_, _, flags)| flags & mask::TABLE != 0))
    }

    /// The site of the cell naming its record's own node, of the side
    /// record at `at`; none, read from its mask alone, when no cell names
    /// it.
    ///
    /// # Errors
    ///
    /// What `SideFacts::read` refuses.
    pub(super) fn at_site_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<CellSite>, ArenaError> {
        let Some((mut fields, at, flags)) = Self::fields_at(arena, at)? else { return Ok(None) };
        if flags & mask::AT_SITE == 0 {
            return Ok(None);
        }
        Ok(Self::read_fields(&mut fields, at, flags)?.at_site)
    }

    /// Whether the side record at `at` marks its record as an opaque token
    /// (`SideRecord::opaque_token`), read from its mask alone.
    ///
    /// # Errors
    ///
    /// What `SideFacts::read` refuses of its mask, and what reading its
    /// words refuses.
    pub(super) fn opaque_at(arena: &dyn ArenaRead, at: Address) -> Result<bool, ArenaError> {
        Ok(Self::fields_at(arena, at)?.is_some_and(|(_, _, flags)| flags & mask::OPAQUE_TOKEN != 0))
    }

    /// The span of the side record at `at`, read from its words alone, with
    /// whether it is the text its record keeps (`SideRecord::keeps_text`);
    /// none when it holds none.
    ///
    /// # Errors
    ///
    /// What `SideFacts::read` refuses of its mask and its span, and what
    /// reading its words refuses.
    pub(super) fn text_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<(TextRef, bool)>, ArenaError> {
        Ok(Self::marked_text_at(arena, at)?.map(|(text, flags)| (text, flags & mask::KEEPS_TEXT != 0)))
    }

    /// `text_at`, with the mask in place of what it says of the text.
    fn marked_text_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<(TextRef, u32)>, ArenaError> {
        let Some((mut fields, _, flags)) = Self::fields_at(arena, at)? else { return Ok(None) };
        if flags & mask::AT == 0 {
            return Ok(None);
        }
        pass_fields_before(&mut fields, flags, mask::AT)?;
        let head = fields.head()?;
        Ok(Some((read_span(fields.take(TextRef::words_of(head))?)?, flags)))
    }

    /// The flanks of the side record at `at`; none for one that holds none.
    fn flanks_at(arena: &dyn ArenaRead, at: Address) -> Result<crate::layout_kinds::Flanks, ArenaError> {
        Self::fixed_field(arena, at, mask::FLANKS)?.map_or_else(|| Ok(crate::layout_kinds::Flanks::default()), |[word]| read_flanks(word))
    }

    /// The entry of this side record's run that starts at word `word` of
    /// it, decoded alone; none for a record with no run and for a word past
    /// the run's end. Under `read-debug-checks`, none too for a word inside
    /// an entry, found by walking the run from its first entry.
    ///
    /// # Errors
    ///
    /// What reading the run and decoding the entry refuse.
    pub(super) fn run_entry(&self, arena: &dyn ArenaRead, word: u32) -> Result<Option<RunEntry>, ArenaError> {
        let Some(run) = self.run else { return Ok(None) };
        let entries = run.in_place(arena)?;
        if crate::read::DEBUG_READ_CHECKS && !starts_an_entry(entries.clone(), word)? {
            return Ok(None);
        }
        entries.at_word(word).and_then(|mut entries| entries.next()).transpose()
    }

    /// The row of this side record's record that describes the cell at
    /// `site`, with its stamped kind and byte span: row 1, its own node's,
    /// the kind and the bytes `own` reads of it, when `at_site` names the
    /// site; else the row entry of its run, from the one
    /// starting at word `from` on, that records the site, two past the word
    /// it starts at; none when no row from there does. With it, the word of
    /// the run after the entries it read.
    ///
    /// # Errors
    ///
    /// What reading the run's entries and `own` refuse.
    pub(super) fn site_row(&self, arena: &dyn ArenaRead, site: CellSite, from: u32, own: impl FnOnce() -> Result<(KindId, Span), ArenaError>) -> Result<(Option<SiteRow>, u32), ArenaError> {
        if self.at_site == Some(site) {
            let (kind, span) = own()?;
            return Ok((Some((NodeIndex(1), kind, span)), from));
        }
        let Some(mut entries) = self.run.map(|run| run.in_place(arena)).transpose()?.and_then(|entries| entries.at_word(from)) else { return Ok((None, from)) };
        loop {
            let word = entries.word();
            match entries.next().transpose()? {
                None => return Ok((None, entries.word())),
                Some(RunEntry::Row { facts, span, site: Some(held), .. }) if held == site => return Ok((Some((NodeIndex(word + 2), facts.stamped_kind(), span)), entries.word())),
                Some(_) => {}
            }
        }
    }

    /// The words of the field `bit`, one of the fields before a side
    /// record's slots, of the side record at `at`: none when its mask does
    /// not hold it.
    fn fixed_field<const N: usize>(arena: &dyn ArenaRead, at: Address, bit: u32) -> Result<Option<[u32; N]>, ArenaError> {
        let Some((mut fields, _, flags)) = Self::fields_at(arena, at)? else { return Ok(None) };
        if flags & bit == 0 {
            return Ok(None);
        }
        pass_fields_before(&mut fields, flags, bit)?;
        fields.array().map(Some)
    }

    /// The fields of the side record at `at`, past its mask, with its
    /// address and its mask: for a side record of rows, the side record's
    /// under it. None at `Address::NONE` and for a side record of rows that
    /// names none.
    fn fields_at(arena: &dyn ArenaRead, at: Address) -> Result<Option<(Fields<'_>, Address, u32)>, ArenaError> {
        if at == Address::NONE {
            return Ok(None);
        }
        let mut fields = Fields::of(arena, at);
        let flags = read_mask(&mut fields)?;
        if flags & mask::ROWS == 0 {
            return Ok(Some((fields, at, flags)));
        }
        let Some(next) = RowFields::next_after(&mut fields, flags)? else { return Ok(None) };
        let mut fields = Fields::of(arena, next);
        let under = read_mask(&mut fields)?;
        if under & mask::ROWS != 0 {
            return Err(malformed("side record of rows over another", flags));
        }
        Ok(Some((fields, next, under)))
    }

    fn read_fields(fields: &mut Fields<'_>, at: Address, flags: u32) -> Result<SideFacts, ArenaError> {
        let mut facts = SideFacts { held_by_error: flags & mask::HELD_BY_ERROR != 0, keeps_text: flags & mask::KEEPS_TEXT != 0, ..SideFacts::default() };
        each_field(fields, at, flags, #[inline(always)] |field| {
            match field {
                Field::At(words) => facts.at = Some(read_span(words)?),
                Field::Table(word) => facts.table = Some(read_table(word)?),
                Field::Source(source) => facts.source = Some(source),
                Field::Read(read) => facts.read = Some(read_address(read)?),
                Field::Delimiter(word) => facts.delimiter = Some(read_delimiter(word)?),
                Field::Parent(word) => facts.parent = Some(read_parent(word)?),
                Field::Node(word, alias) => facts.node = Some(read_node(word, alias)?),
                Field::Depth(word) => facts.depth = read_depth(word)?,
                Field::Run(run) => facts.run = Some(run),
                Field::AtSite(word) => facts.at_site = Some(read_site(word)?),
                _ => {}
            }
            Ok(())
        })?;
        Ok(facts)
    }
}

/// The row that describes a cell's site: its number, its stamped kind and
/// its byte span.
pub(super) type SiteRow = (NodeIndex, KindId, Span);

/// Where the searches of one holder's rows by site stand: its side record's
/// facts once read, the word of its run after the entries the searches
/// read, and, once a search set off past the run's start finds none, each
/// row's site with its row, in site order.
#[derive(Debug, Default)]
pub(super) struct RowSearch {
    facts: Option<SideFacts>,
    after: u32,
    listed: Option<Vec<(CellSite, u32)>>,
}

/// A row `HolderRows::find` found: by a search of the run, with its kind
/// and byte span, or among the rows listed, by its number alone.
enum Found {
    Searched(Option<SiteRow>),
    Listed(Option<NodeIndex>),
}

/// The rows of the parsed record at `holder`, by the site of the cell each
/// describes, searched from where the last search stood (`RowSearch`): sites asked in
/// the order the run holds their rows read each entry once, and sites asked
/// in any other order read them once more.
pub(super) struct HolderRows<'a> {
    arena: &'a dyn ArenaRead,
    holder: Address,
    search: RowSearch,
}

impl<'a> HolderRows<'a> {
    pub(super) fn new(arena: &'a dyn ArenaRead, holder: Address) -> Self {
        Self::resume(arena, holder, RowSearch::default())
    }

    /// The rows of `holder`, searched on from where `search` stood.
    pub(super) fn resume(arena: &'a dyn ArenaRead, holder: Address, search: RowSearch) -> Self {
        Self { arena, holder, search }
    }

    /// Where the searches stand, for `resume`.
    pub(super) fn into_search(self) -> RowSearch {
        self.search
    }

    fn facts(&mut self) -> Result<SideFacts, ArenaError> {
        match self.search.facts {
            Some(facts) => Ok(facts),
            None => Ok(*self.search.facts.insert(SideFacts::read(self.arena, super::side_of(self.arena, self.holder)?)?)),
        }
    }

    /// The number of the row describing the cell at `site`: 1 for the
    /// record's own node.
    ///
    /// # Errors
    ///
    /// What reading the holder's side record and its run refuses
    /// (`SideFacts::site_row`).
    pub(super) fn site_index(&mut self, site: CellSite) -> Result<Option<NodeIndex>, ArenaError> {
        Ok(match self.find(site)? {
            Found::Searched(found) => found.map(|(row, ..)| row),
            Found::Listed(row) => row,
        })
    }

    /// The row describing the cell at `site`: looked up among the rows once
    /// they are listed; else looked for ahead of the entries searched so
    /// far, the rows listed when a search set off past the run's start finds
    /// none.
    fn find(&mut self, site: CellSite) -> Result<Found, ArenaError> {
        if let Some(listed) = &self.search.listed {
            return Ok(Found::Listed(listed.binary_search_by_key(&site, |&(site, _)| site).ok().map(|at| NodeIndex(listed[at].1))));
        }
        let (arena, holder, after) = (self.arena, self.holder, self.search.after);
        let (found, read) = self.facts()?.site_row(arena, site, after, || Ok((arena.header_kind(holder)?, record_span(arena, holder)?)))?;
        if found.is_some() || after == 0 {
            self.search.after = read;
            return Ok(Found::Searched(found));
        }
        let mut listed: Vec<(CellSite, u32)> = super::site::row_sites(arena, holder)?.into_iter().map(|(row, site)| (site, row)).collect();
        listed.sort_unstable();
        self.search.listed = Some(listed);
        self.find(site)
    }
}

/// A side record's mask, its first word, refused when it names no field or
/// a bit that names none, and when it holds a bit without the field or the
/// bit it stands beside (`mask`).
fn read_mask(fields: &mut Fields<'_>) -> Result<u32, ArenaError> {
    let [flags] = fields.array()?;
    let value_alone = flags & mask::TRAILING_CHOICE_VALUE != 0 && flags & mask::TRAILING_CHOICE == 0;
    let kept_alone = flags & mask::KEEPS_TEXT != 0 && flags & mask::AT == 0;
    let table_alone = flags & mask::TABLE != 0 && flags & (mask::AT | mask::KEEPS_TEXT) != mask::AT;
    let opaque_alone = flags & mask::OPAQUE_TOKEN != 0 && flags & (mask::KEEPS_TEXT | mask::AT_SITE) != mask::KEEPS_TEXT;
    if flags & !mask::ALL != 0 || flags == 0 || value_alone || kept_alone || opaque_alone || table_alone {
        return Err(malformed("side record mask", flags));
    }
    Ok(flags)
}

/// The words a field before a side record's slots takes: a fixed number,
/// or those of the `TextRef` its first word heads.
#[derive(Clone, Copy)]
pub(super) enum Width {
    Words(u32),
    TextRef,
}

/// The fields before a side record's slots, in the order it holds them:
/// each one's mask bit and its width.
const BEFORE_SLOTS: [(u32, Width); 10] = [
    (mask::REPLACED, Width::Words(1)),
    (mask::AT, Width::TextRef),
    (mask::EDGES, Width::Words(field::EDGES_WORDS)),
    (mask::SPAN, Width::Words(field::SPAN_WORDS)),
    (mask::TABLE, Width::Words(1)),
    (mask::SOURCE, Width::Words(1)),
    (mask::READ, Width::Words(1)),
    (mask::DELIMITER, Width::Words(1)),
    (mask::SEPARATOR_KIND, Width::Words(1)),
    (mask::FLANKS, Width::Words(1)),
];

/// Moves `fields` past each field before the slots that comes before the
/// field `bit` and that the mask `flags` holds.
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

/// A field of a side record of other fields than rows, as the words it
/// takes hold it.
enum Field<'a> {
    Replaced(u32),
    At(&'a [u32]),
    Edges([u32; field::EDGES_WORDS as usize]),
    Span([u32; field::SPAN_WORDS as usize]),
    Source(u32),
    Read(u32),
    Delimiter(u32),
    SeparatorKind(u32),
    Flanks(u32),
    Slots(&'a [[u32; SLOT_WORDS as usize]]),
    Table(u32),
    Parent(u32),
    Node(u32, Option<u32>),
    Depth(u32),
    Run(RunAt),
    AtSite(u32),
    Positions(PositionsAt),
    Spans(SpansAt),
    SpansAndPositions(u32),
}

/// Hands `visit` each field the mask `flags` names, in the order the side
/// record at `at` holds them after its mask, each with the words it takes.
fn each_field<'a>(fields: &mut Fields<'a>, at: Address, flags: u32, mut visit: impl FnMut(Field<'a>) -> Result<(), ArenaError>) -> Result<(), ArenaError> {
    let has = |bit: u32| flags & bit != 0;
    if has(mask::REPLACED) {
        let [list] = fields.array()?;
        visit(Field::Replaced(list))?;
    }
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
    if has(mask::READ) {
        let [read] = fields.array()?;
        visit(Field::Read(read))?;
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
        let held = fields.take(count.checked_mul(SLOT_WORDS).ok_or(malformed("side record slot count", count))?)?;
        visit(Field::Slots(held.as_chunks::<{ SLOT_WORDS as usize }>().0))?;
    }
    if has(mask::PARENT) {
        let [parent] = fields.array()?;
        visit(Field::Parent(parent))?;
    }
    if has(mask::NODE) {
        let [word] = fields.array()?;
        let alias = if word & packed::ALIASED != 0 && word & packed::RECORD == 0 {
            let [alias] = fields.array()?;
            Some(alias)
        } else {
            None
        };
        visit(Field::Node(word, alias))?;
    }
    if has(mask::DEPTH) {
        let [depth] = fields.array()?;
        visit(Field::Depth(depth))?;
    }
    if has(mask::RUN) {
        let [len] = fields.array()?;
        let run = RunAt { at: at.offset(fields.offset).ok_or(malformed("side record run", len))?, len };
        if fields.take(len)?.is_empty() {
            return Err(malformed("side record run", len));
        }
        visit(Field::Run(run))?;
    }
    if has(mask::AT_SITE) {
        let [site] = fields.array()?;
        visit(Field::AtSite(site))?;
    }
    if has(mask::POSITIONS) {
        let [len] = fields.array()?;
        let words = len.checked_mul(field::POSITION_WORDS).filter(|&words| words != 0).ok_or(malformed("side record positions", len))?;
        let start = fields.offset;
        fields.take(words)?;
        visit(Field::Positions(PositionsAt { record: at, start, end: fields.offset }))?;
    }
    if has(mask::SPANS) {
        let [len] = fields.array()?;
        let words = len.checked_mul(2).filter(|&words| words != 0).ok_or(malformed("side record spans", len))?;
        let start = fields.offset;
        fields.take(words)?;
        visit(Field::Spans(SpansAt { record: at, start, end: fields.offset }))?;
    }
    if has(mask::SPANS_AND_POSITIONS) {
        let [written] = fields.array()?;
        visit(Field::SpansAndPositions(written))?;
    }
    Ok(())
}

/// A record's span as its side record holds it: a slice `TextRef` of the
/// blank kind whose end its offset and length reach.
pub(super) fn read_span(words: &[u32]) -> Result<TextRef, ArenaError> {
    match TextRef::read(words)? {
        span @ TextRef::Slice { kind: KindId::BLANK, .. } if super::text_span(span).is_some() => Ok(span),
        _ => Err(malformed("side record span", words[0])),
    }
}

fn read_address(word: u32) -> Result<Address, ArenaError> {
    if word == Address::NONE.0 {
        return Err(malformed("side record read", word));
    }
    Ok(Address(word))
}

fn read_parent(word: u32) -> Result<Address, ArenaError> {
    named(word, "side record parent")
}

fn read_table(word: u32) -> Result<Address, ArenaError> {
    named(word, "side record replacement table")
}

/// The address `word`, which `what` holds, names.
fn named(word: u32, what: &'static str) -> Result<Address, ArenaError> {
    if word == Address::NONE.0 {
        return Err(malformed(what, word));
    }
    Ok(Address(word))
}

fn read_node(word: u32, alias: Option<u32>) -> Result<NodeFacts, ArenaError> {
    if word & packed::RECORD != 0 {
        return Err(malformed("side record node", word));
    }
    Ok(NodeFacts::of_word(word, alias.map(read_kind).transpose()?))
}

pub(super) fn read_depth(word: u32) -> Result<i32, ArenaError> {
    if word == 0 {
        return Err(malformed("side record depth", word));
    }
    Ok(word.cast_signed())
}

/// Where a side record's lists lie, as a read of its facts finds them:
/// `spans_and_positions` is the side record that holds a read's, which only a
/// read's own side record names.
#[derive(Default)]
struct ListsAt {
    run: Option<RunAt>,
    positions: Option<PositionsAt>,
    spans: Option<SpansAt>,
    spans_and_positions: Option<Address>,
}

impl ListsAt {
    /// Keeps where `field` says a list lies; nothing for any other field.
    #[inline]
    fn keep(&mut self, field: &Field<'_>) {
        match *field {
            Field::Run(run) => self.run = Some(run),
            Field::Positions(positions) => self.positions = Some(positions),
            Field::Spans(spans) => self.spans = Some(spans),
            Field::SpansAndPositions(at) => self.spans_and_positions = Some(Address(at)),
            _ => {}
        }
    }
}

/// Where a side record's spans lie: the record, and the words of it they
/// take, two for each span. They follow the record's run, which can take a
/// chunk of its own, so they are named from the record's first word.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct SpansAt {
    pub(super) record: Address,
    pub(super) start: u32,
    pub(super) end: u32,
}

impl SpansAt {
    /// The spans, each refused unless both its words carry the span bit and
    /// it starts before it ends.
    pub(super) fn spans(self, arena: &dyn ArenaRead) -> Result<impl Iterator<Item = Result<std::ops::Range<Address>, ArenaError>> + '_, ArenaError> {
        let words = arena.words(self.record, self.end)?.get(self.start as usize..).ok_or(ArenaError::OutOfBounds { chunk: self.record.chunk(), word: self.record.word(), len: self.end })?;
        let (spans, _) = words.as_chunks::<2>();
        Ok(spans.iter().map(|&[start, end]| {
            if start & end & SPAN_WORD == 0 || start >= end {
                return Err(malformed("side record span", end));
            }
            Ok(Address(start & !SPAN_WORD)..Address(end & !SPAN_WORD))
        }))
    }
}

/// Where a side record's positions lie, as `SpansAt` names its spans.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct PositionsAt {
    pub(super) record: Address,
    pub(super) start: u32,
    pub(super) end: u32,
}

impl PositionsAt {
    fn words(self, arena: &dyn ArenaRead) -> Result<&[[u32; field::POSITION_WORDS as usize]], ArenaError> {
        let words = arena.words(self.record, self.end)?.get(self.start as usize..).ok_or(ArenaError::OutOfBounds { chunk: self.record.chunk(), word: self.record.word(), len: self.end })?;
        Ok(words.as_chunks::<{ field::POSITION_WORDS as usize }>().0)
    }

    /// Every position, each refused unless its address is past the one
    /// before and its bytes start before they end or where they do.
    pub(super) fn positions(self, arena: &dyn ArenaRead) -> Result<Vec<(Address, Span)>, ArenaError> {
        let mut before = 0;
        self.words(arena)?.iter().map(|&[at, start, end]| {
            if at <= before || start > end {
                return Err(malformed("side record position", at));
            }
            before = at;
            Ok((Address(at), Span { start, end }))
        }).collect()
    }

    /// The bytes of the value at `at`, found by its address; none for one
    /// no position is kept of.
    pub(super) fn of(self, arena: &dyn ArenaRead, at: Address) -> Result<Option<Span>, ArenaError> {
        let words = self.words(arena)?;
        Ok(words.binary_search_by_key(&at.0, |&[at, ..]| at).ok().map(|found| Span { start: words[found][1], end: words[found][2] }))
    }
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

/// The positions of the read whose own side record is at `read`: the side
/// record of its spans and positions holds them
/// (`SideRecord::spans_and_positions`, `SideRecord::positions`).
///
/// # Errors
///
/// What reading the read's side records refuses.
pub fn read_positions(arena: &dyn ArenaRead, read: Address) -> Result<Vec<(Address, Span)>, ArenaError> {
    SideRecord::positions_at(arena, SideRecord::spans_and_positions_of(arena, read)?)
}

/// Where the positions of the read whose own side record is at `read` lie;
/// none when it keeps none.
///
/// # Errors
///
/// What reading the read's side records refuses.
pub(super) fn positions_of(arena: &dyn ArenaRead, read: Address) -> Result<Option<PositionsAt>, ArenaError> {
    Ok(SideRecord::lists_at(arena, SideRecord::spans_and_positions_of(arena, read)?)?.positions)
}

/// The bytes the value at `at` took in the source of the read whose own side
/// record is at `read`: one with a text of its own, which that source's
/// positions name (`SideRecord::positions`).
///
/// # Errors
///
/// What reading the read's side records refuses, and `ArenaError::Malformed`
/// for a value they do not name.
pub(super) fn position_of(arena: &dyn ArenaRead, read: Address, at: Address) -> Result<Span, ArenaError> {
    positions_of(arena, read)?.map_or(Ok(None), |positions| positions.of(arena, at))?.ok_or(malformed("a value with no position in its source", at.0))
}

/// The bytes the parsed record at `at` took in its source: its side record's
/// span, or, for a comment's and one inside a comment, whose cells hold texts
/// of their own, its position (`position_of`), as it is for a directive and
/// an opaque token, which keep their text (`kept_text`). For a changed record
/// they are its base slice, a root's less its flanks.
///
/// # Errors
///
/// What reading its side record and `position_of` refuse, and
/// `ArenaError::Malformed` for a record that no read wrote.
pub fn record_span(arena: &dyn ArenaRead, at: Address) -> Result<Span, ArenaError> {
    let side = super::side_of(arena, at)?;
    match SideFacts::marked_text_at(arena, side)? {
        Some((text, flags)) if flags & mask::KEEPS_TEXT == 0 => {
            let span = super::text_span(text).ok_or(malformed("parsed record span", at.0))?;
            if flags & (mask::TABLE | mask::FLANKS) != mask::TABLE | mask::FLANKS {
                return Ok(span);
            }
            Ok(SideFacts::flanks_at(arena, side)?.within(super::source::text(arena, text.entry())?, span))
        }
        Some(_) | None => position_of(arena, SideFacts::read_at(arena, side)?.ok_or(malformed("parsed record span", at.0))?, at),
    }
}

/// The text the record at `at` of a kind that keeps one
/// (`options::KindFlags::KEEPS_TEXT`), or of an opaque token, holds beside
/// its cells (`SideRecord::keeps_text`): a parsed one, and a copy of it until
/// a slot changes. None for any other record.
///
/// # Errors
///
/// What reading its side record refuses.
pub(super) fn kept_text(arena: &dyn ArenaRead, at: Address) -> Result<Option<TextRef>, ArenaError> {
    Ok(SideFacts::text_at(arena, super::side_of(arena, at)?)?.and_then(|(text, kept)| kept.then_some(text)))
}

/// The bytes the leaf whose `TextRef` is at `text`, named by a cell of the
/// parsed record at `holder`, took in its source: its slice of the source,
/// or, inside a comment, its position (`position_of`).
///
/// # Errors
///
/// What reading the `TextRef`, the holder's side record and `position_of`
/// refuse.
pub fn leaf_span(arena: &dyn ArenaRead, holder: Address, text: Address) -> Result<Span, ArenaError> {
    match super::text_span(arena.text_ref_at(text)?) {
        Some(span) => Ok(span),
        None => position_of(arena, super::RunNodes::read_of(arena, holder)?, text),
    }
}

/// The spans of the read whose own side record is at `read`: the addresses
/// the read's records lie in, which the side record of its spans and positions
/// holds (`SideRecord::spans_and_positions`, `SideRecord::spans`).
///
/// # Errors
///
/// What reading the read's side records refuses.
pub fn read_spans(arena: &dyn ArenaRead, read: Address) -> Result<Vec<std::ops::Range<Address>>, ArenaError> {
    SideRecord::spans_at(arena, SideRecord::spans_and_positions_of(arena, read)?)
}

/// Whether `address` lies in one of the spans of the read whose own side
/// record is at `read` (`read_spans`).
///
/// # Errors
///
/// What `read_spans` refuses.
pub(super) fn read_holds(arena: &dyn ArenaRead, read: Address, address: Address) -> Result<bool, ArenaError> {
    SideRecord::spans_hold(arena, SideRecord::spans_and_positions_of(arena, read)?, address)
}

#[cfg(any(test, feature = "read-counts"))]
thread_local! {
    static RUN_ENTRIES_DECODED: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    pub(super) static SIDE_FACTS_READ: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

/// The side records whose facts this thread has read: a diagnostic, so a
/// test counts the reads a call makes, never times them.
#[cfg(any(test, feature = "read-counts"))]
#[must_use]
pub fn side_facts_read() -> u64 {
    SIDE_FACTS_READ.with(std::cell::Cell::get)
}

/// The run entries this thread has decoded: a diagnostic, so a test counts
/// the entries a call decodes, never times them.
#[cfg(any(test, feature = "read-counts"))]
#[must_use]
pub fn run_entries_decoded() -> u64 {
    RUN_ENTRIES_DECODED.with(std::cell::Cell::get)
}

/// Where a side record's run lies: its first word and its words.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct RunAt {
    at: Address,
    len: u32,
}

impl RunAt {
    /// The run's entries, in document order, each decoded as it is reached.
    pub(super) fn in_place(self, arena: &dyn ArenaRead) -> Result<RunEntries<'_>, ArenaError> {
        Ok(RunEntries { words: arena.words(self.at, self.len)?, word: 0 })
    }
}

/// Whether an entry of `entries` starts at word `word`, walking them from
/// the first.
fn starts_an_entry(mut entries: RunEntries<'_>, word: u32) -> Result<bool, ArenaError> {
    while entries.word() < word {
        if entries.next().transpose()?.is_none() {
            return Ok(false);
        }
    }
    Ok(entries.word() == word)
}

/// A run's entries from one of them on, read in place.
#[derive(Debug, Clone, Default)]
pub(super) struct RunEntries<'a> {
    words: &'a [u32],
    word: u32,
}

impl<'a> RunEntries<'a> {
    /// The word of the run the next entry starts at.
    pub(super) fn word(&self) -> u32 {
        self.word
    }

    /// These entries from the entry starting at word `word` of the run.
    pub(super) fn at_word(self, word: u32) -> Option<RunEntries<'a>> {
        Some(RunEntries { words: self.words.get(word.checked_sub(self.word)? as usize..)?, word })
    }

    /// Passes over the next `words` words; false for a run that ends first.
    pub(super) fn pass_words(&mut self, words: u32) -> bool {
        let Some(rest) = self.words.get(words as usize..) else { return false };
        self.words = rest;
        self.word += words;
        true
    }
}

impl Iterator for RunEntries<'_> {
    type Item = Result<RunEntry, ArenaError>;

    fn next(&mut self) -> Option<Self::Item> {
        if self.words.is_empty() {
            return None;
        }
        Some(RunEntry::take(self.words).map(|(entry, taken)| {
            self.words = &self.words[taken..];
            self.word += crate::types::narrow(taken);
            entry
        }).inspect_err(|_| self.words = &[]))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::Arena;

    #[test]
    fn each_row_s_cell_lies_at_the_word_a_side_record_of_rows_names_for_it() {
        for held in 0..32u32 {
            let cell = |bit: u32, cell: u32| (held >> bit & 1 == 1).then_some(CellWord(cell << 2));
            let sites = if held >> 4 & 1 == 1 { vec![(RowFields::site_key(2, 0, 0), CellWord(44)), (RowFields::site_key(2, 3, 1), CellWord(48))] } else { Vec::new() };
            let rows = RowFields { next: (held & 1 == 1).then_some(Address(9)), leading: cell(1, 5), trailing: cell(2, 6), inner: cell(3, 7), sites };
            if rows.is_empty() {
                continue;
            }
            let words = rows.words().expect("its words");
            assert!(rows.cell_words().map(|word| words[word as usize]).eq(rows.cells().map(|cell| cell.0)), "{rows:?}");
        }
    }

    fn plain(kind: u16) -> NodeFacts {
        NodeFacts { kind: KindId(kind), field: None, alias: None, named: false, extra: false, missing: false, holds_error: false }
    }

    fn full() -> SideRecord {
        SideRecord {
            at: Some(TextRef::Slice { kind: KindId::BLANK, entry: Address(12), offset: 3, len: 5 }),
            edges: Some(Edges {
                before: Some(EdgeArm { arm: KindId::BLANK, strength: None }),
                after: Some(EdgeArm { arm: KindId(31), strength: Some(SeamStrength::Trivia) }),
            }),
            span: Some(PointSpan { start: Point { row: 1, column: 2 }, end: Point { row: 3, column: 0 } }),
            changed: ChangedEdges { leading: true, trailing: false },
            delimiter: Some(Delimiter::TRAILING),
            separator_kind: Some(KindId(12)),
            trailing_choice: Some(true),
            flanks: crate::layout_kinds::Flanks { before: crate::layout_kinds::LayoutKinds::NEWLINE, after: crate::layout_kinds::LayoutKinds::NONE },
            slots: vec![
                SideSlot {
                    word: 2,
                    before: Some(KindId::BLANK),
                    after: None,
                    separator: Some(KindId(8)),
                    space_before: None,
                    space_after: Some(KindId(3)),
                },
                SideSlot { word: 7, ..SideSlot::default() },
                SideSlot { word: 9, space_before: Some(KindId::BLANK), ..SideSlot::default() },
            ],
            parent: Some(Address(77)),
            keeps_text: true,
            opaque_token: false,
            table: None,
            held_by_error: true,
            node: Some(NodeFacts { kind: KindId(39), field: Some(FieldId(9)), alias: Some(KindId(40)), named: true, extra: false, missing: false, holds_error: true }),
            source: Some(3),
            read: Some(Address(55)),
            depth: -2,
            run: vec![
                RunEntry::Row { facts: plain(5), span: Span { start: 3, end: 4 }, inner: 0, site: Some(CellSite { word: 2, item: 0 }) },
                RunEntry::Record { at: Address(90) },
                RunEntry::Row { facts: NodeFacts { kind: KindId(6), field: Some(FieldId(1)), alias: Some(KindId(8)), named: true, extra: true, missing: true, holds_error: true }, span: Span { start: 6, end: 6 }, inner: 1, site: Some(CellSite { word: 3, item: 1 }) },
                RunEntry::Row { facts: NodeFacts { named: true, ..plain(7) }, span: Span { start: 6, end: 6 }, inner: 0, site: None },
                RunEntry::Record { at: Address(96) },
            ],
            at_site: Some(CellSite { word: 4, item: 0 }),
            spans: vec![Address(5)..Address(40), Address(3 << crate::arena::CHUNK_SHIFT)..Address(5 << crate::arena::CHUNK_SHIFT)],
            positions: vec![(Address(4), Span { start: 0, end: 4 }), (Address(9), Span { start: 1, end: 1 }), (Address(70_000), Span { start: 4, end: 11 })],
            rows: RowFields::default(),
            replaced: Some(CellWord(0)),
            spans_and_positions: Some(Address(66)),
        }
    }

    #[test]
    fn a_kept_row_records_the_position_of_the_cell_it_describes() {
        let site = CellSite { word: 3, item: 1 };
        let row = |inner, site| RunEntry::Row { facts: NodeFacts { named: true, ..plain(7) }, span: Span { start: 3, end: 7 }, inner, site };
        assert_eq!(row(0, Some(site)).words(), RUN_ROW_WORDS, "a row holding no entries inside it keeps its position in its inner word");
        for entry in [row(0, Some(site)), row(0, Some(CellSite { word: 31, item: (1 << 18) - 1 })), row(0, None), row(2, None)] {
            let mut words = Vec::new();
            entry.put(&mut |word| words.push(word)).expect("a run entry");
            assert_eq!(words.len(), entry.words() as usize, "{entry:?}");
            assert_eq!(RunEntry::take(&words), Ok((entry, words.len())), "{entry:?}");
        }
    }

    #[test]
    fn a_row_holding_entries_inside_it_keeps_its_position_in_a_word_after_it() {
        let site = CellSite { word: 3, item: 1 };
        let entry = RunEntry::Row { facts: NodeFacts { alias: Some(KindId(8)), ..plain(6) }, span: Span { start: 6, end: 9 }, inner: 2, site: Some(site) };
        assert_eq!(entry.words(), RUN_ROW_WORDS + 2, "its alias word, then its position");
        let mut words = Vec::new();
        entry.put(&mut |word| words.push(word)).expect("a run entry");
        assert_eq!(words.last(), Some(&crate::types::NodeId::leaf(1, site.word, site.item).packed_site()));
        assert_eq!(RunEntry::take(&words), Ok((entry, words.len())));
        let RunEntry::Row { facts, span, site, .. } = entry else { unreachable!() };
        assert!(RunEntry::Row { facts, span, inner: 1 << 30, site }.put(&mut |_| ()).is_err(), "an inner count reaching the bits that tell a position apart");
    }

    #[test]
    fn a_side_record_reads_back_as_written() {
        let mut arena = Arena::new();
        let record = full();
        let at = record.write(&mut |words| arena.push(words)).expect("room");
        assert_eq!(SideRecord::read(&arena, at), Ok(SideRecord { spans: Vec::new(), positions: Vec::new(), ..record.clone() }), "a read leaves the spans and the positions where they lie");
        assert_eq!(SideRecord::spans_at(&arena, at), Ok(record.spans));
        assert_eq!(SideRecord::positions_at(&arena, at), Ok(record.positions));
    }

    #[test]
    fn a_record_s_span_is_a_blank_slice_of_its_source_entry_extended_from_65_534_bytes() {
        let mut arena = Arena::new();
        for (len, words) in [(12, 3_u32), (65_533, 3), (65_534, 4), (70_000, 4)] {
            let span = TextRef::Slice { kind: KindId::BLANK, entry: Address(12), offset: 9, len };
            let record = SideRecord { at: Some(span), read: Some(Address(55)), parent: Some(Address(77)), run: vec![RunEntry::Record { at: Address(90) }], ..SideRecord::default() };
            let at = record.write_in(&mut arena).expect("written");
            let mut expected = vec![0; words as usize];
            span.write(&mut expected);
            assert_eq!(arena.words(at, 1 + words).expect("its words")[1..], expected[..], "a span of {len} bytes is the TextRef after the mask");
            assert_eq!(SideRecord::read(&arena, at), Ok(record.clone()));
            assert_eq!(SideFacts::read_at(&arena, at), Ok(Some(Address(55))), "the field after a span of {words} words");
            assert_eq!(SideFacts::text_at(&arena, at), Ok(Some((span, false))));
        }
    }

    #[test]
    fn a_changed_record_names_its_table_in_one_word_after_its_slice() {
        let mut arena = Arena::new();
        let at = Some(TextRef::Slice { kind: KindId::BLANK, entry: Address(12), offset: 3, len: 90 });
        let record = SideRecord { at, table: Some(Address(501)), parent: Some(Address(77)), ..SideRecord::default() };
        let written = record.write_in(&mut arena).expect("written");
        assert_eq!(SideRecord::read(&arena, written), Ok(record));
        assert_eq!(arena.words(written, 6).expect("its words")[4..], [501, 77]);
    }

    #[test]
    fn a_read_s_own_side_record_takes_its_spans_and_positions_once_at_its_end() {
        let mut arena = Arena::new();
        let read = SideRecord::of_read(Address(12)).write_in(&mut arena).expect("written");
        assert_eq!(SideRecord::spans_and_positions_of(&arena, read), Ok(Address::NONE));
        assert_eq!((read_spans(&arena, read), read_positions(&arena, read)), (Ok(Vec::new()), Ok(Vec::new())), "none before the read's end");
        assert_eq!(read_holds(&arena, read, Address(4)), Ok(false), "nothing before the read's end");
        let written = SideRecord { spans: vec![Address(4)..Address(9)], positions: vec![(Address(6), Span { start: 3, end: 5 })], ..SideRecord::default() }.write_in(&mut arena).expect("written");
        SideRecord::fill_spans_and_positions(&mut arena, read, written).expect("filled");
        assert_eq!(read_spans(&arena, read), Ok(vec![Address(4)..Address(9)]));
        assert_eq!([3, 4, 8, 9].map(|at| read_holds(&arena, read, Address(at))), [Ok(false), Ok(true), Ok(true), Ok(false)], "a span holds its start and not its end");
        assert_eq!(read_positions(&arena, read), Ok(vec![(Address(6), Span { start: 3, end: 5 })]));
        assert_eq!(position_of(&arena, read, Address(6)), Ok(Span { start: 3, end: 5 }));
        assert!(position_of(&arena, read, Address(5)).is_err(), "an address no position names");
        assert_eq!(read_source(&arena, read), Ok(Address(12)));
        assert!(SideRecord::fill_spans_and_positions(&mut arena, read, written).is_err(), "a read's end fills it once");
        let other = SideRecord { source: Some(12), ..SideRecord::default() }.write_in(&mut arena).expect("written");
        assert!(SideRecord::fill_spans_and_positions(&mut arena, other, written).is_err(), "only a read's own side record takes them");
    }

    #[test]
    fn a_read_s_own_side_record_names_its_list_of_replaced_ranges_in_its_first_word() {
        let mut arena = Arena::new();
        let read = SideRecord { spans: vec![Address(4)..Address(9)], positions: vec![(Address(6), Span { start: 3, end: 5 })], replaced: Some(CellWord(0)), ..SideRecord::default() };
        let at = read.write_in(&mut arena).expect("written");
        let words = arena.words(at, 2).expect("its words");
        assert_ne!(words[0] & field::REPLACED, 0, "its mask holds the list");
        assert_eq!(words[1], 0, "an empty list is its first word after the mask");
        let back = SideRecord::read(&arena, at).expect("read back");
        assert_eq!(back.replaced, Some(CellWord(0)));
        assert_eq!(SideRecord::positions_at(&arena, at), Ok(vec![(Address(6), Span { start: 3, end: 5 })]));
    }

    #[test]
    fn a_replaced_range_keeps_its_node_side_offset_and_row_in_four_words_and_refuses_a_slot() {
        use crate::types::NodeId;
        for (node, side) in [(NodeId::record(40), TriviaSide::Leading), (NodeId::leaf(40, 3, 2), TriviaSide::Trailing), (NodeId::record(40), TriviaSide::Inner)] {
            let entry = Replaced { node, side, offset: 17, row: CellWord(0x99 << 2) };
            assert_eq!(Replaced::of_words(entry.words()), Ok(entry));
        }
        let [at, key, offset, row] = Replaced { node: NodeId::record(40), side: TriviaSide::Leading, offset: 17, row: CellWord(0) }.words();
        assert!(Replaced::of_words([at, key | Replaced::SLOT, offset, row]).is_err(), "a slot, which no write replaces yet");
    }

    #[test]
    fn one_site_s_rows_read_alone_are_the_ones_the_whole_read_holds_for_it() {
        let mut arena = Arena::new();
        let sites = (0..40).flat_map(|item| [(RowFields::site_key(3, item, 0), CellWord((100 + item) << 2)), (RowFields::site_key(3, item, 1), CellWord((200 + item) << 2))]).collect();
        let rows = RowFields { leading: Some(CellWord(8 << 2)), sites, ..RowFields::default() };
        let at = arena.push(&rows.words().expect("its words")).expect("room");
        let whole = RowFields::read(&arena, at).expect("read").expect("its rows");
        for item in [0, 17, 39] {
            let alone = RowFields::read_site(&arena, at, 3, item).expect("read").expect("its rows");
            assert_eq!(alone.leading, whole.leading);
            assert_eq!(alone.sites, whole.sites.iter().copied().filter(|&(key, _)| RowFields::site_of(key).1 == item).collect::<Vec<_>>());
        }
        assert_eq!(RowFields::read_site(&arena, at, 3, 40).expect("read").expect("its rows").sites, Vec::new(), "an item past the rows kept has none");
        assert_eq!(RowFields::read_site(&arena, at, 2, 0).expect("read").expect("its rows").sites, Vec::new(), "a slot no row is kept at has none");
    }

    #[test]
    fn a_side_record_of_rows_reads_as_its_rows_over_the_fields_of_the_side_record_under_it() {
        let mut arena = Arena::new();
        let under = full().write(&mut |words| arena.push(words)).expect("room");
        let rows = RowFields { next: Some(under), leading: Some(CellWord(8 << 2)), inner: Some(CellWord(0)), sites: vec![(RowFields::site_key(2, 0, 0), CellWord(9 << 2)), (RowFields::site_key(2, 0, 1), CellWord(10 << 2))], ..RowFields::default() };
        let at = arena.push(&rows.words().expect("its words")).expect("room");
        assert_eq!(SideRecord::read(&arena, at), Ok(SideRecord { rows: rows.clone(), ..SideRecord::read(&arena, under).expect("the side record under it") }));
        let (facts, run) = SideRecord::read_facts(&arena, at).expect("its facts");
        assert_eq!(run, SideRecord::read_facts(&arena, under).expect("its facts").1, "its run lies where the side record under it holds it");
        assert_eq!(facts.rows, rows);
        assert_eq!(RowFields::read(&arena, under), Ok(None), "a side record of other fields holds no rows");
        let alone = RowFields { trailing: Some(CellWord(0)), ..RowFields::default() };
        let at = arena.push(&alone.words().expect("its words")).expect("room");
        assert_eq!(SideRecord::read(&arena, at), Ok(SideRecord { rows: alone, ..SideRecord::default() }), "a side record of rows naming none stands alone");
    }

    #[test]
    fn a_side_record_of_rows_beside_other_fields_over_another_or_out_of_key_order_is_refused() {
        let mut arena = Arena::new();
        let under = arena.push(&[mask::SEPARATOR_KIND, 7]).expect("room");
        let rows = arena.push(&RowFields { next: Some(under), leading: Some(CellWord(0)), ..RowFields::default() }.words().expect("its words")).expect("room");
        for words in [vec![mask::LEADING | mask::SEPARATOR_KIND, 0, 7], vec![mask::NEXT, rows.0], vec![mask::NEXT, 0], vec![mask::LEADING, 1], vec![mask::SITES, 2, 4, 0, 2, 0], vec![mask::SITES, 0]] {
            let at = arena.push(&words).expect("room");
            assert!(matches!(SideRecord::read(&arena, at), Err(ArenaError::Malformed { .. })), "{words:?}");
        }
        assert!(RowFields { sites: vec![(4, CellWord(0)), (2, CellWord(0))], ..RowFields::default() }.words().is_err(), "sites out of key order");
        assert!(RowFields::default().words().is_err(), "a side record of rows that holds nothing");
        assert!(SideRecord { rows: RowFields { leading: Some(CellWord(0)), ..RowFields::default() }, ..SideRecord::default() }.write(&mut |words| arena.push(words)).is_err(), "rows are a side record of their own");
    }

    #[test]
    fn a_side_record_written_in_place_holds_the_words_a_placed_one_does() {
        let (mut placed, mut in_place) = (Arena::new(), Arena::new());
        let record = full();
        let at = record.write(&mut |words| placed.push(words)).expect("room");
        assert_eq!(record.write_in(&mut in_place), Ok(at), "the record at the same words");
        assert_eq!(in_place.chunk(0), placed.chunk(0));
        assert_eq!(SideRecord::default().write_in(&mut in_place), Ok(Address::NONE));
    }

    #[test]
    fn a_read_of_its_facts_leaves_the_lists_where_they_lie() {
        let mut arena = Arena::new();
        let record = full();
        let at = record.write(&mut |words| arena.push(words)).expect("room");
        let (facts, run) = SideRecord::read_facts(&arena, at).expect("its facts");
        let entries = record.run.clone();
        assert_eq!(facts, SideRecord { slots: Vec::new(), run: Vec::new(), spans: Vec::new(), positions: Vec::new(), ..record });
        let run = run.expect("a run");
        assert_eq!(run.in_place(&arena).and_then(Iterator::collect), Ok(entries));
        assert_eq!(SideRecord::read_facts(&arena, Address::NONE), Ok((SideRecord::default(), None)));
    }

    fn facts_of(record: &SideRecord, run: Option<RunAt>) -> SideFacts {
        SideFacts { at: record.at, keeps_text: record.keeps_text, table: record.table, source: record.source, read: record.read, delimiter: record.delimiter, parent: record.parent, node: record.node, held_by_error: record.held_by_error, depth: record.depth, run, at_site: record.at_site }
    }

    #[test]
    fn each_field_before_the_slots_lies_where_a_whole_read_finds_it() {
        let mut arena = Arena::new();
        let record = SideRecord { keeps_text: false, table: Some(Address(501)), ..full() };
        let at = record.write(&mut |words| arena.push(words)).expect("room");
        let edges = record.edges.expect("edges");
        let firsts = [
            record.replaced.expect("a list").0,
            {
                let mut span = [0; 3];
                record.at.expect("a span").write(&mut span);
                span[0]
            },
            edge_word(edges.before),
            record.span.expect("a span").start.row,
            record.table.expect("a table").0,
            record.source.expect("a source"),
            record.read.expect("a read").0,
            u32::from(record.delimiter.expect("a delimiter").0),
            u32::from(record.separator_kind.expect("a separator").0),
            record.flanks.word(),
        ];
        for (&(bit, _), first) in BEFORE_SLOTS.iter().zip(firsts) {
            assert_eq!(SideFacts::fixed_field::<1>(&arena, at, bit), Ok(Some([first])), "field {bit:#x}");
        }
    }

    #[test]
    fn a_side_record_s_facts_read_alone_are_the_ones_its_whole_read_finds() {
        let mut arena = Arena::new();
        let record = full();
        let under = record.write(&mut |words| arena.push(words)).expect("room");
        let (whole, run) = SideRecord::read_facts(&arena, under).expect("its facts");
        assert_eq!(SideFacts::read(&arena, under), Ok(facts_of(&whole, run)));
        let rows = RowFields { next: Some(under), leading: Some(CellWord(8 << 2)), sites: vec![(RowFields::site_key(2, 0, 0), CellWord(9 << 2))], ..RowFields::default() };
        let over = arena.push(&rows.words().expect("its words")).expect("room");
        assert_eq!(SideFacts::read(&arena, over), Ok(facts_of(&whole, run)), "a side record of rows reads as the side record under it");
        for at in [under, over] {
            assert_eq!(SideFacts::source_at(&arena, at), Ok(whole.source));
            assert_eq!(SideFacts::read_at(&arena, at), Ok(whole.read));
            assert_eq!(SideFacts::text_at(&arena, at), Ok(whole.at.map(|span| (span, whole.keeps_text))));
        }
        let bare = SideRecord { source: Some(9), depth: 4, ..SideRecord::default() }.write(&mut |words| arena.push(words)).expect("room");
        assert_eq!((SideFacts::source_at(&arena, bare), SideFacts::text_at(&arena, bare)), (Ok(Some(9)), Ok(None)), "a field the mask does not hold reads as none");
        let opaque = SideRecord { at: whole.at, keeps_text: true, opaque_token: true, ..SideRecord::default() };
        let marked = opaque.write(&mut |words| arena.push(words)).expect("room");
        let with_rows = arena.push(&RowFields { next: Some(marked), ..rows }.words().expect("its words")).expect("room");
        assert_eq!(SideRecord::read(&arena, marked), Ok(opaque));
        assert_eq!([marked, with_rows, under, over, Address::NONE].map(|at| SideFacts::opaque_at(&arena, at)), [true, true, false, false, false].map(Ok), "an opaque token's mark reads from under its rows too");
        let alone = arena.push(&RowFields { trailing: Some(CellWord(0)), ..RowFields::default() }.words().expect("its words")).expect("room");
        assert_eq!(SideFacts::read(&arena, alone), Ok(SideFacts::default()), "a side record of rows naming none holds no facts");
        assert_eq!(SideFacts::read(&arena, Address::NONE), Ok(SideFacts::default()));
        for words in [vec![mask::NODE, packed::RECORD], vec![mask::AT, 1 << 16 | 4, 12, 3], vec![mask::PARENT, 0], vec![mask::DEPTH, 0], vec![mask::LEADING | mask::SOURCE, 0, 3], vec![mask::NEXT, 0], vec![mask::READ, 0], vec![1 << 31]] {
            let at = arena.push(&words).expect("room");
            assert!(matches!(SideFacts::read(&arena, at), Err(ArenaError::Malformed { .. })), "{words:?}");
            assert_eq!(SideFacts::read(&arena, at).is_err(), SideRecord::read_facts(&arena, at).is_err(), "{words:?}: both reads refuse it");
        }
    }

    #[test]
    fn a_side_record_ending_at_the_packed_word_boundary_reads_back() {
        let mut arena = Arena::new();
        arena.alloc(crate::arena::CHUNK_WORDS).expect("a full chunk");
        arena.alloc(crate::arena::CHUNK_WORDS - 2).expect("leave two words");
        let record = SideRecord { separator_kind: Some(KindId(7)), ..SideRecord::default() };
        let at = record.write(&mut |words| arena.push(words)).expect("room");
        assert_eq!(at.word(), crate::arena::CHUNK_WORDS - 2);
        assert_eq!(SideRecord::read(&arena, at), Ok(record));
    }

    #[test]
    fn each_field_alone_reads_back_as_written() {
        let whole = full();
        let alone = [
            SideRecord { at: whole.at, ..SideRecord::default() },
            SideRecord { edges: whole.edges, ..SideRecord::default() },
            SideRecord { edges: Some(Edges::NONE), ..SideRecord::default() },
            SideRecord { span: whole.span, ..SideRecord::default() },
            SideRecord { changed: ChangedEdges { leading: false, trailing: true }, ..SideRecord::default() },
            SideRecord { delimiter: whole.delimiter, ..SideRecord::default() },
            SideRecord { delimiter: Some(Delimiter::NONE), ..SideRecord::default() },
            SideRecord { delimiter: Some(Delimiter::TRAILING_IF_BROKEN), ..SideRecord::default() },
            SideRecord { separator_kind: whole.separator_kind, ..SideRecord::default() },
            SideRecord { trailing_choice: Some(true), ..SideRecord::default() },
            SideRecord { trailing_choice: Some(false), ..SideRecord::default() },
            SideRecord { flanks: whole.flanks, ..SideRecord::default() },
            SideRecord { slots: whole.slots, ..SideRecord::default() },
            SideRecord { parent: whole.parent, ..SideRecord::default() },
            SideRecord { held_by_error: true, ..SideRecord::default() },
            SideRecord { node: whole.node, ..SideRecord::default() },
            SideRecord { node: Some(plain(0)), ..SideRecord::default() },
            SideRecord { source: whole.source, ..SideRecord::default() },
            SideRecord { read: whole.read, ..SideRecord::default() },
            SideRecord { depth: 3, ..SideRecord::default() },
            SideRecord { run: whole.run, ..SideRecord::default() },
            SideRecord { positions: whole.positions, ..SideRecord::default() },
            SideRecord { spans: whole.spans, ..SideRecord::default() },
            SideRecord { spans_and_positions: whole.spans_and_positions, ..SideRecord::default() },
            SideRecord::of_read(Address(12)),
        ];
        let mut arena = Arena::new();
        for record in alone {
            let at = record.write(&mut |words| arena.push(words)).expect("room");
            assert_ne!(at, Address::NONE);
            assert_eq!(SideRecord::read(&arena, at), Ok(SideRecord { spans: Vec::new(), positions: Vec::new(), ..record.clone() }));
            assert_eq!(SideRecord::spans_at(&arena, at), Ok(record.spans));
            assert_eq!(SideRecord::positions_at(&arena, at), Ok(record.positions));
        }
    }

    #[test]
    fn only_positions_at_reads_every_position_and_refuses_them_out_of_order() {
        let mut arena = Arena::new();
        for words in [vec![mask::POSITIONS, 2, 4, 0, 1, 4, 2, 3], vec![mask::POSITIONS, 2, 9, 0, 1, 3, 2, 3], vec![mask::POSITIONS, 1, 9, 4, 3], vec![mask::POSITIONS, 1, 0, 0, 1]] {
            let at = arena.push(&words).expect("room");
            assert_eq!(SideRecord::read(&arena, at), Ok(SideRecord::default()), "{words:?}: a read steps over the positions");
            assert!(SideRecord::positions_at(&arena, at).is_err(), "{words:?}");
        }
        for words in [vec![mask::POSITIONS, 0], vec![mask::POSITIONS, 3], vec![mask::POSITIONS, u32::MAX]] {
            let at = arena.push(&words).expect("room");
            assert!(SideRecord::positions_at(&arena, at).is_err(), "{words:?}: a count of none, or past the record's words");
        }
    }

    #[test]
    fn the_shared_fixture_s_side_records_are_written_as_it_holds_them() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!("cell-forms.json")).expect("the fixture parses");
        let words_of = |n: usize| -> Vec<u32> {
            fixture["sides"][n]["words"].as_array().expect("words").iter().map(|word| u32::try_from(word.as_u64().expect("a word")).expect("a word")).collect()
        };
        let every = SideRecord {
            at: Some(TextRef::Slice { kind: KindId::BLANK, entry: Address(12), offset: 3, len: 5 }),
            edges: Some(Edges { before: None, after: Some(EdgeArm { arm: KindId(31), strength: None }) }),
            span: Some(PointSpan { start: Point { row: 1, column: 2 }, end: Point { row: 3, column: 0 } }),
            delimiter: Some(Delimiter::TRAILING),
            ..SideRecord::default()
        };
        let span = every.at;
        let parsed = SideRecord { at: span, read: Some(Address::new(3, 9).expect("an address")), delimiter: Some(Delimiter::TRAILING), ..SideRecord::default() };
        let kept = |start, end, inner, site| RunEntry::Row { facts: NodeFacts { named: true, ..plain(7) }, span: Span { start, end }, inner, site };
        let run = vec![kept(3, 5, 0, Some(CellSite { word: 2, item: 0 })), kept(5, 8, 1, Some(CellSite { word: 3, item: 1 })), kept(6, 7, 0, None)];
        let sited = SideRecord { at: span, run, at_site: Some(CellSite { word: 4, item: 0 }), ..SideRecord::default() };
        let extended = SideRecord { at: Some(TextRef::Slice { kind: KindId::BLANK, entry: Address(12), offset: 0, len: 70_000 }), read: Some(Address::new(3, 9).expect("an address")), ..SideRecord::default() };
        for (n, record) in [every, SideRecord { delimiter: Some(Delimiter::NONE), ..SideRecord::default() }, SideRecord { at: span, ..SideRecord::default() }, parsed, SideRecord::of_read(Address(3)), sited, extended].into_iter().enumerate() {
            let mut arena = Arena::new();
            let at = record.write(&mut |words| arena.push(words)).expect("room");
            let expected = words_of(n);
            let len = u32::try_from(expected.len()).expect("a length");
            assert_eq!(arena.words(at, len).expect("its words"), expected.as_slice(), "side {n}");
            assert_eq!(SideRecord::read(&arena, at), Ok(record), "side {n}");
            let side = &fixture["sides"][n];
            let facts = SideFacts::read(&arena, at).expect("its facts");
            for site in side["sites"].as_array().into_iter().flatten() {
                let number = |key: &str| u32::try_from(site[key].as_u64().expect("a number")).expect("a number");
                let found = facts.site_row(&arena, CellSite { word: number("word"), item: number("item") }, 0, || Ok((KindId(4), Span { start: 0, end: 4 }))).expect("its rows").0;
                assert_eq!(found.map(|(row, ..)| row.0), Some(number("row")), "side {n}: {site}");
            }
        }
    }

    #[test]
    fn no_word_of_a_read_s_spans_names_a_chunk() {
        let mut arena = Arena::new();
        let root = Address::new(2, 0).expect("an address");
        let record = SideRecord { spans: vec![root..Address(root.0 + 105)], ..SideRecord::default() };
        let at = record.write(&mut |words| arena.push(words)).expect("room");
        let words = arena.words(at, 4).expect("its words");
        assert_eq!(words[1], 1, "one span");
        assert!(words[2..].iter().all(|&word| Address(word).chunk() >= crate::arena::MAX_BUILT_CHUNKS), "{words:?}: a span's address word names no record a header could be read at");
        assert_eq!(SideRecord::spans_at(&arena, at), Ok(record.spans));
    }

    #[test]
    fn the_spans_after_a_run_wider_than_a_chunk_read_back() {
        let record = SideRecord {
            run: (1..=crate::arena::CHUNK_WORDS).map(|word| RunEntry::Record { at: Address(word) }).collect(),
            spans: vec![Address(5)..Address(40)],
            ..SideRecord::default()
        };
        let mut arena = Arena::new();
        let at = record.write(&mut |words| arena.push(words)).expect("room");
        assert_eq!(SideRecord::read(&arena, at), Ok(SideRecord { spans: Vec::new(), positions: Vec::new(), ..record.clone() }));
        assert_eq!(SideRecord::spans_at(&arena, at), Ok(record.spans));
    }

    #[test]
    fn only_spans_at_reads_a_span_and_refuses_a_malformed_one() {
        let mut arena = Arena::new();
        for words in [vec![mask::SPANS, 1, 5, 9], vec![mask::SPANS, 1, SPAN_WORD | 9, 4], vec![mask::SPANS, 1, SPAN_WORD | 9, SPAN_WORD | 4], vec![mask::SPANS, 1, SPAN_WORD | 9, SPAN_WORD | 9]] {
            let at = arena.push(&words).expect("room");
            assert_eq!(SideRecord::read(&arena, at), Ok(SideRecord::default()), "{words:?}: a read steps over the spans");
            assert!(SideRecord::read_facts(&arena, at).is_ok(), "{words:?}");
            assert!(SideRecord::read_facts(&arena, at).is_ok(), "{words:?}");
            assert!(SideRecord::spans_at(&arena, at).is_err(), "{words:?}");
            assert!(SideRecord::spans_hold(&arena, at, Address(1)).is_err(), "{words:?}");
        }
    }

    #[test]
    fn a_span_count_past_the_record_s_words_is_refused_by_every_read() {
        let mut arena = Arena::new();
        for words in [vec![mask::SPANS, 2, SPAN_WORD | 1, SPAN_WORD | 2], vec![mask::SPANS, 1_000], vec![mask::SPANS, u32::MAX]] {
            let at = arena.push(&words).expect("room");
            assert!(SideRecord::read(&arena, at).is_err(), "{words:?}");
            assert!(SideRecord::read_facts(&arena, at).is_err(), "{words:?}");
            assert!(SideRecord::read_facts(&arena, at).is_err(), "{words:?}");
            assert!(SideRecord::spans_at(&arena, at).is_err(), "{words:?}");
            assert!(SideRecord::spans_hold(&arena, at, Address(1)).is_err(), "{words:?}");
        }
    }

    #[test]
    fn an_empty_side_record_is_no_record() {
        let mut arena = Arena::new();
        assert_eq!(SideRecord::default().write(&mut |words| arena.push(words)), Ok(Address::NONE));
        assert_eq!(SideRecord::read(&arena, Address::NONE), Ok(SideRecord::default()));
    }

    /// Hands `check` each side record no writer writes, one for each
    /// refusal a read makes, with the words it was pushed as, as soon as it
    /// is pushed, so a record its words cut short has no words after it.
    fn each_refused(arena: &mut Arena, mut check: impl FnMut(&Arena, &[u32], Address)) {
        let under = arena.push(&[mask::SEPARATOR_KIND, 7]).expect("room");
        let rows = arena.push(&RowFields { next: Some(under), leading: Some(CellWord(0)), ..RowFields::default() }.words().expect("its words")).expect("room");
        for words in [
            vec![0],
            vec![1 << 3],
            vec![1 << 11],
            vec![1 << 25],
            vec![mask::FLANKS, 0],
            vec![mask::FLANKS, 3],
            vec![mask::FLANKS, 1 << 16],
            vec![mask::AT],
            vec![mask::AT, 9, 12],
            vec![mask::AT, 0xFFFF, 12],
            vec![mask::AT, 1 << 16 | 9, 12, 0],
            vec![mask::AT, 9, 0, 0],
            vec![mask::AT, 0xFFFE, 12, 0, 5],
            vec![mask::AT, 0xFFFE, 12, u32::MAX, 70_000],
            vec![mask::EDGES, 5, 0],
            vec![mask::EDGES, EDGE_SET | 9 << 16, 0],
            vec![mask::DELIMITER, 8],
            vec![mask::DELIMITER],
            vec![mask::TRAILING_CHOICE_VALUE],
            vec![mask::KEEPS_TEXT],
            vec![mask::KEEPS_TEXT | mask::DELIMITER, 1],
            vec![mask::OPAQUE_TOKEN | mask::AT, 9, 12],
            vec![mask::TABLE, 501],
            vec![mask::TABLE | mask::AT | mask::KEEPS_TEXT, 9, 12, 501],
            vec![mask::TABLE | mask::AT, 9, 12, 0],
            vec![mask::OPAQUE_TOKEN | mask::KEEPS_TEXT, 9, 12],
            vec![mask::OPAQUE_TOKEN | mask::KEEPS_TEXT | mask::AT | mask::AT_SITE, 9, 12, 2 << 7],
            vec![mask::TRAILING_CHOICE_VALUE | mask::SEPARATOR_KIND, 7],
            vec![mask::LEADING | mask::TRAILING_CHOICE, 0],
            vec![mask::SEPARATOR_KIND, 70_000],
            vec![mask::SLOTS, u32::MAX],
            vec![mask::SLOTS, 1, 2, 70_002, 0, 0, 0, 0],
            vec![mask::SLOTS, 1, 2, 0, 0, 0, 0, 70_002],
            vec![mask::PARENT, 0],
            vec![mask::NODE, packed::RECORD],
            vec![mask::NODE, packed::ALIASED, 70_000],
            vec![mask::DEPTH, 0],
            vec![mask::RUN, 0],
            vec![mask::RUN, 2, packed::RECORD, 0],
            vec![mask::SPANS],
            vec![mask::SPANS, 0],
            vec![mask::POSITIONS, 1_000],
            vec![mask::LEADING | mask::SEPARATOR_KIND, 0, 7],
            vec![mask::NEXT, rows.0],
            vec![mask::NEXT, 0],
            vec![mask::LEADING, 1],
            vec![mask::SITES, 0],
            vec![mask::SITES, 1, 2, 1],
            vec![mask::SITES, 2, 4, 0, 2, 0],
        ] {
            let at = arena.push(&words).expect("room");
            check(arena, &words, at);
        }
    }

    #[test]
    fn a_side_record_no_writer_writes_is_refused() {
        let mut arena = Arena::new();
        each_refused(&mut arena, |arena, words, at| assert!(SideRecord::read(arena, at).is_err(), "{words:?}"));
        assert!(SideRecord::read(&arena, Address::new(40, 0).expect("in range")).is_err());
    }

    #[test]
    fn a_read_over_a_side_record_it_read_before_answers_what_a_fresh_read_does() {
        let mut arena = Arena::new();
        let record = full();
        let whole = record.write(&mut |words| arena.push(words)).expect("room");
        let rows = RowFields { next: Some(whole), leading: Some(CellWord(0)), sites: vec![(2, CellWord(0)), (4, CellWord(0))], ..RowFields::default() };
        let over = arena.push(&rows.words().expect("its words")).expect("room");
        let alone = arena.push(&RowFields { trailing: Some(CellWord(0)), ..RowFields::default() }.words().expect("its words")).expect("room");
        let mut read = SideRecord::default();
        each_refused(&mut arena, |arena, words, at| {
            read.read_over(arena, over).expect("a side record of rows over a whole one");
            assert_eq!(read.read_over(arena, at), SideRecord::read(arena, at).map(drop), "{words:?}");
            assert!(read.read_over(arena, at).is_err(), "{words:?}");
        });
        for at in [whole, over, alone, Address::NONE, whole, alone, over] {
            assert_eq!(read.read_over(&arena, at), Ok(()));
            assert_eq!(Ok(read.clone()), SideRecord::read(&arena, at), "the record at {at:?}");
        }
    }

    #[test]
    fn every_strength_reads_back() {
        for code in 0..=4 {
            let strength = SeamStrength::from_code(code).expect("a strength");
            let edge = Some(EdgeArm { arm: KindId(3), strength: Some(strength) });
            assert_eq!(read_edge(edge_word(edge)), Ok(edge));
        }
        assert_eq!(SeamStrength::from_code(6), None);
    }
}

