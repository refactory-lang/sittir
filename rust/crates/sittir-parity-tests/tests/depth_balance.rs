//! A python block closes the indent its parent opened, whether it renders as
//! its source inside a parent its template renders, or from its template with
//! an empty body or a body ending in comment lines: `finish` asserts the depth
//! returned to zero, and that assertion only runs in a debug build. An
//! untouched block renders as its source however deeply it was read
//! (shared-arena design § Render; trivia-table design § 4, copying source
//! text); a block whose own inner side a write replaced renders from its
//! template, and a write elsewhere in its range is a hole in its source
//! bytes.

use sittir_core::engine::Backing as _;
use sittir_core::engine::{claim_tree_id, Engine, ParsedTree};
use sittir_core::prepare::RenderContext;
use sittir_core::read::{read_at, Depth};
use sittir_core::slot::NodeCoordinate;
use sittir_core::types::{KindId, NodeIndex};
use sittir_python::render::kind_ids;
use sittir_python::render::node::{render_node_parts, AnyNode, TriviaNode};
use sittir_python::render::options;
use sittir_python::PythonGrammar;

/// What is written into a parsed tree before it is read and rendered.
#[derive(Clone, Copy)]
enum Write {
    /// Nothing: every node renders as its source.
    Nothing,
    /// A `# written` comment line before the `nth` node of the kind.
    Comment(KindId, usize),
    /// Nothing, with every node that has a record rendered from its template
    /// (`ThroughTemplates`), with no text changed.
    EveryNode,
}

/// `source` parsed, written as `write` says, read `depth` levels down seating
/// its sides, and rendered through the table of live trees a render reads
/// (`ReadSources`).
fn rendered(source: &str, depth: Depth, write: Write) -> String {
    let mut engine = Engine::new(PythonGrammar, options::defaults()).expect("an engine");
    let mut tree = engine.parse(source, claim_tree_id().expect("a tree id")).expect("a parse");
    match write {
        Write::Nothing | Write::EveryNode => {}
        Write::Comment(kind, nth) => {
            let (_, index) = nodes_of(&tree, &[kind]).into_iter().nth(nth).expect("the node the write names");
            let comment = sittir_core::trivia::TriviaText { kind: kind_ids::COMMENT, text: "# written".to_owned(), span: None, before: None, after: None, facts: None };
            let entries = [TriviaNode::Text(comment), TriviaNode::Newline].into_iter().map(|entry| sittir_core::trivia::TriviaEntry::new(sittir_core::SlotValue::Node(entry))).collect();
            tree.write_trivia_side(index, sittir_core::trivia_table::TriviaSide::Leading, entries).expect("a side write");
        }
    }
    let root: AnyNode = {
        let seating = tree.seating();
        read_at(&mut seating.cursor(NodeIndex::ROOT), &mut seating.ctx(), NodeIndex::ROOT, depth).expect("a root")
    };
    let options = engine.options().clone();
    let trees = std::collections::HashMap::from([(tree.tree_id(), tree)]);
    let sources = sittir_core::engine::ReadSources::new(&trees);
    let through = sittir_core::render::ThroughTemplates(&sources);
    let table: &dyn sittir_core::render::SourceTable = if matches!(write, Write::EveryNode) { &through } else { &sources };
    let ctx = RenderContext::new(&options, table);
    String::from_utf8(render_node_parts(sittir_core::SlotValue::Node(root), &ctx).expect("a render").1).expect("a render writes UTF-8")
}

/// The kind and index of each node of `tree` whose kind is in `kinds`, in
/// document order.
fn nodes_of(tree: &ParsedTree<PythonGrammar>, kinds: &[KindId]) -> Vec<(KindId, NodeIndex)> {
    (0..sittir_core::read::descendant_count(&tree.tree().root_node()))
        .map(NodeIndex::new)
        .filter_map(|index| sittir_core::engine::node_at_index(tree.tree(), index).map(|node| (sittir_core::read::grammar_id(&node), index)))
        .filter(|(kind, _)| kinds.contains(kind))
        .collect()
}

/// `source` untouched renders as itself read one level down and read whole.
fn renders_as_its_source(source: &str) {
    for depth in [Depth::ONE, Depth::All] {
        assert_eq!(rendered(source, depth, Write::Nothing), source, "read {depth:?}");
    }
}

const IF_ELSE: &str = "if a:\n    b\nelse:\n    c\nd\n";

#[test]
fn a_block_rendered_as_its_source_closes_the_indent_its_parent_opened() {
    renders_as_its_source("if a:\n  b\n");
    assert_eq!(rendered("if a:\n  b\n", Depth::All, Write::EveryNode), "if a:\n    b\n");
    renders_as_its_source(IF_ELSE);
    for depth in [Depth::ONE, Depth::All] {
        assert_eq!(rendered(IF_ELSE, depth, Write::Comment(kind_ids::EXPRESSION_STATEMENT, 1)), "if a:\n    b\nelse:\n    # written\n    c\nd\n", "read {depth:?}");
    }
}

const EMPTY_BLOCKS: &str = "\n# These are not actually valid python; blocks\n# must contain at least one statement. But we\n# allow them because error recovery for empty\n# blocks doesn't work very well otherwise.\ndef a(b, c):\n\nif d:\n  print e\n  while f():\n";

const COMMENT_ONLY_LINES: &str = "\nif a:\n  b\n  # one\n  # two\n\nif c:\n  d\n    # three\n      # four\n\ndef a():\n    if b:\n        b # comment\n    b # comment\n\n# five\n";

#[test]
fn blocks_ending_in_empty_bodies_or_comment_lines_close_their_indents() {
    renders_as_its_source(EMPTY_BLOCKS);
    assert_eq!(rendered(EMPTY_BLOCKS, Depth::All, Write::EveryNode), EMPTY_BLOCKS.replace("\n  ", "\n    ").replace("def a(b, c):\n\n", "def a(b, c):\n\n\n"));
    renders_as_its_source(COMMENT_ONLY_LINES);
    assert_eq!(
        rendered(COMMENT_ONLY_LINES, Depth::All, Write::EveryNode),
        "\nif a:\n    b\n    # one\n    # two\n\nif c:\n    d\n    # three\n    # four\n\ndef a():\n    if b:\n        b # comment\n    b # comment\n\n# five\n"
    );
}

const DEPTH_TOKENS: &str = "if a:\n    b\nc\n";

/// Each depth token `DEPTH_TOKENS` parses to, its kind and what `render`
/// writes of its coordinate rendered alone through the table of live trees.
fn depth_tokens_alone(render: impl Fn(NodeCoordinate, &RenderContext<'_>) -> Vec<u8>) -> Vec<(KindId, String)> {
    let mut engine = Engine::new(PythonGrammar, options::defaults()).expect("an engine");
    let tree = engine.parse(DEPTH_TOKENS, claim_tree_id().expect("a tree id")).expect("a parse");
    let tokens = nodes_of(&tree, &[kind_ids::_INDENT, kind_ids::_DEDENT]);
    let coordinates: Vec<_> = tokens.iter().map(|&(kind, index)| (kind, tree.row_coordinate(index).expect("a coordinate"))).collect();
    let options = engine.options().clone();
    let trees = std::collections::HashMap::from([(tree.tree_id(), tree)]);
    let sources = sittir_core::engine::ReadSources::new(&trees);
    let ctx = RenderContext::new(&options, &sources);
    coordinates.into_iter().map(|(kind, coordinate)| (kind, String::from_utf8(render(coordinate, &ctx)).expect("a render writes UTF-8"))).collect()
}

#[test]
fn a_depth_token_rendered_alone_as_its_coordinate_writes_nothing() {
    let rendered = depth_tokens_alone(|coordinate, ctx| render_node_parts(sittir_core::SlotValue::Coord(coordinate), ctx).expect("a render").1);
    assert_eq!(rendered, [(kind_ids::_INDENT, String::new()), (kind_ids::_DEDENT, String::new())]);
}

#[cfg(feature = "arena")]
#[test]
fn a_depth_token_rendered_alone_as_a_source_root_writes_nothing() {
    let rendered = depth_tokens_alone(|coordinate, ctx| sittir_python::render::node::render_source_root((&coordinate).into(), ctx).expect("a render"));
    assert_eq!(rendered, [(kind_ids::_INDENT, String::new()), (kind_ids::_DEDENT, String::new())]);
}

/// What `render` writes of each depth token rendered alone, by its kind,
/// through a table that holds no tree.
fn depth_nodes_alone(render: impl Fn(KindId, &RenderContext<'_>) -> Vec<u8>) -> Vec<(KindId, String)> {
    let options = options::defaults();
    let trees: std::collections::HashMap<_, ParsedTree<PythonGrammar>> = std::collections::HashMap::new();
    let sources = sittir_core::engine::ReadSources::new(&trees);
    let ctx = RenderContext::new(&options, &sources);
    [kind_ids::_INDENT, kind_ids::_DEDENT].into_iter().map(|kind| (kind, String::from_utf8(render(kind, &ctx)).expect("a render writes UTF-8"))).collect()
}

#[test]
fn a_depth_token_rendered_alone_as_a_node_writes_nothing() {
    let rendered = depth_nodes_alone(|kind, ctx| {
        let node = if kind == kind_ids::_INDENT { AnyNode::Indent } else { AnyNode::Dedent };
        render_node_parts(sittir_core::SlotValue::Node(node), ctx).expect("a render").1
    });
    assert_eq!(rendered, [(kind_ids::_INDENT, String::new()), (kind_ids::_DEDENT, String::new())]);
}

/// `render_to_string` hands a node to a fresh writer of its own, past every
/// generated render entry: a depth token rendered there alone writes nothing
/// too.
#[test]
fn a_depth_token_rendered_alone_through_render_to_string_writes_nothing() {
    let rendered = depth_nodes_alone(|kind, _| {
        let node = if kind == kind_ids::_INDENT { AnyNode::Indent } else { AnyNode::Dedent };
        sittir_core::render::render_to_string(&node, sittir_core::spacing::WordMatcher::default_ident(), &options::WHITESPACE, "    ").expect("a render").into_bytes()
    });
    assert_eq!(rendered, [(kind_ids::_INDENT, String::new()), (kind_ids::_DEDENT, String::new())]);
}

#[cfg(feature = "arena")]
#[test]
fn a_depth_token_rendered_alone_as_a_built_unit_writes_nothing() {
    use sittir_core::arena::{Cell, CellAt, RecordGrammar as _};
    let engine = Engine::new(PythonGrammar, options::defaults()).expect("an engine");
    let rendered = depth_nodes_alone(|kind, ctx| {
        let built = engine.written().built();
        PythonGrammar.render_record(CellAt { cell: Cell::Unit { kind }, node: None, site: None }, Some(&*built), &*built, engine.written(), ctx).expect("a render")
    });
    assert_eq!(rendered, [(kind_ids::_INDENT, String::new()), (kind_ids::_DEDENT, String::new())]);
}
