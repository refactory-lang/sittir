//! The walk a render makes over every slot before writing a byte: it checks
//! each coordinate against the tree it names, gives each list slot's gaps
//! the layout its source stores, and fills every unset spacing and flank
//! field from the resolved options. The context is an argument at every level;
//! nothing ambient carries the trees or the table.

use crate::tree_sitter;
use crate::options::{EdgeArm, Edges, ResolvedOptions, Side};
use crate::types::{KindId, SiteId};
use crate::render::{CoordinateError, RenderError, SourceTable};
use crate::slot::{CoordinateEdges, NodeCoordinate, SeamArm, SlotValue};

/// Everything a render reads that is not the node itself.
pub struct RenderContext<'a> {
    pub options: &'a ResolvedOptions,
    pub sources: &'a dyn SourceTable,
    /// The derived facet the render's root renders in, which a holder the
    /// root has no site in chose for it (`delimiters::fill`); none for a
    /// root no holder gave one.
    #[cfg(feature = "arena")]
    pub(crate) root_facet: Option<&'a str>,
}

impl<'a> RenderContext<'a> {
    /// The context of a render under `options` through `sources` that holds
    /// no arena.
    #[must_use]
    pub fn new(options: &'a ResolvedOptions, sources: &'a dyn SourceTable) -> Self {
        Self {
            options,
            sources,
            #[cfg(feature = "arena")]
            root_facet: None,
        }
    }
}

mod target;
pub use target::{FromKindId, LayoutTarget, RenderSlot, SeatSlot, Setting, SlotTarget, UnitSlot};

/// Fill a node's unset base `edges` from its kind's edge row, each side by
/// the arm token its edge holds (`arms`, read with `ArmOf` from the slot
/// beside that edge, for a kind whose edge is a choice of tokens); an edge the
/// wire already set keeps its arm.
pub fn prepare_edges(edges: &mut Edges, kind: KindId, arms: (Option<KindId>, Option<KindId>), ctx: &RenderContext<'_>) {
    let (before_arm, after_arm) = arms;
    if edges.before.is_none() {
        edges.before = ctx.options.edge_arm(kind, Side::Before, None, before_arm).map(EdgeArm::from);
    }
    if edges.after.is_none() {
        edges.after = ctx.options.edge_arm(kind, Side::After, None, after_arm).map(EdgeArm::from);
    }
}

/// A slot that holds the token an edge's arm is chosen by: the arm among
/// `arms` the value is (a built value by its kind, a coordinate by the kind of
/// the node it names), or `None` when it holds none of them. It reads through
/// the overlay `O` its prepare trait names, as every prepare operation does.
pub trait ArmOf<O> {
    fn arm_among(&self, overlay: &O, ctx: &RenderContext<'_>, arms: &[crate::options::ArmSite]) -> Option<KindId>;
}

impl<T: crate::view::KindOf, const ADJACENT: bool> ArmOf<()> for SlotValue<T, ADJACENT> {
    fn arm_among(&self, (): &(), ctx: &RenderContext<'_>, arms: &[crate::options::ArmSite]) -> Option<KindId> {
        match self {
            SlotValue::Coord(coord) => crate::slot::NodeIdOrCoordinate::from(coord).kind_in(ctx.sources).filter(|kind| arms.iter().any(|a| a.arm == *kind)),
            SlotValue::Node(t) => arms.iter().map(|a| a.arm).find(|kind| t.kind_in(&[*kind])),
        }
    }
}

impl<X: ArmOf<()>> ArmOf<()> for Option<X> {
    fn arm_among(&self, overlay: &(), ctx: &RenderContext<'_>, arms: &[crate::options::ArmSite]) -> Option<KindId> {
        self.as_ref().and_then(|slot| slot.arm_among(overlay, ctx, arms))
    }
}

impl<O, X: ArmOf<O> + ?Sized> ArmOf<O> for &mut X {
    fn arm_among(&self, overlay: &O, ctx: &RenderContext<'_>, arms: &[crate::options::ArmSite]) -> Option<KindId> {
        (**self).arm_among(overlay, ctx, arms)
    }
}

/// A rebuilt list's delimiter flags with its trailing flag as `source`, the
/// list of `kind` it was rebuilt from (`Layout::sides`), resolved it
/// (`SourceTable::list_delimiter`). A list rebuilt from none, or a table that
/// cannot answer, takes `default`, the options table's. The leading flag is
/// always `default`'s.
#[must_use]
pub fn source_trailing_delimiter(source: Option<&crate::slot::NodeIdOrOwnedCoordinate>, kind: KindId, default: crate::types::Delimiter, ctx: &RenderContext<'_>) -> crate::types::Delimiter {
    let Some(source) = source.map(crate::slot::NodeIdOrOwnedCoordinate::at) else { return default };
    let Some(resolved) = ctx.sources.list_delimiter(source, kind) else { return default };
    let trailing = crate::types::Delimiter::TRAILING;
    if resolved.has(trailing) { default.with(trailing) } else { default.without(trailing) }
}

/// The item at one end of a root's render, as the root's edge reads it: a
/// coordinate into its source, framed by its sides (`SourceTable::framed_span`),
/// bytes of a source (a root's inner entries read from its tree), a snapshot
/// node's geometry, a root's inner entries as its edit copied them, or an
/// item that was rebuilt and gives the edge nothing.
/// A coordinate is borrowed from a node that holds one, or owned when it is
/// decoded from a record.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum EdgeItem<'a> {
    Coord(std::borrow::Cow<'a, crate::NodeCoordinate>),
    /// A node named by its id, framed by its sides as a coordinate is.
    Node(crate::types::NodeId),
    Bytes { node: crate::slot::NodeIdOrOwnedCoordinate, span: crate::types::Span },
    Snapshot(SnapshotEdge),
    /// A root's inner entries, copied with the root by an edit: they lie in
    /// no source, and the root's stamped flanks are the gaps beside them.
    Stamped,
    Rebuilt,
}

impl EdgeItem<'_> {
    /// The item, holding its coordinate itself.
    #[must_use]
    pub fn into_owned(self) -> EdgeItem<'static> {
        match self {
            EdgeItem::Coord(coord) => EdgeItem::Coord(std::borrow::Cow::Owned(coord.into_owned())),
            EdgeItem::Node(id) => EdgeItem::Node(id),
            EdgeItem::Bytes { node, span } => EdgeItem::Bytes { node, span },
            EdgeItem::Snapshot(edge) => EdgeItem::Snapshot(edge),
            EdgeItem::Stamped => EdgeItem::Stamped,
            EdgeItem::Rebuilt => EdgeItem::Rebuilt,
        }
    }
}

/// A child position of a root node, read for the item at either end of
/// the render: `None` when the position holds nothing, otherwise the item
/// (`EdgeItem`). It reads through the overlay `O` its prepare trait names; the
/// item borrows from the position alone, so a record's is owned.
pub trait EdgeItems<O> {
    fn first_item(&self, overlay: &O) -> Option<EdgeItem<'_>>;
    fn last_item(&self, overlay: &O) -> Option<EdgeItem<'_>>;
}

impl<T: Prepare, const ADJACENT: bool> EdgeItems<()> for SlotValue<T, ADJACENT> {
    fn first_item(&self, (): &()) -> Option<EdgeItem<'_>> {
        Some(edge_item(self))
    }
    fn last_item(&self, (): &()) -> Option<EdgeItem<'_>> {
        Some(edge_item(self))
    }
}

fn edge_item<T: Prepare, const ADJACENT: bool>(value: &SlotValue<T, ADJACENT>) -> EdgeItem<'_> {
    match value.coord() {
        Some(coord) => EdgeItem::Coord(std::borrow::Cow::Borrowed(coord)),
        None => value.snapshot_edge().map_or(EdgeItem::Rebuilt, EdgeItem::Snapshot),
    }
}

impl<X: EdgeItems<()>> EdgeItems<()> for Option<X> {
    fn first_item(&self, overlay: &()) -> Option<EdgeItem<'_>> {
        self.as_ref().and_then(|item| item.first_item(overlay))
    }
    fn last_item(&self, overlay: &()) -> Option<EdgeItem<'_>> {
        self.as_ref().and_then(|item| item.last_item(overlay))
    }
}

/// The first edge item of a list: its first item that has one.
fn first_edge_item<X: EdgeItems<()>>(items: &[X]) -> Option<EdgeItem<'_>> {
    items.iter().find_map(|item| item.first_item(&()))
}

/// The last edge item of a list: its last item that has one.
fn last_edge_item<X: EdgeItems<()>>(items: &[X]) -> Option<EdgeItem<'_>> {
    items.iter().rev().find_map(|item| item.last_item(&()))
}

impl<X: EdgeItems<()>> EdgeItems<()> for Vec<X> {
    fn first_item(&self, (): &()) -> Option<EdgeItem<'_>> {
        first_edge_item(self)
    }
    fn last_item(&self, (): &()) -> Option<EdgeItem<'_>> {
        last_edge_item(self)
    }
}

impl<X: EdgeItems<()>> EdgeItems<()> for crate::NonEmptyVec<X> {
    fn first_item(&self, (): &()) -> Option<EdgeItem<'_>> {
        first_edge_item(self)
    }
    fn last_item(&self, (): &()) -> Option<EdgeItem<'_>> {
        last_edge_item(self)
    }
}

impl<O, X: EdgeItems<O> + ?Sized> EdgeItems<O> for &mut X {
    fn first_item(&self, overlay: &O) -> Option<EdgeItem<'_>> {
        (**self).first_item(overlay)
    }
    fn last_item(&self, overlay: &O) -> Option<EdgeItem<'_>> {
        (**self).last_item(overlay)
    }
}

/// The item at one end of a root once its own trivia is counted: the end item
/// of its children, or its inner trivia (`Layout::inner_item`) when that
/// lies beyond it on `side` or the root has no children.
#[must_use]
pub fn outermost<'a>(item: Option<EdgeItem<'a>>, inner: Option<EdgeItem<'a>>, side: Side) -> Option<EdgeItem<'a>> {
    match (item, inner) {
        (None, inner) => inner,
        (Some(EdgeItem::Snapshot(edge)), Some(EdgeItem::Snapshot(own))) => {
            let beyond = match side {
                Side::Before => own.span.start < edge.span.start,
                Side::After => own.span.end > edge.span.end,
            };
            Some(EdgeItem::Snapshot(if beyond { own } else { edge }))
        }
        (item, _) => item,
    }
}

/// A root node's edges read from its tree's own flanks: the bytes
/// before its first item and after its last, when that item is still a
/// coordinate (framed by its sides) or its inner entries' source bytes,
/// classified into the arm the edge site admits exactly as a
/// list gap is. A snapshot root's are the gap kinds its read stamped
/// (`flanks`, `NodeLayout::flanks`), resolved to the arm the site admits,
/// while that end item is still a placed snapshot item, and so are those of
/// an edited root whose inner entries its edit copied.
/// An edge item that was rebuilt, bytes that are not whitespace, unplaced
/// trivia on that side, or no stamp leave that side unset for the options
/// and the grammar default.
#[must_use]
pub fn root_flanks(
    first: Option<EdgeItem<'_>>,
    last: Option<EdgeItem<'_>>,
    flanks: crate::layout_kinds::Flanks,
    allowed_before: &[KindId],
    allowed_after: &[KindId],
    table: &crate::render::WhitespaceTable,
    ctx: &RenderContext<'_>,
) -> Edges {
    let flank = |item: Option<EdgeItem<'_>>, side: Side, allowed: &[KindId]| {
        let source_bytes = |at: crate::slot::NodeIdOrCoordinate<'_>, span: crate::types::Span| {
            let source = ctx.sources.source_of(at)?;
            match side {
                Side::Before => source.get(..span.start as usize),
                Side::After => source.get(span.end as usize..),
            }
        };
        let stamped = match side {
            Side::Before => flanks.before,
            Side::After => flanks.after,
        };
        let arm = match item? {
            EdgeItem::Coord(coord) => {
                let at = crate::slot::NodeIdOrCoordinate::from(&*coord);
                crate::classify::classify_whitespace(source_bytes(at, ctx.sources.framed_span(at)?)?, allowed, table)
            }
            EdgeItem::Node(id) => {
                let at = crate::slot::NodeIdOrCoordinate::of(id);
                crate::classify::classify_whitespace(source_bytes(at, ctx.sources.framed_span(at)?)?, allowed, table)
            }
            EdgeItem::Bytes { node, span } => crate::classify::classify_whitespace(source_bytes(node.at(), span)?, allowed, table),
            EdgeItem::Snapshot(edge) => {
                edge.outer(side)?;
                crate::classify::classify_kind(stamped, allowed, table)
            }
            EdgeItem::Stamped => crate::classify::classify_kind(stamped, allowed, table),
            EdgeItem::Rebuilt => return None,
        };
        arm.map(|arm| EdgeArm { arm, strength: None })
    };
    Edges {
        before: flank(first, Side::Before, allowed_before),
        after: flank(last, Side::After, allowed_after),
    }
}

/// Fill a node's unset base edges, `own`, from `edges`; a side the wire
/// already set keeps its arm.
pub fn fill_edges(own: &mut Edges, edges: Edges) {
    own.before = own.before.or(edges.before);
    own.after = own.after.or(edges.after);
}

/// The element a seated sibling gap belongs to: the node itself when its kind
/// has a seat in `table`, or, for a wrapper that is not itself seated, the
/// seated node it holds. Answers the base edges to fill and the site to read.
pub trait SeatTarget {
    fn seat_target(&mut self, table: &[Option<SiteId>], ctx: &RenderContext<'_>) -> Option<(&mut Edges, SiteId)>;
}

impl<T: SeatTarget + ?Sized> SeatTarget for Box<T> {
    fn seat_target(&mut self, table: &[Option<SiteId>], ctx: &RenderContext<'_>) -> Option<(&mut Edges, SiteId)> {
        (**self).seat_target(table, ctx)
    }
}

/// The seated site in `table` of the node a coordinate names: its own
/// kind's, else that of the node it holds through the wrappers it is
/// (`SourceTable::seat_through`), as a wrapper node seats through its
/// content.
#[must_use]
pub fn coord_seat(coord: crate::slot::NodeIdOrCoordinate<'_>, table: &[Option<SiteId>], ctx: &RenderContext<'_>) -> Option<SiteId> {
    let seat = |kind| seat_site(table, kind);
    coord.kind_in(ctx.sources).and_then(seat).or_else(|| ctx.sources.seat_through(coord, ctx.options.seat_wrappers, &seat))
}

/// The seated site of `kind` in a per-slot table indexed by kind id.
#[must_use]
pub fn seat_site(table: &[Option<SiteId>], kind: KindId) -> Option<SiteId> {
    table.get(kind.index()).copied().flatten()
}

/// A list slot's present items, counted: the gap fills address each by its
/// place among them.
pub trait PresentItems {
    fn present(&self) -> usize;
}

/// A list slot's present items as the gap fills write their edges: an edge
/// already set keeps its arm.
pub trait GapItems: PresentItems {
    /// Item `at`'s edge on `side` takes `seam`, unless something set it.
    fn fill_gap(&mut self, at: usize, side: Side, seam: SeamArm);
}

/// A list slot's present items as the seated gap fills write them: the
/// element a seat table seats in each (`SeatTarget`).
pub trait SeatItems: PresentItems {
    /// The site item `at`'s seated element reads in `table`, if it has one.
    fn seat_of(&mut self, at: usize, table: &[Option<SiteId>], ctx: &RenderContext<'_>) -> Option<SiteId>;
    /// The `after` edge of item `at`'s seated element in `table`, if it has
    /// one, takes `seam` of its site unless set.
    fn fill_after(&mut self, at: usize, table: &[Option<SiteId>], ctx: &RenderContext<'_>, seam: impl FnOnce(SiteId) -> SeamArm);
}

/// Give every gap between two present items of a list slot the classes its
/// stored layout holds (`layout::SlotLayout`): the side before the
/// separator onto the earlier item's `after` edge, the side after it onto
/// the later item's `before` edge, at slot strength (`SeamStrength::Slot`), so no
/// option replaces them and a gap's own layout entry does. An edge already
/// set keeps its arm. An absent item renders nothing, so it neither takes a
/// gap nor parts two.
pub fn fill_slot_gaps<'i, T: Prepare + 'i, const ADJACENT: bool>(
    items: impl Iterator<Item = Option<&'i mut SlotValue<T, ADJACENT>>>,
    slot: Option<&crate::layout::SlotLayout>,
) {
    if slot.is_some_and(|slot| slot.before.is_some() || slot.after.is_some()) {
        fill_gaps(&mut items.flatten().collect::<Vec<_>>(), slot);
    }
}

/// `fill_slot_gaps` over any slot's present items.
pub fn fill_gaps(items: &mut impl GapItems, slot: Option<&crate::layout::SlotLayout>) {
    let Some(slot) = slot.filter(|slot| slot.before.is_some() || slot.after.is_some()) else { return };
    let seam = |arm| SeamArm { arm, strength: crate::spacing::SeamStrength::Slot };
    for index in 1..items.present() {
        if let Some(arm) = slot.before {
            items.fill_gap(index - 1, Side::After, seam(arm));
        }
        if let Some(arm) = slot.after {
            items.fill_gap(index, Side::Before, seam(arm));
        }
    }
}

impl<T, const ADJACENT: bool> PresentItems for Vec<&mut SlotValue<T, ADJACENT>> {
    fn present(&self) -> usize {
        self.len()
    }
}

impl<T: Prepare, const ADJACENT: bool> GapItems for Vec<&mut SlotValue<T, ADJACENT>> {
    fn fill_gap(&mut self, at: usize, side: Side, seam: SeamArm) {
        match &mut *self[at] {
            SlotValue::Coord(coord) => fill_coordinate_gap(&mut coord.edges, side, seam),
            SlotValue::Node(t) => {
                if let Some(edges) = t.gap_edges() {
                    fill_node_gap(edges, side, seam);
                }
            }
        }
    }
}

/// A coordinate's `side` takes a gap's `seam`, unless something set it.
pub fn fill_coordinate_gap(edges: &mut Option<CoordinateEdges>, side: Side, seam: SeamArm) {
    let edges = edges.get_or_insert(CoordinateEdges { before: None, after: None });
    match side {
        Side::Before => edges.before.get_or_insert(seam),
        Side::After => edges.after.get_or_insert(seam),
    };
}

/// A node's base edge on `side` takes a gap's `seam`, unless something set it.
pub fn fill_node_gap(edges: &mut Edges, side: Side, seam: SeamArm) {
    match side {
        Side::Before => edges.before.get_or_insert(EdgeArm::from(seam)),
        Side::After => edges.after.get_or_insert(EdgeArm::from(seam)),
    };
}

impl<T: SeatTarget, const ADJACENT: bool> SeatItems for Vec<&mut SlotValue<T, ADJACENT>> {
    fn seat_of(&mut self, at: usize, table: &[Option<SiteId>], ctx: &RenderContext<'_>) -> Option<SiteId> {
        match &mut *self[at] {
            SlotValue::Node(t) => t.seat_target(table, ctx).map(|(_, site)| site),
            SlotValue::Coord(coord) => coord_seat((&*coord).into(), table, ctx),
        }
    }

    fn fill_after(&mut self, at: usize, table: &[Option<SiteId>], ctx: &RenderContext<'_>, seam: impl FnOnce(SiteId) -> SeamArm) {
        match &mut *self[at] {
            SlotValue::Node(t) => {
                if let Some((edges, site)) = t.seat_target(table, ctx) {
                    seat_node(edges, seam(site));
                }
            }
            SlotValue::Coord(coord) => {
                if let Some(site) = coord_seat((&*coord).into(), table, ctx) {
                    seat_coordinate(&mut coord.edges, seam(site));
                }
            }
        }
    }
}

/// A seated node's base `after` edge takes `seam`, unless set.
pub fn seat_node(edges: &mut Edges, seam: SeamArm) {
    edges.after.get_or_insert(EdgeArm::from(seam));
}

/// A seated coordinate's `after` edge takes `seam`, unless set.
pub fn seat_coordinate(edges: &mut Option<CoordinateEdges>, seam: SeamArm) {
    edges.get_or_insert(CoordinateEdges { before: None, after: None }).after.get_or_insert(seam);
}

/// Fill the gap after every present element but the last present one from
/// the slot's seat table: a seated element's base `after` edge takes its
/// seat's resolved arm and strength unless something already set it, the wire
/// or the slot's stored layout (`fill_slot_gaps`, which runs first). An absent
/// element renders nothing, so it neither takes a gap nor counts as the
/// sibling that makes the gap before it.
pub fn fill_seated_gaps<'i, T: SeatTarget + 'i, const ADJACENT: bool>(
    items: impl Iterator<Item = Option<&'i mut SlotValue<T, ADJACENT>>>,
    table: &[Option<SiteId>],
    ctx: &RenderContext<'_>,
) {
    fill_seats(&mut items.flatten().collect::<Vec<_>>(), table, ctx);
}

/// `fill_seated_gaps` over any slot's present items.
pub fn fill_seats(items: &mut impl SeatItems, table: &[Option<SiteId>], ctx: &RenderContext<'_>) {
    for at in 0..items.present().saturating_sub(1) {
        items.fill_after(at, table, ctx, |site| ctx.options.site_arm(site));
    }
}

/// Fill the gap where a list's run of one kind ends: the `after` edge of each
/// present element whose seat differs from the next present element's takes
/// its own kind's run arm (`runs`, by seat site), else the `wildcard` run's,
/// unless something already set the edge. A blank arm is a run nothing set,
/// which leaves the gap to the element's seat (`fill_seated_gaps`, run after).
pub fn fill_runs<'i, T: SeatTarget + 'i, const ADJACENT: bool>(
    items: impl Iterator<Item = Option<&'i mut SlotValue<T, ADJACENT>>>,
    seats: &[Option<SiteId>],
    runs: &[(SiteId, SiteId)],
    wildcard: Option<SiteId>,
    ctx: &RenderContext<'_>,
) {
    if any_run_set(runs, wildcard, ctx) {
        fill_item_runs(&mut items.flatten().collect::<Vec<_>>(), seats, runs, wildcard, ctx);
    }
}

/// Whether any of a slot's run sites has an arm, so there is a gap for
/// `fill_item_runs` to fill: asked before any item is looked at.
#[must_use]
pub fn any_run_set(runs: &[(SiteId, SiteId)], wildcard: Option<SiteId>, ctx: &RenderContext<'_>) -> bool {
    wildcard.into_iter().chain(runs.iter().map(|&(_, run)| run)).any(|site| run_arm(site, ctx).is_some())
}

/// A run site's arm; a blank arm is a run nothing set.
fn run_arm(site: SiteId, ctx: &RenderContext<'_>) -> Option<SeamArm> {
    Some(ctx.options.site_arm(site)).filter(|seam| seam.arm != KindId::BLANK)
}

/// `fill_runs` over any slot's present items.
pub fn fill_item_runs(items: &mut impl SeatItems, seats: &[Option<SiteId>], runs: &[(SiteId, SiteId)], wildcard: Option<SiteId>, ctx: &RenderContext<'_>) {
    for at in 0..items.present().saturating_sub(1) {
        let Some(ending) = items.seat_of(at, seats, ctx) else { continue };
        if items.seat_of(at + 1, seats, ctx) == Some(ending) {
            continue;
        }
        let own = runs.iter().find(|(seat, _)| *seat == ending).and_then(|&(_, run)| run_arm(run, ctx));
        if let Some(seam) = own.or_else(|| wildcard.and_then(|site| run_arm(site, ctx))) {
            items.fill_after(at, seats, ctx, |_| seam);
        }
    }
}

/// Where a snapshot item lies and how far trivia leads or trails it: what a
/// root's edges and a list's gaps read in place of source bytes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SnapshotEdge {
    pub span: crate::points::PointSpan,
    pub leading: TriviaReach,
    pub trailing: TriviaReach,
}

/// How far a snapshot item's trivia on one side reaches beyond the item.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TriviaReach {
    /// No trivia on that side.
    Bare,
    /// Trivia whose outer end (the first leading entry's start, the last
    /// trailing entry's end) lies at this point.
    To(crate::points::Point),
    /// Trivia whose outer entry has no geometry: it was written, not read.
    Unplaced,
}

impl SnapshotEdge {
    /// What a gap on `side` is measured from: the item's own span when no
    /// trivia lies on that side, the point its trivia reaches otherwise, and
    /// `None` when that trivia is unplaced.
    fn outer(&self, side: Side) -> Option<crate::points::PointSpan> {
        match if side == Side::Before { self.leading } else { self.trailing } {
            TriviaReach::Bare => Some(self.span),
            TriviaReach::To(point) => Some(crate::points::PointSpan::at(point)),
            TriviaReach::Unplaced => None,
        }
    }
}

pub trait Prepare {
    fn prepare(&mut self, ctx: &RenderContext<'_>) -> Result<(), RenderError>;

    /// Where this value lies, when it is a snapshot node (`NodeLayout::span`).
    fn snapshot_edge(&self) -> Option<SnapshotEdge> {
        None
    }

    /// The coordinate a read node came from (`NodeLayout::at`); none for a
    /// built, detached or snapshot node.
    fn source_coordinate(&self) -> Option<&NodeCoordinate> {
        None
    }

    /// The base edges a list gap beside this value is written on: its own.
    fn gap_edges(&mut self) -> Option<&mut Edges> {
        None
    }

    /// The node the cursor is on read one level into this type
    /// (`read::read_coordinate`), when the type reads; `None` for a value no
    /// read produces.
    #[must_use]
    fn read_coordinate(cursor: &mut tree_sitter::TreeCursor<'_>, ctx: &mut crate::read::ReadCtx<'_>) -> Option<Result<Self, crate::read::ReadError>>
    where
        Self: Sized,
    {
        let _ = (cursor, ctx);
        None
    }

    /// Whether a node with these ids reads into this type as a node with a
    /// record: one whose read routes its children (`read::ReadNode::router`),
    /// not a text leaf or a unit, which its holder names by its span. `false`
    /// for a value no read produces.
    #[must_use]
    fn reads_record(grammar: KindId, display: KindId) -> bool
    where
        Self: Sized,
    {
        let _ = (grammar, display);
        false
    }
}

impl<T: Prepare, const ADJACENT: bool> Prepare for SlotValue<T, ADJACENT> {
    /// A coordinate is checked here and its slice discarded: the render is
    /// refused before a byte is written rather than part way through, and
    /// the sink re-resolves at write time against the same table; a built
    /// record has no slice, and renders through its record. A
    /// coordinate whose range holds a write is read one level into its
    /// node (`read_coordinate`), which renders from its template, and
    /// prepared as one. Otherwise it takes its kind's edges: its stamped
    /// kind's, or, for a display kind with no edge row of its own, its
    /// grammar kind's, the kind its node renders by. A read node whose
    /// source renders it (`SourceTable::renders_as_source`) is its
    /// coordinate: it prepares as one, the seams its holder gave it seated.
    fn prepare(&mut self, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        crate::stack::grown(|| {
            if let SlotValue::Node(node) = self {
                if let Some(at) = node.source_coordinate().filter(|at| ctx.sources.renders_as_source((*at).into())).cloned() {
                    let seated = node.gap_edges().and_then(|edges| seated_edges(*edges));
                    *self = SlotValue::Coord(NodeCoordinate { edges: seated, ..at });
                }
            }
            match self {
                SlotValue::Coord(coord) => {
                    if !ctx.sources.is_built((&*coord).into()) {
                        coord.resolve(ctx.sources)?;
                    }
                    if let Some(mut node) = read_edited::<T>(coord, ctx)? {
                        if let (Some(seated), Some(edges)) = (coord.edges, node.gap_edges()) {
                            seat_read_node(edges, seated);
                        }
                        node.prepare(ctx)?;
                        *self = SlotValue::Node(node);
                        return Ok(());
                    }
                    coord.edges = coordinate_edges((&*coord).into(), coord.edges, ctx);
                    Ok(())
                }
                SlotValue::Node(t) => t.prepare(ctx),
            }
        })
    }

    fn snapshot_edge(&self) -> Option<SnapshotEdge> {
        match self {
            SlotValue::Node(t) => t.snapshot_edge(),
            SlotValue::Coord(_) => None,
        }
    }
}

/// A coordinate's edges once it is prepared: its kind's edge row (its stamped
/// kind's, or, for a display kind with no edge row of its own, its grammar
/// kind's), with each side its holder seated (`seated`) set over it.
#[must_use]
pub fn coordinate_edges(coord: crate::slot::NodeIdOrCoordinate<'_>, seated: Option<CoordinateEdges>, ctx: &RenderContext<'_>) -> Option<CoordinateEdges> {
    edges_seated([coord.stamp(ctx.sources), ctx.sources.kind_of(coord)].into_iter().flatten().find_map(|kind| ctx.options.edge_arms(kind)), seated)
}

/// The edges a parsed unit of `kind` that no row names renders between: its
/// kind's, under what its holder `seated` on it, as a coordinate's.
#[cfg(feature = "arena")]
#[must_use]
pub fn unit_coordinate_edges(kind: KindId, seated: Option<CoordinateEdges>, ctx: &RenderContext<'_>) -> Option<CoordinateEdges> {
    edges_seated(ctx.options.edge_arms(kind), seated)
}

/// `edges`, each side `seated` sets taking its arm.
fn edges_seated(mut edges: Option<CoordinateEdges>, seated: Option<CoordinateEdges>) -> Option<CoordinateEdges> {
    if let Some(seated) = seated {
        let edges = edges.get_or_insert(CoordinateEdges { before: None, after: None });
        if seated.before.is_some() {
            edges.before = seated.before;
        }
        if seated.after.is_some() {
            edges.after = seated.after;
        }
    }
    edges
}

/// The node `at` names, checked against its source and between its kind's
/// edges (`coordinate_edges`), as a render root that renders as its bytes.
///
/// # Errors
///
/// A node whose bytes its source does not hold.
pub fn prepared_source<'c>(at: crate::slot::NodeIdOrCoordinate<'c>, ctx: &RenderContext<'_>) -> Result<crate::slot::NodeIdOrCoordinate<'c>, RenderError> {
    at.resolve(ctx.sources)?;
    Ok(match at {
        crate::slot::NodeIdOrCoordinate::NodeId { id, edges, changed, facet } => crate::slot::NodeIdOrCoordinate::NodeId { id, edges: coordinate_edges(at, edges, ctx), changed, facet },
        coordinate @ crate::slot::NodeIdOrCoordinate::Coordinate(_) => coordinate,
    })
}

/// The seams a read node's base edges hold, as a coordinate holds them, when
/// the node renders as its coordinate: each side a holder's fill or seat
/// set, which carries its strength; none when neither side holds one. The
/// inverse of `seat_read_node`.
#[must_use]
pub fn seated_edges(edges: Edges) -> Option<CoordinateEdges> {
    let seam = |edge: Option<EdgeArm>| edge.and_then(|edge| edge.strength.map(|strength| SeamArm { arm: edge.arm, strength }));
    let seated = CoordinateEdges { before: seam(edges.before), after: seam(edges.after) };
    (seated.before.is_some() || seated.after.is_some()).then_some(seated)
}

/// The base edges of the node an edited coordinate was read into take each
/// side its holder seated on the coordinate.
pub fn seat_read_node(edges: &mut Edges, seated: CoordinateEdges) {
    if seated.before.is_some() {
        edges.before = seated.before.map(EdgeArm::from);
    }
    if seated.after.is_some() {
        edges.after = seated.after.map(EdgeArm::from);
    }
}

/// The node a coordinate names, read one level into `T` when it renders
/// through its template (`SourceTable::renders_through_template`), or when
/// the render reads templates (`SourceTable::reads_templates`) and `T` reads
/// the node as one with a record (`Prepare::reads_record`), its changed
/// edges carried into the read (`ReadCtx::with_changed`); `None` for any
/// other, or when `T` reads nothing.
pub(crate) fn read_edited<T: Prepare>(coord: &NodeCoordinate, ctx: &RenderContext<'_>) -> Result<Option<T>, CoordinateError> {
    let through = ctx.sources.renders_through_template(coord.into());
    if !through && !ctx.sources.reads_templates() {
        return Ok(None);
    }
    read_one_level::<T>(coord, ctx, |grammar, display| through || T::reads_record(grammar, display))
}

/// The node `coord` names, read one level into `T` when `admits` takes its
/// grammar and display ids, its changed edges carried into the read
/// (`ReadCtx::with_changed`); `None` when `admits` refuses it or `T` reads
/// nothing.
fn read_one_level<T: Prepare>(coord: &NodeCoordinate, ctx: &RenderContext<'_>, admits: impl Fn(KindId, KindId) -> bool) -> Result<Option<T>, CoordinateError> {
    let mut node = None;
    ctx.sources.read_node(coord, &mut |cursor, read| {
        let at = cursor.node();
        if !admits(crate::read::grammar_id(&at), crate::read::display_id(&at)) {
            return;
        }
        read.changed = Some((coord.index, coord.changed()));
        node = T::read_coordinate(cursor, read);
    });
    node.transpose().map_err(|error| unread(coord, &error))
}

/// The parsed node `at` names, written into `w` as a render writes a node
/// whose own inner side a write replaced: read one level into `T`, prepared, and rendered from its
/// template, each node under it as the render's table decides; as its
/// source bytes when the table says it renders as them
/// (`SourceTable::renders_as_source`), as a record's render writes it
/// (`RecordGrammar::render_entry`).
///
/// # Errors
///
/// A node no tree of the table reads, and what its read, prepare or render
/// refuses.
pub fn render_read_node<T: Prepare + crate::render::Render>(at: crate::slot::NodeIdOrCoordinate<'_>, ctx: &RenderContext<'_>, w: &mut dyn crate::render::RenderSink) -> Result<(), RenderError> {
    if ctx.sources.renders_as_source(at) {
        return crate::slot::write_coordinate(at, false, w);
    }
    let crate::slot::NodeIdOrCoordinate::Coordinate(coord) = at else { return Err(at.unknown().into()) };
    let mut node = read_one_level::<T>(coord, ctx, |_, _| true)?.ok_or_else(|| at.unknown())?;
    node.prepare(ctx)?;
    node.render(w)
}

/// The refusal of a render whose edited coordinate `coord` its read refused.
#[must_use]
pub fn unread(coord: &NodeCoordinate, error: &crate::read::ReadError) -> CoordinateError {
    CoordinateError::Unread { handle: coord.handle(), detail: format!("{error:?}") }
}

/// Prepare every item of a list.
fn prepare_items<T: Prepare>(items: &mut [T], ctx: &RenderContext<'_>) -> Result<(), RenderError> {
    items.iter_mut().try_for_each(|item| item.prepare(ctx))
}

impl<T: Prepare> Prepare for Vec<T> {
    fn prepare(&mut self, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        prepare_items(self, ctx)
    }
}

impl<T: Prepare> Prepare for crate::NonEmptyVec<T> {
    fn prepare(&mut self, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        prepare_items(self, ctx)
    }
}

impl<T: Prepare> Prepare for Option<T> {
    fn prepare(&mut self, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        match self {
            Some(item) => item.prepare(ctx),
            None => Ok(()),
        }
    }

    fn snapshot_edge(&self) -> Option<SnapshotEdge> {
        self.as_ref()?.snapshot_edge()
    }

    fn source_coordinate(&self) -> Option<&NodeCoordinate> {
        self.as_ref()?.source_coordinate()
    }

    fn gap_edges(&mut self) -> Option<&mut Edges> {
        self.as_mut()?.gap_edges()
    }
}

impl<T: Prepare> Prepare for Box<T> {
    fn prepare(&mut self, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        (**self).prepare(ctx)
    }

    fn read_coordinate(cursor: &mut tree_sitter::TreeCursor<'_>, ctx: &mut crate::read::ReadCtx<'_>) -> Option<Result<Self, crate::read::ReadError>> {
        T::read_coordinate(cursor, ctx).map(|read| read.map(Box::new))
    }

    fn reads_record(grammar: KindId, display: KindId) -> bool {
        T::reads_record(grammar, display)
    }

    fn snapshot_edge(&self) -> Option<SnapshotEdge> {
        (**self).snapshot_edge()
    }

    fn source_coordinate(&self) -> Option<&NodeCoordinate> {
        (**self).source_coordinate()
    }

    fn gap_edges(&mut self) -> Option<&mut Edges> {
        (**self).gap_edges()
    }
}

macro_rules! inert {
    ($($t:ty),*) => {$(
        impl Prepare for $t {
            fn prepare(&mut self, _: &RenderContext<'_>) -> Result<(), RenderError> { Ok(()) }
        }
    )*};
}
inert!(String, bool, u8, u16);

#[cfg(test)]
mod tests {
    use crate::types::KindId;
    use super::root_flanks;
    use crate::options::ResolvedOptions;
    use crate::render::{SourceTable, WhitespaceTable};
    use crate::RenderContext;
    use crate::slot::NodeCoordinate;
    use crate::types::Span;
    use std::collections::HashMap;
    use std::sync::Arc;

    struct Sources(HashMap<crate::types::TreeId, Arc<str>>);
    impl SourceTable for Sources {
        fn source_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
            self.0.get(&at.tree()?).map(|source| source.as_bytes())
        }
    }

    const TIGHT: KindId = KindId(0);
    const NEWLINE: KindId = KindId(1);

    fn text_of(arm: KindId) -> &'static str {
        if arm == NEWLINE {
            "\n"
        } else {
            ""
        }
    }

    const TABLE: WhitespaceTable = WhitespaceTable {
        text_of,
        indent: KindId(7),
        dedent: KindId(8), leaf_edges: &[], gaps: &[(8, KindId(1))]
    };

    fn coordinate(start: u32, end: u32) -> NodeCoordinate {
        NodeCoordinate::new(crate::types::TreeId(3), crate::types::NodeIndex(0), crate::types::NodeIndex(1), Span { start, end })
    }

    fn before_flank(first: &NodeCoordinate, source: &str) -> Option<KindId> {
        let sources = Sources(HashMap::from([(crate::types::TreeId(3), Arc::from(source))]));
        let options = ResolvedOptions::default();
        let ctx = RenderContext::new(&options, &sources);
        root_flanks(Some(super::EdgeItem::Coord(std::borrow::Cow::Borrowed(first))), None, crate::layout_kinds::Flanks::default(), &[TIGHT, NEWLINE], &[TIGHT, NEWLINE], &TABLE, &ctx)
            .before
            .map(|edge| edge.arm)
    }

    #[test]
    fn a_tree_addressed_edge_item_gives_the_root_its_source_flank() {
        assert_eq!(before_flank(&coordinate(1, 4), "\n#!\n"), Some(NEWLINE));
    }

    /// A table that holds trees: the list a flank names resolved `resolved`, or the table cannot answer.
    struct ListTrees(Option<crate::types::Delimiter>);
    impl SourceTable for ListTrees {
        fn source_of(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
            None
        }
        fn list_delimiter(&self, _: crate::slot::NodeIdOrCoordinate<'_>, _: KindId) -> Option<crate::types::Delimiter> {
            self.0
        }
    }

    /// The delimiter a list rebuilt from one that resolved `resolved` (rebuilt from none when not `rebuilt`) takes over the options default `default`.
    fn trailing(resolved: Option<u8>, rebuilt: bool, default: u8) -> u8 {
        let sources = ListTrees(resolved.map(crate::types::Delimiter));
        let options = ResolvedOptions::default();
        let ctx = RenderContext::new(&options, &sources);
        let source = rebuilt.then(|| coordinate(2, 7));
        super::source_trailing_delimiter(source.map(crate::slot::NodeIdOrOwnedCoordinate::Coordinate).as_ref(), KindId(1), crate::types::Delimiter(default), &ctx).get()
    }

    #[test]
    fn a_rebuilt_list_keeps_its_sources_trailing_delimiter() {
        assert_eq!(trailing(Some(2), true, 0), 2);
    }

    #[test]
    fn a_rebuilt_list_whose_source_has_no_trailing_delimiter_clears_a_trailing_default() {
        assert_eq!(trailing(Some(0), true, 2), 0);
    }

    #[test]
    fn a_list_rebuilt_from_none_or_a_table_with_no_tree_takes_the_options_default() {
        assert_eq!(trailing(Some(2), false, 0), 0);
        assert_eq!(trailing(None, true, 2), 2);
    }

    #[test]
    fn the_leading_flag_always_comes_from_the_options_default() {
        assert_eq!(trailing(Some(2), true, 1), 3);
        assert_eq!(trailing(Some(1), true, 3), 1);
    }
}
