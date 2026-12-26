//! Copies of parsed records: what one call copies of one parsed tree takes a
//! source side record of its own over the same source.
//!
//! What the nodes of a parsed tree have in common hangs off its source side
//! record: the source's entry, the positions, the addresses its records
//! lie in, the `TextRef` chunks it counts, and the ranges of the source that
//! writes replaced. The copies' source side record has all that, cut to what
//! is copied. A write to an original and one to its copy then never meet,
//! and either is released without the other.
//!
//! The copies lie in the order their originals do, each before the records
//! under it, so what bounds the records under a node (`RunNodes::under`)
//! bounds its copy's. A comment or an error that lies beside a copied node
//! and that one of the node's sides names is copied after the records under
//! the node.

use std::collections::HashMap;
use std::ops::Range;

use super::borrowed::{set_side_of, side_in};
use super::cell::{header_of, CellWord, ListCell, RELEASED};
use super::side::{copied_fields, fill_replaced, positions_of, read_source, read_spans, replaced_list_of_read, PositionsAt, Replaced, RowFields};
use super::{text_span, Address, ArenaChunks, ArenaError, ArenaRead, ChunkKind, ParsedWriter, RecordSpace, RunNodes};
use crate::record::HEADER_WORDS;
use crate::slot::ChangedEdges;
use crate::types::{narrow, NodeId, Span};

/// What `ArenaChunks::copy_parsed` made.
#[derive(Debug)]
pub(super) struct ParsedCopies {
    /// The copy of each record asked for, in the order asked, held once.
    pub records: Vec<Address>,
    /// The entries of the copied sides that are still absent, each by the
    /// cell naming the record it is to be a copy of, by the row that holds it
    /// and by its word there.
    pub owed: Vec<(CellWord, Address, u32)>,
}

/// The word of a copy that is to name the copy of `record`: word `word` of
/// the entry at `at`, as the cell whose edges are `cell`, or, for an entry of
/// a record's run, as the address alone.
struct Named {
    record: Address,
    span: usize,
    at: Address,
    word: u32,
    cell: Option<u32>,
}

/// The copying of one parsed tree's records as it goes on.
struct ParsedCopier<'a> {
    writer: ParsedWriter<'a>,
    /// The source side record of the records copied, and the copies' own.
    from: Address,
    to: Address,
    /// The spans the records copied lie in, and the one the last of them did.
    spans: Vec<Range<Address>>,
    near: usize,
    /// The replaced ranges of the source copied from, by the record they name.
    replaced: Vec<Replaced>,
    /// The copies' replaced ranges.
    ranges: Vec<Replaced>,
    /// The words that are to name copies not made yet, the next one last,
    /// and those of the record being copied.
    naming: Vec<Named>,
    under: Vec<Named>,
    /// The copy of each record of the node being copied that no cell names,
    /// a comment's or an error's, which a side may name too.
    extras: HashMap<Address, Address, crate::heap::IndexState>,
    /// The copied records whose rows are still their originals', and those
    /// whose originals a replaced range names, each after its original.
    rows: Vec<(Address, RowFields)>,
    written: Vec<(Address, Address)>,
    /// The positions of the source copied from, when it has any, and the
    /// copies' own: that of the original for each copy of a value with a text
    /// of its own.
    known: Option<PositionsAt>,
    positions: Vec<(Address, Span)>,
    /// The copies of records a second row names, each held once more when
    /// the copy is whole.
    held: Vec<Address>,
    owed: Vec<(CellWord, Address, u32)>,
    /// The room for a record's words, a list's, a side record's, and the
    /// records its run names.
    words: Vec<u32>,
    items: Vec<u32>,
    fields: Vec<u32>,
    entries: Vec<(u32, Address)>,
}

fn malformed(what: &'static str, at: Address) -> ArenaError {
    ArenaError::Malformed { what, word: at.0 }
}

impl ArenaChunks {
    /// Copies each record of `asked`, parsed records whose source side record
    /// is at `from`, with every record under it, its sides and what they
    /// name, and gives the copies one source side record of their own over
    /// the same source. A copy names a copy of each `TextRef` its original
    /// names, and holds the source's entry for each as its original does.
    ///
    /// # Errors
    ///
    /// `ArenaError::Released` for a released record, `ArenaError::Malformed`
    /// for a record of another source side record, and what reading the records and
    /// placing the copies refuses: nothing is copied then, and every count
    /// is as it was.
    pub(super) fn copy_parsed(&mut self, from: Address, asked: &[Address]) -> Result<ParsedCopies, ArenaError> {
        let source = read_source(self, from)?;
        let spans = read_spans(self, from)?;
        let known = positions_of(self, from)?;
        let mut replaced = replaced_list_of_read(self, from)?.map_or(Ok(Vec::new()), |(_, list)| Replaced::read(self, list))?;
        replaced.sort_by_key(|range| range.node.address());
        self.hold_text(source)?;
        let mut writer = ParsedWriter::new(self);
        let to = match writer.open_read(source) {
            Ok(to) => to,
            Err(refusal) => return writer.abandon(source).and(Err(refusal)),
        };
        let mut copy = ParsedCopier {
            writer,
            from,
            to,
            spans,
            near: 0,
            replaced,
            ranges: Vec::new(),
            naming: Vec::new(),
            under: Vec::new(),
            extras: HashMap::default(),
            rows: Vec::new(),
            written: Vec::new(),
            known,
            positions: Vec::new(),
            held: Vec::new(),
            owed: Vec::new(),
            words: Vec::new(),
            items: Vec::new(),
            fields: Vec::new(),
            entries: Vec::new(),
        };
        let records = match copy.copy(asked) {
            Ok(records) => records,
            Err(refusal) => return copy.writer.abandon(source).and(Err(refusal)),
        };
        let ParsedCopier { writer, held, owed, .. } = copy;
        writer.finish(source, None)?;
        held.into_iter().try_for_each(|at| self.hold(at))?;
        Ok(ParsedCopies { records, owed })
    }
}

impl ParsedCopier<'_> {
    fn copy(&mut self, asked: &[Address]) -> Result<Vec<Address>, ArenaError> {
        let mut copies = Vec::with_capacity(asked.len());
        for &record in asked {
            self.extras.clear();
            copies.push(self.copy_under(record)?);
            self.copy_sides()?;
        }
        self.writer.keep_positions(std::mem::take(&mut self.positions));
        if !self.ranges.is_empty() {
            self.ranges.sort_unstable_by_key(|range| (range.offset, range.node, range.side.code()));
            let words: Vec<u32> = std::iter::once(narrow(self.ranges.len())).chain(self.ranges.iter().flat_map(|range| range.words())).collect();
            let list = ListCell::word(self.writer.push(&words)?)?;
            fill_replaced(&mut self.writer, self.to, list)?;
        }
        Ok(copies)
    }

    /// The copy of the record at `record`, with the copy of every record
    /// under it, each in its original's place among them; their sides are
    /// left to `copy_sides`.
    fn copy_under(&mut self, record: Address) -> Result<Address, ArenaError> {
        let top = self.copy_record(record)?;
        self.owe_under();
        while let Some(first) = self.naming.pop() {
            let copy = self.copy_record(first.record)?;
            let mut by_cell = first.cell.is_some();
            self.name(&first, copy)?;
            while let Some(next) = self.naming.pop_if(|next| next.record == first.record) {
                by_cell |= next.cell.is_some();
                self.name(&next, copy)?;
            }
            if !by_cell {
                self.extras.insert(first.record, copy);
            }
            self.owe_under();
        }
        Ok(top)
    }

    /// Owes the copies of the records the record copied last names, the
    /// first of them in their source's spans next.
    fn owe_under(&mut self) {
        self.under.sort_unstable_by_key(|named| (named.span, named.record));
        self.naming.extend(self.under.drain(..).rev());
    }

    /// The word `word` of the entry at `at` is to name the copy of `record`,
    /// a record of the source copied from.
    fn owe(&mut self, record: Address, at: Address, word: u32, cell: Option<u32>) -> Result<(), ArenaError> {
        if !self.spans.get(self.near).is_some_and(|span| span.contains(&record)) {
            self.near = self.spans.iter().position(|span| span.contains(&record)).ok_or(malformed("copied record outside its source's spans", record))?;
        }
        self.under.push(Named { record, span: self.near, at, word, cell });
        Ok(())
    }

    fn name(&mut self, named: &Named, copy: Address) -> Result<(), ArenaError> {
        let word = match named.cell {
            Some(edges) => CellWord::of(copy, ChangedEdges::default())?.0 | edges,
            None => copy.0,
        };
        *self.writer.words_mut(named.at, named.word + 1)?.last_mut().ok_or(malformed("copied word", named.at))? = word;
        Ok(())
    }

    /// The copy of the record at `record`, its side record and its lists with
    /// it: what names a record is 0 there until that one's copy is made
    /// (`owe`).
    fn copy_record(&mut self, record: Address) -> Result<Address, ArenaError> {
        let header = self.writer.word(record)?;
        if header & RELEASED != 0 {
            return Err(ArenaError::Released(record));
        }
        let (kind, 0) = header_of(header) else { return Err(ArenaError::Malformed { what: "copied record flags", word: header }) };
        let shape = self.writer.shape(kind);
        let len = shape.map_or(HEADER_WORDS, |shape| shape.words.max(HEADER_WORDS));
        let mut words = std::mem::take(&mut self.words);
        words.clear();
        words.extend_from_slice(self.writer.words(record, len)?);
        let copy = self.writer.alloc(len)?;
        for held in shape.map_or(&[][..], |shape| shape.cells) {
            let cell = CellWord(words[held.word as usize]);
            words[held.word as usize] = if held.run { self.copy_list(cell, Self::copy_cell)?.0 } else { self.copy_cell(cell, copy, held.word)? };
        }
        let side = self.copy_side(record, side_in(&words), copy)?;
        self.writer.words_mut(copy, len)?.copy_from_slice(&words);
        set_side_of(&mut self.writer, copy, side)?;
        self.words = words;
        if self.replaced.binary_search_by_key(&record.0, |range| range.node.address()).is_ok() {
            self.written.push((record, copy));
        }
        Ok(copy)
    }

    /// What the word `word` of the entry at `at` holds for the cell `cell` of
    /// its original: a copy of a leaf's or captured text's `TextRef`
    /// (`copy_text`); a unit and an absent slot as they are; for a record,
    /// the word is owed.
    fn copy_cell(&mut self, cell: CellWord, at: Address, word: u32) -> Result<u32, ArenaError> {
        let named = cell.address();
        match self.writer.chunk_kind(named.chunk()) {
            Some(ChunkKind::Units) => Ok(cell.0),
            Some(ChunkKind::TextRefs) => self.copy_text(cell),
            Some(ChunkKind::Words) => self.owe(named, at, word, Some(cell.edges())).map(|()| 0),
            Some(ChunkKind::Strings) | None => Err(ArenaError::Malformed { what: "copied cell", word: cell.0 }),
        }
    }

    /// The cell of the copy of the run the list cell `cell` names, each of
    /// its items' cells as `item` copies it.
    fn copy_list(&mut self, cell: CellWord, item: fn(&mut Self, CellWord, Address, u32) -> Result<u32, ArenaError>) -> Result<CellWord, ArenaError> {
        if cell.0 == 0 {
            return Ok(cell);
        }
        let list = ListCell::of_word(cell, &self.writer)?;
        let mut items = std::mem::take(&mut self.items);
        items.clear();
        items.push(list.len);
        items.extend(list.cells(&self.writer)?.map(|cell| cell.0));
        let len = narrow(items.len());
        let run = self.writer.alloc(len)?;
        for word in 1..len {
            items[word as usize] = item(self, CellWord(items[word as usize]), run, word)?;
        }
        self.writer.words_mut(run, len)?.copy_from_slice(&items);
        self.items = items;
        ListCell::word(run)
    }

    /// The copy of the side record `side` of `record`, for its copy at
    /// `copy`, with the position of one whose own side record names no span
    /// of the source, also when it names a text that it keeps
    /// (`side::kept_text`). Its rows are left to `copy_sides`: until then the
    /// copy names the side record under them.
    fn copy_side(&mut self, record: Address, side: Address, copy: Address) -> Result<Address, ArenaError> {
        if side == Address::NONE {
            return Err(malformed("copied record with no side record", record));
        }
        let rows = RowFields::read(&self.writer, side)?;
        let under = match &rows {
            None => side,
            Some(rows) => rows.next.ok_or(malformed("copied rows over no side record", side))?,
        };
        let (mut words, mut entries) = (std::mem::take(&mut self.fields), std::mem::take(&mut self.entries));
        let text = copied_fields(&self.writer, under, self.from, self.to, &mut words, &mut entries)?;
        if let Some((text, _)) = text {
            self.writer.holds_text(text.entry())?;
        }
        if text.is_none_or(|(_, kept)| kept) {
            self.keep_position(record, copy)?;
        }
        let len = narrow(words.len());
        let fields = self.writer.alloc(len)?;
        for &(word, record) in &entries {
            self.owe(record, fields, word, None)?;
        }
        self.writer.words_mut(fields, len)?.copy_from_slice(&words);
        self.writer.names_read();
        (self.fields, self.entries) = (words, entries);
        self.rows.extend(rows.map(|rows| (copy, RowFields { next: Some(fields), ..rows })));
        Ok(fields)
    }

    /// Copies the rows of every record copied so far, those parsing placed
    /// and those the replaced ranges hold, and those of the records these
    /// bring.
    fn copy_sides(&mut self) -> Result<(), ArenaError> {
        loop {
            if let Some((copy, rows)) = self.rows.pop() {
                let mut words = rows.words()?;
                for word in rows.cell_words() {
                    words[word as usize] = self.copy_list(CellWord(words[word as usize]), Self::copy_entry)?.0;
                }
                let side = self.writer.push(&words)?;
                super::set_side_of(&mut self.writer, copy, side)?;
            } else if let Some((record, copy)) = self.written.pop() {
                let first = self.replaced.partition_point(|range| range.node.address() < record.0);
                for n in first..self.replaced.len() {
                    let range = self.replaced[n];
                    if range.node.address() != record.0 {
                        break;
                    }
                    let node = NodeId::of_packed(copy.0, range.node.packed_site()).ok_or(malformed("replaced range node", copy))?;
                    let row = self.copy_list(range.row, Self::copy_written)?;
                    self.ranges.push(Replaced { node, row, ..range });
                }
            } else {
                return Ok(());
            }
        }
    }

    /// What the word `word` of the row at `at`, which the copies' source side
    /// record holds, has for the entry `cell` of its original: as
    /// `copy_entry`, save that the copy of every record is owed. A record that
    /// names the copies' source side record would keep its own holder.
    fn copy_written(&mut self, cell: CellWord, at: Address, word: u32) -> Result<u32, ArenaError> {
        if self.writer.chunk_kind(cell.address().chunk()) == Some(ChunkKind::Words) {
            self.owed.push((cell, at, word));
            return Ok(0);
        }
        self.copy_entry(cell, at, word)
    }

    /// What the word `word` of the copied row at `at` holds for the entry
    /// `cell` of its original: a layout member as it is; text by a copy of
    /// its `TextRef` (`copy_text`); a record of the source copied from by its
    /// copy, which the row holds once more where the node copied has it, and
    /// which is copied beside the node where it has not. An entry that names a
    /// built record or one of another source side record is absent, and its
    /// copy owed.
    fn copy_entry(&mut self, cell: CellWord, at: Address, word: u32) -> Result<u32, ArenaError> {
        let named = cell.address();
        let copy = match self.writer.chunk_kind(named.chunk()) {
            Some(ChunkKind::Units) => return Ok(cell.0),
            Some(ChunkKind::TextRefs) => return self.copy_text(cell),
            Some(ChunkKind::Words) if self.writer.parsed_chunk(named.chunk()) && RunNodes::read_of(&self.writer, named)? == self.from => {
                if let Some(&copy) = self.extras.get(&named) {
                    self.held.push(copy);
                    copy
                } else {
                    let copy = self.copy_under(named)?;
                    self.extras.insert(named, copy);
                    copy
                }
            }
            Some(ChunkKind::Words) => {
                self.owed.push((cell, at, word));
                return Ok(0);
            }
            Some(ChunkKind::Strings) | None => return Err(ArenaError::Malformed { what: "copied entry", word: cell.0 }),
        };
        Ok(CellWord::of(copy, ChangedEdges::default())?.0 | cell.edges())
    }

    /// Gives the copy at `copy` the position of its original at `original`,
    /// a value with a text of its own, where the source copied from keeps one.
    fn keep_position(&mut self, original: Address, copy: Address) -> Result<(), ArenaError> {
        if let Some(span) = self.known.map(|known| known.of(&self.writer, original)).transpose()?.flatten() {
            self.positions.push((copy, span));
        }
        Ok(())
    }

    /// The cell of a copy of the `TextRef` the cell `cell` names, with its
    /// edges, written for the copied tree (`ParsedWriter::text_ref`).
    fn copy_text(&mut self, cell: CellWord) -> Result<u32, ArenaError> {
        let text = self.writer.live_text_ref(cell.address())?;
        let copy = self.writer.text_ref(&text)?;
        if text_span(text).is_none() {
            self.keep_position(cell.address(), copy)?;
        }
        Ok(CellWord::of(copy, ChangedEdges::default())?.0 | cell.edges())
    }
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;
    use crate::arena::cell::{header, kind_field};
    use crate::arena::copy::Tail;
    use crate::arena::count::tests::{Builder, LEAF, PAIR};
    use crate::arena::count::{held, Held, OWNED, SATURATED};
    use crate::arena::side::{read_positions, record_span, RunEntry, SideRecord};
    use crate::arena::{ArenaChunk, BuiltWriter, NodeSite, RunTable, CHUNK_WORDS, MAX_BUILT_CHUNKS};
    use crate::trivia_table::TriviaSide;
    use crate::types::{KindId, NodeIndex};

    /// What lies under a node of a test's source, in document order.
    pub(in crate::arena) enum Under {
        /// A node the record's cell names, as its run does.
        Child(Node),
        /// An item of the record's list, which its cell there names alone.
        Item(Node),
        /// A leaf of the record's list, by its bytes.
        Leaf(Range<u32>),
        /// A comment or an error, which the record's run alone names.
        Extra(Node),
    }
    use Under::{Child, Extra, Item, Leaf};

    /// A node of a test's source: its bytes, what lies under it, and whether
    /// it lies under an error.
    pub(in crate::arena) struct Node {
        bytes: Range<u32>,
        under: Vec<Under>,
        in_error: bool,
    }

    pub(in crate::arena) fn node(bytes: Range<u32>, under: Vec<Under>) -> Node {
        Node { bytes, under, in_error: false }
    }

    /// An entry `parse_with` places on a side: one of the source's records, by
    /// its number in document order, or a layout member.
    #[derive(Clone, Copy)]
    enum Entry {
        Record(usize),
        Member,
    }

    /// A parsed tree: its source side record, and its records in document
    /// order, the root's first.
    pub(in crate::arena) struct Parsed {
        pub side: Address,
        pub records: Vec<Address>,
    }

    fn member() -> CellWord {
        CellWord::unit(KindId(9)).expect("a unit")
    }

    fn cell(at: Address) -> CellWord {
        CellWord::of(at, ChangedEdges::default()).expect("a cell")
    }

    /// What `write_node` wrote: each record, and the position of each value
    /// with a text of its own.
    #[derive(Default)]
    struct Written {
        records: Vec<Address>,
        positions: Vec<(Address, Span)>,
    }

    /// Whether `node` is an error, whose text is a slice of the source.
    fn holds_error(node: &Node) -> bool {
        node.under.iter().any(|under| matches!(under, Child(node) if node.in_error))
    }

    /// Writes `node` of the source `text`, one inside a comment when `own`,
    /// whose texts are its own.
    fn write_node(writer: &mut ParsedWriter<'_>, text: &str, node: &Node, own: bool, read: Address, parent: Option<Address>, written: &mut Written) -> Address {
        let at = writer.alloc(4).expect("a record");
        written.records.push(at);
        let bytes = |bytes: &Range<u32>| Span { start: bytes.start, end: bytes.end };
        let (mut child, mut list, mut run) = (0, vec![0], Vec::new());
        for under in &node.under {
            match under {
                Child(node) => {
                    let named = write_node(writer, text, node, own, read, Some(at), written);
                    child = cell(named).0;
                    run.push(RunEntry::Record { at: named });
                }
                Item(node) => list.push(cell(write_node(writer, text, node, own, read, Some(at), written)).0),
                Leaf(held) if own => {
                    let leaf = writer.own_text_ref(LEAF, &text.as_bytes()[bytes(held).range()]).expect("a TextRef");
                    written.positions.push((leaf, bytes(held)));
                    list.push(cell(leaf).0);
                }
                Leaf(held) => list.push(cell(writer.read_text_ref(LEAF, bytes(held)).expect("a TextRef")).0),
                Extra(node) => run.push(RunEntry::Record { at: write_node(writer, text, node, !holds_error(node), read, Some(at), written) }),
            }
        }
        list[0] = narrow(list.len() - 1);
        let list = if list[0] == 0 { CellWord(0) } else { ListCell::word(writer.push(&list).expect("a run")).expect("a list cell") };
        let span = if own {
            written.positions.push((at, bytes(&node.bytes)));
            None
        } else {
            let span = writer.slice(KindId::BLANK, bytes(&node.bytes)).expect("a span");
            writer.holds_text(span.entry()).expect("held by the side record's span");
            Some(span)
        };
        let side = SideRecord { at: span, parent, read: Some(read), run, held_by_error: node.in_error, ..SideRecord::default() };
        let side = side.write_in(writer).expect("its side record");
        writer.names_read();
        writer.words_mut(at, 4).expect("its words").copy_from_slice(&[header(PAIR, 0), side.0, child, list.0]);
        at
    }

    /// `text` parsed as `root`, each of `sides` placed on a record by its
    /// number.
    fn parse_with(arena: &mut ArenaChunks, text: &str, root: &Node, sides: &[(usize, TriviaSide, &[Entry])]) -> Parsed {
        let source = arena.intern(text).expect("a source");
        let mut writer = ParsedWriter::new(arena);
        let read = writer.open_read(source).expect("its side record");
        let mut written = Written::default();
        let at = write_node(&mut writer, text, root, false, read, None, &mut written);
        let Written { records, positions } = written;
        for &(holder, side, entries) in sides {
            let mut cells = Vec::new();
            for entry in entries {
                cells.push(match *entry {
                    Entry::Record(n) => {
                        writer.chunks_mut().hold(records[n]).expect("held by its side");
                        cell(records[n])
                    }
                    Entry::Member => member(),
                });
            }
            let (_, held, old) = RowFields::of_record(&writer, records[holder]).expect("a record's rows");
            let mut rows = old.clone().unwrap_or_default();
            *rows.side_row_mut(side) = Some(RowFields::place_row(&mut writer, &cells).expect("a row"));
            RowFields::write_over(&mut writer, records[holder], held, old.as_ref(), rows).expect("placed");
        }
        writer.keep_positions(positions);
        writer.finish(source, Some(at)).expect("the tree's end");
        Parsed { side: read, records }
    }

    pub(in crate::arena) fn parse(arena: &mut ArenaChunks, text: &str, root: &Node) -> Parsed {
        parse_with(arena, text, root, &[])
    }

    /// What an entry and all it holds spell, whatever their addresses: a
    /// record met again is its number among those met, save in a row a write
    /// gave, which is spelled on its own; a `TextRef` is what it names.
    pub(in crate::arena) struct Spelling<'a> {
        arena: &'a ArenaChunks,
        records: Vec<Address>,
        /// Every entry met.
        pub met: Vec<Address>,
    }

    impl<'a> Spelling<'a> {
        pub fn of(arena: &'a ArenaChunks) -> Self {
            Self { arena, records: Vec::new(), met: Vec::new() }
        }

        pub fn record(&mut self, at: Address) -> String {
            if let Some(n) = self.records.iter().position(|&met| met == at) {
                return format!("#{n}");
            }
            self.records.push(at);
            self.met.push(at);
            let kind = kind_field(self.arena.word(at).expect("a header"));
            let shape = (self.arena.shape)(kind).expect("a shape");
            let words = self.arena.words(at, shape.words).expect("its words").to_vec();
            let cells: Vec<String> = shape.cells.iter().map(|cell| if cell.run { self.list(CellWord(words[cell.word as usize])) } else { self.cell(CellWord(words[cell.word as usize])) }).collect();
            format!("{:x}{cells:?}{}", words[0], self.side(at, Address(words[1])))
        }

        pub fn cell(&mut self, cell: CellWord) -> String {
            if self.arena.chunk_kind(cell.address().chunk()) == Some(ChunkKind::TextRefs) {
                return format!("={:?}^{}", self.arena.text_ref_at(cell.address()).expect("a TextRef"), cell.edges());
            }
            if self.arena.chunk(cell.address().chunk()).is_none() {
                return format!("={}", cell.0);
            }
            format!("{}^{}", self.record(cell.address()), cell.edges())
        }

        pub fn list(&mut self, cell: CellWord) -> String {
            if cell.0 == 0 {
                return "[]".to_owned();
            }
            self.met.push(cell.address());
            let items: Vec<CellWord> = ListCell::of_word(cell, self.arena).expect("a list").cells(self.arena).expect("its items").collect();
            format!("{:?}", items.into_iter().map(|item| self.cell(item)).collect::<Vec<_>>())
        }

        fn side(&mut self, of: Address, side: Address) -> String {
            if side == Address::NONE {
                return String::new();
            }
            self.met.push(side);
            let mut fields = SideRecord::read(self.arena, side).expect("a side record");
            self.met.extend(fields.rows.next);
            let rows: Vec<String> = fields.rows.cells().map(|cell| self.list(cell)).collect();
            let keys: Vec<u32> = fields.rows.sites.iter().map(|&(key, _)| key).collect();
            let run: Vec<String> = std::mem::take(&mut fields.run)
                .into_iter()
                .map(|entry| match entry {
                    RunEntry::Record { at } => self.record(at),
                    row @ RunEntry::Row { .. } => format!("{row:?}"),
                })
                .collect();
            let written = replaced_list_of_read(self.arena, fields.read.unwrap_or(side)).expect("a source side record").map_or(Vec::new(), |(_, list)| Replaced::read(self.arena, list).expect("its ranges"));
            let written: Vec<String> = written
                .into_iter()
                .filter(|range| fields.read.is_some() && range.node.address() == of.0)
                .map(|range| {
                    let mut own = Spelling::of(self.arena);
                    let row = own.list(range.row);
                    self.met.extend(own.met);
                    format!("{}{:?}@{}{row}", range.node.packed_site(), range.side, range.offset)
                })
                .collect();
            let bytes = fields.at.take().map(|at| (at.entry(), text_span(at))).or_else(|| fields.read.and_then(|read| Some((read_source(self.arena, read).ok()?, record_span(self.arena, of).ok()))));
            let placed = (fields.parent.take().is_some(), fields.read.take().is_some(), std::mem::take(&mut fields.held_by_error));
            fields.rows = RowFields::default();
            let rest = if fields.is_empty() { String::new() } else { format!("{fields:?}") };
            format!("({bytes:?}{placed:?}{rest}{run:?}{rows:?}{keys:?}{written:?})")
        }
    }

    /// The live entries of parsed trees and their copies.
    pub(in crate::arena) fn parsed_live(arena: &ArenaChunks) -> u32 {
        arena.chunks.iter().flatten().map(|chunk| if let ArenaChunk::Words { counts, parsed: true, .. } = chunk { counts.live() } else { 0 }).sum()
    }

    fn spelled(arena: &ArenaChunks, at: Address) -> (String, Vec<Address>) {
        let mut spelling = Spelling::of(arena);
        (spelling.record(at), spelling.met)
    }

    const TEXT: &str = "0123456789 123456789 123456789 123456789 1234";

    /// A root whose cell names a node, with a comment and an item after it.
    /// Under the node lie a comment that leads its first item, an item with
    /// a node of its own that a comment trails, and a leaf; the comment after
    /// the node trails it, and the item after that holds an error. The
    /// numbers are the records' in document order.
    const NODE: usize = 1;
    const INNER: usize = 2;
    const FIRST: usize = 3;
    const BESIDE: usize = 7;
    const LAST: usize = 8;

    fn tree() -> Node {
        let first = node(10..14, vec![Leaf(10..12)]);
        let second = node(15..20, vec![Child(node(16..19, vec![]))]);
        let held = node(0..30, vec![Extra(node(5..9, vec![Leaf(7..9)])), Item(first), Item(second), Extra(node(22..26, vec![])), Leaf(27..30)]);
        let error = node(38..42, vec![Child(Node { bytes: 39..41, under: vec![], in_error: true })]);
        node(0..44, vec![Child(held), Extra(node(31..35, vec![])), Item(node(36..44, vec![Extra(error)]))])
    }

    const SIDES: &[(usize, TriviaSide, &[Entry])] = &[
        (FIRST, TriviaSide::Leading, &[Entry::Record(INNER), Entry::Member]),
        (4, TriviaSide::Trailing, &[Entry::Member, Entry::Record(6)]),
        (NODE, TriviaSide::Trailing, &[Entry::Record(BESIDE)]),
        (LAST, TriviaSide::Leading, &[]),
    ];

    fn parsed(arena: &mut ArenaChunks) -> Parsed {
        parse_with(arena, TEXT, &tree(), SIDES)
    }

    /// Whether the record at `at` lies under the node of the record at `top`.
    fn under(arena: &ArenaChunks, top: Address, at: Address) -> bool {
        let table = RunTable::default();
        let mut nodes = RunNodes::holding(arena, TEXT.as_bytes(), top, &table, (arena.shape, |_| true)).expect("its nodes");
        let under = nodes.under(NodeIndex::ROOT, NodeSite::Record(at));
        assert_eq!(nodes.refused(), None);
        under
    }

    #[test]
    fn the_copies_of_one_tree_s_records_take_a_source_side_record_of_their_own_over_the_same_source() {
        let mut arena = Builder::new().arena;
        let Parsed { side, records } = parsed(&mut arena);
        let asked = [records[NODE], records[LAST], records[NODE]];
        let before = parsed_live(&arena);
        let copies = arena.copy_parsed(side, &asked).expect("copied");
        assert!(copies.owed.is_empty(), "no builder placed any of it");
        let mut met = Vec::new();
        for (&original, &copy) in asked.iter().zip(&copies.records) {
            let ((source, own), (spelled, copied)) = (spelled(&arena, original), spelled(&arena, copy));
            assert_eq!(spelled, source);
            assert!(copied.iter().all(|at| !own.contains(at) && !met.contains(at)), "no entry is an original's and a copy's, or two copies'");
            met.extend(copied);
        }
        met.sort_unstable();
        met.dedup();
        let made = RunNodes::read_of(&arena, copies.records[0]).expect("a source side record");
        let ends = SideRecord::read(&arena, made).expect("its side record").spans_and_positions.expect("its ends");
        assert_ne!(made, side);
        assert_eq!(parsed_live(&arena) - before, narrow(met.len()) + 2, "each entry met, the source side record and its ends': {ends:?}");
        assert_eq!(read_source(&arena, made), read_source(&arena, side));
        let (spans, old) = (read_spans(&arena, made).expect("its spans"), read_spans(&arena, side).expect("the parsed tree's"));
        assert!(met.iter().all(|at| spans.iter().any(|span| span.contains(at)) && !old.iter().any(|span| span.contains(at))), "the copies lie in their own spans alone");
        for n in 0..records.len() {
            let own = spelled(&arena, records[n]).1;
            assert_eq!(under(&arena, records[NODE], records[n]), (NODE..BESIDE).contains(&n), "record {n}: {own:?}");
        }
    }

    #[test]
    fn what_lies_under_a_node_lies_under_its_copy_and_a_comment_beside_it_does_not() {
        let mut arena = Builder::new().arena;
        let Parsed { side, records } = parsed(&mut arena);
        let copies = arena.copy_parsed(side, &[records[NODE], records[NODE]]).expect("copied").records;
        for &copy in &copies {
            let mut spelling = Spelling::of(&arena);
            spelling.record(copy);
            let beside: Vec<bool> = spelling.records.iter().map(|&at| !under(&arena, copy, at)).collect();
            assert_eq!(beside.iter().filter(|&&beside| beside).count(), 1, "the comment after the node alone: {beside:?}");
            assert!(spelling.records.iter().skip(1).all(|&at| at > copy), "a record lies after the one it is under");
        }
        let other = spelled(&arena, copies[1]).1;
        assert!(other.iter().all(|&at| !under(&arena, copies[0], at)));
    }

    #[test]
    fn a_parsed_tree_and_a_copy_of_its_node_are_released_in_either_order() {
        for copy_first in [true, false] {
            let mut arena = Builder::new().arena;
            let whole = arena.allocated_bytes();
            let Parsed { side, records } = parsed(&mut arena);
            let copy = arena.copy_parsed(side, &[records[NODE]]).expect("copied").records[0];
            let (root, node) = (spelled(&arena, records[0]).0, spelled(&arena, copy).0);
            if copy_first {
                arena.release(Held::Record(copy), false).expect("released");
                assert_eq!(spelled(&arena, records[0]).0, root);
                arena.release(Held::Record(records[0]), true).expect("released");
            } else {
                arena.release(Held::Record(records[0]), true).expect("released");
                assert!(records.iter().all(|&at| arena.released(at)) && arena.released(side), "a copy keeps nothing of the parsed tree");
                assert_eq!(spelled(&arena, copy).0, node);
                arena.release(Held::Record(copy), false).expect("released");
            }
            assert_eq!((parsed_live(&arena), arena.allocated_bytes() - arena.open_text_refs_bytes(), arena.live_text_refs()), (0, whole, 0), "nothing is left but the TextRef chunk native writers append to, with none live: the source and the TextRefs gone with the last");
        }
    }

    #[test]
    fn a_copy_reads_on_when_its_original_s_chunks_are_freed_and_their_numbers_come_back() {
        let mut arena = Builder::new().arena;
        let Parsed { side, records } = parsed(&mut arena);
        let identity = arena.read_identity(side).expect("a live tree");
        arena.reads = None;
        let copy = arena.copy_parsed(side, &[records[NODE]]).expect("copied").records[0];
        let node = spelled(&arena, copy).0;
        assert_ne!(copy.chunk(), side.chunk());
        arena.release(Held::Record(records[0]), true).expect("released");
        assert_eq!(arena.take_freed(), [side.chunk()], "the parsed records, not the source or the TextRefs, which the copy names");
        arena.chunks.resize_with(MAX_BUILT_CHUNKS as usize, || None);
        arena.allocations.resize(MAX_BUILT_CHUNKS as usize, identity.allocation);
        arena.reads = None;
        let next = parsed(&mut arena);
        assert_eq!(next.side, side, "the next tree's source side record lies where the first one's did");
        assert!(arena.live_read(identity).is_err());
        assert_eq!(spelled(&arena, copy).0, node);
        assert!(!under(&arena, copy, next.records[NODE]));
        let stays = spelled(&arena, next.records[0]).0;
        arena.release(Held::Record(copy), false).expect("released");
        assert_eq!(spelled(&arena, next.records[0]).0, stays);
    }

    #[test]
    fn a_refused_copy_gives_back_all_it_took() {
        let mut arena = Builder::new().arena;
        let Parsed { side, records } = parsed(&mut arena);
        let other = parsed(&mut arena);
        let source = read_source(&arena, side).expect("its source");
        let counted = |arena: &mut ArenaChunks| -> Vec<u8> { records.iter().map(|&at| arena.count_of(at).expect("a count")).collect() };
        let before = (parsed_live(&arena), arena.allocated_bytes(), arena.live_text_refs(), arena.text_holds(source), counted(&mut arena));
        for (n, what, word) in [(NODE, "copied record outside its source's spans", other.records[FIRST].0), (BESIDE, "copied record's source side record", other.side.0)] {
            assert_eq!(arena.copy_parsed(side, &[records[NODE], other.records[n]]).expect_err("a record of another tree"), ArenaError::Malformed { what, word });
        }
        assert_eq!((parsed_live(&arena), arena.allocated_bytes(), arena.live_text_refs(), arena.text_holds(source), counted(&mut arena)), before);
        arena.release(Held::Record(other.records[0]), true).expect("released");
        let refused = arena.copy_parsed(other.side, &[other.records[0]]);
        assert!(refused.is_err(), "a released tree");
        let refused = copy_all(&mut arena, &[other.records[0]]).expect_err("a released record");
        assert_eq!(refused, ArenaError::Released(other.records[0]));
        assert_eq!(copy_all(&mut arena, &[records[NODE]]).map(|copies| spelled(&arena, copies[0]).0), Ok(spelled(&arena, records[NODE]).0), "and the next copy is whole");
    }

    #[test]
    fn copies_of_more_records_than_a_count_byte_holds_are_released_with_the_last_of_them() {
        let mut arena = Builder::new().arena;
        let empty = arena.allocated_bytes();
        let items = (0..200).map(|_| Item(node(1..2, vec![]))).collect();
        let Parsed { side, records } = parse(&mut arena, TEXT, &node(0..44, items));
        let copy = arena.copy_parsed(side, &[records[0]]).expect("copied").records[0];
        let made = RunNodes::read_of(&arena, copy).expect("a source side record");
        assert_eq!(arena.count_of(made), Ok(SATURATED));
        arena.release(Held::Record(records[0]), true).expect("released");
        assert_eq!(arena.count_of(made), Ok(SATURATED));
        arena.release(Held::Record(copy), false).expect("released");
        assert_eq!((parsed_live(&arena), arena.allocated_bytes()), (0, empty));
    }

    #[test]
    fn a_list_past_a_chunk_s_words_is_copied_with_the_record_its_last_item_names() {
        let mut arena = Builder::new().arena;
        let items = (0..CHUNK_WORDS + 300).map(|_| Leaf(1..2)).chain([Item(node(3..4, vec![Leaf(3..4)]))]).collect();
        let Parsed { side, records } = parse(&mut arena, TEXT, &node(0..44, items));
        let copy = arena.copy_parsed(side, &[records[0]]).expect("copied").records[0];
        let ((original, _), (copied, met)) = (spelled(&arena, records[0]), spelled(&arena, copy));
        assert!(copied == original, "the lists differ");
        assert!(met.iter().any(|at| under(&arena, copy, *at)));
        arena.release(Held::Record(records[0]), true).expect("released");
        arena.release(Held::Record(copy), false).expect("released");
        assert_eq!(parsed_live(&arena), 0);
    }

    #[test]
    fn a_copy_keeps_the_positions_of_the_values_with_a_text_of_their_own() {
        let mut arena = Builder::new().arena;
        let Parsed { side, records } = parsed(&mut arena);
        let known = read_positions(&arena, side).expect("its positions");
        assert!(known.is_sorted_by_key(|&(at, _)| at));
        for (n, spans) in [(NODE, vec![(5, 9), (7, 9), (22, 26), (31, 35)]), (LAST, vec![]), (0, vec![(5, 9), (7, 9), (22, 26), (31, 35)])] {
            let copy = arena.copy_parsed(side, &[records[n]]).expect("copied").records[0];
            let made = RunNodes::read_of(&arena, copy).expect("a source side record");
            let mut kept = read_positions(&arena, made).expect("its positions");
            kept.sort_unstable_by_key(|&(_, span)| (span.start, span.end));
            assert_eq!(kept.iter().map(|&(_, span)| (span.start, span.end)).collect::<Vec<_>>(), spans, "record {n}: {known:?}");
        }
    }

    /// Copies `asked` as JavaScript does, in chunks of 64 words opened as the
    /// copies ask for room; each copy placed so far when a call is refused is
    /// released.
    fn copy_all(arena: &mut ArenaChunks, asked: &[Address]) -> Result<Vec<Address>, ArenaError> {
        let mut batch: Vec<u32> = asked.iter().flat_map(|&at| [cell(at).0, held::RECORD]).collect();
        let mut resumes = false;
        loop {
            let chunk = arena.alloc_words(64).expect("a chunk").chunk;
            let copied = arena.copy_built(&mut batch, &mut Tail { chunk, word: 0, ranked: 0 }, resumes);
            match copied {
                Ok(0) => return Ok(batch.iter().step_by(2).map(|&word| CellWord(word).address()).collect()),
                Ok(_) => resumes = true,
                Err(refusal) => {
                    for &word in batch.iter().step_by(2).filter(|&&word| word != 0) {
                        arena.release(Held::Record(CellWord(word).address()), false).expect("released");
                    }
                    return Err(refusal);
                }
            }
        }
    }

    /// Replaces sides of the parsed tree `of` as JavaScript does: `sides`, each
    /// a node, its side, where it starts in the source and the cells of its
    /// row, whose counts are the row's, in the order of the list.
    fn replace(built: &mut Builder, of: &Parsed, sides: Vec<(NodeId, TriviaSide, u32, Vec<CellWord>)>) {
        let mut words = vec![narrow(sides.len())];
        for (node, side, offset, cells) in sides {
            let row: Vec<u32> = std::iter::once(narrow(cells.len())).chain(cells.iter().map(|cell| cell.0)).collect();
            let row = if cells.is_empty() { CellWord(0) } else { ListCell::word(built.place(&row, 1)).expect("a row") };
            words.extend(Replaced { node, side, offset, row }.words());
        }
        let list = built.place(&words, 1);
        built.arena.words_mut(of.side, 2).expect("its side record")[1] = ListCell::word(list).expect("a list").0;
    }

    /// A parsed tree with sides replaced: the first item's leading side by a
    /// record a builder placed, a comment of another tree and the comment that
    /// parsing placed there, the node's own trailing side by text a builder
    /// wrote, a leaf's by nothing, and the last item's.
    fn edited(built: &mut Builder) -> (Parsed, Parsed) {
        let (one, other) = (parsed(&mut built.arena), parse(&mut built.arena, "// other", &node(0..8, vec![Leaf(0..8)])));
        let text = BuiltWriter::new(&mut built.arena).text_ref(LEAF, "// a").expect("a TextRef");
        let placed = built.place(&[header(PAIR, 0), 0, 0, 0], 1);
        for at in [one.records[INNER], other.records[0]] {
            built.arena.hold(at).expect("held by a row");
        }
        let record = |n: usize| NodeId::record(one.records[n].0);
        let sides = vec![
            (record(FIRST), TriviaSide::Leading, 5, vec![cell(placed), cell(other.records[0]), member(), cell(one.records[INNER])]),
            (record(NODE), TriviaSide::Trailing, 30, vec![cell(text)]),
            (NodeId::leaf(one.records[NODE].0, 3, 2), TriviaSide::Trailing, 30, vec![]),
            (record(LAST), TriviaSide::Trailing, 44, vec![member()]),
        ];
        replace(built, &one, sides);
        (one, other)
    }

    #[test]
    fn a_node_copied_after_a_write_inside_it_holds_its_own_of_what_the_write_gave() {
        let mut built = Builder::new();
        let (one, other) = edited(&mut built);
        let copy = copy_all(&mut built.arena, &[one.records[NODE]]).expect("copied")[0];
        let ((original, own), (copied, met)) = (spelled(&built.arena, one.records[NODE]), spelled(&built.arena, copy));
        assert_eq!(copied, original);
        assert!(met.iter().all(|at| !own.contains(at)), "no entry is both's");
        let made = RunNodes::read_of(&built.arena, copy).expect("a source side record");
        let ranges = replaced_list_of_read(&built.arena, made).expect("a source side record").map(|(_, list)| Replaced::read(&built.arena, list).expect("its ranges")).expect("a list");
        assert_eq!(ranges.iter().map(|range| (range.offset, range.side)).collect::<Vec<_>>(), [(5, TriviaSide::Leading), (30, TriviaSide::Trailing), (30, TriviaSide::Trailing)], "the last item's is not under the node");
        assert!(ranges.is_sorted_by_key(|range| (range.offset, range.node)));
        let row: Vec<Address> = RowFields::row_cells(&built.arena, ranges[0].row).expect("a row").map(CellWord::address).collect();
        let read_of = |at: Address| RunNodes::read_of(&built.arena, at).expect("a source side record");
        assert!(!built.arena.parsed_chunk(row[0].chunk()), "a builder's record is a builder's");
        assert!(![other.side, one.side, made].contains(&read_of(row[1])), "another tree's comment has a source side record of its own");
        assert!(![other.side, one.side, made, read_of(row[1])].contains(&read_of(row[3])), "and so has the comment parsing placed there, which the copies' source side record holds");
    }

    #[test]
    fn a_node_copied_after_a_write_inside_it_is_released_whole_at_any_point_of_the_copy() {
        for calls in 1.. {
            let mut built = Builder::new();
            let (one, other) = edited(&mut built);
            let counts = |arena: &mut ArenaChunks| -> Vec<u8> { one.records.iter().chain(&other.records).map(|&at| arena.count_of(at).expect("a count")).collect() };
            let before = (parsed_live(&built.arena), built.arena.live_entries(), counts(&mut built.arena));
            let mut batch = [cell(one.records[NODE]).0, held::RECORD];
            let mut wants = 1;
            for call in 0..calls {
                let chunk = built.arena.alloc_words(wants.max(2)).expect("a chunk").chunk;
                wants = built.arena.copy_built(&mut batch, &mut Tail { chunk, word: 0, ranked: 0 }, call > 0).expect("goes on");
                if wants == 0 {
                    break;
                }
            }
            assert_ne!(batch[0], 0, "the parsed records are copied in the first call");
            built.arena.release(Held::Record(CellWord(batch[0]).address()), false).expect("released");
            assert_eq!((parsed_live(&built.arena), built.arena.live_entries(), counts(&mut built.arena)), before, "after {calls} calls");
            if wants == 0 {
                assert!(calls > 1, "the builder's record waited for room");
                break;
            }
        }
    }

    #[test]
    fn a_batch_copies_the_records_of_each_tree_together_and_a_record_asked_for_twice_twice() {
        let mut built = Builder::new();
        let (one, other) = (parsed(&mut built.arena), parsed(&mut built.arena));
        let list = built.place(&[2, cell(other.records[LAST]).0, cell(one.records[LAST]).0 | 2], 1);
        built.arena.hold(other.records[LAST]).expect("held by the list");
        built.arena.hold(one.records[LAST]).expect("held by the list");
        let root = built.place(&[header(PAIR, 0), 0, 0, ListCell::word(list).expect("a list").0], OWNED | 1);
        let asked = [one.records[NODE], root, other.records[NODE], one.records[NODE]];
        let copies = copy_all(&mut built.arena, &asked).expect("copied");
        for (&original, &copy) in asked.iter().zip(&copies) {
            assert_eq!(spelled(&built.arena, copy).0, spelled(&built.arena, original).0);
        }
        let items: Vec<CellWord> = ListCell::of_word(CellWord(built.arena.words(copies[1], 4).expect("the root")[3]), &built.arena).expect("a list").cells(&built.arena).expect("its items").collect();
        assert_eq!(items[1].edges(), 2, "the edges its holder changed");
        let read_of = |at: Address| RunNodes::read_of(&built.arena, at).expect("a source side record");
        assert_eq!([read_of(items[1].address()), read_of(copies[3])], [read_of(copies[0]); 2]);
        assert_eq!(read_of(items[0].address()), read_of(copies[2]));
        assert_ne!(read_of(copies[0]), read_of(copies[2]));
        assert_ne!(copies[0], copies[3]);
    }
}
