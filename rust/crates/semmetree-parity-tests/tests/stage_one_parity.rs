//! A read's records answer every reader as the tree they were read from
//! does.
#![cfg(feature = "arena")]

use semmetree_core::arena::{header_of, ArenaRead, BodySlot, Cell, EdgePart, HydrateNode, NodeSite, Placed, RecordCells, RecordGrammar, RecordShape};
use semmetree_core::engine::{Backing, Descendant, Engine, EngineGrammar, ParsedTree, Records};
use semmetree_core::layout::SlotLayout;
use semmetree_core::options::ResolvedOptions;
use semmetree_core::render::SourceTable as _;
use semmetree_core::slot::{ChangedEdges, NodeIdOrCoordinate};
use semmetree_core::spacing::{SpacingWriter, WordMatcher};
use semmetree_core::trivia_table::TriviaSide;
use semmetree_core::types::{Delimiter, KindId, NodeIndex, Span};
use semmetree_parity_tests::{edge_chains, edge_sources, fixture_sources, named_fixed_pairs, out_of_order_units, parsed, read_fixtures, read_kids, same_nodes, with_layout, MIXED_LISTS};

type ShapeFn = fn(KindId) -> Option<RecordShape>;

const GRAMMARS: [(&str, ShapeFn); 5] = [
    ("rust", <semmetree_rust::render::AnyNode as RecordCells>::shape),
    ("typescript", <semmetree_typescript::render::AnyNode as RecordCells>::shape),
    ("python", <semmetree_python::render::AnyNode as RecordCells>::shape),
    ("regex", <semmetree_regex::render::AnyNode as RecordCells>::shape),
    ("scm", <semmetree_scm::render::AnyNode as RecordCells>::shape),
];

const KINDS: u16 = 2048;

#[test]
fn record_shapes_order_cells_as_their_bodies_write_them() {
    use semmetree_rust::render::kind_ids as rust;
    let reference = <semmetree_rust::render::AnyNode as RecordCells>::shape(rust::REFERENCE_TYPE).expect("a record");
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
    use semmetree_python::render::kind_ids as python;
    let suite = <semmetree_python::render::AnyNode as RecordCells>::shape(python::SUITE_BLOCK).expect("a record");
    assert_eq!(suite.edges[0], [EdgePart::Token(python::_INDENT)]);
    let simple = <semmetree_python::render::AnyNode as RecordCells>::shape(python::_SIMPLE_STATEMENTS).expect("a record");
    assert_eq!(simple.edges[1], [EdgePart::Token(python::_NEWLINE)]);
}

type ListAnswer = (KindId, KindId, u32, u32, KindId, Vec<SlotLayout>);

fn list_answers<G: EngineGrammar, B: Backing<G>>(tree: &B) -> Vec<ListAnswer> {
    read_kids::<G, B>(tree).into_iter().filter_map(|kid| Some((kid.grammar, kid.display, kid.start, kid.end, tree.slot_separator(kid.index)?, tree.slot_layouts(kid.index)))).collect()
}

fn delimiters<G: EngineGrammar + Copy, B: Backing<G>>(grammar: G, tree: &B) -> Vec<(KindId, u32, u32, Delimiter)> {
    let kids = read_kids::<G, B>(tree);
    let (mut nodes, ctx) = (tree.nodes(), tree.read_ctx());
    kids.iter().filter_map(|kid| Some((ctx.stamped_kind(kid.grammar, kid.display), kid.start, kid.end, grammar.delimiter(&mut nodes, kid)?))).collect()
}

fn each_read<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, mut check: impl FnMut(&str, &ParsedTree<G>, &Records<'_, G>)) {
    let extra = if name == "typescript" { MIXED_LISTS.as_slice() } else { &[] };
    for source in fixture_sources(name).iter().map(String::as_str).chain(extra.iter().copied()) {
        over_tree_and_records::<G, N>(grammar, options, source, |tree, records| check(source, tree, records));
    }
}

macro_rules! each_grammar {
    ($check:ident) => {
        $check::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults);
        $check::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults);
        $check::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults);
        $check::<_, semmetree_regex::render::AnyNode>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults);
        $check::<_, semmetree_scm::render::AnyNode>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults);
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
/// readonly`, at the edge of the member and of the field, and its `in const`
/// type parameter, written `const in`, at the edge of the parameter and of
/// the list.
fn reordered_chains(name: &str) -> usize {
    match name {
        "typescript" => 8,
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
    check::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, semmetree_python::render::kind_ids::_NEWLINE);
    check::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, semmetree_typescript::render::kind_ids::_AUTOMATIC_SEMICOLON);
}

/// A record whose render body picks the arm at its edge by a slot's kind
/// gives that edge's chain as its tree does, through the arm the cell's
/// kind picks: C#'s member bodies after their block, arrow and bodiless
/// forms, and Java's assert statements with and without a message.
#[test]
fn an_edge_under_a_kind_gated_arm_reads_the_arm_the_cell_s_kind_picks() {
    use semmetree_core::options::Side;
    use semmetree_csharp::render::kind_ids as cs;
    use semmetree_java::render::kind_ids as java;
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[&str], gated: &[(KindId, Side)]) {
        let sources: Vec<String> = sources.iter().map(|source| (*source).to_owned()).collect();
        let chains = edge_chains::<G, N>(name, grammar, options, &sources);
        let kinds = |levels: &[semmetree_core::render::EdgeLevel]| levels.iter().map(|level| level.stamp).collect::<Vec<_>>();
        let differing: Vec<_> = chains
            .same_placed
            .iter()
            .chain(&chains.listed)
            .filter(|chain| kinds(&chain.in_source) != kinds(&chain.from_body) && gated.iter().any(|&(holder, side)| chain.side == side && chain.in_source[0].grammar == holder))
            .collect();
        assert!(differing.is_empty(), "{name}: a gated edge's chain differs from its tree's: {differing:#?}");
        for (holder, _) in gated {
            assert!(chains.compared.iter().any(|level| level.grammar == *holder), "{name}: an edge of {holder:?} compared");
        }
    }
    let members = [cs::METHOD_DECLARATION, cs::CONSTRUCTOR_DECLARATION, cs::DESTRUCTOR_DECLARATION, cs::OPERATOR_DECLARATION, cs::CONVERSION_OPERATOR_DECLARATION, cs::ACCESSOR_DECLARATION, cs::PROPERTY_DECLARATION, cs::LOCAL_FUNCTION_STATEMENT];
    check::<_, semmetree_csharp::render::AnyNode>(
        "csharp",
        semmetree_csharp::CsharpGrammar,
        semmetree_csharp::render::options::defaults,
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
    check::<_, semmetree_java::render::AnyNode>(
        "java",
        semmetree_java::JavaGrammar,
        semmetree_java::render::options::defaults,
        &["class A { void m() { int y = 0; assert y > 0; assert y > 0 : \"m\"; y = 1; } }"],
        &[(java::ASSERT_STATEMENT, Side::Before), (java::ASSERT_STATEMENT, Side::After)],
    );
}

/// A node's edge seams are its kind's, whichever storage names the node: a
/// record keeps the kind its node is shown as alone, as a Rust method's or a
/// TypeScript interface's body, whose edges are those of the kind it renders
/// by.
#[test]
fn a_node_named_by_its_record_has_the_edge_seams_its_coordinate_has() {
    fn check<G: RecordGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: Vec<String>, displays: &[KindId]) {
        use semmetree_core::nodes::Nodes as _;
        use semmetree_core::prepare::{coordinate_edges, RenderContext};
        let resolved = options();
        let mut shown = std::collections::BTreeSet::new();
        for source in sources {
            let tree = semmetree_parity_tests::parsed(grammar, options(), &source);
            let mut engine = Engine::new(grammar, options()).expect("an engine");
            let Some((read, root)) = semmetree_parity_tests::rooted(&engine.parse_records::<N>(&source).expect("a read")) else { continue };
            let built = engine.built();
            let Ok(records) = semmetree_parity_tests::records_of(&engine, built, read, root) else { continue };
            let (in_tree, in_records) = (tree.seating(), records.seating());
            let mut nodes = tree.nodes();
            for (record, index) in semmetree_parity_tests::tree_nodes(&tree, &records) {
                let Some(id) = records.name_at(record) else { continue };
                let coordinate = tree.read_ctx().coordinate_of(&nodes.kid(index));
                let edges = coordinate_edges((&coordinate).into(), None, &RenderContext::new(&resolved, &in_tree));
                assert_eq!(coordinate_edges(NodeIdOrCoordinate::of(id), None, &RenderContext::new(&resolved, &in_records)), edges, "{name} {source:?}: {coordinate:?}");
                shown.extend(coordinate.kind.filter(|kind| edges.is_some() && displays.contains(kind)));
            }
        }
        assert_eq!(shown.len(), displays.len(), "{name}: a node of each display kind has edge seams");
    }
    use semmetree_csharp::render::kind_ids as cs;
    use semmetree_python::render::kind_ids as py;
    use semmetree_rust::render::kind_ids as rust;
    use semmetree_typescript::render::kind_ids as ts;
    let fixtures = semmetree_parity_tests::edge_and_malformed_sources;
    check::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, fixtures("rust"), &[rust::_METHOD_DECLARATION, rust::_SIGNATURE_METHOD_DECLARATION]);
    check::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, fixtures("typescript"), &[ts::_INTERFACE_BODY]);
    check::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, fixtures("python"), &[py::_METHOD_DECLARATION]);
    check::<_, semmetree_csharp::render::AnyNode>("csharp", semmetree_csharp::CsharpGrammar, semmetree_csharp::render::options::defaults, vec!["class C { int M(int[] a) => a?[0] ?? 1; }".to_owned()], &[cs::_ELEMENT_BINDING_EXPRESSION]);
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
    use semmetree_rust::render::kind_ids as rust;
    check::<_, semmetree_rust::render::AnyNode>(
        "rust",
        semmetree_rust::RustGrammar,
        semmetree_rust::render::options::defaults,
        &["trait T { fn m(&self); pub fn n(&self) {} }\nimpl S { async fn o(&self) {} }\n"],
        &[rust::_METHOD_DECLARATION, rust::_SIGNATURE_METHOD_DECLARATION],
    );
    check::<_, semmetree_python::render::AnyNode>(
        "python",
        semmetree_python::PythonGrammar,
        semmetree_python::render::options::defaults,
        &["class C:\n    def m(self):\n        pass\n\n    @property\n    def n(self):\n        pass\n"],
        &[semmetree_python::render::kind_ids::_METHOD_DECLARATION],
    );
    check::<_, semmetree_go::render::AnyNode>("go", semmetree_go::GoGrammar, semmetree_go::render::options::defaults, &["package p\n\nfunc f[T int | ~string, U any]() {}\n"], &[semmetree_go::render::kind_ids::_TYPE_CONSTRAINT]);
}

#[test]
fn an_edge_chain_at_a_root_after_leading_whitespace_is_read_from_the_whole_source() {
    use semmetree_core::engine::Backing as _;
    use semmetree_core::nodes::Nodes as _;
    use semmetree_core::options::Side;
    use semmetree_core::render::SourceTable as _;
    use semmetree_core::slot::NodeIdOrCoordinate;
    use semmetree_core::types::NodeIndex;
    use semmetree_rust::render::{kind_ids as kind, options, AnyNode};
    use semmetree_rust::RustGrammar as Grammar;
    let levels = |source: &str, side: Side| {
        let tree = parsed(Grammar, options::defaults(), source);
        let coordinate = tree.read_ctx().coordinate_of(&tree.nodes().kid(NodeIndex::ROOT));
        let mut object = Vec::new();
        tree.seating().for_each_edge_level((&coordinate).into(), side, &mut |level| object.push(level.grammar));
        let mut engine = Engine::new(Grammar, options::defaults()).expect("an engine");
        let (read, root) = semmetree_parity_tests::rooted(&engine.parse_records::<AnyNode>(source).expect("a read")).expect("a root");
        let built = engine.built();
        let records = semmetree_parity_tests::records_of(&engine, built, read, root).expect("the records");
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
    let Some((read, root)) = semmetree_parity_tests::rooted(&engine.parse_records::<N>(source).expect("a read")) else { return };
    let built = engine.built();
    let Ok(records) = semmetree_parity_tests::records_of(&engine, built, read, root) else { return };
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
/// each: a unit by its kind.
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
    units_list_alike::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, &["crate mod foo; use crate::a;\n", "pub(self) fn f() {}\n"]);
    units_list_alike::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, &["class C { m(): this { return this; } }\n"]);
}

#[test]
fn a_query_lists_a_folded_or_two_id_token_unit_as_records_do() {
    units_list_alike::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, &["fn f() { !a; m!(); }\n"]);
    units_list_alike::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, &["`a`; \"b\";\n", "import.meta;\nfunction f(this: T) {}\n"]);
    units_list_alike::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, &["from a import *\na * b\n"]);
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

/// What holds a placed side: its kind and span, a leaf's its `TextRef`'s,
/// and no span for a unit, which its cell alone holds, or for a flag's
/// keyword, its holder's bit.
fn holder_of<N: RecordCells>(arena: &dyn ArenaRead, read: semmetree_core::arena::ReadIdentity, site: NodeSite) -> (KindId, Option<Span>) {
    match site {
        NodeSite::Record(at) => {
            let kind = header_of(arena.words(at, 1).expect("a header")[0]).0;
            (kind, Some(semmetree_parity_tests::stood(arena, read, at)))
        }
        NodeSite::Leaf(site) | NodeSite::Unit(site) => {
            let kind = header_of(arena.words(site.holder, 1).expect("a header")[0]).0;
            let shape = N::shape(kind).expect("a record shape");
            let words = arena.words(site.holder, shape.words).expect("a record");
            let cell = *shape.cells.iter().find(|cell| cell.word == site.word).expect("the site's cell");
            let held = semmetree_parity_tests::slot_cells(arena, words, cell);
            let value = Cell::decode(*held.get(site.item.0 as usize).expect("the site's item"), arena);
            match value.expect("a cell") {
                Cell::Leaf { kind, text, .. } => (kind, Some(semmetree_parity_tests::leaf_stood(arena, read, text))),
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
    let (parsed, placed) = engine.parse_placed::<N>(source).expect("a read");
    let built = engine.built();
    let sides = placed
        .iter()
        .map(|one| {
            let (kind, span) = holder_of::<N>(built, parsed.identity(), one.site);
            (kind, span, one.side, one.kind, one.span)
        })
        .collect();
    (sides, placed)
}

fn rendered<G: RecordGrammar + Copy, N: HydrateNode>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> String {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let root = engine.parse_records::<N>(source).expect("a read").root.expect("a root record");
    let (built, options) = (engine.built(), engine.options().clone());
    semmetree_parity_tests::rendered_text(engine.render_at(built, root, None, ChangedEdges::default(), &options, false, |_| Ok(())).expect("a render"))
}

#[test]
fn a_comment_beside_a_flag_is_the_flag_s_side() {
    type N = semmetree_rust::render::AnyNode;
    let (grammar, options) = (semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults as fn() -> ResolvedOptions);
    let source = "fn f(x: & /* c */ mut T) {}";
    assert_eq!(rendered::<_, N>(grammar, options, source), source);
    let (sides, placed) = placed_sides::<_, N>(grammar, options, source);
    assert!(placed.iter().any(|one| matches!(one.site, NodeSite::Flag { .. }) && one.side == TriviaSide::Leading), "the comment leads the flag's keyword, at its site: {placed:?}");
    let at = u32::try_from(source.find('T').expect("the type")).expect("an offset");
    assert!(!sides.iter().any(|side| side.1 == Some(Span { start: at, end: at + 1 })), "no side is placed on `T`: {sides:?}");
}

#[test]
fn a_comment_beside_a_unit_keeps_its_side_through_the_units_site() {
    type N = semmetree_rust::render::AnyNode;
    let (grammar, options) = (semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults as fn() -> ResolvedOptions);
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
        let coordinate = semmetree_core::slot::NodeCoordinate { kind, ..semmetree_core::slot::NodeCoordinate::new(tree.tree_id(), own.index, NodeIndex::new(own.index.get() + own.count), own.span()) };
        let id = records.node_names().and_then(|names| names.name(held.index)).expect("a named record");
        let write = |sources: &dyn semmetree_core::render::SourceTable, at: NodeIdOrCoordinate<'_>| {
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
    use semmetree_rust::render::{kind_ids, options};
    fn flank() -> ResolvedOptions {
        let serde_json::Value::Object(settings) = serde_json::json!({"traitBounds": {"bounds": {"end": kind_ids::_NEWLINE.0}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flank admits a newline")
    }
    let (tree, records) = written_between_commas::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, flank, "trait G { type N: fmt::Display; }", kind_ids::TRAIT_BOUNDS, ": fmt::Display");
    assert_eq!((tree.as_str(), records.as_str()), (",: fmt::Display\n,", ",: fmt::Display\n,"));
}

#[test]
fn a_rust_tuple_type_flank_keyed_by_a_union_member_places_both_edges_in_both_storages() {
    use semmetree_rust::render::{kind_ids, options};
    fn flanks() -> ResolvedOptions {
        let newline = kind_ids::_NEWLINE.0;
        let serde_json::Value::Object(settings) = serde_json::json!({"tupleTypeElements": {"item": {"start": newline, "end": newline}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flanks admit a newline")
    }
    let (tree, records) = written_between_commas::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, flanks, "fn f(x: (fmt::Display, fmt::Debug)) {}", kind_ids::_TUPLE_TYPE_ELEMENTS, "fmt::Display, fmt::Debug");
    assert_eq!((tree.as_str(), records.as_str()), (",\nfmt::Display, fmt::Debug\n,", ",\nfmt::Display, fmt::Debug\n,"));
}

#[test]
fn a_typescript_implements_flank_keyed_by_a_union_member_places_its_end_in_both_storages() {
    use semmetree_typescript::render::{kind_ids, options};
    fn flank() -> ResolvedOptions {
        let serde_json::Value::Object(settings) = serde_json::json!({"implementsClause": {"type": {"end": kind_ids::_NEWLINE.0}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flank admits a newline")
    }
    let (tree, records) = written_between_commas::<_, semmetree_typescript::render::AnyNode>(semmetree_typescript::TypeScriptGrammar, flank, "class C implements ns.B {}", kind_ids::IMPLEMENTS_CLAUSE, "implements ns.B");
    assert_eq!((tree.as_str(), records.as_str()), (",implements ns.B\n,", ",implements ns.B\n,"));
}

#[test]
fn a_typescript_types_flank_keyed_by_a_union_member_places_both_edges_in_both_storages() {
    use semmetree_typescript::render::{kind_ids, options};
    fn flanks() -> ResolvedOptions {
        let newline = kind_ids::_NEWLINE.0;
        let serde_json::Value::Object(settings) = serde_json::json!({"types": {"item": {"start": newline, "end": newline}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flanks admit a newline")
    }
    let (tree, records) = written_between_commas::<_, semmetree_typescript::render::AnyNode>(semmetree_typescript::TypeScriptGrammar, flanks, "let x: A<ns.B, ns.C>;", kind_ids::TYPES, "ns.B, ns.C");
    assert_eq!((tree.as_str(), records.as_str()), (",\nns.B, ns.C\n,", ",\nns.B, ns.C\n,"));
}

#[test]
fn a_typescript_tuple_member_flank_keyed_by_a_union_member_places_both_edges_in_both_storages() {
    use semmetree_typescript::render::{kind_ids, options};
    fn flanks() -> ResolvedOptions {
        let newline = kind_ids::_NEWLINE.0;
        let serde_json::Value::Object(settings) = serde_json::json!({"tupleTypeMembers": {"item": {"start": newline, "end": newline}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the flanks admit a newline")
    }
    let (tree, records) = written_between_commas::<_, semmetree_typescript::render::AnyNode>(semmetree_typescript::TypeScriptGrammar, flanks, "let x: [ns.B, ns.C];", kind_ids::TUPLE_TYPE_MEMBERS, "ns.B, ns.C");
    assert_eq!((tree.as_str(), records.as_str()), (",\nns.B, ns.C\n,", ",\nns.B, ns.C\n,"));
}

#[test]
fn a_boundary_arm_keyed_by_a_spelled_enum_member_places_its_site_in_both_storages() {
    use semmetree_typescript::render::{kind_ids, options};
    fn after() -> ResolvedOptions {
        let serde_json::Value::Object(settings) = serde_json::json!({"predefinedType": {"unique": {"after": kind_ids::_NEWLINE.0}}}) else { unreachable!() };
        options::Options::read(&settings).expect("the settings read").resolve(&options::defaults()).expect("the site admits a newline")
    }
    let (tree, records) = written_between_commas::<_, semmetree_typescript::render::AnyNode>(semmetree_typescript::TypeScriptGrammar, after, "let a: unique symbol;", kind_ids::TYPE_ANNOTATION, ": unique symbol");
    assert_eq!((tree.as_str(), records.as_str()), (",: unique symbol\n,", ",: unique symbol\n,"));
}

#[test]
fn a_comment_in_a_union_members_empty_parentheses_is_placed_inside_it() {
    type N = semmetree_typescript::render::AnyNode;
    use semmetree_typescript::render::kind_ids;
    let (grammar, options) = (semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults as fn() -> ResolvedOptions);
    for source in ["interface I { set x(/* c */) }", "class C { set x(/* c */) {} }"] {
        assert_eq!(rendered::<_, N>(grammar, options, source), source);
        let (sides, _) = placed_sides::<_, N>(grammar, options, source);
        let held: Vec<(KindId, TriviaSide)> = sides.iter().map(|side| (side.0, side.2)).collect();
        assert_eq!(held, [(kind_ids::_SETTER_PARAMETERS, TriviaSide::Inner)], "{source}");
    }
}
