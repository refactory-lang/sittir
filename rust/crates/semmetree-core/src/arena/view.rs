//! What a record's view reads through, and the slot and list views a node's
//! view hands out for its cells. A view renders after prepare, through shared
//! borrows of the arenas, the trees, the store of sides and the
//! prepared overlay; every word it reads is bounds-checked, and a cell no
//! writer writes renders as a record refusal (`RenderError::Record`).

use super::{Address, ArenaRead, ArenaError, Bytes, Cell, Holder, CellShape, CellWord, ListCell, Prepared, PreparedNode};
use super::site::CellSite;
use crate::layout::{render_framed, BodyLayout, TriviaRole};
use crate::options::Edges;
use crate::render::{Render, RenderError, RenderResult, RenderSink, SourceTable};
use crate::slot::{ChangedEdges, CoordinateEdges, NodeIdOrCoordinate, NodeIdOrOwnedCoordinate};
use crate::trivia::{NodeTrivia, TriviaSeam};
use super::PrepPlace;
use crate::trivia_store::{Place, Site, TriviaStore};
use crate::types::{ItemIndex, KindId, NodeId};
use crate::view::{KindOf, KindTest, Slot};

/// The node a render's root record renders as: its own, for a parsed record
/// its source renders (`SourceTable::renders_as_source`), as a native read of
/// it renders; none for a built record, or a parsed one in a render that
/// reads templates (`SourceTable::reads_templates`), which render through
/// their views.
///
/// # Errors
///
/// `ArenaError::Malformed` for a root naming no arena of the render, or a
/// parsed record whose source the render does not hold.
pub fn source_root<T>(root: super::CellAt, built: &dyn ArenaRead, reads: Option<&dyn ArenaRead>, store: &TriviaStore<T>, sources: &dyn SourceTable) -> Result<Option<NodeIdOrCoordinate<'static>>, ArenaError> {
    let prepared = Prepared::new();
    let ctx = RecordCtx::of(root.node, root.holder, built, reads, sources, store, &prepared)?;
    let Some(node) = ctx.parsed_node(root.cell)? else { return Ok(None) };
    let at = node.at(None);
    sources.source_of(at).ok_or(malformed("record source", node.id.address()))?;
    Ok(sources.renders_as_source(at).then_some(at))
}

/// Whether the parsed node `cell` holds renders through its record rather
/// than as its source bytes: the render reads templates
/// (`SourceTable::reads_templates`) and the node has a record, read or not,
/// which a leaf and a unit never do.
#[must_use]
pub fn through_record(sources: &dyn SourceTable, cell: Cell) -> bool {
    sources.reads_templates() && matches!(cell, Cell::Child { .. })
}

/// What a record's view reads through: the arena its record is in and, for
/// a record a read left, a node of its source; the arena its links reach; the
/// render's sources, its store of sides and its prepared overlay.
pub struct RecordCtx<'a, T> {
    arena: &'a dyn ArenaRead,
    node: Option<NodeId>,
    /// The record whose cells this context reads: where their bytes lie is
    /// told from it.
    holder: Holder,
    /// The built arena that holds the records reads left of their sources,
    /// when the render reaches one.
    reads: Option<&'a dyn ArenaRead>,
    sources: &'a dyn SourceTable,
    store: &'a TriviaStore<T>,
    prepared: &'a Prepared<T>,
}

impl<T> Clone for RecordCtx<'_, T> {
    fn clone(&self) -> Self {
        *self
    }
}

impl<T> Copy for RecordCtx<'_, T> {}

fn malformed(what: &'static str, word: u32) -> ArenaError {
    ArenaError::Malformed { what, word }
}

impl<'a, T> RecordCtx<'a, T> {
    /// The context of the built arena.
    #[must_use]
    pub fn built(arena: &'a dyn ArenaRead, reads: Option<&'a dyn ArenaRead>, sources: &'a dyn SourceTable, store: &'a TriviaStore<T>, prepared: &'a Prepared<T>) -> Self {
        Self { arena, node: None, holder: Holder::NONE, reads, sources, store, prepared }
    }

    /// The context of the records a read left of the source `node` lies in,
    /// in the arena of the records reads left (`reads`).
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` when the render reaches no such arena.
    pub fn parsed(node: NodeId, reads: Option<&'a dyn ArenaRead>, sources: &'a dyn SourceTable, store: &'a TriviaStore<T>, prepared: &'a Prepared<T>) -> Result<Self, ArenaError> {
        let arena = reads.ok_or(malformed("record source", node.address()))?;
        Ok(Self { arena, node: Some(node), holder: Holder::NONE, reads, sources, store, prepared })
    }

    /// This context, reading the cells of the record `holder`.
    #[must_use]
    pub(super) fn held_by(self, holder: Holder) -> Self {
        Self { holder, ..self }
    }

    /// The context the record at `at`, which the record this one reads
    /// holds, is read in (`child`): `side` is the side record its header
    /// names and `written` the words from that one on (`header_side_words`).
    fn at_header(self, at: Address, side: Address, written: Option<&[u32]>) -> Result<Self, ArenaError> {
        let read = self.node.is_none() && super::side::side_stands_as_read(self.arena, side, written.and_then(|words| words.first().copied()))?;
        let ctx = if read { self.of_source(NodeId::record(at.0))? } else { self };
        Ok(ctx.held_by(Holder::of_side(self.arena, self.holder, at, (side, written))?))
    }

    /// The side record at `at`, the default for address 0.
    ///
    /// # Errors
    ///
    /// What reading the side record refuses.
    pub fn side(self, at: Address) -> Result<super::SideRecord, ArenaError> {
        if at == Address::NONE {
            return Ok(super::SideRecord::default());
        }
        super::SideRecord::read_slots(self.arena, at)
    }

    /// The cell the word `word` holds.
    fn cell(self, word: u32) -> Result<Cell, ArenaError> {
        Cell::decode(CellWord(word), self.arena)
    }

    /// `cell`, which the read's record at `holder` holds at `word` and
    /// `item`, naming its node when it is a leaf: the holder's own node when
    /// the holder's side record says that cell names it, else the node of
    /// that cell's site. A unit is its kind alone.
    fn named(self, holder: Address, word: u32, item: u32, cell: Cell) -> Result<Cell, ArenaError> {
        if self.node.is_none() {
            return Ok(cell);
        }
        Ok(match cell {
            Cell::Leaf { kind, text, .. } => {
                let own = super::side::SideFacts::at_site_at(self.arena, super::side_of(self.arena, holder)?)? == Some(CellSite { word, item });
                Cell::NamedLeaf { kind, text, id: if own { NodeId::record(holder.0) } else { NodeId::leaf(holder.0, word, item) } }
            }
            cell => cell,
        })
    }

    /// The context of the source `node` lies in, the built arena `built`
    /// for none, reading the cells of the record `holder`
    /// (`Holder::NONE` for a root).
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` when the render reaches no arena of `node`.
    pub fn of(node: Option<NodeId>, holder: Holder, built: &'a dyn ArenaRead, reads: Option<&'a dyn ArenaRead>, sources: &'a dyn SourceTable, store: &'a TriviaStore<T>, prepared: &'a Prepared<T>) -> Result<Self, ArenaError> {
        let ctx = match node {
            None => Self::built(built, reads, sources, store, prepared),
            Some(node) => Self::parsed(node, reads, sources, store, prepared)?,
        };
        Ok(ctx.held_by(holder))
    }

    /// The context of the source `node` lies in.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` when the render reaches no arena of `node`.
    pub fn of_source(self, node: NodeId) -> Result<Self, ArenaError> {
        Ok(Self::parsed(node, self.reads, self.sources, self.store, self.prepared)?.held_by(self.holder))
    }

    /// The context the record a child cell names at `at` is read in: that of
    /// the text a record that stands as its read left it names; else this
    /// one; and in either reading that record's cells.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` when the render reaches no arena of the
    /// record.
    pub fn child(self, at: Address) -> Result<Self, ArenaError> {
        let (_, side, written) = super::header_side_words(self.arena, at)?;
        self.at_header(at, side, written)
    }

    /// The context the record of `kind` a child cell names at `at` is read
    /// in (`child`), with its header word and the address of its side record,
    /// all from one read of its header.
    ///
    /// # Errors
    ///
    /// As `child`, and `ArenaError::Malformed` for a header of another kind.
    pub(super) fn child_header(self, at: Address, kind: KindId) -> Result<(Self, u32, Address), ArenaError> {
        let (header, side, written) = super::header_side_words(self.arena, at)?;
        let found = super::kind_of(header)?;
        if found != kind {
            return Err(malformed("record kind", u32::from(found.0)));
        }
        let ctx = self.at_header(at, side, written)?;
        ctx.refuse_released(at)?;
        Ok((ctx, header, side))
    }

    /// Refuses the built record at `at` once it is released, in a build with
    /// debug assertions.
    #[cfg_attr(not(debug_assertions), allow(unused_variables))]
    fn refuse_released(self, at: Address) -> Result<(), ArenaError> {
        #[cfg(debug_assertions)]
        if self.node.is_none() && self.arena.released(at) {
            return Err(malformed("released record", at.0));
        }
        Ok(())
    }

    #[must_use]
    pub fn arena(self) -> &'a dyn ArenaRead {
        self.arena
    }

    /// A node of the source a read's record lies in; `None` for the built
    /// arena.
    #[must_use]
    pub fn node(self) -> Option<NodeId> {
        self.node
    }

    /// The cell of the slot of shape `shape` in `words`, the words of the
    /// record at `at`: its stamped word's.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a stamp past the record's words, else
    /// what decoding the cell refuses.
    pub fn slot_cell(self, words: &[u32], at: Address, shape: CellShape) -> Result<Cell, ArenaError> {
        let cell = self.cell(*words.get(shape.word as usize).ok_or(malformed("cell word", shape.word))?)?;
        self.named(at, shape.word, 0, cell)
    }

    /// The list of the slot of shape `shape` in `words`.
    pub(super) fn slot_list(self, words: &[u32], shape: CellShape) -> Result<ListCell, ArenaError> {
        let word = *words.get(shape.word as usize).ok_or(malformed("cell word", shape.word))?;
        ListCell::of_word(CellWord(word), self.arena)
    }

    /// The cell item `at` of a list slot of shape `shape` of the record at
    /// `holder` holds: its run's `item` word.
    pub(super) fn item_cell(self, item: CellWord, holder: Address, shape: CellShape, at: u32) -> Result<Cell, ArenaError> {
        let cell = self.cell(item.0)?;
        self.named(holder, shape.word, at, cell)
    }

    #[must_use]
    pub fn sources(self) -> &'a dyn SourceTable {
        self.sources
    }

    #[must_use]
    pub fn store(self) -> &'a TriviaStore<T> {
        self.store
    }

    #[must_use]
    pub fn prepared(self) -> &'a Prepared<T> {
        self.prepared
    }

    /// The `len` words of the record at `at`.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for words the arena never wrote.
    pub fn words(self, at: Address, len: u32) -> Result<&'a [u32], ArenaError> {
        self.arena.words(at, len)
    }

    /// The record whose cells this context reads.
    #[must_use]
    pub(super) fn holder(self) -> Holder {
        self.holder
    }

    /// The text the `TextRef` at `text`, which the record this context reads
    /// holds, names.
    ///
    /// # Errors
    ///
    /// What resolving the `TextRef` refuses.
    pub fn text(self, text: Address) -> Result<&'a [u8], ArenaError> {
        super::leaf_bytes(self.arena, self.holder, text)?.text(self.arena)
    }

    /// The bytes of the record this context reads.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a record with none.
    pub fn own_text(self) -> Result<&'a [u8], ArenaError> {
        self.holder.bytes.ok_or(malformed("a record with no bytes", self.holder.at.0))?.text(self.arena)
    }

    /// The text `text` names (`text`), less the `\r` that ends it before a
    /// `\n` of its entry: the text of a leaf of a kind that swallows it
    /// (`options::KindFlags::SWALLOWS_CR`). The two are one line break, which
    /// is written with what holds its `\n`, as a slice of the leaf leaves it
    /// (`SpacingWriter::at_whole_breaks`).
    ///
    /// # Errors
    ///
    /// What resolving the `TextRef` refuses.
    pub fn text_at_whole_breaks(self, text: Address) -> Result<&'a [u8], ArenaError> {
        let Bytes { entry, span } = super::leaf_bytes(self.arena, self.holder, text)?;
        let bytes = Bytes { entry, span }.text(self.arena)?;
        let end = span.end as usize;
        let swallowed = span.start < span.end && crate::line_endings::break_start(self.arena.entry_text(entry)?, end) < end;
        Ok(&bytes[..bytes.len() - usize::from(swallowed)])
    }

    /// The text a leaf's or a captured string's cell names.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a cell that names no text, else what
    /// reading it refuses.
    pub fn cell_text(self, cell: Cell) -> Result<&'a [u8], ArenaError> {
        match cell {
            Cell::Leaf { text, .. } | Cell::NamedLeaf { text, .. } | Cell::Text { text } => self.text(text),
            _ => Err(malformed("text cell", 0)),
        }
    }

    /// The parsed node `cell` names, whatever cell names it: a parsed leaf
    /// or a parsed record, with the edges a child cell marks changed; `None`
    /// for a unit and a built value.
    ///
    /// # Errors
    ///
    /// What reading a child's record or reaching its arena refuses.
    pub fn parsed_node(self, cell: Cell) -> Result<Option<ParsedNode>, ArenaError> {
        Ok(match cell {
            Cell::NamedLeaf { kind, id, .. } => Some(ParsedNode { id, bytes: self.holder.bytes, kind, changed: ChangedEdges::default() }),
            Cell::Child { kind, at, changed } => {
                let (ctx, ..) = self.child_header(at, kind)?;
                ctx.node.map(|_| ParsedNode { id: NodeId::record(at.0), bytes: ctx.holder.bytes, kind, changed })
            }
            _ => None,
        })
    }

    /// The bytes of the record `id` holds the address of, where that is the
    /// one this context reads.
    pub(super) fn bytes_of(self, id: NodeId) -> Option<Bytes> {
        self.holder.bytes.filter(|_| self.holder.at == Address(id.address()))
    }

    /// The id of the node at `place`, this context the one its record is read
    /// in, when it stands as its read left it: its own, or for an envelope's
    /// content its envelope's; none for a built node.
    #[must_use]
    pub fn read_node(self, place: PrepPlace) -> Option<NodeId> {
        self.node?;
        match place {
            PrepPlace::Stored(Place::Node(id)) => Some(id),
            PrepPlace::Content(Site { holder: Place::Node(id), .. }) => super::side::stands_as_read(self.arena, Address(id.address())).ok()?.then_some(id),
            _ => None,
        }
    }
}

/// A parsed node as a cell names it: its id, the kind the cell names it as,
/// and the edges whose neighbour its holder changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ParsedNode {
    pub id: NodeId,
    /// The bytes of the record `id` holds the address of.
    pub bytes: Option<Bytes>,
    pub kind: KindId,
    pub changed: ChangedEdges,
}

impl ParsedNode {
    /// The node, between the seams `edges`.
    #[must_use]
    pub fn at(self, edges: Option<CoordinateEdges>) -> NodeIdOrCoordinate<'static> {
        NodeIdOrCoordinate::NodeId { id: self.id, bytes: self.bytes, edges, changed: self.changed, facet: None }
    }
}

/// A record's layout as its render body reads it (`BodyLayout`), each fact
/// from where it is kept: what its prepare left in the overlay (its sides,
/// its units' sides, its slots' per-item separators), the edges the overlay
/// gives it at its site (`Prepared::edges`), the edges its site marks
/// changed, where its sides render without their layout runs, and, for a
/// parsed node, the slice of its source that frames it.
pub struct RecordLayout<'a, T> {
    ctx: RecordCtx<'a, T>,
    place: PrepPlace,
    node: Option<&'a PreparedNode<T>>,
    edges: Edges,
    changed: ChangedEdges,
}

impl<T> Clone for RecordLayout<'_, T> {
    fn clone(&self) -> Self {
        *self
    }
}

impl<T> Copy for RecordLayout<'_, T> {}

impl<'a, T> RecordLayout<'a, T> {
    /// The layout of the node at `place`, held at `site`: `stored` is the
    /// edges its record stores, and `changed` the edges its site marks.
    #[must_use]
    pub fn new(ctx: RecordCtx<'a, T>, place: PrepPlace, site: Option<Site<PrepPlace>>, stored: Edges, changed: ChangedEdges) -> Self {
        let prepared = ctx.prepared;
        let node = prepared.node(place);
        Self { ctx, place, node, edges: prepared.edges(stored, site, node), changed }
    }

    #[must_use]
    pub fn context(&self) -> RecordCtx<'a, T> { self.ctx }

    #[must_use]
    pub fn place(&self) -> PrepPlace { self.place }

    /// The delimiters the record stores, else the ones prepare filled.
    #[must_use]
    pub fn delimiter(&self, stored: Option<crate::types::Delimiter>) -> Option<crate::types::Delimiter> {
        stored.or_else(|| self.node?.delimiter)
    }

    /// The separator the record stores, else the one prepare filled.
    #[must_use]
    pub fn separator_kind(&self, stored: Option<KindId>) -> Option<KindId> {
        stored.or_else(|| self.node?.separator_kind)
    }

    /// Separator spacing the record stores, else the spacing prepare filled.
    #[must_use]
    pub fn space(&self, word: u32, before: bool, stored: Option<KindId>) -> Option<KindId> {
        stored.or_else(|| {
            let slot = self.node?.slot(word)?;
            if before { slot.space_before } else { slot.space_after }
        })
    }

    /// Where a prepared node came from (`NodeLayout::at`): a parsed node, or
    /// an envelope's content's envelope.
    fn origin(self) -> Option<NodeIdOrOwnedCoordinate> {
        self.node?;
        self.ctx.read_node(self.place).map(|id| NodeIdOrOwnedCoordinate::NodeId(id, self.ctx.bytes_of(id)))
    }

    fn trivia(self) -> Option<&'a NodeTrivia<T>> {
        self.node?.trivia.as_ref()
    }

    /// The base slice of a changed record (`PreparedNode::base`).
    fn base(self) -> Option<crate::layout::BaseSlice<'a>> {
        self.node?.base.as_deref().map(crate::layout::NodeBase::slice)
    }

    /// The text the record keeps beside its cells (`side::kept_text`); none
    /// for a node with no record of its own.
    fn kept_text(self) -> Result<Option<&'a [u8]>, ArenaError> {
        let PrepPlace::Stored(crate::trivia_store::Place::Node(id)) = self.place else { return Ok(None) };
        let Some(record) = id.as_record() else { return Ok(None) };
        super::side::kept_text(self.ctx.arena, Address(record))?.map(|text| self.ctx.arena.text_of(text)).transpose()
    }
}

impl<T: Render + TriviaSeam + Clone> RecordLayout<'_, T> {
    /// Writes a node of `kind` between its layout, as `NodeLayout::render`
    /// writes a native node, its body the text its record keeps beside its
    /// cells (`side::kept_text`) or else `body`.
    ///
    /// # Errors
    ///
    /// What `body`, or a trivia entry, refuses.
    pub fn render(self, kind: Option<KindId>, role: TriviaRole, w: &mut dyn RenderSink, body: impl Fn(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        let origin = self.origin();
        let origin = origin.as_ref().map(NodeIdOrOwnedCoordinate::at);
        let record = match self.place {
            PrepPlace::Stored(crate::trivia_store::Place::Node(id)) if id.as_record().is_some() => Some(id),
            _ => None,
        };
        if let Some(kind) = kind.filter(|&kind| w.kind_has(kind, crate::options::KindFlags::KEEPS_TEXT)) {
            if let Some(text) = self.kept_text().map_err(crate::render::RenderError::Record)? {
                return render_framed(self.trivia(), self.edges, Some(kind), origin, role, w, |w| crate::layout::write_kept_text(kind, self.edges, text, w));
            }
        }
        let base = self.base();
        if let Some(base) = base {
            w.splice_sides(base);
        }
        let body = |w: &mut dyn RenderSink| {
            if let Some(record) = record {
                w.name_frame(record);
            }
            crate::layout::render_over(base, w, body)
        };
        crate::stack::grown(|| match self.trivia() {
            Some(trivia) if self.changed.leading || self.changed.trailing => {
                let mut trimmed = trivia.clone();
                trimmed.trim_changed(self.changed);
                render_framed(Some(&trimmed), self.edges, kind, origin, role, w, body)
            }
            trivia => render_framed(trivia, self.edges, kind, origin, role, w, body),
        })
    }
}

impl<'a, T: Render + TriviaSeam + std::fmt::Debug + 'a> BodyLayout<'a> for RecordLayout<'a, T> {
    fn edges(self) -> Edges {
        self.edges
    }

    fn render_unit(self, slot: &str, item: ItemIndex, w: &mut dyn RenderSink, body: impl FnOnce(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        crate::layout::render_value(self.node.map_or(&[], |node| &node.units), self.base(), slot, item, w, body)
    }

    fn list_units(self, slot: &'a str) -> Option<(&'a str, &'a dyn crate::view::UnitFrames)> {
        self.node.map(|node| (slot, node as &dyn crate::view::UnitFrames))
    }

    fn render_inner(self, w: &mut dyn RenderSink) -> RenderResult {
        crate::trivia::render_inner(self.trivia(), w)
    }

    fn has_inner(self) -> bool {
        crate::trivia::has_inner(self.trivia())
    }

    fn read(self) -> bool {
        self.ctx.read_node(self.place).is_some()
    }
}

/// A view built from the cell that names its value in a holder's record.
pub trait RecordView<'a, T>: Sized {
    /// Whether a cell of `kind` is one this view's type is written as: its
    /// own kind, a variant's, a member's, or blank text for verbatim text.
    fn claims(kind: KindId) -> bool;

    /// Whether a cell of `kind` is a record this view reads: `claims`, and
    /// the envelope kinds the record is written under where a list is shown
    /// as them. A choice dispatches by `claims`, never by this.
    #[must_use]
    fn accepts(kind: KindId) -> bool {
        Self::claims(kind)
    }

    /// The view of the value `cell` names, at `site` in its holder; a root
    /// has none.
    ///
    /// # Errors
    ///
    /// `ArenaError` for a cell this view's type is never written as, or a
    /// record of it that no writer writes.
    fn from_cell(ctx: RecordCtx<'a, T>, cell: Cell, site: Option<Site<PrepPlace>>) -> Result<Self, ArenaError>;
}

/// What a node's view reads first from its record: its words, checked to
/// be `len` and to name `kind` in its header, and its side record.
///
/// # Errors
///
/// What reading the words or the side record refuses, or
/// `ArenaError::Malformed` for a header of another kind or a parsed address
/// the native writer never allocated as a record.
pub fn record_of<T>(ctx: RecordCtx<'_, T>, at: Address, len: u32, kind: KindId) -> Result<(&[u32], super::SideRecord), ArenaError> {
    let (words, side) = checked_record(ctx, at, len, kind)?;
    Ok((words, ctx.side(side)?))
}

/// The text of the opaque token `side` is the side record of; none for a
/// record that is not one (`SideRecord::opaque_token`).
///
/// # Errors
///
/// What reading the text refuses.
pub fn opaque_text<'a, T>(ctx: RecordCtx<'a, T>, side: &super::SideRecord) -> Result<Option<&'a [u8]>, ArenaError> {
    side.at.filter(|_| side.opaque_token).map(|text| ctx.arena.text_of(text)).transpose()
}

/// What `record_of` checks of a record before it reads its side record:
/// its words, checked as `record_of` checks them, and the address of its
/// side record, from one read of its words.
///
/// # Errors
///
/// As `record_of`, but for what reading the side record refuses.
pub fn checked_record<T>(ctx: RecordCtx<'_, T>, at: Address, len: u32, kind: KindId) -> Result<(&[u32], Address), ArenaError> {
    let (found, side, words) = super::record_words(ctx.arena, at, len)?;
    if found != kind {
        return Err(malformed("record kind", u32::from(found.0)));
    }
    ctx.refuse_released(at)?;
    Ok((words, side))
}

/// The cells of the parsed record at `at` in `arena`, as its kind's shape,
/// read from `shape`, lays them out: each slot's, a list slot's each
/// item's, with its slot's shape and its item there, a leaf's cell naming its
/// node.
///
/// # Errors
///
/// What reading the record or decoding a cell refuses, and
/// `ArenaError::Malformed` for a kind `shape` writes no record of.
pub(super) fn parsed_cells(arena: &dyn ArenaRead, at: Address, shape: fn(KindId) -> Option<super::RecordShape>) -> Result<Vec<(CellShape, u32, Cell)>, ArenaError> {
    let kind = arena.header_kind(at)?;
    let record = shape(kind).ok_or(malformed("record shape", u32::from(kind.0)))?;
    let mut cells = Vec::new();
    super::cell::parsed_cell_walk(arena, at, record, |shape, n, cell| {
        cells.push((shape, n, cell));
        Ok(())
    })?;
    Ok(cells)
}

/// The place of the record at `at`: a parsed record's node, or a built
/// record's address.
#[must_use]
pub fn place_of<T>(ctx: RecordCtx<'_, T>, at: Address) -> PrepPlace {
    if ctx.node.is_some() { Place::Node(NodeId::record(at.0)) } else { Place::record(at) }.into()
}

/// The place of the parsed leaf `id` names, held at `site`: its own, unless
/// its holder is that same node. Envelope and content share one node, whose
/// sides are the envelope's, so such a leaf is its envelope's content, and
/// its place is its cell's site in its envelope, as `place_of` places a
/// record's content.
///
/// # Errors
///
/// `ArenaError::Malformed` for a parsed leaf in a built record.
pub fn leaf_place<T>(ctx: RecordCtx<'_, T>, id: NodeId, site: Option<Site<PrepPlace>>) -> Result<PrepPlace, ArenaError> {
    if ctx.node.is_none() {
        return Err(malformed("parsed leaf in a built record", id.address()));
    }
    match site {
        Some(Site { holder: PrepPlace::Stored(holder), word, item }) if holder == Place::Node(id) => Ok(PrepPlace::Content(Site { holder, word, item })),
        _ => Ok(Place::Node(id).into()),
    }
}

/// The edges whose neighbour changed for a record a cell holds: the ones
/// its holder's cell marks, at a site; as a render root, the ones the render
/// call marks with the ones its side record keeps.
#[must_use]
pub fn held_changed(site: bool, cell: ChangedEdges, side: &super::SideRecord) -> ChangedEdges {
    if site { cell } else { cell.or(side.changed) }
}

/// The place of a built leaf held at `site`: its site in its holder's
/// record, or, for a root, which has no site, `Place::RootLeaf`, whose sides
/// the render is given.
///
/// # Errors
///
/// `ArenaError::Malformed` for a site whose holder is no built record.
pub fn built_leaf_place(site: Option<Site<PrepPlace>>) -> Result<PrepPlace, ArenaError> {
    match site {
        None => Ok(Place::RootLeaf.into()),
        Some(Site { holder: PrepPlace::Stored(holder), word, item }) => match holder.as_record() {
            Some(holder) => Ok(Place::site(Site { holder, word, item }).into()),
            None => Err(malformed("built leaf holder", 0)),
        },
        Some(_) => Err(malformed("built leaf holder", 0)),
    }
}

/// Text that is a slot's content with no kind of its own, or an `ERROR`
/// node, as a record holds it (`VerbatimNode`).
pub enum VerbatimRecord<'a, T> {
    Text(&'a [u8]),
    /// An `ERROR`: the bytes its side record's text names, a slice of the
    /// source it was read in, whose entry keeps their facts.
    Error { text: super::TextRef, layout: RecordLayout<'a, T> },
}

impl<T> Clone for VerbatimRecord<'_, T> {
    fn clone(&self) -> Self {
        *self
    }
}

impl<T> Copy for VerbatimRecord<'_, T> {}

impl<'a, T> RecordView<'a, T> for VerbatimRecord<'a, T> {
    fn claims(kind: KindId) -> bool {
        kind == KindId::BLANK || kind == KindId::ERROR
    }

    fn from_cell(ctx: RecordCtx<'a, T>, cell: Cell, site: Option<Site<PrepPlace>>) -> Result<Self, ArenaError> {
        match cell {
            Cell::Text { text } | Cell::Leaf { kind: KindId::ERROR, text, .. } => Ok(Self::Text(ctx.text(text)?)),
            Cell::Child { kind: KindId::ERROR, at, changed } => {
                let ctx = ctx.child(at)?;
                let (_, side) = record_of(ctx, at, crate::record::HEADER_WORDS, KindId::ERROR)?;
                let text = side.at.ok_or(malformed("ERROR text", at.0))?;
                Ok(Self::Error { text, layout: RecordLayout::new(ctx, place_of(ctx, at), site, Edges::default(), held_changed(site.is_some(), changed, &side)) })
            }
            _ => Err(malformed("verbatim cell", 0)),
        }
    }
}

impl<T: Render + TriviaSeam + Clone> Render for VerbatimRecord<'_, T> {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        match *self {
            Self::Text(text) => w.text(text),
            Self::Error { text, layout } => {
                let arena = layout.ctx.arena;
                let bytes = arena.text_of(text).map_err(RenderError::Record)?;
                let facts = arena.byte_facts(text.entry());
                let facts = super::text_span(text).map_or(std::borrow::Cow::Borrowed(facts), |span| std::borrow::Cow::Owned(facts.of_part(span)));
                layout.render(Some(KindId::ERROR), TriviaRole::Owner, w, |w| crate::trivia::TriviaText::write(KindId::ERROR, bytes, Some(&facts), w))
            }
        }
    }
}

/// What one slot's cell holds, as its view reads it.
enum SlotCell<V> {
    Absent,
    /// A parsed node, whatever cell names it, and the cell.
    Parsed(ParsedNode, Cell),
    /// A built value's view.
    View(V),
    /// A parsed unit its holder's cell names by its kind alone, and the view
    /// that writes its kind's text.
    Unit(KindId, V),
    Refused(ArenaError),
}

/// One slot position of a record, as a view hands it out: what its cell holds,
/// decoded when it is read. `ADJACENT` is the slot's own, as on `SlotValue`.
pub struct RecordSlot<'a, T, V, const ADJACENT: bool = false> {
    ctx: RecordCtx<'a, T>,
    site: Site<PrepPlace>,
    key: &'static str,
    cell: SlotCell<V>,
}

impl<'a, T, V: RecordView<'a, T>, const ADJACENT: bool> RecordSlot<'a, T, V, ADJACENT> {
    /// The slot at `site` of shape `shape` in `words`, the words of the
    /// record at `at` (`RecordCtx::slot_cell`).
    #[must_use]
    pub fn of_shape(ctx: RecordCtx<'a, T>, site: Site<PrepPlace>, words: &[u32], at: Address, shape: CellShape) -> Self {
        Self::of_cell(ctx, site, shape.key, ctx.slot_cell(words, at, shape))
    }

    /// The slot at `site` that holds `cell`, a record the holder's own cell
    /// names: an envelope over a list has no cell of its own for its content.
    #[must_use]
    pub fn of_record_cell(ctx: RecordCtx<'a, T>, site: Site<PrepPlace>, key: &'static str, cell: Cell) -> Self {
        Self::of_cell(ctx, site, key, Ok(cell))
    }

    /// The slot at `site` whose cell decoded as `decoded`. An unset single
    /// slot holds the unit its prepare defaulted it to, when it took one.
    fn of_cell(ctx: RecordCtx<'a, T>, site: Site<PrepPlace>, key: &'static str, decoded: Result<Cell, ArenaError>) -> Self {
        let cell = match decoded {
            Ok(Cell::Absent) => match ctx.prepared.node(site.holder).and_then(|node| node.slot(site.word)).and_then(|slot| slot.unit) {
                Some(kind) => V::from_cell(ctx, Cell::Unit { kind }, Some(site)).map_or_else(SlotCell::Refused, SlotCell::View),
                None => SlotCell::Absent,
            },
            Ok(cell) => Self::cell(ctx, site, cell),
            Err(refused) => SlotCell::Refused(refused),
        };
        Self { ctx, site, key, cell }
    }

    fn cell(ctx: RecordCtx<'a, T>, site: Site<PrepPlace>, cell: Cell) -> SlotCell<V> {
        match ctx.parsed_node(cell) {
            Ok(Some(node)) => SlotCell::Parsed(node, cell),
            Ok(None) => V::from_cell(ctx, cell, Some(site)).map_or_else(SlotCell::Refused, |view| match cell {
                Cell::Unit { kind } if ctx.node.is_some() && kind != KindId::BLANK => SlotCell::Unit(kind, view),
                _ => SlotCell::View(view),
            }),
            Err(refused) => SlotCell::Refused(refused),
        }
    }

    /// The parsed node, between the seams its prepare gave it.
    fn at(&self, node: ParsedNode) -> NodeIdOrCoordinate<'static> {
        node.at(self.ctx.prepared.coordinate_edges(self.site))
    }

    /// The view a parsed node renders through when it renders through its
    /// template: its cell's, which names its record once its prepare wrote
    /// it.
    fn edited(&self, cell: Cell) -> Result<V, ArenaError> {
        V::from_cell(self.ctx, cell, Some(self.site))
    }
}

impl<'a, T, V: RecordView<'a, T> + Render, const ADJACENT: bool> Render for RecordSlot<'a, T, V, ADJACENT> {
    /// A parsed node renders as its source, unless it renders through its
    /// record (`through_record`) or prepare gave it a derived delimiter
    /// facet: then it renders through its record, which its prepare wrote
    /// when no read had.
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        match &self.cell {
            SlotCell::Absent => Err(RenderError::Record(ArenaError::MissingField(self.key))),
            SlotCell::View(view) => view.render(w),
            SlotCell::Unit(_, view) if self.ctx.prepared.facet(self.site).is_some() => view.render(w),
            SlotCell::Unit(kind, view) => crate::slot::write_parsed_unit(*kind, self.ctx.prepared.coordinate_edges(self.site), ADJACENT, w, |w| view.render(w)),
            SlotCell::Refused(refused) => Err(RenderError::Record(refused.clone())),
            &SlotCell::Parsed(node, cell) => {
                let at = self.at(node);
                if !through_record(self.ctx.sources, cell) && self.ctx.prepared.facet(self.site).is_none() {
                    return crate::slot::write_coordinate(at, ADJACENT, w);
                }
                self.edited(cell).map_err(RenderError::Record)?.render(w)
            }
        }
    }
}

impl<'a, T, V: RecordView<'a, T> + Render, const ADJACENT: bool> Slot for RecordSlot<'a, T, V, ADJACENT> {
    fn write_slot(&self, prefix: &str, suffix: &str, w: &mut dyn RenderSink) -> RenderResult {
        if matches!(self.cell, SlotCell::Absent) {
            return Ok(());
        }
        crate::view::write_literal(prefix, w)?;
        self.render(w)?;
        crate::view::write_literal(suffix, w)
    }

    fn is_present(&self) -> bool {
        !matches!(self.cell, SlotCell::Absent)
    }
}

impl<T, V: KindOf, const ADJACENT: bool> KindTest for RecordSlot<'_, T, V, ADJACENT> {
    fn kind_in(&self, _: &dyn RenderSink, kinds: &[KindId]) -> bool {
        match &self.cell {
            SlotCell::Parsed(node, _) => kinds.contains(&node.kind),
            SlotCell::View(view) | SlotCell::Unit(_, view) => view.kind_in(kinds),
            SlotCell::Absent | SlotCell::Refused(_) => false,
        }
    }
}

/// A list slot of a record, as a view hands it out: its run of item cells,
/// each viewed as a slot when it is read. Its holder's view checked the run
/// lies inside the arena when it was built.
pub struct RecordItems<'a, T, V, const ADJACENT: bool = false> {
    ctx: RecordCtx<'a, T>,
    holder: PrepPlace,
    record: Address,
    shape: CellShape,
    list: ListCell,
    view: std::marker::PhantomData<fn() -> V>,
}

impl<T, V, const ADJACENT: bool> Clone for RecordItems<'_, T, V, ADJACENT> {
    fn clone(&self) -> Self {
        *self
    }
}

impl<T, V, const ADJACENT: bool> Copy for RecordItems<'_, T, V, ADJACENT> {}

impl<'a, T, V, const ADJACENT: bool> RecordItems<'a, T, V, ADJACENT> {
    /// The list of `holder`'s slot of shape `shape` in `words`, its
    /// record's words.
    ///
    /// # Errors
    ///
    /// What decoding the list's cell or reaching its run refuses.
    pub fn of_shape(ctx: RecordCtx<'a, T>, holder: PrepPlace, record: Address, words: &[u32], shape: CellShape) -> Result<Self, ArenaError> {
        let list = ctx.slot_list(words, shape)?;
        let _run = list.cells(ctx.arena)?;
        Ok(Self { ctx, holder, record, shape, list, view: std::marker::PhantomData })
    }

    /// The list, refused when it holds no item: a `repeat1` slot of
    /// `owner`.
    ///
    /// # Errors
    ///
    /// `EmptyList` when the list holds no item.
    pub fn non_empty(self, owner: &'static str) -> Result<Self, ArenaError> {
        if self.list.len == 0 {
            return Err(ArenaError::EmptyList { owner, key: self.shape.key });
        }
        Ok(self)
    }
}

impl<'a, T, V: RecordView<'a, T> + Render, const ADJACENT: bool> crate::view::SlotItems for RecordItems<'a, T, V, ADJACENT> {
    type Item = RecordSlot<'a, T, V, ADJACENT>;

    fn count(&self) -> usize {
        self.list.len as usize
    }

    fn item(&self, index: usize) -> Option<Self::Item> {
        let item = u32::try_from(index).ok().filter(|&item| item < self.list.len)?;
        let site = Site { holder: self.holder, word: self.shape.word, item: ItemIndex(item) };
        Some(match self.list.cell(self.ctx.arena, item) {
            Ok(cell) => RecordSlot::of_cell(self.ctx, site, self.shape.key, self.ctx.item_cell(cell?, self.record, self.shape, item)),
            Err(refused) => RecordSlot { ctx: self.ctx, site, key: self.shape.key, cell: SlotCell::Refused(refused) },
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::built_image::{built_cell, unit_cell, BuiltImage};
    use crate::render::{render_to_string, WhitespaceTable};
    use crate::spacing::WordMatcher;
    use crate::trivia::TriviaText;
    use crate::view::SlotItems;
    use std::collections::HashMap;
    use std::sync::Arc;

    const WORD: KindId = KindId(7);

    /// A leaf's view, as the derive writes one: its text, from any text cell.
    #[derive(Clone, Copy)]
    struct Word<'a>(&'a [u8]);

    impl<'a, T> RecordView<'a, T> for Word<'a> {
        fn claims(kind: KindId) -> bool {
            kind == WORD
        }

        fn from_cell(ctx: RecordCtx<'a, T>, cell: Cell, _: Option<Site<PrepPlace>>) -> Result<Self, ArenaError> {
            ctx.cell_text(cell).map(Word)
        }
    }

    impl Render for Word<'_> {
        fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
            w.text(self.0)
        }
    }

    impl KindOf for Word<'_> {
        fn kind_in(&self, kinds: &[KindId]) -> bool {
            kinds.contains(&WORD)
        }
    }


    struct Sources(HashMap<NodeId, Arc<str>>);
    impl SourceTable for Sources {
        fn source_of(&self, at: NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
            let NodeIdOrCoordinate::NodeId { id, .. } = at else { return None };
            self.0.get(&id).map(|source| source.as_bytes())
        }
    }

    fn text_of(_: KindId) -> &'static str {
        ""
    }
    const TABLE: WhitespaceTable = WhitespaceTable { text_of, indent: KindId(0), dedent: KindId(0), leaf_edges: &[], gaps: &[] };

    fn rendered(value: &dyn Render) -> Result<String, RenderError> {
        render_to_string(value, WordMatcher::default_ident(), &TABLE, "    ")
    }

    fn site(item: u32) -> Site<PrepPlace> {
        Site { holder: Place::record(Address(1)).into(), word: 2, item: ItemIndex(item) }
    }

    const SLOT: CellShape = CellShape { word: 2, run: false, key: "_slot", ..CellShape::BARE };
    const LIST: CellShape = CellShape { word: 2, run: true, key: "_items", ..CellShape::BARE };

    fn holding(cell: u32) -> [u32; 3] {
        [0, 0, cell]
    }

    struct Fixture {
        arena: BuiltImage,
        sources: Sources,
        store: TriviaStore<TriviaText>,
        prepared: Prepared<TriviaText>,
    }

    impl Fixture {
        fn new() -> Self {
            Self { arena: BuiltImage::new(), sources: Sources(HashMap::new()), store: TriviaStore::new(), prepared: Prepared::new() }
        }

        fn ctx(&self) -> RecordCtx<'_, TriviaText> {
            RecordCtx::built(&self.arena, None, &self.sources, &self.store, &self.prepared)
        }

        /// The cell of captured text `text`: a whole `TextRef` of the blank
        /// kind naming its pool entry.
        fn text(&mut self, text: &str) -> u32 {
            let entry = self.arena.entry(text);
            built_cell(self.arena.text_ref(&crate::arena::TextRef::Whole { kind: KindId::BLANK, entry }), ChangedEdges::default())
        }
    }

    type WordSlot<'a> = RecordSlot<'a, TriviaText, Word<'a>>;

    const SHOWN: KindId = KindId(8);

    struct Shown;

    impl<'a, T> RecordView<'a, T> for Shown {
        fn claims(kind: KindId) -> bool {
            kind == WORD
        }

        fn accepts(kind: KindId) -> bool {
            kind == WORD || kind == SHOWN
        }

        fn from_cell(_: RecordCtx<'a, T>, _: Cell, _: Option<Site<PrepPlace>>) -> Result<Self, ArenaError> {
            Ok(Self)
        }
    }

    #[test]
    fn a_view_accepts_what_it_claims_unless_it_widens_the_envelopes_it_is_shown_as() {
        assert!(<Word<'_> as RecordView<'_, TriviaText>>::accepts(WORD));
        assert!(!<Word<'_> as RecordView<'_, TriviaText>>::accepts(SHOWN));
        assert!(<Shown as RecordView<'_, TriviaText>>::accepts(SHOWN));
        assert!(!<Shown as RecordView<'_, TriviaText>>::claims(SHOWN));
        assert!(<Shown as RecordView<'_, TriviaText>>::claims(WORD));
    }

    #[test]
    fn a_layout_keeps_prepared_defaults_below_stored_settings() {
        let mut fixture = Fixture::new();
        let place = PrepPlace::Stored(Place::record(Address(1)));
        let node = fixture.prepared.node_mut(place);
        node.separator_kind = Some(KindId(7));
        node.slot_mut(2).space_before = Some(KindId(8));
        node.slot_mut(2).space_after = Some(KindId(9));
        let layout = RecordLayout::new(fixture.ctx(), place, None, Edges::default(), ChangedEdges::default());
        assert_eq!(layout.separator_kind(None), Some(KindId(7)));
        assert_eq!(layout.separator_kind(Some(KindId(17))), Some(KindId(17)));
        assert_eq!(layout.space(2, true, None), Some(KindId(8)));
        assert_eq!(layout.space(2, false, None), Some(KindId(9)));
        assert_eq!(layout.space(2, true, Some(KindId(18))), Some(KindId(18)));
        assert_eq!(layout.space(3, false, None), None);
    }

    #[test]
    fn a_slot_renders_its_cell_s_view_and_an_absent_one_writes_nothing() {
        let mut fixture = Fixture::new();
        let text = fixture.text("name");
        let ctx = fixture.ctx();
        let present = WordSlot::of_shape(ctx, site(0), &holding(text), Address(1), SLOT);
        assert!(present.is_present());
        assert_eq!(rendered(&present).expect("rendered"), "name");
        let absent = WordSlot::of_shape(ctx, site(0), &holding(0), Address(1), SLOT);
        assert!(!absent.is_present());
        let mut out = Vec::new();
        let mut w = crate::spacing::SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE);
        assert!(present.kind_in(&w, &[WORD]));
        assert!(!absent.kind_in(&w, &[WORD]));
        absent.write_slot("(", ")", &mut w).expect("nothing to write");
        w.finish().expect("finished");
        assert_eq!(String::from_utf8_lossy(&out), "");
    }

    #[test]
    fn a_text_that_is_not_utf8_renders_each_bad_sequence_as_a_replacement_character() {
        let mut fixture = Fixture::new();
        let entry = fixture.arena.entry(b"a\xffb\xe2\x82");
        let text = built_cell(fixture.arena.text_ref(&crate::arena::TextRef::Whole { kind: KindId::BLANK, entry }), ChangedEdges::default());
        let ctx = fixture.ctx();
        let slot = WordSlot::of_shape(ctx, site(0), &holding(text), Address(1), SLOT);
        assert_eq!(rendered(&slot).expect("rendered, not refused"), "a\u{FFFD}b\u{FFFD}");
    }

    #[test]
    fn a_leaf_s_text_leaves_out_the_carriage_return_of_the_line_break_after_it_alone() {
        let mut fixture = Fixture::new();
        let entry = fixture.arena.entry("ab\r\nc\rd\r");
        let mut slice = |offset, len| fixture.arena.text_ref(&crate::arena::TextRef::Slice { kind: WORD, entry, offset, len });
        let texts = [slice(0, 3), slice(0, 2), slice(4, 2), slice(4, 4), slice(3, 0), slice(2, 1)];
        let whole = fixture.arena.text_ref(&crate::arena::TextRef::Whole { kind: WORD, entry });
        let ctx = fixture.ctx();
        assert_eq!(texts.map(|text| ctx.text_at_whole_breaks(text).expect("its text")), [&b"ab"[..], b"ab", b"c\r", b"c\rd\r", b"", b""]);
        assert_eq!(ctx.text_at_whole_breaks(whole), ctx.text(whole));
    }

    #[test]
    fn a_cell_no_writer_writes_and_a_required_slot_read_absent_refuse_to_render() {
        let fixture = Fixture::new();
        let ctx = fixture.ctx();
        let edged = unit_cell(WORD) | 1;
        let refused = WordSlot::of_shape(ctx, site(0), &holding(edged), Address(1), SLOT);
        assert!(matches!(rendered(&refused), Err(RenderError::Record(ArenaError::Malformed { what: "unit cell edges", word })) if word == edged));
        let absent = WordSlot::of_shape(ctx, site(0), &holding(0), Address(1), SLOT);
        assert!(matches!(rendered(&absent), Err(RenderError::Record(ArenaError::MissingField("_slot")))));
    }

    #[test]
    fn a_list_hands_out_each_item_s_slot_at_its_site() {
        let mut fixture = Fixture::new();
        let cells = ["a", "b"].map(|text| fixture.text(text));
        let list = fixture.arena.run(&cells);
        let items = RecordItems::<TriviaText, Word<'_>>::of_shape(fixture.ctx(), Place::record(Address(1)).into(), Address(1), &holding(list), LIST).expect("a list");
        assert_eq!(items.count(), 2);
        assert_eq!(rendered(&items.item(1).expect("an item")).expect("rendered"), "b");
        assert_eq!(items.item(1).expect("an item").site, site(1));
        assert!(items.item(2).is_none());
    }

    #[test]
    fn a_list_run_past_the_packed_word_boundary_keeps_all_its_items() {
        let mut fixture = Fixture::new();
        let text = fixture.text("x");
        let len = crate::arena::CHUNK_WORDS + 2;
        let list = fixture.arena.run(&vec![text; len as usize]);
        let items = RecordItems::<TriviaText, Word<'_>>::of_shape(fixture.ctx(), Place::record(Address(1)).into(), Address(1), &holding(list), LIST).expect("a list");
        assert_eq!(items.count(), len as usize);
        for index in [0, len / 2, len - 1] {
            let item = items.item(index as usize).expect("an item in the oversized run");
            assert_eq!(rendered(&item).expect("rendered"), "x");
            assert_eq!(item.site, site(index));
        }
        assert_eq!((0..items.count()).filter_map(|index| items.item(index)).count(), len as usize);
        assert!(items.item(len as usize).is_none());
    }

    #[test]
    fn a_list_hands_out_all_its_items_in_time_linear_in_its_length() {
        crate::arena::growth::assert_linear("handing out every item of a list", [4_000, 16_000], |len| {
            let mut fixture = Fixture::new();
            let text = fixture.text("x");
            let list = fixture.arena.run(&vec![text; len as usize]);
            let items = RecordItems::<TriviaText, Word<'_>>::of_shape(fixture.ctx(), Place::record(Address(1)).into(), Address(1), &holding(list), LIST).expect("a list");
            let start = std::time::Instant::now();
            let handed = (0..items.count()).filter_map(|index| items.item(index)).count();
            let took = start.elapsed();
            assert_eq!(handed, len as usize);
            took
        });
    }

    #[test]
    fn a_list_whose_run_the_arena_never_wrote_is_refused_with_its_holder() {
        let fixture = Fixture::new();
        let list = Address::new(3, 0).expect("in range").0 << 2;
        assert!(matches!(RecordItems::<TriviaText, Word<'_>>::of_shape(fixture.ctx(), Place::record(Address(1)).into(), Address(1), &holding(list), LIST), Err(ArenaError::OutOfBounds { .. })));
    }

    #[test]
    fn a_context_answers_the_text_of_the_record_it_reads_and_refuses_one_with_no_bytes() {
        let mut fixture = Fixture::new();
        let entry = fixture.arena.entry("let x = 1;");
        let ctx = fixture.ctx();
        let own = |start, end| ctx.held_by(Holder { at: Address(4), bytes: Some(Bytes { entry, span: crate::types::Span { start, end } }) }).own_text();
        assert_eq!(own(4, 5), Ok(&b"x"[..]));
        assert!(matches!(own(4, 40), Err(ArenaError::Malformed { what: "TextRef slice", .. })));
        assert!(matches!(ctx.own_text(), Err(ArenaError::Malformed { what: "a record with no bytes", .. })));
    }
}
