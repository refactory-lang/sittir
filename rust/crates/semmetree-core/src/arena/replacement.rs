//! The replacement table of a result: the ranges of its changed records' base
//! slices (`SideRecord::table`) that edits replaced, each with what fills it.
//! One table serves every changed record of the result, and each of their side
//! records holds one count of it.
//!
//! JavaScript keeps the ranges and writes both of its entries: the table's
//! own, the address of its rows and a word left 0, and the rows', a count and
//! then `ROW_WORDS` words for each. It writes the rows of what edits changed
//! before the next render reads them. Until they are first written the table
//! names none, and a render refuses it (`ArenaError::Malformed`).
//!
//! A row names the record it is a row of, and lies in that record's slice or,
//! for one of the record's own sides, beside it. The rows of one record lie
//! together, in the order of their keys. So two records that cover the same
//! bytes, a parent and its only child or a node moved within its result and
//! what took its place, each find their own.

use super::side::malformed;
use super::site::CellSite;
use super::{Address, ArenaError, ArenaRead};
use crate::layout::ReplacedPart;
use crate::types::{NodeId, Span};

/// The words of a table's entry: its rows' address, and a word left 0, since
/// an entry takes two (`ENTRY_MIN_WORDS`).
pub const TABLE_WORDS: u32 = 2;

/// The words of a row: the record it is a row of, where its range starts and
/// ends, and its key (`Row::key`).
pub const ROW_WORDS: u32 = 4;

/// The bits of a row's key that hold its part, by the part's code
/// (`ReplacedPart::CODES`), below its item.
pub const PART_BITS: u32 = 3;

/// A range of the base slice of the record `holder`, and what fills it: the
/// part `part` of the value at `site` of that record, or of the record itself,
/// one of its own sides, a stretch of one farther from it than a token of its
/// holder (`ReplacedPart::Kept`) or, for `ReplacedPart::Node`, all it writes
/// anew. A
/// side that stands where none stood fills an empty range.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Row {
    pub holder: Address,
    pub span: Span,
    pub site: Option<CellSite>,
    pub part: ReplacedPart,
}

impl Row {
    /// The key of its site and part: the slot's stamped word above the item
    /// above the part, so the rows of one slot are in the order of their
    /// items. Word 0, where a record has its header, is the record itself.
    #[must_use]
    pub fn key(&self) -> u32 {
        let CellSite { word, item } = self.site.unwrap_or(CellSite { word: 0, item: 0 });
        let part = ReplacedPart::CODES.iter().position(|&part| part == self.part).map_or(0, crate::types::narrow);
        ((word << NodeId::ITEM_BITS) | item) << PART_BITS | part
    }

    fn read([holder, start, end, key]: [u32; ROW_WORDS as usize]) -> Result<Self, ArenaError> {
        let part = *ReplacedPart::CODES.get((key & ((1 << PART_BITS) - 1)) as usize).ok_or(malformed("replaced row", key))?;
        let site = key >> PART_BITS;
        let (word, item) = (site >> NodeId::ITEM_BITS, site & ((1 << NodeId::ITEM_BITS) - 1));
        if start > end || word >= NodeId::SITE_WORDS || (word == 0 && (item != 0 || !matches!(part, ReplacedPart::Leading | ReplacedPart::Node | ReplacedPart::Trailing | ReplacedPart::Kept))) {
            return Err(malformed("replaced row", key));
        }
        Ok(Self { holder: Address(holder), span: Span { start, end }, site: (word != 0).then_some(CellSite { word, item }), part })
    }
}

/// The rows of the record at `holder` in the table at `table`, in the order of
/// their keys: found by one search of the table and none of its other rows.
///
/// # Errors
///
/// `ArenaError::Malformed` for a table whose rows are not written, and for a
/// row no writer writes; `ArenaError::OutOfBounds` for words past what the
/// arena wrote.
pub fn rows_of(arena: &dyn ArenaRead, table: Address, holder: Address) -> Result<impl Iterator<Item = Result<Row, ArenaError>> + '_, ArenaError> {
    let at = rows_at(arena, table)?.ok_or(malformed("replacement table without its rows", table.0))?;
    let count = arena.word(at)?;
    let len = count.checked_mul(ROW_WORDS).and_then(|words| words.checked_add(1)).ok_or(malformed("replaced row count", count))?;
    let rows = arena.words(at, len)?[1..].as_chunks::<{ ROW_WORDS as usize }>().0;
    let from = rows.partition_point(|&[of, ..]| of < holder.0);
    let own = rows[from..].partition_point(|&[of, ..]| of == holder.0);
    Ok(rows[from..from + own].iter().map(|&row| Row::read(row)))
}

/// The entry of the rows of the table at `table`; none until they are
/// written.
pub(super) fn rows_at(arena: &dyn ArenaRead, table: Address) -> Result<Option<Address>, ArenaError> {
    let rows = Address(arena.word(table)?);
    Ok((rows != Address::NONE).then_some(rows))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::Arena;

    fn row(holder: u32, site: Option<(u32, u32)>, part: ReplacedPart, start: u32, end: u32) -> Row {
        Row { holder: Address(holder), span: Span { start, end }, site: site.map(|(word, item)| CellSite { word, item }), part }
    }

    /// A table of `rows`, as JavaScript writes one: by record and key.
    fn table(arena: &mut Arena, rows: &[Row]) -> Address {
        let mut sorted = rows.to_vec();
        sorted.sort_by_key(|row| (row.holder.0, row.key()));
        let count = u32::try_from(rows.len()).expect("a count");
        let words: Vec<u32> = [count].into_iter().chain(sorted.iter().flat_map(|row| [row.holder.0, row.span.start, row.span.end, row.key()])).collect();
        let at = arena.push(&words).expect("the rows");
        arena.push(&[at.0, 0]).expect("the table")
    }

    fn read(arena: &Arena, table: Address, holder: u32) -> Result<Vec<Row>, ArenaError> {
        rows_of(arena, table, Address(holder))?.collect()
    }

    #[test]
    fn a_record_finds_its_own_rows_among_those_of_the_records_that_share_its_bytes() {
        let mut arena = Arena::new();
        let parent = [row(40, Some((3, 0)), ReplacedPart::All, 0, 4), row(40, None, ReplacedPart::Trailing, 4, 9)];
        let child = [row(24, None, ReplacedPart::Leading, 0, 0), row(24, Some((2, 1)), ReplacedPart::Node, 2, 3), row(24, Some((2, 7)), ReplacedPart::OtherKind, 3, 3)];
        let at = table(&mut arena, &[parent.as_slice(), &child].concat());
        assert_eq!(read(&arena, at, 24), Ok(child.to_vec()));
        assert_eq!(read(&arena, at, 40), Ok(vec![parent[1], parent[0]]), "the record's own sides come first");
        assert_eq!([12, 30, 41].map(|holder| read(&arena, at, holder)), [const { Ok(Vec::new()) }; 3]);
    }

    #[test]
    fn a_row_is_four_words_and_its_key_the_same_as_javascript_s() {
        let last = (NodeId::SITE_WORDS - 1, (1 << NodeId::ITEM_BITS) - 1);
        for (row, key) in [
            (row(24, None, ReplacedPart::Leading, 1, 3), 1),
            (row(24, None, ReplacedPart::Node, 3, 93), 2),
            (row(24, None, ReplacedPart::Kept, 0, 1), 6),
            (row(24, Some((3, 7)), ReplacedPart::All, 5, 9), (3 << NodeId::ITEM_BITS | 7) << 3),
            (row(24, Some((3, 7)), ReplacedPart::Trailing, 9, 9), (3 << NodeId::ITEM_BITS | 7) << 3 | 3),
            (row(24, Some(last), ReplacedPart::OtherKind, 60, 93), (last.0 << NodeId::ITEM_BITS | last.1) << 3 | 4),
            (row(24, Some((3, 2)), ReplacedPart::Added, 5, 9), (3 << NodeId::ITEM_BITS | 2) << 3 | 5),
            (row(24, Some((3, 4)), ReplacedPart::Kept, 9, 9), (3 << NodeId::ITEM_BITS | 4) << 3 | 6),
            (row(24, Some((3, 1)), ReplacedPart::Moved, 9, 12), (3 << NodeId::ITEM_BITS | 1) << 3 | 7),
        ] {
            assert_eq!(row.key(), key);
            assert_eq!(Row::read([24, row.span.start, row.span.end, key]), Ok(row));
        }
    }

    #[test]
    fn a_table_whose_rows_are_not_written_and_a_row_no_writer_writes_are_refused() {
        let mut arena = Arena::new();
        let unwritten = arena.push(&[0, 0]).expect("a table");
        assert_eq!(read(&arena, unwritten, 24), Err(malformed("replacement table without its rows", unwritten.0)));
        for [start, end, key] in [[5, 4, 1], [4, 5, 0], [4, 5, 4], [4, 5, 5], [4, 5, 7], [4, 5, 1 << 3 | 1]] {
            assert_eq!(Row::read([24, start, end, key]), Err(malformed("replaced row", key)), "{start} {end} {key}");
        }
    }
}
