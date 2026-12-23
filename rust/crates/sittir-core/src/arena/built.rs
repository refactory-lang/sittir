//! A built record's render entry point. Its words were written outside the
//! native writer, so they are admitted as they cross in (`admit`), and the
//! parsed trees its cells link are held for the render.


use super::{admit, Address, ArenaError, ArenaRead, Cell, CellAt, CellWord, RecordGrammar};
use crate::engine::{Backing, Engine, ReadSources};
use crate::prepare::RenderContext;
use crate::render::{RenderError, RenderResult, RenderSink};
use crate::slot::ChangedEdges;
use crate::trivia::RecordRef;
use crate::trivia_store::TriviaStore;
use crate::types::{KindId, NodeIndex};

impl<G: RecordGrammar> Engine<G> {
    /// The bytes of the unit `name` names, a site of a record the read
    /// `read` left, in that read's source (`unit_span`).
    ///
    /// # Errors
    ///
    /// What `read_named` refuses, `ArenaError::Malformed` for a name whose
    /// record is address 0, lies outside the read or names no node of it,
    /// and what finding the unit's bytes refuses.
    pub fn read_unit_span(&self, read: crate::arena::ReadIdentity, name: crate::types::NodeId) -> Result<crate::types::Span, ArenaError> {
        let record = Address(name.address()).record()?;
        self.read_named(read, crate::types::NodeId::record(record.0), |tree, index| {
            use crate::nodes::Nodes as _;
            let holder = tree.nodes().kid(index);
            self.unit_span(crate::engine::Backing::source(tree).as_bytes(), holder, name)
        })?
        .ok_or(ArenaError::Malformed { what: "read node", word: record.0 })?
    }

    /// The bytes of the unit `name` names in `holder`, a node a read left
    /// over `source`. A parse of `source`, made for this call and dropped
    /// when it returns, finds the node with `holder`'s span and kinds, told
    /// from a node sharing its bytes by its kinds; its children are routed
    /// to slots as its read routes them (`Router::Children`), and the unit
    /// is the child the slot the site names (`RecordGrammar::slot_key`)
    /// holds at its item.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a source the parse finds no such node
    /// or unit in, or a kind that routes no children.
    fn unit_span(&self, source: &[u8], holder: crate::read::Kid, name: crate::types::NodeId) -> Result<crate::types::Span, ArenaError> {
        use crate::nodes::Nodes as _;
        let Some([word, item]) = name.site() else { return Ok(holder.span()) };
        let malformed = |what| ArenaError::Malformed { what, word: name.address() };
        let kind = self.written().built().readable()?.header_kind(Address(name.address()))?;
        let (key, item) = G::slot_key(kind, word, item).ok_or(malformed("unit slot word"))?;
        let Some(crate::read::Router::Children(_, _, routes, _)) = self.grammar().router(holder.grammar, holder.display) else { return Err(malformed("unit holder routes")) };
        let mut parser = crate::tree_sitter::Parser::new();
        self.grammar().configure_parser(&mut parser).map_err(|_| malformed("unit parser"))?;
        let tree = parser.parse(source, None).ok_or(malformed("unit parse"))?;
        let work = crate::layout::LayoutWorkCounter::default();
        let mut nodes = crate::nodes::TreeNodes::new(&tree, source, &work);
        let mut at = nodes.kid(NodeIndex::ROOT);
        while (at.span(), at.grammar, at.display) != (holder.span(), holder.grammar, holder.display) {
            at = nodes.kids(at.index).iter().copied().find(|kid| kid.start <= holder.start && holder.end <= kid.end && kid.end > kid.start).ok_or(malformed("unit holder"))?;
        }
        let routed = routes(&mut nodes, &at).ok_or(malformed("unit holder routes"))?;
        routed
            .children
            .iter()
            .zip(&routed.routes)
            .filter(|&(_, route)| matches!(route, crate::read::Route::Slot { slot, .. } if routed.slots.keys.get(slot.index()) == Some(&key)))
            .nth(item as usize)
            .map(|(child, _)| child.span())
            .ok_or(malformed("unit site item"))
    }

    /// What `f` answers of the node the read `read` left a record of at
    /// `at`, as `read_named` answers it.
    ///
    /// # Errors
    ///
    /// What `read_named` refuses.
    pub fn read_node<R>(&self, read: crate::arena::ReadIdentity, at: Address, f: impl FnOnce(&crate::engine::Records<'_, G>, NodeIndex) -> R) -> Result<Option<R>, ArenaError> {
        self.read_named(read, crate::types::NodeId::record(at.0), f)
    }

    /// What `f` answers of the node `name` names in the read `read`, which
    /// its caller supplies and the name never gives: the tree over the
    /// read's records, made for this call, and the id the call gives the
    /// node. `None` for a name whose record the read did not write.
    ///
    /// # Errors
    ///
    /// `ArenaError::Released` for a read released, or whose directory's
    /// chunk was freed or handed out again; what making the tree refuses;
    /// `ArenaError::Malformed` for a name its read's records hold no node of.
    pub fn read_named<R>(&self, read: crate::arena::ReadIdentity, name: crate::types::NodeId, f: impl FnOnce(&crate::engine::Records<'_, G>, NodeIndex) -> R) -> Result<Option<R>, ArenaError> {
        let built = self.written().built();
        built.readable()?;
        let record = Address(name.address());
        let Some(tree) = crate::engine::Records::in_read(self, &built, read, record)? else { return Ok(None) };
        let index = tree.index_named(name).ok_or(ArenaError::Malformed { what: "node name", word: record.0 })?;
        Ok(Some(f(&tree, index)))
    }

    /// The read the record `name` names says it was left by, for a caller
    /// that holds no read to supply: one whose view reaches its owner only
    /// through a route. `None` for a name whose record lies in no chunk a
    /// read wrote.
    ///
    /// # Errors
    ///
    /// What reading the record's side record refuses.
    pub fn read_holding(&self, name: crate::types::NodeId) -> Result<Option<crate::arena::ReadIdentity>, ArenaError> {
        let built = self.written().built();
        built.readable()?;
        let record = Address(name.address());
        if !built.read_record(record) {
            return Ok(None);
        }
        Ok(built.read_identity(crate::arena::RunNodes::read_of(&*built, record)?))
    }
}

impl<G: RecordGrammar> Engine<G> {
    /// One batch of the walk `ParsedTree::descendants` makes under the node
    /// `from` names among the records the read `read` left in the engine's
    /// built arena, each node it finds and its start named past the call,
    /// with the route from the start to each (`crate::query::BatchRoutes`).
    ///
    /// # Errors
    ///
    /// A read no longer live, a name of a record it did not leave, and what
    /// the walk refuses.
    #[allow(clippy::too_many_arguments, reason = "the read and the walk's start, then its filters, then where it stops")]
    pub fn descendants_of(
        &self,
        read: crate::arena::ReadIdentity,
        from: crate::query::NamedAddress,
        kinds: &[KindId],
        plan: Option<&crate::query::Plan>,
        resume: Option<&[crate::types::ChildPosition]>,
        limit: u32,
        depth: Option<u32>,
    ) -> Result<crate::query::NamedBatch, String> {
        use crate::query::{NamedBatch, NamedCoordinate, NamedItem, NamedLeaf};
        let built = self.written().built();
        built.readable().map_err(|e| e.to_string())?;
        let tree = self.records_of(&built, read, from.name())?;
        let mut nodes = crate::engine::Backing::nodes(&tree);
        let index = tree.address_index(&mut nodes, from)?;
        let (found, resume) = crate::engine::Backing::descendants_under(&tree, &mut nodes, index, kinds, plan, resume, limit, depth)?;
        let named = |index: NodeIndex| tree.name_at(index).ok_or_else(|| format!("the walk found node {}, which its records do not name", index.0));
        let ctx = crate::engine::Backing::read_ctx(&tree);
        let origin = named(index)?;
        let mut routes = tree.routes_from(origin, found.len());
        let items = found
            .into_iter()
            .map(|item| match item {
                crate::engine::Descendant::Node(kid) => {
                    let name = named(kid.index)?;
                    routes.node(kid.index, name).map_err(|e| e.to_string())?;
                    Ok(match super::cell::site_text_ref(&*built, name).map_err(|e| e.to_string())? {
                        Some(text) => NamedItem::Leaf(NamedLeaf { name, text_ref: text.0 }),
                        None => NamedItem::Node(NamedCoordinate { name, span: kid.span(), kind: ctx.stamped_kind(kid.grammar, kid.display) }),
                    })
                }
                crate::engine::Descendant::Unit(kind) => {
                    routes.unit();
                    Ok(NamedItem::Unit(kind))
                }
            })
            .collect::<Result<_, String>>()?;
        let crate::query::BatchRoutes { prefixes, routes } = routes.finish();
        Ok(NamedBatch { items, resume, origin, prefixes, routes })
    }

    /// The records of the read `read` in `built`, as one call over the node
    /// `name` names reads them.
    fn records_of<'a>(&'a self, built: &'a crate::arena::ArenaChunks, read: crate::arena::ReadIdentity, name: crate::types::NodeId) -> Result<crate::engine::Records<'a, G>, String> {
        crate::engine::Records::in_read(self, built, read, Address(name.address()))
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
    pub fn plan_holds_of(&self, read: crate::arena::ReadIdentity, addresses: &[crate::query::NamedAddress], plan: &crate::query::Plan) -> Result<Vec<bool>, String> {
        let Some(first) = addresses.first() else { return Ok(Vec::new()) };
        let built = self.written().built();
        built.readable().map_err(|e| e.to_string())?;
        let tree = self.records_of(&built, read, first.name())?;
        crate::engine::Backing::plan_holds_over(&tree, addresses, |nodes, address| tree.address_index(nodes, address), plan)
    }

    /// The built record at `at`, of the arena `arena`, rendered as a
    /// render root whose `changed` edges have no neighbour, under `ctx`, its
    /// line endings unspelled. The records it reaches are admitted first;
    /// each parsed tree a cell links is held from `trees` for the render,
    /// and every tree's source and every trivia entry's record are read
    /// through `ctx`'s table.
    ///
    /// # Errors
    ///
    /// `RenderError::Record` for an address naming no record and for words
    /// `admit` refuses, `RenderError::Coordinate` for a linked tree `trees`
    /// does not hold, else what the record's render refuses.
    pub fn render_arena(
        &self,
        arena: &dyn ArenaRead,
        at: Address,
        changed: ChangedEdges,
        trees: &ReadSources<'_, G>,
        ctx: &RenderContext<'_>,
    ) -> Result<Vec<u8>, RenderError> {
        let root = admitted_root::<G>(arena, at, changed, trees)?;
        G::render_record(self.grammar(), root, None, arena, self.written(), ctx)
    }
    /// The record at `at` of the engine's built arena `built`, a built one
    /// or one a read left, rendered under `options` as a render root whose
    /// `changed` edges have no neighbour, its line endings unspelled, from
    /// the arena alone: a built
    /// record is admitted first, and the tree over each source the render
    /// reaches is made for the call; through the sources' templates when
    /// `templates`.
    ///
    /// # Errors
    ///
    /// `RenderError::Record` for an address naming no record and for words
    /// `admit` refuses, a side's built record `entries` refuses, else what
    /// the record's render refuses.
    pub fn render_at(&self, built: &super::ArenaChunks, at: Address, changed: ChangedEdges, options: &crate::options::ResolvedOptions, templates: bool, entries: crate::engine::AdmitEntry) -> Result<Vec<u8>, RenderError> {
        let root = root_at::<G>(built, at, changed)?;
        let trees = crate::engine::SourceRecords::new(self, built, entries);
        let read = ReadSources::over(&trees);
        let through = crate::render::ThroughTemplates(&read);
        let sources: &dyn crate::render::SourceTable = if templates { &through } else { &read };
        G::render_record(self.grammar(), root, Some(built), built, self.written(), &RenderContext::new(options, sources))
    }

    /// The lone built leaf of `kind` whose `TextRef` is at `text` in the
    /// engine's built arena `built`, rendered under `options` as a render
    /// root whose `changed` edges have no neighbour, its line endings
    /// unspelled, with the sides `store` holds for it: a root has no site,
    /// so its sides come with the call (`TriviaStore::root_leaf`). The tree
    /// over each source a side's entry reaches is made for the call.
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
        G::render_record(self.grammar(), CellAt { cell, node: None, site: None }, Some(built), built, store, &RenderContext::new(options, &read))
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
/// in the side that holds it, under `ctx`: admitted, the parsed trees it
/// links held from `trees`, and rendered as the record its grammar renders
/// as an entry (`RecordGrammar::render_entry`), its sides from `store`.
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
    trees: &ReadSources<'_, G>,
    ctx: &RenderContext<'_>,
    w: &mut dyn RenderSink,
) -> RenderResult {
    if arena.header_kind(record.at).map_err(RenderError::Record)? != record.kind {
        return Err(RenderError::Record(ArenaError::Malformed { what: "trivia entry kind", word: u32::from(record.kind.0) }));
    }
    let root = admitted_root::<G>(arena, record.at, ChangedEdges::default(), trees)?;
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
/// left, a parsed leaf in one, or a built record, written into `w` as a
/// render writes a node whose own inner side a write replaced, under `ctx`,
/// from the arena alone (`named_root`): through its template, as the record
/// its grammar renders where `w` stands (`RecordGrammar::render_entry`), its
/// sides from `store`. Given the facet `facet` its holder chose, it renders
/// through its record in that facet (`RenderContext::root_facet`), through
/// templates (`ThroughTemplates`), since its source bytes hold another.
///
/// # Errors
///
/// `RenderError::Record` for a name naming no node, else what the node's
/// render refuses.
pub(crate) fn render_named_at<G: RecordGrammar>(grammar: G, built: &super::ArenaChunks, id: crate::types::NodeId, facet: Option<&str>, store: &TriviaStore<G::Trivia>, ctx: &RenderContext<'_>, w: &mut dyn RenderSink) -> RenderResult {
    let root = named_root::<G>(built, id)?;
    let Some(facet) = facet else { return G::render_entry(grammar, root, Some(built), built, store, ctx, w) };
    let through = crate::render::ThroughTemplates(ctx.sources);
    G::render_entry(grammar, root, Some(built), built, store, &RenderContext { sources: &through, root_facet: Some(facet), ..*ctx }, w)
}

/// A node of an arena as the root of a render of its own, and what reads
/// it: the arena and the store of its written sides.
#[derive(Clone, Copy)]
pub struct RecordRoot<'a> {
    pub(crate) root: CellAt,
    pub(crate) arena: &'a dyn ArenaRead,
    pub(crate) store: &'a dyn std::any::Any,
}

/// The node `id` names in `built` as a render root: a record (`root_at`),
/// or a parsed leaf, the cell at its site of the record a read left that
/// holds it.
///
/// # Errors
///
/// `RenderError::Record` for a name naming no node.
pub(crate) fn named_root<G: RecordGrammar>(built: &super::ArenaChunks, id: crate::types::NodeId) -> Result<CellAt, RenderError> {
    let holder = Address(id.address());
    let Some([word, item]) = id.site() else { return root_at::<G>(built, holder, ChangedEdges::default()) };
    let cell = super::site::cell_at(built, holder, G::shape, super::site::CellSite { word, item })
        .map_err(RenderError::Record)?
        .ok_or(RenderError::Record(ArenaError::Malformed { what: "named leaf item", word: item }))?;
    Ok(CellAt { cell, node: Some(crate::types::NodeId::record(holder.0)), site: None })
}

/// The record at `at` of the engine's built arena `built` as a render root
/// whose `changed` edges have no neighbour: a record a read left names its
/// source, and a built one is admitted.
fn root_at<G: RecordGrammar>(built: &super::ArenaChunks, at: Address, changed: ChangedEdges) -> Result<CellAt, RenderError> {
    let kind = built.header_kind(at).map_err(RenderError::Record)?;
    let node = if built.read_record(at) {
        Some(crate::types::NodeId::record(at.0))
    } else {
        admit(built, at, G::shape).map_err(RenderError::Record)?;
        None
    };
    Ok(CellAt { cell: Cell::Child { kind, at, changed }, node, site: None })
}

fn admitted_root<G: RecordGrammar>(arena: &dyn ArenaRead, at: Address, changed: ChangedEdges, trees: &ReadSources<'_, G>) -> Result<CellAt, RenderError> {
    let kind = arena.header_kind(at).map_err(RenderError::Record)?;
    let linked = admit(arena, at, G::shape).map_err(RenderError::Record)?;
    for id in linked {
        let node = crate::slot::NodeIdOrCoordinate::of(id);
        trees.holding(node).ok_or_else(|| node.unknown())?;
    }
    Ok(CellAt { cell: Cell::Child { kind, at, changed }, node: None, site: None })
}
