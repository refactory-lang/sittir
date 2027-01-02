//! The slot decoder's values (`arena::slot_values_into`) are a query's
//! (`query::slot_values`, the hits `slot_hits` visits): for every slot of
//! every record on every fixture of the eight grammars, in arena storage and
//! in object storage, the same values in the same order, each a node of the
//! same kind, a text with no node, spelling the same bytes, or a hole of a
//! list, and a slot is
//! available to both or to neither, a slot number past a kind's slots to
//! neither. A node's bytes are those its span holds in the source, a unit's
//! its kind's text, whether or not the source spells it. A flag's and a
//! count's kind is its token's, as a query and an accessor's word read it.
#![cfg(feature = "arena")]

use semmetree_core::arena::{slot_values_into, Address, ArenaRead, BodySlot, Cell, HydrateNode, NodeSite, RecordCells, RecordGrammar, RecordShape, SideRecord, SlotHit};
use semmetree_core::engine::{Backing, Engine, EngineGrammar};
use semmetree_core::nodes::{Kid, Nodes};
use semmetree_core::options::ResolvedOptions;
use semmetree_core::query::{slot_values, QueryCtx, Slots};
use semmetree_core::types::{KindId, NodeId, NodeIndex, SlotId};
use semmetree_parity_tests::{edge_and_malformed_sources, fixture_sources, parsed, slot_cells, tree_nodes, JAVA_CREATIONS};
use std::collections::{BTreeMap, BTreeSet};

/// One value: the kind of the node that spells it, none for a text, and its
/// bytes, none for a unit whose kind has no text; neither for a hole of a
/// list.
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

/// Whether the record at `at` is a token its spelling alone stands for
/// (`SideRecord::opaque_token`).
fn opaque(arena: &dyn ArenaRead, at: Address) -> bool {
    let side = Address(arena.words(at, 2).expect("a record's header")[1]);
    SideRecord::read(arena, side).expect("its side record").opaque_token
}

/// The decoder's values of the slot numbered `number` of the record at
/// `at`, `slot` being that slot: a node by its kind and the bytes it spells,
/// a text by its bytes; none where the slot is unavailable.
fn decoded<G: RecordGrammar, N: RecordCells, B: Backing<G>>(arena: &dyn ArenaRead, at: Address, number: usize, slot: Option<BodySlot>, opaque: bool, backing: &B) -> Option<Vec<Value>> {
    let mut hits = Vec::new();
    let read = slot_values_into(arena, G::read_shape(), at, SlotId(u16::try_from(number).expect("a slot number")), &mut |hit| {
        hits.push(hit);
        Ok(true)
    })
    .expect("a slot read");
    assert!(!opaque || read.is_none(), "an opaque token's slot {number} is unavailable to the decoder");
    read?;
    let token = match slot {
        Some(BodySlot::Flag { tokens, .. } | BodySlot::Count { tokens, .. }) => tokens.first().copied(),
        _ => None,
    };
    Some(
        hits.into_iter()
            .map(|hit| match hit {
                SlotHit::Text(text) => (None, Some(text.to_vec())),
                SlotHit::Hole => (None, None),
                SlotHit::Node(node) => {
                    let bytes = match node.site {
                        NodeSite::Record(record) => semmetree_core::arena::record_bytes(arena, semmetree_core::arena::Holder::NONE, record).and_then(|bytes| bytes.text(arena)).ok().map(<[u8]>::to_vec),
                        NodeSite::Leaf(site) => {
                            let shape = N::shape(arena.header_kind(site.holder).expect("a header")).expect("a holder's shape");
                            let cell = *shape.cells.iter().find(|cell| cell.word == site.word).expect("the leaf's cell");
                            let value = slot_cells(arena, arena.words(site.holder, shape.words).expect("a record"), cell)[site.item.index()];
                            let Ok(Cell::Leaf { text, .. }) = Cell::decode(value, arena) else { panic!("a leaf's cell") };
                            Some(arena.resolve_text(text).expect("a leaf's text").to_vec())
                        }
                        NodeSite::Unit(_) => backing.unit_text(node.kind),
                        NodeSite::Flag { .. } | NodeSite::Count { .. } => token.and_then(|token| backing.unit_text(token)),
                    };
                    let kind = match node.site {
                        NodeSite::Flag { .. } | NodeSite::Count { .. } => token,
                        _ => Some(node.kind),
                    };
                    (kind, bytes)
                }
            })
            .collect(),
    )
}

/// What the node that spells a query's value is, beside a node of its
/// kind's text: `MISSING`, which only a tree says, of an empty span, holding
/// an error; none of them for a text.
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
/// `backing`, found through `nodes`, `missing` telling the `MISSING` ones.
fn queried<G: EngineGrammar, B: Backing<G>>(backing: &B, nodes: &mut dyn Nodes<'_>, at: &Kid, slots: &Slots, missing: &dyn Fn(NodeIndex) -> bool) -> Queried {
    let (mut values, mut spelling) = (Vec::new(), Vec::new());
    let holds = with_query(backing, |query| {
        slot_values(nodes, at, query, slots, &mut |node, text| {
            values.push((node.map(|(_, kind)| kind), text.map(<[u8]>::to_vec)));
            spelling.push(node.map(|(index, _)| index));
        })
    });
    let spellings = spelling
        .into_iter()
        .map(|index| {
            index.map_or_else(Spelling::default, |index| {
                let kid = nodes.kid(index);
                Spelling { missing: missing(index), empty: kid.start == kid.end, error: nodes.holds_error(index) }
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
    let Some((read, root)) = engine.parse_records::<N>(source).ok().as_ref().and_then(semmetree_parity_tests::rooted) else { return };
    let built = engine.built();
    let arena: &dyn ArenaRead = built;
    let over = semmetree_parity_tests::records_of(&engine, built, read, root).expect("a tree over the records");
    let tree = parsed(grammar, options(), source);
    let in_tree = tree_nodes(&tree, &over);
    let ctx = over.read_ctx();
    let (mut nodes, mut of_tree) = (over.nodes(), tree.nodes());
    let missing = |index: NodeIndex| semmetree_core::engine::node_at_index(tree.tree(), index).is_some_and(|node| node.is_missing());
    let mut pending = vec![NodeIndex::ROOT];
    while let Some(index) = pending.pop() {
        let kids = nodes.kids(index);
        pending.extend(kids.iter().rev().map(|kid| kid.index));
        let Some(at) = over.name_at(index).and_then(NodeId::as_record).map(Address) else { continue };
        let kind = arena.header_kind(at).expect("a header");
        let Some(shape) = N::shape(kind) else { continue };
        let kid = nodes.kid(index);
        let stamp = ctx.stamped_kind(kid.grammar, kid.display);
        let opaque = opaque(arena, at);
        let tree_kid = in_tree.get(&index).map(|&same| of_tree.kid(same));
        let reads = (0..=shape.slots.len())
            .map(|number| {
                let slot = shape.slots.get(number).copied();
                let mut slots = Slots::default();
                slots.slots.insert(stamp, SlotId(u16::try_from(number).expect("a slot number")));
                SlotRead {
                    number,
                    slot,
                    decoder: decoded::<G, N, _>(arena, at, number, slot, opaque, &over),
                    records: queried(&over, &mut nodes, &kid, &slots, &|_| false),
                    object: tree_kid.map(|tree_kid| queried(&tree, &mut of_tree, &tree_kid, &slots, &missing)),
                }
            })
            .collect();
        each(kind, shape, opaque, reads);
    }
}

fn shown<G: EngineGrammar>(values: Option<&[Value]>) -> String {
    values.map_or_else(
        || "unavailable".to_owned(),
        |values| format!("[{}]", values.iter().map(|(kind, bytes)| format!("{} {:?}", kind.map_or(if bytes.is_some() { "text" } else { "hole" }, G::kind_name), bytes.as_deref().map(String::from_utf8_lossy))).collect::<Vec<_>>().join(", ")),
    )
}

/// What a comparison over one grammar's sources found: each difference by
/// its line, with how many slots answered so and a source that has one; in
/// arena storage and in object storage, how many slots past their kind's
/// slots the decoder holds unavailable and the query available and empty;
/// how many records and slots it compared; and the records the object tree
/// holds no node for, by kind, whose slots it compared in arena storage
/// alone.
#[derive(Default)]
struct Compared {
    differing: BTreeMap<String, (usize, String)>,
    past_slots: [usize; 2],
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
/// included where a grammar has them, and Java's creations, a slot number
/// past a kind's slots unavailable to both.
#[test]
fn the_decoder_s_values_are_the_query_s() {
    let mut java = fixture_sources("java");
    java.extend(JAVA_CREATIONS.iter().map(|source| (*source).to_owned()));
    let mut found = Vec::new();
    let mut counts = Vec::new();
    for (name, compared) in [
        ("rust", values_against_queries::<_, semmetree_rust::render::AnyNode, _>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, &edge_and_malformed_sources("rust"))),
        ("typescript", values_against_queries::<_, semmetree_typescript::render::AnyNode, _>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, &edge_and_malformed_sources("typescript"))),
        ("python", values_against_queries::<_, semmetree_python::render::AnyNode, _>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, &edge_and_malformed_sources("python"))),
        ("regex", values_against_queries::<_, semmetree_regex::render::AnyNode, _>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", values_against_queries::<_, semmetree_scm::render::AnyNode, _>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("go", values_against_queries::<_, semmetree_go::render::AnyNode, _>("go", semmetree_go::GoGrammar, semmetree_go::render::options::defaults, &fixture_sources("go"))),
        ("csharp", values_against_queries::<_, semmetree_csharp::render::AnyNode, _>("csharp", semmetree_csharp::CsharpGrammar, semmetree_csharp::render::options::defaults, &fixture_sources("csharp"))),
        ("java", values_against_queries::<_, semmetree_java::render::AnyNode, _>("java", semmetree_java::JavaGrammar, semmetree_java::render::options::defaults, &java)),
    ] {
        found.extend(compared.differing.iter().map(|(line, (count, source))| format!("{line}: {count}, as in {source:?}")));
        println!("{name}: records the object tree holds no node for, by kind: {:?}", compared.not_in_tree);
        counts.push((name, compared.records, compared.slots, compared.past_slots));
    }
    println!("records and slots compared, and in arena and in object storage the slots past their kind's slots the decoder holds unavailable and the query available and empty, by grammar: {counts:?}");
    assert!(counts.iter().all(|&(_, records, slots, past)| records > 0 && slots > 0 && past == [0, 0]), "compared: {counts:?}");
    assert!(found.is_empty(), "{} kinds of slot value differ, of {counts:?}:\n  {}", found.len(), found.join("\n  "));
}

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
    let reads = reads_of::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, "fn f() { let a = b'a'; let c = 'c'; }\n", semmetree_rust::render::kind_ids::CHAR_LITERAL_PLAIN);
    assert_eq!(reads.len(), 2, "the two character literals");
    assert_slots("b'a'", &reads[0].1, &[Some(vec![text("b")]), Some(vec![text("a")])]);
    assert_slots("'c'", &reads[1].1, &[Some(vec![]), Some(vec![text("c")])]);
}

/// Every form of Rust's character literal has the flag at slot 0, set or
/// not, and what it spells at the slot after it.
#[test]
fn each_form_of_a_character_literal_spells_its_flag_and_its_text() {
    use semmetree_rust::render::kind_ids as kinds;
    for (kind, written, content) in [
        (kinds::CHAR_LITERAL_PLAIN, "a", "a"),
        (kinds::CHAR_LITERAL_ESCAPED_SIMPLE, "\\n", "n"),
        (kinds::CHAR_LITERAL_ESCAPED_HEX, "\\x41", "x41"),
        (kinds::CHAR_LITERAL_ESCAPED_UNICODE_FIXED, "\\u0041", "u0041"),
        (kinds::CHAR_LITERAL_ESCAPED_UNICODE_BRACED, "\\u{41}", "u{41}"),
    ] {
        let source = format!("fn f() {{ let a = b'{written}'; let c = '{written}'; }}\n");
        let reads = reads_of::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, &source, kind);
        assert_eq!(reads.len(), 2, "{source}: the two literals");
        assert_slots(&source, &reads[0].1, &[Some(vec![text("b")]), Some(vec![text(content)])]);
        assert_slots(&source, &reads[1].1, &[Some(vec![]), Some(vec![text(content)])]);
    }
}

/// What a slot holds is told apart from what it lacks: a suffix that is
/// there and one that is not, a character of more than one byte, an optional
/// part and a list without items, both available and empty.
#[test]
fn an_absent_part_and_an_empty_list_are_available_and_hold_nothing() {
    use semmetree_rust::render::kind_ids as kinds;
    let read = |source: &str, kind| reads_of::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, source, kind);
    let literals = read("fn f() { let a = 1u8; let c = 1; }\n", kinds::INTEGER_LITERAL_DECIMAL);
    assert_slots("1u8", &literals[0].1, &[Some(vec![text("1")]), Some(vec![text("u8")])]);
    assert_slots("1", &literals[1].1, &[Some(vec![text("1")]), Some(vec![])]);
    let wide = read("fn f() { let c = '東'; }\n", kinds::CHAR_LITERAL_PLAIN);
    assert_slots("'東'", &wide[0].1, &[Some(vec![]), Some(vec![text("東")])]);
    let block = read("fn f() {}\n", kinds::BLOCK);
    for slot in &block[0].1[..block[0].1.len() - 1] {
        assert_eq!((&slot.decoder, &slot.records.values, slot.object.as_ref().map(|object| &object.values)), (&Some(vec![]), &Some(vec![]), Some(&Some(vec![]))), "slot {} of an empty block", slot.number);
    }
}

/// A capture that matches the empty string is one text, empty: the content
/// of Python's closing quote, `string_end`, in `"a"`.
#[test]
fn an_empty_matched_string_is_one_empty_text() {
    let reads = reads_of::<_, semmetree_python::render::AnyNode>(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, "x = \"a\"\n", semmetree_python::render::kind_ids::STRING_END);
    assert_slots("string_end", &reads[0].1, &[Some(vec![text("")]), Some(vec![text("\"")])]);
}

/// An opaque token, whose interior's pattern refuses its text, holds no
/// slot: Python's `bf"a"`, whose `string_start` no prefix the pattern knows
/// begins.
#[test]
fn an_opaque_token_holds_no_slot() {
    let reads = reads_of::<_, semmetree_python::render::AnyNode>(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, "x = bf\"a\"\n", semmetree_python::render::kind_ids::STRING_START);
    let (opaque, reads) = &reads[0];
    assert!(opaque, "bf\" is no form of its kind");
    for read in reads {
        assert_eq!((&read.decoder, &read.records.values), (&None, &None), "slot {}", read.number);
        assert_eq!(read.object.as_ref().map(|object| &object.values), Some(&None), "slot {} by the object tree", read.number);
    }
}

/// An envelope's one slot holds its content once: Rust's closure parameter
/// `x` in `|x| x`.
#[test]
fn an_envelope_holds_its_content_once() {
    let reads = reads_of::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, "fn f() { let g = |x| x; }\n", semmetree_rust::render::kind_ids::_CLOSURE_PARAMETER);
    assert_slots("|x|", &reads[0].1, &[Some(vec![(Some(semmetree_rust::render::kind_ids::IDENTIFIER), Some(b"x".to_vec()))])]);
}

/// A slot number past a kind's slots is unavailable, to the decoder and to
/// a query in both storages: Rust's `function_item`.
#[test]
fn a_slot_number_a_kind_does_not_have_is_unavailable() {
    let reads = reads_of::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, "fn f() {}\n", semmetree_rust::render::kind_ids::FUNCTION_ITEM);
    let past = reads[0].1.last().expect("the slot past the last");
    assert_eq!((past.slot, &past.decoder), (None, &None));
    assert_eq!((&past.records.values, past.object.as_ref().map(|object| &object.values)), (&None, Some(&None)));
}

/// Asserts that the slot numbered `number` of the `nth` record of `kind` in
/// `source` holds one unit of the text `expected`, by the decoder and by a
/// query in both storages.
fn assert_spelled<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, source: &str, kind: KindId, nth: usize, number: usize, expected: &str) {
    let reads = reads_of::<G, N>(grammar, options, source, kind);
    let read = &reads[nth].1[number];
    let texts: Option<Vec<Option<&[u8]>>> = read.decoder.as_ref().map(|values| values.iter().map(|(_, bytes)| bytes.as_deref()).collect());
    assert_eq!(texts, Some(vec![Some(expected.as_bytes())]), "{source:?}: slot {number} by the decoder");
    assert_eq!(read.records.values, read.decoder, "{source:?}: slot {number} by a query of the records");
    assert_eq!(read.object.as_ref().map(|object| &object.values), Some(&read.decoder), "{source:?}: slot {number} by a query of the object tree");
}

/// A word the source doesn't spell out has its kind's own text: the
/// automatic semicolon after typescript's `foo()`. So has one of blank space,
/// however wide it is there: the line breaks after go's package clause.
#[test]
fn a_word_the_source_does_not_spell_out_has_its_kind_s_text() {
    assert_spelled::<_, semmetree_typescript::render::AnyNode>(semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, "foo()\nbar();\n", semmetree_typescript::render::kind_ids::EXPRESSION_STATEMENT, 0, 1, "\n");
    assert_spelled::<_, semmetree_go::render::AnyNode>(semmetree_go::GoGrammar, semmetree_go::render::options::defaults, "package main\n\nvar x = 0\n", semmetree_go::render::kind_ids::PACKAGE_CLAUSE, 0, 1, "\n");
}

/// A word the parser adds to repair broken code has its kind's own text:
/// the `;` that ends typescript's `from` in `{type} from "./a"`.
#[test]
fn a_word_the_parser_adds_has_its_kind_s_text() {
    assert_spelled::<_, semmetree_typescript::render::AnyNode>(semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, "{type} from \"./a\"", semmetree_typescript::render::kind_ids::EXPRESSION_STATEMENT, 1, 1, ";");
}

/// A visit that answers false stops the walk at once, and the decoder
/// answers that it stopped: the first of the two items of Rust's
/// `fn f() {}\nfn g() {}\n`, which its source file's `statements` slot
/// holds as a list.
#[test]
fn a_visit_that_stops_ends_the_walk() {
    let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<semmetree_rust::render::AnyNode>("fn f() {}\nfn g() {}\n").expect("a read").root.expect("a root");
    let built = engine.built();
    let arena: &dyn ArenaRead = built;
    assert_eq!(arena.header_kind(root), Ok(semmetree_rust::render::kind_ids::SOURCE_FILE));
    let statements = SlotId(1);
    let mut visits = 0;
    let walked = slot_values_into(arena, semmetree_rust::RustGrammar::read_shape(), root, statements, &mut |_| {
        visits += 1;
        Ok(false)
    });
    assert_eq!((walked, visits), (Ok(Some(false)), 1));
    let mut all = 0;
    let walked = slot_values_into(arena, semmetree_rust::RustGrammar::read_shape(), root, statements, &mut |_| {
        all += 1;
        Ok(true)
    });
    assert_eq!((walked, all), (Ok(Some(true)), 2));
}
