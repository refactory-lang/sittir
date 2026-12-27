//! `SlotValue` — the single carrier every node slot position holds.
//!
//! A slot's content is either in the tree — a coordinate the sink slices
//! from the source the engine still holds — or in the message, a node
//! the render pipeline rebuilds from its own `_<slot>` storage. Free text is
//! not a third shape: a slot whose members render from their own text admits
//! a `VerbatimNode`, and everywhere else a bare string is an error.

use crate::heap::HeapBytes;
use crate::engine::encode_handle;
use crate::render::{CoordinateError, SourceTable};
use crate::types::Span;

/// Where an untouched node's bytes live: the tree that holds it, its
/// descendant index there and the byte span inside that tree's source. A pure
/// value; the source is looked up through the render context at the moment of
/// use. The wire packs the tree and the index into one `$treeHandle`
/// (`encode_handle`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NodeCoordinate {
    pub tree: crate::types::TreeId,
    pub index: crate::types::NodeIndex,
    /// `index + descendant_count()`: the node's subtree is the indexes
    /// `[index, end)`.
    pub end: crate::types::NodeIndex,
    pub span: Span,
    /// The kind the reader stamped on the node, when the wire carries it. A
    /// handle names a tree position, which for trivia is its owner's, so the
    /// stamp is the kind's source whenever it is present.
    pub kind: Option<crate::types::KindId>,
    /// The edge seams of the kind this coordinate names, filled by the prepare
    /// walk so a verbatim slice meets its neighbours like a rendered node does.
    pub edges: Option<CoordinateEdges>,
    /// What the coordinate carries past its place in a tree
    /// (`CoordinateCarried`), behind one pointer, so a coordinate that
    /// carries nothing pays only that pointer.
    pub carried: Option<Box<CoordinateCarried>>,
}

impl HeapBytes for NodeCoordinate {
    fn heap_bytes(&self) -> usize {
        let Self { tree: _, index: _, end: _, span: _, kind: _, edges, carried } = self;
        edges.heap_bytes() + carried.heap_bytes()
    }
}

/// What a coordinate carries past its place in a tree, kept off the read's
/// own path in one box (`NodeCoordinate::carried`): what JavaScript wrote on
/// a coordinate it sent back, the node's name where its records outlive
/// its tree, and the facet its holder gave it. A coordinate a tree's read
/// built carries none of them.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct CoordinateCarried {
    /// The edges whose neighbour a built holder changed (`$_layout.changed`):
    /// the node's sides there drop their layout runs.
    pub changed: ChangedEdges,
    /// The node's name where its records outlive its tree
    /// (`ReadCtx::names`): `tree` and `index` name it for one call only.
    pub name: Option<crate::types::NodeId>,
    /// The derived facet the delimiter token its name names renders in,
    /// which its holder's prepare chose (`delimiters::fill`).
    pub(crate) facet: Option<String>,
}

impl HeapBytes for CoordinateCarried {
    fn heap_bytes(&self) -> usize {
        let Self { changed: ChangedEdges { leading: _, trailing: _ }, name: _, facet } = self;
        facet.as_ref().map_or(0, String::capacity)
    }
}

/// The edges of a node whose neighbour is not the one its source had there.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ChangedEdges {
    pub leading: bool,
    pub trailing: bool,
}

impl ChangedEdges {
    /// The edges changed on `self` or on `other`.
    #[must_use]
    pub fn or(self, other: Self) -> Self {
        Self { leading: self.leading || other.leading, trailing: self.trailing || other.trailing }
    }

    /// Whether the edge `side` lies on changed.
    #[must_use]
    pub fn on(self, side: crate::trivia_table::TriviaSide) -> bool {
        use crate::trivia_table::TriviaSide;
        match side {
            TriviaSide::Leading => self.leading,
            TriviaSide::Trailing => self.trailing,
            TriviaSide::Inner => false,
        }
    }
}

/// One edge seam's resolved arm and the strength it carries into the writer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SeamArm {
    pub arm: crate::types::KindId,
    pub strength: crate::spacing::SeamStrength,
}

impl HeapBytes for SeamArm {
    fn heap_bytes(&self) -> usize {
        let Self { arm: _, strength: _ } = self;
        0
    }
}

/// The seams a kind writes before and after itself.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CoordinateEdges {
    pub before: Option<SeamArm>,
    pub after: Option<SeamArm>,
}

impl HeapBytes for CoordinateEdges {
    fn heap_bytes(&self) -> usize {
        let Self { before, after } = self;
        before.heap_bytes() + after.heap_bytes()
    }
}

/// A parsed node as a source table is asked about it and a render writes it:
/// in arena storage its `NodeId`, with what its place in its holder gives it,
/// and in object storage its coordinate. A node's span and kind stay on its
/// record and are read through the id (`SourceTable::span_of`, `stamp_of`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NodeIdOrCoordinate<'c> {
    NodeId {
        id: crate::types::NodeId,
        /// The seams prepare gave the node at its site.
        edges: Option<CoordinateEdges>,
        /// The edges whose neighbour its holder changed.
        changed: ChangedEdges,
        /// The derived facet its holder gave it, which it renders in
        /// through its record.
        facet: Option<&'c str>,
    },
    Coordinate(&'c NodeCoordinate),
}

/// A `NodeIdOrCoordinate` that outlives the borrow it was named by.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum NodeIdOrOwnedCoordinate {
    NodeId(crate::types::NodeId),
    Coordinate(NodeCoordinate),
}

impl NodeIdOrOwnedCoordinate {
    /// The node this names, with nothing its place would give it.
    #[must_use]
    pub fn at(&self) -> NodeIdOrCoordinate<'_> {
        match self {
            Self::NodeId(id) => NodeIdOrCoordinate::of(*id),
            Self::Coordinate(coord) => coord.into(),
        }
    }
}

impl From<NodeIdOrCoordinate<'_>> for NodeIdOrOwnedCoordinate {
    fn from(at: NodeIdOrCoordinate<'_>) -> Self {
        match at {
            NodeIdOrCoordinate::NodeId { id, .. } => Self::NodeId(id),
            NodeIdOrCoordinate::Coordinate(coord) => Self::Coordinate(coord.clone()),
        }
    }
}

/// A coordinate that names its node (`NodeCoordinate::name`) is that name,
/// with its edges and facet; its tree and index mean nothing.
impl<'c> From<&'c NodeCoordinate> for NodeIdOrCoordinate<'c> {
    fn from(coord: &'c NodeCoordinate) -> Self {
        match coord.name() {
            Some(id) => Self::NodeId { id, edges: coord.edges, changed: coord.changed(), facet: coord.facet() },
            None => Self::Coordinate(coord),
        }
    }
}

impl<'c> NodeIdOrCoordinate<'c> {
    /// The node `id` names, with nothing its place would give it.
    #[must_use]
    pub fn of(id: crate::types::NodeId) -> Self {
        Self::NodeId { id, edges: None, changed: ChangedEdges::default(), facet: None }
    }

    /// The derived facet the node's holder gave it.
    #[must_use]
    pub(crate) fn facet(self) -> Option<&'c str> {
        match self {
            Self::NodeId { facet, .. } => facet,
            Self::Coordinate(coord) => coord.facet(),
        }
    }

    /// The tree of a coordinate; none for a node named by its id.
    #[must_use]
    pub fn tree(self) -> Option<crate::types::TreeId> {
        match self {
            Self::NodeId { .. } => None,
            Self::Coordinate(coord) => Some(coord.tree),
        }
    }

    /// The seams the node's holder gave it.
    #[must_use]
    pub fn edges(self) -> Option<CoordinateEdges> {
        match self {
            Self::NodeId { edges, .. } => edges,
            Self::Coordinate(coord) => coord.edges,
        }
    }

    /// The edges whose neighbour the node's holder changed.
    #[must_use]
    pub fn changed(self) -> ChangedEdges {
        match self {
            Self::NodeId { changed, .. } => changed,
            Self::Coordinate(coord) => coord.changed(),
        }
    }

    /// What names the node across a render: its id, or its tree and index
    /// packed as one handle.
    pub fn key(self) -> Result<crate::types::NodeId, crate::types::TreeHandle> {
        match self {
            Self::NodeId { id, .. } => Ok(id),
            Self::Coordinate(coord) => Err(coord.handle()),
        }
    }

    /// The kind a coordinate says its node was read as; none for a node named by its id.
    pub(crate) fn own_kind(self) -> Option<crate::types::KindId> {
        match self {
            Self::NodeId { .. } => None,
            Self::Coordinate(coord) => coord.kind,
        }
    }

    /// The node's bytes, where `sources` holds it.
    #[must_use]
    pub fn span(self, sources: &dyn SourceTable) -> Option<Span> {
        match self {
            Self::NodeId { .. } => sources.span_of(self),
            Self::Coordinate(coord) => Some(coord.span),
        }
    }

    /// The kind the read stamped on the node.
    #[must_use]
    pub fn stamp(self, sources: &dyn SourceTable) -> Option<crate::types::KindId> {
        match self {
            Self::NodeId { .. } => sources.stamp_of(self),
            Self::Coordinate(_) => self.own_kind(),
        }
    }

    /// The kind this names: the read's stamp, else the node's own kind in
    /// `sources`.
    pub fn kind_in(self, sources: &dyn SourceTable) -> Option<crate::types::KindId> {
        self.stamp(sources).or_else(|| sources.kind_of(self))
    }

    fn refusal(self, detail: String) -> CoordinateError {
        match self {
            Self::NodeId { id, .. } => CoordinateError::Node { id, detail },
            Self::Coordinate(coord) => CoordinateError::BadSpan { handle: coord.handle(), detail },
        }
    }

    /// Why `sources` holds no source for this node.
    #[must_use]
    pub fn unknown(self) -> CoordinateError {
        match self {
            Self::NodeId { id, .. } => CoordinateError::Node { id, detail: "no source of a read holds this node".to_owned() },
            Self::Coordinate(coord) => CoordinateError::UnknownTree { handle: coord.handle(), tree_id: coord.tree },
        }
    }

    /// The bytes this names, or why the table cannot give them.
    pub fn resolve(self, sources: &dyn SourceTable) -> Result<&[u8], CoordinateError> {
        let (source, span) = self.located(sources)?;
        Ok(&source[span.range()])
    }

    /// The source this names bytes of, and the span they stand at, whole
    /// characters of it, or why the table cannot give them.
    pub(crate) fn located(self, sources: &dyn SourceTable) -> Result<(&[u8], Span), CoordinateError> {
        let source = sources.source_of(self).ok_or_else(|| self.unknown())?;
        let span = self.span(sources).ok_or_else(|| self.unknown())?;
        if crate::utf8::span(source, span.range()).is_none() {
            return Err(self.refusal(format!("span {}..{} is not a character range of its source of {} bytes", span.start, span.end, source.len())));
        }
        Ok((source, span))
    }

    /// Write this node's bytes between its kind's edge seams and what the
    /// templates along its edges place there (`RenderSink::boundary`), as a
    /// rendered node of the same kind writes them. `adjacent` drops the
    /// leading seam for a position that forbids whitespace before it.
    pub fn write_between_edges(self, w: &mut dyn crate::render::RenderSink, adjacent: bool) -> Result<(), crate::render::RenderError> {
        write_edged(self.edges(), adjacent, w, |w| {
            w.boundary(self, crate::options::Side::Before);
            w.slice(self)?;
            w.boundary(self, crate::options::Side::After);
            Ok(())
        })?;
        w.end_lines_after(self);
        Ok(())
    }
}

/// `body` between the seams `edges` place, tight before it when `adjacent`.
fn write_edged(edges: Option<CoordinateEdges>, adjacent: bool, w: &mut dyn crate::render::RenderSink, body: impl FnOnce(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult) -> crate::render::RenderResult {
    if adjacent {
        w.seam(crate::layout_kinds::LayoutKinds::TIGHT);
    } else if let Some(seam) = edges.and_then(|e| e.before) {
        w.seam_arm(seam);
    }
    body(w)?;
    if let Some(seam) = edges.and_then(|e| e.after) {
        w.seam_arm(seam);
    }
    Ok(())
}

/// A render body's writes for one parsed unit: its text goes as a source
/// token's bytes, and the sites its template places around it as they are.
#[cfg(feature = "arena")]
struct UnitBytes<'w> {
    w: &'w mut dyn crate::render::RenderSink,
    kind: crate::types::KindId,
    wrote: bool,
}

#[cfg(feature = "arena")]
impl crate::render::RenderSink for UnitBytes<'_> {
    fn text_bytes(&mut self, s: &[u8]) -> crate::render::RenderResult {
        self.wrote = true;
        self.w.unit_text(self.kind, s)
    }
    fn join_arm(&mut self, arm: crate::render::JoinArm) {
        self.w.join_arm(arm);
    }
    fn site(&mut self, kind: crate::types::KindId) {
        self.w.site(kind);
    }
    fn site_at(&mut self, site: crate::types::SiteId) {
        self.w.site_at(site);
    }
    fn separator_at(&mut self, site: crate::types::SiteId) {
        self.w.separator_at(site);
    }
    fn list_open(&mut self, trailing_if_broken: bool) -> bool {
        self.w.list_open(trailing_if_broken)
    }
    fn list_gap(&mut self, place: crate::output::ListPlace, site: Option<crate::types::SiteId>) {
        self.w.list_gap(place, site);
    }
    fn list_close(&mut self) {
        self.w.list_close();
    }
    fn trailing_if_broken(&mut self, token: &str, tail: Option<crate::types::SiteId>) -> crate::render::RenderResult {
        self.w.trailing_if_broken(token, tail)
    }
    fn edge(&mut self, kind: crate::types::KindId, side: crate::options::Side, stamped: Option<crate::options::EdgeArm>) {
        self.w.edge(kind, side, stamped);
    }
    fn root_edge(&mut self, kind: crate::types::KindId, side: crate::options::Side, stamped: Option<crate::options::EdgeArm>, flank: bool) {
        self.w.root_edge(kind, side, stamped, flank);
    }
    fn seam(&mut self, _: crate::layout_kinds::LayoutKinds) {}
    fn indent(&mut self) {}
    fn dedent(&mut self, _: crate::layout_kinds::LayoutKinds) {}
    fn ends_line(&self) -> bool {
        self.w.ends_line()
    }
    fn seat_trailing(&mut self) -> crate::render::RenderResult {
        Ok(())
    }
    fn defer_trailing(&mut self, render: &mut dyn FnMut(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult) -> crate::render::RenderResult {
        render(self)
    }
    fn splice(&mut self, _: crate::layout::BaseSlice<'_>, body: &mut dyn FnMut(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult) -> crate::render::RenderResult {
        body(self)
    }
    fn splice_slot(&mut self, _: crate::layout::BaseSlice<'_>, _: &str, _: crate::types::ItemIndex, body: &mut dyn FnMut(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult) -> crate::render::RenderResult {
        body(self)
    }
}

/// Write a parsed unit of `kind` that no row names, as a coordinate's bytes
/// are written: the text `body` writes, and for a zero-width unit only the
/// seam it stands for (`RenderSink::unit_seam`).
///
/// # Errors
///
/// What writing its text refuses.
#[cfg(feature = "arena")]
pub(crate) fn write_parsed_unit(kind: crate::types::KindId, edges: Option<CoordinateEdges>, adjacent: bool, w: &mut dyn crate::render::RenderSink, body: impl FnOnce(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult) -> crate::render::RenderResult {
    write_edged(edges, adjacent, w, |w| {
        let mut bytes = UnitBytes { w: &mut *w, kind, wrote: false };
        body(&mut bytes)?;
        if !bytes.wrote {
            w.unit_text(kind, b"")?;
        }
        w.unit_seam(kind);
        Ok(())
    })?;
    w.end_line_after(kind);
    Ok(())
}

impl NodeCoordinate {
    #[must_use]
    pub fn new(tree: crate::types::TreeId, index: crate::types::NodeIndex, end: crate::types::NodeIndex, span: Span) -> Self {
        Self {
            tree,
            index,
            end,
            span,
            kind: None,
            edges: None,
            carried: None,
        }
    }

    /// The edges whose neighbour JavaScript changed (`CoordinateCarried::changed`).
    pub fn changed(&self) -> ChangedEdges {
        self.carried.as_ref().map_or_else(ChangedEdges::default, |carried| carried.changed)
    }

    /// The node's name where its records outlive its tree
    /// (`CoordinateCarried::name`).
    #[must_use]
    pub fn name(&self) -> Option<crate::types::NodeId> {
        self.carried.as_ref().and_then(|carried| carried.name)
    }

    /// The derived facet its holder gave the node (`CoordinateCarried::facet`).
    #[must_use]
    pub(crate) fn facet(&self) -> Option<&str> {
        self.carried.as_ref().and_then(|carried| carried.facet.as_deref())
    }

    /// The coordinate with `changed` for the edges whose neighbour changed.
    #[must_use]
    pub fn with_changed(self, changed: ChangedEdges) -> Self {
        let carried = CoordinateCarried { changed, ..self.carried() };
        self.carrying(carried)
    }

    /// The coordinate naming its node `name` past the call.
    #[must_use]
    pub fn named(self, name: Option<crate::types::NodeId>) -> Self {
        let carried = CoordinateCarried { name, ..self.carried() };
        self.carrying(carried)
    }

    /// The node renders in the derived facet `facet`.
    pub fn set_facet(&mut self, facet: Option<String>) {
        let carried = CoordinateCarried { facet, ..self.carried() };
        self.carried = Self::boxed(carried);
    }

    fn carried(&self) -> CoordinateCarried {
        self.carried.as_deref().cloned().unwrap_or_default()
    }

    fn carrying(self, carried: CoordinateCarried) -> Self {
        Self { carried: Self::boxed(carried), ..self }
    }

    fn boxed(carried: CoordinateCarried) -> Option<Box<CoordinateCarried>> {
        (carried != CoordinateCarried::default()).then(|| Box::new(carried))
    }

    /// The tree and the index packed as one handle: the wire's `$treeHandle`.
    #[must_use]
    pub fn handle(&self) -> crate::types::TreeHandle {
        encode_handle(self.tree, self.index)
    }

    /// The kind this coordinate names: the reader's stamp when it carries one,
    /// else the node its handle resolves to in `sources`.
    pub fn kind_in(&self, sources: &dyn crate::render::SourceTable) -> Option<crate::types::KindId> {
        NodeIdOrCoordinate::from(self).kind_in(sources)
    }

    /// The bytes this coordinate names, or why the table cannot give them.
    pub fn resolve<'s>(&self, sources: &'s dyn SourceTable) -> Result<&'s [u8], CoordinateError> {
        NodeIdOrCoordinate::from(self).resolve(sources)
    }
}

/// One slot position's value: the tree it came from, or the value to build.
///
/// `ADJACENT` mirrors the grammar's `immediate` stamp for this position:
/// when every scalar-capable source of the slot forbids preceding
/// whitespace, the write suppresses the seam space the spacing writer would
/// otherwise insert. It is a slot fact, not a wire fact, so it rides on the
/// type rather than the value.
#[derive(Debug, Clone)]
pub enum SlotValue<T, const ADJACENT: bool = false> {
    /// The content is in the tree: the sink slices it from the source the
    /// engine still holds, between the node's leading and trailing sides
    /// (`RenderSink::sides`).
    Coord(NodeCoordinate),
    /// The content is in this message.
    Node(T),
}

impl<T: HeapBytes, const ADJACENT: bool> HeapBytes for SlotValue<T, ADJACENT> {
    fn heap_bytes(&self) -> usize {
        match self {
            Self::Coord(coord) => coord.heap_bytes(),
            Self::Node(node) => node.heap_bytes(),
        }
    }
}

impl<T, const ADJACENT: bool> SlotValue<T, ADJACENT> {
    /// The node this slot holds, or `None` when it holds a coordinate.
    pub fn node(&self) -> Option<&T> {
        match self {
            Self::Node(t) => Some(t),
            Self::Coord(_) => None,
        }
    }

    /// The coordinate this slot holds, or `None` when it holds a value.
    pub fn coord(&self) -> Option<&NodeCoordinate> {
        match self {
            Self::Coord(coord) => Some(coord),
            Self::Node(_) => None,
        }
    }
}

/// Two slot values are equal when they hold equal nodes, or
/// coordinates naming the same node: the same tree, span and kind, or the
/// same name, with the same changed edges and facet. A coordinate may
/// address its node by any index its tree answers.
impl<T: PartialEq, const ADJACENT: bool> PartialEq for SlotValue<T, ADJACENT> {
    fn eq(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::Node(a), Self::Node(b)) => a == b,
            (Self::Coord(a), Self::Coord(b)) => {
                let same = match (a.name(), b.name()) {
                    (Some(one), Some(other)) => one == other,
                    (None, None) => a.tree == b.tree && a.span == b.span && a.kind == b.kind,
                    _ => false,
                };
                same && a.changed() == b.changed() && a.facet() == b.facet()
            }
            _ => false,
        }
    }
}

impl<T: crate::render::Render, const ADJACENT: bool> crate::render::Render
    for SlotValue<T, ADJACENT>
{
    fn render(&self, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        match self {
            Self::Coord(coord) => write_coordinate(coord.into(), ADJACENT, w),
            Self::Node(t) => t.render(w),
        }
    }
}

/// Write a node's bytes, framed by its frames as nested rendered owners are
/// (`RenderSink::frames`, `render_framed`), the outermost naming the node,
/// unless that node's frame is already open (`RenderSink::in_frame_of`); its
/// kind's edges are its own (`NodeIdOrCoordinate::write_between_edges`). A
/// node its holder gave a facet, and a built record, have no bytes to copy:
/// each renders through its record (`RenderSink::render_through_template`).
pub fn write_coordinate(at: NodeIdOrCoordinate<'_>, adjacent: bool, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
    if at.facet().is_some() || w.is_built(at) {
        return w.render_through_template(at);
    }
    if w.in_frame_of(at) {
        return at.write_between_edges(w, adjacent);
    }
    let frames = w.frames(at)?.into_vec();
    write_framed(&frames, Some(at), at, adjacent, w)
}

/// Write a node's bytes framed by `frames`, outermost first, the outermost
/// opening `origin`'s frame (`write_coordinate`).
pub(crate) fn write_framed(
    frames: &[Box<dyn crate::trivia::FramedTrivia>],
    origin: Option<NodeIdOrCoordinate<'_>>,
    at: NodeIdOrCoordinate<'_>,
    adjacent: bool,
    w: &mut dyn crate::render::RenderSink,
) -> crate::render::RenderResult {
    match frames.split_first() {
        None => at.write_between_edges(w, adjacent),
        Some((frame, inner)) => crate::layout::render_framed(
            Some(&**frame),
            crate::options::Edges::default(),
            None,
            origin,
            crate::layout::TriviaRole::Owner,
            w,
            |w| write_framed(inner, None, at, adjacent, w),
        ),
    }
}

/// `napi_typeof` without the `type_of!` macro, which expands to a bare
/// `check_status!` that would have to be in scope at every call site.
///
/// # Safety
/// `napi_val` must be a live value in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn node_value_type(
    env: ::napi::sys::napi_env,
    napi_val: ::napi::sys::napi_value,
) -> ::napi::Result<::napi::ValueType> {
    // SAFETY: this fn requires `napi_val` to be live in `env`.
    unsafe { raw_typeof(env, napi_val) }.map(::napi::ValueType::from)
}

/// The JavaScript `typeof` of a value, for a refusal to name: `bigint` among
/// them, which `napi::ValueType` reads as `Unknown`.
///
/// # Safety
/// `napi_val` must be a live value in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn js_type_name(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<&'static str> {
    use ::napi::sys::ValueType as T;
    /// `napi_bigint`, which napi-sys declares only under its `napi6` feature.
    const BIGINT: ::napi::sys::napi_valuetype = 9;
    // SAFETY: this fn requires `napi_val` to be live in `env`.
    Ok(match unsafe { raw_typeof(env, napi_val)? } {
        T::napi_undefined => "undefined",
        T::napi_null => "null",
        T::napi_boolean => "boolean",
        T::napi_number => "number",
        T::napi_string => "string",
        T::napi_symbol => "symbol",
        T::napi_object => "object",
        T::napi_function => "function",
        T::napi_external => "external",
        BIGINT => "bigint",
        _ => "value of an unknown type",
    })
}

#[cfg(feature = "napi-bindings")]
unsafe fn raw_typeof(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<::napi::sys::napi_valuetype> {
    let mut value_type = 0;
    // SAFETY: its callers, `node_value_type` and `js_type_name`, require `napi_val` to be live in `env`.
    let status = unsafe { ::napi::sys::napi_typeof(env, napi_val, &raw mut value_type) };
    if status != ::napi::sys::Status::napi_ok {
        return Err(::napi::Error::new(
            ::napi::Status::from(status),
            "napi_typeof failed".to_owned(),
        ));
    }
    Ok(value_type)
}

/// A slot's value decoded by the wire codec's loop (`codec::Codec`).
#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode, const ADJACENT: bool> ::napi::bindgen_prelude::FromNapiValue
    for SlotValue<T, ADJACENT>
{
    unsafe fn from_napi_value(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Self> {
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        unsafe { crate::codec::decode::<T::Trivia, Self>(env, napi_val) }
    }
}

/// A slot's value encoded by the wire codec's loop (`codec::Codec`).
#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode, const ADJACENT: bool> ::napi::bindgen_prelude::ToNapiValue
    for SlotValue<T, ADJACENT>
{
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        // SAFETY: napi calls `to_napi_value` with a live `env`.
        unsafe { crate::codec::encode::<T::Trivia, Self>(env, val) }
    }
}

/// The coordinate the object `napi_val` spells, `{ $treeHandle, $end, $span,
/// $type?, $_layout?: { gap?, changed? } }`, or a node of an arena by its
/// name, `{ $node, $site?, $span?, $type?, $_layout? }` (`named_to_napi`'s
/// object; a built record has no span), or `None` when it carries neither
/// `$treeHandle` nor `$node`.
/// A `$treeHandle` without a `$span` or an `$end` is refused, and so is a
/// `$node` and `$site` that name no node.
///
/// # Safety
/// `napi_val` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub(crate) unsafe fn coordinate_from_napi(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Option<NodeCoordinate>> {
    use crate::boundary::property;
    // SAFETY: this fn requires `napi_val` to be a live object in `env`.
    let Some(handle) = (unsafe { property::<f64>(env, napi_val, c"$treeHandle")? }) else {
        // SAFETY: as above.
        return unsafe { named_from_napi(env, napi_val) };
    };
    let handle = crate::napi_engine::checked_index(handle, "$treeHandle")?;
    // SAFETY: this fn requires `napi_val` to be a live object in `env`.
    let span: Span = unsafe { property(env, napi_val, c"$span")? }
        .ok_or_else(|| ::napi::Error::from_reason(format!("coordinate with $treeHandle {handle} carries no $span")))?;
    // SAFETY: this fn requires `napi_val` to be a live object in `env`.
    let end: crate::types::NodeIndex = unsafe { property(env, napi_val, c"$end")? }
        .ok_or_else(|| ::napi::Error::from_reason(format!("coordinate with $treeHandle {handle} carries no $end")))?;
    // SAFETY: this fn requires `napi_val` to be a live object in `env`.
    let kind: Option<crate::types::KindId> = unsafe { property(env, napi_val, c"$type")? };
    // SAFETY: this fn requires `napi_val` to be a live object in `env`.
    let changed = match unsafe { property::<::napi::bindgen_prelude::Object>(env, napi_val, c"$_layout")? } {
        // SAFETY: `layout` was just read from `napi_val`, so it is live in `env`.
        Some(layout) => unsafe { property::<ChangedEdges>(env, ::napi::JsValue::raw(&layout), c"changed")?.unwrap_or_default() },
        None => ChangedEdges::default(),
    };
    let (tree, index) = crate::engine::decode_handle(crate::types::TreeHandle(handle));
    Ok(Some(NodeCoordinate { kind, ..NodeCoordinate::new(tree, index, end, span) }.with_changed(changed)))
}

/// The node of an arena `napi_val` names, `{ $node, $site?, $span?, $type?,
/// $_layout?: { changed? } }`, as a coordinate named by it whose tree and
/// index mean nothing, or `None` when it carries no `$node`.
///
/// # Safety
/// `napi_val` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
unsafe fn named_from_napi(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Option<NodeCoordinate>> {
    use crate::boundary::property;
    // SAFETY: this fn requires `napi_val` to be a live object in `env`.
    let Some(node) = (unsafe { property::<f64>(env, napi_val, c"$node")? }) else {
        return Ok(None);
    };
    let node = crate::napi_engine::checked_whole::<u32>(node, "$node")?;
    // SAFETY: as above.
    let site: Option<Vec<u32>> = unsafe { property(env, napi_val, c"$site")? };
    let name = match site.as_deref() {
        None => Some(crate::types::NodeId::record(node)),
        Some(&[word, item]) => crate::types::NodeId::try_leaf(node, word, item),
        Some(_) => None,
    }
    .ok_or_else(|| ::napi::Error::from_reason(format!("$node {node} and $site {site:?} name no node")))?;
    // SAFETY: as above.
    let span: Span = unsafe { property(env, napi_val, c"$span")? }.unwrap_or(Span { start: 0, end: 0 });
    // SAFETY: as above.
    let kind: Option<crate::types::KindId> = unsafe { property(env, napi_val, c"$type")? };
    // SAFETY: as above.
    let changed = match unsafe { property::<::napi::bindgen_prelude::Object>(env, napi_val, c"$_layout")? } {
        // SAFETY: `layout` was just read from `napi_val`, so it is live in `env`.
        Some(layout) => unsafe { property::<ChangedEdges>(env, ::napi::JsValue::raw(&layout), c"changed")?.unwrap_or_default() },
        None => ChangedEdges::default(),
    };
    let unnamed = NodeCoordinate::new(crate::types::TreeId(0), crate::types::NodeIndex(0), crate::types::NodeIndex(0), span);
    Ok(Some(NodeCoordinate { kind, ..unnamed }.named(Some(name)).with_changed(changed)))
}

/// `{ $treeHandle, $end, $span, $type? }`, the object `coordinate_from_napi`
/// reads back; for a coordinate that names its node past the call
/// (`NodeCoordinate::name`), `{ $node, $site?, $span, $type? }`, since its tree and
/// index mean nothing once the call ends. Its edges are the prepare walk's
/// and its gap JavaScript's, so neither crosses back.
#[cfg(feature = "napi-bindings")]
pub(crate) unsafe fn coordinate_to_napi(env: ::napi::sys::napi_env, coord: &NodeCoordinate) -> ::napi::Result<::napi::sys::napi_value> {
    use crate::boundary::{object_with_present, present};
    if let Some(name) = coord.name() {
        // SAFETY: its caller passes the live `env` napi gave `to_napi_value`.
        return unsafe { named_to_napi(env, name, coord.span, coord.kind) };
    }
    // SAFETY: its caller passes the live `env` napi gave `to_napi_value`.
    unsafe {
        object_with_present(env, &[
            present(env, c"$treeHandle", Some(coord.handle()))?,
            present(env, c"$end", Some(coord.end))?,
            present(env, c"$span", Some(coord.span))?,
            present(env, c"$type", coord.kind.map(|kind| u32::from(kind.0)))?,
        ])
    }
}

/// A node a read left, as it crosses to JavaScript by its name:
/// `{ $node, $site?, $span, $type? }`.
///
/// # Safety
///
/// `env` is the live environment napi gave its caller.
#[cfg(feature = "napi-bindings")]
pub(crate) unsafe fn named_to_napi(env: ::napi::sys::napi_env, name: crate::types::NodeId, span: Span, kind: Option<crate::types::KindId>) -> ::napi::Result<::napi::sys::napi_value> {
    use crate::boundary::{object_with_present, present};
    // SAFETY: its caller passes the live `env` napi gave `to_napi_value`.
    unsafe {
        object_with_present(env, &[
            present(env, c"$node", Some(name.address()))?,
            present(env, c"$site", name.site().map(|site| site.to_vec()))?,
            present(env, c"$span", Some(span))?,
            present(env, c"$type", kind.map(|kind| u32::from(kind.0)))?,
        ])
    }
}

/// `{ leading?, trailing? }`, each `true` for a changed edge.
#[cfg(feature = "napi-bindings")]
impl ::napi::bindgen_prelude::FromNapiValue for ChangedEdges {
    unsafe fn from_napi_value(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Self> {
        use crate::boundary::property;
        Ok(Self {
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            leading: unsafe { property::<bool>(env, napi_val, c"leading")? }.unwrap_or(false),
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            trailing: unsafe { property::<bool>(env, napi_val, c"trailing")? }.unwrap_or(false),
        })
    }
}

#[cfg(test)]
mod tests {
    use crate::spacing::SeamStrength;
    use crate::types::KindId;
    use super::SlotValue;
    use crate::engine::encode_handle;
    use crate::render::{render_to_string, Render, RenderResult, RenderSink, WhitespaceTable};
    use crate::render::{CoordinateError, SourceTable};
    use crate::slot::NodeCoordinate;
    use crate::spacing::{SpacingWriter, WordMatcher};

    #[test]
    fn an_optional_seam_arm_keeps_its_niche_in_four_bytes() {
        assert_eq!(std::mem::size_of::<super::SeamArm>(), 4);
        assert_eq!(std::mem::size_of::<Option<super::SeamArm>>(), 4);
    }
    use crate::types::Span;
    use std::collections::HashMap;
    use std::sync::Arc;

    struct Sources(HashMap<crate::types::TreeId, Arc<str>>);
    impl SourceTable for Sources {
        fn source_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
            self.0.get(&at.tree()?).map(|source| source.as_bytes())
        }
    }

    fn rendered_with(
        value: &dyn Render,
        sources: &Sources,
    ) -> Result<String, crate::render::RenderError> {
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident())
            .with_table(&TABLE)
            .with_indent("    ")
            .with_sources(sources);
        value.render(&mut w)?;
        w.finish()?;
        Ok(String::from_utf8(out).unwrap())
    }

    #[test]
    fn a_coordinate_renders_its_slice_of_its_own_tree() {
        let sources = Sources(HashMap::from([(crate::types::TreeId(3), Arc::from("let main() {}"))]));
        let coord = NodeCoordinate::new(crate::types::TreeId(3), crate::types::NodeIndex(0), crate::types::NodeIndex(1), Span { start: 4, end: 8 });
        assert_eq!(coord.handle(), encode_handle(crate::types::TreeId(3), crate::types::NodeIndex(0)));
        assert_eq!(coord.resolve(&sources), Ok(&b"main"[..]));
        let slot: SlotValue<Word> = SlotValue::Coord(coord);
        assert_eq!(rendered_with(&slot, &sources).unwrap(), "main");
        assert!(slot.coord().is_some());
    }

    #[test]
    fn an_adjacent_coordinate_slot_keeps_its_adjacency_through_the_sink() {
        struct LetX;
        impl Render for LetX {
            fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
                w.text("let")?;
                let slot: SlotValue<Word, true> = SlotValue::Coord(NodeCoordinate::new(
                    crate::types::TreeId(1),
                    crate::types::NodeIndex(0), crate::types::NodeIndex(1),
                    Span { start: 0, end: 1 },
                ));
                slot.render(w)
            }
        }
        let sources = Sources(HashMap::from([(crate::types::TreeId(1), Arc::from("x"))]));
        assert_eq!(rendered_with(&LetX, &sources).unwrap(), "letx");
    }

    struct Kinded(Sources);
    impl SourceTable for Kinded {
        fn source_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
            self.0.source_of(at)
        }
        fn kind_of(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<crate::types::KindId> {
            Some(crate::types::KindId(9))
        }
    }

    #[test]
    fn a_coordinate_meets_the_edge_seams_of_its_kind_like_a_rendered_node() {
        use crate::options::{EdgeSite, ResolvedOptions, SiteSpec};
        use crate::types::{EdgeRow, SiteId};
        use crate::prepare::{Prepare, RenderContext};
        const TIGHT: KindId = KindId(1);
        const SPACE: KindId = KindId(2);
        fn text_of(kind: KindId) -> &'static str {
            if kind == SPACE {
                " "
            } else {
                ""
            }
        }
        const EDGE_TABLE: WhitespaceTable = WhitespaceTable {
            text_of,
            indent: KindId(0),
            dedent: KindId(0), leaf_edges: &[], gaps: &[(1, KindId(1)), (2, KindId(2))]
        };
        static EDGES: [EdgeSite; 1] = [EdgeSite { before: Some(SiteId(0)), after: None, before_arms: &[], after_arms: &[], before_bounds: &[], after_bounds: &[] }];
        static EDGE_ROWS: [Option<EdgeRow>; 10] = [None, None, None, None, None, None, None, None, None, Some(EdgeRow(0))];
        static SITES: [SiteSpec; 1] = [SiteSpec { default_arm: TIGHT, strength: SeamStrength::Cascade }];
        let sources = Kinded(Sources(HashMap::from([(crate::types::TreeId(1), Arc::from("f()"))])));
        let render_with = |options: &ResolvedOptions, held: SeamStrength| {
            let mut slot: SlotValue<Word> = SlotValue::Coord(NodeCoordinate::new(
                crate::types::TreeId(1),
                crate::types::NodeIndex(0), crate::types::NodeIndex(1),
                Span { start: 1, end: 3 },
            ));
            slot.prepare(&RenderContext::new(options, &sources))
            .unwrap();
            let mut out = Vec::new();
            let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident())
                .with_table(&EDGE_TABLE)
                .with_sources(&sources);
            w.text("f").unwrap();
            w.site_with(SPACE, held);
            slot.render(&mut w).unwrap();
            w.finish().unwrap();
            String::from_utf8(out).unwrap()
        };
        let with_edges = ResolvedOptions {
            spacing: ResolvedOptions::default_spacing(&SITES),
            edges: &EDGES,
            edge_rows: &EDGE_ROWS,
            sites: &SITES,
            ..ResolvedOptions::default()
        };
        // A cascade-tight edge beats the fallback space held before it, and a
        // declared space still beats the cascade.
        assert_eq!(render_with(&with_edges, SeamStrength::Fallback), "f()");
        assert_eq!(render_with(&with_edges, SeamStrength::Declared), "f ()");
        // A kind that owns no edge site leaves the held space alone.
        assert_eq!(render_with(&ResolvedOptions::default(), SeamStrength::Fallback), "f ()");
    }

    #[test]
    fn a_coordinate_into_an_unknown_tree_is_refused_with_its_handle() {
        let sources = Sources(HashMap::new());
        let handle = encode_handle(crate::types::TreeId(9), crate::types::NodeIndex(2));
        let coord = NodeCoordinate::new(crate::types::TreeId(9), crate::types::NodeIndex(2), crate::types::NodeIndex(3), Span { start: 0, end: 1 });
        assert_eq!(
            coord.resolve(&sources),
            Err(CoordinateError::UnknownTree { handle, tree_id: crate::types::TreeId(9) })
        );
        let slot: SlotValue<Word> = SlotValue::Coord(coord);
        assert!(rendered_with(&slot, &sources).is_err());
    }

    #[test]
    fn a_span_outside_its_source_or_off_a_char_boundary_is_refused() {
        let sources = Sources(HashMap::from([
            (crate::types::TreeId(1), Arc::from("é")),
            (crate::types::TreeId(2), Arc::from("short")),
        ]));
        let off = NodeCoordinate::new(crate::types::TreeId(1), crate::types::NodeIndex(0), crate::types::NodeIndex(1), Span { start: 1, end: 2 });
        assert!(matches!(
            off.resolve(&sources),
            Err(CoordinateError::BadSpan { .. })
        ));
        let out = NodeCoordinate::new(crate::types::TreeId(2), crate::types::NodeIndex(0), crate::types::NodeIndex(1), Span { start: 2, end: 40 });
        let Err(CoordinateError::BadSpan { detail, .. }) = out.resolve(&sources) else {
            panic!("expected BadSpan")
        };
        assert!(detail.contains("2..40") && detail.contains('5'), "{detail}");
    }

    #[test]
    fn a_writer_without_sources_refuses_every_coordinate() {
        let slot: SlotValue<Word> = SlotValue::Coord(NodeCoordinate::new(
            crate::types::TreeId(1),
            crate::types::NodeIndex(0), crate::types::NodeIndex(1),
            Span { start: 0, end: 1 },
        ));
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE);
        assert!(slot.render(&mut w).is_err());
    }

    #[test]
    fn the_unknown_tree_message_names_the_tree() {
        let err = CoordinateError::UnknownTree {
            handle: crate::types::TreeHandle(12_884_901_888),
            tree_id: crate::types::TreeId(3),
        };
        assert!(err.to_string().contains("names tree 3"), "{err}");
    }

    struct Word(&'static str);

    impl Render for Word {
        fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
            w.text(self.0)
        }
    }

    impl crate::prepare::Prepare for Word {
        fn prepare(
            &mut self,
            _: &crate::prepare::RenderContext<'_>,
        ) -> Result<(), crate::render::RenderError> {
            Ok(())
        }
    }

    const WORD_KIND: crate::types::KindId = crate::types::KindId(7);

    impl crate::view::KindOf for Word {
        fn kind_in(&self, kinds: &[crate::types::KindId]) -> bool {
            kinds.contains(&WORD_KIND)
        }
    }

    #[test]
    fn a_slot_answers_a_kind_test_for_its_value_and_never_for_a_tree_it_cannot_ask() {
        use crate::view::KindTest;
        let sources = Sources(HashMap::from([(crate::types::TreeId(3), Arc::from("let main() {}"))]));
        let mut out = Vec::new();
        let w = SpacingWriter::new(&mut out, WordMatcher::default_ident())
            .with_table(&TABLE)
            .with_indent("    ")
            .with_sources(&sources);
        let held: SlotValue<Word> = SlotValue::Node(Word("main"));
        assert!(held.kind_in(&w, &[WORD_KIND]));
        assert!(!held.kind_in(&w, &[crate::types::KindId(8)]));
        let absent: Option<SlotValue<Word>> = None;
        assert!(!absent.kind_in(&w, &[WORD_KIND]));
        // A table of bare sources holds no tree to ask, so a coordinate is no kind.
        let coord: SlotValue<Word> =
            SlotValue::Coord(NodeCoordinate::new(crate::types::TreeId(3), crate::types::NodeIndex(0), crate::types::NodeIndex(1), Span { start: 4, end: 8 }));
        assert!(!coord.kind_in(&w, &[WORD_KIND]));
    }

    fn text_of(_: KindId) -> &'static str {
        ""
    }
    const TABLE: WhitespaceTable = WhitespaceTable {
        text_of,
        indent: KindId(0),
        dedent: KindId(0), leaf_edges: &[], gaps: &[]
    };

    fn rendered(value: &dyn Render) -> String {
        render_to_string(value, WordMatcher::default_ident(), &TABLE, "    ").unwrap()
    }

    #[test]
    fn node_renders_through_its_node() {
        let slot: SlotValue<Word> = SlotValue::Node(Word("fn"));
        assert_eq!(rendered(&slot), "fn");
        assert!(slot.node().is_some());
    }
}
