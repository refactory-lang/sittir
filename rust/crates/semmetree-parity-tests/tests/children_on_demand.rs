//! The records a read leaves answer whether a node has children only when a
//! reader asks (`Nodes::has_children`): a record is met with no count, and
//! the answer is the one a listing of the node's children gives, on every
//! node of every grammar's fixtures.
#![cfg(feature = "arena")]

use semmetree_core::arena::{HydrateNode, RecordCells, RecordGrammar};
use semmetree_core::engine::{Backing as _, Engine};
use semmetree_core::nodes::Nodes;
use semmetree_core::options::ResolvedOptions;
use semmetree_parity_tests::{each_grammar_read, read_fixtures};

/// The nodes of the fixtures of `name` asked, and how many of them have
/// children.
fn children_agree<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> (u32, u32) {
    let (mut asked, mut parents) = (0, 0);
    for source in read_fixtures(name) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let read = engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: a read: {refusal}"));
        let Some(root) = read.root else { continue };
        engine
            .read_node(read.identity(), root, |parsed, at| {
                let mut nodes = parsed.nodes();
                assert_eq!(nodes.kid(at).count, 0, "{name} {source:?}: the root's record is met with no count");
                let mut pending = vec![at];
                while let Some(index) = pending.pop() {
                    let has = nodes.has_children(index);
                    let kids = nodes.kids(index);
                    assert_eq!(has, !kids.is_empty(), "{name} {source:?}: {:?} has children as its listing finds them", nodes.kid(index));
                    (asked, parents) = (asked + 1, parents + u32::from(has));
                    pending.extend(kids.iter().map(|kid| kid.index));
                }
            })
            .expect("the records read");
    }
    (asked, parents)
}

#[test]
fn a_record_answers_whether_it_has_children_when_asked_as_its_listing_does() {
    for (name, (asked, parents)) in each_grammar_read!(children_agree) {
        assert!(asked > parents && parents > 0, "{name}: {asked} nodes asked, {parents} with children");
    }
}
