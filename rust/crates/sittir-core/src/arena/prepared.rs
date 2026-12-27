//! The render's prepared overlay: what a prepare fills for the nodes a
//! render's records name, beside what the records store, since a record is
//! never rewritten. One overlay is built for one render and dropped after it.
//!
//! A fact of a node itself is keyed by the node's place: its own kind's
//! edges, its print settings, its defaulted units and its prepared sides.
//! Every other fact of its layout is read where
//! it is kept: its side record, the store of written sides, or its tree. A fact a holder writes about the child it
//! holds at one site (a gap fill, a seat) is keyed by that site, so a node
//! placed at two sites gets each site's facts, as each native copy does.

#[cfg(test)]
use std::collections::HashMap;

use super::entry_by_word;
use super::small::SmallMap;
use crate::layout::UnitSides;
use crate::options::Edges;
use crate::slot::CoordinateEdges;
use crate::trivia::NodeTrivia;
use crate::trivia_store::{Place, Site};

/// Where the overlay keeps a node's facts: the place the store keeps its
/// sides at, or, for an envelope's content, which shares its envelope's row
/// and has no place in the store, its cell's site in the envelope.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum PrepPlace {
    Stored(Place),
    Content(Site<Place>),
}

impl PrepPlace {
    /// The place the store keeps this node's sides at; none for an
    /// envelope's content, whose row's sides are its envelope's.
    #[must_use]
    pub fn stored(self) -> Option<Place> {
        match self {
            Self::Stored(place) => Some(place),
            Self::Content(_) => None,
        }
    }

    /// The id of a node a read left, as `reads` holds it: its own, or for
    /// an envelope's content its envelope's; none for a built node.
    #[must_use]
    pub fn read_node(self, reads: Option<&dyn super::ArenaRead>) -> Option<crate::types::NodeId> {
        let (Self::Stored(Place::Node(id)) | Self::Content(Site { holder: Place::Node(id), .. })) = self else { return None };
        reads?.read_record(super::Address(id.address())).then_some(id)
    }
}

impl From<Place> for PrepPlace {
    fn from(place: Place) -> Self {
        Self::Stored(place)
    }
}
use crate::types::{Delimiter, KindId};

/// What prepare fills for one node, beside what its record stores. A stored
/// value always wins over a filled one.
#[derive(Debug, Clone, PartialEq)]
pub struct PreparedNode<T> {
    /// The node's own edges: its kind's edge row, or a root's source flanks.
    pub edges: Edges,
    pub delimiter: Option<Delimiter>,
    pub separator_kind: Option<KindId>,
    /// Its slots' print settings and defaulted units, by stamped word, for
    /// the slots that have any.
    pub slots: Vec<PreparedSlot>,
    /// Its sides as prepare leaves them: each side it stores, else the side
    /// of the node it was rebuilt from, each entry prepared. They are
    /// untrimmed: changed edges are a site's fact, so the render drops the
    /// layout runs at the edges its site marks changed.
    pub trivia: Option<NodeTrivia<T>>,
    /// Its unit children's sides, each entry prepared.
    pub units: Box<[UnitSides<T>]>,
    /// The base slice of a changed record (`SideRecord::table`),
    /// which its render writes it over (`RenderSink::splice`).
    pub base: Option<Box<crate::layout::NodeBase>>,
}

impl<T: crate::render::Render + crate::trivia::TriviaSeam + std::fmt::Debug> crate::view::UnitFrames for PreparedNode<T> {
    fn frame_unit(&self, slot: &str, item: crate::types::ItemIndex, w: &mut dyn crate::render::RenderSink, body: &mut dyn FnMut(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult) -> crate::render::RenderResult {
        crate::layout::render_value(&self.units, self.base.as_deref().map(crate::layout::NodeBase::slice), slot, item, w, body)
    }
}

impl<T> Default for PreparedNode<T> {
    fn default() -> Self {
        Self { edges: Edges::default(), delimiter: None, separator_kind: None, slots: Vec::new(), trivia: None, units: Box::default(), base: None }
    }
}

/// What prepare fills for one slot of a node: a list's separator spacing,
/// and an optional slot's defaulted unit.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct PreparedSlot {
    pub word: u32,
    pub space_before: Option<KindId>,
    pub space_after: Option<KindId>,
    /// The unit an unset optional slot takes from its option site.
    pub unit: Option<KindId>,
}

impl<T> PreparedNode<T> {
    /// The entry of the slot at `word`, added when the node has none.
    pub fn slot_mut(&mut self, word: u32) -> &mut PreparedSlot {
        entry_by_word(&mut self.slots, word, |slot| slot.word, || PreparedSlot { word, ..PreparedSlot::default() })
    }

    /// The entry of the slot at `word`, when prepare filled any of it.
    #[must_use]
    pub fn slot(&self, word: u32) -> Option<&PreparedSlot> {
        self.slots.iter().find(|slot| slot.word == word)
    }
}

/// One render's prepared overlay.
#[derive(Debug, Clone)]
pub struct Prepared<T> {
    nodes: SmallMap<PrepPlace, PreparedNode<T>>,
    sites: SmallMap<Site<PrepPlace>, Edges>,
    /// The seams of the kind an untouched parsed child names, by its site:
    /// it renders its slice between them. A site prepare reached whose kind
    /// has no edge row holds none.
    coordinates: SmallMap<Site<PrepPlace>, Option<CoordinateEdges>>,
    /// The derived delimiter facet a delimiter token takes, by its site in
    /// its composite (`delimiters::fill`): the token renders it in place of
    /// the facet it holds.
    facets: SmallMap<Site<PrepPlace>, String>,
    /// The derived facet the render's root takes, which its holder, a node
    /// the root has no site in, gave it (`RenderContext::root_facet`).
    root_facet: Option<String>,
}

impl<T> Default for Prepared<T> {
    fn default() -> Self {
        Self { nodes: SmallMap::new(), sites: SmallMap::new(), coordinates: SmallMap::new(), facets: SmallMap::new(), root_facet: None }
    }
}

impl<T> Prepared<T> {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// What prepare filled for the node at `place`, when it filled anything.
    #[must_use]
    pub fn node(&self, place: PrepPlace) -> Option<&PreparedNode<T>> {
        self.nodes.get(&place)
    }

    /// What prepare fills for the node at `place`, added empty on first use.
    pub fn node_mut(&mut self, place: PrepPlace) -> &mut PreparedNode<T> {
        self.nodes.entry(place).or_default()
    }

    /// The edges a holder fills for the child it holds at `site`. On first
    /// use they start as the child's `stored` edges, so a fill that sets only
    /// an unset side leaves a stored side alone, as it does on a native child.
    pub fn site_edges_mut(&mut self, site: Site<PrepPlace>, stored: Edges) -> &mut Edges {
        self.sites.entry(site).or_insert(stored)
    }

    /// The edges the unit child at `site` renders with: its holder's fills
    /// there, as a native unit holds the edges its holder's gap and seat
    /// fills set. A unit stores none and prepares none of its own.
    #[must_use]
    pub fn unit_edges(&self, site: Option<Site<PrepPlace>>) -> Edges {
        site.and_then(|site| self.sites.get(&site).copied()).unwrap_or_default()
    }

    /// The derived facet prepare gave the delimiter token at `site`.
    #[must_use]
    pub fn facet(&self, site: Site<PrepPlace>) -> Option<&str> {
        self.facets.get(&site).map(String::as_str)
    }

    /// The delimiter token at `site` takes the derived facet `facet`.
    pub fn set_facet(&mut self, site: Site<PrepPlace>, facet: String) {
        *self.facets.entry(site).or_default() = facet;
    }

    /// The derived facet the render's root takes
    /// (`RenderContext::root_facet`).
    #[must_use]
    pub fn root_facet(&self) -> Option<&str> {
        self.root_facet.as_deref()
    }

    /// The render's root takes the derived facet `facet`.
    pub(crate) fn set_root_facet(&mut self, facet: Option<&str>) {
        self.root_facet = facet.map(str::to_owned);
    }

    /// The seams prepare resolved for the untouched parsed child at `site`.
    #[must_use]
    pub fn coordinate_edges(&self, site: Site<PrepPlace>) -> Option<CoordinateEdges> {
        self.coordinates.get(&site).copied().flatten()
    }

    /// The seams of the untouched parsed child at `site`, for a holder's gap
    /// and seat fills to set.
    pub fn coordinate_edges_mut(&mut self, site: Site<PrepPlace>) -> &mut Option<CoordinateEdges> {
        self.coordinates.entry(site).or_default()
    }

    /// The untouched parsed child at `site` renders between `edges`.
    pub fn set_coordinate_edges(&mut self, site: Site<PrepPlace>, edges: Option<CoordinateEdges>) {
        *self.coordinates.entry(site).or_default() = edges;
    }

    /// The edges the node at `place` renders with, at `site` when a holder
    /// holds it: on each side, what its record stores, else what its holder
    /// filled there, else its own kind's. A native node takes them in that
    /// order: the wire's, then its holder's fills, which set only unset
    /// sides, then its own prepare's, which does too.
    #[must_use]
    pub fn edges(&self, stored: Edges, site: Option<Site<PrepPlace>>, node: Option<&PreparedNode<T>>) -> Edges {
        let held = site.and_then(|site| self.sites.get(&site)).copied().unwrap_or(stored);
        let own = node.map_or_else(Edges::default, |node| node.edges);
        Edges { before: held.before.or(own.before), after: held.after.or(own.after) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::Address;
    use crate::options::EdgeArm;
    use crate::trivia::TriviaText;
    use crate::types::ItemIndex;

    #[derive(Clone, Debug, PartialEq, Eq)]
    struct HashBomb(u32);

    impl std::hash::Hash for HashBomb {
        fn hash<H: std::hash::Hasher>(&self, _: &mut H) {
            panic!("a small overlay hashed its key");
        }
    }

    #[test]
    fn a_small_overlay_never_hashes_its_keys() {
        let mut map = SmallMap::new();
        assert_eq!(map.get(&HashBomb(0)), None);
        for key in 0..4 {
            assert_eq!(*map.entry(HashBomb(key)).or_insert(key + 7), key + 7);
        }
        *map.entry(HashBomb(2)).or_insert_with(|| panic!("existing value replaced")) = 99;
        assert_eq!(map.get(&HashBomb(2)), Some(&99));
        assert_eq!(map.clone().get(&HashBomb(2)), Some(&99));
        assert_eq!(map.get(&HashBomb(4)), None);
    }

    #[test]
    fn an_overlay_keeps_its_values_when_it_grows_and_updates_them_in_place() {
        let mut map = SmallMap::new();
        let mut expected = HashMap::new();
        for index in 0..127 {
            let key = index * 17 % 127;
            *map.entry(key).or_default() = key + 3;
            expected.insert(key, key + 3);
        }
        for key in 0..127 {
            *map.entry(key).or_default() += 1;
            *expected.get_mut(&key).expect("inserted key") += 1;
        }
        let cloned = map.clone();
        for key in 0..128 {
            assert_eq!(map.get(&key), expected.get(&key));
            assert_eq!(cloned.get(&key), expected.get(&key));
        }
    }

    fn arm(kind: u16) -> EdgeArm {
        EdgeArm { arm: KindId(kind), strength: None }
    }

    fn child() -> PrepPlace {
        Place::Node(crate::types::NodeId::record(4)).into()
    }

    fn site(holder: u32, item: u32) -> Site<PrepPlace> {
        Site { holder: Place::record(Address(holder)).into(), word: 2, item: ItemIndex(item) }
    }

    #[test]
    fn a_child_s_edges_take_its_stored_side_then_its_holder_s_fill_then_its_own_kind_s() {
        let mut prepared = Prepared::<TriviaText>::new();
        prepared.node_mut(child()).edges = Edges { before: Some(arm(1)), after: Some(arm(2)) };
        let stored = Edges { before: Some(arm(9)), after: None };
        let held = prepared.site_edges_mut(site(5, 0), stored);
        held.before = held.before.or(Some(arm(7)));
        held.after = held.after.or(Some(arm(8)));
        let node = prepared.node(child());
        assert_eq!(prepared.edges(stored, Some(site(5, 0)), node), Edges { before: Some(arm(9)), after: Some(arm(8)) }, "a holder's fill leaves a stored side alone");
        assert_eq!(prepared.edges(stored, None, node), Edges { before: Some(arm(9)), after: Some(arm(2)) }, "unheld, its own kind's fills what it stores nothing for");
        assert_eq!(prepared.edges(Edges::default(), None, prepared.node(Place::record(Address(6)).into())), Edges::default(), "a node prepare never reached has only what it stores");
    }

    #[test]
    fn one_node_at_two_sites_keeps_each_site_s_fill() {
        let mut prepared = Prepared::<TriviaText>::new();
        prepared.site_edges_mut(site(5, 0), Edges::default()).after = Some(arm(3));
        prepared.site_edges_mut(site(6, 1), Edges::default()).after = Some(arm(4));
        let node = prepared.node(child());
        assert_eq!(prepared.edges(Edges::default(), Some(site(5, 0)), node).after, Some(arm(3)));
        assert_eq!(prepared.edges(Edges::default(), Some(site(6, 1)), node).after, Some(arm(4)));
        assert_eq!(prepared.edges(Edges::default(), Some(site(5, 1)), node).after, None, "another item of the same holder is another site");
    }

    #[test]
    fn a_site_s_edges_start_from_the_child_s_stored_edges_once() {
        let mut prepared = Prepared::<TriviaText>::new();
        let stored = Edges { before: Some(arm(9)), after: None };
        assert_eq!(*prepared.site_edges_mut(site(5, 0), stored), stored);
        prepared.site_edges_mut(site(5, 0), stored).after = Some(arm(1));
        assert_eq!(*prepared.site_edges_mut(site(5, 0), Edges::default()), Edges { before: Some(arm(9)), after: Some(arm(1)) }, "a later use keeps the fills");
    }

    #[test]
    fn a_slot_s_facts_join_its_entry_or_add_one() {
        let mut prepared = Prepared::<TriviaText>::new();
        let node = prepared.node_mut(child());
        node.slot_mut(2).space_after = Some(KindId(1));
        node.slot_mut(4).unit = Some(KindId(3));
        node.slot_mut(2).space_before = Some(KindId(8));
        assert_eq!(node.slot(2), Some(&PreparedSlot { word: 2, space_before: Some(KindId(8)), space_after: Some(KindId(1)), ..PreparedSlot::default() }));
        assert_eq!(node.slot(4).and_then(|slot| slot.unit), Some(KindId(3)));
        assert_eq!(node.slot(6), None);
        assert_eq!(prepared.node(Place::record(Address(9)).into()), None);
    }

    #[test]
    fn a_record_an_envelope_and_the_envelope_s_content_keep_their_own_facts() {
        let mut prepared = Prepared::<TriviaText>::new();
        let envelope = Place::Node(crate::types::NodeId::record(4));
        let places = [Place::record(Address(3)).into(), envelope.into(), PrepPlace::Content(Site { holder: envelope, word: 2, item: ItemIndex(0) })];
        for (place, kind) in places.into_iter().zip(1..) {
            prepared.node_mut(place).edges.before = Some(arm(kind));
        }
        let kept: Vec<_> = places.into_iter().map(|place| prepared.node(place).and_then(|node| node.edges.before)).collect();
        assert_eq!(kept, [Some(arm(1)), Some(arm(2)), Some(arm(3))]);
        assert_eq!(places.map(PrepPlace::stored), [Some(Place::record(Address(3))), Some(envelope), None], "a content has no place in the store");
    }
}
