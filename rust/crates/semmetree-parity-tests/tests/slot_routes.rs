//! The routes a batch of a descendant walk over a parsed tree gives its
//! nodes (`query::BatchRoutes`), on every fixture of the grammars and on
//! malformed sources: each step goes from a node to the child its read
//! stores at that slot and item, each node on the way has one step, and each
//! node's route ends at that node, whichever batch found it and whichever
//! node the walk starts at. A node with no route is one no slot stores.

use semmetree_core::engine::{decode_handle, encode_handle, Backing, EngineGrammar, ParsedTree};
use semmetree_core::nodes::Nodes as _;
use semmetree_core::options::ResolvedOptions;
use semmetree_core::query::{Address, BatchRoutes, DescendantBatch, QueryItem};
use semmetree_core::read::Router;
use semmetree_core::types::NodeIndex;
use semmetree_parity_tests::{edge_and_malformed_sources, fixture_sources, parsed};
use std::collections::{HashMap, HashSet};

/// Each child the read of a node stores, by its slot and item as a step
/// names them.
type Stored = HashMap<(i64, i64), NodeIndex>;

/// What the slots under a node store, by the holder's index, every node
/// they hold included.
fn stored_under<G: EngineGrammar>(tree: &ParsedTree<G>, start: NodeIndex) -> HashMap<NodeIndex, Stored> {
    let mut nodes = tree.nodes();
    let mut found = HashMap::new();
    let mut open = vec![start];
    while let Some(index) = open.pop() {
        let at = nodes.kid(index);
        let stored: Stored = match tree.grammar().router(at.grammar, at.display) {
            Some(Router::Children(..)) => tree.grammar().slot_routes(&mut nodes, &at).map_or_else(Stored::new, |routed| {
                let step = |slot: semmetree_core::types::SlotId, item: semmetree_core::types::ItemIndex| (i64::from(slot.0), if routed.slots.lists[slot.index()] { i64::from(item.0) } else { BatchRoutes::ONE_VALUE });
                routed.slot_items().into_iter().map(|(child, slot, item)| (step(slot, item), routed.children[child].index)).collect()
            }),
            Some(Router::Envelope { .. }) => nodes.kids(index).iter().filter(|child| !child.entry()).map(|child| ((0, BatchRoutes::ONE_VALUE), child.index)).collect(),
            _ => Stored::new(),
        };
        open.extend(stored.values());
        found.insert(index, stored);
    }
    found
}

/// Checks every route of `batch`, a walk's from `start`, and answers how
/// many steps and items it has.
fn check<G: EngineGrammar>(tree: &ParsedTree<G>, batch: &DescendantBatch, start: NodeIndex, under: &HashMap<NodeIndex, Stored>, source: &str) -> (usize, usize) {
    let (mut nodes, ctx) = (tree.nodes(), tree.read_ctx());
    let steps: Vec<&[i64]> = batch.routes.prefixes.chunks(4).collect();
    let mut reached: Vec<NodeIndex> = Vec::with_capacity(steps.len());
    for (at, step) in steps.iter().enumerate() {
        let &[prefix, kind, slot, item] = *step else { panic!("a step of four numbers") };
        let holder = match prefix {
            BatchRoutes::START => start,
            prefix => *reached.get(usize::try_from(prefix).expect("a step")).unwrap_or_else(|| panic!("step {at}'s prefix {prefix} comes before it in {source:?}")),
        };
        let stamped = nodes.kid(holder);
        assert_eq!(i64::from(ctx.stamped_kind(stamped.grammar, stamped.display).0), kind, "step {at} leaves a node of the kind it names in {source:?}");
        reached.push(*under[&holder].get(&(slot, item)).unwrap_or_else(|| panic!("step {at} leads to item {item} of slot {slot}, which stores no node, in {source:?}")));
    }
    assert_eq!(reached.iter().collect::<HashSet<_>>().len(), steps.len(), "one step to each node on the way in {source:?}");
    assert!(batch.routes.offsets.is_empty(), "a tree's nodes have their bytes in its source");
    assert_eq!(batch.routes.routes.len(), batch.items.len(), "a route for each item of {source:?}");
    let held: HashSet<NodeIndex> = under.values().flat_map(HashMap::values).copied().collect();
    for (item, &route) in batch.items.iter().zip(&batch.routes.routes) {
        match (item, route) {
            (QueryItem::Unit(_), route) => assert_eq!(route, BatchRoutes::NO_ROUTE, "a unit of {source:?} has no route"),
            (QueryItem::Node(node), BatchRoutes::NO_ROUTE) => assert!(!held.contains(&decode_handle(node.handle).1), "a slot holds {node:?} of {source:?}, which has no route"),
            (QueryItem::Node(node), route) => assert_eq!(reached[usize::try_from(route).expect("no walk returns its start")], decode_handle(node.handle).1, "the route of {node:?} in {source:?}"),
        }
    }
    (steps.len(), batch.items.len())
}

/// Walks below `start` in batches of `limit`, each checked: the steps and
/// items of them all, and the nodes found.
fn walked<G: EngineGrammar>(tree: &ParsedTree<G>, start: NodeIndex, limit: u32, source: &str) -> (usize, usize, Vec<NodeIndex>) {
    let under = stored_under(tree, start);
    let (mut steps, mut items, mut found) = (0, 0, Vec::new());
    let (mut from, mut resume) = (encode_handle(tree.tree_id(), start), None);
    loop {
        let batch = tree.descendants(Address::Own { handle: from }, &[], None, resume.as_deref(), limit, None).unwrap_or_else(|refusal| panic!("a walk of {source:?}: {refusal}"));
        let counted = check(tree, &batch, start, &under, source);
        steps += counted.0;
        items += counted.1;
        found.extend(batch.items.iter().filter_map(|item| match item {
            QueryItem::Node(node) => Some(decode_handle(node.handle).1),
            QueryItem::Unit(_) => None,
        }));
        from = batch.origin;
        resume = batch.resume;
        if resume.is_none() {
            return (steps, items, found);
        }
    }
}

fn routes_lead_to_their_nodes<G: EngineGrammar + Copy>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> (usize, usize) {
    let mut found = (0, 0);
    for source in fixture_sources(name).into_iter().chain(edge_and_malformed_sources(name)) {
        let tree = parsed(grammar, options(), &source);
        let (_, whole, nodes) = walked(&tree, NodeIndex::ROOT, u32::MAX, &source);
        let (steps, paged, _) = walked(&tree, NodeIndex::ROOT, 3, &source);
        assert_eq!(paged, whole, "{name}: a walk in batches finds what one batch finds in {source:?}");
        found = (found.0 + steps, found.1 + paged);
        for start in nodes.into_iter().step_by(7) {
            walked(&tree, start, 5, &source);
        }
    }
    found
}

#[test]
fn every_route_leads_through_the_slots_that_store_its_nodes() {
    for (name, (steps, items)) in semmetree_parity_tests::each_grammar!(routes_lead_to_their_nodes) {
        println!("{name}: {steps} steps for {items} items");
        assert!(steps > 20 && items > 40, "{name}'s fixtures give routes: {steps} steps for {items} items");
    }
}
