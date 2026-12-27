//! `NodeLayout` — what a node carries beside its slots.
//!
//! A node's layout is the trivia it owns, its base edges, its list slots'
//! stored layout, where it came from (a read node's coordinate, a snapshot
//! node's span, the node a rebuilt node was rebuilt from) and the edges
//! whose neighbour a rebuild changed. The wire sends it as `$_layout`,
//! absent when the node has none. The edges never cross: the prepare walk
//! fills them. A node stores it boxed in an `Option`, so it costs a
//! payload one pointer, and reads it through `Layout`, so an absent layout
//! reads as an empty one.

use crate::heap::HeapBytes;
use crate::options::{Edges, Side};
use crate::prepare::{Prepare, RenderContext};
use crate::render::{Render, RenderError, RenderResult, RenderSink};
use crate::slot::NodeCoordinate;
use crate::trivia::{Framing, NodeTrivia, TriviaSeam};
use crate::types::KindId;

#[derive(Debug, Clone, PartialEq)]
pub struct NodeLayout<T> {
    pub trivia: Option<NodeTrivia<T>>,
    pub edges: Option<Edges>,
    /// Where a read node came from: its own coordinate. The reader writes it
    /// for every native node it reads; a built node has none. No bytes render
    /// from it: JavaScript crosses an untouched node as this coordinate, and an
    /// edited one without it. The writer tells the node's own frames by it
    /// (`RenderSink::in_frame_of`).
    pub at: Option<NodeCoordinate>,
    /// Where a snapshot node lies: its span measured from the start of the
    /// native node that holds it. A snapshot node has no `at`; a read or built
    /// node has no span.
    pub span: Option<crate::points::PointSpan>,
    /// A root's flanks as its read stamped them, or what an edit of it left
    /// of them (`$_layout.flanks`, `layout_kinds::Flanks`), which its prepare
    /// resolves to its edges (`prepare::root_flanks`). Every other node has
    /// none.
    pub flanks: crate::layout_kinds::Flanks,
    /// A list's own choice for (`true`) or against a separator after its
    /// last item (`$_layout.trailing`), which its delimiters default takes
    /// when no setting says otherwise (`prepare::LayoutTarget::chosen_delimiter`):
    /// a parsed list's as its read stamped its delimiters, carried by each
    /// copy and each list its items were set on, never by a list put in its
    /// place. None for a list that has made none.
    pub trailing: Option<bool>,
    /// The node's text as its read found it (`$_layout.text`), for a kind
    /// whose slots don't spell all of it (`options::KindFlags::KEEPS_TEXT`):
    /// what it prints in place of its slots. A copy carries it, a change of a
    /// slot drops it. A node still in its tree prints from its source and has
    /// none here.
    pub text: Option<Box<str>>,
    /// The edges whose neighbour a built holder changed (`$_layout.changed`):
    /// at prepare the node's sides there drop their layout runs and balance
    /// the depth of the runs they keep (`trivia::on_changed_edge`).
    pub changed: crate::slot::ChangedEdges,
    /// The sides of the node's unit children (`$_layout.units`), which a
    /// slot stores as a bare kind and so carry no layout of their own: each
    /// by its slot and its item in that slot (`UnitSides`). A read that seats
    /// sides fills it for each unit it reads inline; a rebuilt node's are the
    /// ones JavaScript carries from the node it was rebuilt from, at the items
    /// they moved to. The render frames each unit by them (`render_unit`).
    pub units: Vec<UnitSides<T>>,
    /// The layout of each of the node's list slots whose separator gaps the
    /// source spells apart from the options (`$_layout.slots`,
    /// `SlotLayout`). A read writes it; a rebuilt node's are the ones
    /// JavaScript carries from the node it was rebuilt from.
    pub slots: Vec<SlotLayout>,
    /// The byte span in its tree's source of each of a token interior's
    /// captures, one per capture field at the index the derive stamps it
    /// (`None` where its group did not match). A read writes it; a built node
    /// has none. It never crosses: a record keeps each span in its capture's
    /// cell.
    pub captures: Vec<Option<crate::types::Span>>,
    /// The row of each unit child the read took inline, by its slot and its
    /// item there: a parsed record's unit cell names it, so the unit's sides
    /// key by its row as any parsed node's do. A read writes it; a built node
    /// has none. It never crosses.
    pub unit_rows: Vec<UnitRow>,
    /// The base slice of a changed node (`$_layout.base`), which its render
    /// writes it over (`RenderSink::splice`).
    pub base: Option<Box<NodeBase>>,
    /// The bytes a read node's template writes, where the comments and
    /// `ERROR`s its edge items hold stand past its own ends: from the first
    /// to the last of them (`$_layout.written`). JavaScript takes them for the
    /// base slice of a node changed from it. A read writes it; it never
    /// crosses back.
    pub written: Option<crate::types::Span>,
    /// The bytes of a read node and of its sides, where an `ERROR` is the
    /// outermost entry of one: it takes its text only, so it doesn't say
    /// where it stands (`$_layout.withSides`). A read writes it; it never
    /// crosses back.
    pub with_sides: Option<crate::types::Span>,
    /// The stretches of a read node's two outer sides, in the order they
    /// stand in; none for a side in one (`$_layout.stretches`). A read writes
    /// them; they never cross back.
    pub stretches: Option<Box<[Vec<crate::types::Span>; 2]>>,
}

/// Where a side stands: `entries`, the bytes of what it holds from the one next
/// to its node on, as the stretches that nothing but blank space divides. A
/// token of the node that holds this one divides two, as the first `;` does
/// the comments in `for (/* a */; /* b */ i++)`, which both lead `i++`. An
/// edit that left out a side from its first byte to its last would take such
/// a token along. Of several stretches the one next to the node reaches to
/// its edge, byte `edge`, and is empty where a token stands right there.
pub(crate) fn stretches(text: &[u8], entries: &[crate::types::Span], edge: Option<u32>) -> Vec<crate::types::Span> {
    use crate::types::Span;
    let over = |one: Span, other: Span| Span { start: one.start.min(other.start), end: one.end.max(other.end) };
    let divided = |one: Span, other: Span| {
        let between = if one.end <= other.start { one.end..other.start } else { other.end..one.start };
        text.get(between.start as usize..between.end as usize).is_some_and(|bytes| !crate::utf8::chars(bytes).all(char::is_whitespace))
    };
    let mut found: Vec<Span> = Vec::new();
    for &span in edge.map(|edge| Span { start: edge, end: edge }).iter().chain(entries) {
        match found.last_mut() {
            Some(last) if !divided(*last, span) => *last = over(*last, span),
            _ => found.push(span),
        }
    }
    if found.len() > 1 { found } else { entries.iter().copied().reduce(over).into_iter().collect() }
}

/// The row of one unit child a read took inline, by the slot that holds it
/// (its wire key) and its item in that slot.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UnitRow {
    pub slot: &'static str,
    pub item: crate::types::ItemIndex,
    pub row: crate::types::NodeIndex,
}

/// A list slot's layout: the class its separator gaps take before and after
/// the separator, and its separator token, each only where its occurrence's
/// source takes one apart from the options in effect when it was read. Every
/// separator gap of the slot, existing or inserted, renders it, below a
/// gap's own layout entry (`prepare::SlotTarget::fill_gaps`).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SlotLayout {
    /// The slot's wire key.
    pub slot: String,
    pub before: Option<KindId>,
    pub after: Option<KindId>,
    pub separator: Option<KindId>,
}

impl HeapBytes for SlotLayout {
    fn heap_bytes(&self) -> usize {
        let Self { slot, before, after, separator } = self;
        slot.heap_bytes() + before.heap_bytes() + after.heap_bytes() + separator.heap_bytes()
    }
}

impl SlotLayout {
    /// Whether the layout stores anything.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.before.is_none() && self.after.is_none() && self.separator.is_none()
    }
}

/// How much of a parsed tree's layout it stores apart from the options in
/// effect when it was read (`ParsedTree::stored_layout`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct StoredLayout {
    /// The list slots that store a layout (`SlotLayout`).
    pub slots: u32,
}

/// The work a parsed tree's layout reads have done so far, counted where it
/// is done (`ParsedTree::layout_work`): a diagnostic, so a growth test
/// compares counts, never times. The addon's `layoutWork` answers every
/// count.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
#[cfg_attr(feature = "napi-bindings", napi_derive::napi(object))]
pub struct LayoutWork {
    /// The levels the lookup cursors of the tree's calls climbed to reach
    /// the nodes they looked up (`read::goto_from`), which bound the levels
    /// they descended.
    pub cursor_climbs: u32,
    /// The siblings the lookup cursors of the tree's calls stepped across to
    /// reach the nodes they looked up (`read::goto_from`): with
    /// `cursor_climbs`, the cost of their moves before they descend.
    pub sibling_steps: u32,
    /// The moves trivia placement made down from the node its cursor was
    /// created at, the tree's root or the node of a reader's cursor it moves,
    /// to a node below that node's children (`nodes::TreeNodes::root_descents`):
    /// the lookups whose descent `cursor_climbs` does not bound.
    pub root_descents: u32,
    /// The nodes the depth moves of the tree's slices walked, its depth
    /// members found once for every move (`DepthMembers::of`).
    pub depth_nodes: u32,
    /// The times a call was handed the tree's tree-sitter tree
    /// (`ParsedTree::tree`): to navigate it, read it or hydrate from it.
    pub tree_reads: u32,
}

/// The running counts behind [`LayoutWork`], kept on the tree.
#[derive(Debug, Default)]
pub struct LayoutWorkCounter {
    cursor_climbs: std::sync::atomic::AtomicU64,
    sibling_steps: std::sync::atomic::AtomicU64,
    root_descents: std::sync::atomic::AtomicU64,
    depth_nodes: std::sync::atomic::AtomicU64,
    tree_reads: std::sync::atomic::AtomicU64,
}

impl LayoutWorkCounter {

    pub fn cursor_climbs(&self, n: u32) {
        self.cursor_climbs.fetch_add(u64::from(n), std::sync::atomic::Ordering::Relaxed);
    }

    pub fn sibling_steps(&self, n: u32) {
        self.sibling_steps.fetch_add(u64::from(n), std::sync::atomic::Ordering::Relaxed);
    }

    pub fn root_descents(&self, n: u32) {
        self.root_descents.fetch_add(u64::from(n), std::sync::atomic::Ordering::Relaxed);
    }

    pub fn depth_nodes(&self, n: u32) {
        self.depth_nodes.fetch_add(u64::from(n), std::sync::atomic::Ordering::Relaxed);
    }

    pub fn tree_reads(&self, n: u32) {
        self.tree_reads.fetch_add(u64::from(n), std::sync::atomic::Ordering::Relaxed);
    }

    /// The counts so far.
    pub fn counts(&self) -> LayoutWork {
        let read = |count: &std::sync::atomic::AtomicU64| u32::try_from(count.load(std::sync::atomic::Ordering::Relaxed)).unwrap_or(u32::MAX);
        LayoutWork { cursor_climbs: read(&self.cursor_climbs), sibling_steps: read(&self.sibling_steps), root_descents: read(&self.root_descents), depth_nodes: read(&self.depth_nodes), tree_reads: read(&self.tree_reads) }
    }
}

/// The layout `layout` holds for the list slot `slot`.
#[must_use]
pub fn slot_layout<'a, T>(layout: Option<&'a NodeLayout<T>>, slot: &str) -> Option<&'a SlotLayout> {
    layout?.slots.iter().find(|entry| entry.slot == slot)
}

/// The entry for the list slot `slot` in `layout`, made with the layout when
/// either is absent.
pub fn slot_entry<'a, T>(layout: &'a mut Option<Box<NodeLayout<T>>>, slot: &str) -> &'a mut SlotLayout {
    let slots = &mut layout.get_or_insert_with(Default::default).slots;
    let at = if let Some(at) = slots.iter().position(|entry| entry.slot == slot) { at } else {
        slots.push(SlotLayout { slot: slot.to_string(), ..SlotLayout::default() });
        slots.len() - 1
    };
    &mut slots[at]
}

/// What a changed node keeps, beside its values, of the text it had: the
/// ranges of its base slice, the source bytes of the node it was changed
/// from, that its edits replaced, each by what fills it now. Every byte
/// outside them is written as it was (`RenderSink::splice`).
///
/// `slots` holds the ranges of its slots' values, by where they start, which
/// is the order the node's template writes them in too. A list whose items
/// changed in number keeps the bytes between two items that both stood there
/// and still do, one after the other: `ReplacedPart::Added` and
/// `ReplacedPart::Kept` name where it doesn't. `leading` and
/// `trailing` are ranges of its own two sides, outside its base slice: they
/// tell a holder that copies the bytes around the node what to leave out.
/// `beside` holds the ranges of such a side that a token of the holder divides
/// from the one next to the node (`stretches`), in the order they stand in.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ReplacedRows {
    /// Whether the node's template lays all of it out anew: an edit changed
    /// what the ranges of single values don't show, as the length of a list.
    pub whole: bool,
    pub leading: Option<crate::types::Span>,
    pub trailing: Option<crate::types::Span>,
    pub beside: Vec<crate::types::Span>,
    pub slots: Vec<ReplacedRow>,
}

impl ReplacedRows {
    /// Adds the row of `part` over `span`: of the value at an item of a slot
    /// that `of` names, else of the node itself, whose body in whole says that
    /// its template lays all of it out anew.
    pub fn push(&mut self, of: Option<(std::borrow::Cow<'static, str>, crate::types::ItemIndex)>, part: ReplacedPart, span: crate::types::Span) {
        match (of, part) {
            (Some((slot, item)), part) => self.slots.push(ReplacedRow { slot, item, part, span }),
            (None, ReplacedPart::Leading) => self.leading = Some(span),
            (None, ReplacedPart::Trailing) => self.trailing = Some(span),
            (None, ReplacedPart::Kept) => self.beside.push(span),
            (None, _) => self.whole = true,
        }
    }

    /// Puts the rows of its slots in the order `order` lists the slots of the
    /// node, the one its template writes them in. Where that isn't the order
    /// of the ranges the template lays all of the node out anew.
    pub fn in_order(&mut self, order: &[&str]) {
        self.beside.sort_unstable_by_key(|span| span.start);
        let rank = |row: &ReplacedRow| order.iter().position(|&slot| slot == row.slot);
        self.slots.sort_by_key(|row| (rank(row), row.item, row.part));
        self.whole |= self.slots.first().is_some_and(|row| rank(row).is_none()) || self.slots.windows(2).any(|pair| pair[1].left_out().start < pair[0].left_out().end);
    }
}

/// A range that an edit of the value at item `item` of the slot `slot` (its
/// wire key) replaced, and the part of the value that fills it. Of one
/// value's parts the leading side comes first and the trailing one last.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReplacedRow {
    pub slot: std::borrow::Cow<'static, str>,
    pub item: crate::types::ItemIndex,
    pub part: ReplacedPart,
    pub span: crate::types::Span,
}

impl ReplacedRow {
    /// The bytes that aren't copied: those of its range, and none for items
    /// that were added, whose row names the item they follow.
    #[must_use]
    pub fn left_out(&self) -> crate::types::Span {
        let start = if self.part == ReplacedPart::Added { self.span.end } else { self.span.start };
        crate::types::Span { start, end: self.span.end }
    }
}

/// The part of a slot's value that fills a replaced range: all of it with
/// its sides, the value without them, one of them, or a value of another
/// kind than the one that stood there, with its sides or without. `Added` and
/// `Kept` say where a list has other items than the slice.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum ReplacedPart {
    /// From this item on, or from the end of the list where its number is
    /// that of the items, what stands next in the slice is written as it
    /// stands there. The range is what the items that stood before it leave:
    /// the items added there fill it, or nothing does. Of the node itself, it
    /// is what one of its sides leaves farther from the node than a token of
    /// the holder (`ReplacedRows::beside`), and of one of its values what the
    /// value's leading side leaves before such a token.
    Kept,
    All,
    Leading,
    Node,
    OtherKind,
    /// A list's item that stood at another place of the slice: the blank line
    /// after this place belonged to the item it had there.
    Moved,
    Trailing,
    /// The items from this one up to the next `Kept` are none of the slice.
    /// They follow the item the range names, from where the item itself starts
    /// to the end of its trailing side, or, from the list's first on, come
    /// before the one that starts where the empty range lies.
    Added,
}

impl ReplacedPart {
    /// The parts, each at the code JavaScript names it by.
    pub const CODES: [Self; 8] = [Self::All, Self::Leading, Self::Node, Self::Trailing, Self::OtherKind, Self::Added, Self::Kept, Self::Moved];
}

/// A changed node's base slice, as its layout keeps it: `at` names the bytes,
/// the node's own name in arena storage, where its record holds them, and the
/// coordinate of the node it was changed from in object storage, and `span`
/// is where they lie in their source.
#[derive(Debug, Clone, PartialEq)]
pub struct NodeBase {
    pub at: crate::slot::NodeIdOrOwnedCoordinate,
    pub span: crate::types::Span,
    pub rows: ReplacedRows,
    /// A root's flanks (`NodeLayout::flanks`).
    pub flanks: crate::layout_kinds::Flanks,
}

impl NodeBase {
    /// The slice as a render reads it.
    #[must_use]
    pub fn slice(&self) -> BaseSlice<'_> {
        BaseSlice { at: self.at.at(), span: self.span, rows: &self.rows, flanks: self.flanks }
    }
}

/// The base slice of a changed node as a render reads it: `at` names the
/// bytes, `span` is where they lie in their source, and `rows` holds the
/// ranges of them that its edits replaced. At an end
/// where `flanks` has a kind, the slice of a root ends in the blank space of
/// its file's end, which its edge writes.
#[derive(Debug, Clone, Copy)]
pub struct BaseSlice<'a> {
    pub at: crate::slot::NodeIdOrCoordinate<'a>,
    pub span: crate::types::Span,
    pub rows: &'a ReplacedRows,
    pub flanks: crate::layout_kinds::Flanks,
}

/// The sides of one unit child, by the slot that holds it (its wire key) and
/// its item in that slot, 0 for a slot holding one value.
#[derive(Debug, Clone, PartialEq)]
pub struct UnitSides<T> {
    pub slot: String,
    pub item: crate::types::ItemIndex,
    pub trivia: NodeTrivia<T>,
}

/// The sides `units` holds for the unit at item `item` of the slot `slot`.
#[must_use]
pub fn unit_sides<'a, T>(units: &'a [UnitSides<T>], slot: &str, item: crate::types::ItemIndex) -> Option<&'a NodeTrivia<T>> {
    units.iter().find(|unit| unit.slot == slot && unit.item == item).map(|unit| &unit.trivia)
}

/// Writes the value at item `item` of the slot `slot` (`body`) framed by the
/// sides `units` holds for it when it is a unit (`unit_sides`), as a
/// coordinate is framed by its node's (`render_framed`).
pub fn render_unit<T: Render + TriviaSeam>(
    units: &[UnitSides<T>],
    slot: &str,
    item: crate::types::ItemIndex,
    w: &mut dyn RenderSink,
    body: impl FnOnce(&mut dyn RenderSink) -> RenderResult,
) -> RenderResult {
    match unit_sides(units, slot, item) {
        Some(trivia) => render_framed(Some(trivia), Edges::default(), None, None, TriviaRole::Owner, w, body),
        None => body(w),
    }
}

/// Writes the value at item `item` of the slot `slot` (`body`) of a node
/// whose units have the sides `units` (`render_unit`), and which, changed, is
/// written over `base` (`RenderSink::splice_slot`).
pub fn render_value<T: Render + TriviaSeam>(
    units: &[UnitSides<T>],
    base: Option<BaseSlice<'_>>,
    slot: &str,
    item: crate::types::ItemIndex,
    w: &mut dyn RenderSink,
    body: impl FnOnce(&mut dyn RenderSink) -> RenderResult,
) -> RenderResult {
    let Some(base) = base else { return render_unit(units, slot, item, w, body) };
    let mut body = Some(body);
    w.splice_slot(base, slot, item, &mut |w| body.take().map_or(Ok(()), |body| render_unit(units, slot, item, w, body)))
}

/// Writes a node's template `body` over its base slice when it has one
/// (`RenderSink::splice`), which may ask first how it comes out.
pub(crate) fn render_over(base: Option<BaseSlice<'_>>, w: &mut dyn RenderSink, body: impl Fn(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
    let Some(base) = base else { return body(w) };
    w.splice(base, &mut |w| body(w))
}

impl<T: Render + TriviaSeam + std::fmt::Debug> crate::view::UnitFrames for NodeLayout<T> {
    fn frame_unit(&self, slot: &str, item: crate::types::ItemIndex, w: &mut dyn RenderSink, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        render_value(&self.units, self.base.as_deref().map(NodeBase::slice), slot, item, w, body)
    }
}

/// What a generated render body reads from its node's layout: its edges, a
/// unit child framed by its sides, and a list slot's unit frames. A native node answers from its `NodeLayout`; a record view
/// answers from its side record.
pub trait BodyLayout<'a>: Copy {
    fn edges(self) -> Edges;

    /// `render_value`.
    fn render_unit(
        self,
        slot: &str,
        item: crate::types::ItemIndex,
        w: &mut dyn RenderSink,
        body: impl FnOnce(&mut dyn RenderSink) -> RenderResult,
    ) -> RenderResult;

    /// A list slot's unit frames, for its `ListView`, when the node has a
    /// layout.
    fn list_units(self, slot: &'a str) -> Option<(&'a str, &'a dyn crate::view::UnitFrames)>;

    /// `trivia::render_inner`: the node's inner trivia, at its inner gap.
    fn render_inner(self, w: &mut dyn RenderSink) -> RenderResult;

    /// `trivia::has_inner`.
    fn has_inner(self) -> bool;

    /// Whether the node came from source: a read node, not a built one.
    fn read(self) -> bool;
}

impl<'a, T: Render + TriviaSeam + std::fmt::Debug + 'a> BodyLayout<'a> for Option<&'a NodeLayout<T>> {
    fn edges(self) -> Edges {
        self.and_then(|layout| layout.edges).unwrap_or(Edges::NONE)
    }

    fn render_unit(
        self,
        slot: &str,
        item: crate::types::ItemIndex,
        w: &mut dyn RenderSink,
        body: impl FnOnce(&mut dyn RenderSink) -> RenderResult,
    ) -> RenderResult {
        render_value(self.map_or(&[], |layout| &layout.units), self.and_then(|layout| layout.base.as_deref()).map(NodeBase::slice), slot, item, w, body)
    }

    fn list_units(self, slot: &'a str) -> Option<(&'a str, &'a dyn crate::view::UnitFrames)> {
        self.map(|layout| (slot, layout as &dyn crate::view::UnitFrames))
    }

    fn render_inner(self, w: &mut dyn RenderSink) -> RenderResult {
        crate::trivia::render_inner(self.and_then(|layout| layout.trivia.as_ref()), w)
    }

    fn has_inner(self) -> bool {
        crate::trivia::has_inner(self.and_then(|layout| layout.trivia.as_ref()))
    }

    fn read(self) -> bool {
        self.is_some_and(|layout| layout.at.is_some())
    }
}

/// A snapshot's layouts (`ParsedTree::snapshot_layouts`): each node's row and
/// its layout, in preorder, crossing as `[row, layout]` pairs.
pub type SnapshotLayouts<T> = Vec<(crate::types::NodeIndex, Box<NodeLayout<T>>)>;

impl<T> Default for NodeLayout<T> {
    fn default() -> Self {
        Self {
            trivia: None,
            edges: None,
            at: None,
            span: None,
            flanks: crate::layout_kinds::Flanks::default(),
            trailing: None,
            text: None,
            changed: crate::slot::ChangedEdges { leading: false, trailing: false },
            units: Vec::new(),
            slots: Vec::new(),
            captures: Vec::new(),
            unit_rows: Vec::new(),
            base: None,
            written: None,
            with_sides: None,
            stretches: None,
        }
    }
}

/// The part a node plays in seating held trivia. An owner seats the trailing
/// entries an earlier owner held, before it renders and again after; an
/// anonymous token is counted among the tokens between an owner and its
/// same-line trailing entries, so the held entries stay held past it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TriviaRole {
    Owner,
    Token,
}

/// A node's layout as its struct stores it.
pub trait Layout {
    type Trivia;
    fn trivia(&self) -> Option<&NodeTrivia<Self::Trivia>>;
    fn edges(&self) -> &Edges;
    fn edges_mut(&mut self) -> &mut Edges;
    /// The stored layout of the node's list slot `slot` (`SlotLayout`).
    fn slot(&self, slot: &str) -> Option<&SlotLayout>;
    /// A list's own trailing choice (`NodeLayout::trailing`).
    fn trailing(&self) -> Option<bool>;
    /// A root's stamped flanks (`NodeLayout::flanks`).
    fn flanks(&self) -> crate::layout_kinds::Flanks;
    /// The coordinate a read node came from (`NodeLayout::at`).
    fn source_coordinate(&self) -> Option<&crate::slot::NodeCoordinate>;
}

impl<T: Prepare + TriviaSeam> Layout for Option<Box<NodeLayout<T>>> {
    type Trivia = T;

    fn trivia(&self) -> Option<&NodeTrivia<T>> {
        self.as_ref()?.trivia.as_ref()
    }

    fn edges(&self) -> &Edges {
        self.as_ref()
            .and_then(|layout| layout.edges.as_ref())
            .unwrap_or(&Edges::NONE)
    }

    fn edges_mut(&mut self) -> &mut Edges {
        self.get_or_insert_with(Default::default)
            .edges
            .get_or_insert_with(Default::default)
    }

    fn slot(&self, slot: &str) -> Option<&SlotLayout> {
        slot_layout(self.as_deref(), slot)
    }

    fn trailing(&self) -> Option<bool> {
        self.as_ref()?.trailing
    }

    fn flanks(&self) -> crate::layout_kinds::Flanks {
        self.as_ref().map_or_else(crate::layout_kinds::Flanks::default, |layout| layout.flanks)
    }

    fn source_coordinate(&self) -> Option<&crate::slot::NodeCoordinate> {
        self.as_ref()?.at.as_ref()
    }
}

/// A prepare's handle on a layout (`prepare::LayoutTarget`) reads it as the
/// layout it borrows.
impl<L: Layout + ?Sized> Layout for &mut L {
    type Trivia = L::Trivia;

    fn trivia(&self) -> Option<&NodeTrivia<Self::Trivia>> {
        (**self).trivia()
    }

    fn edges(&self) -> &Edges {
        (**self).edges()
    }

    fn edges_mut(&mut self) -> &mut Edges {
        (**self).edges_mut()
    }

    fn slot(&self, slot: &str) -> Option<&SlotLayout> {
        (**self).slot(slot)
    }

    fn trailing(&self) -> Option<bool> {
        (**self).trailing()
    }

    fn flanks(&self) -> crate::layout_kinds::Flanks {
        (**self).flanks()
    }

    fn source_coordinate(&self) -> Option<&crate::slot::NodeCoordinate> {
        (**self).source_coordinate()
    }
}

impl<T: Render + TriviaSeam> NodeLayout<T> {
    /// Writes a node of `kind` between its layout: `render_framed` over its
    /// trivia and base edges, its body the text it keeps (`NodeLayout::text`)
    /// or else `body`.
    pub fn render(
        layout: Option<&Self>,
        kind: Option<KindId>,
        role: TriviaRole,
        w: &mut dyn RenderSink,
        body: impl Fn(&mut dyn RenderSink) -> RenderResult,
    ) -> RenderResult {
        let trivia = layout.and_then(|layout| layout.trivia.as_ref());
        let base = layout.and_then(|layout| layout.base.as_deref()).map(NodeBase::slice);
        if let Some(base) = base {
            w.splice_sides(base);
        }
        let edges = layout.and_then(|layout| layout.edges).unwrap_or_default();
        let origin = layout.and_then(|layout| layout.at.as_ref()).map(crate::slot::NodeIdOrCoordinate::from);
        crate::stack::grown(|| match (kind, layout.and_then(|layout| layout.text.as_deref())) {
            (Some(kind), Some(text)) => render_framed(trivia, edges, Some(kind), origin, role, w, |w| write_kept_text(kind, edges, text.as_bytes(), w)),
            _ => render_framed(trivia, edges, kind, origin, role, w, |w| render_over(base, w, body)),
        })
    }
}

/// Writes `text`, the whole of a comment or directive of `kind`, between the
/// kind's edges, `edges` those the node stamps: what a text in a side writes,
/// and what a node that keeps its text writes in place of its slots
/// (`options::KindFlags::KEEPS_TEXT`). Such a text ends its line, so the line
/// breaks that end it are layout (`RenderSink::layout_text_bytes`).
///
/// # Errors
///
/// What `w` refuses.
pub(crate) fn write_kept_text(kind: KindId, edges: Edges, text: &[u8], w: &mut dyn RenderSink) -> RenderResult {
    w.edge(kind, Side::Before, edges.before);
    w.layout_text(text)?;
    w.edge(kind, Side::After, edges.after);
    Ok(())
}

/// Writes a node of `kind` between its trivia and base edges. An owner first
/// seats the trailing trivia an earlier owner held; then the node's leading entries,
/// the body, and its trailing entries render. Before the leading entries
/// and after the body the sink is handed each side of the node's stamped
/// base edges (`RenderSink::unsited_edge`), which writes a stamp only where
/// the kind has no edge site of its own, so a list gap's source class or a
/// seat on a leaf item renders although no template writes that edge.
/// Before its leading side the sink is told the kind is about to be written
/// (`RenderSink::stay_on_line`), so a kind that spells only its list's
/// terminator takes no line break before it.
/// After the body the sink is told the kind was written
/// (`RenderSink::end_line_after`), so a line-terminated kind holds its line
/// end before any trailing entry renders, and an owner seats what its
/// children held, so held trivia never passes a token outside its parent. A
/// folded coordinate with outside trivia renders through it too, its slice as
/// the body.
pub fn render_framed<F: Framing + ?Sized>(
    trivia: Option<&F>,
    edges: Edges,
    kind: Option<KindId>,
    origin: Option<crate::slot::NodeIdOrCoordinate<'_>>,
    role: TriviaRole,
    w: &mut dyn RenderSink,
    body: impl FnOnce(&mut dyn RenderSink) -> RenderResult,
) -> RenderResult {
    if role == TriviaRole::Owner {
        w.seat_trailing()?;
    }
    if let Some(kind) = kind {
        w.unsited_edge(kind, Side::Before, edges.before);
        w.stay_on_line(kind);
    }
    if let Some(trivia) = trivia {
        w.within_side(true);
        trivia.frame_leading(w)?;
        w.within_side(false);
    }
    w.open_frame(origin);
    let ends_in_layout = kind.is_some_and(|kind| w.kind_has(kind, crate::options::KindFlags::LAYOUT_BREAKS));
    w.with_swallow_cr(ends_in_layout, |w| {
        if let Some(kind) = kind {
            w.enter_kind(kind);
        }
        let written = body(w);
        if kind.is_some() {
            w.exit_kind();
        }
        written
    })?;
    w.close_frame();
    if let Some(kind) = kind {
        w.unsited_edge(kind, Side::After, edges.after);
        w.end_line_after(kind);
    }
    if role == TriviaRole::Owner {
        w.seat_trailing()?;
    }
    if let Some(trivia) = trivia {
        w.within_side(true);
        trivia.frame_trailing(w)?;
        w.within_side(false);
    }
    Ok(())
}

impl<T: Prepare + TriviaSeam + 'static> Prepare for NodeLayout<T> {
    fn prepare(&mut self, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        let changed = std::mem::take(&mut self.changed);
        if let Some(trivia) = self.trivia.as_mut() {
            trivia.trim_changed(changed);
        }
        for unit in &mut self.units {
            unit.trivia.prepare(ctx)?;
        }
        self.trivia.prepare(ctx)
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::FromNapiValue for Box<NodeLayout<T>>
{
    unsafe fn from_napi_value(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Self> {
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        Ok(Box::new(unsafe { NodeLayout::from_napi_value(env, napi_val)? }))
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::ToNapiValue for Box<NodeLayout<T>> {
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        unsafe { NodeLayout::to_napi_value(env, *val) }
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::FromNapiValue
    for NodeLayout<T>
{
    unsafe fn from_napi_value(
        env: ::napi::sys::napi_env,
        napi_val: ::napi::sys::napi_value,
    ) -> ::napi::Result<Self> {
        use crate::boundary::property;
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        let flanks = match unsafe { property::<u32>(env, napi_val, c"flanks")? } {
            Some(word) => crate::layout_kinds::Flanks::of_word(word).ok_or_else(|| ::napi::Error::from_reason(format!("$_layout.flanks {word} names no two gap kinds")))?,
            None => crate::layout_kinds::Flanks::default(),
        };
        // SAFETY: as above, and `base` was just read from `napi_val`, so it is live in `env`.
        let base = unsafe {
            match property::<::napi::bindgen_prelude::Object>(env, napi_val, c"base")? {
                Some(base) => Some(Box::new(NodeBase::from_napi(env, ::napi::JsValue::raw(&base), flanks)?)),
                None => None,
            }
        };
        // SAFETY: as above.
        unsafe {
            Ok(Self {
                trivia: property(env, napi_val, c"trivia")?,
                edges: None,
                at: match property::<::napi::bindgen_prelude::Object>(env, napi_val, c"at")? {
                    Some(at) => Some(
                        crate::slot::coordinate_from_napi(env, ::napi::JsValue::raw(&at))?
                            .ok_or_else(|| ::napi::Error::from_reason("$_layout.at carries no $treeHandle"))?,
                    ),
                    None => None,
                },
                span: property(env, napi_val, c"span")?,
                flanks,
                changed: property(env, napi_val, c"changed")?.unwrap_or_default(),
                trailing: property(env, napi_val, c"trailing")?,
                text: property::<String>(env, napi_val, c"text")?.map(String::into_boxed_str),
                units: property(env, napi_val, c"units")?.unwrap_or_default(),
                slots: property(env, napi_val, c"slots")?.unwrap_or_default(),
                captures: Vec::new(),
                unit_rows: Vec::new(),
                base,
                written: None,
                with_sides: None,
                stretches: None,
            })
        }
    }
}

#[cfg(feature = "napi-bindings")]
impl NodeBase {
    /// `{ at, rows: { slot, item, part, span }[] }`, the slot of a row of the
    /// node itself empty, with `flanks` the node's.
    ///
    /// # Safety
    ///
    /// `napi_val` is an object live in `env`.
    unsafe fn from_napi(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value, flanks: crate::layout_kinds::Flanks) -> ::napi::Result<Self> {
        use crate::boundary::property;
        let refused = |what: &str| ::napi::Error::from_reason(format!("$_layout.base carries no {what}"));
        // SAFETY: this fn requires `napi_val` to be live in `env`, and `at` was just read from it.
        let at = unsafe {
            match property::<::napi::bindgen_prelude::Object>(env, napi_val, c"at")? {
                Some(at) => crate::slot::coordinate_from_napi(env, ::napi::JsValue::raw(&at))?,
                None => None,
            }
        };
        let mut rows = ReplacedRows::default();
        // SAFETY: as above.
        for WireRow { slot, item, part, span } in unsafe { property::<Vec<WireRow>>(env, napi_val, c"rows")? }.unwrap_or_default() {
            let part = ReplacedPart::CODES.get(part as usize).copied().ok_or_else(|| refused(&format!("part of the code {part}")))?;
            rows.push((!slot.is_empty()).then(|| (slot.into(), item)), part, span);
        }
        let at = at.ok_or_else(|| refused("coordinate"))?;
        Ok(Self { span: at.span, at: crate::slot::NodeIdOrOwnedCoordinate::Coordinate(at), rows, flanks })
    }
}

/// A row of `$_layout.base` as it crosses: a `ReplacedRow`, its part by its
/// code.
#[cfg(feature = "napi-bindings")]
struct WireRow {
    slot: String,
    item: crate::types::ItemIndex,
    part: u32,
    span: crate::types::Span,
}

#[cfg(feature = "napi-bindings")]
impl ::napi::bindgen_prelude::FromNapiValue for WireRow {
    unsafe fn from_napi_value(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Self> {
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        unsafe {
            let row = crate::boundary::object(env, napi_val)?;
            Ok(Self {
                slot: crate::boundary::required(env, row, c"slot", "ReplacedRow")?,
                item: crate::boundary::required(env, row, c"item", "ReplacedRow")?,
                part: crate::boundary::required(env, row, c"part", "ReplacedRow")?,
                span: crate::boundary::required(env, row, c"span", "ReplacedRow")?,
            })
        }
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::FromNapiValue for UnitSides<T> {
    /// `{ slot, item, leading?, trailing?, inner? }`.
    unsafe fn from_napi_value(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Self> {
        use crate::boundary::property;
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        unsafe {
            Ok(Self {
                slot: property(env, napi_val, c"slot")?.ok_or_else(|| ::napi::Error::from_reason("a unit's sides name its slot"))?,
                item: property(env, napi_val, c"item")?.unwrap_or(crate::types::ItemIndex(0)),
                trivia: NodeTrivia::from_napi_value(env, napi_val)?,
            })
        }
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::ToNapiValue for UnitSides<T> {
    /// `{ slot, item, leading?, trailing?, inner? }`, each side only when present.
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        use crate::boundary::{object_with_present, present};
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        unsafe {
            object_with_present(env, &[
                present(env, c"slot", Some(val.slot))?,
                present(env, c"item", Some(val.item))?,
                present(env, c"leading", val.trivia.leading)?,
                present(env, c"trailing", val.trivia.trailing)?,
                present(env, c"inner", val.trivia.inner)?,
            ])
        }
    }
}

#[cfg(feature = "napi-bindings")]
impl ::napi::bindgen_prelude::FromNapiValue for SlotLayout {
    /// `{ slot, before?, after?, separator? }`.
    unsafe fn from_napi_value(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Self> {
        use crate::boundary::property;
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        unsafe {
            Ok(Self {
                slot: property(env, napi_val, c"slot")?.ok_or_else(|| ::napi::Error::from_reason("a slot's layout names its slot"))?,
                before: property(env, napi_val, c"before")?,
                after: property(env, napi_val, c"after")?,
                separator: property(env, napi_val, c"separator")?,
            })
        }
    }
}

#[cfg(feature = "napi-bindings")]
impl ::napi::bindgen_prelude::ToNapiValue for SlotLayout {
    /// `{ slot, before?, after?, separator? }`, each class only when present.
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        use crate::boundary::{object_with_present, present};
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        unsafe {
            object_with_present(env, &[
                present(env, c"slot", Some(val.slot))?,
                present(env, c"before", val.before)?,
                present(env, c"after", val.after)?,
                present(env, c"separator", val.separator)?,
            ])
        }
    }
}

#[cfg(feature = "napi-bindings")]
impl ::napi::bindgen_prelude::ToNapiValue for StoredLayout {
    /// `{ slots }`.
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        use crate::boundary::{object_with_present, present};
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        unsafe {
            object_with_present(env, &[
                present(env, c"slots", Some(val.slots))?,
            ])
        }
    }
}

#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::ToNapiValue for NodeLayout<T> {
    /// `{ trivia?, at?, span?, flanks?, trailing?, text?, units?, slots?, written?, withSides?, stretches? }`, each only when present: what a read writes.
    /// The edges and the base slice never cross back.
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        use crate::boundary::{object_with_present, present, present_with};
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        unsafe {
            object_with_present(env, &[
                present(env, c"trivia", val.trivia)?,
                present_with(c"at", val.at, |at| crate::slot::coordinate_to_napi(env, &at))?,
                present(env, c"span", val.span)?,
                present(env, c"flanks", (!val.flanks.is_none()).then(|| val.flanks.word()))?,
                present(env, c"trailing", val.trailing)?,
                present(env, c"text", val.text.map(String::from))?,
                present(env, c"units", (!val.units.is_empty()).then_some(val.units))?,
                present(env, c"slots", (!val.slots.is_empty()).then_some(val.slots))?,
                present(env, c"written", val.written)?,
                present(env, c"withSides", val.with_sides)?,
                present(env, c"stretches", val.stretches.map(|sides| Vec::from(*sides as [_; 2])))?,
            ])
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::spacing::SeamStrength;
    use crate::types::KindId;
    use super::{NodeLayout, TriviaRole};
    use crate::render::{Render, RenderResult, RenderSink};
    use crate::slot::SlotValue;
    use crate::trivia::{NodeTrivia, TriviaEntry};

    /// A trivia entry that writes its text and then its after edge, as a
    /// comment kind's template does: a line comment's edge breaks the line,
    /// a block comment's is a space. A `#` comment has no edge of its own, so
    /// only its held line end breaks the line. `"\n"` and `" "` are layout
    /// entries, a line break and a space. The render protocol is under test,
    /// not any grammar's comment template.
    #[derive(Debug, Clone, PartialEq)]
    struct MockTrivia(String);

    crate::refuse_napi_codec!(MockTrivia);
    crate::grammar_nodes!(MockTrivia; MockTrivia);

    impl crate::trivia::TriviaSeam for MockTrivia {
        fn seam_gap(&self) -> Option<crate::layout_kinds::LayoutKinds> {
            match self.0.as_str() {
                "\n" => Some(crate::layout_kinds::LayoutKinds::NEWLINE),
                " " => Some(crate::layout_kinds::LayoutKinds::SPACE),
                _ => None,
            }
        }
    }

    impl crate::prepare::Prepare for MockTrivia {
        fn prepare(&mut self, _: &crate::prepare::RenderContext<'_>) -> Result<(), crate::render::RenderError> {
            Ok(())
        }
    }

    impl Render for MockTrivia {
        fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
            w.text(&self.0)?;
            if self.0.starts_with("/*") {
                w.seam(crate::layout_kinds::LayoutKinds::SPACE);
            } else {
                if !self.0.starts_with('#') {
                    w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                }
                w.hold_line_end(crate::render::LineHold::Terminated);
            }
            Ok(())
        }
    }

    struct MockNode {
        text: &'static str,
        layout: Option<Box<NodeLayout<MockTrivia>>>,
    }

    impl Render for MockNode {
        fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
            NodeLayout::render(self.layout.as_deref(), Some(crate::types::KindId(9)), TriviaRole::Owner, w, |w| {
                w.text(self.text)
            })
        }
    }

    fn entry(text: &str) -> TriviaEntry<MockTrivia> {
        TriviaEntry::new(SlotValue::Node(MockTrivia(text.to_string())))
    }

    /// Leading entries each on its own line: a line break after each, as the
    /// table lays them out, unless the entry's span ends its line.
    fn leading(texts: &[&str]) -> Vec<TriviaEntry<MockTrivia>> {
        texts.iter().flat_map(|t| std::iter::once(entry(t)).chain((!t.ends_with('\n')).then(|| entry("\n")))).collect()
    }

    /// Trailing entries on the owner's line (`same_line`), or each on a line
    /// of its own, after a line break.
    fn trailing(texts: &[&str], same_line: bool) -> Vec<TriviaEntry<MockTrivia>> {
        texts.iter().flat_map(|t| (!same_line).then(|| entry("\n")).into_iter().chain(std::iter::once(entry(t)))).collect()
    }

    fn owner(text: &'static str, leading_texts: &[&str], trailing_texts: &[&str], same_line: bool) -> MockNode {
        MockNode {
            text,
            layout: Some(Box::new(NodeLayout {
                trivia: Some(NodeTrivia { leading: Some(leading(leading_texts)), trailing: Some(trailing(trailing_texts, same_line)), inner: None }),
                ..Default::default()
            })),
        }
    }

    fn bare(text: &'static str) -> MockNode {
        MockNode { text, layout: None }
    }

    fn render_with(f: impl FnOnce(&mut dyn RenderSink) -> RenderResult) -> String {
        let mut s = Vec::new();
        let mut w = crate::spacing::SpacingWriter::new(&mut s, crate::spacing::WordMatcher::default_ident());
        f(&mut w).unwrap();
        w.finish().unwrap();
        String::from_utf8(s).unwrap()
    }

    fn render(t: &MockNode) -> String {
        render_with(|w| t.render(w))
    }

    #[test]
    fn an_error_a_call_gives_renders_between_its_sides() {
        let error = |layout| crate::VerbatimNode::Error(Box::new(crate::ErrorNode { text: "@@".to_owned(), facts: None, layout }));
        let text = |node: crate::VerbatimNode<MockTrivia>| render_with(|w| node.render(w));
        assert_eq!(text(error(owner("", &["// a"], &["/* b */"], true).layout)), "// a\n@@ /* b */");
        assert_eq!((text(error(None)), text(crate::VerbatimNode::Text("@@".to_owned()))), ("@@".to_owned(), "@@".to_owned()));
    }

    #[test]
    fn depth_tokens_indent_inside_an_owner_and_stand_alone_only_outside_every_frame() {
        use crate::layout_kinds::LayoutKinds;
        use crate::spacing::{SpacingWriter, WordMatcher};
        const TABLE: crate::render::WhitespaceTable = crate::render::WhitespaceTable {
            text_of: |_| "\n",
            indent: KindId(5),
            dedent: KindId(6),
            leaf_edges: &[],
            gaps: &[(LayoutKinds::NEWLINE.0, KindId(3))],
        };
        fn token(w: &mut dyn RenderSink, kind: KindId) -> RenderResult {
            NodeLayout::<MockTrivia>::render(None, Some(kind), TriviaRole::Owner, w, |w| {
                if kind == TABLE.indent {
                    w.indent();
                    w.seam(LayoutKinds::BREAKING);
                } else {
                    w.dedent(LayoutKinds::NEWLINE);
                }
                Ok(())
            })
        }
        let mut bytes = Vec::new();
        let mut w = SpacingWriter::new(&mut bytes, WordMatcher::default_ident()).with_table(&TABLE).with_indent("  ");
        assert!(w.standalone_depth(TABLE.indent) && w.standalone_depth(TABLE.dedent) && !w.standalone_depth(KindId(9)));
        NodeLayout::<MockTrivia>::render(None, Some(KindId(9)), TriviaRole::Owner, &mut w, |w| {
            assert!(!w.standalone_depth(TABLE.indent) && !w.standalone_depth(TABLE.dedent));
            w.text("{")?;
            token(w, TABLE.indent)?;
            w.text("x")?;
            token(w, TABLE.dedent)?;
            w.text("}")
        })
        .unwrap();
        w.finish().unwrap();
        assert_eq!(String::from_utf8(bytes).unwrap(), "{\n  x\n}");
    }

    #[test]
    fn a_coordinate_renders_between_its_sides_as_a_node_does() {
        struct Sources(std::sync::Arc<str>);
        impl crate::render::SourceTable for Sources {
            fn source_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
                (at.tree() == Some(crate::types::TreeId(1))).then_some(self.0.as_bytes())
            }
            fn sides(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<Box<dyn crate::trivia::FramedTrivia>> {
                Some(Box::new(NodeTrivia { leading: Some(leading(&["// top"])), trailing: Some(trailing(&["// bottom"], false)), inner: None }))
            }
        }
        let sources = Sources(std::sync::Arc::from("CONTENT"));
        let framed: SlotValue<MockTrivia> = SlotValue::Coord(crate::slot::NodeCoordinate::new(crate::types::TreeId(1), crate::types::NodeIndex(0), crate::types::NodeIndex(1), crate::types::Span { start: 0, end: 7 }));
        let mut out = Vec::new();
        let mut w = crate::spacing::SpacingWriter::new(&mut out, crate::spacing::WordMatcher::default_ident()).with_sources(&sources);
        framed.render(&mut w).unwrap();
        w.finish().unwrap();
        assert_eq!(String::from_utf8_lossy(&out), render(&owner("CONTENT", &["// top"], &["// bottom"], false)));
    }

    #[test]
    fn a_trailing_side_of_whitespace_alone_holds_its_gap_against_a_template_break() {
        let owner = MockNode {
            text: "x;",
            layout: Some(Box::new(NodeLayout { trivia: Some(NodeTrivia { leading: None, trailing: Some(vec![entry(" ")]), inner: None }), ..Default::default() })),
        };
        let out = render_with(|w| {
            owner.render(w)?;
            w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
            w.text("}")
        });
        assert_eq!(out, "x; }");
    }

    #[test]
    fn a_node_with_no_layout_renders_its_body() {
        assert_eq!(render(&bare("CONTENT")), "CONTENT");
    }

    #[test]
    fn a_stamped_edge_of_a_kind_with_no_edge_site_is_written_around_the_node() {
        use crate::options::{EdgeArm, Edges};
        const TIGHT: KindId = KindId(1);
        const SPACE: KindId = KindId(2);
        fn text_of(kind: KindId) -> &'static str {
            if kind == SPACE {
                " "
            } else {
                ""
            }
        }
        const TABLE: crate::render::WhitespaceTable = crate::render::WhitespaceTable { text_of, indent: KindId(0), dedent: KindId(0) , leaf_edges: &[], gaps: &[(1, KindId(1)), (2, KindId(2))]};
        let tight = Some(EdgeArm { arm: TIGHT, strength: Some(SeamStrength::Trivia) });
        let edged = |text, edges| MockNode {
            text,
            layout: Some(Box::new(NodeLayout { edges: Some(edges), ..Default::default() })),
        };
        let first = edged("a", Edges { before: None, after: tight });
        let second = edged("b", Edges { before: tight, after: None });
        let mut out = Vec::new();
        let mut w = crate::spacing::SpacingWriter::new(&mut out, crate::spacing::WordMatcher::default_ident()).with_table(&TABLE);
        first.render(&mut w).unwrap();
        w.site_with(SPACE, SeamStrength::Declared);
        w.text(",").unwrap();
        w.site_with(SPACE, SeamStrength::Declared);
        second.render(&mut w).unwrap();
        w.finish().unwrap();
        assert_eq!(String::from_utf8_lossy(&out), "a,b");
    }

    #[test]
    fn leading_entries_render_before_the_node() {
        assert_eq!(render(&owner("CONTENT", &["// hello"], &[], false)), "// hello\nCONTENT");
    }

    #[test]
    fn trailing_entries_render_after_the_node() {
        assert_eq!(render(&owner("CONTENT", &[], &["// end"], false)), "CONTENT\n// end\n");
    }

    #[test]
    fn leading_and_trailing_entries_surround_the_node() {
        assert_eq!(
            render(&owner("CONTENT", &["// top"], &["// bottom"], false)),
            "// top\nCONTENT\n// bottom\n"
        );
    }

    #[test]
    fn several_leading_entries_each_take_a_line() {
        assert_eq!(
            render(&owner("CONTENT", &["// line 1", "// line 2"], &[], false)),
            "// line 1\n// line 2\nCONTENT"
        );
    }

    #[test]
    fn several_trailing_entries_each_take_a_line() {
        assert_eq!(
            render(&owner("CONTENT", &[], &["// end 1", "// end 2"], false)),
            "CONTENT\n// end 1\n// end 2\n"
        );
    }

    #[test]
    fn empty_trivia_renders_the_body_alone() {
        assert_eq!(render(&owner("CONTENT", &[], &[], false)), "CONTENT");
    }

    #[test]
    fn a_same_line_line_comment_keeps_one_line_break_before_the_seam_that_follows() {
        let statement = owner("a;", &[], &["// note"], true);
        let text = render_with(|w| {
            statement.render(w)?;
            w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
            w.text("}")
        });
        assert_eq!(text, "a; // note\n}");
    }

    #[test]
    fn trailing_comments_leave_the_blank_lines_after_their_owner_standing() {
        use crate::layout_kinds::LayoutKinds;
        let followed = |gap: LayoutKinds, comments: &[&str]| {
            let trivia = NodeTrivia { leading: None, trailing: Some(comments.iter().map(|text| entry(text)).collect()), inner: None };
            let layout = NodeLayout { trivia: Some(trivia), ..Default::default() };
            render_with(|w| {
                NodeLayout::render(Some(&layout), Some(KindId(9)), TriviaRole::Owner, w, |w| {
                    w.text("a;")?;
                    w.seam(gap);
                    Ok(())
                })?;
                w.text("b")
            })
        };
        for (gap, written) in [(LayoutKinds::NEWLINE, "\n"), (LayoutKinds::BLANKLINE, "\n\n"), (LayoutKinds::DOUBLE_BLANKLINE, "\n\n\n")] {
            for comment in ["// c", "# c"] {
                assert_eq!(followed(gap, &[comment]), format!("a; {comment}{written}b"));
                assert_eq!(followed(gap, &[comment, "\n", comment]), format!("a; {comment}\n{comment}{written}b"));
            }
        }
    }

    #[test]
    fn a_same_line_trailing_entry_seats_right_after_its_owner() {
        let two = owner("2", &[], &["# two"], true);
        let text = render_with(|w| {
            w.text("{")?;
            two.render(w)?;
            w.text("}")
        });
        assert_eq!(text, "{2 # two\n}");
    }

    #[test]
    fn a_line_comment_whose_span_ends_its_line_breaks_once() {
        assert_eq!(
            render(&owner("CONTENT", &["//! a\n", "//! b\n"], &[], false)),
            "//! a\n//! b\nCONTENT"
        );
    }

    #[test]
    fn a_standalone_render_keeps_a_line_comment_break_and_drops_a_block_comment_space() {
        assert_eq!(render(&owner("a;", &[], &["// end"], true)), "a; // end\n");
        assert_eq!(render(&owner("a;", &[], &["/* end */"], true)), "a; /* end */");
    }

    /// What a render body reads from its node's layout, through the one
    /// trait a record's side record will answer too.
    #[test]
    fn a_body_reads_edges_and_units_through_its_layout() {
        use super::{BodyLayout, SlotLayout};
        use crate::options::{EdgeArm, Edges};

        let none: Option<&NodeLayout<MockTrivia>> = None;
        assert_eq!(none.edges(), Edges::NONE);
        assert!(none.list_units("_items").is_none());
        let mut out = Vec::new();
        let mut w = crate::spacing::SpacingWriter::new(&mut out, crate::spacing::WordMatcher::default_ident());
        none.render_unit("_items", crate::types::ItemIndex(0), &mut w, |w| w.text("x")).unwrap();
        w.finish().unwrap();
        assert_eq!(String::from_utf8_lossy(&out), "x");

        let edges = Edges { before: Some(EdgeArm { arm: KindId(3), strength: None }), after: None };
        let layout = NodeLayout::<MockTrivia> {
            edges: Some(edges),
            slots: vec![SlotLayout { slot: "_items".into(), ..SlotLayout::default() }],
            ..NodeLayout::default()
        };
        let some = Some(&layout);
        assert_eq!(some.edges(), edges);
        assert_eq!(some.list_units("_items").map(|(slot, _)| slot), Some("_items"));
    }

    #[test]
    fn a_body_reads_inner_trivia_through_its_layout() {
        use super::BodyLayout;

        let none: Option<&NodeLayout<MockTrivia>> = None;
        assert!(!none.has_inner());
        let layout = NodeLayout::<MockTrivia> {
            trivia: Some(NodeTrivia { inner: Some(vec![entry("/* a */")]), ..NodeTrivia::default() }),
            ..NodeLayout::default()
        };
        assert!(Some(&layout).has_inner());
        let written = |render: &dyn Fn(&mut dyn RenderSink) -> RenderResult| {
            let mut out = Vec::new();
            let mut w = crate::spacing::SpacingWriter::new(&mut out, crate::spacing::WordMatcher::default_ident());
            render(&mut w).unwrap();
            w.finish().unwrap();
            String::from_utf8(out).unwrap()
        };
        assert_eq!(written(&|w| none.render_inner(w)), "");
        let through_trait = written(&|w| Some(&layout).render_inner(w));
        assert!(through_trait.starts_with("/* a */"));
        assert_eq!(through_trait, written(&|w| crate::trivia::render_inner(layout.trivia.as_ref(), w)));
    }

    /// The delimiters a list with the trailing choice `choice` takes where its options' default is `default`, through its layout as a prepare reads it.
    fn chosen(choice: Option<bool>, default: u8) -> u8 {
        use crate::prepare::LayoutTarget as _;
        let layout: Option<Box<crate::layout::NodeLayout<MockTrivia>>> = Some(Box::new(crate::layout::NodeLayout { trailing: choice, ..crate::layout::NodeLayout::default() }));
        layout.chosen_delimiter(&(), crate::types::Delimiter(default)).expect("a native layout refuses nothing").get()
    }

    #[test]
    fn a_list_s_trailing_choice_for_a_separator_adds_it_to_the_default() {
        assert_eq!(chosen(Some(true), 0), 2);
        assert_eq!(chosen(Some(true), 4), 6);
    }

    #[test]
    fn a_list_s_trailing_choice_against_a_separator_clears_a_trailing_default() {
        assert_eq!(chosen(Some(false), 2), 0);
        assert_eq!(chosen(Some(false), 6), 4, "only the trailing bit changes");
    }

    #[test]
    fn a_list_that_made_no_trailing_choice_takes_the_options_default() {
        assert_eq!(chosen(None, 0), 0);
        assert_eq!(chosen(None, 2), 2);
        assert_eq!(chosen(None, 4), 4);
        let none: Option<Box<crate::layout::NodeLayout<MockTrivia>>> = None;
        assert_eq!(crate::prepare::LayoutTarget::chosen_delimiter(&none, &(), crate::types::Delimiter(2)).expect("a native layout refuses nothing").get(), 2, "a node with no layout made none");
    }

    #[test]
    fn the_leading_flag_always_comes_from_the_options_default() {
        assert_eq!(chosen(Some(true), 1), 3);
        assert_eq!(chosen(Some(false), 3), 1);
    }
}
