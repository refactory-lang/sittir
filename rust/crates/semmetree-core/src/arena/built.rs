//! A built record's render entry point. Its words were written outside the
//! native writer, so they are admitted as they cross in (`admit`), and the
//! parsed trees its cells link are held for the render.


use super::standing::Stands;
use super::{admit, Address, ArenaError, ArenaRead, Cell, CellAt, CellWord, Holder, RecordGrammar};
use crate::engine::{Engine, ReadSources};
use crate::prepare::RenderContext;
use crate::render::{RenderError, RenderResult, RenderSink};
use crate::slot::ChangedEdges;
use crate::trivia::RecordRef;
use crate::trivia_store::TriviaStore;
use crate::types::{KindId, NodeIndex};

impl<G: RecordGrammar> Engine<G> {
    /// Where what the sides of the record at `at` hold stands in its text,
    /// and with `values` each value with a text of its own (`standing`), as
    /// one array: the first and last byte its template writes; for each part
    /// the word and item of its site, both 0 for the record's own side, the
    /// part's code (`Part`), and its first and last byte; and last, only where
    /// there is such a side, one word for the sides on which a read leaves out
    /// of the record's bytes what its first or last value holds there, 1 for
    /// the leading side and 2 for the trailing one. A read gives an extra at
    /// the edge of a node the surface exposes in its place
    /// (`SurfaceKinds::exposes_in_place`) to the node's item, and prints the
    /// node with it; at the edge of any other, to the node itself.
    ///
    /// # Errors
    ///
    /// What `settled_standing` refuses.
    pub fn standing_words(&mut self, at: Address, own: Option<super::Bytes>, values: bool) -> Result<Vec<u32>, ArenaError> {
        let surface = self.grammar().surface_kinds();
        let built = self.built_mut();
        built.readable()?;
        let found = built.settled_standing(G::read_shape(), at, own, values)?;
        let mut leaves_out = 0;
        if surface.exposes_in_place(built.header_kind(at)?) {
            let (own, reach) = (super::side::record_bytes(built, Holder::alone(own), at)?.span, built.settled_reach(G::read_shape(), at, own)?);
            leaves_out = u32::from(reach.start == own.start) | u32::from(reach.end == own.end) << 1;
        }
        let mut words = Vec::with_capacity(3 + 5 * found.parts.len());
        words.extend([found.written.start, found.written.end]);
        for Stands { site, part, span } in found.parts {
            let (word, item) = site.map_or((0, 0), |site| (site.word, site.item));
            words.extend([word, item, part as u32, span.start, span.end]);
        }
        words.extend((leaves_out != 0).then_some(leaves_out));
        Ok(words)
    }

    /// How far the values of the record at `at`, which its namer knew to be
    /// `own`, reach in its text
    /// (`ArenaChunks::settled_reach`): the first and the last byte.
    ///
    /// # Errors
    ///
    /// What `settled_reach` refuses.
    pub fn reach_words(&mut self, at: Address, own: Option<super::Bytes>) -> Result<Vec<u32>, ArenaError> {
        let built = self.built_mut();
        built.readable()?;
        built.settled_reach(G::read_shape(), at, own).map(|reach| vec![reach.start, reach.end])
    }

    /// What `f` answers of the node the read `read` left a record of at
    /// `at`, as `read_named` answers it.
    ///
    /// # Errors
    ///
    /// What `read_named` refuses.
    pub fn read_node<R>(&self, read: crate::arena::ReadIdentity, at: Address, f: impl FnOnce(&crate::engine::Records<'_, G>, NodeIndex) -> R) -> Result<Option<R>, ArenaError> {
        self.read_named(read, crate::types::NodeId::record(at.0), None, f)
    }

    /// What `f` answers of the node `name` names in the read `read`, which
    /// its caller supplies and the name never gives, as it does that the
    /// record the name holds is `own`: the tree over the
    /// read's records, made for this call, and the id the call gives the
    /// node. `None` for a name whose record the read did not write.
    ///
    /// # Errors
    ///
    /// `ArenaError::Released` for a read released, or whose directory's
    /// chunk was freed or handed out again; what making the tree refuses;
    /// `ArenaError::Malformed` for a name its read's records hold no node of.
    pub fn read_named<R>(&self, read: crate::arena::ReadIdentity, name: crate::types::NodeId, own: Option<super::Bytes>, f: impl FnOnce(&crate::engine::Records<'_, G>, NodeIndex) -> R) -> Result<Option<R>, ArenaError> {
        let built = self.built();
        built.readable()?;
        let record = Address(name.address());
        let Some(tree) = crate::engine::Records::in_read(self, built, read, record, own)? else { return Ok(None) };
        let index = tree.index_named(name, own).ok_or(ArenaError::Malformed { what: "node name", word: record.0 })?;
        Ok(Some(f(&tree, index)))
    }

}

/// The name the node `tree` knows by `index` keeps past the call.
fn named<G: RecordGrammar>(tree: &crate::engine::Records<'_, G>, index: NodeIndex) -> Result<crate::types::NodeId, String> {
    tree.name_at(index).ok_or_else(|| format!("the walk found node {}, which its records do not name", index.0))
}

/// Each item of `found`, what a walk of `tree` found under the node `origin`
/// names, named past the call, with the route from that node to it.
fn named_items<G: RecordGrammar>(
    built: &super::ArenaChunks,
    tree: &crate::engine::Records<'_, G>,
    origin: crate::types::NodeId,
    found: Vec<crate::engine::Descendant>,
) -> Result<(Vec<crate::query::NamedItem>, crate::query::BatchRoutes), String> {
    use crate::query::{NamedCoordinate, NamedItem, NamedLeaf, NamedRecord};
    let ctx = crate::engine::Backing::read_ctx(tree);
    let mut routes = tree.routes_from(origin, found.len());
    let items = found
        .into_iter()
        .map(|item| match item {
            crate::engine::Descendant::Node(kid) => {
                let name = named(tree, kid.index)?;
                routes.node(kid.index, name).map_err(|e| e.to_string())?;
                let kind = ctx.stamped_kind(kid.grammar, kid.display);
                Ok(match super::cell::site_text_ref(built, name).map_err(|e| e.to_string())? {
                    Some(text) => NamedItem::Leaf(NamedLeaf { name, text_ref: text.0 }),
                    None if name.site().is_none() => NamedItem::Record(NamedRecord { name, kind }),
                    None => NamedItem::Node(NamedCoordinate { name, span: kid.span(), kind }),
                })
            }
            crate::engine::Descendant::Unit(kind) => {
                routes.unit();
                Ok(NamedItem::Unit(kind))
            }
        })
        .collect::<Result<_, String>>()?;
    Ok((items, routes.finish()))
}

impl<G: RecordGrammar> Engine<G> {
    /// One batch of the walk `ParsedTree::descendants` makes under the node
    /// `from` names among the records the read `read` left in the engine's
    /// built arena, each node it finds and its start named past the call,
    /// with the route from the start to each (`crate::query::BatchRoutes`).
    /// The record `from` names is `own` where its namer knew it.
    ///
    /// # Errors
    ///
    /// A read no longer live, a name of a record it did not leave, and what
    /// the walk refuses.
    #[allow(clippy::too_many_arguments, reason = "the read and the walk's start, then its filters, then where it stops")]
    pub fn descendants_of(
        &self,
        read: crate::arena::ReadIdentity,
        (from, own): (crate::query::NamedAddress, Option<super::Bytes>),
        kinds: &[KindId],
        plan: Option<&crate::query::Plan>,
        resume: Option<&[crate::types::ChildPosition]>,
        limit: u32,
        depth: Option<u32>,
    ) -> Result<crate::query::NamedBatch, String> {
        let built = self.built();
        built.readable().map_err(|e| e.to_string())?;
        let tree = self.records_of(built, read, from.name(), own)?;
        let mut nodes = crate::engine::Backing::nodes(&tree);
        let index = tree.address_index(&mut nodes, (from, own))?;
        let (found, resume) = crate::engine::Backing::descendants_under(&tree, &mut nodes, index, kinds, plan, resume, limit, depth)?;
        let origin = named(&tree, index)?;
        let (items, crate::query::BatchRoutes { prefixes, routes }) = named_items(built, &tree, origin, found)?;
        Ok(crate::query::NamedBatch { items, resume, origin, prefixes, routes })
    }

    /// The walk [`Self::descendants_of`] makes under each of `starts` in
    /// turn, the records of parts an edit left as their reads made them
    /// (`Records::of_part`), each start itself a hit too where it is of
    /// `kinds` and `plan` holds on it, up to `limit` hits in all. `resume` is
    /// where the batch before stopped ([`crate::query::StartsResume`]).
    ///
    /// # Errors
    ///
    /// A start that names no such record, and what the walk refuses.
    pub fn descendants_of_each(
        &self,
        starts: &[(Address, Option<super::Bytes>)],
        kinds: &[KindId],
        plan: Option<&crate::query::Plan>,
        resume: Option<(u32, &[crate::types::ChildPosition])>,
        limit: u32,
    ) -> Result<crate::query::StartsBatch<crate::query::NamedItem>, String> {
        let built = self.built();
        built.readable().map_err(|e| e.to_string())?;
        crate::query::StartsBatch::over(starts, resume, limit, |(start, own), inside, left| {
            let tree = crate::engine::Records::of_part(self, built, start, own).map_err(|e| e.to_string())?.ok_or_else(|| format!("the record at {} is no part that stands as it was read", start.0))?;
            let mut nodes = crate::engine::Backing::nodes(&tree);
            let mut own = false;
            let mut found = Vec::new();
            let stopped = crate::engine::Backing::each_descendant_under(&tree, &mut nodes, NodeIndex::ROOT, inside.is_none(), kinds, plan, inside, left, None, &mut |_, levels, item| {
                if levels.is_empty() {
                    own = true;
                } else {
                    found.push(item);
                }
            })?;
            let origin = named(&tree, NodeIndex::ROOT)?;
            let (items, crate::query::BatchRoutes { prefixes, routes }) = named_items(built, &tree, origin, found)?;
            Ok((crate::query::StartHits { start: 0, own, items, prefixes, routes }, stopped))
        })
    }

    /// The records of the read `read` in `built`, as one call over the node
    /// `name` names, in a record that is `own`, reads them.
    fn records_of<'a>(&'a self, built: &'a crate::arena::ArenaChunks, read: crate::arena::ReadIdentity, name: crate::types::NodeId, own: Option<super::Bytes>) -> Result<crate::engine::Records<'a, G>, String> {
        crate::engine::Records::in_read(self, built, read, Address(name.address()), own)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("{name:?} names no record the read at {} left", read.at.0))
    }

    /// Whether each node `addresses` names among the records the read `read`
    /// left in the engine's built arena satisfies `plan`, in order
    /// (`ParsedTree::plan_holds`).
    ///
    /// # Errors
    ///
    /// A read no longer live, and a name of a record it did not leave
    /// (`Records::address_index`).
    pub fn plan_holds_of(&self, read: crate::arena::ReadIdentity, addresses: &[(crate::query::NamedAddress, Option<super::Bytes>)], plan: &crate::query::Plan) -> Result<Vec<bool>, String> {
        let Some(&(first, own)) = addresses.first() else { return Ok(Vec::new()) };
        let built = self.built();
        built.readable().map_err(|e| e.to_string())?;
        let tree = self.records_of(built, read, first.name(), own)?;
        crate::engine::Backing::plan_holds_over(&tree, addresses, |nodes, address| tree.address_index(nodes, address), plan)
    }

    /// The record at `at` of the engine's built arena `built`, which is `own`
    /// where its namer knew it, a built one
    /// or one a read left, rendered under `options` as a render root whose
    /// `changed` edges have no neighbour, from the arena alone: a built
    /// record is admitted first, and the tree over each source the render
    /// reaches is made for the call; through the sources' templates when
    /// `templates`.
    ///
    /// # Errors
    ///
    /// `RenderError::Record` for an address naming no record and for words
    /// `admit` refuses, a side's built record `entries` refuses, else what
    /// the record's render refuses.
    #[allow(clippy::too_many_arguments, reason = "the record and its edges, then what the render reads through")]
    pub fn render_at(&self, built: &super::ArenaChunks, at: Address, own: Option<super::Bytes>, changed: ChangedEdges, options: &crate::options::ResolvedOptions, templates: bool, entries: crate::engine::AdmitEntry) -> Result<Vec<u8>, RenderError> {
        self.render_with(built, (at, own), changed, options, templates, entries, None)
    }

    /// `render_at` under the engine's own options, with what the print says
    /// of where its text landed (`spacing::Placed`); none from a print whose
    /// output could not tell.
    ///
    /// # Errors
    ///
    /// As `render_at`.
    pub fn render_placed(&self, built: &super::ArenaChunks, at: Address, changed: ChangedEdges, entries: crate::engine::AdmitEntry) -> Result<(Vec<u8>, Option<crate::spacing::Placed>), RenderError> {
        let placed = std::cell::Cell::new(None);
        let out = self.render_with(built, (at, None), changed, self.options(), false, entries, Some(&placed))?;
        Ok((out, placed.take()))
    }

    #[allow(clippy::too_many_arguments, reason = "`render_at`'s, and where the print leaves what it placed")]
    fn render_with(
        &self,
        built: &super::ArenaChunks,
        (at, own): (Address, Option<super::Bytes>),
        changed: ChangedEdges,
        options: &crate::options::ResolvedOptions,
        templates: bool,
        entries: crate::engine::AdmitEntry,
        placed: Option<&std::cell::Cell<Option<crate::spacing::Placed>>>,
    ) -> Result<Vec<u8>, RenderError> {
        let root = CellAt { holder: Holder::alone(own), ..root_at::<G>(built, at, changed)? };
        let trees = crate::engine::SourceRecords::new(self, built, entries);
        let read = ReadSources::over(&trees);
        let through = crate::render::ThroughTemplates(&read);
        let sources: &dyn crate::render::SourceTable = if templates { &through } else { &read };
        let ctx = RenderContext::new(options, sources);
        let ctx = match placed {
            Some(placed) => ctx.with_copies(placed),
            None => ctx,
        };
        G::render_record(self.grammar(), root, Some(built), built, self.written(), &ctx)
    }

    /// The lone built leaf of `kind` whose `TextRef` is at `text` in the
    /// engine's built arena `built`, rendered under `options` as a render
    /// root whose `changed` edges have no neighbour, with the sides `store`
    /// holds for it: a root has no site, so its sides come with the call
    /// (`TriviaStore::root_leaf`). The tree over each source a side's entry
    /// reaches is made for the call.
    ///
    /// # Errors
    ///
    /// `RenderError::Record` for a kind no node of the grammar is written as
    /// and for a `TextRef` of another kind or naming no text the arena's pool
    /// holds, a side's built record `entries` refuses, else what the leaf's render
    /// refuses.
    #[allow(clippy::too_many_arguments, reason = "the leaf, its sides and its edges, then what the render reads through")]
    pub fn render_built_leaf(
        &self,
        built: &super::ArenaChunks,
        kind: KindId,
        text: Address,
        store: &TriviaStore<G::Trivia>,
        changed: ChangedEdges,
        options: &crate::options::ResolvedOptions,
        entries: crate::engine::AdmitEntry,
    ) -> Result<Vec<u8>, RenderError> {
        let cell = admitted_leaf::<G>(built, kind, text, changed).map_err(RenderError::Record)?;
        let trees = crate::engine::SourceRecords::new(self, built, entries);
        let read = ReadSources::over(&trees);
        G::render_record(self.grammar(), CellAt::root(cell), Some(built), built, store, &RenderContext::new(options, &read))
    }
}

/// The cell of a built leaf of `kind` whose `TextRef` is at `text` in
/// `arena`, as admission admits it: by what it holds, a `TextRef` of that
/// kind, a kind the grammar writes, and text the arena's pool holds.
fn admitted_leaf<G: RecordGrammar>(arena: &dyn ArenaRead, kind: KindId, text: Address, changed: ChangedEdges) -> Result<Cell, ArenaError> {
    G::shape(kind).ok_or(ArenaError::Malformed { what: "built leaf kind", word: u32::from(kind.0) })?;
    let word = CellWord::of(text, ChangedEdges::default()).map_err(|_| ArenaError::Malformed { what: "leaf TextRef address", word: text.0 })?;
    match Cell::decode(word, arena)? {
        Cell::Leaf { kind: found, text, .. } if found == kind => {
            arena.resolve_text(text)?;
            Ok(Cell::Leaf { kind, text, changed })
        }
        _ => Err(ArenaError::Malformed { what: "built leaf TextRef", word: text.0 }),
    }
}

/// The built record `record` of `arena` written into `w` as a trivia entry
/// in the side that holds it, under `ctx`: admitted, and rendered as the
/// record its grammar renders as an entry (`RecordGrammar::render_entry`),
/// its sides from `store`.
///
/// # Errors
///
/// `RenderError::Record` for a record whose header names a kind other than
/// its entry's and for words `admit` refuses, else what the render refuses.
pub fn render_record_entry<G: RecordGrammar>(
    grammar: G,
    arena: &dyn ArenaRead,
    record: RecordRef,
    store: &TriviaStore<G::Trivia>,
    ctx: &RenderContext<'_>,
    w: &mut dyn RenderSink,
) -> RenderResult {
    if arena.header_kind(record.at).map_err(RenderError::Record)? != record.kind {
        return Err(RenderError::Record(ArenaError::Malformed { what: "trivia entry kind", word: u32::from(record.kind.0) }));
    }
    let root = admitted_root::<G>(arena, record.at, ChangedEdges::default())?;
    G::render_entry(grammar, root, None, arena, store, ctx, w)
}

/// The record `record` of the engine's built arena `built`, a built one or
/// one a read left, written into `w` as a trivia entry in the side that
/// holds it, under `ctx`, from the arena alone (`root_at`), as the record
/// its grammar renders as an entry (`RecordGrammar::render_entry`), its
/// sides from `store`.
///
/// # Errors
///
/// `RenderError::Record` for a record whose header names a kind other than
/// its entry's and for words `admit` refuses, else what the render refuses.
pub fn render_entry_at<G: RecordGrammar>(grammar: G, built: &super::ArenaChunks, record: RecordRef, store: &TriviaStore<G::Trivia>, ctx: &RenderContext<'_>, w: &mut dyn RenderSink) -> RenderResult {
    let root = root_at::<G>(built, record.at, ChangedEdges::default())?;
    if root.cell != (Cell::Child { kind: record.kind, at: record.at, changed: ChangedEdges::default() }) {
        return Err(RenderError::Record(ArenaError::Malformed { what: "trivia entry kind", word: u32::from(record.kind.0) }));
    }
    G::render_entry(grammar, root, Some(built), built, store, ctx, w)
}

/// The node `id` names in the engine's built arena `built`, a record a read
/// left, a parsed leaf in one, or a built record, written into `w` under
/// `ctx`, from the arena alone (`named_root`): through its template, as the record
/// its grammar renders where `w` stands (`RecordGrammar::render_entry`), its
/// sides from `store`. Given the facet `facet` its holder chose, it renders
/// through its record in that facet (`RenderContext::root_facet`), through
/// templates (`ThroughTemplates`), since its source bytes hold another.
///
/// # Errors
///
/// `RenderError::Record` for a name naming no node, else what the node's
/// render refuses.
pub(crate) fn render_named_at<G: RecordGrammar>(grammar: G, built: &super::ArenaChunks, (id, bytes): (crate::types::NodeId, Option<super::Bytes>), facet: Option<&str>, store: &TriviaStore<G::Trivia>, ctx: &RenderContext<'_>, w: &mut dyn RenderSink) -> RenderResult {
    let root = named_root::<G>(built, id, bytes)?;
    let Some(facet) = facet else { return G::render_entry(grammar, root, Some(built), built, store, ctx, w) };
    let through = crate::render::ThroughTemplates(ctx.sources);
    G::render_entry(grammar, root, Some(built), built, store, &RenderContext { sources: &through, root_facet: Some(facet), ..*ctx }, w)
}

/// A node of an arena as the root of a render of its own, and what reads
/// it: the arena and the store of its sides.
#[derive(Clone, Copy)]
pub struct RecordRoot<'a> {
    pub(crate) root: CellAt,
    pub(crate) arena: &'a dyn ArenaRead,
    pub(crate) store: &'a dyn std::any::Any,
}

/// The node `id` names in `built`, whose record is `bytes` where its namer
/// knew them, as a render root: a record (`root_at`), or a parsed leaf, the cell at its site of the record a read left that
/// holds it.
///
/// # Errors
///
/// `RenderError::Record` for a name naming no node.
pub(crate) fn named_root<G: RecordGrammar>(built: &super::ArenaChunks, id: crate::types::NodeId, bytes: Option<super::Bytes>) -> Result<CellAt, RenderError> {
    let holder = Address(id.address());
    let Some([word, item]) = id.site() else {
        return Ok(CellAt { holder: Holder::alone(bytes), ..root_at::<G>(built, holder, ChangedEdges::default())? });
    };
    let cell = super::site::cell_at(built, holder, G::shape, super::site::CellSite { word, item })
        .map_err(RenderError::Record)?
        .ok_or(RenderError::Record(ArenaError::Malformed { what: "named leaf item", word: item }))?;
    let held = Holder::of(built, Holder::alone(bytes), holder).map_err(RenderError::Record)?;
    Ok(CellAt { cell, holder: held, node: Some(crate::types::NodeId::record(holder.0)), site: None })
}

/// The record at `at` of the engine's built arena `built` as a render root
/// whose `changed` edges have no neighbour: a record that stands as its read
/// left it is read in the text it names, and any other is admitted, at an
/// address an entry not yet released starts at.
fn root_at<G: RecordGrammar>(built: &super::ArenaChunks, at: Address, changed: ChangedEdges) -> Result<CellAt, RenderError> {
    let kind = built.header_kind(at).map_err(RenderError::Record)?;
    let node = if super::side::stands_as_read(built, at).map_err(RenderError::Record)? {
        Some(crate::types::NodeId::record(at.0))
    } else {
        admit(built, at, G::shape).map_err(RenderError::Record)?;
        if !built.entry_at(at) {
            return Err(RenderError::Record(ArenaError::Malformed { what: "record address", word: at.0 }));
        }
        None
    };
    Ok(CellAt { node, ..CellAt::root(Cell::Child { kind, at, changed }) })
}

fn admitted_root<G: RecordGrammar>(arena: &dyn ArenaRead, at: Address, changed: ChangedEdges) -> Result<CellAt, RenderError> {
    let kind = arena.header_kind(at).map_err(RenderError::Record)?;
    admit(arena, at, G::shape).map_err(RenderError::Record)?;
    Ok(CellAt::root(Cell::Child { kind, at, changed }))
}
