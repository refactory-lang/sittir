//! A render from templates renders a parsed node and every node under it
//! that has a record from its template, and each leaf and unit from its
//! source bytes (`ThroughTemplates`). For every round-trip source of each
//! grammar, the root renders alike from its templates both ways: as its
//! coordinate, read from its tree (object), and as the record a read of the
//! source left it, with no tree (arena). So does each node under the root
//! that a writer writes through its template where it stands
//! (`SourceTable::render_through_template`). One difference stands: a unit
//! that spells a line break has no bytes of its source in a record, so where
//! a render ends in one, the blank lines the source holds after it, which
//! lie past the unit's node, are not written.
#![cfg(feature = "arena")]

use semmetree_core::engine::Backing as _;
use semmetree_core::arena::{HydrateNode, RecordCells, RecordGrammar};
use semmetree_core::engine::{claim_tree_id, Engine, ParsedTree, ReadSources, SourceRecords, Trees as _};
use semmetree_core::options::ResolvedOptions;
use semmetree_core::prepare::RenderContext;
use semmetree_core::read::ReadNode;
use semmetree_core::render::{SourceTable, ThroughTemplates};
use semmetree_core::nodes::Nodes as _;
use semmetree_core::read::NodeNames as _;
use semmetree_core::render::RenderSink as _;
use semmetree_core::slot::{ChangedEdges, NodeIdOrCoordinate};
use semmetree_core::spacing::{SpacingWriter, WordMatcher};
use semmetree_core::types::{NodeId, NodeIndex};
use semmetree_core::SlotValue;
use semmetree_parity_tests::{apart_only_beside_a_quote, load_fixtures, NativeRender, OverRead, ParityFixture};

struct Renders<G, N> {
    grammar: G,
    options: fn() -> ResolvedOptions,
    native: NativeRender<N>,
}

/// Whether `arena` is `object` less the blank lines that follow the line
/// break both end in: what lies past a break-spelling unit's own node.
fn apart_only_in_the_blank_lines_that_end_a_render(object: &str, arena: &str) -> bool {
    arena.ends_with('\n') && object.strip_prefix(arena).is_some_and(|rest| rest.chars().all(|c| c == '\n'))
}

/// What `render` answers, or the message it panics with.
fn caught<R>(render: impl FnOnce() -> R) -> Result<R, String> {
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(render)).map_err(|panic| {
        panic.downcast_ref::<String>().cloned().or_else(|| panic.downcast_ref::<&str>().map(|message| (*message).to_owned())).unwrap_or_default()
    })
}

impl<G: RecordGrammar, N: ReadNode + HydrateNode + RecordCells> Renders<G, N> {
    fn parse(&self, source: &str) -> (ParsedTree<G>, ResolvedOptions) {
        let mut engine = Engine::new(self.grammar, (self.options)()).expect("an engine");
        let options = engine.options().clone();
        (engine.parse(source, claim_tree_id().expect("a tree id")).expect("a parse"), options)
    }

    /// The root of `tree` rendered as its coordinate through `sources`.
    fn coordinate(&self, tree: &ParsedTree<G>, sources: &dyn SourceTable, options: &ResolvedOptions) -> Result<String, String> {
        let root = tree.row_coordinate(NodeIndex::ROOT).ok_or("no root coordinate")?;
        (self.native)(SlotValue::Coord(root), &RenderContext::new(options, sources)).map(|(_, text)| semmetree_parity_tests::rendered_text(text)).map_err(|e| e.to_string())
    }

    /// The root's coordinate rendered from its templates.
    fn object(&self, source: &str) -> Result<String, String> {
        let (tree, options) = self.parse(source);
        let seating = tree.seating();
        self.coordinate(&tree, &ThroughTemplates(&seating), &options)
    }

    /// The root's record, read whole at parse into the engine's built
    /// arena with no tree left, rendered from its templates; `None` when the
    /// parser rejects the source whole.
    fn records(&self, source: &str) -> Result<Option<String>, String> {
        let mut engine = Engine::new(self.grammar, (self.options)()).expect("an engine");
        let options = engine.options().clone();
        let Some(root) = engine.parse_records::<N>(source)?.root else { return Ok(None) };
        let built = engine.built();
        engine.render_at(built, root, ChangedEdges::default(), &options, true, |_| Ok(())).map(|bytes| Some(semmetree_parity_tests::rendered_text(bytes))).map_err(|e| e.to_string())
    }

    /// Whether `arena` is `object` less what lies inside a unit of several
    /// tokens of `source`.
    fn apart_only_inside_a_unit(&self, source: &str, object: &str, arena: &str) -> bool {
        let (tree, options) = self.parse(source);
        OverRead::of::<N>(self.grammar, &options, &tree).apart_only_inside_a_unit(&tree, object, arena)
    }

    /// Whether `source` renders alike from its templates read from its
    /// tree and from the records a parse leaves with no tree.
    fn alike(&self, name: &str, source: &str) -> Result<Outcome, String> {
        if self.parse(source).0.tree().root_node().is_error() {
            return Ok(Outcome::Unread);
        }
        match (caught(|| self.object(source)), caught(|| self.records(source))) {
            (Err(object), Err(arena)) if object == arena => Ok(Outcome::Panicking(object)),
            (Err(object), Err(arena)) => Ok(Outcome::Panicking(format!("object: {object}; arena: {arena}"))),
            (Err(object), Ok(_)) => Err(format!("the object render from templates panics ({object}), and the arena one does not")),
            (Ok(_), Err(arena)) => Err(format!("the arena render from templates panics ({arena}), and the object one does not")),
            (Ok(Ok(_)), Ok(Ok(None))) => Err("records: a parse left no root of a source the parser accepts".to_owned()),
            (Ok(object), Ok(arena)) => {
                let (object, arena) = (object?, arena?.expect("a root"));
                let stated = (name == "rust" && apart_only_beside_a_quote(&object, &arena)) || (name == "go" && apart_only_in_the_blank_lines_that_end_a_render(&object, &arena));
                if object != arena && !stated && !self.apart_only_inside_a_unit(source, &object, &arena) {
                    return Err(format!("\n object {object:?}\n arena  {arena:?}"));
                }
                Ok(if object == source { Outcome::AsSource } else { Outcome::Rendered })
            }
        }
    }
}

impl<G: RecordGrammar, N: ReadNode + HydrateNode + RecordCells> Renders<G, N> {
    /// The node `at` written through its template where a writer stands
    /// (`RenderSink::render_through_template`), reading templates through
    /// `sources`, under `options`.
    fn through_template(&self, sources: &dyn SourceTable, at: NodeIdOrCoordinate<'_>, options: &ResolvedOptions) -> Result<String, String> {
        let mut text = Vec::new();
        let mut w = SpacingWriter::new(&mut text, WordMatcher::default_ident()).with_table(self.grammar.whitespace().0).with_indent(&options.indent).with_sources(sources).with_options(options);
        w.render_through_template(at).map_err(|e| e.to_string())?;
        w.finish().map_err(|e| e.to_string())?;
        Ok(String::from_utf8(text).unwrap())
    }

    /// Each named child of the root of `source` that has a record, written
    /// through its template in object storage and in arena storage, by its
    /// index; none for a source the parser rejects whole.
    fn children_through_templates(&self, source: &str) -> Result<Vec<(NodeIndex, String, String)>, String> {
        let (tree, options) = self.parse(source);
        if tree.tree().root_node().is_error() {
            return Ok(Vec::new());
        }
        let mut children = Vec::new();
        {
            let mut index = 1u32;
            let root = tree.tree().root_node();
            let mut cursor = root.walk();
            for child in root.children(&mut cursor) {
                let at = NodeIndex::new(index);
                index += semmetree_core::read::descendant_count(&child);
                if child.is_named() && !child.is_extra() {
                    children.push((at, semmetree_core::types::Span::of(&child)));
                }
            }
        }
        let tree_id = tree.tree_id();
        let live = std::collections::HashMap::from([(tree_id, tree)]);
        let object_sources = ReadSources::new(&live);
        let object_through = ThroughTemplates(&object_sources);
        let mut engine = Engine::new(self.grammar, (self.options)()).expect("an engine");
        let root = engine.parse_records::<N>(source)?.root.ok_or("records: no root")?;
        let built = engine.built();
        let trees = SourceRecords::new(&engine, built, |_| Ok(()));
        let arena_sources = ReadSources::over(&trees);
        let arena_through = ThroughTemplates(&arena_sources);
        let records = trees.holding(NodeIdOrCoordinate::of(NodeId::record(root.0))).ok_or("records: no tree over the root")?;
        let root_index = records.index_named(NodeId::record(root.0)).ok_or("records: no index for the root")?;
        let kids = records.nodes().kids(root_index);
        let mut rendered = Vec::new();
        for kid in kids.iter().filter(|kid| kid.named && !kid.extra) {
            let Some(name) = records.name(kid.index).filter(|name| name.as_record().is_some()) else { continue };
            let Some(&(at, _)) = children.iter().find(|(_, span)| span.start == kid.start && span.end == kid.end) else { return Err(format!("records: no object node spans {}..{}", kid.start, kid.end)) };
            let coordinate = live[&tree_id].row_coordinate(at).ok_or("no child coordinate")?;
            let object = self.through_template(&object_through, (&coordinate).into(), &options)?;
            let arena = self.through_template(&arena_through, NodeIdOrCoordinate::of(name), &options)?;
            rendered.push((at, object, arena));
        }
        Ok(rendered)
    }
}

/// How one source renders from its templates.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Outcome {
    /// Alike in both storages, and as its source spells it.
    AsSource,
    /// Alike in both storages, and apart from its source's spelling.
    Rendered,
    /// Both renders panic, with this message.
    Panicking(String),
    /// The parser rejects the source whole (an ERROR root), so the model
    /// reads no root of it.
    Unread,
}

fn corpus<G: RecordGrammar, N: ReadNode + HydrateNode + RecordCells>(name: &str, grammar: &Renders<G, N>) {
    let sources: Vec<String> = load_fixtures(name)
        .into_iter()
        .filter_map(|fixture| match fixture {
            ParityFixture::RoundTrip(fixture) => Some(if fixture.wrapped_text.is_empty() { fixture.source_in } else { fixture.wrapped_text }),
            ParityFixture::Render { .. } => None,
        })
        .collect();
    assert!(!sources.is_empty(), "{name} has round-trip fixtures");
    let mut differ = Vec::new();
    let mut rendered = 0;
    for (i, source) in sources.iter().enumerate() {
        let named = format!("source {i} ({:?})", source.lines().next().unwrap_or_default());
        match grammar.alike(name, source) {
            Ok(Outcome::AsSource | Outcome::Rendered) => rendered += 1,
            Ok(Outcome::Panicking(message)) => differ.push(format!("{name} {named}: panics in both storages: {message}")),
            Ok(Outcome::Unread) => differ.push(format!("{name} {named}: parses to an ERROR root")),
            Err(e) => differ.push(format!("{name} {named}: {e}")),
        }
    }
    eprintln!("{name}: {rendered} of {} sources rendered", sources.len());
    assert!(differ.is_empty(), "{} of {} sources don't render alike from their templates:\n{}", differ.len(), sources.len(), differ.join("\n"));
}

#[test]
fn every_rust_source_renders_alike_from_its_templates() {
    corpus("rust", &Renders { grammar: semmetree_rust::RustGrammar, options: semmetree_rust::render::options::defaults, native: semmetree_rust::render::render_node_parts });
}

#[test]
fn every_typescript_source_renders_alike_from_its_templates() {
    corpus("typescript", &Renders { grammar: semmetree_typescript::TypeScriptGrammar, options: semmetree_typescript::render::options::defaults, native: semmetree_typescript::render::render_node_parts });
}

#[test]
fn every_python_source_renders_alike_from_its_templates() {
    corpus("python", &Renders { grammar: semmetree_python::PythonGrammar, options: semmetree_python::render::options::defaults, native: semmetree_python::render::render_node_parts });
}

#[test]
fn every_regex_source_renders_alike_from_its_templates() {
    corpus("regex", &Renders { grammar: semmetree_regex::RegexGrammar, options: semmetree_regex::render::options::defaults, native: semmetree_regex::render::render_node_parts });
}

#[test]
fn every_scm_source_renders_alike_from_its_templates() {
    corpus("scm", &Renders { grammar: semmetree_scm::ScmGrammar, options: semmetree_scm::render::options::defaults, native: semmetree_scm::render::render_node_parts });
}

#[test]
fn every_go_source_renders_alike_from_its_templates() {
    corpus("go", &Renders { grammar: semmetree_go::GoGrammar, options: semmetree_go::render::options::defaults, native: semmetree_go::render::render_node_parts });
}

#[test]
fn every_java_source_renders_alike_from_its_templates() {
    corpus("java", &Renders { grammar: semmetree_java::JavaGrammar, options: semmetree_java::render::options::defaults, native: semmetree_java::render::render_node_parts });
}

#[test]
fn every_csharp_source_renders_alike_from_its_templates() {
    corpus("csharp", &Renders { grammar: semmetree_csharp::CsharpGrammar, options: semmetree_csharp::render::options::defaults, native: semmetree_csharp::render::render_node_parts });
}

fn children_alike<G: RecordGrammar, N: ReadNode + HydrateNode + RecordCells>(name: &str, grammar: &Renders<G, N>) {
    let mut differ = Vec::new();
    let mut written = 0;
    for (i, fixture) in load_fixtures(name).into_iter().enumerate() {
        let ParityFixture::RoundTrip(fixture) = fixture else { continue };
        let source = fixture.source_in;
        for (at, object, arena) in grammar.children_through_templates(&source).unwrap_or_else(|e| panic!("{name} source {i}: {e}")) {
            written += 1;
            if object != arena && !(name == "rust" && apart_only_beside_a_quote(&object, &arena)) && !grammar.apart_only_inside_a_unit(&source, &object, &arena) {
                differ.push(format!("{name} source {i} node {}:\n object {object:?}\n arena  {arena:?}", at.0));
            }
        }
    }
    eprintln!("{name}: {written} nodes written through their templates, {} apart", differ.len());
    assert!(written > 0, "{name} writes some node through its template");
    assert!(differ.is_empty(), "{} nodes render apart between the two storages:\n{}", differ.len(), differ.join("\n"));
}

#[test]
fn each_node_under_a_root_written_through_its_template_renders_alike_in_both_storages() {
    children_alike("rust", &rust_renders());
    children_alike("typescript", &typescript_renders());
    children_alike("python", &python_renders());
    children_alike("regex", &Renders { grammar: semmetree_regex::RegexGrammar, options: semmetree_regex::render::options::defaults, native: semmetree_regex::render::render_node_parts });
    children_alike("scm", &Renders { grammar: semmetree_scm::ScmGrammar, options: semmetree_scm::render::options::defaults, native: semmetree_scm::render::render_node_parts });
}

/// A render that reads templates (`SourceTable::reads_templates`) writes a node
/// through its template only where it has a record, so a node holding a named
/// node with no record would write that one as its source in arena storage
/// alone. Every node the grammar
/// reads through a template (`ReadNode::router`) that holds a named node
/// has a record; a kind it reads as its source, an `ERROR` and an extra,
/// with what lies in them, both storages write as their source.
fn holders_have_records<G: RecordGrammar, N: ReadNode + HydrateNode + RecordCells>(name: &str, grammar: &Renders<G, N>) {
    let (mut holders, mut missing) = (0, Vec::new());
    for (i, fixture) in load_fixtures(name).into_iter().enumerate() {
        let ParityFixture::RoundTrip(fixture) = fixture else { continue };
        let mut engine = Engine::new(grammar.grammar, (grammar.options)()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(&fixture.source_in).expect("a parse").root else { continue };
        let built = engine.built();
        let trees = SourceRecords::new(&engine, built, |_| Ok(()));
        let records = trees.holding(NodeIdOrCoordinate::of(NodeId::record(root.0))).expect("records over the root");
        let mut nodes = records.nodes();
        let mut pending = vec![nodes.kid(records.index_named(NodeId::record(root.0)).expect("a root index"))];
        while let Some(node) = pending.pop() {
            if node.error() || node.extra {
                continue;
            }
            let kids = nodes.kids(node.index);
            if N::router(node.grammar, node.display).is_some() && kids.iter().any(|kid| kid.named && !kid.extra) {
                holders += 1;
                if records.name(node.index).and_then(NodeId::as_record).is_none() {
                    missing.push(format!("{name} source {i}: {}..{} (kind {}) holds a named node and has no record", node.start, node.end, node.display.0));
                }
            }
            pending.extend(kids.iter().copied());
        }
    }
    eprintln!("{name}: {holders} nodes read through a template hold a named node, {} without a record", missing.len());
    assert!(holders > 0, "{name} has nodes read through a template that hold a named node");
    assert!(missing.is_empty(), "{}", missing.join("\n"));
}

#[test]
fn every_node_that_holds_a_named_node_has_a_record() {
    holders_have_records("rust", &rust_renders());
    holders_have_records("typescript", &typescript_renders());
    holders_have_records("python", &python_renders());
    holders_have_records("regex", &Renders { grammar: semmetree_regex::RegexGrammar, options: semmetree_regex::render::options::defaults, native: semmetree_regex::render::render_node_parts });
    holders_have_records("scm", &Renders { grammar: semmetree_scm::ScmGrammar, options: semmetree_scm::render::options::defaults, native: semmetree_scm::render::render_node_parts });
}

/// Each `(source, what its whitespace spells, what a built node writes)`
/// that differs between the two storages only inside a unit of several tokens.
#[test]
fn a_unit_of_several_tokens_drops_what_lies_between_them() {
    fn check<G: RecordGrammar, N: ReadNode + HydrateNode + RecordCells>(name: &str, grammar: &Renders<G, N>, cases: &[(&str, &str, &str)]) {
        for &(source, spelled, tight) in cases {
            let (tree, options) = grammar.parse(source);
            let seating = tree.seating();
            let object = grammar.coordinate(&tree, &ThroughTemplates(&seating), &options).expect("an object render");
            let arena = grammar.records(source).expect("a read").expect("a root");
            assert!(object.contains(spelled), "{name} {source:?}: object {object:?}");
            assert_eq!(arena, object.replacen(spelled, tight, 1), "{name} {source:?}");
        }
    }
    check("rust", &rust_renders(), &[("let x = ( );", "( )", "()"), ("fn f() -> ( ) {}", "( )", "()"), ("let x = (/* c */);", "(/* c */)", "()")]);
    check("typescript", &typescript_renders(), &[("function f() { new . target; }", "new . target", "new.target"), ("import . meta;", "import . meta", "import.meta"), ("let x: unique  symbol;", "unique  symbol", "unique symbol"), ("let x: unique /* c */ symbol;", "unique /* c */ symbol", "unique symbol")]);
    check("python", &python_renders(), &[("a not  in b\n", "not  in", "not in"), ("a is  not b\n", "is  not", "is not"), ("(a not # c\n in b)\n", "not # c\n in", "not in")]);
}

#[test]
fn await_before_using_is_a_flag_of_its_own_and_both_storages_render_its_gap_alike() {
    let typescript = typescript_renders();
    let source = "await  using x = y;";
    let (tree, options) = typescript.parse(source);
    let seating = tree.seating();
    let object = typescript.coordinate(&tree, &ThroughTemplates(&seating), &options).expect("an object render");
    let arena = typescript.records(source).expect("a read").expect("a root");
    assert_eq!((object.as_str(), arena.as_str()), ("await using x = y;", "await using x = y;"));
}

/// A parsed unit renders from its templates as its row did: a zero-width one
/// writes the seam it stands for, and its sides come through its site.
#[test]
fn a_parsed_unit_renders_alike_in_both_storages() {
    fn check<G: RecordGrammar, N: ReadNode + HydrateNode + RecordCells>(name: &str, grammar: &Renders<G, N>, sources: &[&str]) {
        for source in sources {
            if let Err(apart) = grammar.alike(name, source) {
                panic!("{name} {source:?}: {apart}");
            }
        }
    }
    check("rust", &rust_renders(), &["(&'a mut self)", "() => {};", "foo!($/';()*()+.);", "a!('lifetime);"]);
    check("typescript", &typescript_renders(), &["function f() { return /* c */; }\n", "if (c) x()\nelse y()", "if (c) {\n  x()\n}\nelse y()", "{ /* c */ ; }", "abstract makeSound(): void;", "class A { get x( ): T { return 1 } }", "class A { get x(/* c */): T { return 1 } }"]);
    check("python", &python_renders(), &["def f():\n    a\nx = 1\n"]);
    check("go", &go_renders(), &["package main\n\nconst a = 1\n", "\npackage main;\nconst a = 1\n", "package main\n"]);
}

fn go_renders() -> Renders<semmetree_go::GoGrammar, semmetree_go::render::AnyNode> {
    Renders { grammar: semmetree_go::GoGrammar, options: semmetree_go::render::options::defaults, native: semmetree_go::render::render_node_parts }
}

fn rust_renders() -> Renders<semmetree_rust::RustGrammar, semmetree_rust::render::AnyNode> {
    Renders { grammar: semmetree_rust::RustGrammar, options: semmetree_rust::render::options::defaults, native: semmetree_rust::render::render_node_parts }
}

fn typescript_renders() -> Renders<semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::AnyNode> {
    Renders { grammar: semmetree_typescript::TypeScriptGrammar, options: semmetree_typescript::render::options::defaults, native: semmetree_typescript::render::render_node_parts }
}

fn python_renders() -> Renders<semmetree_python::PythonGrammar, semmetree_python::render::AnyNode> {
    Renders { grammar: semmetree_python::PythonGrammar, options: semmetree_python::render::options::defaults, native: semmetree_python::render::render_node_parts }
}
