//! Direct hydration: a parsed node's record written from its tree as the
//! node's routing walk reaches each child, with no native node made first.
//! The derive writes each node type's walk (`HydrateNode`) beside its typed
//! read, through the same router; a slot's cells come from its stamps alone.
//!
//! A child with a record of its own is held by its record's address, its
//! record published as its own walk ends. A leaf, a unit and a captured
//! string have no record and are held whole. An extra no cell names: the walk that meets it among its node's
//! children writes it whole, and the side it is placed on holds the record.
//! A walk writes only the nodes its holder's cell names and those extras, and
//! a holder's walk is the one walk that does, so a record has one holder.
//!
//! A record is written in place: its walk reserves its words in one chunk
//! when it starts, and writes each cell there as its slot closes. A list's
//! run is reserved when its slot closes, its length known then; a side
//! record is written when its record's walk ends. What a refused walk wrote before
//! it was refused stays written.

use super::site::CellSite;
use super::{Address, ArenaError, CellShape, CellWord, ListCell, NodeSite, RecordSpace, SideRecord, TextRef};
use crate::nodes::Kid;
use crate::read::{Elided, ReadCtx, ReadError, ReadNode, ReadSlot, SlotSite};
use crate::record::{Stored, HEADER_WORDS};
use crate::slot::SlotValue;
use crate::types::{KindId, NodeIndex, Span};
use crate::NonEmptyVec;
use crate::tree_sitter::TreeCursor;

/// What a refused hydration names: the read's refusal, or the arena's.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HydrateError {
    Read(ReadError),
    Arena(ArenaError),
}

impl From<ReadError> for HydrateError {
    fn from(error: ReadError) -> Self {
        Self::Read(error)
    }
}

impl From<ArenaError> for HydrateError {
    fn from(error: ArenaError) -> Self {
        Self::Arena(error)
    }
}

impl HydrateError {
    /// The refusal in words, naming kinds by `kind_name`.
    #[must_use]
    pub fn describe(&self, kind_name: &dyn Fn(KindId) -> &'static str) -> String {
        match self {
            Self::Read(error) => error.describe(kind_name),
            Self::Arena(error) => error.to_string(),
        }
    }
}

/// What a parsed child is held as in its holder's record.
#[derive(Debug, Clone, Copy)]
pub enum Hydrated {
    /// A leaf: its stored kind, the node it was read at and its byte span.
    Leaf { kind: KindId, node: NodeIndex, span: Span },
    /// A node whose record its walk published: its stored kind and record.
    Record { kind: KindId, at: Address },
    /// A unit and the node it was read at; the blank arm has none.
    Unit { kind: KindId, node: Option<NodeIndex> },
    /// A captured string.
    Text { span: Span },
}

impl Hydrated {
    /// The blank arm.
    pub const BLANK: Hydrated = Hydrated::Unit { kind: KindId::BLANK, node: None };
}

/// A record its walk writes in place: where its words are, reserved when
/// the walk started, and how many; and, for an extra's record and one inside
/// an extra, the extra's own text, which its bytes and its texts are slices
/// of, and whether the record is that extra's, which holds the text.
#[derive(Debug, Clone, Copy)]
pub struct Draft {
    at: Address,
    words: u32,
    own: Option<OwnText>,
    extra: bool,
}

/// The text an extra has of its own: the whole of its pool entry, `text` its
/// slice as the extra's side record holds it, and where that starts in the
/// source.
#[derive(Debug, Clone, Copy)]
struct OwnText {
    text: TextRef,
    start: u32,
}

impl OwnText {
    /// The bytes `span` of the source as bytes of this text.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for bytes that start before it.
    fn within(self, span: Span) -> Result<Span, ArenaError> {
        let start = span.start.checked_sub(self.start).ok_or(ArenaError::Malformed { what: "a text in an extra", word: span.start })?;
        Ok(Span { start, end: start + (span.end - span.start) })
    }
}

impl Draft {
    /// Where word `word` of the record lies.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a word past the record's.
    fn place(self, word: u32) -> Result<Address, ArenaError> {
        let malformed = ArenaError::Malformed { what: "cell word", word };
        if word >= self.words {
            return Err(malformed);
        }
        self.at.offset(word).ok_or(malformed)
    }
}

/// The walk of the extra a walk meets with the cursor on it (`kid`), as the
/// walk's reader reads it: whether it entered the extra, meeting every node
/// under it.
type ExtraWalk = fn(&mut TreeCursor<'_>, &mut ReadCtx<'_>, &mut Hydration<'_>, &Kid) -> Result<bool, HydrateError>;

/// Where a hydration writes: the tree's arena, and how its walks read the
/// extras they meet (`Hydration::extra`).
pub struct Hydration<'a> {
    tree: &'a mut dyn HydrateInto,
    extras: Option<ExtraWalk>,
    /// The walks open, outermost first, each with its record's children as
    /// it has met them, and past them the ones that ended, kept in place for
    /// their vectors' room (`OpenWalk::reset`).
    walks: Vec<OpenWalk>,
    /// How many of `walks` are open.
    open: usize,
    /// The most of `walks` open at once in this read: the ones past them are
    /// as the room kept them (`HydrationRoom::keep`).
    opened: usize,
    /// The node the last `meet` met.
    met: Option<Kid>,
    /// The node the walk about to draft a record stands on
    /// (`Hydration::node`).
    entering: Option<Kid>,
    /// The read's own side record, which each record's side record names.
    read: Option<Address>,
    /// The grammar's depth members, when the walk stamps each record's
    /// depth move.
    kinds: Option<crate::trivia_table::SurfaceKinds>,
    /// How the read stamps a coordinate's kind (`ReadCtx::decided_kind`), where the
    /// records outlive their tree and each keeps its coordinate's.
    stamp: Option<Stamp>,
    /// Each extra a walk met, on the side of the node it is placed on
    /// (`OpenWalk::placed`), in document order within a record.
    placed: Vec<Placed>,
    /// The source the walk reads.
    text: &'a [u8],
    /// Where each list item with no record that the source sets apart from
    /// the item after it with a blank line is kept, with the blank line's
    /// kind (`Hydration::set_apart`).
    apart: Vec<(NodeSite, crate::layout_kinds::LayoutKinds)>,
    /// Whether the walk places extras and `ERROR`s and passes a list's edge
    /// extras to its item: where the grammar has trivia that isn't
    /// whitespace (`SurfaceKinds::named_extras`) or the tree holds an
    /// `ERROR`.
    places: bool,
    /// Where each value with a text of its own stood in the source
    /// (`SideRecord::positions`), in the order the walk wrote them.
    positions: Vec<(Address, Span)>,
    /// The options the read resolves by, whose kind flags say which comments
    /// keep their text (`options::KindFlags::KEEPS_TEXT`).
    options: Option<&'a crate::options::ResolvedOptions>,
    /// The source's tokens as the walk meets them, which its end reads the
    /// facts of the source's bytes from.
    tokens: Option<crate::byte_facts::Tokens<'a>>,
}

/// An extra or an `ERROR` placed on a side of a node: where the node is
/// kept, the side, the entry's record, the record's kind and bytes, where
/// the bytes start against the token before them, and the gap between them
/// and the token after them (`trivia_table::line_breaks_beside`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Placed {
    pub site: NodeSite,
    pub side: crate::trivia_table::TriviaSide,
    pub extra: Address,
    pub kind: KindId,
    pub span: Span,
    pub before: crate::trivia_table::Before,
    pub after: Option<crate::layout_kinds::LayoutKinds>,
}

/// What an entry's node is kept as: the record its own walk wrote, or, for a
/// node with none, how many of the entries after it lie inside it.
#[derive(Debug, Clone, Copy)]
enum Kept {
    Record(Address),
    Node { inner: u32 },
}

/// A node a walk met under its record's, `kid` with the kind a read stamps it
/// in place of the one the parser shows it as.
#[derive(Debug, Clone, Copy)]
struct Entry {
    kid: Kid,
    kept: Kept,
    /// Whether its holder keeps the node as a fixed token or a presence
    /// slot's keyword (`Route::keeps_as_fixed_token_or_presence`), which has
    /// no cell of its own.
    fixed_token_or_presence: bool,
    /// How the presence slot whose keyword the node is is kept: a flag's
    /// keyword holds the flag's sides, kept by its site; a count slot's
    /// holds none.
    presence: Option<crate::read::Presence>,
    /// Whether the record keeps the node: not a separator, a fixed token or
    /// a presence slot's keyword, nor what lies inside one of those or inside
    /// a unit.
    held: bool,
    /// Where the record keeps the node it holds in a leaf or unit cell
    /// (`Hydration::describe`).
    site: Option<NodeSite>,
}

impl Entry {
    /// The kind of the node an entry of a side keeps, for an extra or an
    /// `ERROR`, whose node no slot reads and no side is placed on.
    fn aside(&self) -> Option<KindId> {
        self.kid.entry().then_some(self.kid.display)
    }

    /// How many of the entries after it lie inside it.
    fn inner(&self) -> usize {
        match self.kept {
            Kept::Node { inner } => inner as usize,
            Kept::Record(_) => 0,
        }
    }

    /// The word and bit of the flag whose keyword the node is, which keeps
    /// the flag's sides by its site.
    fn flag(&self) -> Option<(u32, u8)> {
        match self.presence? {
            crate::read::Presence::Flag { word, bit } => Some((word, bit)),
            crate::read::Presence::Count => None,
        }
    }

    /// Whether the node is one child of its holder's whatever lies inside it:
    /// a leaf or a unit a cell holds, or a flag's keyword.
    fn whole(&self) -> bool {
        self.site.is_some() || self.flag().is_some()
    }
}

/// The kind a node with a grammar id and a display id stamps
/// (`EngineGrammar::decided_kind`).
type Stamp = fn(KindId, KindId) -> KindId;

/// Where the nodes an extra leading a node and one trailing it are placed on
/// are kept.
type Edges = (NodeSite, NodeSite);

/// What a hydration writes into: the space its records take.
pub trait HydrateInto: RecordSpace {
    /// The addresses the records written so far lie in, one range for each
    /// run of chunks written in turn.
    fn spans(&self) -> Vec<std::ops::Range<Address>>;

    /// One more side record written names the read's own side record, and
    /// holds a count of it.
    fn names_read(&mut self);

    /// The read's positions (`SideRecord::positions`), which its end writes
    /// beside its spans.
    fn keep_positions(&mut self, positions: Vec<(Address, Span)>);

    /// The facts of the source's bytes, which its end keeps with the
    /// source's entry.
    fn keep_facts(&mut self, facts: crate::byte_facts::ByteFacts);

    /// The record at `at`, which lay inside a unit or was placed on no
    /// side, is named by nothing.
    fn leaves_unwritten(&mut self, at: Address);

    /// The facts of the text of the pool entry at `entry`, an extra's own.
    fn keep_own_facts(&mut self, entry: Address, facts: crate::byte_facts::ByteFacts);

    /// The read's `TextRef` of `kind` naming the bytes `span` of the pool
    /// entry at `entry`, an extra's own, or, with none, of its source.
    ///
    /// # Errors
    ///
    /// What writing the `TextRef` refuses.
    fn text_ref(&mut self, kind: KindId, entry: Option<Address>, span: Span) -> Result<Address, ArenaError>;

    /// The text `text` a record has of its own, an extra's or an opaque
    /// token's, which its side record holds.
    ///
    /// # Errors
    ///
    /// What interning the text refuses.
    fn kept_text(&mut self, text: &[u8]) -> Result<TextRef, ArenaError>;

    /// The layout of a record of `kind`, none for a kind with no record
    /// shape.
    fn shape(&self, kind: KindId) -> Option<super::RecordShape>;

    /// The span `span` of a parsed record, a slice of the blank kind of the
    /// pool entry at `entry`, an extra's own, or, with none, of its
    /// source's, which its side record holds: one more hold of that entry.
    ///
    /// # Errors
    ///
    /// What `ParsedWriter::slice` and `ParsedWriter::holds_text` refuse.
    fn span(&mut self, entry: Option<Address>, span: Span) -> Result<TextRef, ArenaError>;
}

impl HydrateInto for super::ParsedWriter<'_> {
    fn spans(&self) -> Vec<std::ops::Range<Address>> {
        super::ParsedWriter::spans(self)
    }

    fn names_read(&mut self) {
        super::ParsedWriter::names_read(self);
    }

    fn keep_positions(&mut self, positions: Vec<(Address, Span)>) {
        super::ParsedWriter::keep_positions(self, positions);
    }

    fn keep_facts(&mut self, facts: crate::byte_facts::ByteFacts) {
        super::ParsedWriter::keep_facts(self, facts);
    }

    fn leaves_unwritten(&mut self, at: Address) {
        super::ParsedWriter::leaves_unwritten(self, at);
    }

    fn keep_own_facts(&mut self, entry: Address, facts: crate::byte_facts::ByteFacts) {
        super::ParsedWriter::keep_own_facts(self, entry, facts);
    }

    fn text_ref(&mut self, kind: KindId, entry: Option<Address>, span: Span) -> Result<Address, ArenaError> {
        super::ParsedWriter::read_text_ref(self, kind, entry, span)
    }

    fn kept_text(&mut self, text: &[u8]) -> Result<TextRef, ArenaError> {
        super::ParsedWriter::kept_text(self, text)
    }

    fn shape(&self, kind: KindId) -> Option<super::RecordShape> {
        super::ParsedWriter::shape(self, kind)
    }

    fn span(&mut self, entry: Option<Address>, span: Span) -> Result<TextRef, ArenaError> {
        let text = super::ParsedWriter::slice(self, KindId::BLANK, entry, span)?;
        super::ParsedWriter::holds_text(self, text.entry())?;
        Ok(text)
    }
}

/// A walk that is open: where its record is, the node it is of, and the
/// nodes met under it so far, `entries`, each before what lies inside it.
/// `open` holds the entries still open, each with the descendant index its
/// subtree ends at; `last` the entry of the child met last; `early` the
/// records of children whose walks ended before this one met them; `met` each
/// node with no record by its entry, in the order the walk met them.
struct OpenWalk {
    at: Address,
    node: Option<Kid>,
    entries: Vec<Entry>,
    open: Vec<(usize, u32)>,
    last: Option<(NodeIndex, usize)>,
    early: Vec<(NodeIndex, Address, Option<Edges>)>,
    met: Vec<(NodeIndex, u32)>,
    /// For each child that is a list with a record of its own, by its
    /// entry: where the nodes an extra leading it and one trailing it are
    /// placed on are kept (`OpenWalk::edges`).
    passes: Vec<(usize, Edges)>,
    /// The levels the node's own kind and the nodes met under it open net
    /// of those they close, and the node's own share of that.
    depth: i32,
    own: i32,
    /// Whether the node is an extra or an `ERROR`, or lies under one: an
    /// entry a side holds whole, under which nothing is placed.
    within: bool,
    /// The text of the extra the node is or lies in; none for a node that
    /// is or lies in none, and for an `ERROR`.
    text: Option<OwnText>,
    /// The site of the cell naming the record's own node, if one does.
    at_site: Option<CellSite>,
}

/// Room a read's hydration reuses from the reads before it on one engine:
/// the walks it opened, at most `WALKS` of them, each vector holding room for
/// at most `ITEMS` items.
#[derive(Default)]
pub struct HydrationRoom {
    walks: Vec<OpenWalk>,
}

impl HydrationRoom {
    const WALKS: usize = 64;
    const ITEMS: usize = 64;

    /// Keeps `walks`, a read's, for the next read, as far as the room's
    /// bounds allow. Only the first `opened` can hold more than the bounds:
    /// the rest are as the last `keep` left them.
    fn keep(&mut self, mut walks: Vec<OpenWalk>, opened: usize) {
        walks.truncate(Self::WALKS);
        walks.shrink_to(Self::WALKS);
        for walk in walks.iter_mut().take(opened) {
            walk.trim(Self::ITEMS);
        }
        self.walks = walks;
    }
}

impl OpenWalk {
    /// The walk of the record at `at`.
    fn new(at: Address, node: Option<Kid>, own: i32, within: bool, text: Option<OwnText>) -> OpenWalk {
        OpenWalk { at, node, entries: Vec::new(), open: Vec::new(), last: None, early: Vec::new(), passes: Vec::new(), met: Vec::new(), depth: own, own, within, text, at_site: None }
    }

    /// This walk, ended, emptied in place as the walk of the record at `at`,
    /// keeping its vectors' room.
    fn reset(&mut self, at: Address, node: Option<Kid>, own: i32, within: bool, text: Option<OwnText>) {
        self.entries.clear();
        self.open.clear();
        self.early.clear();
        self.passes.clear();
        self.met.clear();
        (self.at, self.node, self.last) = (at, node, None);
        (self.depth, self.own, self.within, self.text, self.at_site) = (own, own, within, text, None);
    }

    /// Gives back each vector's room past `items` items, emptying a vector
    /// holding more: a walk that ended holds nothing a later read consults
    /// (`OpenWalk::reset`).
    fn trim(&mut self, items: usize) {
        fn trim<T>(vector: &mut Vec<T>, items: usize) {
            if vector.capacity() > items {
                vector.clear();
                vector.shrink_to(items);
            }
        }
        trim(&mut self.entries, items);
        trim(&mut self.open, items);
        trim(&mut self.early, items);
        trim(&mut self.met, items);
        trim(&mut self.passes, items);
    }

    /// The entries directly under the one at `holder`, or under the
    /// record's node for none.
    fn directly_under(&self, holder: Option<usize>) -> impl Iterator<Item = usize> + '_ {
        let (mut next, end) = holder.map_or((0, self.entries.len()), |holder| (holder + 1, holder + 1 + self.entries[holder].inner()));
        std::iter::from_fn(move || {
            (next < end).then(|| {
                let at = next;
                next += 1 + self.entries[at].inner();
                at
            })
        })
    }

    /// The flanks of the record's node, the root of `text`: the gap kinds
    /// beside the first and the last child it was met with that is an item,
    /// an extra or an `ERROR`, a separator and a fixed token being none, or
    /// beside its text for an `ERROR`, as a tree's root has them
    /// (`Backing::flanks`).
    fn flanks(&self, text: &[u8]) -> crate::layout_kinds::Flanks {
        if self.node.is_some_and(|node| node.error()) {
            return crate::layout_kinds::Flanks::around(text);
        }
        let mut standing = self.directly_under(None).filter(|&entry| self.entries[entry].held).map(|entry| self.entries[entry].kid.span());
        let Some(first) = standing.next() else { return crate::layout_kinds::Flanks::default() };
        crate::layout_kinds::Flanks::beside(text, first.start, standing.last().unwrap_or(first).end)
    }

    /// The entry the node at descendant index `node` was met as, for a node
    /// with no record.
    fn entry_of(&self, node: NodeIndex) -> Option<usize> {
        self.met.binary_search_by_key(&node, |&(index, _)| index).ok().map(|found| self.met[found].1 as usize)
    }

    /// The entry at `entry`, the last child met with all under it, is a
    /// unit: its record keeps nothing inside it.
    fn drop_inside(&mut self, entry: usize) {
        for inside in &mut self.entries[entry + 1..] {
            inside.held = false;
        }
    }

    /// Closes each open entry whose subtree ends at or before `index`: the
    /// entries after it so far are the ones inside it.
    fn close_to(&mut self, index: u32) {
        while let Some(&(entry, end)) = self.open.last() {
            if end > index {
                break;
            }
            self.open.pop();
            let inside = crate::types::narrow(self.entries.len() - entry - 1);
            if let Kept::Node { inner } = &mut self.entries[entry].kept {
                *inner = inside;
            }
        }
    }

    /// Adds the node `kid` the walk met, `depth` its own kind's depth move:
    /// as the record its walk already wrote, else as a node with none.
    fn meet(&mut self, kid: Kid, depth: i32) {
        self.close_to(kid.index.get());
        if self.node.is_some_and(|node| node.index == kid.index) {
            return;
        }
        let entry = self.entries.len();
        let met = Entry { kid, kept: Kept::Node { inner: 0 }, fixed_token_or_presence: false, presence: None, held: true, site: None };
        if let Some(found) = self.early.iter().position(|&(index, ..)| index == kid.index) {
            let (_, at, edges) = self.early.swap_remove(found);
            self.passes.extend(edges.map(|edges| (entry, edges)));
            self.entries.push(Entry { kept: Kept::Record(at), ..met });
            return;
        }
        let held = self.open.last().is_none_or(|&(open, _)| self.entries[open].held);
        self.entries.push(Entry { held, ..met });
        self.open.push((entry, kid.index.get() + kid.count));
        self.last = Some((kid.index, entry));
        self.met.push((kid.index, crate::types::narrow(entry)));
        self.depth += depth;
    }

    /// Names the record at `at` of the child at `index`, whose walk ended:
    /// in place of its entry when this walk met it last, else kept until
    /// this walk meets it.
    /// `depth` is the child's depth move and `own` its own kind's share,
    /// which this walk counted already when it met the child.
    fn name(&mut self, index: Option<NodeIndex>, at: Address, depth: i32, own: i32, edges: Option<Edges>) {
        match (index, self.last) {
            (Some(index), Some((last, entry))) if last == index && entry + 1 == self.entries.len() => {
                self.open.pop_if(|&mut (open, _)| open == entry);
                self.entries[entry].kept = Kept::Record(at);
                self.passes.extend(edges.map(|edges| (entry, edges)));
                self.depth += depth - own;
            }
            (Some(index), _) => {
                self.early.push((index, at, edges));
                self.depth += depth;
            }
            (None, _) => {}
        }
    }

    /// The item a list or wrapper `list` passes an extra on `side` to
    /// (`SurfaceKinds::exposes_in_place`): its first or last holder child
    /// (`Kid::holder`, under the entry at `holder` or the record's node),
    /// when that child takes the edge (`SurfaceKinds::takes_edge`).
    fn passed(&self, list: &Kid, holder: Option<usize>, leading: bool, kinds: crate::trivia_table::SurfaceKinds) -> Option<usize> {
        use crate::trivia_table::TriviaSide;
        if !kinds.exposes_in_place(list.grammar) {
            return None;
        }
        let mut holders = self.directly_under(holder).filter(|&child| self.seats(child));
        let item = if leading { holders.next() } else { holders.last() }?;
        let kid = &self.entries[item].kid;
        let side = if leading { TriviaSide::Leading } else { TriviaSide::Trailing };
        kinds.takes_edge(kid.grammar, kid.span(), list.span(), side).then_some(item)
    }

    /// Whether a side can be placed on the entry at `entry`: a holder its
    /// record keeps.
    fn seats(&self, entry: usize) -> bool {
        self.entries[entry].held && self.entries[entry].kid.holder()
    }

    /// Where the node an extra on a side of the entry at `entry` is placed
    /// on is kept: the entry's own node, or the item its list passes the
    /// extra to; none for a node no cell of the record names, as a fixed
    /// token.
    fn target(&self, entry: usize, leading: bool, kinds: Option<crate::trivia_table::SurfaceKinds>) -> Option<NodeSite> {
        let met = &self.entries[entry];
        if let Some((word, bit)) = met.flag() {
            return Some(NodeSite::Flag { holder: self.at, word, bit });
        }
        if let Some(&(_, (lead, trail))) = self.passes.iter().find(|&&(passing, _)| passing == entry) {
            return Some(if leading { lead } else { trail });
        }
        if let Kept::Record(at) = met.kept {
            return Some(NodeSite::Record(at));
        }
        match kinds.and_then(|kinds| self.passed(&met.kid, Some(entry), leading, kinds)) {
            Some(item) => self.target(item, leading, kinds),
            None => met.site,
        }
    }

    /// Where the nodes an extra leading the record's node and one trailing
    /// it are placed on are kept, for a list or a wrapper
    /// (`SurfaceKinds::exposes_in_place`); none for any other node, which
    /// takes them itself. `span` is the record's.
    fn edges(&self, span: Span, kinds: Option<crate::trivia_table::SurfaceKinds>) -> Option<Edges> {
        let (node, kinds) = (self.node?, kinds?);
        if !kinds.exposes_in_place(node.grammar) {
            return None;
        }
        let list = Kid { start: span.start, end: span.end, ..node };
        let edge = |leading: bool| self.passed(&list, None, leading, kinds).and_then(|item| self.target(item, leading, Some(kinds))).unwrap_or(NodeSite::Record(self.at));
        Some((edge(true), edge(false)))
    }

    /// `siblings`, the siblings of `children`, as a tree read gives them: a
    /// named child with width holds sides whether or not the record keeps it
    /// (`Kid::holder`).
    fn read_siblings(&self, children: &[usize], siblings: &[crate::trivia_table::Sibling]) -> Vec<crate::trivia_table::Sibling> {
        children.iter().zip(siblings).map(|(&child, &sibling)| crate::trivia_table::Sibling { holder: self.entries[child].kid.holder() || self.entries[child].flag().is_some(), ..sibling }).collect()
    }

    /// Each extra among the children of the record's node and of the nodes
    /// under it that have no record, on the side of the child it is placed on
    /// (`trivia_table::owner`, its siblings the children around it), the
    /// node that side is kept on its `target`, or the `inner` of the record's
    /// node, where the surface places it there
    /// (`SurfaceKinds::places_inner`), or where the node has an inside and a
    /// tree read places it there too (`read_siblings`). A node with no record
    /// keeps no inner side: what lies inside it is in the text it renders, as
    /// all that lies inside a leaf, a unit or a flag's keyword is, each one
    /// child whatever tokens its node holds.
    fn placed(&self, kinds: Option<crate::trivia_table::SurfaceKinds>, text: &[u8], out: &mut Vec<Placed>) {
        use crate::trivia_table::{owner, Owner, Sibling, TriviaSide};
        if self.within || self.entries.iter().all(|entry| !entry.kid.entry()) {
            return;
        }
        let mut open: Vec<(Option<usize>, usize, Vec<usize>)> = vec![(None, self.entries.len(), Vec::new())];
        let close = |holder: Option<usize>, children: &[usize], out: &mut Vec<Placed>| {
            let siblings: Vec<Sibling> = children
                .iter()
                .map(|&child| {
                    let entry = &self.entries[child];
                    Sibling { span: entry.kid.span(), holder: self.seats(child) || entry.flag().is_some(), entry: entry.kid.entry(), count: entry.presence == Some(crate::read::Presence::Count), fixed: entry.fixed_token_or_presence && entry.presence.is_none() }
                })
                .collect();
            let of = holder.map_or(self.node, |holder| Some(self.entries[holder].kid));
            let inner = kinds.zip(of).is_none_or(|(kinds, of)| kinds.holds_inner(of.grammar, of.display));
            for (position, &child) in children.iter().enumerate() {
                let (Some(kind), Kept::Record(extra)) = (self.entries[child].aside(), self.entries[child].kept) else { continue };
                let span = self.entries[child].kid.span();
                let (site, side) = match owner(&siblings[..position], span, kind, &siblings[position + 1..], text, inner) {
                    Owner::Trailing { at } => (self.target(children[at], false, kinds), TriviaSide::Trailing),
                    Owner::Leading { at } => (self.target(children[position + 1 + at], true, kinds), TriviaSide::Leading),
                    Owner::Inner
                        if holder.is_some()
                            || kinds.zip(self.node).is_some_and(|(kinds, node)| {
                                let read = || {
                                    let read = self.read_siblings(children, &siblings);
                                    matches!(owner(&read[..position], span, kind, &read[position + 1..], text, inner), Owner::Inner)
                                };
                                !(kinds.places_inner(kind, node.grammar, node.display) || (kinds.has_inside(node.grammar) && read()))
                            }) =>
                    {
                        continue
                    }
                    Owner::Inner => (Some(NodeSite::Record(self.at)), TriviaSide::Inner),
                };
                if let Some(site) = site {
                    let (before, after) = crate::trivia_table::line_breaks_beside(text, span, kind);
                    out.push(Placed { site, side, extra, kind, span, before, after });
                }
            }
        };
        let mut next = 0;
        while let Some(entry) = self.entries.get(next) {
            let at = next;
            next += 1;
            while open.len() > 1 && open.last().is_some_and(|&(_, end, _)| end <= at) {
                if let Some((holder, _, children)) = open.pop() {
                    close(holder, &children, out);
                }
            }
            let inner = entry.inner();
            if inner > 0 && entry.whole() {
                next += inner;
            } else if inner > 0 && !entry.held {
                continue;
            }
            if let Some((_, _, children)) = open.last_mut() {
                children.push(at);
            }
            if inner > 0 && !entry.whole() {
                open.push((Some(at), at + 1 + inner, Vec::new()));
            }
        }
        while let Some((holder, _, children)) = open.pop() {
            close(holder, &children, out);
        }
    }

    /// Leaves to the end of the read each record of an entry nothing names:
    /// one that lies inside a unit, and an extra or an `ERROR` that `placed`,
    /// what `OpenWalk::placed` placed, puts on no side, in the order this
    /// walk met them.
    fn leave_unplaced(&self, placed: &[Placed], tree: &mut dyn HydrateInto) {
        if self.entries.iter().all(|entry| entry.held && !entry.kid.entry()) {
            return;
        }
        let mut sided: Vec<Address> = placed.iter().map(|placed| placed.extra).collect();
        sided.sort_unstable();
        for entry in &self.entries {
            if let Kept::Record(at) = entry.kept {
                if (!entry.held || entry.kid.entry()) && sided.binary_search(&at).is_err() {
                    tree.leaves_unwritten(at);
                }
            }
        }
    }
}

/// The extra the cursor stands on (`kid`) walked whole into `N` when `N`
/// reads it as a record (`ReadNode::router`).
fn extra_walk<N: HydrateNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, records: &mut Hydration<'_>, kid: &Kid) -> Result<bool, HydrateError> {
    if N::router(kid.grammar, kid.display).is_none() {
        return Ok(false);
    }
    crate::stack::grown(|| N::hydrate(cursor, ctx, records))?;
    Ok(true)
}

impl<'a> Hydration<'a> {
    /// A hydration into `tree` whose walks hold no extra: `hydrate_into`
    /// makes the one a walk writes records through.
    pub(crate) fn new(tree: &'a mut dyn HydrateInto) -> Self {
        Self { tree, extras: None, walks: Vec::new(), open: 0, opened: 0, met: None, entering: None, read: None, kinds: None, stamp: None, placed: Vec::new(), text: b"", apart: Vec::new(), places: false, positions: Vec::new(), options: None, tokens: None }
    }

    /// The levels a node of `kind` opens (1), closes (-1) or neither, as
    /// the grammar's depth members go; 0 for a walk that stamps none.
    fn depth_of(&self, kind: KindId) -> i32 {
        self.kinds.map_or(0, |kinds| kinds.depth_of(kind))
    }

    /// `kid` with the kind the read stamps it (`Hydration::stamp`) in place
    /// of the one the parser shows it as; an `ERROR` stays one.
    fn stamped(&self, kid: &Kid) -> Kid {
        match self.stamp.filter(|_| !kid.error()) {
            Some(decided) => Kid { display: decided(kid.grammar, kid.display), ..*kid },
            None => *kid,
        }
    }

    /// Tells the hydration the node `at` the walk about to draft a record
    /// stands on.
    pub fn node(&mut self, at: &Kid) {
        self.entering = Some(self.stamped(at));
    }

    /// Writes the record of the extra `kid` the cursor stands on, read whole
    /// as the walk's reader reads it, when the reader reads it as a record:
    /// no cell names an extra, so the side it is placed on holds the record.
    /// Whether the walk entered the extra, meeting every node under it; not
    /// for an `ERROR` and a hydration whose walks write no extra. An extra no
    /// reader reads as a record gets one the hydration writes itself, a
    /// header of its kind, as an `ERROR` does (`Hydration::error`), so a
    /// side's node is always a record.
    ///
    /// # Errors
    ///
    /// What the extra's hydration and the arena refuse.
    pub fn extra(&mut self, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, kid: &Kid) -> Result<bool, HydrateError> {
        let Some(walk) = self.extras else { return Ok(false) };
        if !kid.extra || kid.error() {
            return Ok(false);
        }
        let read = walk(cursor, ctx, self, kid)?;
        if !read && self.met.is_some_and(|met| met.index == kid.index) {
            self.entering = self.met;
            let kind = ctx.stamped_kind(kid.grammar, kid.display);
            let draft = self.open_record(kind, HEADER_WORDS)?;
            self.meet_under(cursor, kid)?;
            self.finish(draft, kid.span(), parsed_side(None, None), KindId::ERROR)?;
            return Ok(true);
        }
        Ok(read)
    }

    /// The record of `kind`, `words` words, its header written: reserved in
    /// one chunk.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a record narrower than its header, or of
    /// a kind its arena's kind field cannot hold; and what the arena refuses.
    pub fn draft(&mut self, kind: KindId, words: u32) -> Result<Draft, HydrateError> {
        if kind == KindId::ERROR {
            return Err(ArenaError::Malformed { what: "record header", word: u32::from(kind.0) }.into());
        }
        self.open_record(kind, words)
    }

    /// `draft`, for any kind a header holds: an `ERROR`'s record is the
    /// hydration's own to write.
    fn open_record(&mut self, kind: KindId, words: u32) -> Result<Draft, HydrateError> {
        if words < HEADER_WORDS || kind == KindId::BLANK {
            return Err(ArenaError::Malformed { what: "record header", word: u32::from(kind.0) }.into());
        }
        let at = self.tree.alloc(words)?;
        self.tree.words_mut(at, 1)?[0] = super::header(kind, 0);
        let entering = self.entering.take().or(self.met);
        let own = entering.map_or(0, |node| self.depth_of(node.grammar));
        let holder = self.walks[..self.open].last();
        let within = holder.is_some_and(|open| open.within) || entering.is_some_and(|node| node.entry());
        let around = holder.and_then(|open| open.text).filter(|_| kind != KindId::ERROR);
        let extra = entering.filter(|node| node.extra && !node.error() && kind != KindId::ERROR);
        let text = extra.map_or(Ok(around), |node| self.extra_text(node.span()).map(Some))?;
        match self.walks.get_mut(self.open) {
            Some(walk) => walk.reset(at, entering, own, within, text),
            None => self.walks.push(OpenWalk::new(at, entering, own, within, text)),
        }
        self.open += 1;
        self.opened = self.opened.max(self.open);
        Ok(Draft { at, words, own: text, extra: extra.is_some() })
    }

    /// The text of the extra at `span`, met last, as its own: written once
    /// for the extra's record, which holds it, with the facts of its bytes.
    fn extra_text(&mut self, span: Span) -> Result<OwnText, ArenaError> {
        let bytes = self.own_text(span)?;
        let text = self.tree.kept_text(bytes)?;
        if let Some(tokens) = self.tokens.as_ref().filter(|_| bytes.iter().any(|&byte| matches!(byte, b'\n' | b'\r'))) {
            self.tree.keep_own_facts(text.entry(), tokens.of_extra(span));
        }
        Ok(OwnText { text, start: span.start })
    }

    /// The cell of `value`, held in a slot of `draft`: a record's address; a
    /// unit's kind; a leaf's or captured text's `TextRef`, of its kind or the
    /// blank kind, naming its bytes of the read's source.
    ///
    /// # Errors
    ///
    /// What writing the `TextRef` or the cell refuses.
    fn held(&mut self, draft: Draft, value: Hydrated) -> Result<CellWord, ArenaError> {
        let none = crate::slot::ChangedEdges::default();
        match value {
            Hydrated::Record { at, .. } => CellWord::of(at, none),
            Hydrated::Text { span } => CellWord::of(self.text_ref(draft, KindId::BLANK, span)?, none),
            Hydrated::Leaf { kind, span, .. } => {
                let text = self.text_ref(draft, kind, span)?;
                if draft.own.is_some() {
                    self.positions.push((text, span));
                }
                CellWord::of(text, none)
            }
            Hydrated::Unit { kind, .. } => CellWord::unit(kind),
        }
    }

    /// The `TextRef` of `kind` for the bytes `span` of the source, which a
    /// cell of `draft` is to name: a slice of the source, or, for an extra's
    /// record and those inside it, of the extra's own text.
    fn text_ref(&mut self, draft: Draft, kind: KindId, span: Span) -> Result<Address, ArenaError> {
        match draft.own {
            Some(own) => self.tree.text_ref(kind, Some(own.text.entry()), own.within(span)?),
            None => self.tree.text_ref(kind, None, span),
        }
    }

    /// The bytes `span` of the source, which an extra or an opaque token is
    /// to hold as its own.
    fn own_text(&self, span: Span) -> Result<&'a [u8], ArenaError> {
        self.text.get(span.range()).ok_or(ArenaError::Malformed { what: "an extra's text", word: span.start })
    }

    /// Keeps that the cell at `site` of `draft` holds the leaf or unit
    /// `value` the walk met: as the site of the record's own node for a leaf
    /// that is it, else as the entry's, which a side placed on the node is
    /// kept by. A record keeps its own sides, and a text and the blank arm
    /// are no node.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a node the record's walk did not meet.
    fn describe(&mut self, draft: Draft, value: Hydrated, site: CellSite) -> Result<(), ArenaError> {
        let (node, leaf) = match value {
            Hydrated::Leaf { node, .. } => (node, true),
            Hydrated::Unit { node: Some(node), .. } => (node, false),
            Hydrated::Unit { node: None, .. } | Hydrated::Record { .. } | Hydrated::Text { .. } => return Ok(()),
        };
        let unmet = ArenaError::Malformed { what: "a cell's node outside its record", word: node.0 };
        let open = self.walks[..self.open].iter_mut().rfind(|open| open.at == draft.at).ok_or(unmet.clone())?;
        if open.node.is_some_and(|own| own.index == node) {
            if leaf {
                open.at_site = Some(site);
            }
            return Ok(());
        }
        let entry = open.entry_of(node).ok_or(unmet)?;
        let at = crate::trivia_store::Site { holder: draft.at, word: site.word, item: crate::types::ItemIndex(site.item) };
        open.entries[entry].site = Some(if leaf { NodeSite::Leaf(at) } else { NodeSite::Unit(at) });
        Ok(())
    }

    /// The child a slot just took is `value`: where the read holds it as a
    /// unit, the record keeps nothing that lies inside it.
    fn took(&mut self, value: &Hydrated) {
        let &Hydrated::Unit { node: Some(node), .. } = value else { return };
        let Some(open) = self.walks[..self.open].last_mut() else { return };
        if let Some(entry) = open.entry_of(node) {
            open.drop_inside(entry);
        }
    }

    /// Writes the cell of the slot of shape `shape` of `draft`: `value`,
    /// `None` absent.
    ///
    /// # Errors
    ///
    /// What encoding the cell refuses, and a cell past the record's words.
    pub fn cell(&mut self, draft: Draft, shape: CellShape, value: Option<Hydrated>) -> Result<(), HydrateError> {
        if let Some(value) = value {
            self.describe(draft, value, CellSite { word: shape.word, item: 0 })?;
        }
        let word = value.map(|value| self.held(draft, value)).transpose()?.unwrap_or(CellWord(0));
        self.tree.words_mut(draft.place(shape.word)?, 1)?[0] = word.0;
        Ok(())
    }

    /// Writes the list of the slot of shape `shape` of `draft`, its items
    /// `items`, a `None` item absent: their run, reserved now its length is
    /// known, and the one word naming it. Each item before the last the
    /// source sets apart from the one after is noted (`set_apart`).
    ///
    /// # Errors
    ///
    /// What encoding an item refuses, a cell past the record's words, and
    /// what the arena refuses.
    pub fn list(&mut self, draft: Draft, shape: CellShape, items: impl ExactSizeIterator<Item = Option<Hydrated>>) -> Result<(), HydrateError> {
        let len = u32::try_from(items.len()).map_err(|_| ArenaError::Full)?;
        if len == 0 {
            return Ok(());
        }
        let words = len.checked_add(1).ok_or(ArenaError::Full)?;
        let cell = draft.place(shape.word)?;
        let items: Vec<Option<Hydrated>> = items.collect();
        if let Some(item) = (crate::types::NodeId::SITE_ITEMS..len).zip(&items[crate::types::NodeId::SITE_ITEMS.min(len) as usize..]).find_map(|(item, value)| matches!(value, Some(Hydrated::Leaf { .. })).then_some(item)) {
            return Err(ArenaError::LeafItemPastNames { item }.into());
        }
        for (at, item) in (0..).zip(&items) {
            if let Some(item) = *item {
                self.describe(draft, item, CellSite { word: shape.word, item: at })?;
            }
        }
        self.set_apart(draft, &items)?;
        let run = self.tree.alloc(words)?;
        self.tree.words_mut(run, words)?[0] = len;
        for (at, item) in (1..).zip(items) {
            let held = item.map(|item| self.held(draft, item)).transpose()?.unwrap_or(CellWord(0));
            self.tree.words_mut(run, words)?[at] = held.0;
        }
        self.tree.words_mut(cell, 1)?[0] = ListCell::word(run)?.0;
        Ok(())
    }

    /// Ends the trailing side of each of `items`, the list of `draft` as its
    /// run is to hold them, that the source sets apart from the item after it
    /// with a blank line (`list_slots::sets_apart`), the children between the
    /// two being the entries there, with the blank line's kind: on the node
    /// the item passes its trailing side to (`OpenWalk::target`), the item
    /// itself or the element its wrapper exposes, in its header's layout
    /// (`HeaderLayout`) when it has a record, and noted for its side when it
    /// has none.
    ///
    /// # Errors
    ///
    /// What reading or writing an item record's header refuses.
    fn set_apart(&mut self, draft: Draft, items: &[Option<Hydrated>]) -> Result<(), ArenaError> {
        let Some(open) = self.walks[..self.open].iter().rfind(|open| open.at == draft.at) else { return Ok(()) };
        let mut unsearched = 0;
        let mut before: Option<usize> = None;
        for item in items.iter().flatten() {
            let entry = match *item {
                Hydrated::Record { at, .. } => open.entries[unsearched..].iter().position(|entry| matches!(entry.kept, Kept::Record(held) if held == at)).map(|found| unsearched + found),
                Hydrated::Leaf { node, .. } | Hydrated::Unit { node: Some(node), .. } => open.entry_of(node),
                Hydrated::Unit { node: None, .. } | Hydrated::Text { .. } => None,
            };
            let Some(entry) = entry else { continue };
            unsearched = unsearched.max(entry + 1);
            let Some(last) = before.replace(entry) else { continue };
            let between = open.entries[last + 1..entry].iter().map(|child| (child.kid.span(), child.kid.entry()));
            let Some(kind) = crate::list_slots::sets_apart(self.text, open.entries[last].kid.end, open.entries[entry].kid.start, between) else { continue };
            match open.target(last, false, self.kinds) {
                Some(NodeSite::Record(at)) => super::rewrite_layout(self.tree.words_mut(at, 1)?, |layout| layout.trailing = kind)?,
                Some(site) => self.apart.push((site, kind)),
                None => {}
            }
        }
        Ok(())
    }

    /// The facts of the node `cursor` stands on (`Kid::at`), met by the
    /// record open over it. An `ERROR`'s record is written as it is met
    /// (`Hydration::error`).
    ///
    /// # Errors
    ///
    /// What writing an `ERROR`'s record refuses.
    pub fn meet(&mut self, cursor: &TreeCursor<'_>) -> Result<Kid, HydrateError> {
        let node = cursor.node();
        let kid = Kid::of(&node, crate::read::index_of(cursor), crate::read::field_id(cursor));
        if let Some(tokens) = &mut self.tokens {
            tokens.meet(&kid, &node);
        }
        let stamped = self.stamped(&kid);
        let depth = self.depth_of(kid.grammar);
        if let Some(open) = self.walks[..self.open].last_mut() {
            open.meet(stamped, depth);
        }
        self.met = Some(stamped);
        if kid.error() {
            self.error(&kid, &node)?;
        }
        Ok(kid)
    }

    /// The record of the `ERROR` `node`, `kid` what was read of it: its text
    /// whole, so no node under it is met. What follows it is
    /// indented by the levels that text opens net of those it closes, so its
    /// record holds them as any other's does.
    fn error(&mut self, kid: &Kid, node: &crate::tree_sitter::Node<'_>) -> Result<Address, HydrateError> {
        self.entering = Some(*kid);
        let draft = self.open_record(KindId::ERROR, HEADER_WORDS)?;
        let depth = self.depth_under(kid, node);
        if let Some(open) = self.walks[..self.open].last_mut() {
            open.depth += depth;
        }
        self.finish(draft, kid.span(), parsed_side(None, None), KindId::ERROR)?;
        Ok(draft.at)
    }

    /// The levels the nodes under `node`, whose facts are `kid`, open net of
    /// those they close (`Hydration::depth_of`), found by a walk of them only
    /// where the grammar has depth members.
    fn depth_under(&self, kid: &Kid, node: &crate::tree_sitter::Node<'_>) -> i32 {
        let mut depth = 0;
        if kid.count > 1 && self.kinds.is_some_and(|kinds| kinds.has_depth_members()) {
            let _ = crate::read::each_under::<std::convert::Infallible>(&mut node.walk(), |cursor| {
                depth += self.depth_of(crate::read::grammar_id(&cursor.node()));
                Ok(true)
            });
        }
        depth
    }

    /// Where its holder routed the node the walk met last. One it keeps as a
    /// fixed token or a presence slot's keyword
    /// (`Route::keeps_as_fixed_token_or_presence`, the holder's presence
    /// slots `presences`) has no cell, so no side is placed on it. The record
    /// keeps neither that node nor a separator.
    pub fn role(&mut self, route: crate::read::Route, presences: &[Option<crate::read::Presence>]) {
        let Some(met) = self.walks[..self.open].last_mut().and_then(|open| open.entries.last_mut()) else { return };
        let fixed = route.keeps_as_fixed_token_or_presence(presences);
        if fixed {
            met.fixed_token_or_presence = true;
            met.presence = route.presence(presences);
        }
        if fixed || matches!(route, crate::read::Route::Separator { .. }) {
            met.held = false;
        }
    }

    /// Hands the facts of the source's bytes to its records' end, every
    /// token met.
    fn keep_facts(&mut self) {
        if let Some(tokens) = self.tokens.take() {
            self.tree.keep_facts(tokens.facts());
        }
    }

    /// Meets every node under the one `cursor` stands on, `kid`: a subtree
    /// the walk does not enter. What an `ERROR` holds is its text
    /// (`Hydration::error`). The cursor ends where it started.
    ///
    /// # Errors
    ///
    /// As `meet`.
    pub fn meet_under(&mut self, cursor: &mut TreeCursor<'_>, kid: &Kid) -> Result<(), HydrateError> {
        if kid.count <= 1 || kid.error() {
            return Ok(());
        }
        crate::read::each_under(cursor, |cursor| self.meet(cursor).map(|kid| !kid.error()))
    }

    /// Sets the presence bit `bit` of word `word` of `draft` when `present`.
    ///
    /// # Errors
    ///
    /// A word past the record's.
    pub fn flag(&mut self, draft: Draft, word: u32, bit: u32, present: bool) -> Result<(), HydrateError> {
        if present {
            self.tree.words_mut(draft.place(word)?, 1)?[0] |= 1 << bit;
        }
        Ok(())
    }

    /// Writes `count`, how many times a count slot's keyword occurs, to word
    /// `word` of `draft`.
    ///
    /// # Errors
    ///
    /// A word past the record's.
    pub fn count(&mut self, draft: Draft, word: u32, count: u32) -> Result<(), HydrateError> {
        self.tree.words_mut(draft.place(word)?, 1)?[0] = count;
        Ok(())
    }

    /// Ends the walk of the record `draft` of `kind`: writes its side record
    /// `side`, and answers what its holder holds, the record. The side record
    /// names the bytes `span` of the source, or, for an extra's record and
    /// one inside an extra, those bytes of the extra's own text, and for an
    /// opaque token the text it keeps. Where such a one stood is its
    /// position (`SideRecord::positions`).
    ///
    /// # Errors
    ///
    /// What the arena refuses.
    pub fn finish(&mut self, draft: Draft, span: Span, side: SideRecord, kind: KindId) -> Result<Hydrated, HydrateError> {
        let opened = |open: &[OpenWalk], at: Address| open.iter().rposition(|open| open.at == at);
        let shape = self.tree.shape(kind);
        if shape.is_none() && kind != KindId::ERROR {
            return Err(ArenaError::Malformed { what: "a parsed record of a kind with no shape", word: u32::from(kind.0) }.into());
        }
        if side.opaque_token || draft.own.is_some() {
            self.positions.push((draft.at, span));
        }
        let keeps_text = side.opaque_token || (draft.own.is_some() && self.options.is_some_and(|options| options.kind_has(kind, crate::options::KindFlags::KEEPS_TEXT)));
        let at = Some(match draft.own {
            Some(own) if draft.extra => own.text,
            _ if side.opaque_token => self.own_text(span).and_then(|text| self.tree.kept_text(text))?,
            Some(own) => self.tree.span(Some(own.text.entry()), own.within(span)?)?,
            None => self.tree.span(None, span)?,
        });
        let side = SideRecord { keeps_text, ..side };
        let found = opened(&self.walks[..self.open], draft.at);
        let names_read = if found.is_some() { self.read.is_some() } else { side.read.is_some() };
        let side = match found {
            Some(found) => {
                self.open = found;
                let (holders, ended) = self.walks.split_at_mut(found);
                let walk = &mut ended[0];
                walk.close_to(u32::MAX);
                let placed = self.placed.len();
                let edges = if self.places {
                    walk.placed(self.kinds, self.text, &mut self.placed);
                    walk.edges(span, self.kinds)
                } else {
                    None
                };
                walk.leave_unplaced(&self.placed[placed..], &mut *self.tree);
                let flanks = if holders.is_empty() && self.read.is_some() {
                    self.tree.keep_positions(std::mem::take(&mut self.positions));
                    walk.flanks(self.text)
                } else {
                    crate::layout_kinds::Flanks::default()
                };
                if let Some(holder) = holders.last_mut() {
                    holder.name(walk.node.map(|node| node.index), draft.at, walk.depth, walk.own, edges);
                }
                SideRecord { at, flanks, read: self.read, depth: walk.depth, at_site: walk.at_site, ..side }.write_in(&mut *self.tree)?
            }
            None => SideRecord { at, ..side }.write_in(&mut *self.tree)?,
        };
        if names_read {
            self.tree.names_read();
        }
        if side != Address::NONE {
            self.tree.words_mut(draft.place(1)?, 1)?[0] = side.0;
        }
        Ok(Hydrated::Record { kind, at: draft.at })
    }
}

/// The list settings of a parsed record's side record: a list's
/// delimiters, the trailing choice they make (`SideRecord::trailing_choice`),
/// and the separator of its slot at a word (`list_slots::parsed_separator`).
#[must_use]
pub fn parsed_side(delimiter: Option<crate::types::Delimiter>, separator: Option<(u32, KindId)>) -> SideRecord {
    let slots = separator.map(|(word, separator)| super::SideSlot { word, separator: Some(separator), ..super::SideSlot::default() }).into_iter().collect();
    let trailing_choice = delimiter.map(crate::types::Delimiter::trailing_choice);
    SideRecord { delimiter, trailing_choice, slots, ..SideRecord::default() }
}

/// The byte span of the child `at`, the whole source for the root, as a
/// read's coordinate names it.
#[must_use]
pub fn span_of(at: &crate::read::Kid, ctx: &ReadCtx<'_>) -> Span {
    if at.index == NodeIndex::ROOT { Span::whole(ctx.source) } else { Span { start: at.start, end: at.end } }
}

/// A node type's direct hydration: what the node the cursor is on is held as
/// in its holder's record, its own record written as its walk goes when it
/// has one. The derive writes every impl. The cursor ends where it started, whether the
/// walk stands or is refused.
pub trait HydrateNode: ReadNode + Stored {
    /// # Errors
    ///
    /// What the node's read refuses, by the same router, and what the arena
    /// refuses.
    fn hydrate(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, records: &mut Hydration<'_>) -> Result<Hydrated, HydrateError>;

}

impl<T: HydrateNode> HydrateNode for Box<T> {
    fn hydrate(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, records: &mut Hydration<'_>) -> Result<Hydrated, HydrateError> {
        T::hydrate(cursor, ctx, records)
    }
}

/// The child the cursor is on, as its holder's slot holds it.
fn hydrate_value<T: HydrateNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, records: &mut Hydration<'_>) -> Result<Hydrated, HydrateError> {
    let value = crate::stack::grown(|| T::hydrate(cursor, ctx, &mut *records))?;
    records.took(&value);
    Ok(value)
}

/// The content of an envelope that wraps a hidden node: the first child of
/// the node `cursor` stands on that is no entry, met and then taken as a
/// slot takes a child (`hydrate_value`), every other child met with all
/// under it, in the order the walk meets them. The cursor ends where it
/// started.
///
/// # Errors
///
/// `unwrapped` when every child is an entry, and what meeting a child or
/// hydrating the content refuses.
pub fn hydrate_wrapped<T: HydrateNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, records: &mut Hydration<'_>, unwrapped: HydrateError) -> Result<Hydrated, HydrateError> {
    if !cursor.goto_first_child() {
        return Err(unwrapped);
    }
    let mut content = None;
    let walked = loop {
        let child = match records.meet(cursor) {
            Ok(child) => child,
            Err(refusal) => break Err(refusal),
        };
        if content.is_none() && !child.entry() {
            ctx.at = Some(child);
            content = Some(hydrate_value::<T>(cursor, ctx, records));
        } else if let Err(refusal) = records.meet_under(cursor, &child) {
            break Err(refusal);
        }
        if !cursor.goto_next_sibling() {
            break Ok(());
        }
    };
    cursor.goto_parent();
    walked?;
    content.unwrap_or(Err(unwrapped))
}

fn one(acc: &mut Option<Hydrated>, at: SlotSite, value: impl FnOnce() -> Result<Hydrated, HydrateError>) -> Result<(), HydrateError> {
    if acc.is_some() {
        return Err(ReadError::Overfull { kind: at.kind, slot: at.slot, index: at.index }.into());
    }
    *acc = Some(value()?);
    Ok(())
}

fn missing(at: SlotSite) -> HydrateError {
    ReadError::Missing { kind: at.kind, slot: at.slot, index: at.index }.into()
}

/// How a slot's field type holds the children its walk routes to it in a
/// parsed record, as `ReadSlot` holds them in a native node.
pub trait HydrateSlot: ReadSlot {
    type Held;
    fn held() -> Self::Held;
    /// Takes the child the cursor is on into `held`.
    ///
    /// # Errors
    ///
    /// A second child of a single slot, and what the child's hydration
    /// refuses.
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, records: &mut Hydration<'_>) -> Result<(), HydrateError>;
    fn separator_held(held: &mut Self::Held, tagged: bool) {
        let _ = (held, tagged);
    }
    /// Writes the cell of the slot of shape `shape` of the record `holder`
    /// from what `held` took.
    ///
    /// # Errors
    ///
    /// A required slot with no child, and what writing its cell refuses.
    fn finish_held(held: Self::Held, at: SlotSite, shape: CellShape, holder: Draft, records: &mut Hydration<'_>) -> Result<(), HydrateError>;
}

impl<T: HydrateNode, const A: bool> HydrateSlot for SlotValue<T, A> {
    type Held = Option<Hydrated>;
    fn held() -> Self::Held {
        None
    }
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        one(held, at, || hydrate_value::<T>(cursor, ctx, records))
    }
    fn finish_held(held: Self::Held, at: SlotSite, shape: CellShape, holder: Draft, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        let value = held.ok_or_else(|| missing(at))?;
        records.cell(holder, shape, Some(value))
    }
}

/// With no child, the type's blank arm if it has one, as the typed read
/// takes it, else absent.
impl<T: HydrateNode, const A: bool> HydrateSlot for Option<SlotValue<T, A>> {
    type Held = Option<Hydrated>;
    fn held() -> Self::Held {
        None
    }
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        one(held, at, || hydrate_value::<T>(cursor, ctx, records))
    }
    fn finish_held(held: Self::Held, _: SlotSite, shape: CellShape, holder: Draft, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        let value = held.or_else(|| T::BLANK.then_some(Hydrated::BLANK));
        records.cell(holder, shape, value)
    }
}

impl<T: HydrateNode, const A: bool> HydrateSlot for Vec<SlotValue<T, A>> {
    type Held = Vec<Hydrated>;
    fn held() -> Self::Held {
        Vec::new()
    }
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, _: SlotSite, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        held.push(hydrate_value::<T>(cursor, ctx, records)?);
        Ok(())
    }
    fn finish_held(held: Self::Held, _: SlotSite, shape: CellShape, holder: Draft, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        records.list(holder, shape, held.into_iter().map(Some))
    }
}

impl<T: HydrateNode, const A: bool> HydrateSlot for NonEmptyVec<SlotValue<T, A>> {
    type Held = Vec<Hydrated>;
    fn held() -> Self::Held {
        Vec::new()
    }
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        <Vec<SlotValue<T, A>> as HydrateSlot>::take_held(held, cursor, ctx, at, records)
    }
    fn finish_held(held: Self::Held, at: SlotSite, shape: CellShape, holder: Draft, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        if held.is_empty() {
            return Err(missing(at));
        }
        records.list(holder, shape, held.into_iter().map(Some))
    }
}

impl<T: HydrateNode, const A: bool> HydrateSlot for Vec<Option<SlotValue<T, A>>> {
    type Held = Elided<Hydrated>;
    fn held() -> Self::Held {
        Elided::default()
    }
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, _: SlotSite, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        held.push(hydrate_value::<T>(cursor, ctx, records)?);
        Ok(())
    }
    fn separator_held(held: &mut Self::Held, tagged: bool) {
        held.separator(tagged);
    }
    fn finish_held(held: Self::Held, _: SlotSite, shape: CellShape, holder: Draft, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        records.list(holder, shape, held.positions().into_iter())
    }
}

impl<T: HydrateNode, const A: bool> HydrateSlot for NonEmptyVec<Option<SlotValue<T, A>>> {
    type Held = Elided<Hydrated>;
    fn held() -> Self::Held {
        Elided::default()
    }
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        <Vec<Option<SlotValue<T, A>>> as HydrateSlot>::take_held(held, cursor, ctx, at, records)
    }
    fn separator_held(held: &mut Self::Held, tagged: bool) {
        held.separator(tagged);
    }
    fn finish_held(held: Self::Held, at: SlotSite, shape: CellShape, holder: Draft, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        let positions = held.positions();
        if positions.is_empty() {
            return Err(missing(at));
        }
        records.list(holder, shape, positions.into_iter())
    }
}

/// The whole tree `cursor` walks, read as `N`, its records written into
/// `into` in one walk, each naming the read's own side record `read` and
/// stamped with its depth move, by the depth members of
/// `kinds`: the root's record, `None` when it has none. The facts of the
/// source's bytes, whose layout is `whitespace`'s, go to `into` too. Each
/// extra and `ERROR` it places goes to `placed`, and where each list item
/// the source sets apart is kept to `apart`.
///
/// # Errors
///
/// What the hydration refuses; what it wrote before stays written.
#[allow(clippy::too_many_arguments, reason = "the walk's inputs and the two lists it hands back")]
pub fn hydrate_whole<N: HydrateNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, read: Option<Address>, kinds: crate::trivia_table::SurfaceKinds, whitespace: &'static crate::render::WhitespaceTable, into: &mut dyn HydrateInto, placed: &mut Vec<Placed>, apart: &mut Vec<(NodeSite, crate::layout_kinds::LayoutKinds)>, room: &mut HydrationRoom) -> Result<Option<Address>, HydrateError> {
    crate::read::goto(cursor, NodeIndex::ROOT);
    let places = kinds.named_extras || cursor.node().has_error();
    let records = &mut Hydration { extras: Some(extra_walk::<N>), read, kinds: Some(kinds), stamp: Some(ctx.decided_kind), text: ctx.source.as_bytes(), places, options: ctx.read_options, tokens: Some(crate::byte_facts::Tokens::new(ctx.source.as_bytes(), whitespace, ctx.read_options)), walks: std::mem::take(&mut room.walks), ..Hydration::new(into) };
    records.meet(cursor)?;
    ctx.begin_read();
    ctx.at = None;
    let root = N::hydrate(cursor, ctx, records);
    room.keep(std::mem::take(&mut records.walks), records.opened);
    let root = root?;
    placed.append(&mut records.placed);
    apart.append(&mut records.apart);
    records.keep_facts();
    Ok(match root {
        Hydrated::Record { at, .. } => Some(at),
        _ => None,
    })
}

/// The tree `cursor` walks, whose root is an `ERROR`, written into `into`
/// as the error's record (`Hydration::error`), which spans the whole source
/// as any root does (`span_of`) and names the read's own side record `read`,
/// with the facts of the source's bytes: the record, which no reader reads.
///
/// # Errors
///
/// What the hydration refuses; what it wrote before stays written.
pub fn hydrate_error(cursor: &mut TreeCursor<'_>, ctx: &ReadCtx<'_>, read: Option<Address>, kinds: crate::trivia_table::SurfaceKinds, whitespace: &'static crate::render::WhitespaceTable, into: &mut dyn HydrateInto) -> Result<Address, HydrateError> {
    let records = &mut Hydration { read, kinds: Some(kinds), places: true, stamp: Some(ctx.decided_kind), text: ctx.source.as_bytes(), tokens: Some(crate::byte_facts::Tokens::new(ctx.source.as_bytes(), whitespace, ctx.read_options)), ..Hydration::new(into) };
    crate::read::goto(cursor, NodeIndex::ROOT);
    let (kid, node) = (Kid::at(cursor), cursor.node());
    if let Some(tokens) = &mut records.tokens {
        tokens.meet(&kid, &node);
    }
    let Span { start, end } = Span::whole(ctx.source);
    let root = records.error(&Kid { start, end, ..kid }, &node)?;
    records.keep_facts();
    Ok(root)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_parsed_list_s_side_record_holds_the_trailing_choice_its_delimiters_make() {
        use crate::types::Delimiter;
        let choice = |delimiter| parsed_side(delimiter, None).trailing_choice;
        assert_eq!(choice(Some(Delimiter::TRAILING)), Some(true));
        assert_eq!(choice(Some(Delimiter::LEADING.with(Delimiter::TRAILING))), Some(true));
        assert_eq!(choice(Some(Delimiter::LEADING)), Some(false));
        assert_eq!(choice(Some(Delimiter::NONE)), Some(false));
        assert_eq!(choice(None), None, "a record that is no list with an optional flank makes none");
    }

    /// A walk that met more nodes than a room keeps room for.
    fn wide(at: usize) -> OpenWalk {
        let mut walk = OpenWalk::new(Address(crate::types::narrow(at)), None, 0, false, None);
        for index in 0..crate::types::narrow(4 * HydrationRoom::ITEMS) {
            let kid = Kid { index: NodeIndex(index), start: index, end: index + 1, count: 1, grammar: KindId(7), display: KindId(7), field: None, named: true, extra: false };
            walk.meet(kid, 0);
        }
        walk
    }

    #[test]
    fn a_room_keeps_a_bounded_number_of_walks_each_holding_bounded_room() {
        let mut room = HydrationRoom::default();
        room.keep((0..2 * HydrationRoom::WALKS).map(wide).collect(), 2 * HydrationRoom::WALKS);
        assert_eq!(room.walks.len(), HydrationRoom::WALKS);
        assert!(room.walks.capacity() <= HydrationRoom::WALKS);
        assert!(room.walks.iter().all(|walk| walk.entries.is_empty() && [walk.entries.capacity(), walk.met.capacity(), walk.open.capacity()].iter().all(|&room| room <= HydrationRoom::ITEMS)));
    }
}
