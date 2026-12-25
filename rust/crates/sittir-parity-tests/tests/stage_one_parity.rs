//! A parsed read with no row for a fixed token or a unit answers every
//! reader as the tree it was read from does.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::site::{site_row, CellSite};
use sittir_core::arena::{header_of, text_span, Address, ArenaRead, BodySlot, Cell, EdgePart, HydrateNode, NodeSite, Placed, RecordCells, RecordGrammar, RecordShape};
use sittir_core::engine::{Backing, Descendant, Engine, EngineGrammar, ParsedTree, Records};
use sittir_core::layout::SlotLayout;
use sittir_core::options::ResolvedOptions;
use sittir_core::render::SourceTable as _;
use sittir_core::slot::{ChangedEdges, NodeIdOrCoordinate};
use sittir_core::spacing::{SpacingWriter, WordMatcher};
use sittir_core::trivia_table::TriviaSide;
use sittir_core::types::{Delimiter, KindId, NodeIndex, Span};
use sittir_parity_tests::{edge_chains, edge_sources, fixture_sources, named_fixed_pairs, out_of_order_units, parsed, read_fixtures, read_kids, same_nodes, with_layout, MIXED_LISTS};

type ShapeFn = fn(KindId) -> Option<RecordShape>;

fn read<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, R>(grammar: G, options: fn() -> ResolvedOptions, source: &str, answer: impl FnOnce(&dyn ArenaRead, Address) -> R) -> R {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let parsed = engine.parse_records::<N>(source).expect("a read");
    let built = engine.written().built();
    answer(&*built, parsed.root.expect("a root record"))
}

fn side_of(arena: &dyn ArenaRead, at: Address) -> SideRecord {
    SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record")
}

fn record_of<N: RecordCells>(arena: &dyn ArenaRead, root: Address, kind: KindId) -> Address {
    sittir_parity_tests::records_under(arena, root, N::shape).into_iter().find(|&at| header_of(arena.words(at, 1).expect("a header")[0]).0 == kind).unwrap_or_else(|| panic!("no record of kind {kind:?}"))
}

fn cells_of<N: RecordCells>(arena: &dyn ArenaRead, at: Address) -> Vec<(CellSite, Cell)> {
    let kind = header_of(arena.words(at, 1).expect("a header")[0]).0;
    let shape = N::shape(kind).expect("a record shape");
    let words = arena.words(at, shape.words).expect("a record");
    let mut cells = Vec::new();
    for &cell in shape.cells {
        for (item, value) in (0..).zip(sittir_parity_tests::slot_cells(arena, words, cell)) {
            cells.push((CellSite { word: cell.word, item }, Cell::decode(value, arena).expect("a cell")));
        }
    }
    cells
}

#[test]
fn a_read_writes_no_fixed_token_row() {
    use sittir_typescript::render::{kind_ids as kind, options, AnyNode};
    use sittir_typescript::TypeScriptGrammar as Grammar;
    let arguments = read::<Grammar, AnyNode, _>(Grammar, options::defaults, "f(a, b)\n", |arena, root| {
        let at = record_of::<AnyNode>(arena, root, kind::ARGUMENTS);
        let named: Vec<Option<u32>> = cells_of::<AnyNode>(arena, at).into_iter().filter(|(_, cell)| matches!(cell, Cell::Leaf { .. })).map(|(site, _)| site_row(arena, at, site).ok()).collect();
        (side_of(arena, at).run.len(), named)
    });
    assert_eq!(arguments, (0, vec![None, None]), "the parentheses and the comma have no row, and the two leaves their cells state none");
}

#[test]
fn a_read_holds_a_unit_by_its_kind() {
    fn units<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, source: &str, holder: KindId) -> Vec<Option<u32>> {
        read::<G, N, _>(grammar, options, source, |arena, root| {
            let at = record_of::<N>(arena, root, holder);
            cells_of::<N>(arena, at).into_iter().filter(|(_, cell)| matches!(cell, Cell::Unit { .. })).map(|(site, _)| site_row(arena, at, site).ok()).collect()
        })
    }
    assert_eq!(units::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, "fn f(x: u8) {}\n", sittir_rust::render::kind_ids::PARAMETER), [None]);
    assert_eq!(units::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, "f()\n", sittir_typescript::render::kind_ids::EXPRESSION_STATEMENT), [None]);
}

const GRAMMARS: [(&str, ShapeFn); 5] = [
    ("rust", <sittir_rust::render::AnyNode as RecordCells>::shape),
    ("typescript", <sittir_typescript::render::AnyNode as RecordCells>::shape),
    ("python", <sittir_python::render::AnyNode as RecordCells>::shape),
    ("regex", <sittir_regex::render::AnyNode as RecordCells>::shape),
    ("scm", <sittir_scm::render::AnyNode as RecordCells>::shape),
];

const KINDS: u16 = 2048;

#[test]
fn record_shapes_order_cells_as_their_bodies_write_them() {
    use sittir_rust::render::kind_ids as rust;
    let reference = <sittir_rust::render::AnyNode as RecordCells>::shape(rust::REFERENCE_TYPE).expect("a record");
    let written: Vec<String> = reference
        .order
        .iter()
        .map(|slot| match *slot {
            BodySlot::Cell(at) => reference.cells[usize::from(at)].key.to_owned(),
            BodySlot::Flag { kind, .. } => {
                assert_eq!(kind, rust::MUTABLE_SPECIFIER);
                "flag".to_owned()
            }
            BodySlot::Count { .. } => "count".to_owned(),
            BodySlot::TextFlag { .. } => panic!("an order names no text flag"),
        })
        .collect();
    assert_eq!(written, ["_lifetime", "flag", "_type"]);

    for (grammar, shape) in GRAMMARS {
        for id in 0..KINDS {
            let Some(record) = shape(KindId(id)) else { continue };
            let mut cells: Vec<usize> = record.order.iter().filter_map(|slot| if let BodySlot::Cell(at) = slot { Some(usize::from(*at)) } else { None }).collect();
            cells.sort_unstable();
            assert_eq!(cells, (0..record.cells.len()).collect::<Vec<_>>(), "{grammar} kind {id}: one order entry per cell");
            let presences: Vec<_> = record.order.iter().filter(|slot| matches!(slot, BodySlot::Flag { .. } | BodySlot::Count { .. })).collect();
            assert!(presences.iter().enumerate().all(|(at, slot)| !presences[..at].contains(slot)), "{grammar} kind {id}: one order entry per presence slot");
        }
    }
}

#[test]
fn record_shapes_hold_the_tokens_their_bodies_write_at_each_edge() {
    use sittir_python::render::kind_ids as python;
    let suite = <sittir_python::render::AnyNode as RecordCells>::shape(python::SUITE_BLOCK).expect("a record");
    assert_eq!(suite.edges[0], [EdgePart::Token(python::_INDENT)]);
    let simple = <sittir_python::render::AnyNode as RecordCells>::shape(python::_SIMPLE_STATEMENTS).expect("a record");
    assert_eq!(simple.edges[1], [EdgePart::Token(python::_NEWLINE)]);
}

type ListAnswer = (KindId, KindId, u32, u32, KindId, Vec<SlotLayout>);

fn list_answers<G: EngineGrammar, B: Backing<G>>(tree: &B) -> Vec<ListAnswer> {
    read_kids::<G, B>(tree).into_iter().filter_map(|kid| Some((kid.grammar, kid.display, kid.start, kid.end, tree.slot_separator(kid.index)?, tree.slot_layouts(kid.index)))).collect()
}

fn delimiters<G: EngineGrammar + Copy, B: Backing<G>>(grammar: G, tree: &B) -> Vec<(KindId, u32, u32, Delimiter)> {
    let kids = read_kids::<G, B>(tree);
    let mut nodes = tree.nodes();
    kids.iter().filter_map(|kid| Some((kid.grammar, kid.start, kid.end, grammar.delimiter(&mut nodes, kid)?))).collect()
}

fn each_read<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, mut check: impl FnMut(&str, &ParsedTree<G>, &Records<'_, G>)) {
    let extra = if name == "typescript" { MIXED_LISTS.as_slice() } else { &[] };
    for source in fixture_sources(name).iter().map(String::as_str).chain(extra.iter().copied()) {
        over_tree_and_records::<G, N>(grammar, options, source, |tree, records| check(source, tree, records));
    }
}

macro_rules! each_grammar {
    ($check:ident) => {
        $check::<_, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults);
        $check::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults);
        $check::<_, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults);
        $check::<_, sittir_regex::render::AnyNode>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults);
        $check::<_, sittir_scm::render::AnyNode>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults);
    };
}

/// `each_grammar`, and the three grammars it leaves out.
macro_rules! every_grammar {
    ($check:ident) => {
        each_grammar!($check);
        $check::<_, sittir_csharp::render::AnyNode>("csharp", sittir_csharp::CsharpGrammar, sittir_csharp::render::options::defaults);
        $check::<_, sittir_go::render::AnyNode>("go", sittir_go::GoGrammar, sittir_go::render::options::defaults);
        $check::<_, sittir_java::render::AnyNode>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults);
    };
}

#[test]
fn edge_levels_agree_from_render_bodies() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        let chains = edge_chains::<G, N>(name, grammar, options, &edge_sources(name));
        assert!(!chains.compared.is_empty(), "{name}: some edge level compared");
        eprintln!("{name}: {} edge levels equal, {} chains place the same, {} chains listed, {} chains reordered", chains.compared.len(), chains.same_placed.len(), chains.listed.len(), chains.reordered.len());
        let reordered: Vec<String> = chains.reordered.iter().map(|chain| format!("{:?} {:?}", chain.side, chain.source)).collect();
        assert_eq!(reordered.len(), reordered_chains(name), "{name}: the chains that end in another set flag than the body writes first: {reordered:#?}");
    }
    each_grammar!(check);
}

/// How many edge chains of `name`'s sources end, in the source, in another
/// of one holder's set flags than its body writes first, as many as the
/// fixtures the validators count as rendering their flags in the body's
/// order: typescript's `readonly abstract` field, written `abstract
/// readonly`, at the edge of the member and of the field.
fn reordered_chains(name: &str) -> usize {
    match name {
        "typescript" => 4,
        _ => 0,
    }
}

#[test]
fn edge_levels_at_a_zero_width_fixed_token_agree() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, token: KindId) {
        let source = with_layout(name).expect("a layout file").to_owned();
        let chains = edge_chains::<G, N>(name, grammar, options, &[source]);
        assert!(chains.compared.iter().any(|level| level.grammar == token), "{name}: the zero-width token is an edge level");
    }
    check::<_, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, sittir_python::render::kind_ids::_NEWLINE);
    check::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, sittir_typescript::render::kind_ids::_AUTOMATIC_SEMICOLON);
}

/// A record whose render body picks the arm at its edge by a slot's kind
/// gives that edge's chain as its tree does, through the arm the cell's
/// kind picks: C#'s member bodies after their block, arrow and bodiless
/// forms, and Java's assert statements with and without a message.
#[test]
fn an_edge_under_a_kind_gated_arm_reads_the_arm_the_cell_s_kind_picks() {
    use sittir_core::options::Side;
    use sittir_csharp::render::kind_ids as cs;
    use sittir_java::render::kind_ids as java;
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[&str], gated: &[(KindId, Side)]) {
        let sources: Vec<String> = sources.iter().map(|source| (*source).to_owned()).collect();
        let chains = edge_chains::<G, N>(name, grammar, options, &sources);
        let differing: Vec<_> = chains.same_placed.iter().chain(&chains.listed).filter(|chain| gated.iter().any(|&(holder, side)| chain.side == side && chain.in_source[0].grammar == holder)).collect();
        assert!(differing.is_empty(), "{name}: a gated edge's chain differs from its tree's: {differing:#?}");
        for (holder, _) in gated {
            assert!(chains.compared.iter().any(|level| level.grammar == *holder), "{name}: an edge of {holder:?} compared");
        }
    }
    let members = [cs::METHOD_DECLARATION, cs::CONSTRUCTOR_DECLARATION, cs::DESTRUCTOR_DECLARATION, cs::OPERATOR_DECLARATION, cs::CONVERSION_OPERATOR_DECLARATION, cs::ACCESSOR_DECLARATION, cs::PROPERTY_DECLARATION, cs::LOCAL_FUNCTION_STATEMENT];
    check::<_, sittir_csharp::render::AnyNode>(
        "csharp",
        sittir_csharp::CsharpGrammar,
        sittir_csharp::render::options::defaults,
        &[
            "abstract class C { int M() { return 1; } int N() => 1; abstract int O(); int z; }",
            "abstract class C { C() { } C(int a) => z = a; extern C(long a); int z; }",
            "abstract class C { ~C() { } ~C() => z = 0; extern ~C(); int z; }",
            "abstract class C { public static C operator +(C a, C b) { return a; } public static C operator -(C a, C b) => a; public static extern C operator *(C a, C b); int z; }",
            "abstract class C { public static implicit operator int(C c) { return 0; } public static explicit operator long(C c) => 0; public static extern implicit operator short(C c); int z; }",
            "abstract class C { int P { get { return 1; } set => z = value; init; } int z; }",
            "abstract class C { int P { get; set; } int Q => 1; int R { get; } = 1; int z; }",
            "abstract class C { void M() { void A() { } int B() => 1; static extern int D(); int y = 0; } int z; }",
        ],
        &members.map(|member| (member, Side::After)),
    );
    check::<_, sittir_java::render::AnyNode>(
        "java",
        sittir_java::JavaGrammar,
        sittir_java::render::options::defaults,
        &["class A { void m() { int y = 0; assert y > 0; assert y > 0 : \"m\"; y = 1; } }"],
        &[(java::ASSERT_STATEMENT, Side::Before), (java::ASSERT_STATEMENT, Side::After)],
    );
}

/// A display kind's edges read from its record as its tree gives them, and
/// a chain that differs places through its stamped kind's arms what the
/// tree's places: Rust's method declarations with and without a body, in a
/// trait and in an impl, Python's method declaration, bare and decorated,
/// and Go's type constraint.
#[test]
fn a_display_kind_s_edges_read_as_its_tree_gives_them() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[&str], displays: &[KindId]) {
        let sources: Vec<String> = sources.iter().map(|source| (*source).to_owned()).collect();
        let chains = edge_chains::<G, N>(name, grammar, options, &sources);
        let listed: Vec<_> = chains.listed.iter().chain(&chains.reordered).filter(|chain| displays.contains(&chain.in_source[0].stamp)).collect();
        assert!(listed.is_empty(), "{name}: a display kind's edge ends elsewhere than its tree's: {listed:#?}");
        for display in displays {
            assert!(chains.compared.iter().any(|level| level.stamp == *display), "{name}: an edge of {display:?} compared");
        }
    }
    use sittir_rust::render::kind_ids as rust;
    check::<_, sittir_rust::render::AnyNode>(
        "rust",
        sittir_rust::RustGrammar,
        sittir_rust::render::options::defaults,
        &["trait T { fn m(&self); pub fn n(&self) {} }\nimpl S { async fn o(&self) {} }\n"],
        &[rust::_METHOD_DECLARATION, rust::_SIGNATURE_METHOD_DECLARATION],
    );
    check::<_, sittir_python::render::AnyNode>(
        "python",
        sittir_python::PythonGrammar,
        sittir_python::render::options::defaults,
        &["class C:\n    def m(self):\n        pass\n\n    @property\n    def n(self):\n        pass\n"],
        &[sittir_python::render::kind_ids::_METHOD_DECLARATION],
    );
    check::<_, sittir_go::render::AnyNode>("go", sittir_go::GoGrammar, sittir_go::render::options::defaults, &["package p\n\nfunc f[T int | ~string, U any]() {}\n"], &[sittir_go::render::kind_ids::_TYPE_CONSTRAINT]);
}

#[test]
fn an_edge_chain_at_a_root_after_leading_whitespace_is_read_from_the_whole_source() {
    use sittir_core::engine::Backing as _;
    use sittir_core::nodes::Nodes as _;
    use sittir_core::options::Side;
    use sittir_core::render::SourceTable as _;
    use sittir_core::slot::NodeIdOrCoordinate;
    use sittir_core::types::NodeIndex;
    use sittir_rust::render::{kind_ids as kind, options, AnyNode};
    use sittir_rust::RustGrammar as Grammar;
    let levels = |source: &str, side: Side| {
        let tree = parsed(Grammar, options::defaults(), source);
        let coordinate = tree.read_ctx().coordinate_of(&tree.nodes().kid(NodeIndex::ROOT));
        let mut object = Vec::new();
        tree.seating().for_each_edge_level((&coordinate).into(), side, &mut |level| object.push(level.grammar));
        let mut engine = Engine::new(Grammar, options::defaults()).expect("an engine");
        let root = engine.parse_records::<AnyNode>(source).expect("a read").root.expect("a root");
        let built = engine.written().built();
        let records = Records::over(&engine, &built, root).expect("the records");
        let name = records.node_names().and_then(|names| names.name(NodeIndex::ROOT)).expect("the root's name");
        let mut arena = Vec::new();
        records.seating().for_each_edge_level(NodeIdOrCoordinate::of(name), side, &mut |level| arena.push(level.grammar));
        assert_eq!(arena, object, "{source:?} {side:?}");
        object
    };
    assert_eq!(levels("\n\nfn f() {}", Side::Before), [kind::SOURCE_FILE]);
    assert!(levels("\n\nfn f() {}", Side::After).len() > 1, "the last item ends where the source does");
    assert_eq!(levels("\n\nfn f() {}\n", Side::After), [kind::SOURCE_FILE]);
    assert!(levels("fn f() {}", Side::Before).len() > 1, "the first item starts where the source does");
}

#[test]
fn parsed_lists_answer_their_separators_from_stamps() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        each_read::<G, N>(name, grammar, options, |source, tree, records| {
            assert_eq!(list_answers::<G, _>(records), list_answers::<G, _>(tree), "{name} {source:?}");
        });
    }
    each_grammar!(check);
}

#[test]
fn the_query_reads_the_stored_delimiter() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        each_read::<G, N>(name, grammar, options, |source, tree, records| {
            assert_eq!(delimiters(grammar, records), delimiters(grammar, tree), "{name} {source:?}");
        });
    }
    each_grammar!(check);
}

fn over_tree_and_records<G: RecordGrammar + Copy, N: HydrateNode>(grammar: G, options: fn() -> ResolvedOptions, source: &str, answer: impl FnOnce(&ParsedTree<G>, &Records<'_, G>)) {
    let tree = parsed(grammar, options(), source);
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let Some(root) = engine.parse_records::<N>(source).expect("a read").root else { return };
    let built = engine.written().built();
    let Ok(records) = Records::over(&engine, &built, root) else { return };
    answer(&tree, &records);
}

/// A query's item: its stamped kind, its span (none for a unit), and the
/// id of its node (none for a unit).
type Listed = (KindId, Option<Span>, Option<NodeIndex>);

fn listed<G: EngineGrammar, B: Backing<G>>(tree: &B, index: NodeIndex, depth: Option<u32>) -> Vec<Listed> {
    let mut nodes = tree.nodes();
    let (found, _) = tree.descendants_under(&mut nodes, index, &[], None, None, u32::MAX, depth).expect("a walk");
    let ctx = tree.read_ctx();
    found
        .into_iter()
        .map(|item| match item {
            Descendant::Node(kid) => (ctx.stamped_kind(kid.grammar, kid.display), Some(kid.span()), Some(kid.index)),
            Descendant::Unit(kind) => (kind, None, None),
        })
        .collect()
}

/// The nodes a query lists alike over `tree` and `records`, by their ids in
/// each: a unit by its kind, which a kept row shows as a unit too.
fn aligned(context: &str, tree: &[Listed], records: &[Listed]) -> Vec<(NodeIndex, NodeIndex)> {
    assert_eq!(tree.len(), records.len(), "{context}:\n  tree {tree:?}\n  records {records:?}");
    tree.iter()
        .zip(records)
        .filter_map(|(one, other)| {
            assert_eq!((one.0, one.1), (other.0, other.1), "{context}:\n  tree {tree:?}\n  records {records:?}");
            Some((one.2?, other.2?))
        })
        .collect()
}

#[test]
fn queries_list_units_in_render_body_order() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        let mut sources = read_fixtures(name);
        sources.extend(out_of_order_units(name).into_iter().map(str::to_owned));
        for source in &sources {
            over_tree_and_records::<G, N>(grammar, options, source, |tree, records| {
                let context = format!("{name} {source:?}");
                let whole = aligned(&context, &listed::<G, _>(tree, NodeIndex::ROOT, None), &listed::<G, _>(records, NodeIndex::ROOT, None));
                for (at, held) in std::iter::once((NodeIndex::ROOT, NodeIndex::ROOT)).chain(whole) {
                    aligned(&context, &listed::<G, _>(tree, at, Some(1)), &listed::<G, _>(records, held, Some(1)));
                    aligned(&context, &listed::<G, _>(tree, at, None), &listed::<G, _>(records, held, None));
                }
            });
        }
    }
    each_grammar!(check);
}

fn units_list_alike<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[&str]) {
    for source in sources {
        over_tree_and_records::<G, N>(grammar, options, source, |tree, records| {
            aligned(&format!("{name} {source:?}"), &listed::<G, _>(tree, NodeIndex::ROOT, None), &listed::<G, _>(records, NodeIndex::ROOT, None));
        });
    }
}

#[test]
fn a_query_lists_a_fixed_text_alias_unit_as_records_do() {
    units_list_alike::<_, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &["crate mod foo; use crate::a;\n", "pub(self) fn f() {}\n"]);
    units_list_alike::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &["class C { m(): this { return this; } }\n"]);
}

#[test]
fn a_query_lists_a_folded_or_two_id_token_unit_as_records_do() {
    units_list_alike::<_, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &["fn f() { !a; m!(); }\n"]);
    units_list_alike::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &["`a`; \"b\";\n", "import.meta;\nfunction f(this: T) {}\n"]);
    units_list_alike::<_, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &["from a import *\na * b\n"]);
}

#[test]
fn a_named_fixed_token_leaves_query_results() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        for pair in named_fixed_pairs(name) {
            over_tree_and_records::<G, N>(grammar, options, pair.source, |tree, records| {
                let count = |items: &[Listed], of: &str| items.iter().filter(|item| G::kind_name(item.0) == of).count();
                let (whole, held) = (listed::<G, _>(tree, NodeIndex::ROOT, None), listed::<G, _>(records, NodeIndex::ROOT, None));
                assert!(read_kids::<G, _>(tree).iter().any(|kid| [kid.grammar, kid.display].iter().any(|&kind| G::kind_name(kind) == pair.token)), "{name} {pair:?}: the source holds the token");
                assert_eq!(count(&held, pair.token), 0, "{name} {pair:?}: the token leaves the query");
                assert!(count(&whole, pair.holder) > 0, "{name} {pair:?}: the source holds the holder");
                assert_eq!(count(&held, pair.holder), count(&whole, pair.holder), "{name} {pair:?}: the holder is found as often");
            });
        }
    }
    each_grammar!(check);
}

fn line_starts_agree<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, source: &str) -> usize {
    let mut compared = 0;
    over_tree_and_records::<G, N>(grammar, options, source, |tree, records| {
        let held = records.seating();
        let mut nodes = tree.nodes();
        for (same, kid) in same_nodes::<G, _>(tree, records) {
            let Some(id) = records.node_names().and_then(|names| names.name(kid.index)) else { continue };
            let by_position = sittir_core::engine::line_starts_inside_tokens(&mut nodes, same.index, source.as_bytes(), G::WHITESPACE);
            assert_eq!(by_position, held.line_starts_inside_tokens(NodeIdOrCoordinate::of(id)), "{name} {source:?}: at {kid:?}");
            compared += 1;
        }
    });
    compared
}

#[test]
fn depth_moves_agree_without_depth_member_rows() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        let (mut compared, mut moved) = (0, 0);
        for source in read_fixtures(name) {
            over_tree_and_records::<G, N>(grammar, options, &source, |tree, records| {
                let (whole, held, ctx) = (tree.seating(), records.seating(), tree.read_ctx());
                for (same, kid) in same_nodes::<G, _>(tree, records) {
                    let Some(id) = records.node_names().and_then(|names| names.name(kid.index)) else { continue };
                    let coordinate = ctx.coordinate_of(&same);
                    let depth = whole.depth_move((&coordinate).into());
                    assert_eq!(depth, held.depth_move(NodeIdOrCoordinate::of(id)), "{name} {source:?}");
                    compared += 1;
                    moved += usize::from(depth != 0);
                }
            });
        }
        eprintln!("{name}: {compared} depth moves equal, {moved} of them nonzero");
    }
    each_grammar!(check);
}

#[test]
fn line_starts_agree_from_the_stamped_bit() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        let compared: usize = read_fixtures(name).iter().map(|source| line_starts_agree::<G, N>(name, grammar, options, source)).sum();
        eprintln!("{name}: {compared} nodes' line starts equal");
    }
    every_grammar!(check);
}

/// The line breaks that are bytes of a token under each node of `source`, as
/// its tree and its records answer them (`SourceTable::token_breaks`), the
/// kinds whose text ends in layout read from the grammar's options
/// (`KindFlags::LAYOUT_BREAKS`); how many nodes held one.
fn token_breaks_agree<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, source: &str) -> usize {
    use sittir_core::options::KindFlags;
    let resolved = options();
    let layout = |kind: KindId| resolved.kind_has(kind, KindFlags::LAYOUT_BREAKS);
    let mut held_breaks = 0;
    over_tree_and_records::<G, N>(grammar, options, source, |tree, records| {
        let (whole, held, ctx) = (tree.seating(), records.seating(), tree.read_ctx());
        for (same, kid) in same_nodes::<G, _>(tree, records) {
            let Some(id) = records.node_names().and_then(|names| names.name(kid.index)) else { continue };
            let coordinate = ctx.coordinate_of(&same);
            let breaks = whole.token_breaks((&coordinate).into(), &layout);
            assert_eq!(breaks, held.token_breaks(NodeIdOrCoordinate::of(id), &layout), "{name} {source:?}: at {kid:?}");
            held_breaks += usize::from(!breaks.is_empty());
        }
    });
    held_breaks
}

#[test]
fn breaks_inside_tokens_agree_in_both_storages() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        let sources = read_fixtures(name).into_iter().flat_map(|source| {
            let crlf = source.replace('\n', "\r\n");
            let broken_off = crlf[..crlf.floor_char_boundary(crlf.len() * 2 / 3)].to_owned();
            [crlf, broken_off]
        });
        let held: usize = sources.map(|source| token_breaks_agree::<G, N>(name, grammar, options, &source)).sum();
        eprintln!("{name}: {held} nodes hold a line break inside a token, alike in both storages");
    }
    every_grammar!(check);
}

/// The lines of `source` that start inside a token, as its tree and its
/// records both answer for its root.
fn lines_inside_tokens<G: RecordGrammar + Copy, N: HydrateNode>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> Vec<&str> {
    let mut lines = Vec::new();
    over_tree_and_records::<G, N>(grammar, options, source, |tree, records| {
        let starts = tree.line_starts_inside_tokens(NodeIndex::ROOT).expect("the root's line starts");
        let root = records.node_names().and_then(|names| names.name(NodeIndex::ROOT)).expect("the root's name");
        assert_eq!(starts, records.seating().line_starts_inside_tokens(NodeIdOrCoordinate::of(root)), "{source:?}");
        lines = starts.iter().map(|&at| source[at as usize..].lines().next().unwrap_or_default()).collect();
    });
    lines
}

#[test]
fn a_line_after_a_token_s_line_break_starts_inside_a_token_only_where_text_goes_on() {
    let java = |source| lines_inside_tokens::<_, sittir_java::render::AnyNode>(sittir_java::JavaGrammar, sittir_java::render::options::defaults, source);
    assert_eq!(java("class C {\nString s = \"\"\"\na\n  b\n\"\"\";\n}\n"), ["a", "  b", "\"\"\";"], "a text block's lines, its closing quotes' too");
    assert_eq!(java("class C {\nString s = \"\"\"\n\\t a\n\"\"\";\n}\n"), ["\\t a", "\"\"\";"], "a text block that starts with an escape");
    assert_eq!(java("class C {\nString s = \"\"\"\n\"\"\";\n}\n"), ["\"\"\";"], "an empty text block");
    assert_eq!(java("class C {\n// c\nint a;\n}\n"), [""; 0], "a comment");
    let go = |source| lines_inside_tokens::<_, sittir_go::render::AnyNode>(sittir_go::GoGrammar, sittir_go::render::options::defaults, source);
    assert_eq!(go("package p\n\nconst (\na = 1\nb = 2\n)\n\nfunc f() {\na()\nl:\nb()\n}\n"), [""; 0], "what a statement's line break ends");
    assert_eq!(go("package p\n\nvar x = `a\n b\n`\n"), [" b", "`"], "a raw string");
    let csharp = |source| lines_inside_tokens::<_, sittir_csharp::render::AnyNode>(sittir_csharp::CsharpGrammar, sittir_csharp::render::options::defaults, source);
    assert_eq!(csharp("#define A\n#undef B\n#if A\n#endif\nclass C { string s = @\"a\n b\n\"; }\n"), [" b", "\"; }"], "directives, and a verbatim string");
    let rust = |source| lines_inside_tokens::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, source);
    assert_eq!(rust("mod m {\n/// c\nfn f() {}\n//! d\n/** e\nf */\nfn g() { h(\"a\\\nb\"); }\n}\n"), ["f */", "b\"); }"], "comments, and a string's escaped line break");
    let python = |source| lines_inside_tokens::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, source);
    assert_eq!(python("x = f\"\"\"a\n{b}\n\"\"\"\ny = \\\n1\n"), ["{b}", "\"\"\""], "an interpolated string, and a continued line");
    assert_eq!(python("x = f\"\"\"a\\\n {b}\"\"\"\n"), [" {b}\"\"\""], "a string piece after an escaped line break, starting with a space");
}

#[test]
fn a_crlf_leaf_followed_by_a_fixed_token_keeps_its_line_start() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        let source = match name {
            "typescript" => "`a\r\n${b}`;\n",
            "python" => "f\"\"\"a\r\n{b}\"\"\"\n",
            _ => return,
        };
        assert!(line_starts_agree::<G, N>(name, grammar, options, source) > 0, "{name}: the source holds nodes");
    }
    each_grammar!(check);
}

#[test]
fn a_token_read_by_its_interior_keeps_the_lines_inside_it() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) {
        let source = match name {
            "rust" => "fn f() { let c = '\n'; }\n",
            _ => return,
        };
        assert!(line_starts_agree::<G, N>(name, grammar, options, source) > 0, "{name}: the source holds nodes");
        over_tree_and_records::<G, N>(grammar, options, source, |tree, _| {
            let nodes = &mut tree.nodes();
            assert!(!sittir_core::engine::line_starts_inside_tokens(nodes, NodeIndex::ROOT, source.as_bytes(), G::WHITESPACE).is_empty(), "{name}: a line starts inside the token");
        });
    }
    each_grammar!(check);
}

/// What holds a placed side: its kind and span, for a leaf no row describes
/// its `TextRef`'s, and no span for a unit, which a read without rows knows
/// by its cell alone, or for a flag's keyword, which it knows by its
/// holder's bit.
fn holder_of<G: RecordGrammar, N: RecordCells>(arena: &dyn ArenaRead, site: NodeSite) -> (KindId, Option<Span>) {
    match site {
        NodeSite::Record(at) => {
            let side = side_of(arena, at);
            let kind = side.node.map_or_else(|| header_of(arena.words(at, 1).expect("a header")[0]).0, |facts| facts.kind);
            (kind, side.at.and_then(text_span))
        }
        NodeSite::Row { holder, word } => {
            let mut at = 0;
            let entry = side_of(arena, holder).run.into_iter().find(|entry| {
                let here = at;
                at += entry.words();
                here == word
            });
            match entry.expect("an entry at the row's word") {
                RunEntry::Row { facts, span, .. } => (facts.kind, Some(span)),
                RunEntry::Record { at, .. } => holder_of::<G, N>(arena, NodeSite::Record(at)),
            }
        }
        NodeSite::Leaf(site) | NodeSite::Unit(site) => {
            let kind = header_of(arena.words(site.holder, 1).expect("a header")[0]).0;
            let shape = N::shape(kind).expect("a record shape");
            let words = arena.words(site.holder, shape.words).expect("a record");
            let cell = *shape.cells.iter().find(|cell| cell.word == site.word).expect("the site's cell");
            let held = sittir_parity_tests::slot_cells(arena, words, cell);
            let value = Cell::decode(*held.get(site.item.0 as usize).expect("the site's item"), arena);
            match value.expect("a cell") {
                Cell::Leaf { kind, text, .. } => (kind, text_span(arena.text_ref_at(text).expect("a leaf's TextRef"))),
                unit => (unit.kind().expect("a unit's kind"), None),
            }
        }
        NodeSite::Flag { holder, word, bit } => {
            let kind = header_of(arena.words(holder, 1).expect("a header")[0]).0;
            let shape = N::shape(kind).expect("a record shape");
            let keyword = shape.order.iter().find_map(|part| match *part {
                BodySlot::Flag { word: at, bit: held, tokens, .. } if at == word && held == bit => tokens.first().copied(),
                _ => None,
            });
            (keyword.expect("the flag's keyword"), None)
        }
        NodeSite::Count { .. } => panic!("a side is placed on a count slot's keyword"),
    }
}

/// A placed side: its holder's kind and span, the side, and the extra's kind
/// and span.
type PlacedSide = (KindId, Option<Span>, TriviaSide, KindId, Span);

fn placed_sides<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> (Vec<PlacedSide>, Vec<Placed>) {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let (_, placed) = engine.parse_placed::<N>(source).expect("a read");
    let built = engine.written().built();
    let sides = placed
        .iter()
        .map(|one| {
            let (kind, span) = holder_of::<G, N>(&*built, one.site);
            (kind, span, one.side, one.kind, one.span)
        })
        .collect();
    (sides, placed)
}

fn rendered<G: RecordGrammar + Copy, N: HydrateNode>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> String {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let root = engine.parse_records::<N>(source).expect("a read").root.expect("a root record");
    let (built, options) = (engine.written().built(), engine.options().clone());
    sittir_parity_tests::rendered_text(engine.render_at(&built, root, ChangedEdges::default(), &options, false, |_| Ok(())).expect("a render"))
}

#[test]
fn a_comment_beside_a_flag_is_the_flag_s_side() {
    type N = sittir_rust::render::AnyNode;
    let (grammar, options) = (sittir_rust::RustGrammar, sittir_rust::render::options::defaults as fn() -> ResolvedOptions);
    let source = "fn f(x: & /* c */ mut T) {}";
    assert_eq!(rendered::<_, N>(grammar, options, source), source);
    let (sides, placed) = placed_sides::<_, N>(grammar, options, source);
    assert!(placed.iter().any(|one| matches!(one.site, NodeSite::Flag { .. }) && one.side == TriviaSide::Leading), "the comment leads the flag's keyword, at its site: {placed:?}");
    let at = u32::try_from(source.find('T').expect("the type")).expect("an offset");
    assert!(!sides.iter().any(|side| side.1 == Some(Span { start: at, end: at + 1 })), "no side is placed on `T`: {sides:?}");
}

#[test]
fn a_comment_beside_a_unit_keeps_its_side_through_the_units_site() {
    type N = sittir_rust::render::AnyNode;
    let (grammar, options) = (sittir_rust::RustGrammar, sittir_rust::render::options::defaults as fn() -> ResolvedOptions);
    let source = "fn f(x: /* c */ u8) {}";
    assert_eq!(rendered::<_, N>(grammar, options, source), source);
    let (_, placed) = placed_sides::<_, N>(grammar, options, source);
    assert!(placed.iter().any(|one| matches!(one.site, NodeSite::Unit(_))), "a side is keyed to the unit's site: {placed:?}");
}

/// The node of kind `kind` spanning `text` in `source`, written where a
/// template writes a child's coordinate (`write_between_edges`) between two
/// `,`, over the tree and over its records.
fn written_between_commas<G: RecordGrammar + Copy, N: HydrateNode>(grammar: G, options: fn() -> ResolvedOptions, source: &str, kind: KindId, text: &str) -> (String, String) {
    let mut written = (String::new(), String::new());
    over_tree_and_records::<G, N>(grammar, options, source, |tree, records| {
        let (own, held) = same_nodes::<G, _>(tree, records).into_iter().find(|(one, _)| one.grammar == kind && &source[Span { start: one.start, end: one.end }.range()] == text).expect("the node");
        let kind = Some(tree.read_ctx().stamped_kind(own.grammar, own.display));
        let coordinate = sittir_core::slot::NodeCoordinate { kind, ..sittir_core::slot::NodeCoordinate::new(tree.tree_id(), own.index, NodeIndex::new(own.index.get() + own.count), own.span()) };
        let id = records.node_names().and_then(|names| names.name(held.index)).expect("a named record");
        let write = |sources: &dyn sittir_core::render::SourceTable, at: NodeIdOrCoordinate<'_>| {
            let options = options();
            let mut out = Vec::new();
            let mut writer = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(grammar.whitespace().0).with_indent(&options.indent).with_sources(sources).with_options(&options);
            writer.text(",").expect("the comma");
            at.write_between_edges(&mut writer, false).expect("the slice");
            writer.text(",").expect("the comma");
            writer.finish().expect("the render");
            String::from_utf8(out).unwrap()
        };
        written = (write(&tree.seating(), (&coordinate).into()), write(&records.seating(), NodeIdOrCoordinate::of(id)));
    });
    written
}

#[test]
fn a_boundary_arm_keyed_by_a_union_member_places_its_flank_in_both_storages() {
    use sittir_rust::render::{kind_ids, options};
    fn flank() -> ResolvedOptions {
        let serde_json::Value::Object(settings) = serde_json::json!({"traitBounds": {"bounds": {"end": kind_ids::_NEWLINE.0}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flank admits a newline")
    }
    let (tree, records) = written_between_commas::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, flank, "trait G { type N: fmt::Display; }", kind_ids::TRAIT_BOUNDS, ": fmt::Display");
    assert_eq!((tree.as_str(), records.as_str()), (",: fmt::Display\n,", ",: fmt::Display\n,"));
}

#[test]
fn a_rust_tuple_type_flank_keyed_by_a_union_member_places_both_edges_in_both_storages() {
    use sittir_rust::render::{kind_ids, options};
    fn flanks() -> ResolvedOptions {
        let newline = kind_ids::_NEWLINE.0;
        let serde_json::Value::Object(settings) = serde_json::json!({"tupleTypeElements": {"item": {"start": newline, "end": newline}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flanks admit a newline")
    }
    let (tree, records) = written_between_commas::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, flanks, "fn f(x: (fmt::Display, fmt::Debug)) {}", kind_ids::_TUPLE_TYPE_ELEMENTS, "fmt::Display, fmt::Debug");
    assert_eq!((tree.as_str(), records.as_str()), (",\nfmt::Display, fmt::Debug\n,", ",\nfmt::Display, fmt::Debug\n,"));
}

#[test]
fn a_typescript_implements_flank_keyed_by_a_union_member_places_its_end_in_both_storages() {
    use sittir_typescript::render::{kind_ids, options};
    fn flank() -> ResolvedOptions {
        let serde_json::Value::Object(settings) = serde_json::json!({"implementsClause": {"type": {"end": kind_ids::_NEWLINE.0}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flank admits a newline")
    }
    let (tree, records) = written_between_commas::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, flank, "class C implements ns.B {}", kind_ids::IMPLEMENTS_CLAUSE, "implements ns.B");
    assert_eq!((tree.as_str(), records.as_str()), (",implements ns.B\n,", ",implements ns.B\n,"));
}

#[test]
fn a_typescript_types_flank_keyed_by_a_union_member_places_both_edges_in_both_storages() {
    use sittir_typescript::render::{kind_ids, options};
    fn flanks() -> ResolvedOptions {
        let newline = kind_ids::_NEWLINE.0;
        let serde_json::Value::Object(settings) = serde_json::json!({"types": {"item": {"start": newline, "end": newline}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flanks admit a newline")
    }
    let (tree, records) = written_between_commas::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, flanks, "let x: A<ns.B, ns.C>;", kind_ids::TYPES, "ns.B, ns.C");
    assert_eq!((tree.as_str(), records.as_str()), (",\nns.B, ns.C\n,", ",\nns.B, ns.C\n,"));
}

#[test]
fn a_typescript_tuple_member_flank_keyed_by_a_union_member_places_both_edges_in_both_storages() {
    use sittir_typescript::render::{kind_ids, options};
    fn flanks() -> ResolvedOptions {
        let newline = kind_ids::_NEWLINE.0;
        let serde_json::Value::Object(settings) = serde_json::json!({"tupleTypeMembers": {"item": {"start": newline, "end": newline}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flanks admit a newline")
    }
    let (tree, records) = written_between_commas::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, flanks, "let x: [ns.B, ns.C];", kind_ids::TUPLE_TYPE_MEMBERS, "ns.B, ns.C");
    assert_eq!((tree.as_str(), records.as_str()), (",\nns.B, ns.C\n,", ",\nns.B, ns.C\n,"));
}

#[test]
fn a_boundary_arm_keyed_by_a_spelled_enum_member_places_its_site_in_both_storages() {
    use sittir_typescript::render::{kind_ids, options};
    fn after() -> ResolvedOptions {
        let serde_json::Value::Object(settings) = serde_json::json!({"predefinedType": {"unique": {"after": kind_ids::_NEWLINE.0}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the site admits a newline")
    }
    let (tree, records) = written_between_commas::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, after, "let a: unique symbol;", kind_ids::TYPE_ANNOTATION, ": unique symbol");
    assert_eq!((tree.as_str(), records.as_str()), (",: unique symbol\n,", ",: unique symbol\n,"));
}

#[test]
fn a_comment_in_a_union_members_empty_parentheses_is_placed_inside_it() {
    type N = sittir_typescript::render::AnyNode;
    use sittir_typescript::render::kind_ids;
    let (grammar, options) = (sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults as fn() -> ResolvedOptions);
    for source in ["interface I { set x(/* c */) }", "class C { set x(/* c */) {} }"] {
        assert_eq!(rendered::<_, N>(grammar, options, source), source);
        let (sides, _) = placed_sides::<_, N>(grammar, options, source);
        let held: Vec<(KindId, TriviaSide)> = sides.iter().map(|side| (side.0, side.2)).collect();
        assert_eq!(held, [(kind_ids::_SETTER_PARAMETERS, TriviaSide::Inner)], "{source}");
    }
}
