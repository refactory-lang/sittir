//! Every grammar's read has a route for each child its parser gives a node:
//! a slot, a side, or a token the node's declaration names as its layout.
//! Only `read-debug-checks` refuses a child without one, so CI runs this with
//! the feature; without it the read passes over such a child.

use semmetree_core::engine::{Backing as _, EngineGrammar};
use semmetree_core::nodes::Nodes as _;
use semmetree_core::options::ResolvedOptions;
use semmetree_core::read::{ReadError, ReadNode, Router};
use semmetree_core::types::NodeIndex;
use semmetree_parity_tests::{edge_and_malformed_sources, parsed, plain_read};
use std::collections::BTreeMap;

/// How many children of the nodes of `name`'s sources were asked for their
/// route, and each refusal, of a child or of a whole read, with the first
/// source it is met in.
fn refused<G: EngineGrammar + Copy, N: ReadNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> (usize, BTreeMap<String, String>) {
    let mut asked = 0;
    let mut refusals = BTreeMap::new();
    for source in edge_and_malformed_sources(name) {
        let tree = parsed(grammar, options(), &source);
        if let Err(refusal @ ReadError::Unrouted { .. }) = plain_read::<G, N>(&tree) {
            refusals.entry(refusal.describe(&G::kind_name)).or_insert_with(|| source.clone());
        }
        let mut nodes = tree.nodes();
        let mut open = vec![NodeIndex::ROOT];
        while let Some(index) = open.pop() {
            let at = nodes.kid(index);
            let children = nodes.kids(index).to_vec();
            open.extend(children.iter().map(|child| child.index));
            let Some(Router::Children(route, ..)) = tree.grammar().router(at.grammar, at.display) else { continue };
            for child in &children {
                asked += 1;
                if let Err(ReadError::Unrouted { kind, child, .. }) = route(child) {
                    refusals.entry(format!("{} has no route for its child {} (kind {})", G::kind_name(kind), G::kind_name(child), child.0)).or_insert_with(|| source.clone());
                }
            }
        }
    }
    (asked, refusals)
}

#[test]
fn every_child_the_parser_gives_has_a_route() {
    let answers = semmetree_parity_tests::every_grammar_read!(refused);
    for (name, (asked, _)) in &answers {
        assert!(*asked > 500, "{name}: its sources ask for {asked} routes");
    }
    let refused: Vec<_> = answers.iter().filter(|(_, (_, refusals))| !refusals.is_empty()).map(|(name, (_, refusals))| (name, refusals)).collect();
    assert!(refused.is_empty(), "{refused:#?}");
}
