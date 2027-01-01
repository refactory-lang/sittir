//! A tree's depth members, found once (`DepthMembers::of`), count the
//! levels any subtree opens net of those it closes as a walk of that
//! subtree counts them, the interiors of `ERROR`s and extras included. A
//! render finds them only when something after a slice reads its depth.

use semmetree_core::engine::Backing as _;
use semmetree_core::tree_sitter;
use semmetree_core::trivia_table::{DepthMembers, SurfaceKinds};
use semmetree_core::types::NodeIndex;

fn walked(node: tree_sitter::Node<'_>, kinds: SurfaceKinds) -> i32 {
    let mut cursor = node.walk();
    let mut net = 0;
    loop {
        let kind = semmetree_core::read::grammar_id(&cursor.node());
        if kinds.is_depth_member(kind) {
            net += i32::from(kind == kinds.indent) - i32::from(kind == kinds.dedent);
        }
        if cursor.goto_first_child() {
            continue;
        }
        while !cursor.goto_next_sibling() {
            if !cursor.goto_parent() {
                return net;
            }
        }
    }
}

#[test]
fn the_members_of_every_subtree_count_as_a_walk_of_it() {
    let kinds = semmetree_python::render::kind_ids::SURFACE_KINDS;
    let sources = [
        "def f(a):\n    if a:\n        return 1\n    return 2\n",
        "class C:\n    def f(self):\n        pass\n\n    def g(self):\n        # c\n        return [\n            1,\n        ]\n",
        "def f(:\n    if a\n        return 1\n  x = 2\n",
        "",
    ];
    let mut opened = 0;
    for source in sources {
        let mut parser = tree_sitter::Parser::new();
        parser.set_language(&semmetree_python::language()).expect("the language");
        let tree = parser.parse(source, None).expect("a parse");
        let members = DepthMembers::of(&mut semmetree_core::nodes::TreeNodes::new(&tree, source.as_bytes(), &semmetree_core::layout::LayoutWorkCounter::default()), kinds);
        let count = semmetree_core::read::descendant_count(&tree.root_node());
        assert_eq!(members.walked(), count, "{source:?}: the walk visits every node once");
        for index in 0..count {
            let at = NodeIndex::new(index);
            let node = semmetree_core::engine::node_at_index(&tree, at).expect("a node");
            let net = walked(node, kinds);
            assert_eq!(members.between(at, at + semmetree_core::read::descendant_count(&node)), net, "{source:?} at {index}");
            opened += u32::from(net != 0);
        }
    }
    assert_ne!(opened, 0, "some subtree opens a level");
}

#[test]
fn a_tree_counts_its_depth_members_from_its_first_depth_move() {
    use semmetree_core::heap::HeapBytes;
    use semmetree_core::render::SourceTable;
    let mut tree = semmetree_parity_tests::parsed(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults(), "def f(a):\n    if a:\n        return 1\n");
    let _ = tree.take_grown();
    let parsed = tree.native_bytes();
    let root = tree.tree().root_node();
    let coord = semmetree_core::slot::NodeCoordinate {
        tree: tree.tree_id(),
        index: NodeIndex::ROOT,
        end: NodeIndex::new(semmetree_core::read::descendant_count(&root)),
        span: semmetree_core::types::Span::of(&root),
        kind: None,
        edges: None,
        carried: None,
    };
    let table = DepthMembers::of(&mut tree.nodes(), semmetree_python::render::kind_ids::SURFACE_KINDS).heap_bytes();
    assert_ne!(table, 0, "the source has depth members");
    assert!(!tree.take_grown(), "nothing grew before a depth move");
    assert_eq!(tree.seating().depth_move((&coord).into()), 0, "the whole tree opens as many levels as it closes");
    assert!(tree.take_grown(), "the first depth move grows the tree");
    assert_eq!(tree.native_bytes(), parsed + table, "by its depth members");
    assert_eq!(tree.seating().depth_move((&coord).into()), 0);
    assert!(!tree.take_grown(), "a later move finds them made");
    assert_eq!(tree.native_bytes(), parsed + table);
}

fn root_of(tree: &semmetree_core::engine::ParsedTree<semmetree_python::PythonGrammar>) -> semmetree_core::slot::NodeCoordinate {
    let root = tree.tree().root_node();
    semmetree_core::slot::NodeCoordinate::new(tree.tree_id(), NodeIndex::ROOT, NodeIndex::new(semmetree_core::read::descendant_count(&root)), semmetree_core::types::Span::of(&root))
}

/// The root of `tree` rendered as an untouched node crosses to a render:
/// its coordinate.
fn rendered_root(tree: &semmetree_core::engine::ParsedTree<semmetree_python::PythonGrammar>) -> String {
    let options = semmetree_python::render::options::defaults();
    let seating = tree.seating();
    let ctx = semmetree_core::prepare::RenderContext::new(&options, &seating);
    String::from_utf8(semmetree_python::render::render_node_parts(semmetree_core::SlotValue::Coord(root_of(tree)), &ctx).expect("a render").1).expect("a render writes UTF-8")
}

#[test]
fn an_untouched_root_renders_without_finding_its_depth_members() {
    let source = "def f(a):\n    if a:\n        return 1\n";
    let tree = semmetree_parity_tests::parsed(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults(), source);
    assert_eq!(rendered_root(&tree), source);
    assert_eq!(tree.layout_work().depth_nodes, 0, "nothing after the root's slice reads its depth move");
}

#[test]
fn an_untouched_root_whose_last_block_closes_an_if_s_indent_renders_without_finding_them() {
    let source = "if a:\n    b\nelse:\n    if c:\n        d\n";
    let tree = semmetree_parity_tests::parsed(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults(), source);
    assert_eq!(rendered_root(&tree), source);
    assert_eq!(tree.layout_work().depth_nodes, 0, "the root's move is the whole tree's net, and nothing after it reads it");
}

#[test]
fn a_line_written_after_the_root_finds_its_depth_members() {
    let source = "def f(a):\n    if a:\n        return 1\n";
    let options = semmetree_python::render::options::defaults();
    let tree = semmetree_parity_tests::parsed(semmetree_python::PythonGrammar, options.clone(), source);
    let mut text = Vec::new();
    {
        let seating = tree.seating();
        let mut w = semmetree_core::spacing::SpacingWriter::new(&mut text, semmetree_core::spacing::WordMatcher::default_ident()).with_table(&semmetree_python::render::options::WHITESPACE).with_indent(&options.indent).with_sources(&seating).with_options(&options);
        semmetree_core::slot::write_coordinate((&root_of(&tree)).into(), false, &mut w).expect("the root's bytes");
        w.text("c").expect("the text after them");
        w.finish().expect("a whole render");
    }
    assert_eq!(String::from_utf8(text).expect("a render writes UTF-8"), format!("{source}c"), "at the level the root leaves open: none");
    assert_ne!(tree.layout_work().depth_nodes, 0, "the line after the root reads its depth move");
}
