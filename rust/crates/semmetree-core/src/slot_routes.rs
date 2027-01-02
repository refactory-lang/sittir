//! The routes from a walk's start to the nodes one batch of it found in a
//! parsed tree, each the slots its holders' reads store it in on the way down
//! (`crate::query::BatchRoutes`).

use crate::engine::{EngineGrammar, Level};
use crate::query::BatchRoutes;
use crate::read::{Arrivals, ChildRoute, Kid, KindSlots, Route, Router};
use crate::types::SlotId;

/// A node on the way from the walk's start to the last node found: its entry
/// among the steps, and its children counted into its slots, once a route
/// goes through one of its lists.
struct Holder {
    node: Kid,
    entry: i64,
    counted: Option<Counted>,
}

/// What each slot of a node took of its first `children` children.
struct Counted {
    slots: Vec<Arrivals>,
    children: usize,
}

/// Builds the routes of one batch of a walk over a parsed tree. The walk
/// never comes back to a node it left, so the way to the last node found is
/// all it keeps to write each step once, and to count each child of a node
/// on it once.
pub(crate) struct SlotRoutes<G> {
    grammar: G,
    written: BatchRoutes,
    way: Vec<Holder>,
}

impl<G: EngineGrammar> SlotRoutes<G> {
    /// Routes from the node `start`, none written yet.
    pub(crate) fn new(grammar: G, start: Kid) -> Self {
        Self { grammar, written: BatchRoutes::default(), way: vec![Holder { node: start, entry: BatchRoutes::START, counted: None }] }
    }

    /// The routes written.
    pub(crate) fn finish(self) -> BatchRoutes {
        self.written
    }

    /// Writes the route of an item that is no node.
    pub(crate) fn unit(&mut self) {
        self.written.routes.push(BatchRoutes::NO_ROUTE);
    }

    /// Writes the route of the node the walk stands on, `levels` holding the
    /// children of each node it is inside and where it is among them.
    pub(crate) fn node(&mut self, levels: &[Level]) {
        let shared = self.way[1..].iter().zip(levels).take_while(|(held, (kids, at))| held.node.index == kids[*at].index).count();
        self.way.truncate(shared + 1);
        for (kids, at) in &levels[shared..] {
            let entry = self.entry(kids, *at);
            self.way.push(Holder { node: kids[*at], entry, counted: None });
        }
        self.written.routes.push(self.way.last().map_or(BatchRoutes::START, |held| held.entry));
    }

    /// The entry of the child at `at` among the children `kids` of the last
    /// node on the way, its step written: `NO_ROUTE` for a child no slot
    /// stores, and under a node no route leads to.
    fn entry(&mut self, kids: &[Kid], at: usize) -> i64 {
        let Some(holder) = self.way.last_mut().filter(|holder| holder.entry != BatchRoutes::NO_ROUTE) else { return BatchRoutes::NO_ROUTE };
        let Some((slot, item)) = holder.stored(self.grammar, kids, at) else { return BatchRoutes::NO_ROUTE };
        let kind = self.grammar.decided_kind()(holder.node.grammar, holder.node.display);
        i64::from(self.written.step([holder.entry, i64::from(kind.0), i64::from(slot.0), item]))
    }
}

impl Holder {
    /// Where this node's read stores the child at `at` among its children
    /// `kids`: the slot's number, and the child's item there,
    /// `BatchRoutes::ONE_VALUE` in a slot that holds one value; none for a
    /// child no slot stores.
    fn stored<G: EngineGrammar>(&mut self, grammar: G, kids: &[Kid], at: usize) -> Option<(SlotId, i64)> {
        match grammar.router(self.node.grammar, self.node.display)? {
            Router::Children(route, _, _, slots) => {
                let Ok(Route::Slot { slot, .. }) = route(&kids[at]) else { return None };
                if !slots.lists[slot.index()] {
                    return Some((slot, BatchRoutes::ONE_VALUE));
                }
                let before = self.counted.get_or_insert_with(|| Counted { slots: vec![Arrivals::default(); slots.lists.len()], children: 0 }).before(kids, at, route, slots)?;
                let hole = |kid: &Kid| matches!(route(kid), Ok(Route::Separator { slot: own, tagged: true }) if own == slot);
                let item = before.item(slots.elided[slot.index()] && kids.iter().any(hole))?;
                Some((slot, i64::from(item.0)))
            }
            Router::Envelope { .. } => (!kids[at].entry()).then_some((SlotId(0), BatchRoutes::ONE_VALUE)),
            Router::Interior(..) => None,
        }
    }
}

impl Counted {
    /// What the slot that stores the child at `at` among `kids` took before
    /// it, the children up to it counted on from the last child asked for,
    /// which comes before it.
    fn before(&mut self, kids: &[Kid], at: usize, route: ChildRoute, slots: &KindSlots) -> Option<Arrivals> {
        let mut last = None;
        for kid in &kids[self.children..=at] {
            last = route(kid).ok().and_then(|route| Arrivals::count(&mut self.slots, route, slots.elided));
        }
        self.children = at + 1;
        last.map(|(_, before)| before)
    }
}
