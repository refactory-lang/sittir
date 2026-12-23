//! The typed reader's runtime: what every `#[derive(Node)]` expansion
//! calls. A read walks one `TreeCursor` created at the tree's root, so the
//! cursor's descendant index is a node's index in the whole tree. A node's
//! children are surveyed once, routed to slots, and then read in a second
//! pass. A child past the read's depth is a coordinate: its tree and index,
//! its span and its kind. A child no route takes refuses the read. A read
//! seats a node's sides only when its context looks them up in the tree's
//! trivia table (`ReadCtx::sides`), each node by its own index. No grammar
//! fact lives here: each one reaches the reader through a generated
//! attribute.

use crate::tree_sitter;
use crate::heap::HeapBytes;
use crate::layout::NodeLayout;
use crate::slot::{ChangedEdges, NodeCoordinate, SlotValue};
use crate::trivia::{NodeTrivia, TriviaEntry};
use crate::trivia_table::TriviaSide;
use crate::types::{FieldId, ItemIndex, KindId, NodeIndex, Span};
use std::num::NonZeroU32;
use std::sync::OnceLock;
use crate::tree_sitter::{Language, Node, TreeCursor};

pub use crate::nodes::Kid;
pub use crate::nodes::Nodes;
pub use regex::bytes::Captures;

/// Opt-in parser/model drift diagnostics after typed slot routing.
pub const DEBUG_READ_CHECKS: bool = cfg!(feature = "read-debug-checks");

/// The kind `node` has in the grammar, the key of every flag, edge and seat
/// table. The one call of `Node::grammar_id`.
#[allow(clippy::disallowed_methods, reason = "wraps `Node::grammar_id`, which clippy.toml disallows outside this module")]
#[must_use]
pub fn grammar_id(node: &Node<'_>) -> KindId {
    KindId(node.grammar_id())
}

/// The kind the parser shows `node` as: the alias target at an alias site,
/// else the grammar id. Tables are keyed on the grammar id (`grammar_id`),
/// never on this one; the display id is for the places that carry an alias
/// envelope. The one call of `Node::kind_id`.
#[allow(clippy::disallowed_methods, reason = "wraps `Node::kind_id`, which clippy.toml disallows outside this module")]
#[must_use]
pub fn display_id(node: &Node<'_>) -> KindId {
    KindId(node.kind_id())
}

/// The field the cursor's child is tagged with in its parent, none when it is
/// unfielded. The one call of `TreeCursor::field_id`.
#[allow(clippy::disallowed_methods, reason = "wraps `TreeCursor::field_id`, which clippy.toml disallows outside this module")]
#[must_use]
pub fn field_id(cursor: &TreeCursor<'_>) -> Option<FieldId> {
    cursor.field_id().map(|field| FieldId(field.get()))
}

/// `node`'s first child tagged with `field`. The one call of
/// `Node::child_by_field_id`.
#[allow(clippy::disallowed_methods, reason = "wraps `Node::child_by_field_id`, which clippy.toml disallows outside this module")]
#[must_use]
pub fn child_by_field<'t>(node: &Node<'t>, field: FieldId) -> Option<Node<'t>> {
    node.child_by_field_id(field.get())
}

/// The grammar's name for `field`. The one call of `Language::field_name_for_id`.
#[allow(clippy::disallowed_methods, reason = "wraps `Language::field_name_for_id`, which clippy.toml disallows outside this module")]
#[must_use]
pub fn field_name(language: &Language, field: FieldId) -> Option<&str> {
    language.field_name_for_id(field.get())
}

/// The grammar's name for `kind`. The one call of `Language::node_kind_for_id`.
#[allow(clippy::disallowed_methods, reason = "wraps `Language::node_kind_for_id`, which clippy.toml disallows outside this module")]
#[must_use]
pub fn kind_name(language: &Language, kind: KindId) -> Option<&str> {
    language.node_kind_for_id(kind.get())
}

/// Whether the grammar's `kind` is a named one.
#[must_use]
pub fn kind_is_named(language: &Language, kind: KindId) -> bool {
    language.node_kind_is_named(kind.get())
}

/// The kind the grammar names `name`, named or anonymous; `KindId::BLANK`
/// when it names none. The one call of `Language::id_for_node_kind`.
#[allow(clippy::disallowed_methods, reason = "wraps `Language::id_for_node_kind`, which clippy.toml disallows outside this module")]
#[must_use]
pub fn kind_named(language: &Language, name: &str, named: bool) -> KindId {
    KindId(language.id_for_node_kind(name, named))
}

/// How many levels a read expands below the node it starts at.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Depth {
    Levels(NonZeroU32),
    All,
}

impl HeapBytes for Depth {
    fn heap_bytes(&self) -> usize {
        match self {
            Self::Levels(_) | Self::All => 0,
        }
    }
}

impl Depth {
    /// One level: the node's own slots, each child with structure a coordinate.
    pub const ONE: Depth = Depth::Levels(NonZeroU32::MIN);

    /// The depth a child of a node read at `self` is read at, or `None` when
    /// the child is past the last level.
    pub fn below(self) -> Option<Depth> {
        match self {
            Depth::All => Some(Depth::All),
            Depth::Levels(levels) => NonZeroU32::new(levels.get() - 1).map(Depth::Levels),
        }
    }

    /// The depth one level past `self`: the depth whose `below` is `self`.
    #[must_use]
    pub fn above(self) -> Depth {
        match self {
            Depth::All => Depth::All,
            Depth::Levels(levels) => Depth::Levels(levels.saturating_add(1)),
        }
    }

    /// `self`, deepened to at least `levels`: a kind whose items arrive with it.
    #[must_use]
    pub fn at_least(self, levels: u32) -> Depth {
        match (self, NonZeroU32::new(levels)) {
            (Depth::Levels(own), Some(min)) if own < min => Depth::Levels(min),
            _ => self,
        }
    }
}

/// What every read of one tree shares: the source its spans index into, the
/// id its coordinates carry, and the display ids the grammar claims a node by
/// (`ReadNode::decided_kind` of its nodes).
pub struct ReadCtx<'s> {
    pub source: crate::utf8::Text<'s>,
    pub tree_id: Option<crate::types::TreeId>,
    /// The kind a node with these grammar and display ids stamps
    /// (`EngineGrammar::decided_kind`).
    pub decided_kind: fn(KindId, KindId) -> KindId,
    /// Set on a snapshot read (`ReadCtx::snapshot`): each node it reads gets a
    /// span in place of a coordinate, and each trivia entry its text.
    pub snapshot: Option<SnapshotCtx<'s>>,
    /// Where the read takes each node's sides (`ReadCtx::with_sides`): set on
    /// a render read and a snapshot read, absent on a read whose sides the
    /// client asks for itself.
    pub sides: Option<&'s dyn SideLookup>,
    /// The node, by index, whose neighbours changed on the edges given, so
    /// its sides there drop their layout runs (`trivia::without_edge_runs`).
    pub changed: Option<(NodeIndex, ChangedEdges)>,
    /// Set on a read whose client stores a unit variant as its bare kind
    /// (`ReadCtx::inline_units`): past the depth, a child with no named
    /// child is read inline although the read seats sides.
    pub inline_units: bool,
    /// Set on a read whose client fills a list's items as soon as it holds
    /// the list (`ReadCtx::inline_items`): a list kind reads its items at its
    /// own depth, so they arrive with it as read nodes.
    pub inline_items: bool,
    /// Set on a read that keeps only the sides of a node's unit children
    /// (`ReadCtx::units_only`): every other layout it reads is placement
    /// only, with no side, slot or separator looked up.
    pub units_only: bool,
    /// Whether the next node read is where a read starts (`ReadCtx::starts`).
    pub(crate) start: bool,
    /// The child a hydration walk last met among its holder's children: the
    /// walk of that child takes its ids, row and span from here rather than
    /// asking the tree again (`ReadCtx::current`).
    pub at: Option<Kid>,
    /// The names of the nodes of a read whose records outlive its tree
    /// (`ReadCtx::with_names`): each coordinate the read makes carries its
    /// node's.
    pub names: Option<&'s dyn NodeNames>,
    /// Whether the read's root, index 0, is its source's root, whose
    /// coordinate spans the whole source (`ReadCtx::over_records`): unset on
    /// a read rooted at a record, whose row its parse stamped.
    pub root_is_source: bool,
    /// The options the tree is read with, which a list's separator is
    /// resolved against (`ReadCtx::with_read_options`): set on a hydration.
    pub read_options: Option<&'s crate::options::ResolvedOptions>,
}

/// The names the nodes of a read keep past a call, where its records
/// outlive its tree.
pub trait NodeNames {
    /// The name of the node the call knows by `index`; none for an index
    /// the call gave no node.
    fn name(&self, index: NodeIndex) -> Option<crate::types::NodeId>;
}

impl std::fmt::Debug for ReadCtx<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ReadCtx")
            .field("tree_id", &self.tree_id)
            .field("snapshot", &self.snapshot.is_some())
            .field("sides", &self.sides.is_some())
            .field("changed", &self.changed)
            .field("inline_units", &self.inline_units)
            .field("inline_items", &self.inline_items)
            .field("units_only", &self.units_only)
            .field("start", &self.start)
            .finish_non_exhaustive()
    }
}

/// A unit child a read takes inline: its slot's wire key, its item there,
/// its row, and its sides as the read seats them (`ReadCtx::unit_sides`).
#[derive(Debug, Clone, PartialEq)]
pub struct UnitRead<T> {
    pub slot: &'static str,
    pub item: ItemIndex,
    pub row: NodeIndex,
    pub trivia: Option<NodeTrivia<T>>,
}

/// One entry of a node's side as a read seats it, with where it came from.
#[derive(Debug, Clone, PartialEq)]
pub enum SideEntry<T> {
    /// An extra or an `ERROR` of the source: its kind and the bytes it spans.
    Source { entry: TriviaEntry<T>, kind: KindId, span: Span },
    /// A whitespace member of the side: a line break the source has beside
    /// one of its entries, or the blank line before a list item the source
    /// sets apart.
    Layout(TriviaEntry<T>),
    /// An entry a write gave the side.
    Written(TriviaEntry<T>),
}

impl<T> SideEntry<T> {
    pub fn into_entry(self) -> TriviaEntry<T> {
        match self {
            SideEntry::Source { entry, .. } | SideEntry::Layout(entry) | SideEntry::Written(entry) => entry,
        }
    }
}

/// The sides of a tree's nodes: its trivia table and its writes
/// (`ParsedTree::trivia_side`).
pub trait SideLookup {
    /// The entries of `side` of the node at `index` as a
    /// `Vec<SideEntry<T>>` of the grammar's trivia type, without the layout
    /// runs at that edge when `edge_changed`.
    fn side(&self, index: NodeIndex, side: TriviaSide, edge_changed: bool) -> Box<dyn std::any::Any>;
    /// The stored layout of each list slot of the node at `index`
    /// (`layout::SlotLayout`); none where the lookup measures none.
    fn slots(&self, index: NodeIndex) -> Vec<crate::layout::SlotLayout> {
        let _ = index;
        Vec::new()
    }
    /// The first and last child of the node at `index` as a survey finds
    /// them, extras and `ERROR`s included; none for a node with no children
    /// or a lookup that measures none.
    fn end_children(&self, index: NodeIndex) -> Option<[Kid; 2]> {
        let _ = index;
        None
    }
    /// The first byte of the extras and `ERROR`s the leading side of the node
    /// at `index` holds as its source has them, which lie before the node:
    /// the points a snapshot measures on that side. None where the side holds
    /// none, a write replaced it, or the lookup measures none.
    fn leading_start(&self, index: NodeIndex) -> Option<u32> {
        let _ = index;
        None
    }
}

/// What a snapshot read measures with: the source's lines, the descendant
/// index of the node it snapshots, and the start of the native node the read
/// is inside, from which each point it writes is measured. The holder moves
/// as the read enters and leaves a node (`ReadCtx::hold`, `ReadCtx::layout`),
/// and the holders it replaced wait here, so a recursive read frame holds no
/// context of its own.
#[derive(Debug)]
pub struct SnapshotCtx<'s> {
    pub lines: &'s crate::points::LineTable,
    root: NodeIndex,
    holder: crate::points::Point,
    replaced: Vec<crate::points::Point>,
    /// The first byte the read measured that lies before the holder it was
    /// measured from, which no offset names (`unmeasured`).
    before_holder: std::cell::Cell<Option<u32>>,
}

impl<'s> SnapshotCtx<'s> {
    /// A snapshot of the node at `root`, measuring from the byte `holder`,
    /// or from the source's start when absent.
    #[must_use]
    pub fn new(lines: &'s crate::points::LineTable, holder: Option<u32>, root: NodeIndex) -> Self {
        let holder = holder.and_then(|byte| lines.point(byte)).unwrap_or(crate::points::Point::ZERO);
        Self { lines, root, holder, replaced: Vec::new(), before_holder: std::cell::Cell::new(None) }
    }

    /// `span`'s two ends as points measured from the holder's start. A byte
    /// before the holder has no offset: the read notes the first such byte
    /// (`unmeasured`), which refuses the snapshot, and writes the zero
    /// point in its place.
    ///
    /// # Panics
    ///
    /// If `span` lies outside the source the line table measures; a read
    /// node's span always lies inside it.
    #[must_use]
    pub fn span_of(&self, span: Span) -> crate::points::PointSpan {
        let holder = self.holder;
        let point = |byte: u32| {
            let measured = self.lines.point(byte).expect("a node's bytes lie in its source").offset_from(holder);
            if measured.is_none() && self.before_holder.get().is_none() {
                self.before_holder.set(Some(byte));
            }
            measured.unwrap_or(crate::points::Point::ZERO)
        };
        crate::points::PointSpan { start: point(span.start), end: point(span.end) }
    }

    /// The first byte the read measured before the holder it was measured
    /// from, or `None` when every point it wrote names its offset.
    #[must_use]
    pub fn unmeasured(&self) -> Option<u32> {
        self.before_holder.get()
    }
}

/// Where a read node came from: its coordinate in a live tree, or, in a
/// snapshot, its span measured from its holder's start.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Origin {
    Tree(NodeCoordinate),
    Snapshot(crate::points::PointSpan),
    /// A node a read left, by the id that names it past the call.
    Node(crate::query::NamedCoordinate),
}

impl<'s> ReadCtx<'s> {
    pub fn new(source: impl Into<crate::utf8::Text<'s>>, tree_id: impl Into<Option<crate::types::TreeId>>, decided_kind: fn(KindId, KindId) -> KindId) -> Self {
        Self { source: source.into(), tree_id: tree_id.into(), decided_kind, snapshot: None, sides: None, changed: None, inline_units: false, inline_items: false, units_only: false, start: true, at: None, names: None, root_is_source: true, read_options: None }
    }

    /// This read's context, reading with `options`.
    #[must_use]
    pub fn with_read_options(mut self, options: &'s crate::options::ResolvedOptions) -> Self {
        self.read_options = Some(options);
        self
    }

    /// The separator the options this tree is read with write between the
    /// items of a list of `kind`, none for a kind with no separator site.
    #[must_use]
    pub fn separator_of(&self, kind: KindId) -> Option<KindId> {
        self.read_options?.separator_of(kind)
    }

    /// The read names each node its coordinates name by `names`.
    #[must_use]
    pub fn with_names(self, names: Option<&'s dyn NodeNames>) -> Self {
        Self { names, ..self }
    }

    /// The read's root is a record, not its source's root: its coordinate
    /// spans the record's stamped row.
    #[must_use]
    pub fn over_records(self, over: bool) -> Self {
        Self { root_is_source: !over, ..self }
    }

    /// This context, reading a snapshot measured as `snapshot` measures.
    #[must_use]
    pub fn snapshot(self, snapshot: SnapshotCtx<'s>) -> Self {
        Self { snapshot: Some(snapshot), ..self }
    }

    /// This context, seating each node's sides from `sides`.
    #[must_use]
    pub fn with_sides(self, sides: &'s dyn SideLookup) -> Self {
        Self { sides: Some(sides), ..self }
    }

    /// This context, reading a unit variant inline past the depth, as a
    /// client that stores it as its bare kind holds it.
    #[must_use]
    pub fn inline_units(self) -> Self {
        Self { inline_units: true, ..self }
    }

    /// This context, seating the sides of unit children only
    /// (`ReadCtx::unit_sides`): a read whose client keeps nothing of its
    /// layouts but their `units` (`EngineGrammar::read_units`).
    #[must_use]
    pub fn units_only(self) -> Self {
        Self { units_only: true, ..self }
    }

    /// This context, reading a list kind's items at the list's own depth, as
    /// a client that fills a list's items as soon as it holds the list.
    #[must_use]
    pub fn inline_items(self) -> Self {
        Self { inline_items: true, ..self }
    }

    /// Whether the node asking is where this read starts, answered once: the
    /// first node to ask is told yes, and every node the read reaches below
    /// it no. Only the start takes its kind's minimum depth, so no step below
    /// a read's start raises the depth the read was asked for. A context
    /// starts armed; an entry that reads through one context more than once
    /// arms it again before each read (`begin_read`).
    pub fn starts(&mut self) -> bool {
        std::mem::take(&mut self.start)
    }

    /// Marks the next node read as where a read starts (`starts`).
    pub fn begin_read(&mut self) {
        self.start = true;
    }

    /// The child the cursor is on: the one its holder's walk met (`at`) when
    /// that is the cursor's node, else read from the cursor (`Kid::at`).
    #[must_use]
    pub fn current(&self, cursor: &TreeCursor<'_>) -> Kid {
        match self.at {
            Some(at) if at.index == index_of(cursor) => at,
            _ => Kid::at(cursor),
        }
    }

    /// The depth a list kind read at `depth` hands its item slot. On a read
    /// that reads items inline (`inline_items`): one level past its own, so
    /// its items are read at the list's own depth, and one more when its
    /// items are wrappers (`wrapped`), so each wrapper's own slots are too.
    /// Else `depth`, so they are read a level down like any child.
    #[must_use]
    pub fn item_depth(&self, depth: Depth, wrapped: bool) -> Depth {
        match (self.inline_items, wrapped) {
            (false, _) => depth,
            (true, false) => depth.above(),
            (true, true) => depth.above().above(),
        }
    }

    /// Whether a child with no named child, read at `depth` under a node,
    /// is read inline (its node, a unit variant's bare kind) rather than
    /// kept a coordinate: within the depth, on a read that seats no sides,
    /// and on one that reads units inline. A coordinate frames itself with
    /// its sides; an inline unit has no layout, so its holder frames it.
    #[must_use]
    pub fn reads_leaf_inline(&self, depth: Depth) -> bool {
        depth.below().is_some() || self.sides.is_none() || self.inline_units
    }

    /// This context, with the neighbours of the node at `index` changed on
    /// the edges `changed` gives.
    #[must_use]
    pub fn with_changed(self, index: NodeIndex, changed: ChangedEdges) -> Self {
        Self { changed: Some((index, changed)), ..self }
    }

    /// The entries of `side` of the node at `index`, as this context seats
    /// them: on a live read as they are; in a snapshot an extra or an `ERROR`
    /// as its text measured from the holder, and the layout runs as they
    /// are, but on the snapshot's own node, whose outer edges face
    /// neighbours outside it, without the runs at those edges. `None` when
    /// the context looks up no sides or the side is empty.
    fn side<T: crate::trivia::FromTriviaText + 'static>(&self, index: NodeIndex, side: TriviaSide) -> Option<Vec<TriviaEntry<T>>> {
        let lookup = self.sides?;
        let edge_changed = self.changed.is_some_and(|(at, changed)| at == index && changed.on(side));
        let entries = *lookup.side(index, side, edge_changed).downcast::<Vec<SideEntry<T>>>().ok()?;
        let seated: Vec<TriviaEntry<T>> = match &self.snapshot {
            None => entries.into_iter().map(SideEntry::into_entry).collect(),
            Some(snapshot) => {
                let mut entries = entries;
                if index == snapshot.root && side != TriviaSide::Inner {
                    crate::trivia::without_edge_runs(&mut entries, side, |entry| matches!(entry, SideEntry::Layout(_)));
                }
                entries.into_iter().map(|side| self.snapshot_entry(snapshot, side)).collect()
            }
        };
        (!seated.is_empty()).then_some(seated)
    }

    /// A seated entry in a snapshot: an extra as its text, an `ERROR` with
    /// its span, both measured from the holder; a layout run or a written
    /// entry as it is.
    fn snapshot_entry<T: crate::trivia::FromTriviaText>(&self, snapshot: &SnapshotCtx<'_>, side: SideEntry<T>) -> TriviaEntry<T> {
        match side {
            SideEntry::Source { kind, span, .. } => {
                let text = crate::trivia::TriviaText::of_source(kind, self.source, span, Some(snapshot.span_of(span)));
                TriviaEntry::new(SlotValue::Node(T::from_text(text)))
            }
            SideEntry::Layout(entry) | SideEntry::Written(entry) => entry,
        }
    }

    /// The layout of the node at `index`, read from `at`: its sides as this
    /// context seats them, and where it came from. A node whose read held
    /// the context (`ReadCtx::hold`) measures its inner side from its own
    /// start and its leading and trailing sides from the holder its hold
    /// replaced, which it restores.
    pub fn layout<T: crate::trivia::FromTriviaText + 'static>(&mut self, index: NodeIndex, at: Origin, held: bool) -> Box<NodeLayout<T>> {
        if self.units_only {
            if held {
                self.release();
            }
            return Box::new(placed_at(at));
        }
        let inner = self.side(index, TriviaSide::Inner);
        if held {
            self.release();
        }
        let leading = self.side(index, TriviaSide::Leading);
        let trailing = self.side(index, TriviaSide::Trailing);
        let seated = leading.is_some() || trailing.is_some() || inner.is_some();
        let flanks = self.snapshot_flanks(index, &at);
        Box::new(NodeLayout {
            trivia: seated.then_some(NodeTrivia { leading, trailing, inner }),
            flanks,
            slots: self.sides.map_or_else(Vec::new, |lookup| lookup.slots(index)),
            ..placed_at(at)
        })
    }

    /// A snapshot root's flanks (`NodeLayout::flanks`), from its own span
    /// `at` measured from its holder: the gap kind from its start to where
    /// its first child's render begins, and from where its last child's ends
    /// to its end, its children measured from the same holder. A list passes
    /// its edge extras to its edge item, so its first child is where its
    /// first item's render begins, leading trivia included; a trailing extra
    /// reaches to its end point, and a bare item ends where its span does.
    /// No other node, and no root without children, is stamped.
    fn snapshot_flanks(&self, index: NodeIndex, at: &Origin) -> crate::layout_kinds::Flanks {
        let (Some(snapshot), Some(lookup), Origin::Snapshot(own)) = (&self.snapshot, self.sides, at) else { return crate::layout_kinds::Flanks::default() };
        if index != snapshot.root {
            return crate::layout_kinds::Flanks::default();
        }
        let Some([first, last]) = lookup.end_children(index) else { return crate::layout_kinds::Flanks::default() };
        let span = |child: Kid| snapshot.span_of(Span { start: child.start, end: child.end });
        let last = if last.entry() { crate::points::PointSpan::at(span(last).end) } else { span(last) };
        crate::layout_kinds::Flanks {
            before: crate::classify::geometry_gap(&crate::points::PointSpan::at(own.start), &span(first)).kind(),
            after: crate::classify::geometry_gap(&last, &crate::points::PointSpan::at(own.end)).kind(),
        }
    }

    /// `layout`, holding the rows of the node's unit children and the sides
    /// of those that have any (`units`), then the sides of its flags'
    /// keywords (`flags`).
    #[must_use]
    pub fn layout_with_units<T: crate::trivia::FromTriviaText + 'static>(
        &mut self,
        index: NodeIndex,
        at: Origin,
        held: bool,
        units: Vec<UnitRead<T>>,
        flags: impl IntoIterator<Item = crate::layout::UnitSides<T>>,
    ) -> Box<NodeLayout<T>> {
        let mut layout = self.layout(index, at, held);
        layout.unit_rows = units.iter().map(|unit| crate::layout::UnitRow { slot: unit.slot, item: unit.item, row: unit.row }).collect();
        layout.units = units.into_iter().filter_map(|unit| unit.trivia.map(|trivia| crate::layout::UnitSides { slot: unit.slot.to_owned(), item: unit.item, trivia })).chain(flags).collect();
        layout
    }

    /// The sides of the unit child at `index`, read at `depth` under its
    /// holder, which its slot stores as a bare kind, as this context seats
    /// them, leading and trailing, a unit having no inside: `None` when the
    /// context seats none, when the read keeps the unit a coordinate
    /// (`reads_leaf_inline`), or when the unit has none.
    #[must_use]
    pub fn unit_sides<T: crate::trivia::FromTriviaText + 'static>(&self, index: NodeIndex, depth: Depth) -> Option<NodeTrivia<T>> {
        if !self.reads_leaf_inline(depth) {
            return None;
        }
        self.child_sides(index)
    }

    /// The sides of the child at `index`, leading and trailing, as this
    /// context seats them: `None` when it seats none or the child has none.
    /// A flag's keyword, never a coordinate, has its sides read so at any
    /// depth.
    #[must_use]
    pub fn child_sides<T: crate::trivia::FromTriviaText + 'static>(&self, index: NodeIndex) -> Option<NodeTrivia<T>> {
        let leading = self.side(index, TriviaSide::Leading);
        let trailing = self.side(index, TriviaSide::Trailing);
        (leading.is_some() || trailing.is_some()).then_some(NodeTrivia { leading, trailing, inner: None })
    }

    /// In a snapshot, makes the node `at` the holder its slots are measured
    /// from, keeping the holder it replaces for the node's layout to restore
    /// (`layout`). The holder is where the node starts, or, where the leading
    /// side of its first child among `children` begins before that (the
    /// extras a list passes to the item at its edge), where that side begins,
    /// so every point measured from it lies at or after it. Elsewhere nothing
    /// moves.
    ///
    /// # Panics
    ///
    /// If that byte lies outside the source the context's lines measure; a
    /// read node's start and its children's sides always lie inside it.
    pub fn hold(&mut self, at: &Kid, children: &[Kid]) {
        let Some(snapshot) = &self.snapshot else { return };
        let start = self.span_at(at.index, at.span()).start;
        let first = children.iter().find(|child| !child.entry());
        let held = first.and_then(|child| self.sides?.leading_start(child.index)).map_or(start, |leading| leading.min(start));
        let own = snapshot.lines.point(held).expect("a node's start lies in its source");
        if let Some(snapshot) = &mut self.snapshot {
            snapshot.replaced.push(std::mem::replace(&mut snapshot.holder, own));
        }
    }

    /// The first byte a snapshot read measured before the holder it was
    /// measured from (`SnapshotCtx::unmeasured`); `None` on a read that is
    /// no snapshot.
    #[must_use]
    pub fn unmeasured(&self) -> Option<u32> {
        self.snapshot.as_ref()?.unmeasured()
    }

    /// Restores the holder the last `hold` replaced.
    fn release(&mut self) {
        if let Some(snapshot) = &mut self.snapshot {
            snapshot.holder = snapshot.replaced.pop().expect("a release follows its hold");
        }
    }

    /// The kind every coordinate of a node stamps as its `$type`, on every
    /// route: the display id where the grammar claims the node by it (an alias
    /// envelope) or where the node is a relaxed keyword read as its word rule,
    /// the grammar id everywhere else.
    #[must_use]
    pub fn stamped_kind(&self, grammar: KindId, display: KindId) -> KindId {
        (self.decided_kind)(grammar, display)
    }

    /// [`Self::stamped_kind`] of a parsed node.
    #[must_use]
    pub fn node_kind(&self, node: &tree_sitter::Node<'_>) -> KindId {
        self.stamped_kind(grammar_id(node), display_id(node))
    }

    /// Where the node the cursor is on came from: each native node's own
    /// (`NodeLayout::at`, or `::span` in a snapshot).
    #[must_use]
    pub fn at_of(&self, cursor: &TreeCursor<'_>) -> Origin {
        self.origin(&cursor.node(), index_of(cursor))
    }

    /// Where the node at `index` came from: its coordinate, or in a snapshot
    /// its span from this context's holder.
    #[must_use]
    pub fn origin(&self, node: &Node<'_>, index: NodeIndex) -> Origin {
        self.origin_of(self.coordinate(node, index))
    }

    /// Where the node a coordinate `at` of this context's tree names came
    /// from (`origin`).
    #[must_use]
    pub fn origin_of(&self, at: NodeCoordinate) -> Origin {
        match &self.snapshot {
            None => Origin::Tree(at),
            Some(snapshot) => Origin::Snapshot(snapshot.span_of(at.span)),
        }
    }

    /// Where the node `kid` came from: under a snapshot its measured span,
    /// which names no node, else its coordinate.
    #[must_use]
    pub fn origin_of_kid(&self, kid: &Kid) -> Origin {
        match &self.snapshot {
            None => Origin::Tree(self.coordinate_of(kid)),
            Some(snapshot) => Origin::Snapshot(snapshot.span_of(self.span_at(kid.index, kid.span()))),
        }
    }

    /// The bytes a node at `index` spanning `span` stands for: the source's
    /// root stands for the whole file (`coordinate_at`).
    #[must_use]
    pub fn span_at(&self, index: NodeIndex, span: Span) -> Span {
        if self.root_is_source && index == NodeIndex::ROOT { Span::whole(self.source) } else { span }
    }

    /// The coordinate of the node `kid` (`coordinate_at`).
    #[must_use]
    pub fn coordinate_of(&self, kid: &Kid) -> NodeCoordinate {
        self.coordinate_at(kid.index, kid.count, kid.span(), kid.grammar, kid.display)
    }

    /// The coordinate of the node at `index` (`coordinate_at`).
    #[must_use]
    pub fn coordinate(&self, node: &Node<'_>, index: NodeIndex) -> NodeCoordinate {
        self.coordinate_at(index, descendant_count(node), Span::of(node), grammar_id(node), display_id(node))
    }

    /// The coordinate of the node at `index`, with `count` nodes in its
    /// subtree, spanning `span`, with these ids: its tree and rows, its span
    /// and its stamped kind (`stamped_kind`). The source's root spans the
    /// whole source: tree-sitter's root starts at the first token, and the
    /// root stands for the file, whose leading and trailing bytes its
    /// coordinate render must keep.
    fn coordinate_at(&self, index: NodeIndex, count: u32, span: Span, grammar: KindId, display: KindId) -> NodeCoordinate {
        let span = self.span_at(index, span);
        let tree = self.tree_id.expect("a read over records names its nodes by their ids");
        NodeCoordinate { kind: Some(self.stamped_kind(grammar, display)), ..NodeCoordinate::new(tree, index, index + count, span) }.named(self.names.and_then(|names| names.name(index)))
    }

    /// The source text a node spans, as the source names it
    /// (`utf8::Text`).
    #[must_use]
    pub fn text(&self, node: &Node<'_>) -> crate::utf8::Text<'s> {
        self.source.slice(Span::of(node).range())
    }
}

/// The index of the node the cursor is on: its descendant index from the
/// tree's root, which `TreeCursor::goto_descendant` reaches again.
#[allow(clippy::disallowed_methods, reason = "wraps `TreeCursor::descendant_index`, which clippy.toml disallows outside this module")]
#[must_use]
pub fn index_of(cursor: &TreeCursor<'_>) -> NodeIndex {
    NodeIndex(crate::types::narrow(cursor.descendant_index()))
}

/// How many preorder positions the cursor's node lies past the node the
/// cursor was created at: a node's index is its subtree root's index plus
/// this. The one other call of `TreeCursor::descendant_index`.
#[allow(clippy::disallowed_methods, reason = "wraps `TreeCursor::descendant_index`, which clippy.toml disallows outside this module")]
#[must_use]
pub fn offset_of(cursor: &TreeCursor<'_>) -> u32 {
    crate::types::narrow(cursor.descendant_index())
}

/// How many nodes the subtree at `node` holds, itself included: its index
/// plus this is the index just past its subtree. The one call of
/// `Node::descendant_count`.
#[allow(clippy::disallowed_methods, reason = "wraps `Node::descendant_count`, which clippy.toml disallows outside this function")]
#[must_use]
pub fn descendant_count(node: &Node<'_>) -> u32 {
    crate::types::narrow(node.descendant_count())
}

/// Moves a cursor created at the tree's root to the node at `index`, and
/// answers the levels it climbed (`goto_from`).
pub fn goto(cursor: &mut TreeCursor<'_>, index: NodeIndex) -> u32 {
    goto_from(cursor, NodeIndex::ROOT, index)
}

/// Moves a cursor created at the node at descendant `from` to the node at
/// `index`, which lies in that node's subtree: each is numbered from the
/// node the cursor was created at. From where the cursor is, the move climbs
/// a level when the node lies before the one it stands on or no sibling
/// follows; otherwise it steps to the next sibling, and when that doesn't
/// hold the node either, it finds the lowest node holding it on a copy of
/// the cursor and steps along that node's children from the one on its
/// path, so it never steps across the children of a node that doesn't hold
/// the target. It descends from the first node holding `index`, so it costs
/// the path between the two nodes, not the path from the root. Answers the
/// levels it climbed: over a run of moves, a cursor descends as many levels
/// as it climbs, plus the depth it ends at.
pub fn goto_from(cursor: &mut TreeCursor<'_>, from: NodeIndex, index: NodeIndex) -> u32 {
    goto_from_noting_top(cursor, from, index).climbed
}

/// What a cursor's move did before it descended (`goto_from_noting_top`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Moved {
    /// The levels it climbed.
    pub climbed: u32,
    /// The siblings it stepped across.
    pub stepped: u32,
    /// Whether it descends from the node the cursor was created at.
    pub top: bool,
}

/// `goto_from`, answering too the siblings it stepped across and whether it
/// descends from the node the cursor was created at. The one call of
/// `TreeCursor::goto_descendant`; it never asks the cursor its depth, which
/// counts the levels above it.
#[allow(clippy::disallowed_methods, reason = "wraps `TreeCursor::goto_descendant`, which clippy.toml disallows outside this module")]
pub fn goto_from_noting_top(cursor: &mut TreeCursor<'_>, from: NodeIndex, index: NodeIndex) -> Moved {
    let goal = index.index() - from.index();
    let holds = |cursor: &TreeCursor<'_>| {
        let at = offset_of(cursor) as usize;
        (at..at + descendant_count(&cursor.node()) as usize).contains(&goal)
    };
    let mut moved = Moved { climbed: 0, stepped: 0, top: false };
    while !holds(cursor) {
        if goal < offset_of(cursor) as usize || !cursor.goto_next_sibling() {
            if !cursor.goto_parent() {
                break;
            }
            moved.climbed += 1;
            continue;
        }
        moved.stepped += 1;
        if holds(cursor) {
            break;
        }
        let mut probe = cursor.clone();
        let mut levels = 0_u32;
        while !holds(&probe) && probe.goto_parent() {
            levels += 1;
        }
        for _ in 1..levels {
            cursor.goto_parent();
        }
        moved.climbed += levels.saturating_sub(1);
        while !holds(cursor) && cursor.goto_next_sibling() {
            moved.stepped += 1;
        }
        break;
    }
    moved.top = offset_of(cursor) == 0;
    cursor.goto_descendant(goal);
    moved
}

/// Whether a node's children tile its span `start..end`: none at all, or
/// non-trivia children each starting where the one before ends, from the
/// node's start to its end. A text leaf whose children tile it reads the text
/// it spans.
#[must_use]
pub fn tiles(children: &[Kid], span: Span) -> bool {
    let mut at = span.start;
    for child in children {
        if child.entry() || child.start != at {
            return false;
        }
        at = child.end;
    }
    children.is_empty() || at == span.end
}

/// The one id every spelling token of a node displays: its children apart
/// from trivia, each an anonymous token with no field, when there is at
/// least one and all of them display the same id. A multi-token enum member
/// is an alias over its tokens, so each token displays the member's id, and
/// a node whose tokens display different ids spells none of them.
#[must_use]
pub fn spelled_id(children: &[Kid]) -> Option<KindId> {
    let mut tokens = children.iter().filter(|child| !child.entry());
    let first = tokens.next()?;
    let spells = |child: &Kid| !child.named && child.field.is_none() && child.display == first.display;
    (spells(first) && tokens.all(spells)).then_some(first.display)
}

/// Survey the children of the node the cursor is on. The cursor ends where
/// it started.
pub fn survey(cursor: &mut TreeCursor<'_>) -> Vec<Kid> {
    let mut children = Vec::new();
    if cursor.goto_first_child() {
        loop {
            children.push(Kid::at(cursor));
            if !cursor.goto_next_sibling() {
                break;
            }
        }
        cursor.goto_parent();
    }
    children
}

/// Navigation over the tree a reader's cursor walks, the cursor, created at
/// the tree's root, lent for one question: each answer moves it from where
/// it stands to the node asked about and back (`goto_from`), so it ends
/// where it started. The nodes' text is the reader's source.
pub struct LentCursor<'c, 'n, 's> {
    cursor: &'c mut TreeCursor<'n>,
    text: &'s [u8],
}

impl<'c, 'n, 's> LentCursor<'c, 'n, 's> {
    /// Navigation over `cursor`'s tree, parsed from `text`.
    pub fn new(cursor: &'c mut TreeCursor<'n>, text: &'s [u8]) -> Self {
        Self { cursor, text }
    }

    /// The node the cursor stands on.
    #[must_use]
    pub fn here(&self) -> Kid {
        Kid::at(self.cursor)
    }

    fn at<R>(&mut self, index: NodeIndex, answer: impl FnOnce(&mut TreeCursor<'n>) -> R) -> R {
        let here = index_of(self.cursor);
        goto_from(self.cursor, NodeIndex::ROOT, index);
        let answered = answer(self.cursor);
        goto_from(self.cursor, NodeIndex::ROOT, here);
        answered
    }
}

impl<'s> Nodes<'s> for LentCursor<'_, '_, 's> {
    fn text(&self) -> &'s [u8] {
        self.text
    }

    fn kid(&mut self, index: NodeIndex) -> Kid {
        self.at(index, |cursor| Kid::at(cursor))
    }

    fn kids(&mut self, index: NodeIndex) -> std::sync::Arc<[Kid]> {
        self.at(index, |cursor| survey(cursor).into())
    }

    fn edge(&mut self, index: NodeIndex, side: crate::options::Side) -> Option<Kid> {
        self.at(index, |cursor| {
            let moved = match side {
                crate::options::Side::Before => cursor.goto_first_child(),
                crate::options::Side::After => cursor.goto_last_child(),
            };
            moved.then(|| {
                let kid = Kid::at(cursor);
                cursor.goto_parent();
                kid
            })
        })
    }

    fn parent(&mut self, index: NodeIndex) -> Option<NodeIndex> {
        self.at(index, |cursor| cursor.goto_parent().then(|| index_of(cursor)))
    }

    fn missing(&mut self, index: NodeIndex) -> bool {
        self.at(index, |cursor| cursor.node().is_missing())
    }

    fn holds_error(&mut self, index: NodeIndex) -> bool {
        self.at(index, |cursor| {
            let node = cursor.node();
            node.has_error() || crate::nodes::shown_as_error(display_id(&node))
        })
    }
}

/// Where an expansion sends a child.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Route {
    /// An extra or an `ERROR`: trivia, skipped by the read.
    Trivia,
    /// Stored in slot `slot`, by the number codegen stamps on the slot's
    /// field (`SlotId`). `scalar` when the slot stores it as a unit variant.
    Slot { slot: crate::types::SlotId, scalar: bool },
    /// A separator of slot `slot`, stored nowhere. `tagged` when it carries
    /// the slot's own field: only those mark an elided slot's holes.
    Separator { slot: crate::types::SlotId, tagged: bool },
    /// A token the kind's own template writes: skipped.
    Layout,
}

impl HeapBytes for Route {
    fn heap_bytes(&self) -> usize {
        match self {
            Self::Trivia | Self::Layout | Self::Slot { slot: _, scalar: _ } | Self::Separator { slot: _, tagged: _ } => 0,
        }
    }
}

impl Route {
    /// Whether a child routed here is a node its holder keeps as a fixed
    /// token or a presence slot's keyword, which has no cell: a token the
    /// kind's own template writes, or the keyword of a slot `presences`
    /// marks a presence slot, by its number.
    #[must_use]
    pub fn keeps_as_fixed_token_or_presence(self, presences: &[Option<Presence>]) -> bool {
        self == Self::Layout || self.is_presence(presences)
    }

    /// Whether a child routed here is the keyword of a slot `presences`
    /// marks a presence slot, by its number: a boolean slot, which its
    /// holder's record keeps in a bit, or a count slot, which it keeps in a
    /// word. Either way the keyword has no cell of its own, and no query
    /// yields it. A flag's keyword holds its flag's sides, kept by the
    /// flag's site (`Presence::Flag`); a count slot's keeps none. A bitflag
    /// slot is not a presence slot.
    #[must_use]
    pub fn is_presence(self, presences: &[Option<Presence>]) -> bool {
        self.presence(presences).is_some()
    }

    /// How the presence slot whose keyword a child routed here is is kept,
    /// by `presences`; none for any other child.
    #[must_use]
    pub fn presence(self, presences: &[Option<Presence>]) -> Option<Presence> {
        match self {
            Self::Slot { slot, scalar: _ } => presences.get(slot.index()).copied().flatten(),
            _ => None,
        }
    }
}

/// How a presence slot is kept: a flag, the bit `bit` of its holder's
/// record word `word`, or a count, in a word of its own.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Presence {
    Flag { word: u32, bit: u8 },
    Count,
}

/// Why a read failed. Each names the node's kind and its index.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReadError {
    /// A child the kind's model has no route for: a model gap, not data.
    Unrouted { kind: KindId, child: KindId, index: NodeIndex },
    /// A required slot no child filled.
    Missing { kind: KindId, slot: &'static str, index: NodeIndex },
    /// A second child for a slot that holds one.
    Overfull { kind: KindId, slot: &'static str, index: NodeIndex },
    /// A node whose kind no member of the type it was read into takes.
    Unadmitted { kind: KindId, index: NodeIndex },
    /// A token whose text does not match its kind's interior.
    Interior { kind: KindId, index: NodeIndex },
    /// An enum kind whose spelling tokens display none of its members' ids.
    Unspelled { kind: KindId, index: NodeIndex },
    /// A snapshot of the node at `index` that would measure the byte `byte`
    /// from a holder after it, which no offset names.
    Unmeasured { index: NodeIndex, byte: u32 },
}

impl ReadError {
    /// The error as a sentence, kinds named by `name`.
    pub fn describe(&self, name: &dyn Fn(KindId) -> &'static str) -> String {
        match *self {
            ReadError::Unrouted { kind, child, index } => format!(
                "{} (kind {}) has no route for its child {} (kind {}) at index {index}",
                name(kind),
                kind.0,
                name(child),
                child.0
            ),
            ReadError::Missing { kind, slot, index } => {
                format!("{} (kind {}) at index {index} has no child for its required slot `{slot}`", name(kind), kind.0)
            }
            ReadError::Overfull { kind, slot, index } => {
                format!("{} (kind {}) at index {index} has a second child for its slot `{slot}`", name(kind), kind.0)
            }
            ReadError::Unadmitted { kind, index } => {
                format!("{} (kind {}) at index {index} is no member of the type it was read into", name(kind), kind.0)
            }
            ReadError::Interior { kind, index } => {
                format!("{} (kind {}) at index {index} does not match its token interior", name(kind), kind.0)
            }
            ReadError::Unspelled { kind, index } => {
                format!("{} (kind {}) at index {index}: its tokens display none of its members' ids", name(kind), kind.0)
            }
            ReadError::Unmeasured { index, byte } => format!("a snapshot of the node at index {index} would measure byte {byte} from a holder after it"),
        }
    }
}

/// Where a slot sits, for the errors its read raises.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SlotSite {
    pub kind: KindId,
    pub slot: &'static str,
    pub index: NodeIndex,
}

/// The node the cursor is on read one level into `T`: its own slots, each
/// child past them a coordinate. The cursor was created at the tree's root.
pub fn read_coordinate<T: ReadNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>) -> Result<T, ReadError> {
    T::read(cursor, ctx, Depth::ONE)
}

/// A native node a node is read into: a kind's struct, a choice over kinds, or
/// an enum kind's members.
pub trait ReadNode: Sized {
    /// Whether a node with these ids reads into this native node.
    fn admits(grammar: KindId, display: KindId) -> bool;
    /// Whether a child tagged with a slot's field is this slot's: a struct
    /// takes any named child, a choice or an enum its members.
    fn takes_tagged(grammar: KindId, display: KindId, named: bool) -> bool;
    /// Whether a node with these ids is stored as a unit variant.
    #[must_use]
    fn scalar(grammar: KindId, display: KindId) -> bool {
        let _ = (grammar, display);
        false
    }
    /// The kind a node with these ids stamps: the display id where this
    /// native node claims the node by it, the grammar id everywhere else.
    #[must_use]
    fn decided_kind(grammar: KindId, display: KindId) -> KindId {
        let _ = display;
        grammar
    }
    /// What an optional slot of this type holds when no child came: the
    /// blank arm of a choice that has one, as a parsed node keeps its blank.
    #[must_use]
    fn blank() -> Option<Self> {
        None
    }
    /// Read the node the cursor is on. The cursor was created at the tree's
    /// root and ends where it started.
    fn read(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth) -> Result<Self, ReadError>;
    /// [`read`](Self::read) into a fresh box. A node that owns a large
    /// value overrides it to build the value in the box, so the read keeps
    /// no second copy of it on the stack while its children are read.
    fn read_boxed(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth) -> Result<Box<Self>, ReadError> {
        Self::read(cursor, ctx, depth).map(Box::new)
    }
    /// The children of the node `at`, found through `nodes`, as its read
    /// routes them (`Routed`); `None` for a node this native node reads
    /// without routing its children, or one it does not admit.
    fn routes(nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<Routed> {
        let _ = (nodes, at);
        None
    }
    /// How a node with these ids finds its slots (`Router`); `None` for a
    /// node this native node does not admit, or one with no slots.
    #[must_use]
    fn router(grammar: KindId, display: KindId) -> Option<Router> {
        let _ = (grammar, display);
        None
    }
    /// The delimiter flags the read stamps on the list `at`, found through
    /// `nodes` (`delimiter`); `None` for a node that is no list with an
    /// optional flank, or one this native node does not admit.
    fn delimiter(nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<crate::types::Delimiter> {
        let _ = (nodes, at);
        None
    }
    /// The id the read stores for the node `at`, found through `nodes`, when
    /// it stores the node as a unit (an enum kind's member, a choice's unit
    /// variant), resolved as the read resolves it; `None` for a node it
    /// stores as a node, or one it does not admit.
    fn unit_id(nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<KindId> {
        let _ = (nodes, at);
        None
    }
}

/// The route a kind's read gives one child (`Route`), or the refusal of a
/// child it has no route for.
pub type ChildRoute = fn(&Kid) -> Result<Route, ReadError>;

/// The id a slot's read stores for a child, found through a navigation,
/// when it stores the child as a unit (`ReadSlot::unit_id`), by the slot's
/// number.
pub type SlotUnit = fn(crate::types::SlotId, &mut dyn Nodes<'_>, &Kid) -> Option<KindId>;

/// [`ReadNode::unit_id`] of one node.
pub type UnitId = fn(&mut dyn Nodes<'_>, &Kid) -> Option<KindId>;

/// [`ReadNode::routes`] of one kind: the children of a node it reads, as it
/// routes them.
pub type KindRoutes = fn(&mut dyn Nodes<'_>, &Kid) -> Option<Routed>;

/// How a kind finds its slots on a node, each slot by its number: the one
/// codegen stamps on its field (`SlotId`).
#[derive(Clone, Copy)]
pub enum Router {
    /// Each child is routed by the kind's read, one child at a time; the
    /// function `routes` maps over the children. The second function gives
    /// the id a slot stores for a child it stores as a unit, the third every
    /// child with its route (`ReadNode::routes`), and the last is what the
    /// read knows of the slots.
    Children(ChildRoute, SlotUnit, KindRoutes, &'static KindSlots),
    /// The node is one token, and each slot is a named group of its text,
    /// the names in the order of the slots' numbers.
    Interior(&'static Interior, &'static [&'static str]),
    /// The one slot is the node's one child that is not trivia, the hidden
    /// rule the envelope wraps; `unit` gives the id its content stores when
    /// it stores that node as a unit, and `inner` how its content's own kind
    /// finds its slots.
    Envelope { unit: UnitId, inner: fn(KindId, KindId) -> Option<Router> },
}

/// What a kind's read knows of its slots, each by its number: its wire key,
/// whether its field is a list (`RecordCell::LIST`), whether that is an
/// elided one (`ReadSlot::ELIDED`), and whether it is a presence slot and how
/// it is kept (`Presence`), whose keyword has no cell.
#[derive(Debug)]
pub struct KindSlots {
    pub keys: &'static [&'static str],
    pub lists: &'static [bool],
    pub elided: &'static [bool],
    pub presences: &'static [Option<Presence>],
}

/// A node's children as its read routes them: each child (`survey`), the
/// route it takes (`Route`), and what the read knows of the kind's slots.
#[derive(Debug, Clone)]
pub struct Routed {
    pub children: Vec<Kid>,
    pub routes: Vec<Route>,
    pub slots: &'static KindSlots,
}

impl HeapBytes for Routed {
    fn heap_bytes(&self) -> usize {
        let Self { children, routes, slots: _ } = self;
        children.heap_bytes() + routes.heap_bytes()
    }
}

impl Routed {
    /// Whether the child at `child` is a node the routed node keeps as a
    /// fixed token or a presence slot's keyword
    /// (`Route::keeps_as_fixed_token_or_presence`); false for a node that is
    /// no child of it.
    #[must_use]
    pub fn keeps_as_fixed_token_or_presence(&self, child: NodeIndex) -> bool {
        self.route(child).is_some_and(|route| route.keeps_as_fixed_token_or_presence(self.slots.presences))
    }

    /// How the presence slot whose keyword the child at `child` is is kept
    /// (`Route::presence`); none for any other child and for a node that is
    /// no child of it.
    #[must_use]
    pub fn presence(&self, child: NodeIndex) -> Option<Presence> {
        self.route(child).and_then(|route| route.presence(self.slots.presences))
    }

    fn route(&self, child: NodeIndex) -> Option<Route> {
        self.children.iter().position(|kid| kid.index == child).map(|at| self.routes[at])
    }

    /// Each child a slot stores, by its place among `children`, with its slot
    /// and its item there (`slot_items`).
    #[must_use]
    pub fn slot_items(&self) -> Vec<(usize, crate::types::SlotId, ItemIndex)> {
        slot_items(&self.routes, self.slots.elided)
    }
}

/// Each child `routes` sends to a slot, by its place among them, with its
/// slot and its item there, `elided` saying by each slot's number whether
/// it is an elided list. A slot numbers its children in the order they
/// arrive. An elided list's tagged separators make holes that take items of
/// their own, and only a segment's first child takes one (`Elided`). One
/// pass over `routes` counts each slot's arrivals and holes; a second over
/// the children it took gives each its item.
#[must_use]
pub fn slot_items(routes: &[Route], elided: &[bool]) -> Vec<(usize, crate::types::SlotId, ItemIndex)> {
    let mut slots = vec![Arrivals::default(); elided.len()];
    let mut taken = Vec::new();
    for (child, &route) in routes.iter().enumerate() {
        taken.extend(Arrivals::count(&mut slots, route, elided).map(|(slot, before)| (child, slot, before)));
    }
    taken.into_iter().filter_map(|(child, slot, before)| before.item(slots[slot.index()].holes > 0).map(|item| (child, slot, item))).collect()
}

/// What a slot took of its node's children before one of them: how many it
/// numbered, how many of those are the holes of an elided list, and whether
/// the last was an item, so that the next is not its segment's first.
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct Arrivals {
    taken: u32,
    holes: u32,
    after_item: bool,
}

impl Arrivals {
    /// Counts the child `route` sends to one of `slots`, in the order the
    /// children come, `elided` saying by each slot's number whether it is an
    /// elided list. Answers the slot that stores the child and what that
    /// took before it; none for a child no slot stores.
    pub(crate) fn count(slots: &mut [Self], route: Route, elided: &[bool]) -> Option<(crate::types::SlotId, Self)> {
        match route {
            Route::Slot { slot, .. } => {
                let list = &mut slots[slot.index()];
                let before = *list;
                *list = Self { taken: before.taken + 1, after_item: true, ..before };
                Some((slot, before))
            }
            Route::Separator { slot, tagged: true } if elided[slot.index()] => {
                let list = &mut slots[slot.index()];
                *list = Self { taken: list.taken + 1, holes: list.holes + 1, after_item: false };
                None
            }
            _ => None,
        }
    }

    /// The item of the child its slot took after these, `holed` saying
    /// whether the list has a hole anywhere (`slot_items`).
    pub(crate) fn item(self, holed: bool) -> Option<ItemIndex> {
        if holed {
            (!self.after_item).then_some(ItemIndex(self.holes))
        } else {
            Some(ItemIndex(self.taken))
        }
    }
}

/// Each child's item in its slot (`slot_items`), by its place among
/// `routes`: `None` for a child no slot takes, and none at all where no
/// route takes a unit. Kept out of line, so a read's frame, which every
/// nested read stacks, holds only the list.
#[must_use]
#[inline(never)]
pub fn unit_items(routes: &[Route], elided: &[bool]) -> Vec<Option<ItemIndex>> {
    if !routes.iter().any(|route| matches!(route, Route::Slot { scalar: true, .. })) {
        return Vec::new();
    }
    let mut items = vec![None; routes.len()];
    for (at, _, item) in slot_items(routes, elided) {
        items[at] = Some(item);
    }
    items
}

/// The sides of each unit child `routed` names, a child its slot stores as a
/// bare kind, by its slot's key and its item there (`unit_items`), as `ctx`
/// seats them (`ReadCtx::unit_sides`): only those that have any. Then the
/// sides of its set flags' keywords (`flags_of`).
#[must_use]
pub fn units_of<T: crate::trivia::FromTriviaText + 'static>(routed: &Routed, ctx: &ReadCtx<'_>) -> Vec<crate::layout::UnitSides<T>> {
    unit_items(&routed.routes, routed.slots.elided)
        .into_iter()
        .enumerate()
        .filter_map(|(at, item)| {
            let (Route::Slot { slot, scalar: true }, Some(item)) = (routed.routes[at], item) else { return None };
            let item = ctx.names.and_then(|names| names.name(routed.children[at].index)).and_then(crate::types::NodeId::site).map_or(item, |[_, item]| ItemIndex(item));
            let trivia = ctx.unit_sides(routed.children[at].index, Depth::ONE)?;
            Some(crate::layout::UnitSides { slot: routed.slots.keys[slot.index()].to_owned(), item, trivia })
        })
        .chain(flags_of(&routed.routes, &routed.children, routed.slots.keys, routed.slots.presences, ctx))
        .collect()
}

/// Holds in `units` the unit child at `row`, at its item `item` of the slot
/// keyed `key`, when its slot stores it as a bare kind (`item` is some), with
/// its sides read at `depth` as `ctx` seats them (`ReadCtx::unit_sides`).
pub fn push_unit<T: crate::trivia::FromTriviaText + 'static>(
    units: &mut Vec<UnitRead<T>>,
    item: Option<ItemIndex>,
    key: &'static str,
    row: NodeIndex,
    depth: Depth,
    ctx: &ReadCtx<'_>,
) {
    if let Some(item) = item {
        units.push(UnitRead { slot: key, item, row, trivia: ctx.unit_sides(row, depth) });
    }
}

/// The sides of each set flag's keyword among `children`, by its slot's key
/// in `keys` and at the slot's item 0, as `ctx` seats them
/// (`ReadCtx::child_sides`): only those that have any, and none unless
/// `routes` hold an extra, the only place an entry of a flag's sides comes
/// from. A record lists its flags and its rowless units before the trivia
/// between its cells, so the extra need not be listed beside the flag it
/// sits beside.
#[must_use]
pub fn flags_of<T: crate::trivia::FromTriviaText + 'static>(
    routes: &[Route],
    children: &[Kid],
    keys: &[&'static str],
    presences: &[Option<Presence>],
    ctx: &ReadCtx<'_>,
) -> Vec<crate::layout::UnitSides<T>> {
    if !routes.iter().any(|route| matches!(route, Route::Trivia)) {
        return Vec::new();
    }
    routes
        .iter()
        .zip(children)
        .filter_map(|(&route, child)| {
            let (Route::Slot { slot, .. }, Some(Presence::Flag { .. })) = (route, route.presence(presences)) else { return None };
            Some(crate::layout::UnitSides { slot: keys[slot.index()].to_owned(), item: ItemIndex(0), trivia: ctx.child_sides(child.index)? })
        })
        .collect()
}

/// The unit child `routed` names at the slot keyed `key`, at its item `item`
/// there: the child `units_of` reads by that key and item.
#[must_use]
pub fn unit_child(routed: &Routed, key: &str, item: ItemIndex) -> Option<NodeIndex> {
    unit_items(&routed.routes, routed.slots.elided).into_iter().enumerate().find_map(|(at, found)| match (routed.routes[at], found) {
        (Route::Slot { slot, scalar: true }, Some(found)) if found == item && routed.slots.keys[slot.index()] == key => Some(routed.children[at].index),
        _ => None,
    })
}

impl<T: ReadNode> ReadNode for Box<T> {
    fn admits(grammar: KindId, display: KindId) -> bool {
        T::admits(grammar, display)
    }
    fn takes_tagged(grammar: KindId, display: KindId, named: bool) -> bool {
        T::takes_tagged(grammar, display, named)
    }
    fn scalar(grammar: KindId, display: KindId) -> bool {
        T::scalar(grammar, display)
    }
    fn blank() -> Option<Self> {
        T::blank().map(Box::new)
    }
    fn read(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth) -> Result<Self, ReadError> {
        T::read_boxed(cursor, ctx, depth)
    }
    fn routes(nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<Routed> {
        T::routes(nodes, at)
    }
    fn router(grammar: KindId, display: KindId) -> Option<Router> {
        T::router(grammar, display)
    }
    fn unit_id(nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<KindId> {
        T::unit_id(nodes, at)
    }
}

/// A layout holding only where its node came from: `at` for a node read
/// from a live tree, `span` for a snapshot node.
#[must_use]
pub fn placed_at<T>(at: Origin) -> NodeLayout<T> {
    match at {
        Origin::Tree(coord) => NodeLayout { at: Some(coord), ..NodeLayout::default() },
        Origin::Snapshot(span) => NodeLayout { span: Some(span), ..NodeLayout::default() },
        Origin::Node(_) => NodeLayout::default(),
    }
}

/// An envelope's layout: the sides of the envelope's own node (at `index`),
/// naming that node (`at`, or `span` in a snapshot). Its content is a child
/// of that node and keeps its own layout. A unit content, `unit`, has no
/// layout to name its row, so the envelope's names it, as a holder names
/// each unit child's (`NodeLayout::unit_rows`).
#[must_use]
pub fn envelope_layout<T: crate::trivia::FromTriviaText + 'static>(
    index: NodeIndex,
    at: Origin,
    unit: Option<crate::layout::UnitRow>,
    ctx: &mut ReadCtx<'_>,
) -> Box<NodeLayout<T>> {
    let mut layout = ctx.layout(index, at, false);
    layout.unit_rows.extend(unit);
    layout
}

/// The value of the child at the cursor in a slot: read into its node
/// within the depth, else its coordinate. Past the depth, a child with no
/// named child (a leaf, a unit variant) is read inline where the context
/// reads leaves inline (`ReadCtx::reads_leaf_inline`), and is otherwise a
/// coordinate that frames itself with its sides.
pub fn read_value<T: ReadNode, const A: bool>(
    cursor: &mut TreeCursor<'_>,
    ctx: &mut ReadCtx<'_>,
    depth: Depth,
) -> Result<SlotValue<T, A>, ReadError> {
    crate::stack::grown(|| match depth.below() {
        Some(below) => Ok(SlotValue::Node(T::read(cursor, ctx, below)?)),
        None if ctx.reads_leaf_inline(depth) && cursor.node().named_child_count() == 0 => Ok(SlotValue::Node(T::read(cursor, ctx, Depth::ONE)?)),
        None => Ok(SlotValue::Coord(ctx.coordinate(&cursor.node(), index_of(cursor)))),
    })
}

/// How a slot's field stores the children routed to it. Presence and text
/// slots route by their attributes, so their `admits` and `takes_tagged`
/// are never asked.
pub trait ReadSlot: Sized {
    type Acc;
    /// Whether the slot is an elided list, whose tagged separators make
    /// holes (`Routed::slot_items`).
    const ELIDED: bool = false;
    fn start() -> Self::Acc;
    fn admits(grammar: KindId, display: KindId) -> bool;
    fn takes_tagged(grammar: KindId, display: KindId, named: bool) -> bool;
    fn scalar(grammar: KindId, display: KindId) -> bool;
    /// The id the slot stores for the child `at`, found through `nodes`,
    /// when it stores the child as a unit (`ReadNode::unit_id`).
    fn unit_id(nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<KindId> {
        let _ = (nodes, at);
        None
    }
    fn take(
        acc: &mut Self::Acc,
        cursor: &mut TreeCursor<'_>,
        ctx: &mut ReadCtx<'_>,
        depth: Depth,
        at: SlotSite,
    ) -> Result<(), ReadError>;
    /// A separator between the slot's children.
    fn separator(acc: &mut Self::Acc, tagged: bool) {
        let _ = (acc, tagged);
    }
    fn finish(acc: Self::Acc, at: SlotSite) -> Result<Self, ReadError>;
}

fn take_one<V>(acc: &mut Option<V>, at: SlotSite, value: impl FnOnce() -> Result<V, ReadError>) -> Result<(), ReadError> {
    if acc.is_some() {
        return Err(ReadError::Overfull { kind: at.kind, slot: at.slot, index: at.index });
    }
    *acc = Some(value()?);
    Ok(())
}

fn missing(at: SlotSite) -> ReadError {
    ReadError::Missing { kind: at.kind, slot: at.slot, index: at.index }
}

macro_rules! slot_value_kinds {
    () => {
        fn admits(grammar: KindId, display: KindId) -> bool {
            T::admits(grammar, display)
        }
        fn takes_tagged(grammar: KindId, display: KindId, named: bool) -> bool {
            T::takes_tagged(grammar, display, named)
        }
        fn scalar(grammar: KindId, display: KindId) -> bool {
            T::scalar(grammar, display)
        }
        fn unit_id(nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<KindId> {
            T::unit_id(nodes, at)
        }
    };
}

impl<T: ReadNode, const A: bool> ReadSlot for SlotValue<T, A> {
    type Acc = Option<SlotValue<T, A>>;
    fn start() -> Self::Acc {
        None
    }
    slot_value_kinds!();
    fn take(acc: &mut Self::Acc, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth, at: SlotSite) -> Result<(), ReadError> {
        take_one(acc, at, || read_value(cursor, ctx, depth))
    }
    fn finish(acc: Self::Acc, at: SlotSite) -> Result<Self, ReadError> {
        acc.ok_or_else(|| missing(at))
    }
}

impl<T: ReadNode, const A: bool> ReadSlot for Option<SlotValue<T, A>> {
    type Acc = Option<SlotValue<T, A>>;
    fn start() -> Self::Acc {
        None
    }
    slot_value_kinds!();
    fn take(acc: &mut Self::Acc, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth, at: SlotSite) -> Result<(), ReadError> {
        take_one(acc, at, || read_value(cursor, ctx, depth))
    }
    /// With no child, the type's blank arm if it has one, else absent.
    fn finish(acc: Self::Acc, _at: SlotSite) -> Result<Self, ReadError> {
        Ok(acc.or_else(|| T::blank().map(SlotValue::Node)))
    }
}

impl<T: ReadNode, const A: bool> ReadSlot for Vec<SlotValue<T, A>> {
    type Acc = Vec<SlotValue<T, A>>;
    fn start() -> Self::Acc {
        Vec::new()
    }
    slot_value_kinds!();
    fn take(acc: &mut Self::Acc, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth, _at: SlotSite) -> Result<(), ReadError> {
        acc.push(read_value(cursor, ctx, depth)?);
        Ok(())
    }
    /// An empty list is `[]`.
    fn finish(acc: Self::Acc, _at: SlotSite) -> Result<Self, ReadError> {
        Ok(acc)
    }
}

/// A `repeat1` list: `Vec`'s read, with an empty one refused as missing.
impl<T: ReadNode, const A: bool> ReadSlot for crate::NonEmptyVec<SlotValue<T, A>> {
    type Acc = Vec<SlotValue<T, A>>;
    fn start() -> Self::Acc {
        Vec::new()
    }
    slot_value_kinds!();
    fn take(acc: &mut Self::Acc, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth, at: SlotSite) -> Result<(), ReadError> {
        <Vec<SlotValue<T, A>> as ReadSlot>::take(acc, cursor, ctx, depth, at)
    }
    fn finish(acc: Self::Acc, at: SlotSite) -> Result<Self, ReadError> {
        Self::try_from(acc).map_err(|crate::non_empty::EmptyList| missing(at))
    }
}

/// An elided slot's children, in arrival order with its tagged separators.
/// With no separator every item is its own position; with separators each
/// separated segment is one position, its first item or a hole.
#[derive(Debug)]
pub struct Elided<V> {
    items: Vec<Option<V>>,
}

impl<V> Default for Elided<V> {
    fn default() -> Self {
        Self { items: Vec::new() }
    }
}

impl<V> Elided<V> {
    pub fn push(&mut self, value: V) {
        self.items.push(Some(value));
    }
    pub fn separator(&mut self, tagged: bool) {
        if tagged {
            self.items.push(None);
        }
    }
    pub fn positions(self) -> Vec<Option<V>> {
        if self.items.iter().all(Option::is_some) {
            return self.items;
        }
        let mut positions = Vec::new();
        let mut segment: Option<V> = None;
        for item in self.items {
            match item {
                Some(value) => {
                    if segment.is_none() {
                        segment = Some(value);
                    }
                }
                None => positions.push(segment.take()),
            }
        }
        positions.push(segment);
        positions
    }
}

impl<T: ReadNode, const A: bool> ReadSlot for Vec<Option<SlotValue<T, A>>> {
    type Acc = Elided<SlotValue<T, A>>;
    const ELIDED: bool = true;
    fn start() -> Self::Acc {
        Elided::default()
    }
    slot_value_kinds!();
    fn take(acc: &mut Self::Acc, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth, _at: SlotSite) -> Result<(), ReadError> {
        acc.push(read_value(cursor, ctx, depth)?);
        Ok(())
    }
    fn separator(acc: &mut Self::Acc, tagged: bool) {
        acc.separator(tagged);
    }
    /// An empty list is `[]`.
    fn finish(acc: Self::Acc, _at: SlotSite) -> Result<Self, ReadError> {
        Ok(acc.positions())
    }
}

/// A `repeat1` elided list: the elided read, with an empty one refused as missing.
impl<T: ReadNode, const A: bool> ReadSlot for crate::NonEmptyVec<Option<SlotValue<T, A>>> {
    type Acc = Elided<SlotValue<T, A>>;
    const ELIDED: bool = true;
    fn start() -> Self::Acc {
        Elided::default()
    }
    slot_value_kinds!();
    fn take(acc: &mut Self::Acc, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth, at: SlotSite) -> Result<(), ReadError> {
        <Vec<Option<SlotValue<T, A>>> as ReadSlot>::take(acc, cursor, ctx, depth, at)
    }
    fn separator(acc: &mut Self::Acc, tagged: bool) {
        acc.separator(tagged);
    }
    fn finish(acc: Self::Acc, at: SlotSite) -> Result<Self, ReadError> {
        Self::try_from(acc.positions()).map_err(|crate::non_empty::EmptyList| missing(at))
    }
}

/// A presence slot: `true` when its keyword is among the children, `false`
/// otherwise. The keyword stays an owner of trivia, as today's model indexes
/// have no entry for presence slots.
impl ReadSlot for bool {
    type Acc = bool;
    fn start() -> bool {
        false
    }
    fn admits(_: KindId, _: KindId) -> bool {
        false
    }
    fn takes_tagged(_: KindId, _: KindId, _: bool) -> bool {
        false
    }
    fn scalar(_: KindId, _: KindId) -> bool {
        false
    }
    fn take(acc: &mut bool, _: &mut TreeCursor<'_>, _: &mut ReadCtx<'_>, _: Depth, at: SlotSite) -> Result<(), ReadError> {
        if *acc {
            return Err(ReadError::Overfull { kind: at.kind, slot: at.slot, index: at.index });
        }
        *acc = true;
        Ok(())
    }
    fn finish(acc: bool, _: SlotSite) -> Result<Self, ReadError> {
        Ok(acc)
    }
}

/// A count slot: how many times its keyword occurs.
impl ReadSlot for u32 {
    type Acc = u32;
    fn start() -> u32 {
        0
    }
    fn admits(_: KindId, _: KindId) -> bool {
        false
    }
    fn takes_tagged(_: KindId, _: KindId, _: bool) -> bool {
        false
    }
    fn scalar(_: KindId, _: KindId) -> bool {
        false
    }
    fn take(acc: &mut u32, _: &mut TreeCursor<'_>, _: &mut ReadCtx<'_>, _: Depth, at: SlotSite) -> Result<(), ReadError> {
        *acc = acc.checked_add(1).ok_or(ReadError::Overfull { kind: at.kind, slot: at.slot, index: at.index })?;
        Ok(())
    }
    fn finish(acc: u32, _: SlotSite) -> Result<Self, ReadError> {
        Ok(acc)
    }
}

macro_rules! text_slot {
    ($ty:ty, $finish:expr) => {
        impl ReadSlot for $ty {
            type Acc = Option<String>;
            fn start() -> Self::Acc {
                None
            }
            fn admits(_: KindId, _: KindId) -> bool {
                false
            }
            fn takes_tagged(_: KindId, _: KindId, _: bool) -> bool {
                false
            }
            fn scalar(_: KindId, _: KindId) -> bool {
                false
            }
            fn take(acc: &mut Self::Acc, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, _: Depth, at: SlotSite) -> Result<(), ReadError> {
                take_one(acc, at, || Ok(ctx.text(&cursor.node()).owned()))
            }
            fn finish(acc: Self::Acc, at: SlotSite) -> Result<Self, ReadError> {
                let finish: fn(Option<String>, SlotSite) -> Result<$ty, ReadError> = $finish;
                finish(acc, at)
            }
        }
    };
}

text_slot!(String, |acc, at| acc.ok_or_else(|| missing(at)));
text_slot!(Option<String>, |acc, _| Ok(acc));

/// The root of a whole-tree read inside the slot carrier a render root uses.
pub trait ReadRoot: Sized {
    fn read_root(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth) -> Result<Self, ReadError>;
}

impl<T: ReadNode, const A: bool> ReadRoot for SlotValue<T, A> {
    fn read_root(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth) -> Result<Self, ReadError> {
        Ok(SlotValue::Node(T::read(cursor, ctx, depth)?))
    }
}

/// A token interior's pattern, compiled once, on first use. The expansion
/// already compiled it, so a pattern that does not compile never reaches here.
pub struct Interior {
    pattern: &'static str,
    affixed: Option<Affixed>,
    compiled: OnceLock<regex::bytes::Regex>,
}

/// An interior that is its one group between fixed affixes.
#[derive(Clone, Copy)]
struct Affixed {
    group: &'static str,
    open: &'static str,
    close: &'static str,
    checked: bool,
}

impl Interior {
    #[must_use]
    pub const fn new(pattern: &'static str) -> Self {
        Self { pattern, affixed: None, compiled: OnceLock::new() }
    }
    /// An interior that is its one group, `group`, between the fixed texts
    /// `open` and `close`: a text has that group where the affixes leave it,
    /// found with no capture search. A token the grammar's own rule lexes
    /// matches the pattern that rule was compiled from, so only a `checked`
    /// interior, one an external scanner lexes, tests its pattern first.
    #[must_use]
    pub const fn affixed(pattern: &'static str, group: &'static str, open: &'static str, close: &'static str, checked: bool) -> Self {
        Self { pattern, affixed: Some(Affixed { group, open, close, checked }), compiled: OnceLock::new() }
    }
    /// The interior's pattern.
    #[must_use]
    pub const fn pattern(&self) -> &'static str {
        self.pattern
    }
    /// The fixed texts an affixed interior's group lies between, and whether
    /// a text is checked against the pattern before them.
    #[must_use]
    pub const fn affixes(&self) -> Option<(&'static str, &'static str, bool)> {
        match self.affixed {
            Some(Affixed { open, close, checked, .. }) => Some((open, close, checked)),
            None => None,
        }
    }
    fn compiled(&self) -> &regex::bytes::Regex {
        self.compiled.get_or_init(|| regex::bytes::Regex::new(self.pattern).expect("the expansion compiled this pattern"))
    }
    /// The groups of the pattern in `text`, compiling it on first use: none
    /// when the pattern does not match. An affixed interior also has none for
    /// an empty text (a missing token) or one that does not open and close
    /// with its affixes.
    ///
    /// # Panics
    ///
    /// If the pattern does not compile; the derive expansion compiled it
    /// already, so it does.
    pub fn captures<'t>(&self, text: impl Into<crate::utf8::Text<'t>>) -> Option<InteriorCaptures<'t>> {
        let text = text.into();
        let bytes = text.as_bytes();
        let Some(Affixed { group, open, close, checked }) = self.affixed else {
            return self.compiled().captures(bytes).map(|captures| InteriorCaptures { text, groups: Groups::Pattern(captures) });
        };
        let content = bytes.strip_prefix(open.as_bytes())?.strip_suffix(close.as_bytes())?;
        if bytes.is_empty() || (checked && !self.compiled().is_match(bytes)) {
            return None;
        }
        Some(InteriorCaptures { text, groups: Groups::Affixed { group, start: open.len(), end: open.len() + content.len() } })
    }
}

/// The groups an interior captured in a token's text, which they slice.
pub struct InteriorCaptures<'t> {
    text: crate::utf8::Text<'t>,
    groups: Groups<'t>,
}

enum Groups<'t> {
    Pattern(Captures<'t>),
    Affixed { group: &'static str, start: usize, end: usize },
}

/// One captured group: where it lies in the token's text, and its text, as
/// the token's text names it.
#[derive(Clone, Copy, Debug)]
pub struct Group<'t> {
    text: crate::utf8::Text<'t>,
    start: usize,
    end: usize,
}

impl<'t> Group<'t> {
    #[must_use]
    pub const fn start(&self) -> usize {
        self.start
    }
    #[must_use]
    pub const fn end(&self) -> usize {
        self.end
    }
    #[must_use]
    pub const fn text(&self) -> crate::utf8::Text<'t> {
        self.text
    }
}

impl<'t> InteriorCaptures<'t> {
    /// The group named `name`, when it matched.
    #[must_use]
    pub fn name(&self, name: &str) -> Option<Group<'t>> {
        let (start, end) = match &self.groups {
            Groups::Pattern(captures) => captures.name(name).map(|m| (m.start(), m.end()))?,
            &Groups::Affixed { group, start, end } => (group == name).then_some((start, end))?,
        };
        Some(Group { text: self.text.slice(start..end), start, end })
    }
}

/// How an interior slot's field stores its named capture.
pub trait FromCapture: Sized {
    fn from_capture(capture: Option<crate::utf8::Text<'_>>, at: SlotSite) -> Result<Self, ReadError>;
}

impl FromCapture for String {
    fn from_capture(capture: Option<crate::utf8::Text<'_>>, at: SlotSite) -> Result<Self, ReadError> {
        capture.map(crate::utf8::Text::owned).ok_or_else(|| missing(at))
    }
}

impl FromCapture for Option<String> {
    fn from_capture(capture: Option<crate::utf8::Text<'_>>, _: SlotSite) -> Result<Self, ReadError> {
        Ok(capture.map(crate::utf8::Text::owned))
    }
}

/// A flag: `true` when its group matched.
impl FromCapture for bool {
    fn from_capture(capture: Option<crate::utf8::Text<'_>>, _: SlotSite) -> Result<Self, ReadError> {
        Ok(capture.is_some())
    }
}

/// A capture slot's value.
pub fn capture<F: FromCapture>(captures: &InteriorCaptures<'_>, name: &str, at: SlotSite) -> Result<F, ReadError> {
    F::from_capture(captures.name(name).map(|m| m.text()), at)
}

/// Where a capture lies in its tree's source, for the captures of the text
/// of a node that starts at byte `base`: `None` when its group did not match.
#[must_use]
pub fn capture_span(captures: &InteriorCaptures<'_>, name: &str, base: u32) -> Option<Span> {
    captures.name(name).map(|m| Span { start: base + crate::types::narrow(m.start()), end: base + crate::types::narrow(m.end()) })
}

/// A list's delimiter flags, as today's `_hasSeparatorFlank` computes them.
/// `leading` and `trailing` are `Some(mandatory)` for each flank the kind
/// leaves optional, with the mandatory flank tokens on the other side. A
/// flank is present when the list spans past its first (last) item. Where
/// that item is a unit variant, the flank is present when the list holds
/// more anonymous unfielded tokens than the separators between its items and
/// the mandatory flank tokens account for.
#[must_use]
pub fn delimiter(list: Span, children: &[Kid], routes: &[Route], items: crate::types::SlotId, leading: Option<u16>, trailing: Option<u16>) -> crate::types::Delimiter {
    use crate::types::Delimiter;
    let item_children: Vec<(&Kid, bool)> = children
        .iter()
        .zip(routes)
        .filter_map(|(child, route)| match *route {
            Route::Slot { slot, scalar } if slot == items => Some((child, scalar)),
            _ => None,
        })
        .collect();
    let others = children
        .iter()
        .zip(routes)
        .filter(|(child, route)| !child.named && child.field.is_none() && !matches!(route, Route::Trivia | Route::Slot { .. }))
        .count();
    let flank = |anchor: Option<&(&Kid, bool)>, mandatory: u16, past: &dyn Fn(&Kid) -> bool| match anchor {
        Some((child, false)) => past(child),
        _ => others > item_children.len().saturating_sub(1) + mandatory as usize,
    };
    let Span { start, end } = list;
    let mut flags = Delimiter::NONE;
    if leading.is_some_and(|mandatory| flank(item_children.first(), mandatory, &|child| start < child.start)) {
        flags = flags.with(Delimiter::LEADING);
    }
    if trailing.is_some_and(|mandatory| flank(item_children.last(), mandatory, &|child| end > child.end)) {
        flags = flags.with(Delimiter::TRAILING);
    }
    flags
}

/// Read the node at `index` into `T`, a read of its own that starts there
/// (`read_from`). The cursor was created at the tree's root.
pub fn read_at<T: ReadNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, index: NodeIndex, depth: Depth) -> Result<T, ReadError> {
    goto(cursor, index);
    read_from(cursor, ctx, depth)
}

/// Read the node the cursor is on into `T`, a read of its own that starts
/// there (`ReadCtx::begin_read`). The cursor was created at the tree's root
/// and ends where it started.
pub fn read_from<T: ReadNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, depth: Depth) -> Result<T, ReadError> {
    ctx.begin_read();
    T::read(cursor, ctx, depth)
}

#[cfg(test)]
mod tests {
    use super::*;

    const BLOCK: &str = r"(?s)^/\*(?<content>(?:([^*]|\*+[^*\/])*\**))\*/$";
    const LINE: &str = r"(?s)^//(?<content>(?:[^\r\n  ]*))$";

    fn by_regex(pattern: &str, text: &str) -> Option<Vec<Option<(usize, usize, String)>>> {
        regex::Regex::new(pattern).unwrap().captures(text).map(|groups| vec![groups.name("content").map(|m| (m.start(), m.end(), m.as_str().to_owned()))])
    }

    fn by_interior(interior: &Interior, text: &str) -> Option<Vec<Option<(usize, usize, String)>>> {
        interior.captures(text).map(|groups| vec![groups.name("content").map(|m| (m.start(), m.end(), m.text().owned()))])
    }

    const LEXED_BLOCKS: [&str; 7] = ["/**/", "/***/", "/****/", "/* a */", "/** doc\n * more\n */", "/*a*b*/", "/* \u{e9} */"];
    const LEXED_LINES: [&str; 4] = ["//", "// a", "//\u{e9}", "//a/*b*/"];

    #[test]
    fn a_checked_affixed_interior_reads_its_group_by_its_affixes_as_its_pattern_does() {
        let block = Interior::affixed(BLOCK, "content", "/*", "*/", true);
        let line = Interior::affixed(LINE, "content", "//", "", true);
        for text in LEXED_BLOCKS.into_iter().chain(["/*/", "/* a */ b", "/* a */ */", "/* *", "", "/* \u{e9}\u{1f389} */"]) {
            assert_eq!(by_interior(&block, text), by_regex(BLOCK, text), "{text:?}");
        }
        for text in LEXED_LINES.into_iter().chain(["// a\r", "// a\n", "//a\u{2028}", "/", "", "//\u{1f389}"]) {
            assert_eq!(by_interior(&line, text), by_regex(LINE, text), "{text:?}");
        }
        assert!(block.captures("/* a */").is_some_and(|groups| groups.name("other").is_none()), "a name the pattern lacks captures nothing");
    }

    #[test]
    fn an_affixed_interior_its_own_rule_lexes_reads_a_lexed_token_as_its_pattern_does() {
        let block = Interior::affixed(BLOCK, "content", "/*", "*/", false);
        let line = Interior::affixed(LINE, "content", "//", "", false);
        for text in LEXED_BLOCKS {
            assert_eq!(by_interior(&block, text), by_regex(BLOCK, text), "{text:?}");
        }
        for text in LEXED_LINES {
            assert_eq!(by_interior(&line, text), by_regex(LINE, text), "{text:?}");
        }
    }

    #[test]
    fn an_affixed_interior_reads_nothing_from_an_empty_text_or_one_its_affixes_do_not_bound() {
        let permissive = Interior::affixed(r"(?s)^(?<content>.*)$", "content", "<<", ">>", false);
        for text in ["", "<", "<<", "<<>", "<>>", "a<<>>", "<<>>a"] {
            assert!(permissive.captures(text).is_none(), "{text:?} does not open and close with its affixes");
        }
        assert_eq!(by_interior(&permissive, "<<>>"), Some(vec![Some((2, 2, String::new()))]));
        assert_eq!(by_interior(&permissive, "<<\u{e9}>>"), Some(vec![Some((2, 4, "\u{e9}".to_owned()))]));
        let bare = Interior::affixed(r"(?s)^(?<content>.*)$", "content", "", "", false);
        assert!(bare.captures("").is_none(), "a missing token is read verbatim");
    }

    #[test]
    fn a_list_s_items_are_numbered_in_one_pass_over_its_children() {
        let slot = crate::types::SlotId(0);
        let item = || Route::Slot { slot, scalar: true };
        let separator = |tagged| Route::Separator { slot, tagged };
        let holes = [item(), separator(true), separator(true), item(), item(), separator(false), item()];
        assert_eq!(unit_items(&holes, &[true]), [Some(ItemIndex(0)), None, None, Some(ItemIndex(2)), None, None, None], "a segment's first item takes the segment's position");
        assert_eq!(unit_items(&holes, &[false]), [Some(ItemIndex(0)), None, None, Some(ItemIndex(1)), Some(ItemIndex(2)), None, Some(ItemIndex(3))], "a list that is not elided numbers its items as they arrive");
        let plain: Vec<Route> = (0..60_000).map(|_| item()).collect();
        let elided: Vec<Route> = (0..60_000).flat_map(|n| [item(), separator(n % 3 == 0)]).collect();
        let started = std::time::Instant::now();
        assert_eq!(unit_items(&plain, &[false]).last(), Some(&Some(ItemIndex(59_999))));
        assert_eq!(unit_items(&elided, &[true]).iter().flatten().count(), 20_001);
        assert!(started.elapsed() < std::time::Duration::from_secs(2), "numbering 60,000 children took {:?}", started.elapsed());
    }

    #[test]
    fn a_relaxed_keyword_stamps_its_display_and_a_plain_token_stamps_its_grammar_id() {
        const WORD: KindId = KindId(1);
        const RELAXED: KindId = KindId(40);
        let ctx = ReadCtx::new("", crate::types::TreeId(1), |grammar, display| if display == WORD && grammar == RELAXED { display } else { grammar });
        assert_eq!(ctx.stamped_kind(RELAXED, WORD), WORD, "the relaxed keyword reads as the word rule");
        assert_eq!(ctx.stamped_kind(RELAXED, RELAXED), RELAXED, "the same token undisplayed reads as itself");
        assert_eq!(ctx.stamped_kind(KindId(41), WORD), KindId(41), "another token displayed as the word rule is not relaxed");
    }

    #[test]
    fn a_snapshot_measures_each_child_from_its_holders_start() {
        use crate::points::{LineTable, Point, PointSpan};
        let source = "\n\nfn f() {\n    x\n}\n";
        let mut parser = tree_sitter::Parser::new();
        parser.set_language(&tree_sitter_rust::LANGUAGE.into()).unwrap();
        let tree = parser.parse(source, None).unwrap();
        let lines = LineTable::new(source.as_bytes());
        let measure = SnapshotCtx::new(&lines, None, NodeIndex::ROOT);
        let mut ctx = ReadCtx::new(source, crate::types::TreeId(1), |grammar, _| grammar).snapshot(measure);
        let root = tree.walk();
        let item_span = Origin::Snapshot(PointSpan { start: Point { row: 2, column: 0 }, end: Point { row: 4, column: 1 } });
        assert_eq!(ctx.at_of(&root), Origin::Snapshot(PointSpan { start: Point::ZERO, end: lines.point(Span::whole(source).end).unwrap() }));
        let mut item = tree.walk();
        item.goto_first_child();
        ctx.hold(&Kid::at(&root), &[]);
        assert_eq!(ctx.at_of(&item), item_span);
        let mut name = tree.walk();
        name.goto_first_child();
        name.goto_first_child();
        name.goto_next_sibling();
        ctx.hold(&Kid::at(&item), &[]);
        assert_eq!(ctx.at_of(&name), Origin::Snapshot(PointSpan { start: Point { row: 0, column: 3 }, end: Point { row: 0, column: 4 } }));
        ctx.release();
        assert_eq!(ctx.at_of(&item), item_span, "a released holder measures the next sibling from the shared holder");
        ctx.release();
        assert_eq!(ctx.at_of(&root), Origin::Snapshot(PointSpan { start: Point::ZERO, end: lines.point(Span::whole(source).end).unwrap() }));
    }

    /// A lookup that gives every node one leading extra, one layout run and
    /// one written entry.
    struct OneOfEach;

    impl SideLookup for OneOfEach {
        fn side(&self, _: NodeIndex, side: TriviaSide, edge_changed: bool) -> Box<dyn std::any::Any> {
            let text = |text: &str| TriviaEntry::new(SlotValue::Node(crate::trivia::TriviaText { kind: KindId(7), text: text.into(), span: None, before: None, after: None }));
            let entries: Vec<SideEntry<crate::trivia::TriviaText>> = match side {
                TriviaSide::Leading if !edge_changed => vec![
                    SideEntry::Source { entry: TriviaEntry::new(SlotValue::Coord(NodeCoordinate::new(crate::types::TreeId(1), crate::types::NodeIndex(3), crate::types::NodeIndex(4), Span { start: 4, end: 8 }))), kind: KindId(7), span: Span { start: 4, end: 8 } },
                    SideEntry::Layout(text("\n")),
                    SideEntry::Written(text("// w")),
                ],
                _ => Vec::new(),
            };
            Box::new(entries)
        }
    }

    /// A lookup that gives every node a leading side of one layout run and
    /// one written entry: a run at the side's outer edge.
    struct EdgeRun;

    impl SideLookup for EdgeRun {
        fn side(&self, _: NodeIndex, side: TriviaSide, _: bool) -> Box<dyn std::any::Any> {
            let text = |text: &str| TriviaEntry::new(SlotValue::Node(crate::trivia::TriviaText { kind: KindId(7), text: text.into(), span: None, before: None, after: None }));
            let entries: Vec<SideEntry<crate::trivia::TriviaText>> = match side {
                TriviaSide::Leading => vec![SideEntry::Layout(text(" ")), SideEntry::Written(text("// w"))],
                _ => Vec::new(),
            };
            Box::new(entries)
        }
    }

    #[test]
    fn a_snapshot_keeps_the_runs_at_a_sides_outer_edge_but_its_own_nodes() {
        use crate::points::{LineTable, Point, PointSpan};
        let source = "a b";
        let lines = LineTable::new(source.as_bytes());
        let at = Origin::Snapshot(PointSpan { start: Point::ZERO, end: Point::ZERO });
        let leading = |root: NodeIndex| {
            let measure = SnapshotCtx::new(&lines, None, root);
            let mut ctx = ReadCtx::new(source, crate::types::TreeId(1), |grammar, _| grammar).snapshot(measure).with_sides(&EdgeRun);
            let side = ctx.layout::<crate::trivia::TriviaText>(NodeIndex(3), at.clone(), false).trivia.and_then(|trivia| trivia.leading).expect("a seated leading side");
            side.into_iter().map(|entry| entry.value().and_then(SlotValue::node).map(|text| text.text.clone()).expect("a snapshot entry is text")).collect::<Vec<_>>()
        };
        assert_eq!(leading(NodeIndex::ROOT), [" ", "// w"], "a node inside the snapshot keeps the run its neighbour faces");
        assert_eq!(leading(NodeIndex(3)), ["// w"], "the snapshot's own node drops the run toward a neighbour outside it");
    }

    #[test]
    fn a_snapshot_seats_an_extra_as_its_text_measured_from_the_context_holder_and_keeps_the_runs_inside_a_side() {
        use crate::points::{LineTable, Point, PointSpan};
        let source = "a\n  // x\nb";
        let lines = LineTable::new(source.as_bytes());
        let measure = SnapshotCtx::new(&lines, Some(2), NodeIndex::ROOT);
        let mut ctx = ReadCtx::new(source, crate::types::TreeId(1), |grammar, _| grammar).snapshot(measure).with_sides(&OneOfEach);
        let at = Origin::Snapshot(PointSpan { start: Point::ZERO, end: Point::ZERO });
        let leading = ctx.layout::<crate::trivia::TriviaText>(NodeIndex(3), at, false).trivia.and_then(|trivia| trivia.leading).expect("a seated leading side");
        let texts: Vec<_> = leading.into_iter().map(|entry| entry.value().and_then(SlotValue::node).cloned().expect("a snapshot entry is text")).collect();
        assert_eq!(texts, [
            crate::trivia::TriviaText { kind: KindId(7), text: "// x".into(), span: Some(PointSpan { start: Point { row: 0, column: 2 }, end: Point { row: 0, column: 6 } }), before: None, after: None },
            crate::trivia::TriviaText { kind: KindId(7), text: "\n".into(), span: None, before: None, after: None },
            crate::trivia::TriviaText { kind: KindId(7), text: "// w".into(), span: None, before: None, after: None },
        ]);
    }

    #[test]
    fn a_live_read_seats_a_side_as_the_lookup_gives_it_and_drops_a_changed_edges_runs_through_it() {
        let mut ctx = ReadCtx::new("", crate::types::TreeId(1), |grammar, _| grammar).with_sides(&OneOfEach);
        let at = || Origin::Tree(NodeCoordinate::new(crate::types::TreeId(1), crate::types::NodeIndex(3), crate::types::NodeIndex(4), Span { start: 0, end: 0 }));
        let leading = ctx.layout::<crate::trivia::TriviaText>(NodeIndex(3), at(), false).trivia.and_then(|trivia| trivia.leading);
        assert_eq!(leading.map(|entries| entries.len()), Some(3));
        let mut changed = ctx.with_changed(NodeIndex(3), ChangedEdges { leading: true, trailing: false });
        assert!(changed.layout::<crate::trivia::TriviaText>(NodeIndex(3), at(), false).trivia.is_none(), "the lookup is asked for the changed edge");
        assert!(ReadCtx::new("", crate::types::TreeId(1), |grammar, _| grammar).layout::<crate::trivia::TriviaText>(NodeIndex(3), at(), false).trivia.is_none(), "a read with no lookup seats nothing");
    }

    #[test]
    fn a_coordinate_ends_past_its_last_descendant() {
        let source = "fn a() { let x = 1; }";
        let mut parser = tree_sitter::Parser::new();
        parser.set_language(&tree_sitter_rust::LANGUAGE.into()).unwrap();
        let tree = parser.parse(source, None).unwrap();
        let ctx = ReadCtx::new(source, crate::types::TreeId(1), |grammar, _| grammar);
        let mut cursor = tree.walk();
        for index in (0..crate::read::descendant_count(&tree.root_node())).map(NodeIndex::new) {
            goto(&mut cursor, index);
            let Origin::Tree(coordinate) = ctx.at_of(&cursor) else { panic!("a live read names a coordinate") };
            assert_eq!(coordinate.index, index);
            assert_eq!(coordinate.end, index + crate::read::descendant_count(&cursor.node()));
        }
    }

    #[test]
    fn one_level_reads_the_node_and_leaves_its_children_as_coordinates() {
        assert_eq!(Depth::ONE.below(), None);
        assert_eq!(Depth::Levels(NonZeroU32::new(3).unwrap()).below(), Some(Depth::Levels(NonZeroU32::new(2).unwrap())));
        assert_eq!(Depth::All.below(), Some(Depth::All));
    }

    #[test]
    fn a_kinds_minimum_depth_deepens_a_shallower_read_only() {
        assert_eq!(Depth::ONE.at_least(2), Depth::Levels(NonZeroU32::new(2).unwrap()));
        assert_eq!(Depth::Levels(NonZeroU32::new(5).unwrap()).at_least(2), Depth::Levels(NonZeroU32::new(5).unwrap()));
        assert_eq!(Depth::All.at_least(2), Depth::All);
        assert_eq!(Depth::ONE.at_least(0), Depth::ONE);
    }

    #[test]
    fn one_level_past_a_depth_is_the_depth_its_children_are_read_below() {
        for depth in [Depth::ONE, Depth::Levels(NonZeroU32::new(4).unwrap()), Depth::All] {
            assert_eq!(depth.above().below(), Some(depth));
        }
        assert_eq!(Depth::Levels(NonZeroU32::MAX).above(), Depth::Levels(NonZeroU32::MAX), "the deepest count stays");
    }

    #[test]
    fn a_read_starts_once_until_an_entry_begins_another() {
        let mut ctx = ReadCtx::new("", crate::types::TreeId(1), |grammar, _| grammar);
        assert!(ctx.starts(), "a new context starts armed");
        assert!(!ctx.starts(), "a node below the start does not start");
        ctx.begin_read();
        assert!(ctx.starts());
        assert!(!ctx.starts());
    }

    #[test]
    fn a_read_that_reads_items_inline_hands_a_list_s_item_slot_one_level_more_and_a_wrapper_list_s_two() {
        let levels = |n| Depth::Levels(NonZeroU32::new(n).unwrap());
        let plain = ReadCtx::new("", crate::types::TreeId(1), |grammar, _| grammar);
        assert_eq!(plain.item_depth(Depth::ONE, false), Depth::ONE);
        assert_eq!(plain.item_depth(Depth::ONE, true), Depth::ONE);
        let inline = ReadCtx::new("", crate::types::TreeId(1), |grammar, _| grammar).inline_items();
        assert_eq!(inline.item_depth(Depth::ONE, false), levels(2));
        assert_eq!(inline.item_depth(Depth::ONE, true), levels(3));
        assert_eq!(inline.item_depth(Depth::All, true), Depth::All);
    }

    #[test]
    fn a_refusal_names_the_kind_the_child_and_its_index() {
        let name = |k: KindId| if k.0 == 208 { "function_item" } else { "block" };
        let refusal = ReadError::Unrouted { kind: KindId(208), child: KindId(313), index: crate::types::NodeIndex(451) };
        assert_eq!(
            refusal.describe(&name),
            "function_item (kind 208) has no route for its child block (kind 313) at index 451"
        );
    }

    fn site() -> SlotSite {
        SlotSite { kind: KindId(1), slot: "items", index: crate::types::NodeIndex(0) }
    }

    /// A node for the slot tests: kind 5, with a blank arm when `BLANK`.
    #[derive(Debug, Clone, PartialEq)]
    struct Probe<const BLANK: bool>;

    impl<const BLANK: bool> ReadNode for Probe<BLANK> {
        fn admits(grammar: KindId, _: KindId) -> bool {
            grammar.0 == 5
        }
        fn takes_tagged(grammar: KindId, display: KindId, _: bool) -> bool {
            Self::admits(grammar, display)
        }
        fn blank() -> Option<Self> {
            BLANK.then_some(Probe)
        }
        fn read(_: &mut TreeCursor<'_>, _: &mut ReadCtx<'_>, _: Depth) -> Result<Self, ReadError> {
            Ok(Probe)
        }
    }

    type Plain = Probe<false>;

    fn token(start: u32, end: u32, extra: bool) -> Kid {
        Kid { index: NodeIndex::ROOT, start, end, count: 1, grammar: KindId(9), display: KindId(9), field: None, named: false, extra }
    }

    #[test]
    fn children_tile_a_span_when_contiguous_and_free_of_trivia() {
        assert!(tiles(&[], Span { start: 0, end: 3 }));
        assert!(tiles(&[token(0, 1, false), token(1, 3, false)], Span { start: 0, end: 3 }));
        assert!(!tiles(&[token(0, 1, false), token(2, 3, false)], Span { start: 0, end: 3 }));
        assert!(!tiles(&[token(0, 1, false)], Span { start: 0, end: 3 }));
        assert!(!tiles(&[token(0, 1, false), token(1, 3, true)], Span { start: 0, end: 3 }));
    }

    #[test]
    fn a_node_is_spelled_by_the_one_id_all_its_tokens_display() {
        let shown = |display: u16| Kid { display: KindId(display), ..token(0, 1, false) };
        assert_eq!(spelled_id(&[shown(143), shown(143)]), Some(KindId(143)));
        assert_eq!(spelled_id(&[shown(143), token(1, 2, true), shown(143)]), Some(KindId(143)));
        assert_eq!(spelled_id(&[shown(61), shown(51)]), None);
        assert_eq!(spelled_id(&[Kid { named: true, ..shown(143) }]), None);
        assert_eq!(spelled_id(&[Kid { field: Some(FieldId(1)), ..shown(143) }]), None);
        assert_eq!(spelled_id(&[token(0, 1, true)]), None);
        assert_eq!(spelled_id(&[]), None);
    }

    #[test]
    fn an_elided_slot_keeps_one_position_per_separated_segment() {
        // `[a, , b,]`: a, sep, sep, b, sep → a | (hole) | b | (hole)
        let mut acc = Elided::<u8>::default();
        acc.push(1);
        acc.separator(true);
        acc.separator(true);
        acc.push(2);
        acc.separator(true);
        assert_eq!(acc.positions(), vec![Some(1), None, Some(2), None]);
    }

    #[test]
    fn an_elided_slot_without_separators_keeps_every_item() {
        let mut acc = Elided::<u8>::default();
        acc.push(1);
        acc.push(2);
        assert_eq!(acc.positions(), vec![Some(1), Some(2)]);
        assert_eq!(Elided::<u8>::default().positions(), Vec::<Option<u8>>::new());
    }

    #[test]
    fn an_untagged_separator_makes_no_hole() {
        let mut acc = Elided::<u8>::default();
        acc.push(1);
        acc.separator(false);
        acc.push(2);
        assert_eq!(acc.positions(), vec![Some(1), Some(2)]);
    }

    #[test]
    fn a_required_slot_with_no_child_is_missing() {
        assert_eq!(
            <SlotValue<Plain> as ReadSlot>::finish(None, site()),
            Err(ReadError::Missing { kind: KindId(1), slot: "items", index: crate::types::NodeIndex(0) })
        );
    }

    #[test]
    fn an_empty_list_reads_as_an_empty_vec() {
        assert_eq!(<Vec<SlotValue<Plain>> as ReadSlot>::finish(Vec::new(), site()), Ok(Vec::new()));
        assert_eq!(<Vec<Option<SlotValue<Plain>>> as ReadSlot>::finish(Elided::default(), site()), Ok(Vec::new()));
    }

    #[test]
    fn an_empty_repeat1_list_is_missing() {
        let missing = ReadError::Missing { kind: KindId(1), slot: "items", index: crate::types::NodeIndex(0) };
        assert_eq!(<crate::NonEmptyVec<SlotValue<Plain>> as ReadSlot>::finish(Vec::new(), site()).err(), Some(missing.clone()));
        assert_eq!(<crate::NonEmptyVec<Option<SlotValue<Plain>>> as ReadSlot>::finish(Elided::default(), site()).err(), Some(missing));
    }

    #[test]
    fn an_absent_optional_slot_reads_as_its_blank_arm_or_absent() {
        assert_eq!(<Option<SlotValue<Probe<true>>> as ReadSlot>::finish(None, site()), Ok(Some(SlotValue::Node(Probe))));
        assert_eq!(<Option<SlotValue<Plain>> as ReadSlot>::finish(None, site()), Ok(None));
    }

    #[test]
    fn a_presence_slot_reads_true_or_false() {
        assert_eq!(<bool as ReadSlot>::finish(true, site()), Ok(true));
        assert_eq!(<bool as ReadSlot>::finish(false, site()), Ok(false));
    }
}
