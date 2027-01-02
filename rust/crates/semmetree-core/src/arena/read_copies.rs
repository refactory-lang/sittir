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

/// What a print that copied the `len` bytes at `from` of the text at
/// `source` to `out` of its output leaves.
pub(in crate::arena) fn copied_to(arena: &ArenaChunks, source: Address, pieces: &[(usize, usize, usize)]) -> crate::spacing::Placed {
    let text = arena.entry_text(source).expect("the source").as_ptr() as usize;
    crate::spacing::Placed { copies: pieces.iter().map(|&(from, out, len)| crate::spacing::Copied { from: text + from, out, len }).collect(), ..crate::spacing::Placed::default() }
}

/// The shapes of the tests' records, each of a named kind.
pub(in crate::arena) fn shape_of(arena: &ArenaChunks) -> super::ReadShape {
    (arena.shape, |_| true)
}

/// Has `records`, the subtrees one changed record of the tree at `owner`
/// holds, move onto the output at `to`.
pub(in crate::arena) fn move_whole(arena: &mut ArenaChunks, owner: Address, to: Address, records: &[Address]) -> Result<Option<Vec<u32>>, super::ArenaError> {
    let holders = [[0, u32::MAX, u32::try_from(records.len()).expect("a count"), 0, 0, 0]];
    arena.move_to_output(shape_of(arena), owner, to, super::publish::Unchanged { holders: &holders, records, ..super::publish::Unchanged::default() }, &[])
}

/// `records` as parts of a tree, `holders` those that hold them.
pub(in crate::arena) const fn parts<'a>(records: &'a [Address], holders: &'a [Address]) -> super::publish::Parts<'a> {
    super::publish::Parts { records, holders }
}

/// A copy of the tree's `NODE`, and the output of a print that copied its
/// bytes two bytes on, kept with the caller's hold.
pub(in crate::arena) fn printed_copy(arena: &mut ArenaChunks, tree: &Parsed) -> (Address, Address) {
    let copy = copy_all(arena, &[tree.records[NODE]]).expect("copied")[0];
    let source = read_source(arena, tree.side).expect("its source");
    let out = format!("xx{}yy{}", &TEXT[..30], copy.0);
    let placed = copied_to(arena, source, &[(0, 2, 30)]);
    let to = arena.keep_output(out.as_bytes(), placed, crate::line_endings::BreakSpelling::Lf).expect("room").expect("kept");
    (copy, to)
}

#[test]
fn a_copy_s_spans_and_leaves_move_onto_an_output_that_copied_its_bytes() {
    let mut arena = Builder::new().arena;
    let tree = parsed(&mut arena);
    let source = read_source(&arena, tree.side).expect("its source");
    let read_holds = arena.text_holds(source).expect("its holds");
    let (copy, to) = printed_copy(&mut arena, &tree);
    let copy_holds = arena.text_holds(source).expect("its holds") - read_holds;
    assert_eq!(move_whole(&mut arena, copy, to, &[copy]), Ok(Some(Vec::new())));
    assert_eq!((arena.text_holds(source), arena.text_holds(to), arena.moves_wait()), (Ok(read_holds + copy_holds - 1), Ok(3), true), "the print moves its root alone");
    arena.finish_moves(copy, None).expect("moved");
    let bytes = super::side::record_bytes(&arena, super::Holder::NONE, copy).expect("its bytes");
    assert_eq!((bytes.entry, bytes.span, bytes.text(&arena)), (to, Span { start: 2, end: 32 }, Ok(&TEXT.as_bytes()[..30])));
    assert_eq!((arena.text_holds(source), arena.text_holds(to), arena.moves_wait()), (Ok(read_holds), Ok(copy_holds + 1), false), "each span and leaf gave its hold of the source for one of the output");
    assert_eq!(move_whole(&mut arena, copy, to, &[copy]), Ok(None), "an output that was moved onto already");
    assert_eq!(arena.text_holds(to), Ok(copy_holds + 1));
    arena.release(Held::Record(copy), false).expect("released");
    arena.release(Held::Text(to), false).expect("the caller's hold");
    assert!(arena.text_holds(to).is_err(), "the output gone with the last that names it");
    tree.release(&mut arena);
    assert_eq!(live(&arena), (0, 0, 0));
}

/// The text of each record and each leaf slice of the tree at `at`, those its
/// sides hold among them, wherever the slice lies.
pub(in crate::arena) fn texts(arena: &ArenaChunks, at: Address) -> Vec<String> {
    let text = |(entry, bytes): (Address, Range<u32>)| String::from_utf8_lossy(&arena.entry_text(entry).expect("its text")[bytes.start as usize..bytes.end as usize]).into_owned();
    slices(arena, at).into_iter().map(text).collect()
}

/// Whether something inside the tree at `at` lies in the text at `entry`,
/// whatever its root does.
pub(in crate::arena) fn inside_lies_in(arena: &ArenaChunks, at: Address, entry: Address) -> bool {
    slices(arena, at)[1..].iter().any(|(at, _)| *at == entry)
}

/// The slices `texts` reads, the root's first: the text each lies in and its
/// bytes there.
pub(in crate::arena) fn slices(arena: &ArenaChunks, at: Address) -> Vec<(Address, Range<u32>)> {
    let (mut slices, mut records) = (Vec::new(), vec![at]);
    while let Some(at) = records.pop() {
        if let Ok(bytes) = super::side::record_bytes(arena, super::Holder::NONE, at) {
            slices.push((bytes.entry, bytes.span.start..bytes.span.end));
        }
        let mut cells = Vec::new();
        let shape = arena.record_layout(at, arena.header_kind(at).expect("a kind")).expect("a layout").expect("a shape");
        super::cell::record_cells(arena, at, shape, super::cell::Lists::Items, |_, _, word| {
            cells.push(word);
            Ok(())
        })
        .expect("its cells");
        if let (_, _, Some(rows)) = RowFields::of_record(arena, at).expect("its sides") {
            for row in rows.cells().filter(|row| row.0 != 0) {
                cells.extend(RowFields::row_cells(arena, row).expect("a row"));
            }
        }
        for cell in cells {
            match super::Cell::decode(cell, arena).expect("a cell") {
                super::Cell::Child { at, .. } => records.push(at),
                super::Cell::Leaf { text, .. } | super::Cell::NamedLeaf { text, .. } | super::Cell::Text { text } => {
                    if let TextRef::Slice { entry, offset, len, .. } = arena.text_ref_at(text).expect("a TextRef") {
                        slices.push((entry, offset..offset + len));
                    }
                }
                super::Cell::Absent | super::Cell::Unit { .. } => {}
            }
        }
    }
    slices
}

#[test]
fn moves_end_where_they_do_at_once_when_each_turn_visits_one_cell_and_the_tree_reads_the_same_between() {
    let mut arena = Builder::new().arena;
    let tree = parsed(&mut arena);
    let ((one, to), (other, at)) = (printed_copy(&mut arena, &tree), printed_copy(&mut arena, &tree));
    let read = texts(&arena, one);
    assert!(read.len() > 5, "{read:?}");
    let kept = |arena: &mut ArenaChunks, to: Address| arena.text_holds(to).expect("its holds");
    let placed = copied_to(&arena, read_source(&arena, tree.side).expect("its source"), &[(0, 2, 30)]);
    arena.output = Some(super::publish::Output::of(to, placed.copies));
    assert_eq!(move_whole(&mut arena, one, to, &[one]), Ok(Some(Vec::new())));
    let mut turns = 0;
    while arena.moves_wait() {
        let mut budget = 1;
        assert_eq!((arena.move_on(&mut budget), budget), (Ok(()), 0));
        assert_eq!(texts(&arena, one), read, "after turn {turns}");
        turns += 1;
    }
    assert!(turns > 5, "{turns} turns");
    let placed = copied_to(&arena, read_source(&arena, tree.side).expect("its source"), &[(0, 2, 30)]);
    arena.output = Some(super::publish::Output::of(at, placed.copies));
    assert_eq!(move_whole(&mut arena, other, at, &[other]), Ok(Some(Vec::new())));
    let mut budget = usize::MAX;
    arena.move_on(&mut budget).expect("moved");
    assert!(budget > 0, "a turn with room left says so");
    assert_eq!((texts(&arena, other), kept(&mut arena, at)), (read, kept(&mut arena, to)));
}

#[test]
fn what_a_built_record_holds_that_a_print_copied_in_two_pieces_moves_onto_a_text_of_its_own() {
    let mut arena = Builder::new().arena;
    let tree = parsed(&mut arena);
    let source = read_source(&arena, tree.side).expect("its source");
    let copy = copy_all(&mut arena, &[tree.records[NODE]]).expect("copied")[0];
    let (read, stood) = (texts(&arena, copy), super::standing::standing(&arena, shape_of(&arena), copy, false));
    let holds = arena.text_holds(source).expect("its holds");
    let placed = copied_to(&arena, source, &[(0, 2, 12), (12, 20, 18)]);
    let to = arena.keep_output(&[b'x'; 64], placed, crate::line_endings::BreakSpelling::Lf).expect("room").expect("kept");
    let built = super::publish::Unchanged { built_records: &[copy], ..super::publish::Unchanged::default() };
    assert_eq!(arena.move_to_output(shape_of(&arena), copy, to, built, &[]), Ok(Some(Vec::new())));
    assert_eq!(arena.text_holds(source), Ok(holds - 1), "its root has moved");
    arena.finish_moves(copy, None).expect("moved");
    assert_eq!(texts(&arena, copy), read);
    let bytes = super::side::record_bytes(&arena, super::Holder::NONE, copy).expect("its bytes");
    assert_eq!((bytes.span, arena.entry_text(bytes.entry)), (Span { start: 0, end: 30 }, Ok(&TEXT.as_bytes()[..35])), "its own bytes and the comment past them that its last item holds");
    assert_eq!(super::standing::standing(&arena, shape_of(&arena), copy, false), stood);
    tree.release(&mut arena);
    assert!(arena.text_holds(source).is_err(), "nothing of the copy names the source any more");
    arena.release(Held::Record(copy), false).expect("released");
    arena.release(Held::Text(to), false).expect("the caller's hold");
    assert_eq!(live(&arena), (0, 0, 0));
}

#[test]
fn the_values_of_a_record_reach_as_far_as_the_first_and_last_do_where_only_what_those_hold_stands_past_them() {
    let sides: &[(usize, TriviaSide, &[Entry])] = &[(2, TriviaSide::Leading, &[Entry::Record(1)]), (3, TriviaSide::Trailing, &[Entry::Record(4)])];
    for (bytes, reach) in [(5..20, 10..18), (4..20, 4..18), (5..21, 10..21), (4..21, 4..21)] {
        let mut arena = Builder::new().arena;
        let under = vec![Comment(node(5..9, vec![])), Item(node(10..14, vec![])), Item(node(15..18, vec![])), Comment(node(19..20, vec![]))];
        let tree = parse_with(&mut arena, TEXT, &node(bytes.clone(), under), sides);
        let found = super::standing::value_reach(&arena, shape_of(&arena), (tree.records[0], super::Holder::NONE), &mut Vec::new());
        assert_eq!(found, Ok(Span { start: reach.start, end: reach.end }), "{bytes:?}");
    }
}

#[test]
fn a_part_finishes_the_moves_of_what_it_holds_and_of_the_subtree_it_lies_in_alone() {
    let mut arena = Builder::new().arena;
    let tree = parsed(&mut arena);
    let source = read_source(&arena, tree.side).expect("its source");
    let copies = copy_all(&mut arena, &[tree.records[NODE], tree.records[LAST]]).expect("copied");
    let owner = copies[0];
    let out = format!("xx{}yy{}", &TEXT[..30], &TEXT[36..44]);
    let placed = copied_to(&arena, source, &[(0, 2, 30), (36, 34, 8)]);
    let to = arena.keep_output(out.as_bytes(), placed, crate::line_endings::BreakSpelling::Lf).expect("room").expect("kept");
    let read = [texts(&arena, copies[0]), texts(&arena, copies[1])];
    let waits = |arena: &ArenaChunks| [copies[0], copies[1]].map(|at| inside_lies_in(arena, at, source));
    assert_eq!(move_whole(&mut arena, owner, to, &copies), Ok(Some(Vec::new())));
    assert_eq!((arena.finish_moves(owner, Some(parts(&[copies[1]], &[]))), waits(&arena)), (Ok(false), [true, false]));
    assert_eq!((arena.finish_moves(owner, Some(parts(&[copies[1]], &[]))), waits(&arena)), (Ok(false), [true, false]), "moved already");
    let mut inside = Vec::new();
    let shape = arena.record_layout(copies[0], arena.header_kind(copies[0]).expect("a kind")).expect("a layout").expect("a shape");
    super::cell::record_cells(&arena, copies[0], shape, super::cell::Lists::Items, |_, _, word| {
        if let super::Cell::Child { at, .. } = super::Cell::decode(word, &arena)? {
            inside.push(at);
        }
        Ok(())
    })
    .expect("its cells");
    assert_eq!((arena.finish_moves(owner, Some(parts(&inside[..1], &copies[..1]))), waits(&arena), arena.moves_wait()), (Ok(true), [false, false], false), "the subtree it lies in");
    assert_eq!([texts(&arena, copies[0]), texts(&arena, copies[1])], read);
}

#[test]
fn a_tree_released_before_its_moves_ended_takes_them_with_it() {
    for turns in 0..6 {
        let mut arena = Builder::new().arena;
        let tree = parsed(&mut arena);
        let (copy, to) = printed_copy(&mut arena, &tree);
        assert_eq!(move_whole(&mut arena, copy, to, &[copy]), Ok(Some(Vec::new())));
        arena.release(Held::Text(to), false).expect("the caller's hold");
        for _ in 0..turns {
            arena.move_on(&mut 1).expect("moved");
        }
        arena.release(Held::Record(copy), false).expect("released");
        assert!(!arena.moves_wait());
        assert!(arena.text_holds(to).is_err(), "the output gone with the tree after {turns} turns");
        tree.release(&mut arena);
        assert_eq!(live(&arena), (0, 0, 0));
    }
}

#[test]
fn a_tree_that_finishes_its_moves_leaves_another_s_and_turns_take_each_tree_in_turn() {
    let mut arena = Builder::new().arena;
    let tree = parsed(&mut arena);
    let source = read_source(&arena, tree.side).expect("its source");
    let trees = [printed_copy(&mut arena, &tree), printed_copy(&mut arena, &tree)];
    for (copy, to) in trees {
        arena.output = Some(super::publish::Output::of(to, copied_to(&arena, source, &[(0, 2, 30)]).copies));
        assert_eq!(move_whole(&mut arena, copy, to, &[copy]), Ok(Some(Vec::new())));
    }
    let holds = |arena: &mut ArenaChunks| trees.map(|(_, to)| arena.text_holds(to).expect("its holds"));
    assert_eq!(holds(&mut arena), [3, 3], "the caller's, the moves' and the root's");
    for _ in 0..8 {
        arena.move_on(&mut 1).expect("moved");
    }
    let begun = holds(&mut arena);
    assert!(begun[0] > 3 && begun[0] == begun[1], "turns each: {begun:?}");
    arena.finish_moves(trees[1].0, None).expect("moved");
    let [one, other] = holds(&mut arena);
    assert_eq!((one, arena.moves_wait()), (begun[0], true));
    arena.finish_moves(trees[1].0, None).expect("nothing left");
    arena.finish_moves(trees[0].0, None).expect("moved");
    assert_eq!((holds(&mut arena), arena.moves_wait()), ([other, other], false));
}

#[test]
fn a_subtree_an_output_copied_in_two_pieces_or_not_at_all_stays_where_it_is() {
    for pieces in [&[(0, 2, 12), (12, 20, 18)][..], &[(31, 0, 13)]] {
        let mut arena = Builder::new().arena;
        let tree = parsed(&mut arena);
        let source = read_source(&arena, tree.side).expect("its source");
        let copy = copy_all(&mut arena, &[tree.records[NODE]]).expect("copied")[0];
        let (holds, spelling) = (arena.text_holds(source), spelled(&arena, copy).0);
        let placed = copied_to(&arena, source, pieces);
        let to = arena.keep_output(&[b'x'; 64], placed, crate::line_endings::BreakSpelling::Lf).expect("room").expect("kept");
        assert_eq!(move_whole(&mut arena, copy, to, &[copy]), Ok(Some(vec![0])));
        assert_eq!((arena.text_holds(source), spelled(&arena, copy).0), (holds, spelling));
        assert_eq!(move_whole(&mut arena, copy, Address(to.0 + 4), &[copy]), Ok(None), "an output that is not the last one kept");
    }
}

#[test]
fn bytes_a_print_wrote_to_two_places_are_told_by_the_record_that_holds_them_in_each() {
    let mut arena = Builder::new().arena;
    let tree = parsed(&mut arena);
    let source = read_source(&arena, tree.side).expect("its source");
    let copies = copy_all(&mut arena, &[tree.records[NODE], tree.records[NODE], tree.records[LAST]]).expect("copied");
    let read: Vec<_> = copies.iter().map(|&at| texts(&arena, at)).collect();
    let holds = arena.text_holds(source);
    let out = format!("xx{0}yy{0}zz{1}", &TEXT[..30], &TEXT[36..44]);
    let placed = copied_to(&arena, source, &[(0, 34, 30), (36, 66, 8), (0, 2, 30)]);
    let to = arena.keep_output(out.as_bytes(), placed, crate::line_endings::BreakSpelling::Lf).expect("room").expect("kept");
    let moved = |arena: &mut ArenaChunks, holders: &[[u32; 6]], records: &[Address]| arena.move_to_output(shape_of(arena), copies[0], to, super::publish::Unchanged { holders, records, ..super::publish::Unchanged::default() }, &[]);
    let whole = [0, 74, 1, 0, 0, 0];
    assert_eq!(moved(&mut arena, &[whole, whole, whole], &copies), Ok(Some(vec![0, 1])), "both lie in the bytes of each");
    assert_eq!(moved(&mut arena, &[[0, 33, 1, 0, 0, 0], [33, 40, 1, 0, 0, 0], whole], &copies), Ok(Some(vec![1])), "a part of the second lies in its holder's");
    assert_eq!((arena.text_holds(source), arena.text_holds(to), arena.moves_wait()), (holds, Ok(1), false), "nothing changed");
    assert_eq!(moved(&mut arena, &[[0, 33, 1, 0, 0, 0], [33, 65, 1, 0, 0, 0], whole], &copies), Ok(Some(Vec::new())));
    arena.finish_moves(copies[0], None).expect("moved");
    let stands = |at: Address| super::side::record_bytes(&arena, super::Holder::NONE, at).map(|bytes| (bytes.entry, bytes.span.start));
    assert_eq!(copies.iter().map(|&at| stands(at)).collect::<Vec<_>>(), [Ok((to, 2)), Ok((to, 34)), Ok((to, 66))]);
    assert_eq!(copies.iter().map(|&at| texts(&arena, at)).collect::<Vec<_>>(), read);
}

#[test]
fn a_turn_adds_a_bounded_part_of_a_wide_list_whose_holder_moves_at_once_with_an_error() {
    let mut arena = Builder::new().arena;
    let items = 5_000;
    let under = std::iter::once(Error(node(10..12, Vec::new()))).chain((0..items).map(|_| Leaf(1..2))).collect();
    let tree = parse_with(&mut arena, TEXT, &node(0..44, under), &[(0, TriviaSide::Inner, &[Entry::Record(1)])]);
    let source = read_source(&arena, tree.side).expect("its source");
    let copy = copy_all(&mut arena, &[tree.records[0]]).expect("copied")[0];
    let (read, holds) = (texts(&arena, copy), arena.text_holds(source).expect("its holds"));
    let placed = copied_to(&arena, source, &[(0, 2, 44)]);
    let to = arena.keep_output(format!("xx{TEXT}").as_bytes(), placed, crate::line_endings::BreakSpelling::Lf).expect("room").expect("kept");
    assert_eq!(move_whole(&mut arena, copy, to, &[copy]), Ok(Some(Vec::new())));
    arena.move_on(&mut 1).expect("moved");
    let moved = arena.text_holds(to).expect("its holds");
    assert_eq!((moved, arena.text_holds(source)), (4, Ok(holds - 2)), "the caller's, the moves', the record's and the error's");
    arena.move_on(&mut 100).expect("moved");
    let moved = arena.text_holds(to).expect("its holds");
    assert!((50..200).contains(&moved), "{moved} holds after a turn of 100 cells");
    arena.finish_moves(copy, None).expect("moved");
    assert_eq!((texts(&arena, copy), arena.moves_wait()), (read, false));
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
