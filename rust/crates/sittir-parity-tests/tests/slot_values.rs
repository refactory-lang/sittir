//! The slot decoder's values (`arena::slot_values_into`) are a query's
//! (`query::slot_values`, the hits `slot_hits` visits): for every slot of
//! every record on every fixture of the eight grammars, in arena storage and
//! in object storage, the same values in the same order, each a node of the
//! same kind or a text with no node, spelling the same bytes, and a slot is
//! available to both or to neither. A node's bytes are those its span holds
//! in the source, a unit's its kind's text. Five kinds of difference are
//! known: a slot number past a kind's slots, which the decoder holds
//! unavailable and a query of a routed kind available and empty; regex's
//! `-` in a class, which the query sees as its token and the decoder as the
//! kind its flag shows, `class_character`; and three where the decoder is
//! right, a unit's value being its kind's text whether or not the source
//! spells it, and the query answers the span of the unit's node: a unit that
//! is or holds a `MISSING` token, in both storages; a zero-width unit, in
//! object storage; and a unit in an error whose span is not its kind's text,
//! in object storage. Each of the last four is counted by grammar, and a
//! count that moves fails; the last three go when the queries read through
//! the decoder.
#![cfg(feature = "arena")]

use sittir_core::arena::side::SideRecord;
use sittir_core::arena::{slot_values_into, text_span, Address, ArenaRead, BodySlot, Cell, CellWord, HydrateNode, NodeSite, RecordCells, RecordGrammar, RecordShape, SlotHit};
use sittir_core::engine::{Backing, Engine, EngineGrammar, Records};
use sittir_core::nodes::{Kid, Nodes};
use sittir_core::options::ResolvedOptions;
use sittir_core::query::{slot_values, QueryCtx, Slots};
use sittir_core::trivia_store::Place;
use sittir_core::types::{KindId, NodeIndex, SlotId};
use sittir_parity_tests::{edge_and_malformed_sources, fixture_sources, parsed, slot_cells, tree_nodes, JAVA_CREATIONS};
use std::collections::{BTreeMap, BTreeSet};

/// One value: the kind of the node that spells it, none for a text, and its
/// bytes, none for a unit whose kind has no text.
type Value = (Option<KindId>, Option<Vec<u8>>);

/// `answer` of the context a query of `backing` reads its nodes with.
fn with_query<G: EngineGrammar, B: Backing<G>, R>(backing: &B, answer: impl FnOnce(&QueryCtx<'_>) -> R) -> R {
    let ctx = backing.read_ctx();
    let stamp = |at: &Kid| ctx.stamped_kind(at.grammar, at.display);
    let router = |at: &Kid| backing.grammar().router(at.grammar, at.display);
    let delimiter = |nodes: &mut dyn Nodes<'_>, at: &Kid| backing.grammar().delimiter(nodes, at);
    let unit_text = |kind: KindId| backing.unit_text(kind);
    answer(&QueryCtx { source: backing.source().as_bytes(), stamp: &stamp, router: &router, delimiter: &delimiter, unit_text: &unit_text })
}

fn side_of(arena: &dyn ArenaRead, at: Address) -> SideRecord {
    SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record")
}

/// Whether the record at `at`, of shape `shape`, is a token its spelling
/// alone stands for: its `$verbatim` cell holds a text.
fn opaque(arena: &dyn ArenaRead, at: Address, shape: RecordShape) -> bool {
    let words = arena.words(at, shape.words).expect("a record");
    shape.cells.iter().find(|cell| cell.key == "$verbatim").is_some_and(|cell| matches!(Cell::decode(CellWord(words[cell.word as usize]), arena), Ok(Cell::Text { .. })))
}

/// The decoder's values of the slot numbered `number` of the record at
/// `at`, `slot` being that slot: a node by its kind and the bytes it spells,
/// a text by its bytes; none where the slot is unavailable.
fn decoded<G: RecordGrammar, N: RecordCells, B: Backing<G>>(arena: &dyn ArenaRead, at: Address, number: usize, slot: Option<BodySlot>, opaque: bool, backing: &B, source: &[u8]) -> Option<Vec<Value>> {
    let mut hits = Vec::new();
    slot_values_into(arena, G::read_shape(), at, SlotId(u16::try_from(number).expect("a slot number")), opaque, &mut |hit| {
        hits.push(hit);
        Ok(true)
    })
    .expect("a slot read")?;
    let token = match slot {
        Some(BodySlot::Flag { tokens, .. } | BodySlot::Count { tokens, .. }) => tokens.first().copied(),
        _ => None,
    };
    Some(
        hits.into_iter()
            .map(|hit| match hit {
                SlotHit::Text(text) => (None, Some(text.to_vec())),
                SlotHit::Node(node) => {
                    let bytes = match node.site {
                        NodeSite::Record(record) => side_of(arena, record).at.and_then(text_span).map(|span| source[span.range()].to_vec()),
                        NodeSite::Leaf(site) => {
                            let shape = N::shape(arena.header_kind(site.holder).expect("a header")).expect("a holder's shape");
                            let cell = *shape.cells.iter().find(|cell| cell.word == site.word).expect("the leaf's cell");
                            let value = slot_cells(arena, arena.words(site.holder, shape.words).expect("a record"), cell)[site.item.index()];
                            let Ok(Cell::Leaf { text, .. }) = Cell::decode(value, arena) else { panic!("a leaf's cell") };
                            Some(arena.resolve_text(text).expect("a leaf's text").to_vec())
                        }
                        NodeSite::Unit(_) => backing.unit_text(node.kind),
                        NodeSite::Flag { .. } | NodeSite::Count { .. } => token.and_then(|token| backing.unit_text(token)),
                        NodeSite::Row { .. } => panic!("the decoder visits no row"),
                    };
                    (Some(node.kind), bytes)
                }
            })
            .collect(),
    )
}

/// What the node that spells a query's value is, beside a node of its
/// kind's text: `MISSING`, of an empty span, holding an error; none of them
/// for a text.
#[derive(Clone, Copy, Default)]
struct Spelling {
    missing: bool,
    empty: bool,
    error: bool,
}

impl Spelling {
    fn notes(self) -> impl Iterator<Item = &'static str> {
        [("MISSING", self.missing), ("of an empty span", self.empty), ("holding an error", self.error)].into_iter().filter_map(|(note, holds)| holds.then_some(note))
    }
}

/// What a query reads of one slot: its values, none where the slot is
/// unavailable, and with each value what its node is.
struct Queried {
    values: Option<Vec<Value>>,
    spellings: Vec<Spelling>,
}

/// A query's values of the slot numbered in `slots` on the node `at` of
/// `backing`, found through `nodes`.
fn queried<G: EngineGrammar, B: Backing<G>>(backing: &B, nodes: &mut dyn Nodes<'_>, at: &Kid, slots: &Slots) -> Queried {
    let (mut values, mut spelling) = (Vec::new(), Vec::new());
    let holds = with_query(backing, |query| {
        slot_values(nodes, at, query, slots, &mut |node, text| {
            values.push((node.map(|(_, kind)| kind), Some(text.to_vec())));
            spelling.push(node.map(|(index, _)| index));
        })
    });
    let spellings = spelling
        .into_iter()
        .map(|index| {
            index.map_or_else(Spelling::default, |index| {
                let kid = nodes.kid(index);
                Spelling { missing: nodes.missing(index), empty: kid.start == kid.end, error: nodes.holds_error(index) }
            })
        })
        .collect();
    Queried { values: holds.then_some(values), spellings }
}

/// One slot of one record, by its number, one past the record's last slot
/// included: the slot, and its values by the decoder and by a query in arena
/// storage and in object storage, none for the last where the object tree
/// holds no node for the record.
struct SlotRead {
    number: usize,
    slot: Option<BodySlot>,
    decoder: Option<Vec<Value>>,
    records: Queried,
    object: Option<Queried>,
}

/// Tells `each` every record of `source` read by `grammar`, in pre-order
/// from its root, with its kind, its shape, whether it is opaque, and each
/// of its slots read (`SlotRead`).
fn each_record<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, source: &str, mut each: impl FnMut(KindId, RecordShape, bool, Vec<SlotRead>)) {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let Some(root) = engine.parse_records::<N>(source).ok().and_then(|read| read.root) else { return };
    let built = engine.written().built();
    let arena: &dyn ArenaRead = &*built;
    let over = Records::over(&engine, &built, root).expect("a tree over the records");
    let tree = parsed(grammar, options(), source);
    let in_tree = tree_nodes(&tree, &over);
    let ctx = over.read_ctx();
    let (mut nodes, mut of_tree) = (over.nodes(), tree.nodes());
    let mut pending = vec![NodeIndex::ROOT];
    while let Some(index) = pending.pop() {
        let kids = nodes.kids(index);
        pending.extend(kids.iter().rev().map(|kid| kid.index));
        let Some(at) = over.place(index).and_then(Place::as_record) else { continue };
        let kind = arena.header_kind(at).expect("a header");
        let Some(shape) = N::shape(kind) else { continue };
        let kid = nodes.kid(index);
        let stamp = ctx.stamped_kind(kid.grammar, kid.display);
        let opaque = opaque(arena, at, shape);
        let tree_kid = in_tree.get(&index).map(|&same| of_tree.kid(same));
        let reads = (0..=shape.slots.len())
            .map(|number| {
                let slot = shape.slots.get(number).copied();
                let mut slots = Slots::default();
                slots.slots.insert(stamp, SlotId(u16::try_from(number).expect("a slot number")));
                SlotRead {
                    number,
                    slot,
                    decoder: decoded::<G, N, _>(arena, at, number, slot, opaque, &over, source.as_bytes()),
                    records: queried(&over, &mut nodes, &kid, &slots),
                    object: tree_kid.map(|tree_kid| queried(&tree, &mut of_tree, &tree_kid, &slots)),
                }
            })
            .collect();
        each(kind, shape, opaque, reads);
    }
}

fn shown<G: EngineGrammar>(values: Option<&[Value]>) -> String {
    values.map_or_else(
        || "unavailable".to_owned(),
        |values| format!("[{}]", values.iter().map(|(kind, bytes)| format!("{} {:?}", kind.map_or("text", G::kind_name), bytes.as_deref().map(String::from_utf8_lossy))).collect::<Vec<_>>().join(", ")),
    )
}

/// A known difference between a value of the decoder and the query's. In
/// each but the first the decoder is right: a unit's value is its kind's
/// text, whether or not the source spells it, where the query answers the
/// span of the unit's node.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Known {
    /// Regex's `-` in a class, which the decoder sees as `class_character`
    /// and the query as its token, spelling the same bytes.
    ClassDash,
    /// A unit that is or holds a `MISSING` token, in both storages: the read
    /// keeps its row, whose span is empty. A node of an empty span that
    /// holds an error holds a `MISSING` token, an error holding the text it
    /// skips.
    DecoderRightOnAMissingToken,
    /// A zero-width unit that is no `MISSING` token, in object storage: the
    /// router over the tree answers its empty span.
    DecoderRightOnAZeroWidthUnit,
    /// A unit in an error whose span is not its kind's text, in object
    /// storage: the router over the tree answers its span; a query of the
    /// records answers its kind's text.
    DecoderRightOnAUnitInAnError,
}

/// Each value of `decoder` that differs from `query`'s, as the known
/// difference it is, with the decoder's kind, `spellings` telling what the
/// node of each value of `query` is; none where one is no known difference,
/// or none differs.
fn known<G: EngineGrammar>(name: &str, decoder: &[Value], query: &[Value], spellings: &[Spelling]) -> Option<Vec<(Known, KindId)>> {
    if decoder.len() != query.len() || query.len() != spellings.len() {
        return None;
    }
    let known: Option<Vec<(Known, KindId)>> = decoder
        .iter()
        .zip(query.iter().zip(spellings))
        .filter(|(ours, (theirs, _))| ours != theirs)
        .map(|(ours, (theirs, spelling))| {
            let ((Some(kind), Some(text)), (Some(spelled_by), Some(spelled))) = (ours, theirs) else { return None };
            let difference = if name == "regex" && (G::kind_name(*kind), G::kind_name(*spelled_by)) == ("class_character", "-") && text == spelled {
                Known::ClassDash
            } else if kind != spelled_by || text.is_empty() {
                return None;
            } else if spelled.is_empty() && spelling.empty && (spelling.missing || spelling.error) {
                Known::DecoderRightOnAMissingToken
            } else if spelled.is_empty() && spelling.empty {
                Known::DecoderRightOnAZeroWidthUnit
            } else if spelling.error {
                Known::DecoderRightOnAUnitInAnError
            } else {
                return None;
            };
            Some((difference, *kind))
        })
        .collect();
    known.filter(|known| !known.is_empty())
}

/// What a comparison over one grammar's sources found: each difference by
/// its line, with how many slots answered so and a source that has one; in
/// arena storage and in object storage, how many slots past their kind's
/// slots the decoder holds unavailable and the query available and empty,
/// and how many values are each known difference, also by the decoder's
/// kind; how many records and slots it compared; and the records the object
/// tree holds no node for, by kind, whose slots it compared in arena
/// storage alone.
#[derive(Default)]
struct Compared {
    differing: BTreeMap<String, (usize, String)>,
    past_slots: [usize; 2],
    known: BTreeMap<Known, [usize; 2]>,
    known_kinds: BTreeMap<(Known, &'static str), [usize; 2]>,
    records: usize,
    slots: usize,
    not_in_tree: BTreeMap<&'static str, usize>,
}

fn values_against_queries<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> Compared {
    let mut compared = Compared::default();
    for source in sources {
        let source = source.as_ref();
        let quoted = source.chars().take(60).collect::<String>();
        each_record::<G, N>(grammar, options, source, |kind, shape, opaque, reads| {
            compared.records += 1;
            if reads.iter().any(|read| read.object.is_none()) {
                *compared.not_in_tree.entry(G::kind_name(kind)).or_default() += 1;
            }
            for read in reads {
                compared.slots += 1;
                for (which, storage, query) in [(0, "records", Some(read.records)), (1, "object", read.object)] {
                    let Some(Queried { values: query, spellings }) = query else { continue };
                    if read.decoder == query {
                        continue;
                    }
                    if read.slot.is_none() && read.decoder.is_none() && query.as_ref().is_some_and(Vec::is_empty) {
                        compared.past_slots[which] += 1;
                        continue;
                    }
                    if let Some(known) = read.decoder.as_deref().zip(query.as_deref()).and_then(|(decoder, query)| known::<G>(name, decoder, query, &spellings)) {
                        for (difference, kind) in known {
                            compared.known.entry(difference).or_default()[which] += 1;
                            compared.known_kinds.entry((difference, G::kind_name(kind))).or_default()[which] += 1;
                        }
                        continue;
                    }
                    let described = match read.slot {
                        Some(BodySlot::Cell(cell)) => format!("cell {}", shape.cells[usize::from(cell)].key),
                        Some(BodySlot::Flag { kind, .. }) => format!("flag {}", G::kind_name(kind)),
                        Some(BodySlot::Count { kind, .. }) => format!("count {}", G::kind_name(kind)),
                        Some(BodySlot::TextFlag { spelling, .. }) => format!("text flag {spelling}"),
                        None => "past its slots".to_owned(),
                    };
                    let notes: BTreeSet<&str> = spellings.iter().flat_map(|spelling| spelling.notes()).collect();
                    let spelled = if notes.is_empty() { String::new() } else { format!(" (a node {})", notes.into_iter().collect::<Vec<_>>().join(", ")) };
                    let line = format!("{name} {storage}: {} slot {} ({described}){}: the decoder {}, the query {}{spelled}", G::kind_name(kind), read.number, if opaque { ", opaque" } else { "" }, shown::<G>(read.decoder.as_deref()), shown::<G>(query.as_deref()));
                    compared.differing.entry(line).or_insert_with(|| (0, quoted.clone())).0 += 1;
                }
            }
        });
    }
    compared
}

/// The decoder answers every slot of every record as a query does, in both
/// storages, on every fixture of the eight grammars, malformed sources
/// included where a grammar has them, and Java's creations; but for the
/// five known kinds of difference, the last four counted by grammar.
#[test]
fn the_decoder_s_values_are_the_query_s() {
    let mut java = fixture_sources("java");
    java.extend(JAVA_CREATIONS.iter().map(|source| (*source).to_owned()));
    let mut found = Vec::new();
    let mut moved = Vec::new();
    let mut counts = Vec::new();
    for (name, compared) in [
        ("rust", values_against_queries::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"))),
        ("typescript", values_against_queries::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript"))),
        ("python", values_against_queries::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python"))),
        ("regex", values_against_queries::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", values_against_queries::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("go", values_against_queries::<_, sittir_go::render::AnyNode, _>("go", sittir_go::GoGrammar, sittir_go::render::options::defaults, &fixture_sources("go"))),
        ("csharp", values_against_queries::<_, sittir_csharp::render::AnyNode, _>("csharp", sittir_csharp::CsharpGrammar, sittir_csharp::render::options::defaults, &fixture_sources("csharp"))),
        ("java", values_against_queries::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &java)),
    ] {
        found.extend(compared.differing.iter().map(|(line, (count, source))| format!("{line}: {count}, as in {source:?}")));
        println!("{name}: records the object tree holds no node for, by kind: {:?}", compared.not_in_tree);
        println!("{name}: known differences by the decoder's kind, in arena and in object storage: {:?}", compared.known_kinds);
        let expected: BTreeMap<Known, [usize; 2]> = KNOWN.iter().filter(|&&(of, ..)| of == name).map(|&(_, difference, values)| (difference, values)).collect();
        if compared.known != expected {
            moved.push(format!("{name}: {:?}, where {expected:?} are known", compared.known));
        }
        counts.push((name, compared.records, compared.slots, compared.past_slots));
    }
    println!("records and slots compared, and in arena and in object storage the slots past their kind's slots the decoder holds unavailable and the query available and empty, by grammar: {counts:?}");
    assert!(counts.iter().all(|&(_, records, slots, _)| records > 0 && slots > 0), "compared: {counts:?}");
    assert!(found.is_empty() && moved.is_empty(), "{} kinds of slot value differ, and the known differences moved in {moved:?}, of {counts:?}:\n  {}", found.len(), found.join("\n  "));
}

/// How many values of each counted known difference each grammar's fixtures
/// hold, in arena storage and in object storage. Regex's `-` in a class:
/// the slot's flag shows it as `class_character`, which the decoder
/// answers, where a query answers the token it is. A unit that is or holds
/// a `MISSING` token: typescript's `;`, regex's `start_assertion`, scm's
/// `_`, C#'s `empty_statement`. A zero-width unit: typescript's automatic
/// semicolon, python's `newline`, go's `\0` terminator. A unit in an error:
/// rust's `unit_expression`.
const KNOWN: [(&str, Known, [usize; 2]); 9] = [
    ("regex", Known::ClassDash, [9, 9]),
    ("typescript", Known::DecoderRightOnAMissingToken, [25, 25]),
    ("regex", Known::DecoderRightOnAMissingToken, [1, 1]),
    ("scm", Known::DecoderRightOnAMissingToken, [1, 1]),
    ("csharp", Known::DecoderRightOnAMissingToken, [12, 12]),
    ("typescript", Known::DecoderRightOnAZeroWidthUnit, [0, 1513]),
    ("python", Known::DecoderRightOnAZeroWidthUnit, [0, 8]),
    ("go", Known::DecoderRightOnAZeroWidthUnit, [0, 201]),
    ("rust", Known::DecoderRightOnAUnitInAnError, [0, 8]),
];

/// Each record of `kind` in `source` read by `grammar`, with each of its
/// slots read.
fn reads_of<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, source: &str, kind: KindId) -> Vec<(bool, Vec<SlotRead>)> {
    let mut found = Vec::new();
    each_record::<G, N>(grammar, options, source, |of, _, opaque, reads| {
        if of == kind {
            found.push((opaque, reads));
        }
    });
    assert!(!found.is_empty(), "no record of {} in {source:?}", G::kind_name(kind));
    found
}

fn text(bytes: &str) -> Value {
    (None, Some(bytes.as_bytes().to_vec()))
}

/// Asserts that each slot of `reads` holds `expected` by the decoder and by
/// a query in both storages, the slot past the last unavailable to the
/// decoder.
fn assert_slots(context: &str, reads: &[SlotRead], expected: &[Option<Vec<Value>>]) {
    assert_eq!(reads.len(), expected.len() + 1, "{context}: the slots and the one past them");
    for (read, expected) in reads.iter().zip(expected) {
        assert_eq!(&read.decoder, expected, "{context}: slot {} by the decoder", read.number);
        assert_eq!(&read.records.values, expected, "{context}: slot {} by a query of the records", read.number);
        assert_eq!(read.object.as_ref().map(|object| &object.values), Some(expected), "{context}: slot {} by a query of the object tree", read.number);
    }
    assert_eq!(reads.last().map(|read| &read.decoder), Some(&None), "{context}: the slot past the last by the decoder");
}

/// A text flag spells its text when its bit is set and holds nothing when
/// it is not, both available; a text cell holds its bytes: Rust's `b'a'`
/// and `'c'`, whose `byte` slot is the flag `b` and whose `content` slot
/// the character.
#[test]
fn a_text_flag_spells_its_text_when_set_and_a_text_cell_holds_its_bytes() {
    let reads = reads_of::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, "fn f() { let a = b'a'; let c = 'c'; }\n", sittir_rust::render::kind_ids::CHAR_LITERAL_PLAIN);
    assert_eq!(reads.len(), 2, "the two character literals");
    assert_slots("b'a'", &reads[0].1, &[Some(vec![text("b")]), Some(vec![text("a")])]);
    assert_slots("'c'", &reads[1].1, &[Some(vec![]), Some(vec![text("c")])]);
}

/// A capture that matches the empty string is one text, empty: the content
/// of Python's closing quote, `string_end`, in `"a"`.
#[test]
fn an_empty_matched_string_is_one_empty_text() {
    let reads = reads_of::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, "x = \"a\"\n", sittir_python::render::kind_ids::STRING_END);
    assert_slots("string_end", &reads[0].1, &[Some(vec![text("")]), Some(vec![text("\"")])]);
}

/// An opaque token, whose interior's pattern refuses its text, holds no
/// slot: Python's `bf"a"`, whose `string_start` no prefix the pattern knows
/// begins.
#[test]
fn an_opaque_token_holds_no_slot() {
    let reads = reads_of::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, "x = bf\"a\"\n", sittir_python::render::kind_ids::STRING_START);
    let (opaque, reads) = &reads[0];
    assert!(opaque, "bf\" is read verbatim");
    for read in reads {
        assert_eq!((&read.decoder, &read.records.values), (&None, &None), "slot {}", read.number);
        assert_eq!(read.object.as_ref().map(|object| &object.values), Some(&None), "slot {} by the object tree", read.number);
    }
}

/// An envelope's one slot holds its content once: Rust's closure parameter
/// `x` in `|x| x`.
#[test]
fn an_envelope_holds_its_content_once() {
    let reads = reads_of::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, "fn f() { let g = |x| x; }\n", sittir_rust::render::kind_ids::_CLOSURE_PARAMETER);
    assert_slots("|x|", &reads[0].1, &[Some(vec![(Some(sittir_rust::render::kind_ids::IDENTIFIER), Some(b"x".to_vec()))])]);
}

/// A slot number past a kind's slots is unavailable to the decoder, where a
/// query of a routed kind holds it available and empty: Rust's
/// `function_item`.
#[test]
fn a_slot_number_a_kind_does_not_have_is_unavailable() {
    let reads = reads_of::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, "fn f() {}\n", sittir_rust::render::kind_ids::FUNCTION_ITEM);
    let past = reads[0].1.last().expect("the slot past the last");
    assert_eq!((past.slot, &past.decoder), (None, &None));
    assert_eq!((&past.records.values, past.object.as_ref().map(|object| &object.values)), (&Some(vec![]), Some(&Some(vec![]))));
}

/// A visit that answers false stops the walk at once, and the decoder
/// answers that it stopped: the first of the two items of Rust's
/// `fn f() {}\nfn g() {}\n`, which its source file's `statements` slot
/// holds as a list.
#[test]
fn a_visit_that_stops_ends_the_walk() {
    let mut engine = Engine::new(sittir_rust::RustGrammar, sittir_rust::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<sittir_rust::render::AnyNode>("fn f() {}\nfn g() {}\n").expect("a read").root.expect("a root");
    let built = engine.written().built();
    let arena: &dyn ArenaRead = &*built;
    assert_eq!(arena.header_kind(root), Ok(sittir_rust::render::kind_ids::SOURCE_FILE));
    let statements = SlotId(1);
    let mut visits = 0;
    let walked = slot_values_into(arena, sittir_rust::RustGrammar::read_shape(), root, statements, false, &mut |_| {
        visits += 1;
        Ok(false)
    });
    assert_eq!((walked, visits), (Ok(Some(false)), 1));
    let mut all = 0;
    let walked = slot_values_into(arena, sittir_rust::RustGrammar::read_shape(), root, statements, false, &mut |_| {
        all += 1;
        Ok(true)
    });
    assert_eq!((walked, all), (Ok(Some(true)), 2));
}
