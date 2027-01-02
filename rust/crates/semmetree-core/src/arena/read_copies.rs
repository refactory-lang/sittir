//! Copies of a read's records (`copy`), and the parsed trees tests make of
//! nodes and their bytes.

use std::ops::Range;

use super::cell::{header, kind_field, CellWord, ListCell};
use super::copy::Tail;
use super::count::tests::{freed_numbers, Builder, ParsedRoot, LEAF, PAIR};
use super::count::{held, Held, OWNED};
use super::side::{read_source, RowFields, SideRecord};
use super::{text_span, Address, ArenaChunks, ArenaError, ArenaRead, ChunkKind, ParsedWriter, RecordSpace, TextRef, CHUNK_WORDS, LONG_RUN_WORDS, MAX_BUILT_CHUNKS};
use crate::slot::ChangedEdges;
use crate::trivia_table::TriviaSide;
use crate::types::{narrow, KindId, Span};

/// What lies under a node of a test's source, in document order.
pub(in crate::arena) enum Under {
    /// A node the record's cell names.
    Child(Node),
    /// An item of the record's list.
    Item(Node),
    /// A leaf of the record's list, by its bytes.
    Leaf(Range<u32>),
    /// A comment, whose texts are its own, which a side holds.
    Comment(Node),
    /// An error, whose text is a slice of the source, which a side holds.
    Error(Node),
}
use Under::{Child, Comment, Error, Item, Leaf};

/// A node of a test's source: its bytes and what lies under it.
pub(in crate::arena) struct Node {
    bytes: Range<u32>,
    under: Vec<Under>,
}

pub(in crate::arena) fn node(bytes: Range<u32>, under: Vec<Under>) -> Node {
    Node { bytes, under }
}

/// An entry `parse_with` places on a side: one of the source's records, by
/// its number in document order, or a layout member.
#[derive(Clone, Copy)]
pub(in crate::arena) enum Entry {
    Record(usize),
    Member,
}

/// A parsed tree: its read's own side record, and its records in document
/// order, the root's first.
pub(in crate::arena) struct Parsed {
    pub side: Address,
    pub records: Vec<Address>,
}

impl Parsed {
    /// Lets go of the tree as its handle does: of its root, and of its
    /// read's own side record, which no record names.
    pub fn release(&self, arena: &mut ArenaChunks) {
        ParsedRoot { root: self.records[0], read: self.side }.release(arena);
    }
}

fn member() -> CellWord {
    CellWord::unit(KindId(9)).expect("a unit")
}

pub(in crate::arena) fn cell(at: Address) -> CellWord {
    CellWord::of(at, ChangedEdges::default()).expect("a cell")
}

/// What `write_node` wrote: each record, and the position of each value
/// with a text of its own.
#[derive(Default)]
struct Written {
    records: Vec<Address>,
    positions: Vec<(Address, Span)>,
}

/// Writes `node` of the source `text`, one inside a comment when `own`,
/// that comment's own text and where it starts.
fn write_node(writer: &mut ParsedWriter<'_>, text: &str, node: &Node, own: Option<(TextRef, u32)>, written: &mut Written) -> Address {
    let at = writer.alloc(4).expect("a record");
    written.records.push(at);
    let bytes = |bytes: &Range<u32>| Span { start: bytes.start, end: bytes.end };
    let within = |bytes: Span| own.map_or(bytes, |(_, start)| Span { start: bytes.start - start, end: bytes.end - start });
    let entry = own.map(|(text, _)| text.entry());
    let (mut child, mut list) = (0, vec![0]);
    for under in &node.under {
        match under {
            Child(node) => child = cell(write_node(writer, text, node, own, written)).0,
            Item(node) => list.push(cell(write_node(writer, text, node, own, written)).0),
            Leaf(held) => {
                let leaf = writer.read_text_ref(LEAF, entry, within(bytes(held))).expect("a TextRef");
                if own.is_some() {
                    written.positions.push((leaf, bytes(held)));
                }
                list.push(cell(leaf).0);
            }
            Comment(node) => {
                let own = writer.kept_text(&text.as_bytes()[bytes(&node.bytes).range()]).expect("a text of its own");
                write_node(writer, text, node, Some((own, node.bytes.start)), written);
            }
            Error(node) => drop(write_node(writer, text, node, None, written)),
        }
    }
    list[0] = narrow(list.len() - 1);
    let list = if list[0] == 0 { CellWord(0) } else { ListCell::word(writer.push(&list).expect("a run")).expect("a list cell") };
    if own.is_some() {
        written.positions.push((at, bytes(&node.bytes)));
    }
    let span = writer.slice(KindId::BLANK, entry, within(bytes(&node.bytes))).expect("a span");
    if own.is_none_or(|(text, _)| text != span) {
        writer.holds_text(span.entry()).expect("held by the side record's span");
    }
    let side = SideRecord { at: Some(span), ..SideRecord::default() }.write_in(writer).expect("its side record");
    writer.words_mut(at, 4).expect("its words").copy_from_slice(&[header(PAIR, 0), side.0, child, list.0]);
    at
}

/// `text` parsed as `root`, each of `sides` placed on a record by its
/// number: the one owner of each comment and error it holds.
pub(in crate::arena) fn parse_with(arena: &mut ArenaChunks, text: &str, root: &Node, sides: &[(usize, TriviaSide, &[Entry])]) -> Parsed {
    let source = arena.intern(text).expect("a source");
    let mut writer = ParsedWriter::new(arena);
    let read = writer.open_read(source).expect("its side record");
    let mut written = Written::default();
    let at = write_node(&mut writer, text, root, None, &mut written);
    let Written { records, positions } = written;
    for &(holder, side, entries) in sides {
        let cells: Vec<CellWord> = entries
            .iter()
            .map(|entry| match *entry {
                Entry::Record(n) => cell(records[n]),
                Entry::Member => member(),
            })
            .collect();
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
/// record met again is its number among those met; a `TextRef` is what it
/// names.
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
        format!("{:x}{cells:?}{}", words[0], self.side(Address(words[1])))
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

    fn side(&mut self, side: Address) -> String {
        if side == Address::NONE {
            return String::new();
        }
        self.met.push(side);
        let mut fields = SideRecord::read(self.arena, side).expect("a side record");
        self.met.extend(fields.rows.next);
        let rows: Vec<String> = fields.rows.cells().map(|cell| self.list(cell)).collect();
        let keys: Vec<u32> = fields.rows.sites.iter().map(|&(key, _)| key).collect();
        let bytes = fields.at.take().map(|at| (at.entry(), text_span(at)));
        fields.rows = RowFields::default();
        let rest = if fields.is_empty() { String::new() } else { format!("{fields:?}") };
        format!("({bytes:?}{rest}{rows:?}{keys:?})")
    }
}

/// The live entries in the chunk open for reads' records, which holds every
/// record a read of these fixtures writes.
pub(in crate::arena) fn parsed_live(arena: &ArenaChunks) -> usize {
    arena.reads.and_then(|(chunk, _)| Some((chunk, arena.allocation(chunk)?))).map_or(0, |open| arena.live_entries(&[open]))
}

/// The live entries of every other words chunk, which builders wrote.
pub(in crate::arena) fn built_live(arena: &ArenaChunks) -> usize {
    arena.live_entries(&arena.word_chunks()) - parsed_live(arena)
}

fn spelled(arena: &ArenaChunks, at: Address) -> (String, Vec<Address>) {
    let mut spelling = Spelling::of(arena);
    (spelling.record(at), spelling.met)
}

pub(in crate::arena) const TEXT: &str = "0123456789 123456789 123456789 123456789 1234";

/// A root whose cell names a node, with a comment and an item after it.
/// Under the node lie a comment that leads its first item, an item with
/// a node of its own that a comment trails, and a leaf; the comment after
/// the node trails it, and the item after that has an error on its inner
/// side and a node of its own. The numbers are the records' in document order.
pub(in crate::arena) const NODE: usize = 1;
const INNER: usize = 2;
const FIRST: usize = 3;
const BESIDE: usize = 7;
pub(in crate::arena) const LAST: usize = 8;

fn tree() -> Node {
    let first = node(10..14, vec![Leaf(10..12)]);
    let second = node(15..20, vec![Child(node(16..19, vec![]))]);
    let held = node(0..30, vec![Comment(node(5..9, vec![Leaf(7..9)])), Item(first), Item(second), Comment(node(22..26, vec![])), Leaf(27..30)]);
    node(0..44, vec![Child(held), Comment(node(31..35, vec![])), Item(node(36..44, vec![Error(node(38..42, vec![])), Child(node(42..44, vec![]))]))])
}

const SIDES: &[(usize, TriviaSide, &[Entry])] = &[
    (FIRST, TriviaSide::Leading, &[Entry::Record(INNER), Entry::Member]),
    (4, TriviaSide::Trailing, &[Entry::Member, Entry::Record(6)]),
    (NODE, TriviaSide::Trailing, &[Entry::Record(BESIDE)]),
    (LAST, TriviaSide::Leading, &[]),
    (LAST, TriviaSide::Inner, &[Entry::Record(9)]),
];

pub(in crate::arena) fn parsed(arena: &mut ArenaChunks) -> Parsed {
    parse_with(arena, TEXT, &tree(), SIDES)
}

/// Copies `asked` as JavaScript does, in chunks of 64 words opened as the
/// copies ask for room, a long run in one of its own; each copy placed so far
/// when a call is refused is released.
pub(in crate::arena) fn copy_all(arena: &mut ArenaChunks, asked: &[Address]) -> Result<Vec<Address>, ArenaError> {
    let mut batch: Vec<u32> = asked.iter().flat_map(|&at| [cell(at).0, held::RECORD]).collect();
    let (mut wants, mut resumes) = (64, false);
    loop {
        let opened = if wants >= LONG_RUN_WORDS { arena.alloc_own_words(wants) } else { arena.alloc_words(wants.max(64)) };
        let mut tail = Tail { chunk: opened.expect("a chunk").chunk, word: 0, ranked: 0 };
        match arena.copy_built(&mut batch, &mut tail, resumes) {
            Ok(0) => return Ok(batch.iter().step_by(2).map(|&word| CellWord(word).address()).collect()),
            Ok(words) => (wants, resumes) = (words, true),
            Err(refusal) => {
                for &word in batch.iter().step_by(2).filter(|&&word| word != 0) {
                    arena.release(Held::Record(CellWord(word).address()), false).expect("released");
                }
                return Err(refusal);
            }
        }
    }
}

/// What is live in `arena`: entries of parsed trees, entries builders placed,
/// and `TextRef`s.
pub(in crate::arena) fn live(arena: &ArenaChunks) -> (usize, usize, u32) {
    (parsed_live(arena), built_live(arena), arena.live_text_refs())
}

#[test]
fn a_copy_spells_what_its_original_does_in_entries_of_its_own_where_builders_write() {
    let mut arena = Builder::new().arena;
    let Parsed { side, records } = parsed(&mut arena);
    let source = read_source(&arena, side).expect("its source");
    let (before, holds) = (parsed_live(&arena), arena.text_holds(source).expect("its holds"));
    let asked = [records[NODE], records[LAST], records[NODE]];
    let copies = copy_all(&mut arena, &asked).expect("copied");
    let mut met = Vec::new();
    for (&original, &copy) in asked.iter().zip(&copies) {
        let ((source, own), (spelled, copied)) = (spelled(&arena, original), spelled(&arena, copy));
        assert_eq!(spelled, source);
        assert!(copied.iter().all(|at| !own.contains(at) && !met.contains(at)), "no entry is an original's and a copy's, or two copies'");
        met.extend(copied);
    }
    met.sort_unstable();
    met.dedup();
    assert_eq!((parsed_live(&arena), built_live(&arena)), (before, met.len()), "the copies' entries lie with the builders'");
    assert_eq!(arena.count_of(side), Ok(1), "no copy names the read");
    for copy in copies {
        arena.release(Held::Record(copy), false).expect("released");
    }
    assert_eq!((parsed_live(&arena), built_live(&arena), arena.text_holds(source)), (before, 0, Ok(holds)));
}

#[test]
fn a_parsed_tree_and_a_copy_of_its_node_are_released_in_either_order() {
    for copy_first in [true, false] {
        let mut arena = Builder::new().arena;
        let tree = parsed(&mut arena);
        let source = read_source(&arena, tree.side).expect("its source");
        let copy = copy_all(&mut arena, &[tree.records[NODE]]).expect("copied")[0];
        let (root, node) = (spelled(&arena, tree.records[0]).0, spelled(&arena, copy).0);
        if copy_first {
            arena.release(Held::Record(copy), false).expect("released");
            assert_eq!(spelled(&arena, tree.records[0]).0, root);
            tree.release(&mut arena);
        } else {
            tree.release(&mut arena);
            assert!(tree.records.iter().chain([&tree.side]).all(|&at| arena.released(at) || arena.freed(at.chunk())), "a copy keeps nothing of the parsed tree");
            assert_eq!(spelled(&arena, copy).0, node);
            arena.release(Held::Record(copy), false).expect("released");
        }
        assert_eq!(live(&arena), (0, 0, 0));
        assert!(arena.text_holds(source).is_err(), "the source gone with the last that names it");
    }
}

#[test]
fn a_copy_reads_on_when_its_original_s_chunks_are_freed_and_their_numbers_come_back() {
    let mut arena = Builder::new().arena;
    let tree = parsed(&mut arena);
    let identity = arena.read_identity(tree.side).expect("a live tree");
    arena.reads = None;
    let copy = copy_all(&mut arena, &[tree.records[NODE]]).expect("copied")[0];
    let node = spelled(&arena, copy).0;
    freed_numbers(&mut arena);
    tree.release(&mut arena);
    assert_eq!(freed_numbers(&mut arena), [tree.side.chunk()], "the parsed records, not the source or the TextRefs, which the copy names");
    arena.chunks.resize_with(MAX_BUILT_CHUNKS as usize, || None);
    arena.allocations.resize(MAX_BUILT_CHUNKS as usize, identity.allocation);
    arena.free.retain(|&chunk| chunk == tree.side.chunk());
    arena.reads = None;
    let next = parsed(&mut arena);
    assert_eq!(next.side, tree.side, "the next tree's own side record lies where the first one's did");
    assert!(arena.live_read(identity).is_err());
    assert_eq!(spelled(&arena, copy).0, node);
    let stays = spelled(&arena, next.records[0]).0;
    arena.release(Held::Record(copy), false).expect("released");
    assert_eq!(spelled(&arena, next.records[0]).0, stays);
}

#[test]
fn a_copy_of_a_copy_is_whole_and_reads_on_when_the_tree_and_the_first_copy_are_gone() {
    let mut arena = Builder::new().arena;
    let tree = parsed(&mut arena);
    let source = read_source(&arena, tree.side).expect("its source");
    let node = spelled(&arena, tree.records[NODE]).0;
    let first = copy_all(&mut arena, &[tree.records[NODE]]).expect("copied")[0];
    let second = copy_all(&mut arena, &[first]).expect("copied")[0];
    tree.release(&mut arena);
    let ((one, own), (other, copied)) = (spelled(&arena, first), spelled(&arena, second));
    assert_eq!((&one, &other), (&node, &node));
    assert!(copied.iter().all(|at| !own.contains(at)), "no entry is both copies'");
    arena.release(Held::Record(first), false).expect("released");
    assert_eq!(spelled(&arena, second).0, node);
    arena.release(Held::Record(second), false).expect("released");
    assert_eq!(live(&arena), (0, 0, 0));
    assert!(arena.text_holds(source).is_err(), "the source gone with the last that names it");
}

/// An extra no reader reads has a kind with no shape, so its record is its
/// text alone.
#[test]
fn an_extra_of_a_kind_with_no_shape_is_copied_and_released_alone_and_with_the_side_that_holds_it() {
    const EXTRA: KindId = KindId(99);
    let mut arena = Builder::new().arena;
    let tree = parsed(&mut arena);
    let extra = tree.records[BESIDE];
    arena.words_mut(extra, 1).expect("its header")[0] = header(EXTRA, 0);
    let copies = copy_all(&mut arena, &[extra, tree.records[NODE]]).expect("copied");
    tree.release(&mut arena);
    assert_eq!(kind_field(arena.word(copies[0]).expect("its header")), EXTRA);
    assert_eq!(super::record_bytes(&arena, super::Holder::NONE, copies[0]).and_then(|bytes| bytes.text(&arena)), Ok(&TEXT.as_bytes()[31..35]));
    for copy in copies {
        arena.release(Held::Record(copy), false).expect("released");
    }
    assert_eq!(live(&arena), (0, 0, 0));
}

#[test]
fn a_refused_copy_gives_back_all_it_took() {
    let mut arena = Builder::new().arena;
    let Parsed { side, records } = parsed(&mut arena);
    let other = parsed(&mut arena);
    other.release(&mut arena);
    let source = read_source(&arena, side).expect("its source");
    let counted = |arena: &mut ArenaChunks| -> Vec<u8> { records.iter().map(|&at| arena.count_of(at).expect("a count")).collect() };
    let before = (live(&arena), arena.text_holds(source), counted(&mut arena));
    assert_eq!(copy_all(&mut arena, &[records[NODE], other.records[0]]), Err(ArenaError::Released(other.records[0])));
    assert_eq!((live(&arena), arena.text_holds(source), counted(&mut arena)), before);
    assert!(copy_all(&mut arena, &[side]).is_err(), "a read's own side record is no record");
    assert_eq!((live(&arena), arena.text_holds(source), counted(&mut arena)), before);
    assert_eq!(copy_all(&mut arena, &[records[NODE]]).map(|copies| spelled(&arena, copies[0]).0), Ok(spelled(&arena, records[NODE]).0), "and the next copy is whole");
}

#[test]
fn a_list_past_a_chunk_s_words_is_copied_with_the_record_its_last_item_names() {
    let mut arena = Builder::new().arena;
    let items = (0..CHUNK_WORDS + 300).map(|_| Leaf(1..2)).chain([Item(node(3..4, vec![Leaf(3..4)]))]).collect();
    let tree = parse(&mut arena, TEXT, &node(0..44, items));
    let copy = copy_all(&mut arena, &[tree.records[0]]).expect("copied")[0];
    assert!(spelled(&arena, copy).0 == spelled(&arena, tree.records[0]).0, "the lists differ");
    tree.release(&mut arena);
    arena.release(Held::Record(copy), false).expect("released");
    assert_eq!(live(&arena), (0, 0, 0));
}

#[test]
fn a_batch_copies_records_of_several_trees_and_one_asked_for_twice_twice() {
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
    assert_ne!(copies[0], copies[3]);
}

/// The shapes of the tests' records, each of a named kind.
pub(in crate::arena) fn shape_of(arena: &ArenaChunks) -> super::ReadShape {
    (arena.shape, |_| true)
}

#[test]
fn the_values_of_a_record_reach_as_far_as_the_first_and_last_do_where_only_what_those_hold_stands_past_them() {
    let sides: &[(usize, TriviaSide, &[Entry])] = &[(2, TriviaSide::Leading, &[Entry::Record(1)]), (3, TriviaSide::Trailing, &[Entry::Record(4)])];
    for (bytes, reach) in [(5..20, 10..18), (4..20, 4..18), (5..21, 10..21), (4..21, 4..21)] {
        let mut arena = Builder::new().arena;
        let under = vec![Comment(node(5..9, vec![])), Item(node(10..14, vec![])), Item(node(15..18, vec![])), Comment(node(19..20, vec![]))];
        let tree = parse_with(&mut arena, TEXT, &node(bytes.clone(), under), sides);
        let found = super::standing::value_reach(&arena, shape_of(&arena), (tree.records[0], super::Holder::NONE));
        assert_eq!(found, Ok(Span { start: reach.start, end: reach.end }), "{bytes:?}");
    }
}

/// What `Holder::check` refuses (`read-debug-checks`): each test hands a
/// reader a holder or a start that is not the value's.
#[cfg(feature = "read-debug-checks")]
mod holder_checks {
    use super::super::{Holder, NamedBytes, RunNodes, RunTable, TextPlace};
    use super::*;

    /// Two records of the root's list, the second with a child.
    fn two_records(arena: &mut ArenaChunks) -> Parsed {
        parse_with(arena, TEXT, &node(0..44, vec![Item(node(0..6, Vec::new())), Item(node(10..30, vec![Child(node(12..14, Vec::new()))]))]), &[])
    }

    fn read_under(arena: &ArenaChunks, holder: Address, at: Address) {
        let holder = Holder::of(arena, Holder::NONE, holder).expect("the holder");
        super::super::record_bytes(arena, holder, at).expect("its bytes");
    }

    #[test]
    fn a_record_is_read_under_the_one_that_holds_it() {
        let mut arena = Builder::new().arena;
        let Parsed { records, .. } = two_records(&mut arena);
        for (holder, at) in [(0, 1), (0, 2), (2, 3)] {
            read_under(&arena, records[holder], records[at]);
        }
    }

    #[test]
    #[should_panic(expected = "holds no value at")]
    fn a_record_is_refused_under_the_one_written_before_its_holder() {
        let mut arena = Builder::new().arena;
        let Parsed { records, .. } = two_records(&mut arena);
        read_under(&arena, records[1], records[3]);
    }

    #[test]
    #[should_panic(expected = "holds no value at")]
    fn a_record_is_refused_under_one_with_a_long_list_that_does_not_name_it() {
        let mut arena = Builder::new().arena;
        let long = (0..300).map(|_| Leaf(1..2)).collect();
        let Parsed { records, .. } = parse_with(&mut arena, TEXT, &node(0..44, vec![Item(node(0..6, long)), Item(node(10..30, Vec::new()))]), &[]);
        read_under(&arena, records[1], records[2]);
    }

    fn walk_from(shifted: u32) {
        let mut arena = Builder::new().arena;
        let Parsed { records, side } = two_records(&mut arena);
        let source = read_source(&arena, side).expect("its source");
        let bytes = NamedBytes::of(&arena, source, Some(side)).expect("its bytes");
        let place = TextPlace { entry: source, start: 10 + shifted };
        RunNodes::holding(&arena, bytes, (records[2], Some(place)), &RunTable::default(), shape_of(&arena)).map(drop).expect("its node");
    }

    #[test]
    fn a_walk_starts_where_its_caller_says_the_record_does() {
        walk_from(0);
    }

    #[test]
    #[should_panic(expected = "its namer said")]
    fn a_walk_is_refused_from_a_record_that_starts_elsewhere_than_its_caller_says() {
        walk_from(1);
    }
}
