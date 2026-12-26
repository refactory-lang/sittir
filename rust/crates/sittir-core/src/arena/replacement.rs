//! A replacement table: what a tree's records write in the place of
//! intervals of the bytes their base slices name. A table is its row count,
//! then for each row the start and the length of an interval and the address
//! of a target. Offsets and lengths count the UTF-8 bytes of the backing
//! entry that the base slices name. The rows are in the order of their
//! starts and disjoint. A target is two words, a tag and a payload, in an
//! entry of its own.
//!
//! One tree owns a table and its targets, each once; the side records that
//! project the table borrow its address. A published table is never written
//! again. A holder writes its base slice through the rows within it, so a
//! table serves every holder whose base slice holds each row whole or none
//! of it, but for a node inside the one a row stands for: a parent and its
//! only child can have the same bounds, and the words of a row don't tell
//! which of the two it stands for. The writer, who knows, gives such a node
//! no table.

use super::side::malformed;
use super::{Address, ArenaError, ArenaRead, RecordSpace};
use crate::types::{narrow, Span};

/// The words of a target: its tag and its payload.
pub const TARGET_WORDS: u32 = 2;

/// The words of a row: its start, its length and its target's address.
pub const ROW_WORDS: u32 = 3;

/// The tags of a target.
pub mod tag {
    /// The payload names a record of the table's tree. The target borrows
    /// it: no release goes through it.
    pub const RECORD: u32 = 0;
    /// The payload names a `TextRef` the target owns, or is 0 for a
    /// deletion, which owns nothing.
    pub const TEXT: u32 = 1;
}

/// What is written in the place of a row's interval.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Target {
    /// A record strictly below every holder that writes the row, with its
    /// sides.
    Record(Address),
    /// The complete bytes of a `TextRef` that only this target names.
    Text(Address),
    /// Nothing.
    Deleted,
}

impl Target {
    /// The target's words.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for address 0, which names no record, and
    /// which a reader takes for a deletion where a `TextRef` belongs.
    pub fn words(self) -> Result<[u32; TARGET_WORDS as usize], ArenaError> {
        Ok(match self {
            Target::Record(at) => [tag::RECORD, at.record()?.0],
            Target::Text(at) => [tag::TEXT, at.record()?.0],
            Target::Deleted => [tag::TEXT, 0],
        })
    }

    /// The target at `at`. What it names is not looked at: the record goes
    /// with its own holder, so a target may be released after it.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for words past what the arena wrote;
    /// `ArenaError::Malformed` for a tag no writer writes, and for a record
    /// at address 0.
    pub fn read(arena: &dyn ArenaRead, at: Address) -> Result<Target, ArenaError> {
        let words = arena.words(at.record()?, TARGET_WORDS)?;
        let named = Address(words[1]);
        match words[0] {
            tag::RECORD => named.record().map(Target::Record),
            tag::TEXT if named == Address::NONE => Ok(Target::Deleted),
            tag::TEXT => Ok(Target::Text(named)),
            unknown => Err(malformed("target tag", unknown)),
        }
    }

    /// The record or the `TextRef` it names.
    const fn named(self) -> Option<Address> {
        match self {
            Target::Record(at) | Target::Text(at) => Some(at),
            Target::Deleted => None,
        }
    }
}

/// The address of the `TextRef` a target owns, which is released with it:
/// none for a deletion, and none for a record, which its own holder owns.
#[must_use]
pub const fn owned_by_target(target: Target) -> Option<Address> {
    match target {
        Target::Text(at) => Some(at),
        Target::Record(_) | Target::Deleted => None,
    }
}

/// One row of a table: `len` bytes from `start`, and the address of the
/// target written in their place.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Row {
    pub start: u32,
    pub len: u32,
    pub target: Address,
}

impl Row {
    const fn of([start, len, target]: [u32; ROW_WORDS as usize]) -> Row {
        Row { start, len, target: Address(target) }
    }

    /// The interval the row replaces. `Table::read` refuses a row that ends
    /// past a `u32`; here such a row ends at the last one, past any text.
    #[must_use]
    pub const fn span(self) -> Span {
        Span { start: self.start, end: self.start.saturating_add(self.len) }
    }
}

/// A row that a slice holds only a part of: the slice can't be written
/// through the table.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Crossing(pub Row);

/// A part of what a slice writes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Piece {
    /// Bytes of the backing entry, as they are: at least one.
    Copied(Span),
    /// What the row's target writes.
    Target(Row),
}

/// Rows of a table as they lie in its arena: all of them, or those within a
/// slice.
#[derive(Debug, Clone, Copy)]
pub struct Table<'a> {
    rows: &'a [[u32; ROW_WORDS as usize]],
}

impl<'a> Table<'a> {
    /// The table at `at`, every row of it checked. Its targets are not read:
    /// `admit` looks at them before the table is published.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for rows past the chunk's written words;
    /// `ArenaError::Malformed` for a table of no rows, a row of no bytes, a
    /// row that ends past a `u32` or starts before the end of the one before
    /// it, and a target that is address 0, that two rows name or that lies in
    /// the table's own words.
    pub fn read(arena: &'a dyn ArenaRead, at: Address) -> Result<Table<'a>, ArenaError> {
        Table::published(arena, at)?.checked()?.lying_at(at)
    }

    /// The table at `at`, which was read and admitted before it was
    /// published: its rows are known to lie within the chunk, and none is
    /// looked at, so a holder's rows are found at the cost of its own slice,
    /// however many holders and rows share the table. Under
    /// `read-debug-checks` every row is checked again.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for rows past the chunk's written words, and
    /// `ArenaError::Malformed` for a count past what any chunk holds.
    pub fn published(arena: &'a dyn ArenaRead, at: Address) -> Result<Table<'a>, ArenaError> {
        let count = arena.word(at.record()?)?;
        let len = count.checked_mul(ROW_WORDS).and_then(|words| words.checked_add(1)).ok_or(malformed("table row count", count))?;
        let table = Table::of(arena.words(at, len)?);
        if crate::read::DEBUG_READ_CHECKS {
            return table.checked()?.lying_at(at);
        }
        Ok(table)
    }

    /// The table whose count and rows are `words`.
    fn of(words: &'a [u32]) -> Table<'a> {
        Table { rows: words[1..].as_chunks().0 }
    }

    /// This table, when a tree may hold its rows (`read`).
    fn checked(self) -> Result<Table<'a>, ArenaError> {
        if self.rows.is_empty() {
            return Err(malformed("table row count", 0));
        }
        let mut past = 0;
        for &[start, len, target] in self.rows {
            Address(target).record()?;
            if len == 0 {
                return Err(malformed("table row length", len));
            }
            if start < past {
                return Err(malformed("table row start", start));
            }
            past = start.checked_add(len).ok_or(malformed("table row length", len))?;
        }
        match named_twice(self.rows().map(|row| row.target).collect()) {
            Some(target) => Err(malformed("target of two table rows", target.0)),
            None => Ok(self),
        }
    }

    /// This table, which lies at `at`, when no target lies in its words: a
    /// target is an entry of its own, released beside the table. The count
    /// and the start of a table of one row, `[1, 0]`, would read as a
    /// deletion.
    fn lying_at(self, at: Address) -> Result<Table<'a>, ArenaError> {
        let words = at.word()..=at.word() + narrow(self.rows.len()) * ROW_WORDS;
        match self.rows().find(|row| row.target.chunk() == at.chunk() && words.contains(&row.target.word())) {
            Some(row) => Err(malformed("target in its own table", row.target.0)),
            None => Ok(self),
        }
    }

    /// The words of the table of `rows`.
    ///
    /// # Errors
    ///
    /// What `read` refuses, except a target in the table's own words, whose
    /// place is not known here, and `ArenaError::Full` for a count past a
    /// word.
    pub fn words(rows: &[Row]) -> Result<Vec<u32>, ArenaError> {
        let mut words = Vec::with_capacity(1 + rows.len() * ROW_WORDS as usize);
        words.push(u32::try_from(rows.len()).map_err(|_| ArenaError::Full)?);
        words.extend(rows.iter().flat_map(|row| [row.start, row.len, row.target.0]));
        Table::of(&words).checked()?;
        Ok(words)
    }

    /// The table of `rows` as one entry of `space`, at the address answered.
    ///
    /// # Errors
    ///
    /// What `words` refuses, what `space` refuses a chunk for, and
    /// `ArenaError::Malformed` for a target that lies where the table does.
    pub fn write_in(space: &mut dyn RecordSpace, rows: &[Row]) -> Result<Address, ArenaError> {
        let words = Table::words(rows)?;
        let at = space.push(&words)?;
        Table::of(&words).lying_at(at).map(|_| at)
    }

    /// Its rows, in order.
    pub fn rows(self) -> impl Iterator<Item = Row> + 'a {
        self.rows.iter().map(|&row| Row::of(row))
    }

    /// Refuses a table that its tree must not publish. `text` is the whole of
    /// the backing entry its rows lie in. `owns` tells whether an entry that
    /// the tree owns starts at an address; it is asked for each target and
    /// for what the target names. `below` tells whether a record lies
    /// strictly below every holder that projects the table and whose base
    /// slice holds the row: so no record of a target may be such a holder
    /// itself.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a row that starts or ends where the text
    /// can't be cut (`cuts`), an address the tree doesn't own, a record that
    /// is not below, and a record or `TextRef` that two targets name; and
    /// what reading a target, the header of its record or the bytes of its
    /// `TextRef` refuses.
    pub fn admit(self, arena: &dyn ArenaRead, text: &[u8], owns: impl Fn(Address) -> bool, below: impl Fn(Row, Address) -> bool) -> Result<(), ArenaError> {
        let mut named = Vec::with_capacity(self.rows.len());
        for row in self.rows() {
            let Span { start, end } = row.span();
            if let Some(at) = [start, end].into_iter().find(|&at| !cuts(text, at)) {
                return Err(malformed("table row bound", at));
            }
            let target = Target::read(arena, row.target)?;
            if let Some(at) = [Some(row.target), target.named()].into_iter().flatten().find(|&at| !owns(at)) {
                return Err(malformed("address another tree owns", at.0));
            }
            match target {
                Target::Record(at) => {
                    arena.header_kind(at)?;
                    if !below(row, at) {
                        return Err(malformed("target record not below its holder", at.0));
                    }
                }
                Target::Text(at) => {
                    arena.resolve_text(at)?;
                }
                Target::Deleted => {}
            }
            named.extend(target.named());
        }
        match named_twice(named) {
            Some(at) => Err(malformed("address two targets name", at.0)),
            None => Ok(()),
        }
    }

    /// The rows within `slice`, in order.
    ///
    /// # Errors
    ///
    /// The first row `slice` holds only a part of.
    pub fn within(self, slice: Span) -> Result<Table<'a>, Crossing> {
        let from = self.rows.partition_point(|&row| Row::of(row).span().end <= slice.start);
        let to = from + self.rows[from..].partition_point(|&[start, ..]| start < slice.end);
        let rows = &self.rows[from..to];
        let cut = |row: &Row| row.start < slice.start || row.span().end > slice.end;
        // Rows are disjoint: only the first can start before the slice, and only the last can end after it.
        match [rows.first(), rows.last()].into_iter().flatten().map(|&row| Row::of(row)).find(cut) {
            Some(row) => Err(Crossing(row)),
            None => Ok(Table { rows }),
        }
    }

    /// What `slice` writes, in order: the bytes between the rows within it,
    /// and each row's target. Whether the text can be cut where `slice`
    /// starts and ends is for the holder to ask (`cuts`): the table knows
    /// only its own rows' bounds.
    ///
    /// # Errors
    ///
    /// What `within` refuses.
    pub fn pieces(self, slice: Span) -> Result<impl Iterator<Item = Piece> + 'a, Crossing> {
        let within = self.within(slice)?;
        let rest = Span { start: within.rows.last().map_or(slice.start, |&row| Row::of(row).span().end), end: slice.end };
        let mut at = slice.start;
        let spliced = within.rows().flat_map(move |row| {
            let copied = Span { start: at, end: row.start };
            at = row.span().end;
            [Piece::Copied(copied), Piece::Target(row)]
        });
        Ok(spliced.chain([Piece::Copied(rest)]).filter(|piece| !matches!(piece, Piece::Copied(span) if span.start == span.end)))
    }

    /// Where `span` of the backing entry lies in what the table makes of the
    /// whole of it, `width` telling the bytes a target wrote: a row before
    /// `span` moves both its ends, a row within it its end alone. In what a
    /// slice writes on its own it is where the rows within that slice
    /// (`within`) put it, less the slice's start. `None` where `span` holds
    /// only a part of a row, or lies past a `u32`.
    pub fn translated(self, span: Span, width: impl Fn(Address) -> u32) -> Option<Span> {
        let growth = |row: Row| i64::from(width(row.target)) - i64::from(row.len);
        let within: i64 = self.within(span).ok()?.rows().map(&growth).sum();
        let before: i64 = self.rows().take_while(|row| row.span().end <= span.start).map(&growth).sum();
        let moved = |at: u32, by: i64| u32::try_from(i64::from(at) + by).ok();
        Some(Span { start: moved(span.start, before)?, end: moved(span.end, before + within)? })
    }
}

/// An address `named` holds twice, if it holds one.
fn named_twice(mut named: Vec<Address>) -> Option<Address> {
    named.sort_unstable();
    named.windows(2).find(|pair| pair[0] == pair[1]).map(|pair| pair[0])
}

/// Whether a row or a slice may start or end at byte `at` of `text`: within
/// `text`, inside no character, and not between the `\r` and the `\n` of a
/// line break.
#[must_use]
pub fn cuts(text: &[u8], at: u32) -> bool {
    let at = at as usize;
    crate::utf8::is_boundary(text, at) && !(text[..at].ends_with(b"\r") && text[at..].starts_with(b"\n"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::built_image::BuiltImage;
    use crate::arena::{header, Arena, TextRef, CHUNK_WORDS};
    use crate::record::HEADER_WORDS;
    use crate::types::KindId;
    use std::cell::RefCell;
    use std::collections::HashMap;

    const KIND: KindId = KindId(7);

    const fn span(start: u32, end: u32) -> Span {
        Span { start, end }
    }

    const fn row(start: u32, end: u32, target: u32) -> Row {
        Row { start, len: end - start, target: Address(target) }
    }

    /// `words` as an entry of `image`.
    fn placed(image: &mut BuiltImage, words: &[u32]) -> Address {
        BuiltImage::words(image, words)
    }

    fn record(image: &mut BuiltImage) -> Address {
        image.record(KIND, HEADER_WORDS, &[])
    }

    fn text_ref(image: &mut BuiltImage, text: &str) -> Address {
        let entry = image.entry(text);
        image.text_ref(&TextRef::Whole { kind: KindId::BLANK, entry })
    }

    fn target(image: &mut BuiltImage, target: Target) -> Address {
        placed(image, &target.words().expect("a target"))
    }

    /// The words of a table of `rows` that nothing has checked.
    fn unchecked(rows: &[Row]) -> Vec<u32> {
        let count = u32::try_from(rows.len()).expect("a count");
        [count].into_iter().chain(rows.iter().flat_map(|row| [row.start, row.len, row.target.0])).collect()
    }

    /// `count` rows of one to six bytes, sixteen apart.
    fn apart(count: u32) -> Vec<Row> {
        (0..count).map(|n| row(n * 16 + 4, n * 16 + 5 + n % 6, n * 2 + 2)).collect()
    }

    #[test]
    fn a_target_is_its_tag_and_what_it_names_and_a_deletion_names_nothing() {
        let mut image = BuiltImage::new();
        let [record, text] = [record(&mut image), text_ref(&mut image, "long")];
        for (target, words) in [(Target::Record(record), [0, record.0]), (Target::Text(text), [1, text.0]), (Target::Deleted, [1, 0])] {
            assert_eq!(target.words(), Ok(words));
            let at = placed(&mut image, &words);
            assert_eq!(Target::read(&image, at), Ok(target));
        }
    }

    #[test]
    fn a_target_naming_address_0_is_not_written() {
        for target in [Target::Record(Address::NONE), Target::Text(Address::NONE)] {
            assert_eq!(target.words(), Err(malformed("record address", 0)));
        }
    }

    #[test]
    fn a_target_no_writer_writes_is_refused() {
        let mut image = BuiltImage::new();
        for (words, refusal) in [([2, 8], malformed("target tag", 2)), ([tag::RECORD, 0], malformed("record address", 0))] {
            let at = placed(&mut image, &words);
            assert_eq!(Target::read(&image, at), Err(refusal));
        }
        let cut = placed(&mut image, &[tag::TEXT]);
        assert_eq!(Target::read(&image, cut), Err(ArenaError::OutOfBounds { chunk: cut.chunk(), word: cut.word(), len: 2 }));
        assert_eq!(Target::read(&image, Address::NONE), Err(malformed("record address", 0)));
    }

    #[test]
    fn a_target_is_read_whose_record_is_gone() {
        let mut image = BuiltImage::new();
        let gone = Address(u32::MAX);
        let at = placed(&mut image, &[tag::RECORD, gone.0]);
        assert!(image.header_kind(gone).is_err());
        assert_eq!(Target::read(&image, at).map(owned_by_target), Ok(None));
    }

    #[test]
    fn a_target_owns_its_text_ref_alone() {
        let at = Address(6);
        assert_eq!([Target::Text(at), Target::Record(at), Target::Deleted].map(owned_by_target), [Some(at), None, None]);
    }

    #[test]
    fn a_table_is_its_row_count_and_a_triple_for_each_row() {
        let mut arena = Arena::new();
        let [first, second] = [Target::Deleted; 2].map(|target| arena.push(&target.words().expect("a target")).expect("a place"));
        let rows = [row(3, 4, second.0), row(9, 14, first.0)];
        assert_eq!(Table::words(&rows), Ok(vec![2, 3, 1, second.0, 9, 5, first.0]));
        let at = Table::write_in(&mut arena, &rows).expect("a table");
        for table in [Table::read(&arena, at), Table::published(&arena, at)] {
            assert_eq!(table.expect("the table").rows().collect::<Vec<_>>(), rows);
        }
    }

    #[test]
    fn a_table_no_tree_holds_is_neither_written_nor_read() {
        let cases: [(&str, &[Row], ArenaError); 9] = [
            ("no rows", &[], malformed("table row count", 0)),
            ("a row of no bytes", &[row(2, 2, 8)], malformed("table row length", 0)),
            ("a row of no bytes after another", &[row(1, 2, 8), row(2, 2, 6)], malformed("table row length", 0)),
            ("a row that ends past a word", &[Row { start: 2, len: u32::MAX - 1, target: Address(8) }], malformed("table row length", u32::MAX - 1)),
            ("rows out of order", &[row(4, 5, 8), row(2, 3, 6)], malformed("table row start", 2)),
            ("rows that overlap", &[row(1, 4, 8), row(3, 5, 6)], malformed("table row start", 3)),
            ("two rows for one place", &[row(1, 4, 8), row(1, 4, 6)], malformed("table row start", 1)),
            ("one target in two rows, neither after the other", &[row(1, 2, 8), row(3, 4, 6), row(5, 6, 8)], malformed("target of two table rows", 8)),
            ("a target at address 0", &[row(1, 2, 0)], malformed("record address", 0)),
        ];
        for (name, rows, refusal) in cases {
            assert_eq!(Table::words(rows), Err(refusal.clone()), "{name}, written");
            let mut image = BuiltImage::new();
            let at = placed(&mut image, &unchecked(rows));
            assert_eq!(Table::read(&image, at).map(|table| table.rows().count()), Err(refusal), "{name}, read");
        }
    }

    #[test]
    fn a_table_that_ends_past_its_chunk_is_refused() {
        let words = unchecked(&[row(1, 2, 8), row(3, 4, 6)]);
        for (count, refusal) in [
            (3, ArenaError::OutOfBounds { chunk: 1, word: 0, len: 10 }),
            (u32::MAX / 3, malformed("table row count", u32::MAX / 3)),
            (u32::MAX, malformed("table row count", u32::MAX)),
        ] {
            let mut image = BuiltImage::new();
            let at = placed(&mut image, &[&[count], &words[1..]].concat());
            for table in [Table::read(&image, at), Table::published(&image, at)] {
                assert_eq!(table.map(|table| table.rows().count()), Err(refusal.clone()), "a count of {count} over two rows");
            }
        }
    }

    #[test]
    fn a_table_with_a_target_in_its_own_words_is_neither_written_nor_read() {
        let in_itself = |target: Address| malformed("target in its own table", target.0);
        // A target takes words 0 and 1, the table 2 to 5. Its count and the start of its row, `[1, 0]`, would read as a deletion.
        for (word, own) in [(0, false), (2, true), (3, true), (4, true), (5, true), (6, false)] {
            let mut image = BuiltImage::new();
            let named = BuiltImage::address(target(&mut image, Target::Deleted).chunk() as usize, word);
            let at = placed(&mut image, &unchecked(&[row(0, 2, named.0)]));
            assert_eq!((at.chunk(), at.word()), (named.chunk(), 2));
            assert_eq!(Table::read(&image, at).err(), own.then(|| in_itself(named)), "a target at word {word}");
        }

        let first = Arena::new().push(&[0]).expect("the first address an arena gives");
        assert_eq!(Table::write_in(&mut Arena::new(), &[row(0, 2, first.0)]), Err(in_itself(first)));

        // This table takes more words of chunk 1 than an address names, so the packed addresses of chunk 2 lie among its own.
        let mut rows = apart(6400);
        for (chunk, word, own) in [(1, CHUNK_WORDS as usize - 1, true), (2, 5, false)] {
            rows[0].target = BuiltImage::address(chunk, word);
            let mut arena = Arena::new();
            let at = arena.push(&unchecked(&rows)).expect("a chunk");
            assert_eq!(at, BuiltImage::address(1, 0));
            assert_eq!(Table::read(&arena, at).err(), own.then(|| in_itself(rows[0].target)), "a target in chunk {chunk}");
        }
    }

    #[test]
    fn a_published_table_is_opened_without_a_look_at_its_rows() {
        let mut image = BuiltImage::new();
        let at = placed(&mut image, &unchecked(&[row(4, 5, 8), row(2, 3, 6)]));
        assert!(Table::read(&image, at).is_err());
        assert_eq!(Table::published(&image, at).is_err(), crate::read::DEBUG_READ_CHECKS);
    }

    #[test]
    fn a_row_that_ends_past_a_word_is_never_taken_for_one_before_a_slice() {
        let past = Row { start: 4, len: u32::MAX - 1, target: Address(8) };
        let words = unchecked(&[past]);
        assert_eq!(Table::of(&words).within(span(5, 9)).map(|within| within.rows().count()), Err(Crossing(past)));
    }

    #[test]
    fn a_table_of_6400_rows_takes_a_chunk_of_its_own_and_is_read_whole() {
        let rows = apart(6400);
        let words = Table::words(&rows).expect("a table");
        assert_eq!((words.len() - 1) * size_of::<u32>(), 76_800);
        assert!(words.len() > CHUNK_WORDS as usize);
        let mut arena = Arena::new();
        let at = Table::write_in(&mut arena, &rows).expect("a chunk");
        assert_eq!((at.chunk(), at.word()), (1, 0));
        assert_eq!(Table::read(&arena, at).expect("the table").rows().collect::<Vec<_>>(), rows);
    }

    #[test]
    fn the_rows_within_a_slice_are_those_a_scan_of_every_row_finds() {
        for count in [0, 1, 8, 6400] {
            let rows = apart(count);
            let words = unchecked(&rows);
            let table = Table::of(&words);
            let end = count * 16;
            for start in [0, end / 2, end.saturating_sub(48)].into_iter().flat_map(|near| near..near + 56) {
                for len in [0, 1, 2, 3, 4, 5, 8, 12, 15, 16, 17, 20, 33, 40, 1000, 200_000] {
                    let slice = span(start, start + len);
                    let met = rows.iter().copied().filter(|row| row.span().end > slice.start && row.start < slice.end);
                    let cut = met.clone().find(|row| row.start < slice.start || row.span().end > slice.end);
                    let scanned = cut.map_or_else(|| Ok(met.collect::<Vec<_>>()), |row| Err(Crossing(row)));
                    assert_eq!(table.within(slice).map(|within| within.rows().collect::<Vec<_>>()), scanned, "{count} rows, {slice:?}");
                }
            }
        }
    }

    #[test]
    fn a_slice_is_the_bytes_between_its_rows_and_their_targets_in_order() {
        let rows = [row(1, 3, 8), row(3, 4, 6), row(6, 8, 4)];
        let words = Table::words(&rows).expect("a table");
        let pieces = |start, end| Table::of(&words).pieces(span(start, end)).map(Iterator::collect::<Vec<_>>);
        let [first, second, third] = rows.map(Piece::Target);
        assert_eq!(pieces(0, 9), Ok(vec![Piece::Copied(span(0, 1)), first, second, Piece::Copied(span(4, 6)), third, Piece::Copied(span(8, 9))]));
        assert_eq!(pieces(1, 4), Ok(vec![first, second]), "no copied piece is empty");
        assert_eq!(pieces(4, 6), Ok(vec![Piece::Copied(span(4, 6))]), "no row is within it");
        assert_eq!(pieces(5, 5), Ok(vec![]), "an empty slice writes nothing");
        assert_eq!(pieces(2, 9), Err(Crossing(rows[0])));
        assert_eq!(pieces(0, 7), Err(Crossing(rows[2])));
    }

    #[test]
    fn a_span_starts_after_the_rows_before_it_and_ends_after_those_within_it_too() {
        let words = Table::words(&[row(1, 3, 8), row(6, 8, 4)]).expect("a table");
        let translated = |start, end, width: u32| Table::of(&words).translated(span(start, end), |target| if target == Address(8) { 7 } else { width });
        assert_eq!(translated(0, 1, 0), Some(span(0, 1)));
        assert_eq!(translated(0, 9, 0), Some(span(0, 12)), "five bytes more, then two fewer");
        assert_eq!(translated(3, 6, 0), Some(span(8, 11)));
        assert_eq!(translated(6, 8, 0), Some(span(11, 11)), "a deletion leaves an empty place");
        assert_eq!(translated(8, 9, 0), Some(span(11, 12)));
        assert_eq!(translated(2, 9, 0), None, "it holds a part of a row");
        assert_eq!(translated(0, 9, u32::MAX), None, "it ends past a word");
        assert_eq!(translated(8, 9, u32::MAX), None, "it starts past a word");
        assert_eq!(translated(3, 6, u32::MAX), Some(span(8, 11)), "a row after it moves nothing");
    }

    #[test]
    fn a_cut_splits_no_character_and_no_line_break_and_lies_within_the_text() {
        let permitted = |text: &str| (0..=u32::try_from(text.len()).expect("a length") + 1).filter(|&at| cuts(text.as_bytes(), at)).collect::<Vec<_>>();
        assert_eq!(permitted("東x"), [0, 3, 4]);
        assert_eq!(permitted("x\r\ny"), [0, 1, 3, 4]);
        assert_eq!(permitted("\r\r\n\n\r"), [0, 1, 3, 4, 5]);
        assert_eq!(permitted(""), [0]);
    }

    #[test]
    fn a_table_is_admitted_whose_every_address_its_tree_owns_and_whose_records_are_below_its_holders() {
        let mut image = BuiltImage::new();
        let [record, text] = [record(&mut image), text_ref(&mut image, "long")];
        let targets = [Target::Record(record), Target::Text(text), Target::Deleted].map(|named| target(&mut image, named));
        let rows = [row(1, 3, targets[0].0), row(3, 4, targets[1].0), row(6, 8, targets[2].0)];
        let words = Table::words(&rows).expect("a table");
        let table = Table::of(&words);
        let asked = RefCell::new(Vec::new());
        let below = |row, record| {
            asked.borrow_mut().push((row, record));
            true
        };
        assert_eq!(table.admit(&image, b"abcdefgh", |_| true, below), Ok(()));
        assert_eq!(asked.into_inner(), [(rows[0], record)], "a record alone has a place in the tree");
        for foreign in [record, text].into_iter().chain(targets) {
            assert_eq!(table.admit(&image, b"abcdefgh", |at| at != foreign, |_, _| true), Err(malformed("address another tree owns", foreign.0)));
        }
        assert_eq!(table.admit(&image, b"abcdefgh", |_| true, |_, _| false), Err(malformed("target record not below its holder", record.0)));
    }

    /// What admits a table of `rows` over `text` for a tree that owns every
    /// address and holds every record below every holder.
    fn admitted(image: &BuiltImage, text: &str, rows: &[Row]) -> Result<(), ArenaError> {
        Table::of(&Table::words(rows).expect("a table")).admit(image, text.as_bytes(), |_| true, |_, _| true)
    }

    #[test]
    fn a_table_whose_rows_split_its_text_is_not_admitted() {
        let mut image = BuiltImage::new();
        let deleted = target(&mut image, Target::Deleted).0;
        for (text, start, end, bound) in [("x\r\ny", 0, 2, 2), ("x\r\ny", 2, 4, 2), ("東x", 1, 3, 1), ("x東", 0, 3, 3), ("abcd", 3, 5, 5)] {
            assert_eq!(admitted(&image, text, &[row(start, end, deleted)]), Err(malformed("table row bound", bound)), "{text:?}");
        }
    }

    #[test]
    fn a_table_is_not_admitted_whose_targets_name_no_record_or_text_of_their_own() {
        let mut image = BuiltImage::new();
        let [record, text, entry] = [record(&mut image), text_ref(&mut image, "long"), image.entry("東")];
        let split = image.text_ref(&TextRef::Slice { kind: KindId::BLANK, entry, offset: 0, len: 2 });
        let flagged = placed(&mut image, &[header(KIND, 1), 0]);
        for (words, what) in [
            ([2, text.0], "an unknown tag"),
            ([tag::RECORD, text.0], "a TextRef for a record"),
            ([tag::RECORD, flagged.0], "a header with flags"),
            ([tag::RECORD, u32::MAX], "a record that is gone"),
            ([tag::TEXT, record.0], "a record for a TextRef"),
            ([tag::TEXT, entry.0], "a backing entry for a TextRef"),
            ([tag::TEXT, split.0], "a TextRef that splits a character"),
        ] {
            let at = placed(&mut image, &words);
            assert!(admitted(&image, "abcd", &[row(1, 2, at.0)]).is_err(), "{what}");
        }
        for named in [Target::Record(record), Target::Text(text)] {
            let rows = [row(1, 2, target(&mut image, named).0), row(3, 4, target(&mut image, named).0)];
            assert_eq!(admitted(&image, "abcd", &rows), Err(malformed("address two targets name", named.named().expect("an address").0)));
            assert_eq!(admitted(&image, "abcd", &rows[..1]), Ok(()));
        }
        let deletions = [row(1, 2, target(&mut image, Target::Deleted).0), row(3, 4, target(&mut image, Target::Deleted).0)];
        assert_eq!(admitted(&image, "abcd", &deletions), Ok(()), "two deletions name nothing");
    }

    #[derive(serde::Deserialize)]
    struct Forms {
        words: WordForms,
        tables: Vec<Form>,
        refused: Vec<RefusedForm>,
    }

    #[derive(serde::Deserialize)]
    struct WordForms {
        target_words: u32,
        row_words: u32,
        record_tag: u32,
        text_tag: u32,
        targets: Vec<TargetWords>,
        tables: Vec<TableWords>,
    }

    #[derive(serde::Deserialize)]
    struct TargetWords {
        names: String,
        address: u32,
        words: [u32; TARGET_WORDS as usize],
    }

    #[derive(serde::Deserialize)]
    struct TableWords {
        rows: Vec<AddressedRow>,
        words: Vec<u32>,
    }

    #[derive(serde::Deserialize)]
    struct AddressedRow {
        start: u32,
        length: u32,
        target: u32,
    }

    #[derive(serde::Deserialize)]
    struct Form {
        name: String,
        text: String,
        rows: Vec<FormRow>,
        slices: Vec<FormSlice>,
    }

    #[derive(serde::Deserialize)]
    struct RefusedForm {
        name: String,
        text: String,
        rows: Vec<FormRow>,
        why: String,
    }

    #[derive(serde::Deserialize)]
    struct FormRow {
        start: u32,
        length: u32,
        text: String,
    }

    #[derive(serde::Deserialize)]
    struct FormSlice {
        start: u32,
        end: u32,
        bytes: Option<String>,
        place: Option<Span>,
        refused: Option<String>,
    }

    fn forms() -> Forms {
        serde_json::from_str(include_str!("replacement-forms.json")).expect("the fixture parses")
    }

    /// The rows of a form, their targets written into `image`: a deletion
    /// for no text, else a `TextRef`, or, for each row where `records` holds,
    /// a record, whose text is kept under its address.
    fn drawn<'f>(image: &mut BuiltImage, rows: &'f [FormRow], records: impl Fn(usize) -> bool) -> (Vec<Row>, HashMap<Address, &'f str>) {
        let mut printed = HashMap::new();
        let rows = rows.iter().enumerate().map(|(n, FormRow { start, length, text })| {
            let named = if text.is_empty() {
                Target::Deleted
            } else if records(n) {
                let at = record(image);
                printed.insert(at, text.as_str());
                Target::Record(at)
            } else {
                Target::Text(text_ref(image, text))
            };
            Row { start: *start, len: *length, target: target(image, named) }
        });
        (rows.collect(), printed)
    }

    #[test]
    fn the_shared_words_are_those_a_target_and_a_table_have() {
        let WordForms { target_words, row_words, record_tag, text_tag, targets, tables } = forms().words;
        assert_eq!([target_words, row_words, record_tag, text_tag], [TARGET_WORDS, ROW_WORDS, tag::RECORD, tag::TEXT]);
        for TargetWords { names, address, words } in targets {
            let target = match names.as_str() {
                "record" => Target::Record(Address(address)),
                "text" => Target::Text(Address(address)),
                "nothing" => Target::Deleted,
                other => panic!("a target that names {other}"),
            };
            assert_eq!(target.words(), Ok(words), "{names}");
            let mut image = BuiltImage::new();
            let at = placed(&mut image, &words);
            assert_eq!(Target::read(&image, at), Ok(target), "{names}");
        }
        for TableWords { rows, words } in tables {
            let rows: Vec<Row> = rows.iter().map(|&AddressedRow { start, length, target }| Row { start, len: length, target: Address(target) }).collect();
            assert_eq!(Table::words(&rows), Ok(words.clone()));
            assert_eq!(Table::of(&words).rows().collect::<Vec<_>>(), rows);
        }
    }

    #[test]
    fn the_shared_forms_are_written_and_translated_as_they_say_whatever_their_targets_name() {
        for Form { name, text, rows, slices } in &forms().tables {
            for even in [true, false] {
                let mut image = BuiltImage::new();
                let (rows, printed) = drawn(&mut image, rows, |n| (n % 2 == 0) == even);
                let at = placed(&mut image, &Table::words(&rows).expect("a table"));
                let table = Table::read(&image, at).expect("the table");
                assert_eq!(table.admit(&image, text.as_bytes(), |_| true, |_, _| true), Ok(()), "{name}");
                let bytes = |at: Address| match Target::read(&image, at).expect("a target") {
                    Target::Record(record) => printed[&record].as_bytes(),
                    Target::Text(text) => image.resolve_text(text).expect("its bytes"),
                    Target::Deleted => b"",
                };
                let width = |at: Address| crate::types::narrow(bytes(at).len());
                for FormSlice { start, end, bytes: wanted, place, refused } in slices {
                    let slice = span(*start, *end);
                    let case = format!("{name}, {start} to {end}");
                    assert_eq!([*start, *end].into_iter().all(|at| cuts(text.as_bytes(), at)), refused.as_deref() != Some("splits"), "{case}");
                    if refused.as_deref() == Some("splits") {
                        continue;
                    }
                    let written = table.pieces(slice).map(|pieces| {
                        pieces.flat_map(|piece| match piece {
                            Piece::Copied(copied) => &text.as_bytes()[copied.range()],
                            Piece::Target(row) => bytes(row.target),
                        })
                    });
                    let written = written.ok().map(|written| String::from_utf8(written.copied().collect()).expect("UTF-8"));
                    assert_eq!(written, *wanted, "{case}");
                    assert_eq!(table.translated(slice, width), *place, "{case}");
                    assert_eq!(wanted.is_none(), refused.as_deref() == Some("crosses"), "{case}");
                    let (Some(written), Ok(within)) = (written, table.within(slice)) else { continue };
                    for held in slices.iter().filter(|held| held.bytes.is_some() && *start <= held.start && held.end <= *end) {
                        let place = within.translated(span(held.start, held.end), width).expect("a place").range();
                        let start = *start as usize;
                        assert_eq!(Some(&written[place.start - start..place.end - start]), held.bytes.as_deref(), "{case}, {} to {} in it", held.start, held.end);
                    }
                }
            }
        }
    }

    #[test]
    fn the_shared_forms_no_table_holds_are_refused_as_they_say() {
        for RefusedForm { name, text, rows, why } in &forms().refused {
            let mut image = BuiltImage::new();
            let (rows, _) = drawn(&mut image, rows, |_| false);
            let refusal = Table::words(&rows).and_then(|words| Table::of(&words).admit(&image, text.as_bytes(), |_| true, |_, _| true)).expect_err(name);
            let what = match why.as_str() {
                "empty" => "table row length",
                "splits" => "table row bound",
                "crosses-edit" => "table row start",
                other => panic!("{name}: {other}"),
            };
            assert!(matches!(refusal, ArenaError::Malformed { what: refused, .. } if refused == what), "{name}: {refusal}");
        }
    }
}
