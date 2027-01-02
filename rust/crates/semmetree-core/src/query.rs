//! The native half of a node query: the `where` plan a query compiles to, and
//! the batch a descendant walk returns.

use std::collections::HashMap;

use crate::nodes::{Nodes, SlotContent};
use crate::read::{Elided, Kid, Route, Router};
use crate::slot::NodeCoordinate;
use crate::types::Span;

/// One batch of [`crate::engine::ParsedTree::descendants`]: the items found
/// ([`QueryItem`]), the path to resume after (`None` once the walk is done),
/// the walk's start as its own handle, so the next batch names it without
/// minting it again, and the route from the start to each item
/// ([`BatchRoutes`]).
#[derive(serde::Serialize)]
pub struct DescendantBatch {
    pub items: Vec<QueryItem>,
    pub resume: Option<Vec<crate::types::ChildPosition>>,
    pub origin: crate::types::TreeHandle,
    pub prefixes: Vec<i64>,
    pub routes: Vec<i64>,
}

/// One batch of a walk over several starts
/// ([`crate::engine::ParsedTree::descendants_of_each`]): what each
/// start gave, in the order of the starts, and where to go on. A start that
/// gave nothing is left out.
#[derive(serde::Serialize)]
pub struct StartsBatch<Item = QueryItem> {
    pub parts: Vec<StartHits<Item>>,
    pub resume: Option<StartsResume>,
}

impl<Item> StartsBatch<Item> {
    /// The batch of a walk over `starts`, each searched in turn by `search`:
    /// told the start, the path to resume after inside it, none where the
    /// start itself is still to be tested, and how many items are left, it
    /// answers what the start gave and where it stopped. `resume` is where
    /// the batch before stopped, and `limit` how many items this one takes.
    ///
    /// # Errors
    ///
    /// What `search` refuses.
    pub fn over<Start: Copy>(
        starts: &[Start],
        resume: Option<(u32, &[crate::types::ChildPosition])>,
        limit: u32,
        mut search: impl FnMut(Start, Option<&[crate::types::ChildPosition]>, u32) -> Result<(StartHits<Item>, Option<Vec<crate::types::ChildPosition>>), String>,
    ) -> Result<Self, String> {
        let mut parts = Vec::new();
        let mut left = limit;
        for (start, &from) in (0u32..).zip(starts).skip(resume.map_or(0, |(start, _)| start as usize)) {
            let inside = resume.filter(|&(stopped, _)| stopped == start).map(|(_, path)| path);
            let (hits, stopped) = search(from, inside, left)?;
            left = left.saturating_sub(crate::types::narrow(hits.items.len() + usize::from(hits.own)));
            if hits.own || !hits.items.is_empty() {
                parts.push(StartHits { start, ..hits });
            }
            if let Some(path) = stopped {
                return Ok(Self { parts, resume: Some(StartsResume { start, path }) });
            }
        }
        Ok(Self { parts, resume: None })
    }
}

/// What the start at `start` among a batch's starts gave: whether it is a hit
/// itself, and the items under it with the route from it to each
/// ([`BatchRoutes`]).
#[derive(serde::Serialize)]
pub struct StartHits<Item = QueryItem> {
    pub start: u32,
    pub own: bool,
    pub items: Vec<Item>,
    pub prefixes: Vec<i64>,
    pub routes: Vec<i64>,
}

/// Where a walk over several starts stopped: in the start at `start`, after
/// the node `path` leads to, which is the start itself when it is empty.
#[derive(serde::Serialize)]
pub struct StartsResume {
    pub start: u32,
    pub path: Vec<crate::types::ChildPosition>,
}

/// The routes from a walk's start to the items of one batch, their common
/// steps once.
///
/// `prefixes` holds four numbers for each step, first the entry of the step
/// before it, `START` for the walk's start. Over a parsed tree a step leads
/// from a node to one its slot stores: the kind the holder is stamped with,
/// the slot's number and the item, `ONE_VALUE` in a slot that holds one
/// value. Over records it leads to a record: the record's own address, and
/// the word and the item of the cell naming it in its holder.
///
/// `routes` holds one entry for each item, in order. Over a parsed tree it is
/// the item's own step; over records a record's node takes its own record's,
/// and a leaf the one of the record that holds it, whose cell its name
/// spells. An item no route leads to takes `NO_ROUTE`: a unit, which is no
/// node, or a node no slot stores.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct BatchRoutes {
    pub prefixes: Vec<i64>,
    pub routes: Vec<i64>,
}

impl BatchRoutes {
    /// The entry of the walk's start: no step from it.
    pub const START: i64 = -1;
    /// The entry of an item no route leads to.
    pub const NO_ROUTE: i64 = -2;
    /// The item of a step through a slot that holds one value.
    pub const ONE_VALUE: i64 = -1;

    #[cfg(feature = "arena")]
    pub(crate) fn with_capacity(items: usize) -> Self {
        Self { prefixes: Vec::with_capacity(items * 4), routes: Vec::with_capacity(items) }
    }

    /// Writes the step `[from, at, slot, item]` and answers its entry.
    pub(crate) fn step(&mut self, step: [i64; 4]) -> u32 {
        let entry = crate::types::narrow(self.prefixes.len() / 4);
        self.prefixes.extend(step);
        entry
    }
}

/// One element a walk found, as it crosses: the coordinate a read of its
/// parent hands out for a node, or, for a node its read stores as a unit
/// (`EngineGrammar::unit_id`), that unit's id as a bare number, as a slot read
/// stores it. A coordinate never carries a unit's id.
#[derive(serde::Serialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(untagged)]
pub enum QueryItem {
    Node(QueryCoordinate),
    Unit(crate::types::KindId),
}

/// A node a walk found, as it crosses: `{ $treeHandle, $end, $span, $type }`, its
/// `$type` stamped as every coordinate's is (`ReadCtx::stamped_kind`).
#[derive(serde::Serialize, Debug, Clone, Copy, PartialEq, Eq)]
pub struct QueryCoordinate {
    #[serde(rename = "$treeHandle")]
    pub handle: crate::types::TreeHandle,
    #[serde(rename = "$end")]
    pub end: crate::types::NodeIndex,
    #[serde(rename = "$span")]
    pub span: Span,
    #[serde(rename = "$type")]
    pub kind: crate::types::KindId,
}

impl From<NodeCoordinate> for QueryCoordinate {
    fn from(coord: NodeCoordinate) -> Self {
        QueryCoordinate { handle: coord.handle(), end: coord.end, span: coord.span, kind: coord.kind.unwrap_or_default() }
    }
}

/// A parsed node as a query names it: its own handle, as the line-gap query
/// spells it, or a parent's handle and a child's position under it.
#[derive(serde::Deserialize, Clone, Copy, Debug)]
#[serde(untagged)]
pub enum Address {
    Own { handle: crate::types::TreeHandle },
    Child { parent: crate::types::TreeHandle, index: crate::types::ChildPosition },
}

impl Address {
    /// A handle tagged with the tree the address names.
    #[must_use]
    pub fn tree_handle(&self) -> crate::types::TreeHandle {
        match *self {
            Address::Own { handle } => handle,
            Address::Child { parent, .. } => parent,
        }
    }
}

/// A node as a query names it where its records outlive its tree: by its
/// own name, or by a parent's name and a child's position under it.
#[derive(serde::Deserialize, Clone, Copy, Debug)]
#[serde(untagged)]
pub enum NamedAddress {
    Own(crate::types::NodeId),
    Child { parent: crate::types::NodeId, index: crate::types::ChildPosition },
}

impl NamedAddress {
    /// The name the address holds: the node's own, or its parent's.
    #[must_use]
    pub fn name(&self) -> crate::types::NodeId {
        match *self {
            NamedAddress::Own(name) | NamedAddress::Child { parent: name, .. } => name,
        }
    }
}

/// A `DescendantBatch` whose nodes are named past the call: each item's
/// coordinate and the walk's start by name (`NodeId`), with the route from
/// the start to each item (`BatchRoutes`). The walk of a later batch lists
/// the holders on its resume path again, so its routes come from the cells it
/// reads there, never from the path.
#[cfg(feature = "arena")]
#[derive(serde::Serialize)]
pub struct NamedBatch {
    pub items: Vec<NamedItem>,
    pub resume: Option<Vec<crate::types::ChildPosition>>,
    pub origin: crate::types::NodeId,
    pub prefixes: Vec<i64>,
    pub routes: Vec<i64>,
}

/// A `QueryItem` whose node is named past the call.
#[derive(serde::Serialize, Debug, Clone, Copy, PartialEq, Eq)]
#[serde(untagged)]
pub enum NamedItem {
    Record(NamedRecord),
    Leaf(NamedLeaf),
    Node(NamedCoordinate),
    Unit(crate::types::KindId),
}

/// A node a walk found that has a record of its own, as it crosses where its
/// records outlive its tree: `{ $node, $type }`. Its span is read from that
/// record, by the handle that asks for it.
#[derive(serde::Serialize, Debug, Clone, Copy, PartialEq, Eq)]
pub struct NamedRecord {
    #[serde(flatten)]
    pub name: crate::types::NodeId,
    #[serde(rename = "$type")]
    pub kind: crate::types::KindId,
}

/// A leaf a walk found whose holder's cell names a read's `TextRef`, as it
/// crosses where its records outlive its tree: `{ $node, $site, $textRef }`.
/// The `TextRef` gives its kind, its span and the source entry it slices.
#[derive(serde::Serialize, Debug, Clone, Copy, PartialEq, Eq)]
pub struct NamedLeaf {
    #[serde(flatten)]
    pub name: crate::types::NodeId,
    #[serde(rename = "$textRef")]
    pub text_ref: u32,
}

/// A node with no record of its own, as it crosses where its records outlive
/// its tree: `{ $node, $site?, $span, $type }`, `$site` the cell that names it.
#[derive(serde::Serialize, Debug, Clone, Copy, PartialEq, Eq)]
pub struct NamedCoordinate {
    #[serde(flatten)]
    pub name: crate::types::NodeId,
    #[serde(rename = "$span")]
    pub span: Span,
    #[serde(rename = "$type")]
    pub kind: crate::types::KindId,
}

/// A slot by its number in each kind that has it, keyed by the kind a
/// coordinate of the node carries (`ReadCtx::node_kind`). The number is the
/// one codegen stamps on the slot's field (`SlotId`), which `Route::Slot`
/// uses too. A node of a kind the map lacks holds nothing there.
#[derive(serde::Deserialize, Debug, Clone, Default)]
pub struct Slots {
    #[serde(deserialize_with = "numbered_by_kind")]
    pub slots: HashMap<crate::types::KindId, crate::types::SlotId, crate::heap::IndexState>,
}

/// A JSON object of slot numbers by kind id: its keys are the ids as text.
fn numbered_by_kind<'de, D: serde::Deserializer<'de>>(deserializer: D) -> Result<HashMap<crate::types::KindId, crate::types::SlotId, crate::heap::IndexState>, D::Error> {
    let by_text: HashMap<String, crate::types::SlotId> = serde::Deserialize::deserialize(deserializer)?;
    by_text
        .into_iter()
        .map(|(kind, slot)| kind.parse().map(|kind| (crate::types::KindId(kind), slot)).map_err(|_| serde::de::Error::custom(format!("kind id {kind:?} is not a number"))))
        .collect()
}

/// A `where` condition over a node's slots, each slot given by its numbers;
/// an `is` leaf may test the node itself (`"self": true`) instead.
#[derive(serde::Deserialize)]
#[serde(tag = "op", rename_all = "lowercase")]
pub enum PlanSpec {
    Eq {
        #[serde(flatten)]
        slots: Slots,
        text: String,
        #[serde(default)]
        at: Option<i64>,
    },
    Match {
        #[serde(flatten)]
        slots: Slots,
        pattern: String,
        #[serde(default)]
        at: Option<i64>,
    },
    Present {
        #[serde(flatten)]
        slots: Slots,
    },
    Absent {
        #[serde(flatten)]
        slots: Slots,
    },
    Count {
        #[serde(flatten)]
        slots: Slots,
        min: u64,
        #[serde(default)]
        below: Option<u64>,
    },
    Delimiter { delimiter: u8 },
    Is {
        #[serde(rename = "self", default)]
        own: Option<bool>,
        #[serde(flatten)]
        slots: Option<Slots>,
        types: Vec<crate::types::KindId>,
    },
    Child {
        #[serde(flatten)]
        slots: Slots,
        #[serde(default)]
        anchor: Option<Anchor>,
        #[serde(default)]
        at: Option<i64>,
        of: Box<PlanSpec>,
        #[serde(default)]
        same: Option<Box<SameText>>,
    },
    Not { of: Box<PlanSpec> },
    And { of: Vec<PlanSpec> },
    Or { of: Vec<PlanSpec> },
}

/// Two places that hold one value each, with the same text: `item` in a value
/// a child step tests, `node` in the node that holds the value. Each is the
/// slots that lead there.
#[derive(serde::Deserialize, Debug, Clone)]
pub struct SameText {
    pub item: Vec<Slots>,
    pub node: Vec<Slots>,
}

/// Which of the nodes and units a child step's slot holds it tests: the
/// first, the last, every one after the first, or the one value when the slot
/// holds exactly one.
#[derive(serde::Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Anchor {
    First,
    Last,
    Only,
    Rest,
}

/// A [`PlanSpec`] with its patterns compiled.
pub enum Plan {
    Eq { slots: Slots, text: String, at: Option<i64> },
    Match { slots: Slots, pattern: regex::bytes::Regex, at: Option<i64> },
    Present { slots: Slots },
    Absent { slots: Slots },
    Count { slots: Slots, min: u64, below: Option<u64> },
    Delimiter(crate::types::Delimiter),
    Is { subject: Subject, types: Vec<crate::types::KindId> },
    Child { slots: Slots, anchor: Option<Anchor>, at: Option<i64>, of: Box<Plan>, same: Option<Box<SameText>> },
    Not(Box<Plan>),
    And(Vec<Plan>),
    Or(Vec<Plan>),
}

/// What an `is` leaf tests the kinds of: the values a slot holds, or the
/// node itself.
pub enum Subject {
    Slots(Slots),
    Own,
}

/// What a plan reads a node with: the source, the kind a coordinate of a
/// node carries (`ReadCtx::stamped_kind`), how a node's kind finds its
/// slots (`ReadNode::router`), the delimiter flags the read stamps on a
/// list (`ReadNode::delimiter`), and the text of a unit that holds no bytes
/// of the source, which is its kind's.
pub struct QueryCtx<'a> {
    pub source: &'a [u8],
    pub stamp: &'a dyn Fn(&Kid) -> crate::types::KindId,
    pub router: &'a dyn Fn(&Kid) -> Option<Router>,
    pub delimiter: &'a dyn Fn(&mut dyn Nodes<'_>, &Kid) -> Option<crate::types::Delimiter>,
    pub unit_text: &'a dyn Fn(crate::types::KindId) -> Option<Vec<u8>>,
}

/// One value a slot holds: its text, and the node that spells it, by its
/// descendant index and kind, unless it is a group of a token's text. A hole
/// of a list is a value with neither. The
/// kind is the id the slot's read stores for a node it stores as a unit
/// (`Router`), and the node's stamped kind otherwise.
struct Hit<'s> {
    node: Option<(crate::types::NodeIndex, crate::types::KindId)>,
    text: Option<&'s [u8]>,
}

impl Hit<'_> {
    const HOLE: Self = Hit { node: None, text: None };
}

impl Plan {
    /// Compile a recorded plan. A pattern with no native equal (a
    /// back-reference, a look-around) is refused, never matched differently.
    pub fn compile(spec: PlanSpec) -> Result<Plan, String> {
        Ok(match spec {
            PlanSpec::Eq { slots, text, at } => Plan::Eq { slots, text, at },
            PlanSpec::Match { slots, pattern, at } => Plan::Match {
                slots,
                pattern: crate::pattern::compile(&pattern)?,
                at,
            },
            PlanSpec::Present { slots } => Plan::Present { slots },
            PlanSpec::Absent { slots } => Plan::Absent { slots },
            PlanSpec::Count { slots, min, below } => Plan::Count { slots, min, below },
            PlanSpec::Delimiter { delimiter } => Plan::Delimiter(crate::types::Delimiter(delimiter)),
            PlanSpec::Is { own, slots, types } => Plan::Is {
                subject: match (own, slots) {
                    (None, Some(slots)) => Subject::Slots(slots),
                    (Some(true), None) => Subject::Own,
                    _ => return Err("an is leaf tests a slot's values or, with `self: true`, the node itself".to_string()),
                },
                types,
            },
            PlanSpec::Child { slots, anchor, at, of, same } => Plan::Child { slots, anchor, at, of: Box::new(Plan::compile(*of)?), same },
            PlanSpec::Not { of } => Plan::Not(Box::new(Plan::compile(*of)?)),
            PlanSpec::And { of } => Plan::And(of.into_iter().map(Plan::compile).collect::<Result<_, _>>()?),
            PlanSpec::Or { of } => Plan::Or(of.into_iter().map(Plan::compile).collect::<Result<_, _>>()?),
        })
    }

    /// Whether the node `at`, found through `nodes` and read as `kind`,
    /// satisfies the condition: a comparison holds when some value its slot
    /// holds, or the one at its place `at` (`hit_at`), has the text or matches, a presence leaf when the slot holds a
    /// value, an absence leaf when the node's slot was read and holds none
    /// (`slot_hits`), a count leaf when it holds at least `min` values and fewer than `below`, a delimiter
    /// leaf when the read stamps one of its delimiters on the node, an `is`
    /// leaf when a node or unit the slot holds (or the node itself) has one of
    /// the types, and a child step when its condition holds on one of the
    /// slot's nodes and units its place and anchor keep, and the two places it
    /// compares, if it does, have the same text (`SameText`). A hole of a list keeps
    /// its place among them, on which no condition holds; an anchor skips it. The kind of a node its
    /// holder's read stores as a unit is that unit's id, which its coordinate
    /// doesn't carry.
    pub fn holds(&self, nodes: &mut dyn Nodes<'_>, at: &Kid, kind: crate::types::KindId, ctx: &QueryCtx<'_>) -> bool {
        match self {
            Plan::Eq { slots, text, at: place } => hit_at(nodes, at, ctx, slots, *place, |hit| hit.text == Some(text.as_bytes())),
            Plan::Match { slots, pattern, at: place } => hit_at(nodes, at, ctx, slots, *place, |hit| hit.text.is_some_and(|text| pattern.is_match(text))),
            Plan::Present { slots } => any_hit(nodes, at, ctx, slots, |_| true),
            Plan::Absent { slots } => {
                let mut empty = true;
                slot_hits(nodes, at, ctx, slots, &mut |_| empty = false) && empty
            }
            Plan::Count { slots, min, below } => hits_held(nodes, at, ctx, slots).is_some_and(|held| held >= *min && below.is_none_or(|below| held < below)),
            Plan::Delimiter(delimiter) => (ctx.delimiter)(nodes, at).is_some_and(|stamped| stamped.has(*delimiter)),
            Plan::Is { subject: Subject::Slots(slots), types } => any_hit(nodes, at, ctx, slots, |hit| hit.node.is_some_and(|(_, kind)| types.contains(&kind))),
            Plan::Is { subject: Subject::Own, types } => types.contains(&kind),
            Plan::Child { slots, anchor, at: place, of, same } => {
                let mut held = Vec::new();
                let mut take = |hit: Hit<'_>| {
                    if hit.node.is_some() || (hit.text.is_none() && anchor.is_none()) {
                        held.push(hit.node);
                    }
                };
                if !slot_hits(nodes, at, ctx, slots, &mut take) {
                    return false;
                }
                let held = match place {
                    None => &held[..],
                    Some(place) => place_in(held.len() as u64, *place).and_then(|place| held.get(usize::try_from(place).ok()?..)?.get(..1)).unwrap_or_default(),
                };
                let tested = match anchor {
                    None => held,
                    Some(Anchor::First) => &held[..held.len().min(1)],
                    Some(Anchor::Last) => &held[held.len().saturating_sub(1)..],
                    Some(Anchor::Rest) => &held[held.len().min(1)..],
                    Some(Anchor::Only) if held.len() == 1 => held,
                    Some(Anchor::Only) => &[],
                };
                let found = tested.iter().flatten().any(|&(index, kind)| {
                    let held = nodes.kid(index);
                    of.holds(nodes, &held, kind, ctx) && same.as_ref().is_none_or(|same| same.agrees(nodes, &held, at, ctx))
                });
                found
            }
            Plan::Not(of) => !of.holds(nodes, at, kind, ctx),
            Plan::And(of) => of.iter().all(|p| p.holds(nodes, at, kind, ctx)),
            Plan::Or(of) => of.iter().any(|p| p.holds(nodes, at, kind, ctx)),
        }
    }
}

impl SameText {
    /// Whether the value `item` and its holder `node` each hold one value at
    /// their place, with the same text.
    fn agrees(&self, nodes: &mut dyn Nodes<'_>, item: &Kid, node: &Kid, ctx: &QueryCtx<'_>) -> bool {
        let [mut of_item, mut of_node] = [Vec::new(), Vec::new()];
        texts_at(nodes, item, ctx, &self.item, &mut of_item);
        texts_at(nodes, node, ctx, &self.node, &mut of_node);
        matches!((&of_item[..], &of_node[..]), ([a], [b]) if a == b)
    }
}

/// Collects the texts of the values `steps` lead to from the node `at`. A
/// slot that was not read leads to none (`slot_hits`).
fn texts_at(nodes: &mut dyn Nodes<'_>, at: &Kid, ctx: &QueryCtx<'_>, steps: &[Slots], texts: &mut Vec<Vec<u8>>) {
    let Some((step, rest)) = steps.split_first() else { return };
    let mut spelled = Vec::new();
    let mut held = Vec::new();
    let read = slot_hits(nodes, at, ctx, step, &mut |hit| {
        if rest.is_empty() {
            spelled.extend(hit.text.map(<[u8]>::to_vec));
        } else {
            held.extend(hit.node);
        }
    });
    if !read {
        return;
    }
    texts.append(&mut spelled);
    for (index, _) in held {
        let held = nodes.kid(index);
        texts_at(nodes, &held, ctx, rest, texts);
    }
}

/// Whether some value the slot holds on the node `at` passes `test`, and the
/// node's slot was read at all (`slot_hits`).
fn any_hit(nodes: &mut dyn Nodes<'_>, at: &Kid, ctx: &QueryCtx<'_>, slots: &Slots, mut test: impl FnMut(&Hit<'_>) -> bool) -> bool {
    let mut found = false;
    slot_hits(nodes, at, ctx, slots, &mut |hit| found |= test(&hit)) && found
}

/// How many values the slot holds on the node `at`; `None` where the slot
/// was not read (`slot_hits`).
fn hits_held(nodes: &mut dyn Nodes<'_>, at: &Kid, ctx: &QueryCtx<'_>, slots: &Slots) -> Option<u64> {
    let mut held = 0;
    slot_hits(nodes, at, ctx, slots, &mut |_| held += 1).then_some(held)
}

/// The index `place` names among `held` values, counted from the end when
/// negative; `None` before the first.
fn place_in(held: u64, place: i64) -> Option<u64> {
    u64::try_from(place).ok().or_else(|| held.checked_sub(place.unsigned_abs()))
}

/// `any_hit` over the one value at `place`, counted from the end when
/// negative, and over every value without one. A place past either end holds
/// no value.
fn hit_at(nodes: &mut dyn Nodes<'_>, at: &Kid, ctx: &QueryCtx<'_>, slots: &Slots, place: Option<i64>, mut test: impl FnMut(&Hit<'_>) -> bool) -> bool {
    let Some(place) = place else { return any_hit(nodes, at, ctx, slots, test) };
    let held = if place < 0 { hits_held(nodes, at, ctx, slots).unwrap_or(0) } else { 0 };
    let place = place_in(held, place);
    let Some(place) = place else { return false };
    let mut index = 0;
    any_hit(nodes, at, ctx, slots, |hit| {
        let named = index == place;
        index += 1;
        named && test(hit)
    })
}

/// Visit each value the slot holds on the node `at`, found through `nodes`:
/// as the node's record holds it, where `nodes` reads records
/// (`Nodes::slot_values`), a unit's text being its kind's; else as the
/// node's read finds it in its children (`Router`). `false` when the slot
/// is unavailable: the node's kind has no number for it, or none of its own
/// slots has that number, the record is an opaque token, or the node's
/// children don't read, so the query and the read agree.
fn slot_hits(nodes: &mut dyn Nodes<'_>, at: &Kid, ctx: &QueryCtx<'_>, slots: &Slots, visit: &mut dyn for<'h> FnMut(Hit<'h>)) -> bool {
    let Some(&slot) = slots.slots.get(&(ctx.stamp)(at)) else { return false };
    let text = |kid: &Kid| ctx.source.get(kid.span().range()).unwrap_or_default();
    let decoded = nodes.slot_values(at, slot, &mut |value| match value {
        SlotContent::Node { kid, kind, unit } => {
            let held = if unit { (ctx.unit_text)(kind) } else { None };
            visit(Hit { node: Some((kid.index, kind)), text: Some(held.as_deref().unwrap_or_else(|| text(&kid))) });
        }
        SlotContent::Text(text) => visit(Hit { node: None, text: Some(text) }),
        SlotContent::Hole => visit(Hit::HOLE),
    });
    if let Some(available) = decoded {
        return available;
    }
    let Some(router) = (ctx.router)(at) else { return false };
    match router {
        Router::Children(route, unit, _, kind_slots) => {
            if slot.index() >= kind_slots.presences.len() {
                return false;
            }
            let mut visit_item = |nodes: &mut dyn Nodes<'_>, item: Option<&Kid>| {
                let Some(child) = item else { return visit(Hit::HOLE) };
                let kind = unit(slot, nodes, child).unwrap_or_else(|| (ctx.stamp)(child));
                let held = own_text(nodes, child, kind, ctx);
                visit(Hit { node: Some((child.index, kind)), text: Some(held.as_deref().unwrap_or_else(|| text(child))) });
            };
            let kids = nodes.kids(at.index);
            let mut routed = true;
            let mut elided = kind_slots.elided[slot.index()].then(Elided::default);
            for child in kids.iter() {
                match (route(child), &mut elided) {
                    (Ok(Route::Slot { slot: taken, .. }), None) if taken == slot => visit_item(nodes, Some(child)),
                    (Ok(Route::Slot { slot: taken, .. }), Some(list)) if taken == slot => list.push(child),
                    (Ok(Route::Separator { slot: between, tagged }), Some(list)) if between == slot => list.separator(tagged),
                    (Ok(_), _) => {}
                    (Err(_), _) => routed = false,
                }
            }
            for item in elided.map(Elided::positions).into_iter().flatten() {
                visit_item(nodes, item);
            }
            routed
        }
        Router::Interior(interior, captures) => {
            let Some(capture) = captures.get(slot.index()) else { return false };
            let Some(groups) = interior.captures(text(at)) else { return false };
            if let Some(group) = groups.name(capture) {
                visit(Hit { node: None, text: Some(group.text().as_bytes()) });
            }
            true
        }
        Router::Envelope { unit, .. } => {
            if slot != crate::types::SlotId(0) {
                return false;
            }
            let Some(child) = nodes.kids(at.index).iter().find(|child| !child.entry()).copied() else { return false };
            let kind = unit(nodes, &child).unwrap_or_else(|| (ctx.stamp)(&child));
            let held = own_text(nodes, &child, kind, ctx);
            visit(Hit { node: Some((child.index, kind)), text: Some(held.as_deref().unwrap_or_else(|| text(&child))) });
            true
        }
    }
}

/// The own text of the kind `kind`, where the source's bytes are not it: a
/// node `kid` of a tree with an empty span, as a word of no width
/// (typescript's automatic semicolon) or one the parser added to broken code
/// (`MISSING`) is, a word of blank space, which has as many line breaks as
/// the source gives it (go's `line_break`), and a word with an `ERROR` between
/// its tokens. None for any other node, whose text is its bytes, and for a
/// kind with no text of its own. A record's unit has this text always. A
/// tree with no error in it answers from its root's facts.
fn own_text(nodes: &mut dyn Nodes<'_>, kid: &Kid, kind: crate::types::KindId, ctx: &QueryCtx<'_>) -> Option<Vec<u8>> {
    let spelled = kid.start != kid.end && !ctx.source[kid.start as usize].is_ascii_whitespace() && !(nodes.holds_error(crate::types::NodeIndex::ROOT) && nodes.holds_error(kid.index));
    if spelled {
        return None;
    }
    (ctx.unit_text)(kind)
}

/// Visits each value the slot holds on the node `at`, found through
/// `nodes`, as `slot_hits` visits them: the node that spells it, by its
/// descendant index and kind, none for a group of a token's text, and its
/// bytes, a hole of a list having neither. `false` where `slot_hits` answers that the node holds nothing
/// there.
#[cfg(any(test, feature = "read-counts"))]
#[must_use]
pub fn slot_values(nodes: &mut dyn Nodes<'_>, at: &Kid, ctx: &QueryCtx<'_>, slots: &Slots, visit: &mut impl FnMut(Option<(crate::types::NodeIndex, crate::types::KindId)>, Option<&[u8]>)) -> bool {
    slot_hits(nodes, at, ctx, slots, &mut |hit| visit(hit.node, hit.text))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::read::{Interior, ReadError};
    use crate::tree_sitter;
    use crate::types::KindId;
    use std::sync::OnceLock;

    fn language() -> &'static tree_sitter::Language {
        static LANGUAGE: OnceLock<tree_sitter::Language> = OnceLock::new();
        LANGUAGE.get_or_init(|| tree_sitter_rust::LANGUAGE.into())
    }

    enum Sel {
        Field(&'static str),
        Kind(&'static str),
    }

    /// Each test kind's slots in number order, and whether a named child
    /// none of them takes is a child the read cannot route.
    const TABLES: &[(&str, &[Sel], bool)] = &[
        ("function_item", &[Sel::Field("name"), Sel::Field("parameters"), Sel::Kind("function_modifiers")], false),
        ("parameters", &[Sel::Kind("parameter"), Sel::Kind("self_parameter")], false),
        ("parameter", &[Sel::Field("pattern"), Sel::Field("type")], false),
        ("function_modifiers", &[Sel::Kind("async"), Sel::Kind("const")], false),
        ("source_file", &[Sel::Kind("function_item")], true),
    ];

    fn route<const T: usize>(child: &Kid) -> Result<Route, ReadError> {
        if child.entry() {
            return Ok(Route::Trivia);
        }
        let (_, slots, strict) = TABLES[T];
        let kind = crate::read::kind_name(language(), child.grammar).unwrap_or("");
        let field = child.field.and_then(|field| crate::read::field_name(language(), field));
        let slot = slots.iter().position(|sel| match sel {
            Sel::Field(name) => field == Some(*name),
            Sel::Kind(name) => field.is_none() && kind == *name,
        });
        match slot {
            Some(slot) => Ok(Route::Slot { slot: crate::types::SlotId(u16::try_from(slot).expect("a test kind has few slots")), scalar: false }),
            None if strict && child.named => Err(ReadError::Unrouted { kind: KindId(0), child: child.grammar, index: child.index }),
            None => Ok(Route::Layout),
        }
    }

    const ROUTES: [crate::read::ChildRoute; 5] = [route::<0>, route::<1>, route::<2>, route::<3>, route::<4>];

    /// A parameter's type slot stores a primitive type as a unit, the `u8`
    /// token's id, as an enum kind's read stores its member.
    fn unit<const T: usize>(slot: crate::types::SlotId, _nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<KindId> {
        (TABLES[T].0 == "parameter" && slot == crate::types::SlotId(1) && crate::read::kind_name(language(), at.display) == Some("primitive_type")).then(member)
    }

    fn member() -> KindId {
        crate::read::kind_named(language(), "u8", false)
    }

    const UNITS: [crate::read::SlotUnit; 5] = [unit::<0>, unit::<1>, unit::<2>, unit::<3>, unit::<4>];

    /// The slots of a test kind: none is a flag or an elided list, so all it tells is their number.
    const fn slots_of<const T: usize>() -> crate::read::KindSlots {
        const UNFLAGGED: &[Option<crate::read::Presence>] = &[None, None, None];
        const UNELIDED: &[bool] = &[false, false, false];
        crate::read::KindSlots { keys: &[], lists: &[], elided: UNELIDED.split_at(TABLES[T].1.len()).0, presences: UNFLAGGED.split_at(TABLES[T].1.len()).0 }
    }

    static SLOTS: [crate::read::KindSlots; 5] = [slots_of::<0>(), slots_of::<1>(), slots_of::<2>(), slots_of::<3>(), slots_of::<4>()];

    static INTEGER: Interior = Interior::new("^(?<digits>[0-9]+)(?<suffix>u8|i32)?$");
    static STRING: Interior = Interior::new("^\"(?<content>.*)\"$");

    fn router(at: &Kid) -> Option<Router> {
        match crate::read::kind_name(language(), at.display).unwrap_or("") {
            "integer_literal" => Some(Router::Interior(&INTEGER, &["digits", "suffix"])),
            "string_literal" => Some(Router::Interior(&STRING, &["content"])),
            "match_pattern" => Some(Router::Envelope { unit: |_, _| None, inner: |_, _| None }),
            kind => TABLES.iter().position(|(name, ..)| *name == kind).map(|t| Router::Children(ROUTES[t], UNITS[t], |_, _| None, &SLOTS[t])),
        }
    }

    fn id(kind: &str) -> KindId {
        crate::read::kind_named(language(), kind, true)
    }

    /// `slots` JSON for slot `n` of each kind.
    fn slots(of: &[(&str, u16)]) -> String {
        let pairs: Vec<String> = of.iter().map(|(kind, n)| format!(r#""{}":{n}"#, id(kind))).collect();
        format!(r#""slots":{{{}}}"#, pairs.join(","))
    }

    fn plan(json: &str) -> Plan {
        Plan::compile(serde_json::from_str(json).unwrap()).unwrap()
    }

    /// Whether `plan` holds on each node of `kind`, in pre-order.
    fn eval(plan: &Plan, source: &str, kind: &str) -> Vec<bool> {
        let mut parser = tree_sitter::Parser::new();
        parser.set_language(language()).unwrap();
        let tree = parser.parse(source, None).unwrap();
        let stamp = |at: &Kid| at.display;
        let ctx = QueryCtx { source: source.as_bytes(), stamp: &stamp, router: &router, delimiter: &|_, _| None, unit_text: &|_| None };
        let work = crate::layout::LayoutWorkCounter::default();
        let mut nodes = crate::nodes::TreeNodes::new(&tree, source.as_bytes(), &work);
        let mut out = Vec::new();
        for index in (0..crate::read::descendant_count(&tree.root_node())).map(crate::types::NodeIndex::new) {
            let at = nodes.kid(index);
            if crate::read::kind_name(language(), at.display) == Some(kind) {
                out.push(plan.holds(&mut nodes, &at, stamp(&at), &ctx));
            }
        }
        out
    }

    #[test]
    fn a_presence_leaf_holds_when_the_slot_holds_a_value() {
        let source = "async fn a() {}\nfn b() {}\nconst fn c() {}\n";
        let modifiers = format!(r#"{{"op":"child",{},"of":{{"op":"present",{}}}}}"#, slots(&[("function_item", 2)]), slots(&[("function_modifiers", 0)]));
        assert_eq!(eval(&plan(&modifiers), source, "function_item"), [true, false, false]);
        let absent = Plan::Not(Box::new(plan(&modifiers)));
        assert_eq!(eval(&absent, source, "function_item"), [false, true, true]);
    }

    #[test]
    fn an_absence_leaf_holds_when_the_node_has_the_slot_and_the_slot_holds_nothing() {
        let absent = |of: (&str, u16)| plan(&format!(r#"{{"op":"absent",{}}}"#, slots(&[of])));
        let source = "async fn a() {}\nfn b() {}\n";
        assert_eq!(eval(&absent(("function_item", 2)), source, "function_item"), [false, true]);
        assert_eq!(eval(&absent(("parameters", 0)), source, "function_item"), [false, false], "the plan numbers no slot of a function");
        assert_eq!(eval(&absent(("function_item", 3)), source, "function_item"), [false, false], "a function has no slot of that number");
        let negated = Plan::Not(Box::new(absent(("parameters", 0))));
        assert_eq!(eval(&negated, source, "function_item"), [true, true]);
        assert_eq!(eval(&absent(("source_file", 0)), "struct A;\n", "source_file"), [false], "the struct is a child the read cannot route");
        assert_eq!(eval(&absent(("integer_literal", 1)), "const A: u8 = 1u8;\nconst B: i32 = 2;\n", "integer_literal"), [false, true]);
        assert_eq!(eval(&absent(("match_pattern", 1)), "fn f() { match a { b => c } }\n", "match_pattern"), [false], "an envelope has one slot");
    }

    #[test]
    fn a_comparison_at_a_place_reads_that_value_alone() {
        let source = "fn a() {}\nfn b(x: u8) {}\nfn c(x: u8, y: u8) {}\n";
        let at = |place: i64, text: &str| {
            let eq = plan(&format!(r#"{{"op":"eq","at":{place},"text":"{text}",{}}}"#, slots(&[("parameters", 0)])));
            let matches = plan(&format!(r#"{{"op":"match","at":{place},"pattern":"^{text}$",{}}}"#, slots(&[("parameters", 0)])));
            let held = eval(&eq, source, "parameters");
            assert_eq!(held, eval(&matches, source, "parameters"));
            held
        };
        assert_eq!(at(0, "x: u8"), [false, true, true]);
        assert_eq!(at(1, "x: u8"), [false, false, false]);
        assert_eq!(at(1, "y: u8"), [false, false, true]);
        assert_eq!(at(-1, "x: u8"), [false, true, false]);
        assert_eq!(at(-2, "x: u8"), [false, false, true]);
        assert_eq!(at(-3, "x: u8"), [false, false, false]);
        assert_eq!(at(i64::MIN, "x: u8"), [false, false, false]);
    }

    #[test]
    fn a_count_leaf_holds_from_its_minimum_and_below_its_bound() {
        let source = "fn a() {}\nfn b(x: u8) {}\nfn c(x: u8, y: u8) {}\n";
        let count = |bounds: &str, of: (&str, u16)| eval(&plan(&format!(r#"{{"op":"count",{bounds},{}}}"#, slots(&[of]))), source, "parameters");
        assert_eq!(count(r#""min":1"#, ("parameters", 0)), [false, true, true]);
        assert_eq!(count(r#""min":1,"below":2"#, ("parameters", 0)), [false, true, false]);
        assert_eq!(count(r#""min":0,"below":1"#, ("parameters", 0)), [true, false, false]);
        assert_eq!(count(r#""min":0,"below":0"#, ("parameters", 0)), [false, false, false]);
        assert_eq!(count(r#""min":0,"below":9"#, ("function_item", 0)), [false, false, false], "parameters have no slot of that kind");
    }

    #[test]
    fn a_child_step_nests_and_skips_trivia() {
        let source = "fn a(x: u8) {}\nfn b(/* c */ y: i32) {}\n";
        let u8_param = format!(
            r#"{{"op":"child",{},"of":{{"op":"child",{},"of":{{"op":"eq",{},"text":"u8"}}}}}}"#,
            slots(&[("function_item", 1)]),
            slots(&[("parameters", 0)]),
            slots(&[("parameter", 1)])
        );
        assert_eq!(eval(&plan(&u8_param), source, "function_item"), [true, false]);
        let one_param = format!(r#"{{"op":"child",{},"anchor":"only","of":{{"op":"and","of":[]}}}}"#, slots(&[("parameters", 0)]));
        assert_eq!(eval(&plan(&one_param), source, "parameters"), [true, true], "the comment before the parameter is not counted");
    }

    #[test]
    fn a_child_step_compares_a_text_in_the_value_with_one_in_its_holder() {
        let source = "fn a(a: u8) {}\nfn b(a: u8, b: u8) {}\nfn c(a: u8) {}\nfn d() {}\n";
        let step = |of: &[(&str, u16)]| format!("{{{}}}", slots(of));
        let named = |item: &str, node: &str| format!(r#"{{"op":"child",{},"of":{{"op":"and","of":[]}},"same":{{"item":{item},"node":{node}}}}}"#, slots(&[("function_item", 1)]));
        let [name, type_, parameter] = [("function_item", 0), ("parameter", 1), ("parameter", 0)].map(|at| step(&[at]));
        let parameters = step(&[("parameters", 0)]);
        assert_eq!(eval(&plan(&named(&format!("[{parameters},{parameter}]"), &format!("[{name}]"))), source, "function_item"), [true, false, false, false], "two parameters are two texts, and none is no text");
        assert_eq!(eval(&plan(&named(&format!("[{parameters},{type_}]"), &format!("[{name}]"))), source, "function_item"), [false; 4]);
        let absent = step(&[("function_item", 7)]);
        assert_eq!(eval(&plan(&named(&format!("[{parameters},{parameter}]"), &format!("[{absent}]"))), source, "function_item"), [false; 4], "a slot the kind lacks holds no text");
        assert_eq!(eval(&plan(&named("[]", "[]")), source, "function_item"), [false; 4]);
    }

    #[test]
    fn an_is_leaf_tests_the_stamped_kind_of_a_node_the_slot_holds() {
        let source = "fn a() {}\nfn b(&self) {}\n";
        let receiver = format!(
            r#"{{"op":"child",{},"of":{{"op":"is","types":[{}],{}}}}}"#,
            slots(&[("function_item", 1)]),
            id("self_parameter"),
            slots(&[("parameters", 1)])
        );
        assert_eq!(eval(&plan(&receiver), source, "function_item"), [false, true]);
        let named = format!(r#"{{"op":"is","types":[{}],{}}}"#, id("identifier"), slots(&[("function_item", 0)]));
        assert_eq!(eval(&plan(&named), source, "function_item"), [true, true]);
    }

    #[test]
    fn a_child_step_tests_a_unit_as_the_id_the_read_stores_for_it() {
        let typed = |own: KindId| {
            let of = format!(r#"{{"op":"is","self":true,"types":[{own}]}}"#);
            plan(&format!(r#"{{"op":"child",{},"of":{of}}}"#, slots(&[("parameter", 1)])))
        };
        let source = "fn f(a: u8, b: T) {}";
        assert_eq!(eval(&typed(member()), source, "parameter"), [true, false]);
        assert_eq!(eval(&typed(id("primitive_type")), source, "parameter"), [false, false], "the parser's kind for a unit is not the id the read stores");
        assert_eq!(eval(&typed(id("type_identifier")), source, "parameter"), [false, true]);
    }

    #[test]
    fn an_is_leaf_tests_the_id_the_read_stores_for_a_unit() {
        let source = "fn a(x: u8, y: String) {}\n";
        let typed = |kind: KindId| plan(&format!(r#"{{"op":"is","types":[{kind}],{}}}"#, slots(&[("parameter", 1)])));
        assert_eq!(eval(&typed(member()), source, "parameter"), [true, false]);
        assert_eq!(eval(&typed(id("primitive_type")), source, "parameter"), [false, false], "the read stores the member, not its enum kind");
        assert_eq!(eval(&typed(id("type_identifier")), source, "parameter"), [false, true], "a slot that stores no unit keeps the stamped kind");
    }

    #[test]
    fn an_is_leaf_on_the_node_itself_tests_its_stamped_kind() {
        let source = "fn a(x: u8) {}\n";
        let own = |kind: &str| plan(&format!(r#"{{"op":"is","self":true,"types":[{}]}}"#, id(kind)));
        assert_eq!(eval(&own("parameter"), source, "parameter"), [true]);
        assert_eq!(eval(&own("identifier"), source, "parameter"), [false]);
        let guarded = |kind: &str| {
            plan(&format!(
                r#"{{"op":"child",{},"of":{{"op":"and","of":[{{"op":"is","self":true,"types":[{}]}},{{"op":"not","of":{{"op":"eq",{},"text":"i32"}}}}]}}}}"#,
                slots(&[("function_item", 1)]),
                id(kind),
                slots(&[("parameter", 1)])
            ))
        };
        assert_eq!(eval(&guarded("parameters"), source, "function_item"), [true], "the guard admits the child's own kind");
        assert_eq!(eval(&guarded("parameter"), source, "function_item"), [false], "a negation under the guard reads no other kind");
    }

    #[test]
    fn an_is_leaf_on_the_node_itself_is_refused_with_slots_or_without_self() {
        let both = format!(r#"{{"op":"is","self":true,"types":[1],{}}}"#, slots(&[("parameter", 1)]));
        assert!(serde_json::from_str::<PlanSpec>(&both).map_err(|e| e.to_string()).and_then(Plan::compile).is_err());
        assert!(serde_json::from_str::<PlanSpec>(r#"{"op":"is","self":false,"types":[1]}"#).map_err(|e| e.to_string()).and_then(Plan::compile).is_err());
    }

    #[test]
    fn an_anchor_narrows_the_nodes_the_slot_holds_first() {
        let source = "fn one(a: u8) {}\nfn two(a: u8, b: i32) {}\n";
        let typed = |anchor: &str, text: &str| {
            plan(&format!(
                r#"{{"op":"child",{},"anchor":"{anchor}","of":{{"op":"eq",{},"text":"{text}"}}}}"#,
                slots(&[("parameters", 0)]),
                slots(&[("parameter", 1)])
            ))
        };
        assert_eq!(eval(&typed("only", "u8"), source, "parameters"), [true, false], "only fails on two nodes");
        assert_eq!(eval(&typed("first", "u8"), source, "parameters"), [true, true]);
        assert_eq!(eval(&typed("first", "i32"), source, "parameters"), [false, false]);
        assert_eq!(eval(&typed("last", "i32"), source, "parameters"), [false, true]);
    }

    #[test]
    fn a_rest_anchor_skips_the_first_node_the_slot_holds() {
        let source = "fn none() {}\nfn one(a: u8) {}\nfn two(a: u8, b: i32) {}\nfn three(a: u8, b: i32, c: f32) {}\n";
        let rest = |of: &str| plan(&format!(r#"{{"op":"child",{},"anchor":"rest","of":{of}}}"#, slots(&[("parameters", 0)])));
        let typed = |text: &str| rest(&format!(r#"{{"op":"eq",{},"text":"{text}"}}"#, slots(&[("parameter", 1)])));
        assert_eq!(eval(&rest(r#"{"op":"and","of":[]}"#), source, "parameters"), [false, false, true, true], "it reaches nothing past no node or one");
        assert_eq!(eval(&typed("u8"), source, "parameters"), [false; 4], "a first node that matches is not tested");
        assert_eq!(eval(&typed("i32"), source, "parameters"), [false, false, true, true]);
        assert_eq!(eval(&typed("f32"), source, "parameters"), [false, false, false, true], "every node past the first is tested");
    }

    #[test]
    fn a_node_holds_nothing_where_its_kind_has_no_number_or_a_child_does_not_route() {
        let source = "fn a() {}\nstruct S;\n";
        let unnumbered = format!(r#"{{"op":"present",{}}}"#, slots(&[("parameters", 0)]));
        assert_eq!(eval(&plan(&unnumbered), source, "function_item"), [false]);
        let items = format!(r#"{{"op":"present",{}}}"#, slots(&[("source_file", 0)]));
        assert_eq!(eval(&plan(&items), source, "source_file"), [false], "the struct is a child the read cannot route");
        assert_eq!(eval(&plan(&items), "fn a() {}\n", "source_file"), [true]);
    }

    #[test]
    fn an_interior_slot_is_the_group_its_read_captures() {
        let source = "const A: u8 = 1u8;\nconst B: i32 = 2;\n";
        let suffix = |text: &str| plan(&format!(r#"{{"op":"eq",{},"text":"{text}"}}"#, slots(&[("integer_literal", 1)])));
        assert_eq!(eval(&suffix("u8"), source, "integer_literal"), [true, false]);
        let unsuffixed = Plan::Not(Box::new(plan(&format!(r#"{{"op":"present",{}}}"#, slots(&[("integer_literal", 1)])))));
        assert_eq!(eval(&unsuffixed, source, "integer_literal"), [false, true]);
        let digits = plan(&format!(r#"{{"op":"match",{},"pattern":"^2$"}}"#, slots(&[("integer_literal", 0)])));
        assert_eq!(eval(&digits, source, "integer_literal"), [false, true]);
    }

    #[test]
    fn a_pattern_and_an_interior_read_non_ascii_text_by_its_characters_at_its_byte_offsets() {
        let source = "fn \u{e9}() {}\nfn \u{540d}\u{524d}() {}\nconst S: &str = \"\u{e9}\u{1f389}\";\nconst T: &str = \"ab\";\n";
        let one = plan(&format!(r#"{{"op":"match",{},"pattern":"^.$"}}"#, slots(&[("function_item", 0)])));
        assert_eq!(eval(&one, source, "function_item"), [true, false], "`.` takes a character, not a byte");
        let named = plan(&format!(r#"{{"op":"eq",{},"text":"名前"}}"#, slots(&[("function_item", 0)])));
        assert_eq!(eval(&named, source, "function_item"), [false, true]);
        let emoji = plan(&format!(r#"{{"op":"match",{},"pattern":"^é.$"}}"#, slots(&[("string_literal", 0)])));
        assert_eq!(eval(&emoji, source, "string_literal"), [true, false], "the interior's group holds the emoji whole");
        let content = plan(&format!(r#"{{"op":"eq",{},"text":"é🎉"}}"#, slots(&[("string_literal", 0)])));
        assert_eq!(eval(&content, source, "string_literal"), [true, false]);
        let quoted = "\"\u{e9}\u{1f389}\"";
        let by_bytes = STRING.captures(quoted.as_bytes()).and_then(|groups| groups.name("content")).map(|group| (group.start(), group.end(), group.text().as_bytes()));
        let by_str = regex::Regex::new("^\"(?<content>.*)\"$").unwrap().captures(quoted).and_then(|groups| groups.name("content")).map(|group| (group.start(), group.end(), group.as_str().as_bytes()));
        assert_eq!(by_bytes, by_str);
        assert_eq!(by_bytes.map(|(start, end, _)| (start, end)), Some((1, 7)));
    }

    #[test]
    fn an_envelope_slot_is_the_hidden_rule_it_wraps() {
        let source = "fn f() { match a { b => c, D => e } }\n";
        let named = |text: &str| plan(&format!(r#"{{"op":"eq",{},"text":"{text}"}}"#, slots(&[("match_pattern", 0)])));
        assert_eq!(eval(&named("D"), source, "match_pattern"), [false, true]);
        let content = plan(&format!(r#"{{"op":"is","types":[{}],{}}}"#, id("identifier"), slots(&[("match_pattern", 0)])));
        assert_eq!(eval(&content, source, "match_pattern"), [true, true], "the content is read as its own kind");
        let beyond = plan(&format!(r#"{{"op":"present",{}}}"#, slots(&[("match_pattern", 1)])));
        assert_eq!(eval(&beyond, source, "match_pattern"), [false, false]);
    }

    #[test]
    fn a_node_with_a_record_crosses_by_its_name_and_its_kind_and_a_leaf_by_its_text_ref() {
        let record = NamedItem::Record(NamedRecord { name: crate::types::NodeId::record(5), kind: crate::types::KindId(7) });
        assert_eq!(serde_json::to_string(&record).unwrap(), r#"{"$node":5,"$type":7}"#);
        let leaf = NamedItem::Leaf(NamedLeaf { name: crate::types::NodeId::leaf(5, 2, 3), text_ref: 77 });
        assert_eq!(serde_json::to_string(&leaf).unwrap(), r#"{"$node":5,"$site":[2,3],"$textRef":77}"#);
    }
}
