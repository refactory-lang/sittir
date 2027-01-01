//! A read stamps the blank space at the two ends of its source, the root's
//! flanks: the gap kinds before what stands first in it and after what
//! stands last, an item with its trivia or a comment. A snapshot, the layout
//! an edit of a tree's root takes over and the side record of a root read as
//! a record hold the same.

use semmetree_core::engine::Backing as _;
use semmetree_core::layout_kinds::{Flanks, LayoutKinds};
use semmetree_core::types::NodeIndex;
use semmetree_parity_tests::parsed_rust;

/// Sources with what stands at their ends: items, items with comments,
/// comments alone, units, and nothing.
const SOURCES: &[(&str, Flanks)] = &[
    ("\n\nuse a;\n\nuse b;\n", flanks(LayoutKinds::BLANKLINE, LayoutKinds::NEWLINE)),
    ("use a;", flanks(LayoutKinds::TIGHT, LayoutKinds::TIGHT)),
    ("  use a;  ", flanks(LayoutKinds::SPACE, LayoutKinds::SPACE)),
    ("\tuse a;\t", flanks(LayoutKinds::TAB, LayoutKinds::TAB)),
    ("\t\tuse a;\n\t", flanks(LayoutKinds::SPACE, LayoutKinds::NEWLINE)),
    ("\r\n\r\nuse a;\r\n", flanks(LayoutKinds::BLANKLINE, LayoutKinds::NEWLINE)),
    ("\n\n\n\n\nuse a;\n\n\n\n", flanks(LayoutKinds::DOUBLE_BLANKLINE, LayoutKinds::DOUBLE_BLANKLINE)),
    ("\n/* a */ use a;\nuse b; /* b */\n\n", flanks(LayoutKinds::NEWLINE, LayoutKinds::BLANKLINE)),
    ("// a\nuse a;\n// b", flanks(LayoutKinds::TIGHT, LayoutKinds::TIGHT)),
    ("\n//! a\nuse a;\n", flanks(LayoutKinds::NEWLINE, LayoutKinds::NEWLINE)),
    ("\n;use a;;\n\n", flanks(LayoutKinds::NEWLINE, LayoutKinds::BLANKLINE)),
    ("\n\n/* only */\n\n", flanks(LayoutKinds::BLANKLINE, LayoutKinds::BLANKLINE)),
    ("\n// a\n/* b */", flanks(LayoutKinds::NEWLINE, LayoutKinds::TIGHT)),
    ("\t/* a */", flanks(LayoutKinds::TAB, LayoutKinds::TIGHT)),
    ("", Flanks { before: LayoutKinds::NONE, after: LayoutKinds::NONE }),
    ("\n\n", Flanks { before: LayoutKinds::NONE, after: LayoutKinds::NONE }),
];

const fn flanks(before: LayoutKinds, after: LayoutKinds) -> Flanks {
    Flanks { before, after }
}

#[test]
fn a_snapshot_root_stamps_the_blank_space_at_the_ends_of_its_source() {
    for (source, expected) in SOURCES {
        let layouts = parsed_rust(source).snapshot_layouts(NodeIndex::ROOT, None).expect("a root").expect("a snapshot");
        let (row, layout) = layouts.first().expect("the root's row");
        assert_eq!(*row, NodeIndex::ROOT, "{source:?}: the first row is the root's");
        assert_eq!(layout.flanks, *expected, "{source:?}");
        assert!(layouts[1..].iter().all(|(_, layout)| layout.flanks.is_none()), "{source:?}: no other node stamps any");
    }
}

#[test]
fn an_edit_of_a_tree_s_root_takes_the_flanks_a_snapshot_stamps() {
    for (source, expected) in SOURCES {
        assert_eq!(parsed_rust(source).node_layout(NodeIndex::ROOT).flanks, *expected, "{source:?}");
    }
}

#[test]
fn a_snapshot_of_a_node_under_the_root_stamps_none() {
    let tree = parsed_rust("\nfn f() {}\n");
    let layouts = tree.snapshot_layouts(NodeIndex(1), None).expect("a node").expect("a snapshot");
    assert!(layouts.iter().all(|(_, layout)| layout.flanks.is_none()));
}

#[cfg(feature = "arena")]
#[test]
fn the_record_of_a_source_s_root_holds_the_flanks_a_snapshot_stamps() {
    use semmetree_core::arena::side::SideRecord;
    use semmetree_core::arena::{Address, ArenaRead};
    use semmetree_core::engine::Engine;
    for (source, expected) in SOURCES {
        let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
        let root = engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a read").root.expect("a root");
        let built = engine.built();
        let side = SideRecord::read(built, Address(built.words(root, 2).expect("a header")[1])).expect("a side record");
        assert_eq!(side.flanks, *expected, "{source:?}");
    }
}
