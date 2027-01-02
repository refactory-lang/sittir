//! Navigation over parsed records alone (`Nodes`): a node's facts from its
//! record or from the slot of its holder that holds it, its children from
//! its record's slots, in the order its render body writes them, and its
//! parent from the listing that met it. No table of the tree's nodes is kept:
//! a node is known to one navigation by the id the navigation gives it when
//! it first meets it, and the ids go with the navigation. The root of the
//! navigation is id 0; an id says nothing of where its node lies among the
//! others.

use std::collections::HashMap;

use super::site::CellSite;
use super::side::{leaf_bytes, position_of, record_bytes, stored_bytes, Bytes, Holder, Known, SideFacts, StoredBytes, TextPlace};
use super::{Address, ArenaError, ArenaRead, BodySlot, Cell, CellShape, CellWord, EdgePart, ListCell, RecordShape, RowFields, SideRecord};
use crate::nodes::{Kid, Kids, Nodes};
use crate::options::Side;
use crate::trivia_table::TriviaSide;
use crate::types::{FieldId, KindId, NodeIndex, Span};

/// Where a node is kept: its own record, for a leaf or a unit its site in
/// its holder, or, for a presence slot's keyword, which has no site, the bit
/// of `holder` that sets it (a flag) or which occurrence, from 0, it is of
/// those the count in `holder`'s word holds (a count). A leaf is a child of
/// its holder's node, its kind and span its `TextRef`'s.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum NodeSite {
    Record(Address),
    Unit(crate::trivia_store::Site<Address>),
    Leaf(crate::trivia_store::Site<Address>),
    Flag { holder: Address, word: u32, bit: u8 },
    Count { holder: Address, word: u32, item: u32 },
}

/// A node's parent as a navigation knows it: not looked up yet, none (a
/// source's root), or the node.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Parent {
    Unknown,
    Root,
    Node(NodeIndex),
}

struct Met {
    site: NodeSite,
    /// Whether `kid`'s place is the bytes a record is, in the navigation's
    /// text: what its own values' bytes are told from (`Walk::holder`). A
    /// record with another text, and a changed root, whose place leaves out
    /// its flanks, says itself what it is.
    in_text: bool,
    kid: Kid,
    parent: Parent,
    kids: Option<Kids>,
    /// Whether a record met with no count has children, once a reader asked.
    children: Option<bool>,
    /// The cell of its holder that names a record, once a listing of the
    /// holder met the record.
    step: Option<CellSite>,
    /// A record's entry in the routes of the batch being written
    /// (`super::batch_routes`), once one passes it.
    entry: Option<u32>,
}

/// What a table knows of a node a navigation met, for the route to it
/// (`super::batch_routes`): where it is kept, its parent where a listing met
/// it under one, and for a record the cell of its holder that names it
/// where the listing took it from that cell, the byte of the navigation's
/// text it starts at where its bytes lie there, and its entry among the routes
/// written.
#[derive(Clone, Copy)]
pub(super) struct MetNode {
    pub site: NodeSite,
    pub parent: Option<NodeIndex>,
    pub step: Option<CellSite>,
    pub offset: Option<u32>,
    pub entry: Option<u32>,
}

#[derive(Default)]
struct Table {
    met: Vec<Met>,
    ids: HashMap<NodeSite, NodeIndex, crate::heap::IndexState>,
    sides: HashMap<Address, usize, crate::heap::IndexState>,
    read: Vec<SideFacts>,
    refused: Option<ArenaError>,
}

/// The nodes the navigations of one call have met under one root record
/// (`RunNodes::holding`), by the ids they gave them: every navigation over
/// the table names a node alike.
#[derive(Default)]
pub struct RunTable(crate::engine::PerCall<Table>);

/// The most records whose side facts a table keeps from one answer to the
/// next: a fixed cap, so what it keeps does not grow with the nodes a call
/// visits. Past it, the table empties before each answer.
pub const SIDES_KEPT: usize = 8;

impl RunTable {
    /// Where the node `index` names is kept; none for an id no navigation
    /// gave.
    #[must_use]
    pub fn site(&self, index: NodeIndex) -> Option<NodeSite> {
        self.0.with(|table| table.met.get(index.0 as usize).map(|met| met.site))
    }

    /// What the table knows of the node `index` names; none for an id no
    /// navigation gave.
    pub(super) fn met(&self, index: NodeIndex) -> Option<MetNode> {
        self.0.with(|table| {
            table.met.get(index.0 as usize).map(|met| MetNode {
                site: met.site,
                parent: match met.parent {
                    Parent::Node(parent) => Some(parent),
                    Parent::Root | Parent::Unknown => None,
                },
                step: met.step,
                offset: met.in_text.then_some(met.kid.start),
                entry: met.entry,
            })
        })
    }

    /// Keeps `entry` as the route entry of the record's node `index` names.
    pub(super) fn keep_entry(&self, index: NodeIndex, entry: u32) {
        self.0.with(|table| {
            if let Some(met) = table.met.get_mut(index.0 as usize) {
                met.entry = Some(entry);
            }
        });
    }

    /// Forgets what the last answer met, so a render's table holds one
    /// answer: the root alone keeps its id, and no other id outlives it. The
    /// side facts it read stay while they are of at most `SIDES_KEPT`
    /// records, and go with the rest past that.
    pub(crate) fn begin_answer(&self) {
        self.0.with(|table| {
            table.met.truncate(1);
            if table.met.capacity() > 64 {
                table.met.shrink_to(1);
            }
            let root = table.met.first_mut().map(|root| {
                root.kids = None;
                root.site
            });
            crate::heap::emptied(&mut table.ids);
            table.ids.extend(root.map(|site| (site, NodeIndex::ROOT)));
            if table.read.len() > SIDES_KEPT {
                crate::heap::emptied(&mut table.sides);
                table.read.clear();
                if table.read.capacity() > 64 {
                    table.read.shrink_to(0);
                }
            }
        });
    }
}

/// Navigation over the parsed records of one text, in `arena`, naming each
/// node by its id in `table`.
#[derive(Clone, Copy)]
pub struct RunNodes<'t> {
    arena: &'t dyn ArenaRead,
    bytes: NamedBytes<'t>,
    table: &'t RunTable,
    shape: super::ReadShape,
}

/// What a slot of a record's render body holds at one of the record's edges.
enum SlotEdge {
    Absent,
    /// A child with a place in the source.
    Content,
    /// A unit, a set flag or a count above 0: its kind, and for a unit its
    /// cell's site.
    Unit(KindId, Option<CellSite>),
}

/// One answer's read of the records, with the table held for it.
struct Walk<'a> {
    arena: &'a dyn ArenaRead,
    bytes: NamedBytes<'a>,
    table: &'a mut Table,
    shape: super::ReadShape,
}

/// A child as its holder's body lists it: a record, with the slot of the
/// cell that names it and the item there, none for an entry of a side; a
/// leaf a cell names, by its site, with its `TextRef`'s kind and its slot's
/// field; or a unit or a presence slot's keyword, by its site and kind. A
/// record and a leaf have their place in the navigation's bytes, none where
/// nothing tells it (`NamedBytes::place`), and a record whether that is the
/// bytes it is (`RecordPlace`).
#[derive(Clone, Copy)]
enum Listed {
    Record { at: Address, cell: Option<(CellShape, u32)>, place: RecordPlace },
    Leaf { site: crate::trivia_store::Site<Address>, kind: KindId, span: Option<Span>, field: Option<FieldId> },
    Unit { site: NodeSite, kind: KindId, alias: Option<KindId>, field: Option<FieldId>, listed: bool },
}

/// What a node is met with: its kind, its bytes, the field its slot gives
/// it, whether it is named, and whether it is an entry of a side, an extra or
/// an `ERROR`, which no slot holds.
#[derive(Clone, Copy)]
struct Shown {
    kind: KindId,
    span: Span,
    field: Option<FieldId>,
    named: bool,
    entry: bool,
}

/// Where a record a listing met lies in the navigation's bytes: nothing tells
/// it; it is those bytes, in the navigation's text; or it stood there and has
/// another text.
#[derive(Clone, Copy)]
enum RecordPlace {
    Unknown,
    InText(Span),
    Stood(Span),
}

impl RecordPlace {
    /// The place `span` of a record, `in_text` where those bytes are its own.
    fn of(span: Option<Span>, in_text: bool) -> Self {
        match span {
            None => RecordPlace::Unknown,
            Some(span) if in_text => RecordPlace::InText(span),
            Some(span) => RecordPlace::Stood(span),
        }
    }

    fn span(self) -> Option<Span> {
        match self {
            RecordPlace::Unknown => None,
            RecordPlace::InText(span) | RecordPlace::Stood(span) => Some(span),
        }
    }

    /// The bytes the record is, where they lie in the navigation's text.
    fn in_text(self) -> Option<Span> {
        match self {
            RecordPlace::InText(span) => Some(span),
            RecordPlace::Unknown | RecordPlace::Stood(_) => None,
        }
    }
}

impl Listed {
    /// The leaf of `kind` at `span` that item `item` of the slot `cell` of
    /// the record at `at` names.
    fn leaf(at: Address, cell: CellShape, item: u32, kind: KindId, span: Option<Span>) -> Self {
        Listed::Leaf { site: crate::trivia_store::Site { holder: at, word: cell.word, item: crate::types::ItemIndex(item) }, kind, span, field: cell.field }
    }

    /// The unit of `kind` that item `item` of the slot `cell` of the record
    /// at `at` is, `named` being the parser's fact for a kind.
    fn unit(at: Address, cell: CellShape, item: u32, kind: KindId, named: fn(KindId) -> bool) -> Self {
        Listed::Unit { site: NodeSite::Unit(crate::trivia_store::Site { holder: at, word: cell.word, item: crate::types::ItemIndex(item) }), kind, alias: None, field: cell.field, listed: (cell.listed)(kind, named) }
    }
}

/// The count a record is met with: none, so a reader that needs whether
/// it has children asks (`Nodes::has_children`).
const UNCOUNTED: u32 = 0;

/// The count a node with no children is met with: itself.
const CHILDLESS: u32 = 1;

fn malformed(what: &'static str, at: Address) -> ArenaError {
    ArenaError::Malformed { what, word: at.0 }
}

/// A slot's node [`slots_into`] visits: where it is kept, the kind its
/// record's header, its cell or its slot holds, its slot's field, and
/// whether it is named: a record or leaf always, a unit, flag or count where
/// its slot shows its kind as named (`CellShape::shows_named`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SlotNode {
    pub site: NodeSite,
    pub kind: KindId,
    pub field: Option<FieldId>,
    pub named: bool,
}

/// One value a slot holds, as the slot decoder reads it: a node, or a text
/// that is no node, borrowed from the arena or from the slot's spelling: a
/// text cell's bytes, or a set text flag's spelling.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SlotHit<'a> {
    Node(SlotNode),
    Text(&'a [u8]),
    Hole,
}

/// Visits the nodes the slots of the record at `at` hold, in its shape's
/// order, from its cells and slot words alone, so a parsed record and a
/// built one are walked alike: each slot as [`slot_into`] reads it. A kind
/// with no record shape holds no slots. Stops at the first visit answering
/// `false`.
///
/// # Errors
///
/// What [`slot_into`] refuses.
pub fn slots_into(arena: &dyn ArenaRead, shape: super::ReadShape, at: Address, visit: &mut dyn FnMut(SlotNode) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
    let Some(held) = HeldSlots::of(arena, shape, Holder { at, bytes: None })? else { return Ok(true) };
    held.each(&mut |value| value.node().map_or(Ok(true), &mut *visit))
}

/// Visits the nodes one slot of the record at `at` holds, `slot` being one
/// of its shape's (`RecordShape::slots` by number, or `order`): a flag or
/// count as the kind its slot holds, a unit, leaf or record as its cell
/// holds it, each item of a list in turn, and no cell naming the record's
/// own node. An absent optional slot and an empty list visit nothing; a kind
/// with no record shape holds no slots. Answers `false` when a visit does.
///
/// # Errors
///
/// `ArenaError::Malformed` for a slot word or cell the shape names that
/// the record lacks, and what reading a cell, list or side record refuses.
pub fn slot_into(arena: &dyn ArenaRead, shape: super::ReadShape, at: Address, slot: BodySlot, visit: &mut dyn FnMut(SlotNode) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
    match HeldSlots::of(arena, shape, Holder { at, bytes: None })? {
        Some(held) => held.visit(slot, visit),
        None => Ok(true),
    }
}

/// Visits each value the slot numbered `number` of the record at `at`
/// holds, in order: each node as [`slot_into`] reads it, and each text a
/// text cell or a set text flag holds. `None` when the slot is unavailable:
/// the record is an opaque token, its spelling alone standing for it
/// (`HeldSlots::opaque`), or its kind has no record shape or no slot
/// numbered `number`. Else whether the walk completed, `false` when a visit
/// stopped it.
///
/// # Errors
///
/// What [`slot_into`] refuses, and what reading a text cell's `TextRef`
/// refuses.
#[cfg(any(test, feature = "read-counts"))]
pub fn slot_values_into<'a>(arena: &'a dyn ArenaRead, shape: super::ReadShape, at: Address, number: crate::types::SlotId, visit: &mut dyn FnMut(SlotHit<'a>) -> Result<bool, ArenaError>) -> Result<Option<bool>, ArenaError> {
    let Some(held) = HeldSlots::of(arena, shape, Holder::of(arena, Holder::NONE, at)?)? else { return Ok(None) };
    let Some(slot) = held.available(number)? else { return Ok(None) };
    held.values(slot, true, &mut |value| visit(value.hit())).map(Some)
}

/// One value of a slot as the walk over it reads it (`HeldSlots::values`):
/// a node the record's cell names, with that cell, its item there and, for
/// a leaf, the address of its `TextRef`; a set flag's or a count's node,
/// with the token its keyword is; a text that is no node; or a hole of a
/// list.
#[derive(Clone, Copy)]
enum Held<'a> {
    Cell { node: SlotNode, cell: CellShape, item: u32, text: Option<Address> },
    Keyword { node: SlotNode, token: KindId },
    Text(&'a [u8]),
    Hole,
}

impl Held<'_> {
    /// The node the value is; none for a text and a hole.
    fn node(self) -> Option<SlotNode> {
        match self {
            Held::Cell { node, .. } | Held::Keyword { node, .. } => Some(node),
            Held::Text(_) | Held::Hole => None,
        }
    }

    /// The child as the listing of `holder`, which holds it, names it (`Listed`): a record by
    /// the cell that names it, a leaf by its site, each with its place in
    /// `bytes`, a unit by its site, and a flag's or count's keyword as its
    /// token shown as the slot's kind; none for a text and a hole.
    fn listed(self, arena: &dyn ArenaRead, bytes: NamedBytes<'_>, holder: Holder) -> Result<Option<Listed>, ArenaError> {
        Ok(Some(match self {
            Held::Cell { node: SlotNode { site: NodeSite::Record(at), .. }, cell, item, .. } => {
                let own = record_bytes(arena, holder, at)?;
                Listed::Record { at, cell: Some((cell, item)), place: RecordPlace::of(bytes.place(arena, at, own)?, bytes.hold_bytes(own)) }
            }
            Held::Cell { node: SlotNode { site: NodeSite::Leaf(site), kind, field, .. }, text: Some(text), .. } => Listed::Leaf { site, kind, span: bytes.place(arena, text, leaf_bytes(arena, holder, text)?)?, field },
            Held::Cell { node: SlotNode { site, kind, field, named }, .. } => Listed::Unit { site, kind, alias: None, field, listed: named },
            Held::Keyword { node: SlotNode { site, kind, field, .. }, token } => Listed::Unit { site, kind: token, alias: (token != kind).then_some(kind), field, listed: false },
            Held::Text(_) | Held::Hole => return Ok(None),
        }))
    }
}

#[cfg(any(test, feature = "read-counts"))]
impl<'a> Held<'a> {
    /// The value as the decoder's test entry visits it (`slot_values_into`).
    fn hit(self) -> SlotHit<'a> {
        match self {
            Held::Cell { node, .. } | Held::Keyword { node, .. } => SlotHit::Node(node),
            Held::Text(text) => SlotHit::Text(text),
            Held::Hole => SlotHit::Hole,
        }
    }
}

/// A record as its slots are read: its shape, its own node's site and its
/// words, read once however many of its slots are visited.
struct HeldSlots<'a> {
    arena: &'a dyn ArenaRead,
    holder: Holder,
    record: RecordShape,
    named: fn(KindId) -> bool,
    own: Option<CellSite>,
    words: &'a [u32],
}

impl<'a> HeldSlots<'a> {
    /// The slots of the record `holder`, whose bytes only a slot's text is
    /// told from: none needs to be known for the nodes alone.
    fn of(arena: &'a dyn ArenaRead, (shape_of, named): super::ReadShape, holder: Holder) -> Result<Option<Self>, ArenaError> {
        let at = holder.at;
        let Some(record) = shape_of(arena.header_kind(at)?) else { return Ok(None) };
        let own = SideFacts::at_site_at(arena, super::side_of(arena, at)?)?;
        let words = arena.words(at, record.words)?;
        Ok(Some(Self { arena, holder, record, named, own, words }))
    }

    /// The slot numbered `number`, when it is available: the record's kind
    /// has a slot at that number and the record is no opaque token.
    fn available(&self, number: crate::types::SlotId) -> Result<Option<BodySlot>, ArenaError> {
        let Some(&slot) = self.record.slots.get(number.index()) else { return Ok(None) };
        Ok((!self.opaque()?).then_some(slot))
    }

    /// Whether the record is a token whose spelling alone stands for it
    /// (`SideRecord::opaque_token`), which only a token interior's can be.
    fn opaque(&self) -> Result<bool, ArenaError> {
        if !self.record.interior() {
            return Ok(false);
        }
        SideFacts::opaque_at(self.arena, super::side_of(self.arena, self.holder.at)?)
    }

    fn visit(&self, slot: BodySlot, visit: &mut dyn FnMut(SlotNode) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        self.values(slot, false, &mut |value| value.node().map_or(Ok(true), &mut *visit))
    }

    /// Visits each node the record's slots hold, in the order its render
    /// body writes them.
    fn each<V: FnMut(Held<'a>) -> Result<bool, ArenaError> + ?Sized>(&self, visit: &mut V) -> Result<bool, ArenaError> {
        for &slot in self.record.order {
            if !self.values(slot, false, visit)? {
                return Ok(false);
            }
        }
        Ok(true)
    }

    /// Visits each value `slot` holds: each node, and where `all` asks for
    /// them each hole of a list and each text a text cell or a set text flag
    /// holds, whose `TextRef` is read only then.
    fn values<V: FnMut(Held<'a>) -> Result<bool, ArenaError> + ?Sized>(&self, slot: BodySlot, all: bool, visit: &mut V) -> Result<bool, ArenaError> {
        let (arena, at) = (self.arena, self.holder.at);
        let word = |word: u32, what: &'static str| self.words.get(word as usize).copied().ok_or(malformed(what, at));
        let token = |tokens: &[KindId]| tokens.first().copied().ok_or(malformed("flag keyword", at));
        match slot {
            BodySlot::TextFlag { word: flag, bit, spelling } => {
                if all && word(flag, "flag word")? >> bit & 1 == 1 {
                    return visit(Held::Text(spelling.as_bytes()));
                }
            }
            BodySlot::Flag { word: flag, bit, kind, tokens, field } => {
                if word(flag, "flag word")? >> bit & 1 == 1 {
                    return visit(Held::Keyword { node: SlotNode { site: NodeSite::Flag { holder: at, word: flag, bit }, kind, field, named: (self.named)(kind) }, token: token(tokens)? });
                }
            }
            BodySlot::Count { word: count, kind, tokens, field } => {
                let held = word(count, "count word")?;
                if held > 0 {
                    let token = token(tokens)?;
                    for item in 0..held {
                        if !visit(Held::Keyword { node: SlotNode { site: NodeSite::Count { holder: at, word: count, item }, kind, field, named: (self.named)(kind) }, token })? {
                            return Ok(false);
                        }
                    }
                }
            }
            BodySlot::Cell(cell) => {
                let cell = *self.record.cells.get(usize::from(cell)).ok_or(malformed("body slot cell", at))?;
                let held = word(cell.word, "cell word")?;
                if !cell.run {
                    if let Some(hit) = self.held_by(cell, 0, Cell::decode(CellWord(held), arena)?, all)? {
                        return visit(hit);
                    }
                } else if held != 0 {
                    for (item, value) in ListCell::of_word(CellWord(held), arena)?.cells(arena)?.enumerate() {
                        let hit = match Cell::decode(value, arena)? {
                            Cell::Absent => all.then_some(Held::Hole),
                            value => self.held_by(cell, item, value, all)?,
                        };
                        if let Some(hit) = hit {
                            if !visit(hit)? {
                                return Ok(false);
                            }
                        }
                    }
                }
            }
        }
        Ok(true)
    }

    fn held_by(&self, cell: CellShape, item: usize, held: Cell, texts: bool) -> Result<Option<Held<'a>>, ArenaError> {
        let item = crate::types::narrow(item);
        let site = crate::trivia_store::Site { holder: self.holder.at, word: cell.word, item: crate::types::ItemIndex(item) };
        let (site, kind, named, text) = match held {
            Cell::Unit { kind } if kind != KindId::BLANK => (NodeSite::Unit(site), kind, cell.shows_named(kind, self.named), None),
            Cell::Leaf { kind, text, .. } if self.own != Some(CellSite { word: cell.word, item }) => (NodeSite::Leaf(site), kind, true, Some(text)),
            Cell::Child { at: child, .. } => (NodeSite::Record(child), self.arena.header_kind(child)?, true, None),
            Cell::Text { text } if texts => return Ok(Some(Held::Text(leaf_bytes(self.arena, self.holder, text)?.text(self.arena)?))),
            _ => return Ok(None),
        };
        Ok(Some(Held::Cell { node: SlotNode { site, kind, field: cell.field, named }, cell, item, text }))
    }
}

impl<'t> RunNodes<'t> {
    /// Navigation of the node the record at `record` was read as and the
    /// nodes under it, its bytes indexing `bytes`, over `table`, which holds
    /// those nodes alone, `shape` laying out
    /// each record and giving its kind field's bits: that node is its
    /// root, with no parent, as a built node is, so nothing above it is
    /// read and it answers whether or not the records above it are still
    /// held.
    ///
    /// # Errors
    ///
    /// What reading the record refuses.
    pub fn holding(arena: &'t dyn ArenaRead, bytes: NamedBytes<'t>, (record, own): (Address, Option<TextPlace>), table: &'t RunTable, shape: super::ReadShape) -> Result<Self, ArenaError> {
        let nodes = Self { arena, bytes, table, shape };
        nodes.answering(|walk| walk.named_record(record, own.into()))?;
        Ok(nodes)
    }

    /// Navigation over `table`, which a navigation of the source rooted
    /// (`holding`).
    #[must_use]
    pub fn over(arena: &'t dyn ArenaRead, bytes: NamedBytes<'t>, table: &'t RunTable, shape: super::ReadShape) -> Self {
        Self { arena, bytes, table, shape }
    }

    fn answering<R>(&self, f: impl FnOnce(&mut Walk<'_>) -> R) -> R {
        self.table.0.with(|table| f(&mut Walk { arena: self.arena, bytes: self.bytes, table, shape: self.shape }))
    }

    /// What a read of the records refused, when one did: the nodes it was
    /// answering for read as leaves.
    #[must_use]
    pub fn refused(&self) -> Option<ArenaError> {
        self.answering(|walk| walk.table.refused.clone())
    }

    /// Where the node `index` names is kept.
    #[must_use]
    pub fn site(&self, index: NodeIndex) -> Option<NodeSite> {
        self.table.site(index)
    }

    /// Where the record at `at` lies in the navigation's bytes, or stood in
    /// the source its live read has (`NamedBytes::place`); none for a record
    /// with a text of its own and no read to ask.
    ///
    /// # Errors
    ///
    /// What reading the record refuses.
    pub fn place_of(&mut self, at: Address) -> Result<Option<Span>, ArenaError> {
        self.answering(|walk| walk.record_place(at))
    }

    /// Where the leaf whose `TextRef` is at `text`, which `holder` holds, lies
    /// in the navigation's bytes, or stood in the source its live read has.
    ///
    /// # Errors
    ///
    /// What reading the `TextRef` refuses.
    pub(super) fn leaf_place(&self, holder: Holder, text: Address) -> Result<Option<Span>, ArenaError> {
        self.bytes.place(self.arena, text, leaf_bytes(self.arena, holder, text)?)
    }

    /// The id of the node whose record is at `at`.
    ///
    /// # Errors
    ///
    /// What reading the record refuses.
    pub fn index_of(&mut self, at: Address) -> Result<NodeIndex, ArenaError> {
        self.answering(|walk| walk.named_record(at, Known::Nothing))
    }

    /// The id of the node kept at `site`, of whose record, its own or a leaf's
    /// holder's, its namer knew `known`; none, with the refusal
    /// noted (`refused`), for a site no record of the arena holds.
    pub fn index_at(&mut self, site: NodeSite, known: Known) -> Option<NodeIndex> {
        self.answering(|walk| {
            let met = match site {
                NodeSite::Record(at) => walk.named_record(at, known),
                NodeSite::Leaf(site) => walk.leaf_index(site, known),
                NodeSite::Unit(crate::trivia_store::Site { holder, .. }) | NodeSite::Flag { holder, .. } | NodeSite::Count { holder, .. } => Err(malformed("a unit's site, which has no place in the source", holder)),
            };
            walk.answer(met.map(Some), None)
        })
    }

    /// Whether the node kept at `site` is a source's root: the one node whose
    /// record holds flanks, the blank space at the source's two ends.
    pub fn is_source_root(&mut self, site: NodeSite) -> bool {
        self.answering(|walk| {
            let root = match site {
                NodeSite::Record(at) => walk.heads_source(at),
                NodeSite::Leaf(_) | NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => Ok(false),
            };
            walk.answer(root, false)
        })
    }

    /// The levels the node at `index` opens net of those it closes, by the
    /// depth members of `kinds`: its record's stamp, or, for a node with no
    /// record, its own kind's.
    ///
    /// # Errors
    ///
    /// What reading its record refuses.
    pub fn depth_move(&mut self, index: NodeIndex, kinds: crate::trivia_table::SurfaceKinds) -> Result<i32, ArenaError> {
        self.answering(|walk| walk.depth_move(index, kinds))
    }
}

/// The bytes the spans of a navigation index: the text of the pool entry at
/// `entry`, a source's or one of a value's own, and, while the read that
/// left the records lives, that read's own side record, whose positions tell
/// where a value with a text of its own stood in the source
/// (`SideRecord::positions`).
#[derive(Clone, Copy)]
pub struct NamedBytes<'t> {
    pub entry: Address,
    pub text: &'t [u8],
    pub read: Option<Address>,
}

impl<'t> NamedBytes<'t> {
    /// The bytes of the entry at `entry`, `read` the live read they were
    /// read by.
    ///
    /// # Errors
    ///
    /// What reading the entry refuses.
    pub fn of(arena: &'t dyn ArenaRead, entry: Address, read: Option<Address>) -> Result<Self, ArenaError> {
        Ok(Self { entry, text: super::source::text(arena, entry)?, read })
    }

    /// Whether these are the bytes the node of the record at `at` is read
    /// in: its slice is of this entry, or the live read left the record.
    ///
    /// # Errors
    ///
    /// What reading the record and the read's spans refuses.
    pub fn hold(self, arena: &dyn ArenaRead, at: Address) -> Result<bool, ArenaError> {
        match self.read {
            Some(read) => super::side::read_holds(arena, read, at),
            None => Ok(record_bytes(arena, Holder::NONE, at)?.entry == self.entry),
        }
    }

    /// Whether `own`, the bytes of a value, are bytes of this entry.
    fn hold_bytes(self, own: Bytes) -> bool {
        own.entry == self.entry
    }

    /// Where the value at `at`, a record or a leaf's `TextRef`, whose own
    /// bytes are `own`, lies in these: its bytes are of this entry, or a
    /// read's positions say where they stood; none for a value with another
    /// text and no read to ask.
    ///
    /// # Errors
    ///
    /// What reading the positions refuses, and `ArenaError::Malformed` for a
    /// value with another text that they do not name.
    pub fn place(self, arena: &dyn ArenaRead, at: Address, own: Bytes) -> Result<Option<Span>, ArenaError> {
        if self.hold_bytes(own) {
            return Ok(Some(own.span));
        }
        self.read.map(|read| position_of(arena, read, at)).transpose()
    }

    /// The bytes `own` of a value `holder` holds, as they lie in these, where
    /// they tell it alone: bytes of this entry, or a text of the value's own
    /// that `holder` starts with, or ends with for `Side::After`. None for a
    /// value with another text that stands elsewhere.
    fn near(self, arena: &dyn ArenaRead, own: Bytes, holder: Span, side: Side) -> Result<Option<Span>, ArenaError> {
        if self.hold_bytes(own) {
            return Ok(Some(own.span));
        }
        let text = own.text(arena)?;
        let len = crate::types::narrow(text.len());
        let there = match side {
            Side::Before => holder.start.checked_add(len).map(|end| Span { start: holder.start, end }),
            Side::After => holder.end.checked_sub(len).map(|start| Span { start, end: holder.end }),
        };
        Ok(there.filter(|there| len > 0 && there.start >= holder.start && there.end <= holder.end && self.text.get(there.range()) == Some(text)))
    }
}

/// The next of `items` from its edge on `side`: its first left for
/// `Side::Before`, its last left for `Side::After`.
pub(super) fn next_from<I: DoubleEndedIterator>(side: Side, items: &mut I) -> Option<I::Item> {
    if side == Side::Before { items.next() } else { items.next_back() }
}

/// What `visit` answers first for what the slots of the record at `at`, of
/// shape `shape`, hold, met from the edge on `side` of its render body: a
/// cell's value with its slot, each item of a list apart, and a set flag or a
/// count with none, by their sites.
pub(super) fn from_edge<T>(arena: &dyn ArenaRead, at: Address, shape: RecordShape, side: Side, mut visit: impl FnMut(CellSite, Option<(CellShape, Cell)>) -> Result<Option<T>, ArenaError>) -> Result<Option<T>, ArenaError> {
    let words = arena.words(at, shape.words)?;
    let word = |word: u32, what: &'static str| words.get(word as usize).copied().ok_or(malformed(what, at));
    let mut parts = shape.order.iter();
    while let Some(part) = next_from(side, &mut parts) {
        let found = match *part {
            BodySlot::TextFlag { .. } => None,
            BodySlot::Flag { word: flag, bit, .. } => if word(flag, "flag word")? >> bit & 1 == 1 { visit(CellSite { word: flag, item: u32::from(bit) }, None)? } else { None },
            BodySlot::Count { word: count, .. } => if word(count, "count word")? > 0 { visit(CellSite { word: count, item: 0 }, None)? } else { None },
            BodySlot::Cell(cell) => {
                let cell = *shape.cells.get(usize::from(cell)).ok_or(malformed("body slot cell", at))?;
                let held = CellWord(word(cell.word, "cell word")?);
                if !cell.run {
                    visit(CellSite { word: cell.word, item: 0 }, Some((cell, Cell::decode(held, arena)?)))?
                } else if held.0 == 0 {
                    None
                } else {
                    let mut items = ListCell::of_word(held, arena)?.cells(arena)?.enumerate();
                    let mut found = None;
                    while let (None, Some((item, value))) = (&found, next_from(side, &mut items)) {
                        found = visit(CellSite { word: cell.word, item: crate::types::narrow(item) }, Some((cell, Cell::decode(value, arena)?)))?;
                    }
                    found
                }
            }
        };
        if found.is_some() {
            return Ok(found);
        }
    }
    Ok(None)
}

impl Walk<'_> {
    fn site(&self, index: NodeIndex) -> Option<NodeSite> {
        self.table.met.get(index.0 as usize).map(|met| met.site)
    }

    /// The id of the node of the record at `at`, named on its own, by who
    /// knew `known` of its bytes: nothing above it is read, nor the record's
    /// bytes again where its namer knew them.
    fn named_record(&mut self, at: Address, known: Known) -> Result<NodeIndex, ArenaError> {
        if let Some(&index) = self.table.ids.get(&NodeSite::Record(at)) {
            return Ok(index);
        }
        let (whole, own) = match known {
            Known::Bytes(_) => Holder::named(self.arena, at, known)?.bytes.map(|bytes| (bytes, bytes)),
            Known::Nothing | Known::Start(_) => Some(self.record_bytes(at, known)?),
        }
        .ok_or(malformed("a record's bytes", at))?;
        let span = self.bytes.place(self.arena, at, own)?.ok_or(malformed("a record's bytes", at))?;
        self.record(at, Parent::Root, None, span, whole == own && self.bytes.hold_bytes(own))
    }

    /// The bytes the record at `at` is, of which its namer knew `known`, from
    /// the side record the table keeps: those a holder of values is, then
    /// those its node is, a changed root's without its flanks.
    fn record_bytes(&mut self, at: Address, known: Known) -> Result<(Bytes, Bytes), ArenaError> {
        let facts = self.side(at)?;
        let (text, changed) = (facts.at, facts.table.is_some());
        if changed {
            return stored_bytes(self.arena, Holder::alone(known), at).map(|StoredBytes { whole, own, .. }| (whole, own));
        }
        let bytes = Holder::of_text(at, text)?.bytes.ok_or(malformed("a record with no bytes", at))?;
        Holder::alone(known).check(self.arena, at, Some(bytes));
        Ok((bytes, bytes))
    }

    /// The record at `at` of the node at `index`, as the holder of its own
    /// values.
    fn holder(&self, index: NodeIndex, at: Address) -> Result<Holder, ArenaError> {
        let met = self.table.met.get(index.0 as usize).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })?;
        self.holder_in(at, met.in_text.then(|| met.kid.span()))
    }

    /// The record at `at` as the holder of its own values: `span` of the
    /// navigation's text, where those are its bytes, else what it says itself.
    fn holder_in(&self, at: Address, span: Option<Span>) -> Result<Holder, ArenaError> {
        let entry = self.bytes.entry;
        Holder::named(self.arena, at, span.map(|span| Bytes { entry, span }).into())
    }

    /// Where the record at `at` lies in the navigation's bytes
    /// (`NamedBytes::place`), its slice as the table keeps it.
    fn record_place(&mut self, at: Address) -> Result<Option<Span>, ArenaError> {
        let (_, own) = self.record_bytes(at, Known::Nothing)?;
        self.bytes.place(self.arena, at, own)
    }

    /// The id of the leaf its holder's cell at `site` names, of whose holder
    /// its namer knew `known`.
    fn leaf_index(&mut self, site: crate::trivia_store::Site<Address>, known: Known) -> Result<NodeIndex, ArenaError> {
        if let Some(&index) = self.table.ids.get(&NodeSite::Leaf(site)) {
            return Ok(index);
        }
        let (shape_of, _) = self.shape;
        let holder = site.holder;
        let shape = shape_of(self.arena.header_kind(holder)?).ok_or(malformed("a leaf's holder shape", holder))?;
        let cell = *shape.cells.iter().find(|cell| cell.word == site.word).ok_or(malformed("a leaf's cell word", holder))?;
        let Some(Cell::Leaf { kind, text, .. }) = super::site::cell_at(self.arena, holder, shape_of, CellSite { word: site.word, item: site.item.0 })? else {
            return Err(malformed("a leaf's site", holder));
        };
        let span = self.bytes.place(self.arena, text, leaf_bytes(self.arena, Holder { at: holder, ..Holder::alone(known) }, text)?)?.ok_or(malformed("a leaf's bytes", text))?;
        Ok(self.meet(NodeSite::Leaf(site), Shown { kind, span, field: cell.field, named: true, entry: false }, CHILDLESS, Parent::Unknown))
    }

    /// Where the table keeps the side record of the record at `at`, its
    /// facts read once.
    fn read(&mut self, at: Address) -> Result<usize, ArenaError> {
        if let Some(&read) = self.table.sides.get(&at) {
            return Ok(read);
        }
        let facts = SideFacts::read(self.arena, super::side_of(self.arena, at)?)?;
        let read = self.table.read.len();
        self.table.read.push(facts);
        self.table.sides.insert(at, read);
        Ok(read)
    }

    /// Whether the record at `at` is a source's root (`is_source_root`).
    fn heads_source(&mut self, at: Address) -> Result<bool, ArenaError> {
        Ok(self.side(at)?.flanks != crate::layout_kinds::Flanks::default())
    }

    /// The facts of the side record of the record at `at`.
    fn side(&mut self, at: Address) -> Result<&SideFacts, ArenaError> {
        let read = self.read(at)?;
        Ok(&self.table.read[read])
    }

    /// Whether the node at `index` has children: its count where it was met
    /// with one, else, for a record, the answer a listing of it gave or, with
    /// none listed, whether its slots hold a node, kept once asked.
    fn has_children(&mut self, index: NodeIndex) -> Result<bool, ArenaError> {
        let met = self.table.met.get(index.0 as usize).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })?;
        if met.kid.count != UNCOUNTED {
            return Ok(met.kid.count > 1);
        }
        if let Some(children) = met.children.or_else(|| met.kids.as_ref().map(|kids| !kids.is_empty())) {
            return Ok(children);
        }
        let NodeSite::Record(at) = met.site else { return Err(ArenaError::Malformed { what: "a node met with no count that has no record", word: index.0 }) };
        let children = match HeldSlots::of(self.arena, self.shape, Holder { at, bytes: None })? {
            Some(held) => !held.each(&mut |_| Ok(false))?,
            None => false,
        };
        self.table.met[index.0 as usize].children = Some(children);
        Ok(children)
    }

    fn meet(&mut self, site: NodeSite, shown: Shown, count: u32, parent: Parent) -> NodeIndex {
        let table = &mut *self.table;
        if let Some(&index) = table.ids.get(&site) {
            let known = &mut table.met[index.0 as usize].parent;
            if *known == Parent::Unknown || (*known == Parent::Root && matches!(parent, Parent::Node(_))) {
                *known = parent;
            }
            return index;
        }
        let index = NodeIndex(crate::types::narrow(table.met.len()));
        let Shown { kind, span, field, named, entry } = shown;
        let kid = Kid { index, start: span.start, end: span.end, count, grammar: kind, display: kind, field, named, extra: entry };
        table.met.push(Met { site, in_text: false, kid, parent, kids: None, children: None, step: None, entry: None });
        table.ids.insert(site, index);
        index
    }

    /// The id of the node whose record is at `at`, over `span` of the
    /// navigation's bytes, `in_text` where those are its own
    /// (`Met::in_text`), met under `parent`: of its
    /// header's kind, named, with the field of `cell`, the slot naming it at
    /// its item there, which stays its step from its holder (`Met::step`). A
    /// record a listing meets by no cell is an entry of a side, and one named
    /// on its own has no field until a listing of its holder meets it.
    fn record(&mut self, at: Address, parent: Parent, cell: Option<(CellShape, u32)>, span: Span, in_text: bool) -> Result<NodeIndex, ArenaError> {
        let kind = self.arena.header_kind(at)?;
        let entry = cell.is_none() && matches!(parent, Parent::Node(_));
        let index = self.meet(NodeSite::Record(at), Shown { kind, span, field: None, named: true, entry }, UNCOUNTED, parent);
        let met = &mut self.table.met[index.0 as usize];
        met.in_text = in_text;
        if let Some((cell, item)) = cell {
            met.kid.field = cell.field;
            met.step = Some(CellSite { word: cell.word, item });
        }
        Ok(index)
    }

    /// Tells `visit` each child of the node whose record is `holder`, as its
    /// slots hold them (`HeldSlots::each`), until it answers false. False
    /// when `visit` ended it.
    fn listed_into(&self, holder: Holder, visit: &mut dyn FnMut(Listed) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        let (arena, bytes) = (self.arena, self.bytes);
        let Some(held) = HeldSlots::of(arena, self.shape, holder)? else { return Ok(true) };
        held.each(&mut |value| value.listed(arena, bytes, holder)?.map_or(Ok(true), &mut *visit))
    }

    /// The first child of the record `of`, whose node's bytes are
    /// `holder`, from its edge on `side` that a cell names, with the cell's
    /// site and the child's bytes (`NamedBytes::near`): no unit, and with
    /// `spelled` none without bytes. A cell at `own` names the record's own
    /// node. A list's items are met from that side, so none past the one
    /// found is read.
    fn placed_edge(&self, of: Holder, own: Option<CellSite>, holder: Span, side: Side, spelled: bool) -> Result<Option<(CellSite, Listed, Option<Span>)>, ArenaError> {
        let (shape_of, _) = self.shape;
        let (arena, bytes, at) = (self.arena, self.bytes, of.at);
        let Some(shape) = shape_of(arena.header_kind(at)?) else { return Ok(None) };
        from_edge(arena, at, shape, side, |site, held| {
            let value = match held {
                Some((_, Cell::Leaf { text, .. })) if own != Some(site) => leaf_bytes(arena, of, text)?,
                Some((_, Cell::Child { at: child, .. })) => record_bytes(arena, of, child)?,
                _ => return Ok(None),
            };
            if spelled && value.span.start == value.span.end {
                return Ok(None);
            }
            let span = bytes.near(arena, value, holder, side)?;
            let listed = match held {
                Some((cell, Cell::Leaf { kind, .. })) => Listed::leaf(at, cell, site.item, kind, span),
                Some((cell, Cell::Child { at: child, .. })) => Listed::Record { at: child, cell: Some((cell, site.item)), place: RecordPlace::of(span, bytes.hold_bytes(value)) },
                _ => return Ok(None),
            };
            Ok(Some((site, listed, span)))
        })
    }

    /// The child at the edge on `side` of the record `of`, whose node's
    /// bytes are `holder`: the one its cells place there, or, where that one
    /// stops short of the edge by more than blank space, the extra or `ERROR`
    /// beside it (`entry_at_edge`).
    fn record_edge(&mut self, of: Holder, holder: Span, side: Side, spelled: bool) -> Result<Option<Listed>, ArenaError> {
        let own = self.side(of.at)?.at_site;
        let placed = self.placed_edge(of, own, holder, side, spelled)?;
        match placed {
            Some((_, listed, Some(span))) if span.at_edge(holder, side) => Ok(Some(listed)),
            Some((_, _, Some(span))) if self.blank_beside(span, holder, side) => Ok(None),
            placed => self.entry_at_edge(of, placed.map(|(site, listed, _)| (site, listed)), holder, side),
        }
    }

    /// Whether nothing but blank space lies between `span` and the edge on
    /// `side` of `holder`, which holds it.
    fn blank_beside(&self, span: Span, holder: Span, side: Side) -> bool {
        let beside = if side == Side::Before { Span { start: holder.start, end: span.start } } else { Span { start: span.end, end: holder.end } };
        self.bytes.text.get(beside.range()).is_some_and(|bytes| bytes.iter().all(u8::is_ascii_whitespace))
    }

    /// The extra or `ERROR` at the edge on `side` of the record `of`,
    /// whose node's bytes are `holder`, past `placed`, the child its cells
    /// place nearest that edge: the entry nearest the edge on a side of a
    /// unit past that child, on the child's own side or that of the item the
    /// child passes it to, or on the record's inner side, where it stands at
    /// the edge.
    fn entry_at_edge(&self, of: Holder, placed: Option<(CellSite, Listed)>, holder: Span, side: Side) -> Result<Option<Listed>, ArenaError> {
        let (arena, at) = (self.arena, of.at);
        let (_, _, rows) = RowFields::of_record(arena, at)?;
        let rows = rows.unwrap_or_default();
        let (far, near) = if side == Side::Before { (TriviaSide::Leading, TriviaSide::Trailing) } else { (TriviaSide::Trailing, TriviaSide::Leading) };
        let (shape_of, _) = self.shape;
        if let Some(shape) = shape_of(arena.header_kind(at)?).filter(|_| !rows.sites.is_empty()) {
            let found = from_edge(arena, at, shape, side, |site, held| {
                let held_on = |on: TriviaSide| self.entry_of_row(rows.at_site(site.word, site.item, on), holder, side);
                if placed.is_some_and(|(placed, _)| placed == site) {
                    return held_on(far).map(Some);
                }
                if !matches!(held, None | Some((_, Cell::Unit { .. }))) {
                    return Ok(None);
                }
                let entry = match held_on(far)? {
                    Some(entry) => Some(entry),
                    None => held_on(near)?,
                };
                Ok(entry.map(Some))
            })?;
            if let Some(Some(entry)) = found {
                return Ok(Some(entry));
            }
        }
        if let Some((_, Listed::Record { at: child, place, .. })) = placed {
            if let Some(entry) = self.entry_beside(self.holder_in(child, place.in_text())?, holder, side, far)? {
                return Ok(Some(entry));
            }
        }
        self.entry_of_row(rows.inner, holder, side)
    }

    /// The entry at the edge on `side` of `holder` that the side `far` of the
    /// record `of` holds, or that of the item it passes the side to: the
    /// child or unit at its own edge there, and so on down.
    fn entry_beside(&self, mut of: Holder, holder: Span, side: Side, far: TriviaSide) -> Result<Option<Listed>, ArenaError> {
        let (shape_of, _) = self.shape;
        let arena = self.arena;
        loop {
            let at = of.at;
            let (_, _, rows) = RowFields::of_record(arena, at)?;
            let rows = rows.unwrap_or_default();
            if let Some(row) = rows.side_row(far).filter(|row| row.0 != 0) {
                return self.entry_of_row(Some(row), holder, side);
            }
            let own = of.bytes.ok_or(malformed("a record's bytes", at))?;
            let within = NamedBytes::of(arena, own.entry, None)?;
            let Some(shape) = shape_of(arena.header_kind(at)?) else { return Ok(None) };
            let passed = from_edge(arena, at, shape, side, |site, held| {
                Ok(match held {
                    Some((_, Cell::Child { at: child, .. })) => {
                        let value = record_bytes(arena, of, child)?;
                        let there = within.near(arena, value, own.span, side)?.is_some_and(|span| span.at_edge(own.span, side));
                        (value.span.start < value.span.end).then_some((site, there.then_some(Holder { at: child, bytes: Some(value) })))
                    }
                    Some((_, Cell::Leaf { .. } | Cell::Unit { .. })) | None => Some((site, None)),
                    Some(_) => None,
                })
            })?;
            match passed {
                Some((_, Some(child))) => of = child,
                Some((site, None)) => return self.entry_of_row(rows.at_site(site.word, site.item, far), holder, side),
                None => return Ok(None),
            }
        }
    }

    /// The entry `row` holds nearest the edge on `side`, its layout members
    /// passed over, where it stands at that edge of `holder`: an extra by its
    /// text, which nothing but an extra spells there, and an `ERROR` by its
    /// slice (`NamedBytes::near`).
    fn entry_of_row(&self, row: Option<CellWord>, holder: Span, side: Side) -> Result<Option<Listed>, ArenaError> {
        let arena = self.arena;
        let Some(row) = row.filter(|row| row.0 != 0) else { return Ok(None) };
        let mut entries = ListCell::of_word(row, arena)?.cells(arena)?;
        while let Some(entry) = next_from(side, &mut entries) {
            if let Cell::Child { at, .. } = Cell::decode(entry, arena)? {
                let own = record_bytes(arena, Holder::NONE, at)?;
                let span = self.bytes.near(arena, own, holder, side)?.filter(|span| span.at_edge(holder, side));
                return Ok(span.map(|span| Listed::Record { at, cell: None, place: RecordPlace::of(Some(span), self.bytes.hold_bytes(own)) }));
            }
        }
        Ok(None)
    }

    /// Tells `visit` each child of the node at `index`, kept at `site`, until
    /// it answers false.
    fn list(&mut self, index: NodeIndex, site: NodeSite, visit: &mut dyn FnMut(Listed) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        match site {
            NodeSite::Record(at) => self.listed_into(self.holder(index, at)?, visit),
            NodeSite::Leaf(_) | NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => Ok(true),
        }
    }

    /// The child `one` of the node at `parent`, a unit, and a value whose
    /// place nothing tells, placed at `after`, the end of the child before
    /// it.
    fn listed_kid(&mut self, parent: NodeIndex, one: Listed, after: u32) -> Result<Kid, ArenaError> {
        let named = self.shape.1;
        let none = Span { start: after, end: after };
        let kid = match one {
            Listed::Record { at, cell, place } => self.record(at, Parent::Node(parent), cell, place.span().unwrap_or(none), place.in_text().is_some())?,
            Listed::Leaf { site, kind, span, field } => self.meet(NodeSite::Leaf(site), Shown { kind, span: span.unwrap_or(none), field, named: true, entry: false }, CHILDLESS, Parent::Node(parent)),
            Listed::Unit { site, kind, alias, field, listed } => {
                let shown = Shown { kind, span: none, field, named: listed || named(alias.unwrap_or(kind)), entry: false };
                let index = self.meet(site, shown, CHILDLESS, Parent::Node(parent));
                self.table.met[index.0 as usize].kid.display = alias.unwrap_or(kind);
                index
            }
        };
        Ok(self.table.met[kid.0 as usize].kid)
    }

    /// Where the child `one` ends, `after` being the end of the child before
    /// it.
    fn listed_end(one: Listed, after: u32) -> u32 {
        match one {
            Listed::Record { place, .. } => place.span().map_or(after, |span| span.end),
            Listed::Leaf { span, .. } => span.map_or(after, |span| span.end),
            Listed::Unit { .. } => after,
        }
    }

    fn kids_of(&mut self, index: NodeIndex) -> Result<Kids, ArenaError> {
        let site = self.site(index).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })?;
        let mut listed = Vec::new();
        self.list(index, site, &mut |one| {
            listed.push(one);
            Ok(true)
        })?;
        let mut at = self.table.met[index.0 as usize].kid.start;
        let mut kids = Vec::with_capacity(listed.len());
        for one in listed {
            let kid = self.listed_kid(index, one, at)?;
            at = kid.end;
            kids.push(kid);
        }
        Ok(kids.into())
    }

    /// Tells `visit` each value the slot numbered `number` of the node at
    /// `index` holds (`HeldSlots::values`), each node as the listing of the
    /// node's children meets it (`kids`); whether the
    /// slot is available: an opaque token's record and a record of a kind
    /// with no slot at `number` hold none. None for a node with no record of
    /// its own and a record of a kind with no shape, whose slots no record
    /// holds.
    fn slot_values<'t>(&mut self, arena: &'t dyn ArenaRead, index: NodeIndex, number: crate::types::SlotId, visit: &mut dyn FnMut(crate::nodes::SlotContent<'t>)) -> Result<Option<bool>, ArenaError> {
        use crate::nodes::SlotContent;
        let Some(NodeSite::Record(at)) = self.site(index) else { return Ok(None) };
        let holder = self.holder(index, at)?;
        let Some(held) = HeldSlots::of(arena, self.shape, holder)? else { return Ok(None) };
        let Some(slot) = held.available(number)? else { return Ok(Some(false)) };
        self.kids(index);
        let mut end = self.table.met[index.0 as usize].kid.start;
        held.values(slot, true, &mut |value| {
            let (kind, unit) = match value {
                Held::Text(text) => {
                    visit(SlotContent::Text(text));
                    return Ok(true);
                }
                Held::Hole => {
                    visit(SlotContent::Hole);
                    return Ok(true);
                }
                Held::Cell { node: SlotNode { site: NodeSite::Unit(_), kind, .. }, .. } => (kind, true),
                Held::Cell { node, .. } => (node.kind, false),
                Held::Keyword { token, .. } => (token, true),
            };
            let Some(one) = value.listed(arena, self.bytes, holder)? else { return Ok(true) };
            let kid = self.listed_kid(index, one, end)?;
            end = kid.end;
            visit(SlotContent::Node { kid, kind, unit });
            Ok(true)
        })
        .map(Some)
    }

    /// The first child of the node at `index` that ends past `byte`, read
    /// without listing its children.
    fn child_past(&mut self, index: NodeIndex, byte: u32) -> Result<Option<Kid>, ArenaError> {
        let site = self.site(index).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })?;
        let mut end = self.table.met[index.0 as usize].kid.start;
        let mut found = None;
        self.list(index, site, &mut |one| {
            let past = Self::listed_end(one, end);
            if past > byte {
                found = Some((one, end));
                return Ok(false);
            }
            end = past;
            Ok(true)
        })?;
        found.map(|(one, at)| self.listed_kid(index, one, at)).transpose()
    }

    /// The kind of the fixed token, unit or list separator the render body
    /// of the record of the node at `index` writes at its edge on `side`: its
    /// first part there that writes anything, and for a unit its cell's site.
    /// None for a node with no record, for a source's root with an
    /// extra or `ERROR` at that edge (the parser leaves one at no other
    /// node's edge), and where that part is a child with a place in the
    /// source.
    fn edge_written(&mut self, holder: &Kid, side: Side, arm: &dyn Fn(KindId) -> Option<KindId>) -> Result<Option<(KindId, Option<CellSite>)>, ArenaError> {
        let (shape_of, _) = self.shape;
        let index = holder.index;
        let Some(NodeSite::Record(at)) = self.site(index) else { return Ok(None) };
        if self.heads_source(at)? && self.edge(holder, side, false).is_some_and(|kid| kid.entry()) {
            return Ok(None);
        }
        let flank = if side == Side::Before { crate::types::Delimiter::LEADING } else { crate::types::Delimiter::TRAILING };
        let kind = self.arena.header_kind(at)?;
        let Some(shape) = shape_of(kind) else { return Ok(None) };
        for part in shape.edges[side as usize] {
            let (edge, guarded) = match *part {
                EdgePart::Token(token) => return Ok(Some((token, None))),
                EdgePart::Slot(slot) => (self.slot_edge(at, shape, slot, None, side)?, None),
                EdgePart::Guarded { slot, token } => (self.slot_edge(at, shape, slot, None, side)?, Some(token)),
                EdgePart::SlotOfKind { slot, kinds } => (self.slot_edge(at, shape, slot, Some(kinds), side)?, None),
                EdgePart::GuardedByKind { slot, kinds, token } => (self.slot_edge(at, shape, slot, Some(kinds), side)?, Some(token)),
                EdgePart::List { cell, separator } => {
                    let edge = self.slot_edge(at, shape, BodySlot::Cell(cell), None, side)?;
                    if !matches!(edge, SlotEdge::Absent) && self.side(at)?.delimiter.is_some_and(|set| set.has(flank)) {
                        let word = shape.cells.get(usize::from(cell)).ok_or(malformed("body slot cell", at))?.word;
                        let held = SideRecord::read_slots(self.arena, super::side_of(self.arena, at)?)?;
                        let stamped = held.slots.iter().find(|slot| slot.word == word).and_then(|slot| slot.separator);
                        return Ok(Some((stamped.or_else(|| arm(kind)).unwrap_or(separator), None)));
                    }
                    (edge, None)
                }
            };
            match (edge, guarded) {
                (SlotEdge::Absent, _) => {}
                (_, Some(token)) => return Ok(Some((token, None))),
                (SlotEdge::Unit(kind, site), None) => return Ok(Some((kind, site))),
                (SlotEdge::Content, None) => return Ok(None),
            }
        }
        Ok(None)
    }

    /// The unit `edge_written` finds at the edge of `holder` on `side`, met
    /// at that edge, no child before it met.
    fn edge_unit(&mut self, holder: &Kid, side: Side) -> Result<Option<Kid>, ArenaError> {
        let Some(NodeSite::Record(at)) = self.site(holder.index) else { return Ok(None) };
        let Some((kind, Some(site))) = self.edge_written(holder, side, &|_| None)? else { return Ok(None) };
        let (shape_of, named) = self.shape;
        let cell = shape_of(self.arena.header_kind(at)?).and_then(|shape| shape.cells.iter().copied().find(|cell| cell.word == site.word)).ok_or(malformed("body slot cell", at))?;
        let edge = if side == Side::Before { holder.start } else { holder.end };
        self.listed_kid(holder.index, Listed::unit(at, cell, site.item, kind, named), edge).map(Some)
    }

    /// What `slot` of the record at `at` holds at its edge on `side`: a
    /// list slot's item there. With `kinds`, a slot whose kind is none of
    /// them is absent, so the walk goes on to the part of the arm its kind
    /// picks.
    fn slot_edge(&mut self, at: Address, shape: RecordShape, slot: BodySlot, kinds: Option<&[KindId]>, side: Side) -> Result<SlotEdge, ArenaError> {
        let picked = |kind: KindId| kinds.is_none_or(|kinds| kinds.contains(&kind));
        let arena = self.arena;
        let words = arena.words(at, shape.words)?;
        let cell = match slot {
            BodySlot::TextFlag { .. } => return Ok(SlotEdge::Absent),
            BodySlot::Flag { word, bit, kind, .. } => {
                let held = *words.get(word as usize).ok_or(malformed("flag word", at))?;
                return Ok(if held >> bit & 1 == 1 && picked(kind) { SlotEdge::Unit(kind, None) } else { SlotEdge::Absent });
            }
            BodySlot::Count { word, kind, .. } => {
                let held = *words.get(word as usize).ok_or(malformed("count word", at))?;
                return Ok(if held > 0 && picked(kind) { SlotEdge::Unit(kind, None) } else { SlotEdge::Absent });
            }
            BodySlot::Cell(cell) => *shape.cells.get(usize::from(cell)).ok_or(malformed("body slot cell", at))?,
        };
        let held = *words.get(cell.word as usize).ok_or(malformed("cell word", at))?;
        let (item, value) = if cell.run {
            let mut items = ListCell::of_word(CellWord(held), arena)?.cells(arena)?.enumerate();
            match next_from(side, &mut items) {
                Some((item, value)) => (item, Cell::decode(value, arena)?),
                None => (0, Cell::Absent),
            }
        } else {
            (0, Cell::decode(CellWord(held), arena)?)
        };
        Ok(match value {
            Cell::Absent | Cell::Unit { kind: KindId::BLANK } => SlotEdge::Absent,
            value if !value.kind().is_some_and(picked) => SlotEdge::Absent,
            Cell::Unit { kind } => SlotEdge::Unit(kind, Some(CellSite { word: cell.word, item: crate::types::narrow(item) })),
            _ => SlotEdge::Content,
        })
    }

    fn parent_of(&mut self, index: NodeIndex) -> Result<Option<NodeIndex>, ArenaError> {
        let met = self.table.met.get(index.0 as usize).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })?;
        let (site, known) = (met.site, met.parent);
        match known {
            Parent::Root => return Ok(None),
            Parent::Node(parent) => return Ok(Some(parent)),
            Parent::Unknown => {}
        }
        match site {
            NodeSite::Leaf(site) => {
                let holder = self.named_record(site.holder, Known::Nothing)?;
                self.table.met[index.0 as usize].parent = Parent::Node(holder);
                Ok(Some(holder))
            }
            NodeSite::Record(_) | NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => {
                self.table.met[index.0 as usize].parent = Parent::Root;
                Ok(None)
            }
        }
    }

    fn depth_move(&mut self, index: NodeIndex, kinds: crate::trivia_table::SurfaceKinds) -> Result<i32, ArenaError> {
        let of = |kind: crate::types::KindId| kinds.depth_of(kind);
        match self.site(index).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })? {
            NodeSite::Record(at) => Ok(self.side(at)?.depth),
            NodeSite::Leaf(_) => Ok(of(self.kid(index).grammar)),
            NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => Ok(0),
        }
    }

    fn answer<T>(&mut self, answered: Result<T, ArenaError>, otherwise: T) -> T {
        answered.unwrap_or_else(|refusal| {
            self.table.refused.get_or_insert(refusal);
            otherwise
        })
    }

    fn kid(&mut self, index: NodeIndex) -> Kid {
        let known = self.table.met.get(index.0 as usize).map(|met| met.kid);
        let unknown = Kid { index, start: 0, end: 0, count: 1, grammar: crate::types::KindId::ERROR, display: crate::types::KindId::ERROR, field: None, named: false, extra: false };
        self.answer(known.ok_or(ArenaError::Malformed { what: "node id", word: index.0 }), unknown)
    }

    fn kids(&mut self, index: NodeIndex) -> Kids {
        if let Some(kids) = self.table.met.get(index.0 as usize).and_then(|met| met.kids.clone()) {
            return kids;
        }
        let kids = self.kids_of(index);
        let kids = self.answer(kids, Kids::from([]));
        if let Some(met) = self.table.met.get_mut(index.0 as usize) {
            met.kids = Some(Kids::clone(&kids));
        }
        kids
    }

    /// The child of `holder` at its edge on `side` (`Nodes::edge`), or, with
    /// `spelled`, the one with bytes there (`Nodes::spelled_edge`).
    fn edge(&mut self, holder: &Kid, side: Side, spelled: bool) -> Option<Kid> {
        let found = self.edge_kid(holder, side, spelled);
        self.answer(found, None)
    }

    fn edge_kid(&mut self, holder: &Kid, side: Side, spelled: bool) -> Result<Option<Kid>, ArenaError> {
        let bytes = holder.span();
        let found = match self.site(holder.index).ok_or(ArenaError::Malformed { what: "node id", word: holder.index.0 })? {
            NodeSite::Record(at) => self.record_edge(self.holder(holder.index, at)?, bytes, side, spelled)?,
            NodeSite::Leaf(_) | NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => None,
        };
        found.map(|one| self.listed_kid(holder.index, one, 0)).transpose()
    }

    fn parent(&mut self, index: NodeIndex) -> Option<NodeIndex> {
        let parent = self.parent_of(index);
        self.answer(parent, None)
    }
}

impl<'t> Nodes<'t> for RunNodes<'t> {
    fn text(&self) -> &'t [u8] {
        self.bytes.text
    }

    fn kid(&mut self, index: NodeIndex) -> Kid {
        self.answering(|walk| walk.kid(index))
    }

    fn kids(&mut self, index: NodeIndex) -> Kids {
        self.answering(|walk| walk.kids(index))
    }

    fn edge(&mut self, holder: &Kid, side: Side) -> Option<Kid> {
        self.answering(|walk| walk.edge(holder, side, false))
    }

    fn spelled_edge(&mut self, holder: &Kid, side: Side) -> Option<Kid> {
        self.answering(|walk| walk.edge(holder, side, true))
    }

    fn edge_token(&mut self, holder: &Kid, side: Side, arm: &dyn Fn(KindId) -> Option<KindId>) -> Option<KindId> {
        self.answering(|walk| {
            let written = walk.edge_written(holder, side, arm);
            walk.answer(written, None).map(|(kind, _)| kind)
        })
    }

    fn edge_unit(&mut self, holder: &Kid, side: Side) -> Option<Kid> {
        self.answering(|walk| {
            let unit = walk.edge_unit(holder, side);
            walk.answer(unit, None)
        })
    }

    fn is_unit(&mut self, index: NodeIndex) -> bool {
        self.answering(|walk| matches!(walk.site(index), Some(NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. })))
    }

    /// The slot decoder's values (`Walk::slot_values`); a refusal, which
    /// `refused` then holds, reads as an unavailable slot.
    fn slot_values(&mut self, at: &Kid, number: crate::types::SlotId, visit: &mut dyn FnMut(crate::nodes::SlotContent<'t>)) -> Option<bool> {
        let arena = self.arena;
        self.answering(|walk| {
            let available = walk.slot_values(arena, at.index, number, visit);
            walk.answer(available, Some(false))
        })
    }

    fn has_children(&mut self, index: NodeIndex) -> bool {
        self.answering(|walk| {
            let children = walk.has_children(index);
            walk.answer(children, false)
        })
    }

    fn child_past(&mut self, index: NodeIndex, byte: u32) -> Option<Kid> {
        self.answering(|walk| {
            let found = walk.child_past(index, byte);
            walk.answer(found, None)
        })
    }

    fn parent(&mut self, index: NodeIndex) -> Option<NodeIndex> {
        self.answering(|walk| walk.parent(index))
    }

    fn holds_error(&mut self, index: NodeIndex) -> bool {
        self.kid(index).error()
    }

    /// A record's side holds its delimiter option; a node with none stores
    /// none.
    fn stored_delimiter(&mut self, at: &Kid) -> Option<Option<crate::types::Delimiter>> {
        self.answering(|walk| {
            let NodeSite::Record(record) = walk.site(at.index)? else { return None };
            let stored = walk.side(record).map(|side| side.delimiter);
            Some(walk.answer(stored, None))
        })
    }

    /// An `ERROR` is its text and names no node under it, so a node's own
    /// `ERROR` is the only one to find, and nothing above it is read.
    fn error_holding(&mut self, index: NodeIndex) -> Option<Kid> {
        let kid = self.kid(index);
        kid.error().then_some(kid)
    }

    fn bound(&mut self) -> Option<u32> {
        None
    }

    fn names(&mut self, index: NodeIndex) -> bool {
        self.site(index).is_some()
    }
}
