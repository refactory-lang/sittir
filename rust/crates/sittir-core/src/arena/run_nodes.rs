//! Navigation over parsed records alone (`Nodes`): a node's facts from its
//! record's side record or its row in its holder's run, its children from
//! that run, in document order, and its parent from the listing that met it.
//! A record's parent word only says whether the record is its source's root:
//! the address in it is not followed. No table of the tree's nodes is kept: a
//! node is known to one navigation by the id the navigation gives it when it
//! first meets it, and the ids go with the navigation. The source's root is
//! id 0; an id says nothing of where its node lies among the others.

use std::collections::HashMap;

use super::site::CellSite;
use super::side::{NodeFacts, RunEntries, RunEntry, SideFacts};
use super::{Address, ArenaError, ArenaRead, BodySlot, Cell, CellShape, CellWord, EdgePart, ListCell, RecordShape, SideRecord};
use crate::nodes::{Kid, Kids, Nodes};
use crate::options::Side;
use crate::types::{FieldId, KindId, NodeIndex, Span};

/// Where a node is kept: its own record, the word its row starts at in the
/// run of the record `holder`, for a leaf or a unit with no row its site in
/// its holder, or, for a presence slot's keyword, which has no site, the bit
/// of `holder` that sets it (a flag) or which occurrence, from 0, it is of
/// those the count in `holder`'s word holds (a count). A leaf with no row
/// is a child of its holder's node, its kind and span its `TextRef`'s.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum NodeSite {
    Record(Address),
    Row { holder: Address, word: u32 },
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
    kid: Kid,
    facts: NodeFacts,
    parent: Parent,
    kids: Option<Kids>,
    /// Whether a record met with no count has children, once a reader asked.
    children: Option<bool>,
    /// The cell of its holder that names a record, once a listing of the
    /// holder met the record by it.
    step: Option<CellSite>,
    /// A record's entry in the routes of the batch being written
    /// (`super::batch_routes`), once one passes it.
    entry: Option<u32>,
}

/// What a table knows of a node a navigation met, for the route to it
/// (`super::batch_routes`): where it is kept, its parent where a listing met
/// it under one, and for a record the cell of its holder that names it
/// where the listing took it from that cell, and its entry among the routes
/// written.
#[derive(Clone, Copy)]
pub(super) struct MetNode {
    pub site: NodeSite,
    pub parent: Option<NodeIndex>,
    pub step: Option<CellSite>,
    pub entry: Option<u32>,
}

#[derive(Default)]
struct Table {
    met: Vec<Met>,
    ids: HashMap<NodeSite, NodeIndex, crate::heap::IndexState>,
    sides: HashMap<Address, usize, crate::heap::IndexState>,
    read: Vec<SideFacts>,
    refused: Option<ArenaError>,
    spans: Option<Vec<std::ops::Range<Address>>>,
    bound: Option<Bound>,
}

/// A place in a read's records: a span of the read's (`read_spans`) and an
/// address in it.
type SpanPlace = (usize, u32);

/// The records under the node kept at `of`, as its read drafted them, in
/// order: from the first to the last on its rightmost path; none for a row
/// that holds no record.
struct Bound {
    of: NodeSite,
    places: Option<(SpanPlace, SpanPlace)>,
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

/// Navigation over the parsed records of one source, in `arena`, naming
/// each node by its id in `table`.
#[derive(Clone, Copy)]
pub struct RunNodes<'t> {
    arena: &'t dyn ArenaRead,
    text: &'t [u8],
    table: &'t RunTable,
    shape: super::ReadShape,
}

/// What a slot of a record's render body holds at one of the record's edges.
enum SlotEdge {
    Absent,
    /// A child the record's run holds.
    Content,
    /// A unit, a set flag or a count above 0: its kind, and for a unit its
    /// cell's site.
    Unit(KindId, Option<CellSite>),
}

/// One answer's read of the records, with the table held for it.
struct Walk<'a> {
    arena: &'a dyn ArenaRead,
    table: &'a mut Table,
    shape: super::ReadShape,
}

/// A child as its holder's body lists it: a record, named by a cell or by
/// its holder's run, with the slot of the cell that names it and the item
/// there where the listing knows them; a row of a run, with the record whose run holds it and
/// the word it starts at there; a leaf a cell names that no row describes,
/// by its site, with its `TextRef`'s kind and span and its slot's field; or
/// a unit or flag with no row, by its site and kind.
#[derive(Clone, Copy)]
enum Listed {
    Record { at: Address, cell: Option<(CellShape, u32)> },
    Row { holder: Address, word: u32, facts: NodeFacts, span: Span, inner: u32 },
    Leaf { site: crate::trivia_store::Site<Address>, kind: KindId, span: Span, field: Option<FieldId> },
    Unit { site: NodeSite, kind: KindId, alias: Option<KindId>, field: Option<FieldId>, listed: bool },
}

/// What a listing of a record's children took from its run: each record,
/// and the site of the cell each row it listed describes, so a cell naming
/// either is not listed again.
#[derive(Default)]
struct Seen {
    records: Vec<Address>,
    sites: Vec<CellSite>,
}

impl Listed {
    /// The child `entry`, starting at word `word` of the run of `holder`.
    fn of_entry(holder: Address, word: u32, entry: RunEntry) -> Self {
        match entry {
            RunEntry::Record { at } => Listed::Record { at, cell: None },
            RunEntry::Row { facts, span, inner, .. } => Listed::Row { holder, word, facts, span, inner },
        }
    }

    /// The leaf of `kind` at `span` that item `item` of the slot `cell` of
    /// the record at `at` names.
    fn leaf(at: Address, cell: CellShape, item: u32, kind: KindId, span: Span) -> Self {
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

/// The count a row is met with: itself alone when it holds no entry
/// (`inner` 0), else more than itself.
const fn row_count(inner: u32) -> u32 {
    if inner == 0 { CHILDLESS } else { CHILDLESS + 1 }
}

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
    let Some(held) = HeldSlots::of(arena, shape, at)? else { return Ok(true) };
    for &slot in held.record.order {
        if !held.visit(slot, visit)? {
            return Ok(false);
        }
    }
    Ok(true)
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
    match HeldSlots::of(arena, shape, at)? {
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
    let Some(held) = HeldSlots::of(arena, shape, at)? else { return Ok(None) };
    let Some(slot) = held.available(number)? else { return Ok(None) };
    held.values(slot, true, &mut |value| visit(value.hit())).map(Some)
}

/// One value of a slot as the walk over it reads it (`HeldSlots::values`):
/// a node the record's cell names, with that cell, its item there and, for
/// a leaf, the address of its `TextRef`; a set flag's or a count's node,
/// with the token its keyword is; or a text that is no node.
#[derive(Clone, Copy)]
enum Held<'a> {
    Cell { node: SlotNode, cell: CellShape, item: u32, text: Option<Address> },
    Keyword { node: SlotNode, token: KindId },
    Text(&'a [u8]),
}

impl<'a> Held<'a> {
    /// The value as the decoder's test entry visits it (`slot_values_into`).
    #[cfg(any(test, feature = "read-counts"))]
    fn hit(self) -> SlotHit<'a> {
        match self {
            Held::Cell { node, .. } | Held::Keyword { node, .. } => SlotHit::Node(node),
            Held::Text(text) => SlotHit::Text(text),
        }
    }

    /// The child as its holder's listing names it (`Listed`): a record by
    /// the cell that names it, a leaf by its site and its `TextRef`'s span,
    /// a unit by its site, and a flag's or count's keyword as its token
    /// shown as the slot's kind; none for a text.
    fn listed(self, arena: &dyn ArenaRead) -> Result<Option<Listed>, ArenaError> {
        Ok(Some(match self {
            Held::Cell { node: SlotNode { site: NodeSite::Record(at), .. }, cell, item, .. } => Listed::Record { at, cell: Some((cell, item)) },
            Held::Cell { node: SlotNode { site: NodeSite::Leaf(site), kind, field, .. }, text: Some(text), .. } => Listed::Leaf { site, kind, span: Walk::leaf_span(arena, text)?, field },
            Held::Cell { node: SlotNode { site, kind, field, named }, .. } => Listed::Unit { site, kind, alias: None, field, listed: named },
            Held::Keyword { node: SlotNode { site, kind, field, .. }, token } => Listed::Unit { site, kind: token, alias: (token != kind).then_some(kind), field, listed: false },
            Held::Text(_) => return Ok(None),
        }))
    }
}

/// A record as its slots are read: its shape, its own node's site and its
/// words, read once however many of its slots are visited.
struct HeldSlots<'a> {
    arena: &'a dyn ArenaRead,
    at: Address,
    record: RecordShape,
    named: fn(KindId) -> bool,
    own: Option<CellSite>,
    words: &'a [u32],
}

impl<'a> HeldSlots<'a> {
    fn of(arena: &'a dyn ArenaRead, (shape_of, named): super::ReadShape, at: Address) -> Result<Option<Self>, ArenaError> {
        let Some(record) = shape_of(arena.header_kind(at)?) else { return Ok(None) };
        let own = SideFacts::at_site_at(arena, super::side_of(arena, at)?)?;
        let words = arena.words(at, record.words)?;
        Ok(Some(Self { arena, at, record, named, own, words }))
    }

    /// The slot numbered `number`, when it is available: the record's kind
    /// has a slot at that number and the record is no opaque token.
    fn available(&self, number: crate::types::SlotId) -> Result<Option<BodySlot>, ArenaError> {
        let Some(&slot) = self.record.slots.get(number.index()) else { return Ok(None) };
        Ok((!self.opaque()?).then_some(slot))
    }

    /// Whether the record is a token whose spelling alone stands for it:
    /// its kind's verbatim cell (`RecordShape::verbatim`) holds a text.
    fn opaque(&self) -> Result<bool, ArenaError> {
        let Some(verbatim) = self.record.verbatim else { return Ok(false) };
        let cell = self.record.cells.get(usize::from(verbatim)).ok_or(malformed("verbatim cell", self.at))?;
        let held = *self.words.get(cell.word as usize).ok_or(malformed("verbatim cell word", self.at))?;
        Ok(held != 0)
    }

    fn visit(&self, slot: BodySlot, visit: &mut dyn FnMut(SlotNode) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        self.values(slot, false, &mut |value| match value {
            Held::Cell { node, .. } | Held::Keyword { node, .. } => visit(node),
            Held::Text(_) => Ok(true),
        })
    }

    /// Visits each value `slot` holds: each node, and where `texts` asks for
    /// them each text a text cell or a set text flag holds, whose `TextRef`
    /// is read only then.
    fn values<V: FnMut(Held<'a>) -> Result<bool, ArenaError> + ?Sized>(&self, slot: BodySlot, texts: bool, visit: &mut V) -> Result<bool, ArenaError> {
        let (arena, at) = (self.arena, self.at);
        let word = |word: u32, what: &'static str| self.words.get(word as usize).copied().ok_or(malformed(what, at));
        let token = |tokens: &[KindId]| tokens.first().copied().ok_or(malformed("flag keyword", at));
        match slot {
            BodySlot::TextFlag { word: flag, bit, spelling } => {
                if texts && word(flag, "flag word")? >> bit & 1 == 1 {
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
                    if let Some(hit) = self.held_by(cell, 0, Cell::decode(CellWord(held), arena)?, texts)? {
                        return visit(hit);
                    }
                } else if held != 0 {
                    for (item, value) in ListCell::of_word(CellWord(held), arena)?.cells(arena)?.enumerate() {
                        if let Some(hit) = self.held_by(cell, item, Cell::decode(value, arena)?, texts)? {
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
        let site = crate::trivia_store::Site { holder: self.at, word: cell.word, item: crate::types::ItemIndex(item) };
        let (site, kind, named, text) = match held {
            Cell::Unit { kind } if kind != KindId::BLANK => (NodeSite::Unit(site), kind, cell.shows_named(kind, self.named), None),
            Cell::Leaf { kind, text, .. } if self.own != Some(CellSite { word: cell.word, item }) => (NodeSite::Leaf(site), kind, true, Some(text)),
            Cell::Child { at: child, .. } => (NodeSite::Record(child), self.arena.header_kind(child)?, true, None),
            Cell::Text { text } if texts => return Ok(Some(Held::Text(self.arena.resolve_text(text)?))),
            _ => return Ok(None),
        };
        Ok(Some(Held::Cell { node: SlotNode { site, kind, field: cell.field, named }, cell, item, text }))
    }

}

impl<'t> RunNodes<'t> {
    /// Navigation of the node the record at `record` was read as and the
    /// nodes under it, its bytes indexing `text`, the source it was read
    /// from, over `table`, which holds those nodes alone, `shape` laying out
    /// each record and giving its kind field's bits: that node is its
    /// root, with no parent, as a built node is, so nothing above it is
    /// read and it answers whether or not the records above it are still
    /// held.
    ///
    /// # Errors
    ///
    /// What reading the record refuses, and `ArenaError::Malformed` for a
    /// record an `ERROR` holds, whose interior no view names
    /// (`SideRecord::held_by_error`).
    pub fn holding(arena: &'t dyn ArenaRead, text: &'t [u8], record: Address, table: &'t RunTable, shape: super::ReadShape) -> Result<Self, ArenaError> {
        let nodes = Self { arena, text, table, shape };
        nodes.answering(|walk| {
            if walk.side(record)?.held_by_error {
                return Err(ArenaError::Malformed { what: "record an ERROR holds", word: record.0 });
            }
            walk.record(record, Parent::Root, None)
        })?;
        Ok(nodes)
    }

    /// Navigation over `table`, which a navigation of the source rooted
    /// (`holding`).
    #[must_use]
    pub fn over(arena: &'t dyn ArenaRead, text: &'t [u8], table: &'t RunTable, shape: super::ReadShape) -> Self {
        Self { arena, text, table, shape }
    }

    fn answering<R>(&self, f: impl FnOnce(&mut Walk<'_>) -> R) -> R {
        self.table.0.with(|table| f(&mut Walk { arena: self.arena, table, shape: self.shape }))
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

    /// The id of the node whose record is at `at`.
    ///
    /// # Errors
    ///
    /// What reading the record refuses.
    pub fn index_of(&mut self, at: Address) -> Result<NodeIndex, ArenaError> {
        self.answering(|walk| walk.record(at, Parent::Root, None))
    }

    /// The id of the node a cell of the record at `holder` names by `row`:
    /// the holder's own node for 1, else the row starting at word `row - 2`
    /// of its run.
    ///
    /// # Errors
    ///
    /// What reading the holder's record refuses, and
    /// `ArenaError::Malformed` for row 0 and for an entry that is no row.
    pub fn row_index(&mut self, holder: Address, row: u32) -> Result<NodeIndex, ArenaError> {
        self.answering(|walk| walk.row_index(holder, row))
    }

    /// The id of the node kept at `site`; none, with the refusal noted
    /// (`refused`), for a site no record of the arena holds.
    pub fn index_at(&mut self, site: NodeSite) -> Option<NodeIndex> {
        self.answering(|walk| {
            let met = match site {
                NodeSite::Record(at) => walk.named_record(at),
                NodeSite::Row { holder, word } => walk.row_index(holder, word + 2),
                NodeSite::Leaf(site) => walk.leaf_index(site),
                NodeSite::Unit(crate::trivia_store::Site { holder, .. }) | NodeSite::Flag { holder, .. } | NodeSite::Count { holder, .. } => Err(malformed("a unit's site, which names no row", holder)),
            };
            walk.answer(met.map(Some), None)
        })
    }

    /// Whether the node kept at `site` is its source's root: a record whose
    /// side record has no parent. A row never is.
    pub fn is_source_root(&mut self, site: NodeSite) -> bool {
        self.answering(|walk| {
            let root = match site {
                NodeSite::Record(at) => walk.side(at).map(|side| side.parent.is_none()),
                NodeSite::Row { .. } | NodeSite::Leaf(_) | NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => Ok(false),
            };
            walk.answer(root, false)
        })
    }

    /// Whether the node at `index` is the one kept at `site`.
    #[must_use]
    pub fn keeps(&self, index: NodeIndex, site: NodeSite) -> bool {
        self.site(index) == Some(site)
    }

    /// Whether the node kept at `site` lies under the node at `index`, read
    /// from that node down: a row by its place in the run, a record by the
    /// bound of the records under the node (`Walk::bound_of`).
    pub fn under(&mut self, index: NodeIndex, site: NodeSite) -> bool {
        self.answering(|walk| {
            let under = walk.under(index, site);
            walk.answer(under, false)
        })
    }

    /// The levels the node at `index` opens net of those it closes, by the
    /// depth members of `kinds`: its record's stamp, or, for a node with no
    /// record, its own kind's, those of the rows inside it and the stamps of
    /// the records there.
    ///
    /// # Errors
    ///
    /// What reading its record or its holder's refuses.
    pub fn depth_move(&mut self, index: NodeIndex, kinds: crate::trivia_table::SurfaceKinds) -> Result<i32, ArenaError> {
        self.answering(|walk| walk.depth_move(index, kinds))
    }

    /// The offsets under the node at `index` where a line starts inside a
    /// token: past a line break within a token's span, and at the end of a
    /// token whose text goes on after its line break
    /// (`NodeFacts::abuts_next`, which a leaf no row describes takes from the
    /// source and the grammar's `table`, and any other token from its
    /// holder's `SideRecord::starts`), when that end lies inside the node.
    ///
    /// # Errors
    ///
    /// `ArenaError` for a record or run that does not read.
    pub fn line_starts(&mut self, index: NodeIndex, source: &[u8], table: &crate::render::WhitespaceTable) -> Result<Vec<u32>, ArenaError> {
        self.answering(|walk| walk.token_lines(index, source, table, None))
    }

    /// The line breaks of `source` that are bytes of a token under the node
    /// at `index`, each by its last byte's offset, sorted and once
    /// (`engine::token_breaks`): the breaks a slice of the node keeps as
    /// they are. `layout` names the kinds whose text ends in layout.
    ///
    /// # Errors
    ///
    /// `ArenaError` for a record or run that does not read.
    pub(crate) fn token_breaks(&mut self, index: NodeIndex, source: &[u8], table: &crate::render::WhitespaceTable, layout: &dyn Fn(KindId) -> bool) -> Result<Vec<u32>, ArenaError> {
        self.answering(|walk| walk.token_lines(index, source, table, Some(layout)))
    }

    /// The entry of the source the record at `at` was read from: the one
    /// its span names.
    ///
    /// # Errors
    ///
    /// What reading the record refuses, and `ArenaError::Malformed` for a
    /// record that holds no span.
    pub fn source_of(arena: &dyn ArenaRead, at: Address) -> Result<Address, ArenaError> {
        Ok(SideFacts::span_at(arena, super::side_of(arena, at)?)?.ok_or(malformed("parsed record span", at))?.entry())
    }

    /// The read's own side record the parsed record at `at` names: the
    /// read's identity, which its errors, sides, replaced ranges and release
    /// are keyed by.
    ///
    /// # Errors
    ///
    /// What reading the record refuses, and `ArenaError::Malformed` for a
    /// record that names no read.
    pub fn read_of(arena: &dyn ArenaRead, at: Address) -> Result<Address, ArenaError> {
        SideFacts::read_at(arena, super::side_of(arena, at)?)?.ok_or(malformed("parsed record read", at))
    }

}

/// The record a node kept at `site` lies in: its own, or its holder.
pub(super) fn holder_of(site: NodeSite) -> Address {
    match site {
        NodeSite::Record(at) | NodeSite::Row { holder: at, .. } | NodeSite::Flag { holder: at, .. } | NodeSite::Count { holder: at, .. } => at,
        NodeSite::Leaf(site) | NodeSite::Unit(site) => site.holder,
    }
}

/// The slot of the cell of the record at `holder` that names the record at
/// `at`, and its item there; none for a holder of a kind with no shape and
/// for a record no cell of it names.
pub(super) fn cell_naming(arena: &dyn ArenaRead, (shape_of, _): super::ReadShape, holder: Address, at: Address) -> Result<Option<(CellShape, u32)>, ArenaError> {
    let Some(shape) = shape_of(arena.header_kind(holder)?) else { return Ok(None) };
    let mut found = None;
    super::cell::parsed_cell_walk(arena, holder, shape, |cell, item, walked| {
        if let Cell::Child { at: child, .. } = walked {
            if child == at {
                found = Some((cell, item));
            }
        }
        Ok(())
    })?;
    Ok(found)
}

/// The next of `items` from its edge on `side`: its first left for
/// `Side::Before`, its last left for `Side::After`.
fn next_from<I: DoubleEndedIterator>(side: Side, items: &mut I) -> Option<I::Item> {
    if side == Side::Before { items.next() } else { items.next_back() }
}

impl<'a> Walk<'a> {
    fn site(&self, index: NodeIndex) -> Option<NodeSite> {
        self.table.met.get(index.0 as usize).map(|met| met.site)
    }


    /// The last record on the rightmost path from the record at `at`.
    fn rightmost(&mut self, mut at: Address) -> Result<Address, ArenaError> {
        loop {
            let mut child = None;
            self.listed_into(at, &mut |one| {
                if let Listed::Record { at: record, .. } = one {
                    child = Some(record);
                }
                Ok(true)
            })?;
            let Some(child) = child else { return Ok(at) };
            at = child;
        }
    }

    /// The first and last record under the node kept at `of`, itself
    /// included for a record: a read drafted every record of a subtree in
    /// turn, from its root to the last on its rightmost path, so these bound
    /// them, and nothing above the node is read.
    fn records_under(&mut self, of: NodeSite) -> Result<Option<(Address, Address)>, ArenaError> {
        match of {
            NodeSite::Record(at) => Ok(Some((at, self.rightmost(at)?))),
            NodeSite::Row { holder, word } => {
                let (_, _, inner, mut entries) = self.row_at(holder, word, "run row")?;
                let end = entries.word() + inner;
                let (mut first, mut last) = (None, None);
                while entries.word() < end {
                    if let RunEntry::Record { at, .. } = entries.next().ok_or(malformed("run row entries", holder))?? {
                        first = first.or(Some(at));
                        last = Some(at);
                    }
                }
                let (Some(first), Some(last)) = (first, last) else { return Ok(None) };
                Ok(Some((first, self.rightmost(last)?)))
            }
            NodeSite::Leaf(_) | NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => Ok(None),
        }
    }

    /// The bound of the records under the node kept at `of`, kept for the
    /// node last asked about, its read's spans kept for the call.
    fn bound_of(&mut self, of: NodeSite) -> Result<Option<(SpanPlace, SpanPlace)>, ArenaError> {
        if let Some(bound) = self.table.bound.as_ref().filter(|bound| bound.of == of) {
            return Ok(bound.places);
        }
        if self.table.spans.is_none() {
            let at = holder_of(of);
            let read = self.side(at)?.read.ok_or(malformed("parsed record read", at))?;
            self.table.spans = Some(super::read_spans(self.arena, read)?);
        }
        let records = self.records_under(of)?;
        let spans = self.table.spans.as_deref().unwrap_or_default();
        let place = |at: Address| spans.iter().position(|span| span.contains(&at)).map(|span| (span, at.0)).ok_or(malformed("parsed record outside its read's spans", at));
        let places = records.map(|(first, last)| Ok::<_, ArenaError>((place(first)?, place(last)?))).transpose()?;
        self.table.bound = Some(Bound { of, places });
        Ok(places)
    }

    /// Whether the node kept at `site` lies under the node at `index`.
    fn under(&mut self, index: NodeIndex, site: NodeSite) -> Result<bool, ArenaError> {
        let of = self.site(index).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })?;
        if let (NodeSite::Row { holder, word }, NodeSite::Row { holder: at, word: row }) = (of, site) {
            if holder == at {
                let (_, _, inner, entries) = self.row_at(holder, word, "run row")?;
                return Ok((entries.word()..entries.word() + inner).contains(&row));
            }
        }
        let held = holder_of(site);
        let Some((first, last)) = self.bound_of(of)? else { return Ok(false) };
        let spans = self.table.spans.as_deref().unwrap_or_default();
        Ok(spans.iter().position(|span| span.contains(&held)).is_some_and(|span| (first..=last).contains(&(span, held.0))))
    }

    /// The id of the node of the record at `at`, named on its own: nothing
    /// above it is read. A record an `ERROR` holds names no node.
    fn named_record(&mut self, at: Address) -> Result<NodeIndex, ArenaError> {
        if self.side(at)?.held_by_error {
            return Err(malformed("record an ERROR holds", at));
        }
        self.record(at, Parent::Root, None)
    }

    fn row_index(&mut self, holder: Address, row: u32) -> Result<NodeIndex, ArenaError> {
        if row == 1 {
            return self.named_record(holder);
        }
        let word = row.checked_sub(2).ok_or(malformed("cell row", holder))?;
        let (facts, span, inner, _) = self.row_at(holder, word, "cell row")?;
        Ok(self.meet(NodeSite::Row { holder, word }, facts, span, row_count(inner), Parent::Unknown))
    }

    /// The id of the leaf its holder's cell at `site` names, which no row
    /// describes.
    fn leaf_index(&mut self, site: crate::trivia_store::Site<Address>) -> Result<NodeIndex, ArenaError> {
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
        let span = Self::leaf_span(self.arena, text)?;
        Ok(self.meet(NodeSite::Leaf(site), Self::leaf_facts(kind, cell.field), span, CHILDLESS, Parent::Unknown))
    }

    /// The byte span the leaf `TextRef` at `text` names.
    fn leaf_span(arena: &dyn ArenaRead, text: Address) -> Result<Span, ArenaError> {
        super::text_span(arena.text_ref_at(text)?).ok_or(malformed("a leaf's span", text))
    }

    /// The facts of a leaf a cell names that no row describes: its
    /// `TextRef`'s kind, its slot's field, named, no extra, `MISSING` or
    /// error, since a record that holds those keeps its rows; and no
    /// `abuts_next`, which only `line_starts` reads, from the source
    /// (`NodeFacts::abuts_next_in`).
    fn leaf_facts(kind: KindId, field: Option<FieldId>) -> NodeFacts {
        NodeFacts { kind, field, alias: None, named: true, extra: false, missing: false, holds_error: false, abuts_next: false }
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

    /// The facts of the side record of the record at `at`.
    fn side(&mut self, at: Address) -> Result<&SideFacts, ArenaError> {
        let read = self.read(at)?;
        Ok(&self.table.read[read])
    }

    /// The entries of the run of the record at `at`, read in place; none
    /// for a record with no run.
    fn run_of(&mut self, at: Address) -> Result<RunEntries<'a>, ArenaError> {
        let read = self.read(at)?;
        self.table.read[read].run.map_or(Ok(RunEntries::default()), |run| run.in_place(self.arena))
    }

    /// The row starting at word `word` of the run of `holder`, and the
    /// entries after it; `what` names a word that starts no row.
    fn row_at(&mut self, holder: Address, word: u32, what: &'static str) -> Result<(NodeFacts, Span, u32, RunEntries<'a>), ArenaError> {
        let mut entries = self.run_of(holder)?.at_word(word).ok_or(malformed(what, holder))?;
        match entries.next().transpose()? {
            Some(RunEntry::Row { facts, span, inner, .. }) => Ok((facts, span, inner, entries)),
            _ => Err(malformed(what, holder)),
        }
    }

    /// Whether the node whose record is at `at` has no children: its run
    /// holds none, and no cell or flag of its record names a unit, a leaf
    /// other than its own node or a record.
    fn childless(&mut self, at: Address) -> Result<bool, ArenaError> {
        let read = self.read(at)?;
        let (run, own) = (self.table.read[read].run, self.table.read[read].at_site);
        Ok(run.is_none() && !self.names_child(at, own)?)
    }

    /// Whether the node at `index` has children: its count where it was met
    /// with one, else, for a record, the answer a listing of it gave or, with
    /// none listed, `childless`'s, kept once asked.
    fn has_children(&mut self, index: NodeIndex) -> Result<bool, ArenaError> {
        let met = self.table.met.get(index.0 as usize).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })?;
        if met.kid.count != UNCOUNTED {
            return Ok(met.kid.count > 1);
        }
        if let Some(children) = met.children.or_else(|| met.kids.as_ref().map(|kids| !kids.is_empty())) {
            return Ok(children);
        }
        let NodeSite::Record(at) = met.site else { return Err(ArenaError::Malformed { what: "a node met with no count that has no record", word: index.0 }) };
        let children = !self.childless(at)?;
        self.table.met[index.0 as usize].children = Some(children);
        Ok(children)
    }

    /// Whether a cell or set flag of the record at `at` names a unit, a leaf
    /// other than the record's own node, the one its cell at `own` names, or
    /// a record, stopping at the first: what makes a record with no run hold
    /// a child, since with no run no unit or leaf keeps a row, and the run
    /// holds no entry of a record a cell names.
    fn names_child(&self, at: Address, own: Option<CellSite>) -> Result<bool, ArenaError> {
        let (shape_of, _) = self.shape;
        let arena = self.arena;
        let Some(shape) = shape_of(arena.header_kind(at)?) else { return Ok(false) };
        let words = arena.words(at, shape.words)?;
        let names_child = |held: Cell, site: CellSite| match held {
            Cell::Unit { kind } => kind != KindId::BLANK,
            Cell::Leaf { .. } => own != Some(site),
            Cell::Child { .. } => true,
            _ => false,
        };
        for part in shape.order {
            let found = match *part {
                BodySlot::TextFlag { .. } => false,
                BodySlot::Flag { word, bit, .. } => words.get(word as usize).ok_or(malformed("flag word", at))? >> bit & 1 == 1,
                BodySlot::Count { word, .. } => *words.get(word as usize).ok_or(malformed("count word", at))? > 0,
                BodySlot::Cell(cell) => {
                    let cell = *shape.cells.get(usize::from(cell)).ok_or(malformed("body slot cell", at))?;
                    let held = *words.get(cell.word as usize).ok_or(malformed("cell word", at))?;
                    if !cell.run {
                        names_child(Cell::decode(CellWord(held), arena)?, CellSite { word: cell.word, item: 0 })
                    } else if held == 0 {
                        false
                    } else {
                        let mut found = false;
                        for (value, item) in ListCell::of_word(CellWord(held), arena)?.cells(arena)?.zip(0..) {
                            if names_child(Cell::decode(value, arena)?, CellSite { word: cell.word, item }) {
                                found = true;
                                break;
                            }
                        }
                        found
                    }
                }
            };
            if found {
                return Ok(true);
            }
        }
        Ok(false)
    }

    fn meet(&mut self, site: NodeSite, facts: NodeFacts, span: Span, count: u32, parent: Parent) -> NodeIndex {
        let table = &mut *self.table;
        if let Some(&index) = table.ids.get(&site) {
            let known = &mut table.met[index.0 as usize].parent;
            if *known == Parent::Unknown || (*known == Parent::Root && matches!(parent, Parent::Node(_))) {
                *known = parent;
            }
            return index;
        }
        let index = NodeIndex(crate::types::narrow(table.met.len()));
        let kid = Kid { index, start: span.start, end: span.end, count, grammar: facts.kind, display: facts.stamped_kind(), field: facts.field, named: facts.named, extra: facts.extra };
        table.met.push(Met { site, kid, facts, parent, kids: None, children: None, step: None, entry: None });
        table.ids.insert(site, index);
        index
    }

    /// The id of the node whose record is at `at`, met under `parent`: its
    /// side record's node facts, or, for a record that keeps none, its
    /// header's kind, named, with the field of `cell`, the
    /// slot naming it at its item there, or else of its holder's cell naming
    /// it, for a record met as a child. A record named on its own has no
    /// field until a listing of its holder meets it. The cell stays its step
    /// from its holder (`Met::step`).
    fn record(&mut self, at: Address, parent: Parent, mut cell: Option<(CellShape, u32)>) -> Result<NodeIndex, ArenaError> {
        let side = self.side(at)?;
        let (stored, span) = (side.node, side.at.and_then(super::text_span).ok_or(malformed("parsed record span", at))?);
        let (facts, listed) = if let Some(facts) = stored {
            (facts, false)
        } else {
            let kind = self.arena.header_kind(at)?;
            let (field, listed) = match (cell, parent) {
                (Some((cell, _)), _) => (cell.field, true),
                (None, Parent::Node(holder)) => {
                    cell = self.naming_cell(holder, at)?;
                    (cell.and_then(|(cell, _)| cell.field), true)
                }
                (None, Parent::Root | Parent::Unknown) => (None, false),
            };
            (NodeFacts { kind, field, alias: None, named: true, extra: false, missing: false, holds_error: false, abuts_next: false }, listed)
        };
        let index = self.meet(NodeSite::Record(at), facts, span, UNCOUNTED, parent);
        let met = &mut self.table.met[index.0 as usize];
        if listed {
            (met.facts.field, met.kid.field) = (facts.field, facts.field);
        }
        met.step = cell.map(|(cell, item)| CellSite { word: cell.word, item }).or(met.step);
        Ok(index)
    }

    /// The slot of the cell of the record holding the node at `holder`, its
    /// own record or its row's holder, that names the record at `at`, and
    /// its item there.
    fn naming_cell(&self, holder: NodeIndex, at: Address) -> Result<Option<(CellShape, u32)>, ArenaError> {
        let Some(site) = self.site(holder) else { return Ok(None) };
        cell_naming(self.arena, self.shape, holder_of(site), at)
    }

    /// The span of the record at `at`, read from its side record alone: the
    /// table keeps no facts of it.
    fn record_span(arena: &dyn ArenaRead, at: Address) -> Result<Span, ArenaError> {
        SideFacts::span_at(arena, super::side_of(arena, at)?)?.and_then(super::text_span).ok_or(malformed("parsed record span", at))
    }

    /// Where the run entry `entry` ends: a row's span's end, a record's.
    fn entry_end(arena: &dyn ArenaRead, entry: RunEntry) -> Result<u32, ArenaError> {
        match entry {
            RunEntry::Record { at } => Ok(Self::record_span(arena, at)?.end),
            RunEntry::Row { span, .. } => Ok(span.end),
        }
    }

    /// Tells `visit` each child of the node whose record is at `at`, in the
    /// order its render body writes them, until it answers false: each cell
    /// brings the run's entries up to the one it names, so trivia keeps its
    /// place, a leaf, unit or set flag with no row comes from its cell, and
    /// the rest of the run follows. False when `visit` ended it.
    fn listed_into(&mut self, at: Address, visit: &mut dyn FnMut(Listed) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        let (shape_of, _) = self.shape;
        let arena = self.arena;
        let mut rest = self.run_of(at)?;
        let mut seen = Seen::default();
        if let Some(shape) = shape_of(arena.header_kind(at)?) {
            let words = arena.words(at, shape.words)?;
            for part in shape.order {
                match *part {
                    BodySlot::TextFlag { .. } => {}
                    BodySlot::Flag { word, bit, kind, tokens, field } => {
                        let held = *words.get(word as usize).ok_or(malformed("flag word", at))?;
                        if held >> bit & 1 == 1 {
                            let token = *tokens.first().ok_or(malformed("flag keyword", at))?;
                            if !visit(Listed::Unit { site: NodeSite::Flag { holder: at, word, bit }, kind: token, alias: (token != kind).then_some(kind), field, listed: false })? {
                                return Ok(false);
                            }
                        }
                    }
                    BodySlot::Count { word, kind, tokens, field } => {
                        let held = *words.get(word as usize).ok_or(malformed("count word", at))?;
                        let token = *tokens.first().ok_or(malformed("count keyword", at))?;
                        for item in 0..held {
                            if !visit(Listed::Unit { site: NodeSite::Count { holder: at, word, item }, kind: token, alias: (token != kind).then_some(kind), field, listed: false })? {
                                return Ok(false);
                            }
                        }
                    }
                    BodySlot::Cell(cell) => {
                        let cell = *shape.cells.get(usize::from(cell)).ok_or(malformed("body slot cell", at))?;
                        let held = *words.get(cell.word as usize).ok_or(malformed("cell word", at))?;
                        if !cell.run {
                            if !self.list_cell(at, cell, 0, Cell::decode(CellWord(held), arena)?, &mut rest, &mut seen, visit)? {
                                return Ok(false);
                            }
                        } else if held != 0 {
                            for (item, value) in ListCell::of_word(CellWord(held), arena)?.cells(arena)?.enumerate() {
                                if !self.list_cell(at, cell, item, Cell::decode(value, arena)?, &mut rest, &mut seen, visit)? {
                                    return Ok(false);
                                }
                            }
                        }
                    }
                }
            }
        }
        Self::list_through(at, u32::MAX, &mut rest, &mut seen, visit)
    }

    /// The child on `side`, first or last, that `listed_into` lists of the
    /// record at `at`, which keeps no run, that is no unit; `own` the site of
    /// the record's own node. With no run, no unit or leaf keeps a row and the
    /// record's children are what its cells name, in its body's order, so its
    /// cells are read from that side, a list's items from its end there, and
    /// the first leaf other than the record's own node, or record, found is
    /// it: finding it reads none of the items past it.
    fn placed_edge(&mut self, at: Address, own: Option<CellSite>, side: Side) -> Result<Option<Listed>, ArenaError> {
        let (shape_of, _) = self.shape;
        let arena = self.arena;
        let Some(shape) = shape_of(arena.header_kind(at)?) else { return Ok(None) };
        let words = arena.words(at, shape.words)?;
        let placed = |cell: CellShape, item: usize, held: Cell| -> Result<Option<Listed>, ArenaError> {
            let item = crate::types::narrow(item);
            Ok(match held {
                Cell::Leaf { kind, text, .. } if own != Some(CellSite { word: cell.word, item }) => Some(Listed::leaf(at, cell, item, kind, Self::leaf_span(arena, text)?)),
                Cell::Child { at: child, .. } => Some(Listed::Record { at: child, cell: Some((cell, item)) }),
                _ => None,
            })
        };
        let mut parts = shape.order.iter();
        while let Some(part) = next_from(side, &mut parts) {
            let BodySlot::Cell(cell) = *part else { continue };
            let cell = *shape.cells.get(usize::from(cell)).ok_or(malformed("body slot cell", at))?;
            let held = *words.get(cell.word as usize).ok_or(malformed("cell word", at))?;
            if !cell.run {
                if let Some(edge) = placed(cell, 0, Cell::decode(CellWord(held), arena)?)? {
                    return Ok(Some(edge));
                }
            } else if held != 0 {
                let mut items = ListCell::of_word(CellWord(held), arena)?.cells(arena)?.enumerate();
                while let Some((item, value)) = next_from(side, &mut items) {
                    if let Some(edge) = placed(cell, item, Cell::decode(value, arena)?)? {
                        return Ok(Some(edge));
                    }
                }
            }
        }
        Ok(None)
    }

    /// Lists what the cell `held`, item `item` of the slot `cell` of the
    /// record at `at`, names: the kept row ahead in its run that describes
    /// the cell, a leaf's or a `MISSING` unit's, through it; a unit that
    /// keeps no row; a leaf no row describes, from its `TextRef`, after the
    /// run's entries that end at or before its start; a child's record, after
    /// those entries too, or its entry there when the run holds one, or the
    /// row ahead that holds it. A leaf or child the run listed already,
    /// `seen`, is not listed again. False when `visit` ended the listing.
    #[allow(clippy::too_many_arguments, reason = "the cell and its record, then the run's rest, what it listed and the visitor")]
    fn list_cell(&mut self, at: Address, cell: CellShape, item: usize, held: Cell, rest: &mut RunEntries<'a>, seen: &mut Seen, visit: &mut dyn FnMut(Listed) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        let item = crate::types::narrow(item);
        match held {
            Cell::Unit { kind } if kind != KindId::BLANK => {
                if let Some(word) = Self::row_ahead(rest, CellSite { word: cell.word, item })? {
                    Self::list_through(at, word, rest, seen, visit)
                } else {
                    visit(Listed::unit(at, cell, item, kind, self.shape.1))
                }
            }
            Cell::Leaf { kind, text, .. } => {
                let site = CellSite { word: cell.word, item };
                if let Some(word) = Self::row_ahead(rest, site)? {
                    return Self::list_through(at, word, rest, seen, visit);
                }
                if seen.sites.contains(&site) || self.side(at)?.at_site == Some(site) {
                    return Ok(true);
                }
                let span = Self::leaf_span(self.arena, text)?;
                if !Self::list_ending_by(self.arena, at, span.start, rest, seen, visit)? {
                    return Ok(false);
                }
                visit(Listed::leaf(at, cell, item, kind, span))
            }
            Cell::Child { at: child, .. } => {
                let arena = self.arena;
                let mut span = None;
                loop {
                    let mut ahead = rest.clone();
                    let word = ahead.word();
                    let Some(entry) = ahead.next().transpose()? else { break };
                    if matches!(entry, RunEntry::Record { at: listed } if listed == child) {
                        return Self::list_through_naming(at, word, rest, seen, Some((child, cell, item)), visit);
                    }
                    let span = match span {
                        Some(span) => span,
                        None => *span.insert(Self::record_span(arena, child)?),
                    };
                    match entry {
                        RunEntry::Row { span: row, inner, .. } if inner > 0 && row.start <= span.start && span.end <= row.end && row.end > span.start => return Self::list_through(at, word, rest, seen, visit),
                        _ if Self::entry_end(arena, entry)? <= span.start => {
                            if !Self::list_through(at, word, rest, seen, visit)? {
                                return Ok(false);
                            }
                        }
                        _ => break,
                    }
                }
                if seen.records.contains(&child) {
                    return Ok(true);
                }
                visit(Listed::Record { at: child, cell: Some((cell, item)) })
            }
            _ => Ok(true),
        }
    }

    /// The word of the run, from where `rest` stands, at which the row
    /// describing the cell at `site` starts; none when no row ahead does.
    /// A record that keeps its run keeps the row of each of its cells
    /// (`OpenRun::leave_named_out`), so where its cells follow the run's
    /// order the row lies just ahead of `rest`, and a listing reads each
    /// entry a bounded number of times; a cell whose row the listing passed
    /// already reads on to the run's end.
    fn row_ahead(rest: &RunEntries<'a>, site: CellSite) -> Result<Option<u32>, ArenaError> {
        let mut ahead = rest.clone();
        loop {
            let word = ahead.word();
            match ahead.next().transpose()? {
                None => return Ok(None),
                Some(RunEntry::Row { site: Some(held), .. }) if held == site => return Ok(Some(word)),
                Some(_) => {}
            }
        }
    }

    /// Lists the entries of the run of `at` from where `rest` stands through
    /// the one starting at word `last`, a row with what lies inside it, each
    /// record it lists and the site each row it lists describes kept in
    /// `seen`; false when `visit` ended the listing.
    fn list_through(at: Address, last: u32, rest: &mut RunEntries<'a>, seen: &mut Seen, visit: &mut dyn FnMut(Listed) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        Self::list_through_naming(at, last, rest, seen, None, visit)
    }

    /// `list_through`, listing the record `named` names with the slot of the
    /// cell that names it and its item there.
    fn list_through_naming(at: Address, last: u32, rest: &mut RunEntries<'a>, seen: &mut Seen, named: Option<(Address, CellShape, u32)>, visit: &mut dyn FnMut(Listed) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        while rest.word() <= last {
            let word = rest.word();
            let Some(found) = rest.next().transpose()? else { break };
            match found {
                RunEntry::Row { inner, site, .. } => {
                    if !rest.pass_words(inner) {
                        return Err(malformed("run row entries", at));
                    }
                    seen.sites.extend(site);
                }
                RunEntry::Record { at: record } => seen.records.push(record),
            }
            let listed = match (Listed::of_entry(at, word, found), named) {
                (Listed::Record { at: record, .. }, Some((child, cell, item))) if record == child => Listed::Record { at: record, cell: Some((cell, item)) },
                (listed, _) => listed,
            };
            if !visit(listed)? {
                return Ok(false);
            }
        }
        Ok(true)
    }

    /// Lists the entries of the run of `at` from where `rest` stands that
    /// end at or before `start`, each with what lies inside it; false when
    /// `visit` ended the listing.
    fn list_ending_by(arena: &dyn ArenaRead, at: Address, start: u32, rest: &mut RunEntries<'a>, seen: &mut Seen, visit: &mut dyn FnMut(Listed) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        loop {
            let mut ahead = rest.clone();
            let word = ahead.word();
            let Some(entry) = ahead.next().transpose()? else { return Ok(true) };
            if Self::entry_end(arena, entry)? > start {
                return Ok(true);
            }
            if !Self::list_through(at, word, rest, seen, visit)? {
                return Ok(false);
            }
        }
    }

    /// Tells `visit` each entry directly inside the row starting at word
    /// `word` of the run of `holder`, until it answers false.
    fn row_into(&mut self, holder: Address, word: u32, visit: &mut dyn FnMut(Listed) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        let (_, _, inner, mut entries) = self.row_at(holder, word, "run row")?;
        let end = entries.word() + inner;
        while entries.word() < end {
            let at = entries.word();
            let found = entries.next().ok_or(malformed("run row entries", holder))??;
            if let RunEntry::Row { inner: nested, .. } = found {
                if !entries.pass_words(nested) {
                    return Err(malformed("run row entries", holder));
                }
            }
            if !visit(Listed::of_entry(holder, at, found))? {
                return Ok(false);
            }
        }
        Ok(true)
    }

    /// Tells `visit` each child of the node kept at `site`, until it answers
    /// false.
    fn list(&mut self, site: NodeSite, visit: &mut dyn FnMut(Listed) -> Result<bool, ArenaError>) -> Result<bool, ArenaError> {
        match site {
            NodeSite::Record(at) => self.listed_into(at, visit),
            NodeSite::Row { holder, word } => self.row_into(holder, word, visit),
            NodeSite::Leaf(_) | NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => Ok(true),
        }
    }

    /// The child `one` of the node at `parent`, a unit placed at `at`, the
    /// end of the child before it.
    fn listed_kid(&mut self, parent: NodeIndex, one: Listed, at: u32) -> Result<Kid, ArenaError> {
        let named = self.shape.1;
        let kid = match one {
            Listed::Record { at, cell } => self.record(at, Parent::Node(parent), cell)?,
            Listed::Row { holder, word, facts, span, inner } => self.meet(NodeSite::Row { holder, word }, facts, span, row_count(inner), Parent::Node(parent)),
            Listed::Leaf { site, kind, span, field } => self.meet(NodeSite::Leaf(site), Self::leaf_facts(kind, field), span, CHILDLESS, Parent::Node(parent)),
            Listed::Unit { site, kind, alias, field, listed } => {
                let facts = NodeFacts { kind, field, alias, named: listed || named(alias.unwrap_or(kind)), extra: false, missing: false, holds_error: false, abuts_next: false };
                self.meet(site, facts, Span { start: at, end: at }, CHILDLESS, Parent::Node(parent))
            }
        };
        Ok(self.table.met[kid.0 as usize].kid)
    }

    /// Where the child `one` ends, `at` being the end of the child before it.
    fn listed_end(arena: &dyn ArenaRead, one: Listed, at: u32) -> Result<u32, ArenaError> {
        match one {
            Listed::Record { at: record, .. } => Ok(Self::record_span(arena, record)?.end),
            Listed::Row { span, .. } | Listed::Leaf { span, .. } => Ok(span.end),
            Listed::Unit { .. } => Ok(at),
        }
    }

    fn kids_of(&mut self, index: NodeIndex) -> Result<Kids, ArenaError> {
        let site = self.site(index).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })?;
        let mut listed = Vec::new();
        self.list(site, &mut |one| {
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
    /// node's children meets it (`kids`), one the listing names by another
    /// site placed where the node before it in the slot ends; whether the
    /// slot is available: an opaque token's record and a record of a kind
    /// with no slot at `number` hold none. None for a node with no record of
    /// its own and a record of a kind with no shape, whose slots no record
    /// holds.
    fn slot_values<'t>(&mut self, arena: &'t dyn ArenaRead, index: NodeIndex, number: crate::types::SlotId, visit: &mut dyn FnMut(crate::nodes::SlotContent<'t>)) -> Result<Option<bool>, ArenaError> {
        use crate::nodes::SlotContent;
        let Some(NodeSite::Record(at)) = self.site(index) else { return Ok(None) };
        let Some(held) = HeldSlots::of(arena, self.shape, at)? else { return Ok(None) };
        let Some(slot) = held.available(number)? else { return Ok(Some(false)) };
        self.kids(index);
        let mut end = self.table.met[index.0 as usize].kid.start;
        held.values(slot, true, &mut |value| {
            let (kind, unit) = match value {
                Held::Text(text) => {
                    visit(SlotContent::Text(text));
                    return Ok(true);
                }
                Held::Cell { node: SlotNode { site: NodeSite::Unit(_), kind, .. }, .. } => (kind, true),
                Held::Cell { node, .. } => (node.kind, false),
                Held::Keyword { token, .. } => (token, true),
            };
            let Some(one) = value.listed(arena)? else { return Ok(true) };
            let kid = self.listed_kid(index, one, end)?;
            end = kid.end;
            visit(SlotContent::Node { kid, kind, unit });
            Ok(true)
        })
        .map(Some)
    }

    /// The child of the node at `index` after (`Side::After`) or before
    /// (`Side::Before`) the node at `index`, read without listing its
    /// parent's children.
    fn sibling(&mut self, index: NodeIndex, side: Side) -> Result<Option<Kid>, ArenaError> {
        let Some(parent) = self.parent_of(index)? else { return Ok(None) };
        let unknown = ArenaError::Malformed { what: "node id", word: index.0 };
        let (target, holder) = (self.site(index).ok_or(unknown.clone())?, self.site(parent).ok_or(unknown)?);
        let arena = self.arena;
        let mut end = self.table.met[parent.0 as usize].kid.start;
        let (mut before, mut found, mut reached) = (None, None, false);
        self.list(holder, &mut |one| {
            if reached {
                found = Some((one, end));
                return Ok(false);
            }
            let site = match one {
                Listed::Record { at, .. } => NodeSite::Record(at),
                Listed::Row { holder, word, .. } => NodeSite::Row { holder, word },
                Listed::Leaf { site, .. } => NodeSite::Leaf(site),
                Listed::Unit { site, .. } => site,
            };
            if site == target {
                reached = true;
                if side == Side::Before {
                    found = before;
                    return Ok(false);
                }
            } else {
                before = Some((one, end));
            }
            end = Self::listed_end(arena, one, end)?;
            Ok(true)
        })?;
        found.map(|(one, at)| self.listed_kid(parent, one, at)).transpose()
    }

    /// The first child of the node at `index` that ends past `byte`, read
    /// without listing its children.
    fn child_past(&mut self, index: NodeIndex, byte: u32) -> Result<Option<Kid>, ArenaError> {
        let site = self.site(index).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })?;
        let arena = self.arena;
        let mut end = self.table.met[index.0 as usize].kid.start;
        let mut found = None;
        self.list(site, &mut |one| {
            let past = Self::listed_end(arena, one, end)?;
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
    /// node's edge), and where that part is a child of its run.
    fn edge_written(&mut self, holder: &Kid, side: Side, arm: &dyn Fn(KindId) -> Option<KindId>) -> Result<Option<(KindId, Option<CellSite>)>, ArenaError> {
        let (shape_of, _) = self.shape;
        let index = holder.index;
        let Some(NodeSite::Record(at)) = self.site(index) else { return Ok(None) };
        if self.side(at)?.parent.is_none() && self.edge(index, side).is_some_and(|kid| kid.entry() && if side == Side::Before { kid.start == holder.start } else { kid.end == holder.end }) {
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
    /// where a listing of its children places it. A record that keeps no run
    /// lists no child after its last unit, so that unit stands at the end of
    /// `placed` (`edge_kid`), as its first does at `holder`'s start; one that
    /// keeps its run is listed up to the unit, as `edge_kid` lists it, no
    /// child before it met, and a unit with a row of its own there, which has
    /// a place, is none.
    fn edge_unit(&mut self, holder: &Kid, side: Side, placed: Option<Kid>) -> Result<Option<Kid>, ArenaError> {
        let Some(NodeSite::Record(at)) = self.site(holder.index) else { return Ok(None) };
        let Some((kind, Some(site))) = self.edge_written(holder, side, &|_| None)? else { return Ok(None) };
        let (shape_of, named) = self.shape;
        let cell = shape_of(self.arena.header_kind(at)?).and_then(|shape| shape.cells.iter().copied().find(|cell| cell.word == site.word)).ok_or(malformed("body slot cell", at))?;
        let unit = Listed::unit(at, cell, site.item, kind, named);
        if self.side(at)?.run.is_none() {
            let start = placed.filter(|_| side == Side::After).map_or(holder.start, |before| before.end);
            return self.listed_kid(holder.index, unit, start).map(Some);
        }
        let arena = self.arena;
        let (mut end, mut found) = (holder.start, None);
        self.listed_into(at, &mut |one| {
            if let (Listed::Unit { site: here, .. }, Listed::Unit { site: wanted, .. }) = (one, unit) {
                if here == wanted {
                    found = Some(end);
                    return Ok(false);
                }
            }
            end = Self::listed_end(arena, one, end)?;
            Ok(true)
        })?;
        found.map(|start| self.listed_kid(holder.index, unit, start)).transpose()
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
            NodeSite::Row { holder, word } => Err(ArenaError::RowParentUnknown { holder, word }),
            NodeSite::Leaf(site) => {
                let holder = self.named_record(site.holder)?;
                self.table.met[index.0 as usize].parent = Parent::Node(holder);
                Ok(Some(holder))
            }
            NodeSite::Record(_) | NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => {
                self.table.met[index.0 as usize].parent = Parent::Root;
                Ok(None)
            }
        }
    }

    /// What the tokens under the node at `index` hold of `source`'s lines:
    /// with no `layout`, the line starts inside them (`line_starts`), an
    /// extra and an `ERROR` a token each; with one, their line breaks
    /// (`token_breaks`), an `ERROR` holding tokens as any node does and
    /// nothing read under a node whose bytes hold no break.
    fn token_lines(&mut self, index: NodeIndex, source: &[u8], table: &crate::render::WhitespaceTable, layout: Option<&dyn Fn(KindId) -> bool>) -> Result<Vec<u32>, ArenaError> {
        let (shape_of, _) = self.shape;
        let arena = self.arena;
        let met = &self.table.met[index.0 as usize];
        let (site, root) = (met.site, met.kid);
        let end = root.end;
        let own_text = |at: Address| -> Result<bool, ArenaError> { Ok(shape_of(arena.header_kind(at)?).is_some_and(|shape| shape.own_text)) };
        let whole = |extra: bool, error: bool| if error { layout.is_none() } else { extra };
        let passed = |span: Span| layout.is_some() && !source.get(span.range()).is_some_and(crate::line_endings::holds_break);
        let mut found = Vec::new();
        let lines = |kind: KindId, extra: bool, span: Span, found: &mut Vec<u32>| {
            if table.is_line_break(source, span, kind) {
                return;
            }
            if let Some(layout) = layout {
                crate::line_endings::breaks_within(source, span, !crate::nodes::shown_as_error(kind) && (extra || layout(kind)), found);
                return;
            }
            let mut from = span.start;
            while let Some(at) = source.get(Span { start: from, end: span.end }.range()).and_then(|text| text.iter().position(|&byte| byte == b'\n')) {
                let line = from + crate::types::narrow(at) + 1;
                if line >= span.end {
                    break;
                }
                found.push(line);
                from = line;
            }
        };
        let goes_on = |abuts: bool, span: Span, found: &mut Vec<u32>| {
            if layout.is_none() && abuts && span.end < end {
                found.push(span.end);
            }
        };
        let mut frames: Vec<(RunEntries<'a>, u32)> = Vec::new();
        let mut records: Vec<Address> = Vec::new();
        let own_children = |at: Address, run: &RunEntries<'a>, own: Option<CellSite>, records: &mut Vec<Address>, found: &mut Vec<u32>| -> Result<(), ArenaError> {
            if layout.is_none() {
                found.extend(SideRecord::starts_at(arena, super::side_of(arena, at)?)?.unwrap_or_default().iter().filter(|&&start| start < end));
            }
            let Some(shape) = shape_of(arena.header_kind(at)?) else { return Ok(()) };
            let mut described = Vec::new();
            for entry in run.clone() {
                if let RunEntry::Row { site: Some(site), .. } = entry? {
                    described.push(site);
                }
            }
            described.sort_unstable();
            super::cell::parsed_cell_walk(arena, at, shape, |cell, item, walked| {
                match walked {
                    Cell::Child { at: child, .. } => records.push(child),
                    Cell::Leaf { kind, text, .. } => {
                        let site = CellSite { word: cell.word, item };
                        if own != Some(site) && described.binary_search(&site).is_err() {
                            let span = Self::leaf_span(arena, text)?;
                            goes_on(layout.is_none() && NodeFacts::abuts_next_in(source, span, kind, table), span, found);
                            lines(kind, false, span, found);
                        }
                    }
                    _ => {}
                }
                Ok(())
            })
        };
        match site {
            NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => {}
            NodeSite::Leaf(_) => lines(root.display, root.extra, root.span(), &mut found),
            NodeSite::Record(at) => {
                let run = self.run_of(at)?;
                if whole(root.extra, root.error()) || (root.error() && run.clone().next().is_none()) || own_text(at)? {
                    lines(root.display, root.extra, root.span(), &mut found);
                } else {
                    let own = self.side(at)?.at_site;
                    own_children(at, &run, own, &mut records, &mut found)?;
                    frames.push((run, u32::MAX));
                }
            }
            NodeSite::Row { holder, word } => {
                let (_, _, inner, entries) = self.row_at(holder, word, "run row")?;
                if whole(root.extra, root.error()) || inner == 0 {
                    lines(root.display, root.extra, root.span(), &mut found);
                } else {
                    let end = entries.word() + inner;
                    frames.push((entries, end));
                }
            }
        }
        loop {
            let Some((entries, end_word)) = frames.last_mut() else {
                let Some(at) = records.pop() else { break };
                let side = SideFacts::read(arena, super::side_of(arena, at)?)?;
                let run = side.run;
                let (abuts, extra, error) = side.node.map_or((false, false, false), |facts| (facts.abuts_next, facts.extra, crate::nodes::shown_as_error(facts.stamped_kind())));
                let span = side.at.and_then(super::text_span).ok_or(malformed("parsed record span", at))?;
                if passed(span) {
                    continue;
                }
                goes_on(abuts, span, &mut found);
                if whole(extra, error) || (error && run.is_none()) || own_text(at)? {
                    lines(arena.header_kind(at)?, extra, span, &mut found);
                } else {
                    let entries = run.map_or(Ok(RunEntries::default()), |run| run.in_place(arena))?;
                    own_children(at, &entries, side.at_site, &mut records, &mut found)?;
                    if run.is_some() {
                        frames.push((entries, u32::MAX));
                    }
                }
                continue;
            };
            if entries.word() >= *end_word {
                frames.pop();
                continue;
            }
            let Some(entry) = entries.next().transpose()? else {
                frames.pop();
                continue;
            };
            match entry {
                RunEntry::Record { at } => records.push(at),
                RunEntry::Row { facts, span, inner, .. } => {
                    goes_on(facts.abuts_next, span, &mut found);
                    let passed = passed(span);
                    if passed || whole(facts.extra, crate::nodes::shown_as_error(facts.stamped_kind())) || inner == 0 {
                        if !passed {
                            lines(facts.stamped_kind(), facts.extra, span, &mut found);
                        }
                        if !entries.pass_words(inner) {
                            return Err(malformed("run row entries", holder_of(site)));
                        }
                    }
                }
            }
        }
        found.sort_unstable();
        found.dedup();
        Ok(found)
    }

    fn depth_move(&mut self, index: NodeIndex, kinds: crate::trivia_table::SurfaceKinds) -> Result<i32, ArenaError> {
        let of = |kind: crate::types::KindId| i32::from(kinds.is_depth_member(kind) && kind == kinds.indent) - i32::from(kinds.is_depth_member(kind) && kind == kinds.dedent);
        match self.site(index).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })? {
            NodeSite::Record(at) => Ok(self.side(at)?.depth),
            NodeSite::Row { holder, word } => {
                let (facts, _, inner, mut entries) = self.row_at(holder, word, "run row")?;
                let end = entries.word() + inner;
                let mut moved = of(facts.kind);
                while entries.word() < end {
                    moved += match entries.next().ok_or(malformed("run row entries", holder))?? {
                        RunEntry::Row { facts, .. } => of(facts.kind),
                        RunEntry::Record { at, .. } => self.side(at)?.depth,
                    };
                }
                Ok(moved)
            }
            NodeSite::Leaf(_) => Ok(self.facts(index).map_or(0, |facts| of(facts.kind))),
            NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => Ok(0),
        }
    }

    fn answer<T>(&mut self, answered: Result<T, ArenaError>, otherwise: T) -> T {
        answered.unwrap_or_else(|refusal| {
            self.table.refused.get_or_insert(refusal);
            otherwise
        })
    }

    fn facts(&self, index: NodeIndex) -> Option<NodeFacts> {
        self.table.met.get(index.0 as usize).map(|met| met.facts)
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

    /// The first or last child of the node at `index` with a place in the
    /// source: a unit its holder's cell or flag names has none.
    fn edge(&mut self, index: NodeIndex, side: Side) -> Option<Kid> {
        let found = self.edge_kid(index, side);
        self.answer(found, None)
    }

    fn edge_kid(&mut self, index: NodeIndex, side: Side) -> Result<Option<Kid>, ArenaError> {
        let found = match self.site(index).ok_or(ArenaError::Malformed { what: "node id", word: index.0 })? {
            NodeSite::Record(at) => {
                let (no_run, own) = self.side(at).map(|facts| (facts.run.is_none(), facts.at_site))?;
                if no_run {
                    self.placed_edge(at, own, side)?
                } else {
                    let mut edge = None;
                    self.listed_into(at, &mut |one| {
                        if matches!(one, Listed::Unit { .. }) {
                            return Ok(true);
                        }
                        edge = Some(one);
                        Ok(side == Side::After)
                    })?;
                    edge
                }
            }
            NodeSite::Row { holder, word } => {
                let mut last = None;
                self.row_into(holder, word, &mut |one| {
                    last = Some(one);
                    Ok(side == Side::After)
                })?;
                last
            }
            NodeSite::Leaf(_) | NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. } => None,
        };
        found.map(|one| self.listed_kid(index, one, 0)).transpose()
    }

    fn parent(&mut self, index: NodeIndex) -> Option<NodeIndex> {
        let parent = self.parent_of(index);
        self.answer(parent, None)
    }

}

impl<'t> Nodes<'t> for RunNodes<'t> {
    fn text(&self) -> &'t [u8] {
        self.text
    }

    fn kid(&mut self, index: NodeIndex) -> Kid {
        self.answering(|walk| walk.kid(index))
    }

    fn kids(&mut self, index: NodeIndex) -> Kids {
        self.answering(|walk| walk.kids(index))
    }

    fn edge(&mut self, index: NodeIndex, side: Side) -> Option<Kid> {
        self.answering(|walk| walk.edge(index, side))
    }

    fn edge_token(&mut self, holder: &Kid, side: Side, arm: &dyn Fn(KindId) -> Option<KindId>) -> Option<KindId> {
        self.answering(|walk| {
            let written = walk.edge_written(holder, side, arm);
            walk.answer(written, None).map(|(kind, _)| kind)
        })
    }

    fn edge_unit(&mut self, holder: &Kid, side: Side, placed: Option<Kid>) -> Option<Kid> {
        self.answering(|walk| {
            let unit = walk.edge_unit(holder, side, placed);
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

    fn next(&mut self, index: NodeIndex) -> Option<Kid> {
        self.answering(|walk| {
            let found = walk.sibling(index, Side::After);
            walk.answer(found, None)
        })
    }

    fn previous(&mut self, index: NodeIndex) -> Option<Kid> {
        self.answering(|walk| {
            let found = walk.sibling(index, Side::Before);
            walk.answer(found, None)
        })
    }

    fn parent(&mut self, index: NodeIndex) -> Option<NodeIndex> {
        self.answering(|walk| walk.parent(index))
    }

    fn missing(&mut self, index: NodeIndex) -> bool {
        self.answering(|walk| walk.facts(index).is_some_and(|facts| facts.missing))
    }

    fn holds_error(&mut self, index: NodeIndex) -> bool {
        self.answering(|walk| walk.facts(index).is_some_and(|facts| facts.holds_error))
    }

    /// A record's side holds its delimiter option; a row stores none, so a
    /// list read as one resolves it from its children.
    fn stored_delimiter(&mut self, at: &Kid) -> Option<Option<crate::types::Delimiter>> {
        self.answering(|walk| {
            let NodeSite::Record(record) = walk.site(at.index)? else { return None };
            let stored = walk.side(record).map(|side| side.delimiter);
            Some(walk.answer(stored, None))
        })
    }

    /// A record an `ERROR` holds names no node (`SideRecord::held_by_error`),
    /// so a node's own `ERROR` is the only one to find, and nothing above it
    /// is read.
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
