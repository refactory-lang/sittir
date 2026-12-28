//! A read's record renders as the native node read from the tree. For
//! every round-trip source of each grammar, the root read one level down
//! and rendered natively renders the same from the record a read of the
//! source left it, twice over, and so does every node that has a record:
//! untouched, and with its own inner side written back, a test-only write
//! that changes no text. A record renders as a render root whose changed
//! edges have no neighbour, and an address that names no record is refused.
#![cfg(feature = "arena")]

use sittir_core::engine::Backing as _;
use sittir_core::arena::{Address, HydrateNode, RecordCells, RecordGrammar, WriteCell};
use sittir_core::engine::{claim_tree_id, Engine, EngineGrammar, ParsedTree};
use sittir_core::options::ResolvedOptions;
use sittir_core::prepare::RenderContext;
use sittir_core::read::{read_at, Depth, ReadNode};
use sittir_core::render::RenderError;
use sittir_core::slot::ChangedEdges;
use sittir_core::types::NodeIndex;
use sittir_core::SlotValue;
use sittir_parity_tests::{apart_only_beside_a_quote, edge_chains, edge_sources, load_fixtures, NativeRender, OverRead, ParityFixture};

/// How a source's records render alike.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Alike {
    /// The read's record renders the native root's text.
    Rendered,
    /// The native render panics, and the record's does too.
    Panicking,
    /// The model reads no root of the source.
    Unread,
}

/// One grammar's two renders: a native root's, and a record's.
struct Renders<G: EngineGrammar, N> {
    grammar: G,
    options: fn() -> ResolvedOptions,
    native: NativeRender<N>,
}

impl<G: RecordGrammar, N: ReadNode + WriteCell<G::Trivia> + HydrateNode + RecordCells> Renders<G, N> {
    fn engine(&self) -> Engine<G> {
        Engine::new(self.grammar, (self.options)()).expect("an engine")
    }

    fn parse(engine: &mut Engine<G>, source: &str) -> ParsedTree<G> {
        engine.parse(source, claim_tree_id().expect("a tree id")).expect("a parse")
    }

    /// The node at `index` of `tree`, read one level down seating its sides,
    /// rendered natively, with every node that has a record from its
    /// template when `templates` is set (`ThroughTemplates`); `None` when
    /// the model reads no node there.
    fn native(&self, tree: &ParsedTree<G>, index: NodeIndex, options: &ResolvedOptions, templates: bool) -> Option<Result<String, String>> {
        let seating = tree.seating();
        let node: N = read_at(&mut seating.cursor(index), &mut seating.ctx(), index, Depth::ONE).ok()?;
        let through = sittir_core::render::ThroughTemplates(&seating);
        let table: &dyn sittir_core::render::SourceTable = if templates { &through } else { &seating };
        let ctx = RenderContext::new(options, table);
        Some((self.native)(SlotValue::Node(node), &ctx).map(|(_, text)| sittir_parity_tests::rendered_text(text)).map_err(|e| format!("native: {e}")))
    }

    /// An engine that read `tree`'s source and kept no tree.
    fn read(&self, tree: &ParsedTree<G>) -> OverRead<G> {
        OverRead::of::<N>(self.grammar, &(self.options)(), tree)
    }

    /// The record at `at` of `over`'s arena rendered twice
    /// (`Engine::render_at`), with every node that has a record from its
    /// template when `templates` is set: both renders, which must agree.
    fn record(over: &OverRead<G>, at: Address, options: &ResolvedOptions, templates: bool) -> Result<String, String> {
        twice(|| over.render_at(at, ChangedEdges::default(), options, templates).map_err(|e| format!("record: {e}")))
    }

    /// Whether `source` renders alike from the records a read of it leaves:
    /// the same text, or, where the native render panics, a record render
    /// that panics too.
    fn renders_alike(&self, source: &str) -> Result<Alike, String> {
        let mut engine = self.engine();
        let options = engine.options().clone();
        let tree = Self::parse(&mut engine, source);
        let native = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| self.native(&tree, NodeIndex::ROOT, &options, false)));
        if matches!(native, Ok(None)) {
            return Ok(Alike::Unread);
        }
        let record = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let over = self.read(&tree);
            Self::record(&over, over.root, &options, false)
        }));
        let (native, record) = match (native, record) {
            (Err(_), Err(_)) => return Ok(Alike::Panicking),
            (Err(_), Ok(_)) => return Err("the native render panics and the record's does not".to_owned()),
            (Ok(_), Err(_)) => return Err("the record render panics and the native one does not".to_owned()),
            (Ok(native), Ok(record)) => (native.expect("a native read")?, record?),
        };
        if record == native { Ok(Alike::Rendered) } else { Err(format!("\n native {native:?}\n record {record:?}")) }
    }
}

/// How one node renders alike from its record.
#[derive(Debug, Clone, PartialEq, Eq)]
enum NodeAlike {
    /// The model reads no node there, or the read leaves it no record.
    Unread,
    Rendered,
    /// The native render panics, and the record's does too.
    Panicking,
    /// Both render, to different text: the node, as `at` names it, and its
    /// two renders.
    Apart { at: String, native: String, record: String },
}

/// An edited node whose record renders apart from its native node, as
/// `at` names it, and its two renders.
struct EditedApart {
    at: String,
    native: String,
    record: String,
}

impl<G: RecordGrammar, N: ReadNode + WriteCell<G::Trivia> + HydrateNode + RecordCells> Renders<G, N> {
    /// Whether the node at `index` of `tree`, read one level down, renders
    /// from the record `over`'s read left it as natively, or panics there
    /// as natively, with every node that has a record from its template
    /// when `templates` is set.
    fn node_alike(&self, tree: &ParsedTree<G>, over: &OverRead<G>, index: NodeIndex, options: &ResolvedOptions, templates: bool) -> Result<NodeAlike, String> {
        let node = sittir_core::engine::node_at_index(tree.tree(), index).expect("a node at every index");
        let at = format!("node {index} ({} {:?})", node.kind(), &sittir_parity_tests::source_str(tree)[sittir_core::types::Span::of(&node).range()]);
        let Some(&written) = over.records.get(&index) else { return Ok(NodeAlike::Unread) };
        let native = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| self.native(tree, index, options, templates)));
        if matches!(native, Ok(None)) {
            return Ok(NodeAlike::Unread);
        }
        let record = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| Self::record(over, written, options, templates)));
        match (native, record) {
            (Err(_), Err(_)) => Ok(NodeAlike::Panicking),
            (Err(_), Ok(_)) => Err(format!("{at}: the native render panics and the record's does not")),
            (Ok(_), Err(_)) => Err(format!("{at}: the record render panics and the native one does not")),
            (Ok(native), Ok(record)) => {
                let (native, record) = (native.expect("a native read").map_err(|e| format!("{at}: {e}"))?, record.map_err(|e| format!("{at}: {e}"))?);
                if record == native { Ok(NodeAlike::Rendered) } else { Ok(NodeAlike::Apart { at, native, record }) }
            }
        }
    }

    /// Every node of `source` renders alike from its record, untouched and
    /// with every node that has a record from its template: the nodes alike
    /// each way, and those that panic alike. An extra is counted untouched
    /// alone. In `grammar` rust, a node whose record renders apart only by
    /// the spaces object storage writes beside a `'` counts alike
    /// (`apart_only_beside_a_quote`).
    fn nodes_alike(&self, grammar: &str, source: &str) -> Result<([usize; 3], Vec<EditedApart>), String> {
        let mut engine = self.engine();
        let options = engine.options().clone();
        let (mut counts, mut apart) = ([0; 3], Vec::new());
        let untouched = Self::parse(&mut engine, source);
        if std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| self.native(&untouched, NodeIndex::ROOT, &options, false))).is_ok_and(|read| read.is_none()) {
            return Ok((counts, apart));
        }
        let Ok(over) = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| self.read(&untouched))) else { return Ok((counts, apart)) };
        let nodes = sittir_core::read::descendant_count(&untouched.tree().root_node());
        for node in 0..nodes {
            let index = NodeIndex::new(node);
            match self.node_alike(&untouched, &over, index, &options, false)? {
                NodeAlike::Rendered => counts[0] += 1,
                NodeAlike::Panicking => counts[2] += 1,
                NodeAlike::Unread => continue,
                NodeAlike::Apart { at, native, record } => return Err(format!("{at}:\n native {native:?}\n record {record:?}")),
            }
            if sittir_core::engine::node_at_index(untouched.tree(), index).is_some_and(|node| node.is_extra()) {
                continue;
            }
            match self.node_alike(&untouched, &over, index, &options, true).map_err(|e| format!("edited {e}"))? {
                NodeAlike::Rendered => counts[1] += 1,
                NodeAlike::Panicking => counts[2] += 1,
                NodeAlike::Unread => {}
                NodeAlike::Apart { native, record, .. } if over.apart_only_inside_a_unit(&untouched, &native, &record) || grammar == "rust" && apart_only_beside_a_quote(&native, &record) => counts[1] += 1,
                NodeAlike::Apart { at, native, record } => apart.push(EditedApart { at, native, record }),
            }
        }
        Ok((counts, apart))
    }
}

/// What `render` answers, twice: the text, when both answers agree.
fn twice(render: impl Fn() -> Result<String, String>) -> Result<String, String> {
    let first = render()?;
    let second = render()?;
    if first == second { Ok(first) } else { Err(format!("a second render differs:\n{first:?}\n{second:?}")) }
}

fn sources(grammar: &str) -> Vec<String> {
    load_fixtures(grammar)
        .into_iter()
        .filter_map(|fixture| match fixture {
            ParityFixture::RoundTrip(fixture) => Some(fixture.source_in),
            ParityFixture::Render { .. } => None,
        })
        .collect()
}

fn corpus<G: RecordGrammar, N: ReadNode + WriteCell<G::Trivia> + HydrateNode + RecordCells>(grammar: &str, renders: &Renders<G, N>) {
    let sources = sources(grammar);
    assert!(!sources.is_empty(), "{grammar} has round-trip fixtures");
    let mut differ = Vec::new();
    let (mut rendered, mut nodes) = (0, [0; 3]);
    for (i, source) in sources.iter().enumerate() {
        match renders.renders_alike(source) {
            Ok(Alike::Rendered) => rendered += 1,
            Ok(Alike::Panicking) => eprintln!("{grammar} source {i}: the native render panics, and the record's alike"),
            Ok(Alike::Unread) => eprintln!("{grammar} source {i}: no root read"),
            Err(e) => differ.push(format!("{grammar} source {i}: {e}")),
        }
        match renders.nodes_alike(grammar, source) {
            Ok((counts, apart)) => {
                nodes = [nodes[0] + counts[0], nodes[1] + counts[1], nodes[2] + counts[2]];
                for EditedApart { at, native, record } in apart {
                    differ.push(format!("{grammar} source {i}: edited {at}:\n native {native:?}\n record {record:?}"));
                }
            }
            Err(e) => differ.push(format!("{grammar} source {i}: {e}")),
        }
    }
    eprintln!("{grammar}: {rendered} of {} sources render alike; nodes alike {} untouched, {} edited, {} panic alike", sources.len(), nodes[0], nodes[1], nodes[2]);
    assert!(differ.is_empty(), "{} of {} sources render apart from their records:\n{}", differ.len(), sources.len(), differ.join("\n"));
}

type RustRenders = Renders<sittir_rust::RustGrammar, sittir_rust::render::AnyNode>;

fn rust() -> RustRenders {
    Renders { grammar: sittir_rust::RustGrammar, options: sittir_rust::render::options::defaults, native: sittir_rust::render::render_node_parts }
}

#[test]
fn every_rust_source_renders_alike_from_its_records() {
    corpus("rust", &rust());
}

#[test]
fn every_typescript_source_renders_alike_from_its_records() {
    corpus("typescript", &Renders { grammar: sittir_typescript::TypeScriptGrammar, options: sittir_typescript::render::options::defaults, native: sittir_typescript::render::render_node_parts });
}

#[test]
fn every_python_source_renders_alike_from_its_records() {
    corpus("python", &python());
}

#[test]
fn every_regex_source_renders_alike_from_its_records() {
    corpus("regex", &Renders { grammar: sittir_regex::RegexGrammar, options: sittir_regex::render::options::defaults, native: sittir_regex::render::render_node_parts });
}

#[test]
fn every_scm_source_renders_alike_from_its_records() {
    corpus("scm", &Renders { grammar: sittir_scm::ScmGrammar, options: sittir_scm::render::options::defaults, native: sittir_scm::render::render_node_parts });
}

/// How many chains `name` lists (`edge_chains`), each fixture holding a
/// chain that differs from the position walk's rendering the same bytes from
/// its tree and from its records, every node untouched and edited.
fn listed_chains_render_alike<G: RecordGrammar + Copy, N: ReadNode + WriteCell<G::Trivia> + HydrateNode + RecordCells>(name: &str, renders: &Renders<G, N>) -> usize {
    let chains = edge_chains::<G, N>(name, renders.grammar, renders.options, &edge_sources(name));
    let mut holding: Vec<&str> = chains.differing().collect();
    holding.sort_unstable();
    holding.dedup();
    for source in &holding {
        same_bytes(name, renders, source);
    }
    eprintln!("{name}: {} listed chains, {} fixtures with a differing chain render the same bytes", chains.listed.len(), holding.len());
    chains.listed.len()
}

/// `source` renders the same bytes from its tree and from its records, every
/// node untouched and edited.
fn same_bytes<G: RecordGrammar, N: ReadNode + WriteCell<G::Trivia> + HydrateNode + RecordCells>(name: &str, renders: &Renders<G, N>, source: &str) {
    renders.renders_alike(source).unwrap_or_else(|apart| panic!("{name} {source:?}: {apart}"));
    let (_, apart) = renders.nodes_alike(name, source).unwrap_or_else(|apart| panic!("{name} {source:?}: {apart}"));
    if let Some(EditedApart { at, native, record }) = apart.first() {
        panic!("{name} {source:?}: edited {at}:\n native {native:?}\n record {record:?}");
    }
}

#[test]
fn a_root_after_leading_whitespace_renders_the_same_bytes() {
    for source in ["\n\nfn f() {}", "\n\nfn f() {}\n", "\n// c\nfn f(a: u8,) {}\n"] {
        same_bytes("rust", &rust(), source);
    }
}

#[test]
fn a_listed_edge_chain_renders_the_same_bytes() {
    let listed = [
        listed_chains_render_alike("rust", &rust()),
        listed_chains_render_alike("typescript", &Renders { grammar: sittir_typescript::TypeScriptGrammar, options: sittir_typescript::render::options::defaults, native: sittir_typescript::render::render_node_parts }),
        listed_chains_render_alike("python", &python()),
        listed_chains_render_alike("regex", &Renders { grammar: sittir_regex::RegexGrammar, options: sittir_regex::render::options::defaults, native: sittir_regex::render::render_node_parts }),
        listed_chains_render_alike("scm", &Renders { grammar: sittir_scm::ScmGrammar, options: sittir_scm::render::options::defaults, native: sittir_scm::render::render_node_parts }),
    ];
    assert!(listed.iter().sum::<usize>() > 0, "some chain is listed");
}

/// The node of kind `kind` spanning `text` in `source`, read one level
/// down, renders natively and from the record a read left it as
/// `rendered`'s first untouched, and as its second, where it gives one, with
/// every node that has a record from its template (`ThroughTemplates`).
fn renders_as<G: RecordGrammar, N: ReadNode + WriteCell<G::Trivia> + HydrateNode + RecordCells>(renders: &Renders<G, N>, source: &str, kind: &str, text: &str, rendered: &[&str]) {
    let mut engine = renders.engine();
    let options = engine.options().clone();
    for (edited, &expected) in [false, true].into_iter().zip(rendered) {
        let tree = Renders::<G, N>::parse(&mut engine, source);
        let index = node_spanning(&tree, source, kind, text);
        let over = renders.read(&tree);
        let native = renders.native(&tree, index, &options, edited).expect("a native read").expect("a native render");
        let record = Renders::<G, N>::record(&over, *over.records.get(&index).expect("a record"), &options, edited).expect("a record render");
        assert_eq!((native.as_str(), record.as_str()), (expected, expected), "{source:?}, edited: {edited}");
    }
}

#[test]
fn a_block_moved_to_another_depth_is_re_indented_from_its_first_line_in_both_storages() {
    let python = python();
    renders_as(&python, "if b:\n    c\n  else:\n    if e:\n      f", "suite_block", "\n    if e:\n      f", &["\n  if e:\n    f"]);
    renders_as(
        &python,
        "\n    match a:\n        case 1:\n            b()\n        case 2:\n            c()",
        "match_block",
        "\n        case 1:\n            b()\n        case 2:\n            c()",
        &["\n    case 1:\n        b()\n    case 2:\n        c()"],
    );
}

#[test]
fn a_union_s_operator_after_a_line_comment_and_a_blank_line_starts_its_own_line_in_both_storages() {
    let typescript = typescript();
    renders_as(&typescript, "type A =\n  | B // c\n\n  | C;\n", "or_type_expression", "| B // c\n\n  | C", &["| B // c\n\n| C"; 2]);
    renders_as(&typescript, "type A =\n  | B\n\n  // c\n  | C;\n", "or_type_expression", "| B\n\n  // c\n  | C", &["| B\n\n// c\n| C"; 2]);
    renders_as(&typescript, "type A =\n  | B\n\n  | C;\n", "or_type_expression", "| B\n\n  | C", &["| B\n\n| C"; 2]);
}

#[test]
fn a_comma_after_a_line_comment_and_a_blank_line_comes_before_the_blank_line_in_both_storages() {
    let typescript = typescript();
    renders_as(&typescript, "x = [a // c\n\n  , b];\n", "array", "[a // c\n\n  , b]", &["[a // c\n\n  , b]", "[a // c\n,\n\nb]"]);
    renders_as(&typescript, "x = [a // c\n\n  , // d\n\n  b];\n", "array", "[a // c\n\n  , // d\n\n  b]", &["[a // c\n\n  , // d\n\n  b]", "[a // c\n,\n\n// d\n\nb]"]);
    renders_as(&rust(), "fn f(a: A // c\n\n    , b: B) {}\n", "parameters", "(a: A // c\n\n    , b: B)", &["(a: A // c\n\n    , b: B)", "(a: A // c\n,\n\nb: B)"]);
    renders_as(&python(), "x = [a # c\n\n  , b]\n", "list", "[a # c\n\n  , b]", &["[a # c\n\n  , b]", "[a # c\n,\n\nb]"]);
}

/// The index of the node of kind `kind` spanning `text` in `tree`'s source.
fn node_spanning<G: EngineGrammar>(tree: &ParsedTree<G>, source: &str, kind: &str, text: &str) -> NodeIndex {
    (0..sittir_core::read::descendant_count(&tree.tree().root_node()))
        .map(NodeIndex::new)
        .find(|&index| sittir_core::engine::node_at_index(tree.tree(), index).is_some_and(|node| node.kind() == kind && &source[sittir_core::types::Span::of(&node).range()] == text))
        .unwrap_or_else(|| panic!("{source:?} has a {kind} node spanning {text:?}"))
}

fn typescript() -> Renders<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode> {
    Renders { grammar: sittir_typescript::TypeScriptGrammar, options: sittir_typescript::render::options::defaults, native: sittir_typescript::render::render_node_parts }
}

fn python() -> Renders<sittir_python::PythonGrammar, sittir_python::render::AnyNode> {
    Renders { grammar: sittir_python::PythonGrammar, options: sittir_python::render::options::defaults, native: sittir_python::render::render_node_parts }
}

/// `source` parses, renders from its records as its source, and renders
/// alike natively and from its records, untouched and with every node that
/// has a record from its template (`nodes_alike`), in `grammar`.
fn renders_alike_and_as_its_source<G: RecordGrammar, N: ReadNode + WriteCell<G::Trivia> + HydrateNode + RecordCells>(grammar: &str, renders: &Renders<G, N>, source: &str) {
    assert_eq!(renders.renders_alike(source), Ok(Alike::Rendered), "{source:?}");
    let mut engine = renders.engine();
    let options = engine.options().clone();
    let tree = Renders::<G, N>::parse(&mut engine, source);
    let over = renders.read(&tree);
    assert_eq!(Renders::<G, N>::record(&over, over.root, &options, false).as_deref(), Ok(source), "{source:?} from its records");
    let (_, apart) = renders.nodes_alike(grammar, source).unwrap_or_else(|e| panic!("{source:?}: {e}"));
    let apart: Vec<String> = apart.into_iter().map(|node| format!("{}: native {:?}, record {:?}", node.at, node.native, node.record)).collect();
    assert!(apart.is_empty(), "{source:?}: {apart:?}");
}

#[test]
fn a_comment_inside_a_node_that_has_no_slot_for_it_renders_as_its_source_in_both_storages() {
    let typescript = Renders { grammar: sittir_typescript::TypeScriptGrammar, options: sittir_typescript::render::options::defaults, native: sittir_typescript::render::render_node_parts };
    for source in [
        "interface I { /* c */ }\n",
        "interface I {\n  // c\n}\n",
        "type T = { /* c */ };\n",
        "function f() { return /* c */; }\n",
        "for (;;) { break /* c */; }\n",
        "for (;;) { continue /* c */; }\n",
        "debugger /* c */;\n",
        "let x: unique /* c */ symbol;\n",
    ] {
        renders_alike_and_as_its_source("typescript", &typescript, source);
    }
    let scm = Renders { grammar: sittir_scm::ScmGrammar, options: sittir_scm::render::options::defaults, native: sittir_scm::render::render_node_parts };
    for source in ["( ; c\n _)\n", "[ ; c\n]\n"] {
        renders_alike_and_as_its_source("scm", &scm, source);
    }
    let csharp = Renders { grammar: sittir_csharp::CsharpGrammar, options: sittir_csharp::render::options::defaults, native: sittir_csharp::render::render_node_parts };
    renders_alike_and_as_its_source("csharp", &csharp, "class A<T> where T : class /* c */ ? { }\n");
    for source in ["m!( /* c */ $);\n", "m!($ /* c */);\n", "extern \"C\" { fn f(mut /* c */ ...); }\n"] {
        renders_alike_and_as_its_source("rust", &rust(), source);
    }
}

#[test]
fn an_error_inside_a_token_of_one_piece_renders_as_its_source_in_both_storages() {
    let csharp = Renders { grammar: sittir_csharp::CsharpGrammar, options: sittir_csharp::render::options::defaults, native: sittir_csharp::render::render_node_parts };
    for source in ["[field $: A]\nclass A { }\n", "class A<T> where T : class $ ? { }\n"] {
        renders_alike_and_as_its_source("csharp", &csharp, source);
    }
}

#[test]
fn a_node_s_inside_is_its_own_and_its_first_item_keeps_its_leading_comment_while_a_write_of_it_is_refused() {
    use sittir_core::nodes::Nodes;
    use sittir_core::trivia_table::TriviaSide::{Inner, Leading};
    type TypeScript = Renders<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode>;
    let renders: TypeScript = Renders { grammar: sittir_typescript::TypeScriptGrammar, options: sittir_typescript::render::options::defaults, native: sittir_typescript::render::render_node_parts };
    let mut engine = renders.engine();
    let source = "x([/* A */ a, /* B */ b]);\n";
    let mut tree = TypeScript::parse(&mut engine, source);
    let array = node_spanning(&tree, source, "array", "[/* A */ a, /* B */ b]");
    let first = |nodes: &mut dyn Nodes<'_>, at: NodeIndex| nodes.kids(at).iter().find(|kid| kid.named && !kid.extra).expect("a first item").index;
    let commented = |entries: &[sittir_core::trivia::TriviaEntry<_>]| entries.iter().any(|entry| !entry.is_layout());
    let over = renders.read(&tree);
    let name = over.name(array).expect("the array has a record");
    let refusal = "trivia: array is not empty; attach to a child with leading/trailing";
    for written in [false, true] {
        if written {
            assert_eq!(tree.write_trivia_side(array, Inner, Vec::new()).expect_err("an inner side of a node with items"), refusal, "object storage");
        }
        let item = first(&mut tree.nodes(), array);
        assert_eq!((tree.trivia_side(array, Inner).len(), commented(&tree.trivia_side(item, Leading))), (0, true), "object storage, written: {written}");
        let read = over
            .engine
            .read_named(name, |records, at| {
                let item = first(&mut records.nodes(), at);
                (records.trivia_side(at, Inner).len(), commented(&records.trivia_side(item, Leading)))
            })
            .expect("the records read")
            .expect("a read wrote the record");
        assert_eq!(read, (0, true), "arena storage, written: {written}");
    }
}

#[test]
fn a_list_child_renders_with_the_extras_and_errors_its_edge_items_hold() {
    for (source, edited) in [("(e, f=g)", "(e, f =g)"), ("(a:\"x\", b=c)", "(a: \"x\", b =c)")] {
        renders_as(&python(), source, "tuple", source, &[source, edited]);
    }
    renders_as(&rust(), "error(\"was {:?}\", first_char(.0))", "arguments", "(.0)", &["(.0)", "(. 0)"]);
}

#[test]
fn a_list_child_renders_with_the_comment_a_unit_at_its_edge_holds() {
    let rust = rust();
    for (source, kind, text, rendered) in [
        ("type A = Vec<u8 /* c */>;", "type_argument", "u8", "u8 /* c */"),
        ("type A = Vec</* c */ u8>;", "type_argument", "u8", "/* c */ u8"),
        ("type A = Vec<T, u8 /* c */>;", "type_arguments_elements", "T, u8", "T, u8 /* c */"),
        ("struct S(pub u8 /* c */);", "attributed_ordered_field", "pub u8", "pub u8 /* c */"),
        ("type A = (i8, u8 /* c */);", "tuple_type_elements", "i8, u8", "i8, u8 /* c */"),
        ("fn f() { g(/* c */ true, x); }", "arguments_elements", "true, x", "/* c */ true, x"),
        ("type A = Vec<u8 /* c */,>;", "type_arguments_elements", "u8 /* c */,", "u8 /* c */,"),
        ("type A = Vec<u8 /* c */, T>;", "type_arguments_elements", "u8 /* c */, T", "u8 /* c */, T"),
    ] {
        renders_as(&rust, source, kind, text, &[rendered, rendered]);
    }
    let typescript = Renders { grammar: sittir_typescript::TypeScriptGrammar, options: sittir_typescript::render::options::defaults, native: sittir_typescript::render::render_node_parts };
    for (source, kind, text, rendered) in [
        ("let x: A<number /* c */>;", "types", "number", "number /* c */"),
        ("let x: A</* c */ number>;", "types", "number", "/* c */ number"),
        ("type A = [string, number /* c */];", "tuple_type_members", "string, number", "string, number /* c */"),
        ("let x: A<number /* c */,>;", "types", "number /* c */,", "number /* c */,"),
        ("f(null /* c */);", "arguments", "(null /* c */)", "(null /* c */)"),
    ] {
        renders_as(&typescript, source, kind, text, &[rendered, rendered]);
    }
    let csharp = Renders { grammar: sittir_csharp::CsharpGrammar, options: sittir_csharp::render::options::defaults, native: sittir_csharp::render::render_node_parts };
    renders_as(&csharp, "var y = new[] { true /* c */ };", "expressions", "true", &["true /* c */", "true /* c */"]);
}

#[test]
fn a_node_framed_by_errors_on_both_sides_renders_as_its_source_in_both_storages() {
    renders_as(&python(), "(x, =b=)", "tuple", "(x, =b=)", &["(x, =b=)"]);
}

use sittir_rust::render::kind_ids as rust_kinds;

/// The descendant index of the `nth` node of grammar kind `kind`.
fn index_of<G: EngineGrammar>(tree: &ParsedTree<G>, kind: sittir_core::types::KindId, nth: usize) -> NodeIndex {
    (0..sittir_core::read::descendant_count(&tree.tree().root_node()))
        .map(NodeIndex::new)
        .filter(|&index| sittir_core::engine::node_at_index(tree.tree(), index).is_some_and(|node| sittir_core::read::grammar_id(&node) == kind))
        .nth(nth)
        .unwrap_or_else(|| panic!("no node {nth} of kind {kind:?}"))
}

const EDITED: &str = "fn f() {\n    g(/* inside */);\n    h();\n}\n";

#[test]
fn an_error_node_has_a_record_and_renders_as_its_source() {
    let renders = rust();
    let mut engine = renders.engine();
    let tree = RustRenders::parse(&mut engine, "fn f( {\n");
    let error = (0..sittir_core::read::descendant_count(&tree.tree().root_node()))
        .map(NodeIndex::new)
        .find(|&index| sittir_core::engine::node_at_index(tree.tree(), index).is_some_and(|node| node.is_error()))
        .expect("an ERROR node");
    assert!(tree.read_error(error).is_some());
    let over = renders.read(&tree);
    assert!(over.name(error).is_some(), "the read leaves the ERROR a record, which holds every node under it");
    assert_eq!(over.render_at(over.root, ChangedEdges::default(), engine.options(), false).expect("a record render"), "fn f( {\n");
}

/// The words of each chunk a read wrote in `over`'s arena, by its number.
fn read_chunks<G: RecordGrammar>(over: &OverRead<G>) -> Vec<(u32, Vec<u32>)> {
    use sittir_core::arena::ArenaRead;
    let built = over.engine.written().built();
    (1..sittir_core::arena::MAX_CHUNKS).filter(|&n| built.parsed_chunk(n)).filter_map(|n| built.chunk(n).map(|words| (n, words.to_vec()))).collect()
}

#[test]
fn an_address_that_names_no_record_of_the_arena_is_refused() {
    let renders = rust();
    let mut engine = renders.engine();
    let options = engine.options().clone();
    let tree = RustRenders::parse(&mut engine, &EDITED.repeat(400));
    let over = renders.read(&tree);
    let render = |at| over.render_at(at, ChangedEdges::default(), &options, false);
    assert!(matches!(render(Address::NONE), Err(RenderError::Record(_))), "{:?}", render(Address::NONE));
    let past = Address::new(sittir_core::arena::MAX_CHUNKS - 1, 0).expect("an address");
    assert!(matches!(render(past), Err(RenderError::Record(_))), "{:?}", render(past));
    let (n, word) = read_chunks(&over)
        .into_iter()
        .find_map(|(n, chunk)| chunk.iter().take(chunk.len() - 1).position(|&word| word > u32::from(u16::MAX)).map(|word| (n, word)))
        .expect("a source this long fills chunks whose cells name addresses past every kind id");
    let at = Address::new(n, u32::try_from(word).expect("a chunk's word")).expect("an address");
    assert!(matches!(render(at), Err(RenderError::Record(_))), "a header naming no kind is never read as a record's: {:?}", render(at));
}

#[test]
fn payload_words_never_render_as_node_records() {
    use std::collections::HashSet;
    for source in ["fn a() {}".to_owned(), "fn a() {}\n".repeat(40)] {
        let renders = rust();
        let mut engine = renders.engine();
        let options = engine.options().clone();
        let tree = RustRenders::parse(&mut engine, &source);
        let over = renders.read(&tree);
        let records: HashSet<Address> = over.records.values().copied().collect();
        for (chunk_index, chunk) in read_chunks(&over) {
            for word in 0..u32::try_from(chunk.len()).expect("a chunk's length") {
                let at = Address::new(chunk_index, word).expect("a chunk's address");
                if records.contains(&at) {
                    continue;
                }
                assert!(over.render_at(at, ChangedEdges::default(), &options, false).is_err(), "word {at:?} is not a node record");
            }
        }
    }
}

#[test]
fn a_record_rendered_as_a_render_root_drops_the_seams_its_holder_gave_it() {
    let renders = rust();
    let mut engine = renders.engine();
    let options = engine.options().clone();
    let tree = RustRenders::parse(&mut engine, "fn a() {}\n\nfn b() { Ok(None) }\n");
    let over = renders.read(&tree);
    let both = ChangedEdges { leading: true, trailing: true };
    let record = |kind, nth| *over.records.get(&index_of(&tree, kind, nth)).expect("its record");
    let call = record(rust_kinds::CALL_EXPRESSION, 0);
    assert_eq!(over.render_at(call, both, &options, false).expect("a render"), "Ok(None)", "a node crossing as its coordinate renders so");
    assert_eq!(over.render_at(call, ChangedEdges::default(), &options, false).expect("a render"), "Ok(None)", "in its holder, it takes the options' gaps, not the block's padding");
    assert_eq!(over.render_at(record(rust_kinds::FUNCTION_ITEM, 1), both, &options, false).expect("a render"), "fn b() { Ok(None) }");
}

#[test]
fn a_record_rendered_as_a_render_root_keeps_its_inner_trivia_and_leaves_the_ordinary_render_unchanged() {
    let renders = rust();
    let mut engine = renders.engine();
    let options = engine.options().clone();
    let source = "fn f() {\n  // outside\n  call(/* inside */ arg); // tail\n}\n";
    let tree = RustRenders::parse(&mut engine, source);
    let over = renders.read(&tree);
    let record = *over.records.get(&node_spanning(&tree, source, "expression_statement", "call(/* inside */ arg);")).expect("a statement record");
    let ordinary = over.render_at(record, ChangedEdges::default(), &options, false).expect("the ordinary render");
    let both = ChangedEdges { leading: true, trailing: true };
    assert_eq!(over.render_at(record, both, &options, false).expect("the root render"), "// outside\ncall(/* inside */ arg); // tail\n");
    assert_eq!(over.render_at(record, ChangedEdges::default(), &options, false).expect("the ordinary render after the root render"), ordinary);
}

#[test]
fn a_list_record_rendered_as_a_render_root_keeps_the_trailing_comment_of_its_child() {
    type Python = Renders<sittir_python::PythonGrammar, sittir_python::render::AnyNode>;
    let renders = python();
    let mut engine = renders.engine();
    let options = engine.options().clone();
    let both = ChangedEdges { leading: true, trailing: true };
    for (source, expected) in [
        ("print b # bye\n", "print b # bye\n"),
        ("# outside\nprint b # bye\n", "print b # bye\n"),
        ("... # omitted\n", "... # omitted\n"),
        ("a; b # tail\n", "a; b # tail\n"),
        ("type IntFunc[**P] = Callable[P, int] # ParamSpec\n", "type IntFunc[**P] = Callable[P, int] # ParamSpec\n"),
    ] {
        let tree = Python::parse(&mut engine, source);
        let over = renders.read(&tree);
        let record = *over.records.get(&index_of(&tree, sittir_python::render::kind_ids::SIMPLE_STATEMENTS_ELEMENTS, 0)).expect("a list record");
        for _ in 0..2 {
            assert_eq!(over.render_at(record, both, &options, false).expect("the list render"), expected, "{source:?}");
        }
    }
}

#[test]
fn a_record_rendered_as_a_render_root_keeps_line_breaks_between_unmodified_control_flow_children() {
    type TypeScript = Renders<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode>;
    let renders: TypeScript = Renders { grammar: sittir_typescript::TypeScriptGrammar, options: sittir_typescript::render::options::defaults, native: sittir_typescript::render::render_node_parts };
    let mut engine = renders.engine();
    let options = engine.options().clone();
    let source = "try {}\ncatch (e: unknown) {}\nfinally {}";
    let tree = TypeScript::parse(&mut engine, source);
    let over = renders.read(&tree);
    let record = *over.records.get(&node_spanning(&tree, source, "try_statement", source)).expect("a statement record");
    assert_eq!(over.render_at(record, ChangedEdges { leading: true, trailing: true }, &options, false).expect("the root render"), source);
}

#[test]
fn a_class_range_dash_admits_no_site_and_renders_alike_in_both_storages() {
    use sittir_regex::render::{kind_ids, options};
    type Regex = Renders<sittir_regex::RegexGrammar, sittir_regex::render::AnyNode>;
    let serde_json::Value::Object(settings) = serde_json::json!({"classRange": {"dash": {"before": kind_ids::_NEWLINE.0}}}) else { unreachable!() };
    assert_eq!(options::Options::read(&settings).err().as_deref(), Some("options: unknown key classRange"));
    let renders: Regex = Renders { grammar: sittir_regex::RegexGrammar, options: options::defaults, native: sittir_regex::render::render_node_parts };
    let mut engine = renders.engine();
    let options = engine.options().clone();
    for source in ["[--/]", "[a-z]"] {
        let tree = Regex::parse(&mut engine, source);
        let over = renders.read(&tree);
        let index = index_of(&tree, kind_ids::CHARACTER_CLASS, 0);
        let alike = renders.node_alike(&tree, &over, index, &options, true).expect("both storages render");
        assert_eq!(alike, NodeAlike::Rendered, "{source:?}");
        let native = renders.native(&tree, index, &options, true).expect("a character class").expect("a render");
        assert_eq!(native, source, "{source:?}");
    }
}

#[test]
fn this_written_as_a_type_reads_in_both_storages() {
    type TypeScript = Renders<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode>;
    let renders: TypeScript = Renders { grammar: sittir_typescript::TypeScriptGrammar, options: sittir_typescript::render::options::defaults, native: sittir_typescript::render::render_node_parts };
    let mut engine = renders.engine();
    for source in ["function f(): this {}\n", "let a: this;\n", "class C { m(): this {} }\n"] {
        let tree = TypeScript::parse(&mut engine, source);
        let seating = tree.seating();
        let whole: Result<sittir_typescript::render::AnyNode, _> = read_at(&mut seating.cursor(NodeIndex::ROOT), &mut seating.ctx(), NodeIndex::ROOT, Depth::Levels(std::num::NonZeroU32::MAX));
        assert_eq!(whole.map(|_| ()).map_err(|refusal| format!("{refusal:?}")), Ok(()), "{source:?}: the whole native read");
        assert_eq!(renders.renders_alike(source), Ok(Alike::Rendered), "{source:?}");
    }
}

#[test]
fn a_type_name_written_as_a_type_reads_in_both_storages() {
    type TypeScript = Renders<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode>;
    let renders: TypeScript = Renders { grammar: sittir_typescript::TypeScriptGrammar, options: sittir_typescript::render::options::defaults, native: sittir_typescript::render::render_node_parts };
    let mut engine = renders.engine();
    for source in ["let a: Foo;\n", "function f(): Foo {}\n", "class C implements Foo {}\n"] {
        let tree = TypeScript::parse(&mut engine, source);
        let seating = tree.seating();
        let whole: Result<sittir_typescript::render::AnyNode, _> = read_at(&mut seating.cursor(NodeIndex::ROOT), &mut seating.ctx(), NodeIndex::ROOT, Depth::Levels(std::num::NonZeroU32::MAX));
        assert_eq!(whole.map(|_| ()).map_err(|refusal| format!("{refusal:?}")), Ok(()), "{source:?}: the whole native read");
        assert_eq!(renders.renders_alike(source), Ok(Alike::Rendered), "{source:?}");
    }
}
