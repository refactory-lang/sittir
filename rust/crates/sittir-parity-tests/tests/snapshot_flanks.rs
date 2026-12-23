//! A snapshot root's read stamps its flanks: the gap kind from its start to
//! where its first child's render begins and from where its last child's
//! ends to its end, measured from geometry as the render once measured them.
//! An arena read stamps those of a root whose inner side holds entries, from
//! the source's bytes, as the snapshot of the same root does.

use sittir_core::engine::Backing as _;
use sittir_core::layout_kinds::{Flanks, LayoutKinds};
use sittir_core::types::NodeIndex;
use sittir_parity_tests::parsed_rust;

fn flanks_of(source: &str) -> Flanks {
    let layouts = parsed_rust(source).snapshot_layouts(NodeIndex::ROOT, None).expect("a root").expect("a snapshot");
    let (row, layout) = layouts.first().expect("the root's row");
    assert_eq!(*row, NodeIndex::ROOT, "{source:?}: the first row is the root's");
    layout.flanks
}

const fn flanks(before: LayoutKinds, after: LayoutKinds) -> Flanks {
    Flanks { before, after }
}

#[test]
fn a_snapshot_root_stamps_the_gaps_before_its_first_item_and_after_its_last() {
    assert_eq!(flanks_of("\n\nuse a;\n\nuse b;\n"), flanks(LayoutKinds::BLANKLINE, LayoutKinds::NEWLINE));
    assert_eq!(flanks_of("use a;"), flanks(LayoutKinds::TIGHT, LayoutKinds::TIGHT));
    assert_eq!(flanks_of("  use a;  "), flanks(LayoutKinds::SPACE, LayoutKinds::SPACE));
}

#[test]
fn a_snapshot_root_s_flank_reaches_past_the_trivia_of_its_end_items() {
    assert_eq!(flanks_of("\n/* a */ use a;\nuse b; /* b */\n\n"), flanks(LayoutKinds::NEWLINE, LayoutKinds::BLANKLINE));
}

#[test]
fn a_snapshot_root_with_no_items_stamps_the_gaps_around_its_inner_trivia() {
    assert_eq!(flanks_of("\n\n/* only */\n\n"), flanks(LayoutKinds::BLANKLINE, LayoutKinds::BLANKLINE));
}

#[test]
fn a_snapshot_root_with_no_children_stamps_none() {
    assert_eq!(flanks_of(""), Flanks::default());
}

#[cfg(feature = "arena")]
mod arena_read {
    use super::{flanks_of, Flanks};
    use sittir_core::arena::side::SideRecord;
    use sittir_core::arena::{Address, ArenaRead};
    use sittir_core::engine::Engine;

    /// The flanks the side record of the root of an arena read of `source`
    /// holds.
    fn stamped(source: &str) -> Flanks {
        let mut engine = Engine::new(sittir_rust::RustGrammar, sittir_rust::render::options::defaults()).expect("an engine");
        let root = engine.parse_records::<sittir_rust::render::AnyNode>(source).expect("a read").root.expect("a root");
        let built = engine.written().built();
        SideRecord::read(&*built, Address(built.words(root, 2).expect("a header")[1])).expect("a side record").flanks
    }

    #[test]
    fn a_root_that_holds_comments_alone_stamps_the_gaps_its_snapshot_does() {
        for source in ["// a", "\n// a\n", "\n\n/* a */\n\n", "  /* a */  ", "\t/* a */", "//! a\n\n//! b\n", "\r\n// a\r\n", "\n\n\n\n/* a */"] {
            assert_eq!(stamped(source), flanks_of(source), "{source:?}");
        }
    }

    #[test]
    fn a_root_that_holds_an_item_stamps_none() {
        for source in ["", "\n\nuse a;\n\n", "// a\nuse a;\n// b"] {
            assert_eq!(stamped(source), Flanks::default(), "{source:?}");
        }
    }
}
