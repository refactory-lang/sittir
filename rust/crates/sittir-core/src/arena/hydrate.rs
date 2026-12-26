//! Direct hydration: a parsed node's record written from its tree as the
//! node's routing walk reaches each child, with no native node made first.
//! The derive writes each node type's walk (`HydrateNode`) beside its typed
//! read, through the same router; a slot's cells come from its stamps alone.
//!
//! A child with a record of its own is held by its record's address, its
//! record published as its own walk ends. A leaf, a unit and a captured
//! string have no record and are held whole. An extra no cell names: the walk that meets it among its node's
//! children writes it whole when the walk's reader reads it as a record, and
//! its tree holds the record. A walk writes only the nodes its holder's cell
//! names and those extras, and a holder's walk is the one walk that does, so
//! a tree holds one record per row.
//!
//! A record is written in place: its walk reserves its words in one chunk
//! when it starts, and writes each cell there as its slot closes. A list's
//! run is reserved when its slot closes, its length known then; a side
//! record is written when its record's walk ends. What a refused walk wrote before
//! it was refused stays written.

use super::side::{NodeFacts, RunEntry};
use super::site::CellSite;
use super::{Address, ArenaError, CellShape, CellWord, ListCell, RecordSpace, SideRecord, TextRef};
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
    /// A leaf: its stored kind, its row and its byte span.
    Leaf { kind: KindId, row: NodeIndex, span: Span },
    /// A node whose record its walk published: its stored kind and record.
    Record { kind: KindId, at: Address },
    /// A unit and the row it was read at; the blank arm has none.
    Unit { kind: KindId, row: Option<NodeIndex> },
    /// A captured string.
    Text { span: Span },
}

impl Hydrated {
    /// The blank arm.
    pub const BLANK: Hydrated = Hydrated::Unit { kind: KindId::BLANK, row: None };
}

/// A record its walk writes in place: where its words are, reserved when
/// the walk started, and how many; and whether it is a comment's record or
/// lies in one, so that its texts are its own and no slices of the source.
#[derive(Debug, Clone, Copy)]
pub struct Draft {
    at: Address,
    words: u32,
    in_comment: bool,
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
/// walk's reader reads it: whether it entered the extra, writing every row
/// under it.
type ExtraWalk = fn(&mut TreeCursor<'_>, &mut ReadCtx<'_>, &mut Hydration<'_>, &crate::nodes::Kid) -> Result<bool, HydrateError>;

/// Where a hydration writes: the tree's arena, and how its walks read the
/// extras they meet (`Hydration::extra`).
pub struct Hydration<'a> {
    tree: &'a mut dyn HydrateInto,
    extras: Option<ExtraWalk>,
    /// The runs of the records whose walks are open, outermost first, each
    /// the run of its children as its walk has met them, and past them the
    /// runs whose walks ended, kept in place for their vectors' room
    /// (`OpenRun::reset`).
    runs: Vec<OpenRun>,
    /// How many of `runs` are open.
    open: usize,
    /// The most of `runs` open at once in this read: the runs past them are
    /// as the room kept them (`HydrationRoom::keep`).
    opened: usize,
    /// The node the last `meet` met.
    met: Option<NodeFacts>,
    /// The node and its descendant index the walk about to draft a record
    /// stands on (`Hydration::node`).
    entering: Option<(NodeIndex, NodeFacts)>,
    /// The descendant index of the node the last `meet` met.
    met_at: Option<NodeIndex>,
    /// The read's own side record, which each record's side record names.
    read: Option<Address>,
    /// The grammar's depth members, when the walk stamps each record's
    /// depth move.
    kinds: Option<crate::trivia_table::SurfaceKinds>,
    /// How the read stamps a coordinate's kind (`ReadCtx::decided_kind`), where the
    /// records outlive their tree and each keeps its coordinate's.
    stamp: Option<Stamp>,
    /// Each extra a walk met, on the side of the node it is placed on
    /// (`OpenRun::placed`), in document order within a record.
    placed: Vec<Placed>,
    /// The source the walk reads.
    text: &'a [u8],
    /// Where each list item the source sets apart from the item after it
    /// with a blank line is kept, with the blank line's kind
    /// (`Hydration::list`).
    apart: Vec<(super::NodeSite, crate::layout_kinds::LayoutKinds)>,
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
    /// The slot of the cell the child a walk is about to hydrate goes to,
    /// with that child's descendant index (`hydrate_value`): the record that
    /// child opens takes it (`OpenRun::cell`).
    slot: Option<(CellShape, NodeIndex)>,
}


/// An extra or an `ERROR` placed on a side of a node: where the node is
/// kept, the side, the entry's record, the record's kind and bytes, where
/// the bytes start against the token before them, and the gap between them
/// and the token after them (`trivia_table::line_breaks_beside`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Placed {
    pub site: super::NodeSite,
    pub side: crate::trivia_table::TriviaSide,
    pub extra: Address,
    pub kind: KindId,
    pub span: Span,
    pub before: crate::trivia_table::Before,
    pub after: Option<crate::layout_kinds::LayoutKinds>,
}

/// What placing reads of a child a walk met, beside its entry: whether it
/// holds sides (`Kid::holder`), and for an extra or an `ERROR` its record's
/// kind.
#[derive(Debug, Clone, Copy)]
struct Beside {
    kind: KindId,
    holder: bool,
    /// Whether the node is an extra or an `ERROR`: an entry of a side, and
    /// no child a side is placed on.
    aside: bool,
    extra: Option<KindId>,
    span: Span,
    /// Whether its holder keeps the node as a fixed token or a presence
    /// slot's keyword (`Route::keeps_as_fixed_token_or_presence`), which has
    /// no cell or row of its own.
    fixed_token_or_presence: bool,
    /// How the presence slot whose keyword the node is is kept: a flag's
    /// keyword holds the flag's sides, kept by its site; a count slot's
    /// holds none.
    presence: Option<crate::read::Presence>,
    /// Whether its row is written. A record always is (`OpenRun::writes`).
    kept: bool,
    /// Whether it is at the top of its holder's run: met with no row open.
    top: bool,
    /// Whether a leaf cell of its holder states every fact its row holds:
    /// its `TextRef` the row's kind, its slot the row's field, and the row
    /// named, as every leaf a slot holds is, and no alias.
    stated: bool,
    /// Whether a cell of its holder states it in its place, so the written
    /// run holds no entry of it: the record the cell names, or the row of a
    /// leaf the cell states (`OpenRun::leave_named_out`).
    in_cell: bool,
}

/// The kind a node with a grammar id and a display id stamps
/// (`EngineGrammar::decided_kind`).
type Stamp = fn(KindId, KindId) -> KindId;

type Edges = (super::NodeSite, super::NodeSite);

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

    /// The record at `at`, which lay inside a unit, is named by no run.
    fn leaves_unwritten(&mut self, at: Address);

    /// The read's `TextRef` of `kind` naming the bytes `span` of its source.
    ///
    /// # Errors
    ///
    /// What writing the `TextRef` refuses.
    fn text_ref(&mut self, kind: KindId, span: Span) -> Result<Address, ArenaError>;

    /// The read's `TextRef` of `kind` naming the pool entry of `text`: a
    /// text of a comment's own, which holds nothing of the source.
    ///
    /// # Errors
    ///
    /// What interning the text and writing the `TextRef` refuse.
    fn own_text_ref(&mut self, kind: KindId, text: &[u8]) -> Result<Address, ArenaError>;

    /// The text `text` a record keeps beside its cells, a comment's or an
    /// opaque token's, which its side record holds.
    ///
    /// # Errors
    ///
    /// What interning the text refuses.
    fn kept_text(&mut self, text: &[u8]) -> Result<TextRef, ArenaError>;

    /// The layout of a record of `kind`, none for a kind with no record
    /// shape.
    fn shape(&self, kind: KindId) -> Option<super::RecordShape>;

    /// The span `span` of a parsed record, a slice of its source's entry of
    /// the blank kind, which its side record holds: one more hold of that
    /// entry, taken as the tree ends.
    ///
    /// # Errors
    ///
    /// What `ParsedWriter::slice` and `ParsedWriter::holds_text` refuse.
    fn span(&mut self, span: Span) -> Result<TextRef, ArenaError>;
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

    fn text_ref(&mut self, kind: KindId, span: Span) -> Result<Address, ArenaError> {
        super::ParsedWriter::read_text_ref(self, kind, span)
    }

    fn own_text_ref(&mut self, kind: KindId, text: &[u8]) -> Result<Address, ArenaError> {
        super::ParsedWriter::own_text_ref(self, kind, text)
    }

    fn kept_text(&mut self, text: &[u8]) -> Result<TextRef, ArenaError> {
        super::ParsedWriter::kept_text(self, text)
    }

    fn shape(&self, kind: KindId) -> Option<super::RecordShape> {
        super::ParsedWriter::shape(self, kind)
    }

    fn span(&mut self, span: Span) -> Result<TextRef, ArenaError> {
        let text = super::ParsedWriter::slice(self, KindId::BLANK, span)?;
        super::ParsedWriter::holds_text(self, text.entry())?;
        Ok(text)
    }
}

/// A record whose walk is open: where it is, the node it is of, and the run
/// of its children so far. `rows` holds the rows still open, each by its
/// entry and the descendant index its subtree ends at; `last` the entry of
/// the child met last; `early` the records of children whose walks ended
/// before the walk met them; `met` each row's node with its entry, in the
/// order the walk met them.
struct OpenRun {
    at: Address,
    index: Option<NodeIndex>,
    facts: Option<NodeFacts>,
    entries: Vec<RunEntry>,
    rows: Vec<(usize, u32)>,
    last: Option<(NodeIndex, usize)>,
    early: Vec<(NodeIndex, Address, Option<Edges>)>,
    met: Vec<(NodeIndex, u32)>,
    /// What placing reads of each entry, entry for entry.
    beside: Vec<Beside>,
    /// For each child that is a list with a record of its own, by its
    /// entry: where the nodes an extra leading it and one trailing it are
    /// placed on are kept (`OpenRun::edges`).
    passes: Vec<(usize, Edges)>,
    /// The levels the node's own kind and the nodes met under it open net
    /// of those they close, and the node's own share of that.
    depth: i32,
    own: i32,
    /// Whether the node is an extra or an `ERROR`, or lies under one: an
    /// entry a side holds whole, under which nothing is placed.
    within: bool,
    /// Each unit whose row is not written, by its entry, with its slot's
    /// word and its item in that slot.
    units: Vec<(usize, u32, crate::types::ItemIndex)>,
    /// How many written entries come before each entry, and last how many
    /// are written; none until the walk asks.
    numbers: Vec<u32>,
    /// Whether `numbers` counts the entries met so far.
    numbered: bool,
    /// The site of the cell naming the record's own node, if one does.
    at_site: Option<CellSite>,
    /// The slot of the cell its holder names the record in, where its walk
    /// was handed one (`Hydration::draft`), which states the record's field
    /// (`OpenRun::states`).
    cell: Option<CellShape>,
    /// Each child record a cell of the record names, with the cell's site,
    /// in the order the walk writes the cells until `leave_named_out` puts
    /// them in address order.
    named: Vec<(CellSite, Address)>,
    /// Each node an item of the record's lists sets apart from the item
    /// after it (`Hydration::set_apart`), as this run names it, with the
    /// blank line's kind and where the item ends: the record's end names it
    /// as the written run does (`Hydration::end_apart`).
    apart: Vec<(super::NodeSite, crate::layout_kinds::LayoutKinds)>,
    /// The entries at the top of the run, in run order: each one met with no
    /// row open (`OpenRun::meet`), with the site of the cell naming it where
    /// it is a child record a cell names, once `leave_named_out` finds it.
    tops: Vec<(usize, Option<CellSite>)>,
    /// Whether a leaf cell of the record states a row of its run
    /// (`Beside::stated`).
    stated: bool,
}

/// Room a read's hydration reuses from the reads before it on one engine:
/// the runs its walks used, at most `RUNS` of them, each vector holding
/// room for at most `ITEMS` items.
#[derive(Default)]
pub struct HydrationRoom {
    runs: Vec<OpenRun>,
}

impl HydrationRoom {
    const RUNS: usize = 64;
    const ITEMS: usize = 64;

    /// Keeps `runs`, a read's, for the next read, as far as the room's
    /// bounds allow. Only the first `opened` can hold more than the bounds:
    /// the rest are as the last `keep` left them.
    fn keep(&mut self, mut runs: Vec<OpenRun>, opened: usize) {
        runs.truncate(Self::RUNS);
        runs.shrink_to(Self::RUNS);
        for run in runs.iter_mut().take(opened) {
            run.trim(Self::ITEMS);
        }
        self.runs = runs;
    }
}

impl OpenRun {
    /// The run of the record at `at`.
    fn new(at: Address, entering: Option<(NodeIndex, NodeFacts)>, own: i32, within: bool) -> OpenRun {
        OpenRun { at, index: entering.map(|(index, _)| index), facts: entering.map(|(_, facts)| facts), entries: Vec::new(), rows: Vec::new(), last: None, early: Vec::new(), beside: Vec::new(), passes: Vec::new(), met: Vec::new(), depth: own, own, within, units: Vec::new(), numbers: Vec::new(), numbered: false, at_site: None, cell: None, named: Vec::new(), apart: Vec::new(), tops: Vec::new(), stated: false }
    }

    /// This run, whose walk ended, emptied in place as the run of the record
    /// at `at`, keeping its vectors' room.
    fn reset(&mut self, at: Address, entering: Option<(NodeIndex, NodeFacts)>, own: i32, within: bool) {
        self.entries.clear();
        self.rows.clear();
        self.early.clear();
        self.beside.clear();
        self.passes.clear();
        self.met.clear();
        self.units.clear();
        self.numbers.clear();
        self.named.clear();
        self.apart.clear();
        self.tops.clear();
        (self.at, self.index, self.facts, self.last) = (at, entering.map(|(index, _)| index), entering.map(|(_, facts)| facts), None);
        (self.depth, self.own, self.within, self.numbered, self.at_site, self.cell, self.stated) = (own, own, within, false, None, None, false);
    }

    /// Gives back each vector's room past `items` items, emptying a vector
    /// holding more: a run whose walk ended holds nothing a later read
    /// consults (`OpenRun::reset`).
    fn trim(&mut self, items: usize) {
        fn trim<T>(vector: &mut Vec<T>, items: usize) {
            if vector.capacity() > items {
                vector.clear();
                vector.shrink_to(items);
            }
        }
        trim(&mut self.entries, items);
        trim(&mut self.rows, items);
        trim(&mut self.early, items);
        trim(&mut self.met, items);
        trim(&mut self.beside, items);
        trim(&mut self.passes, items);
        trim(&mut self.units, items);
        trim(&mut self.numbers, items);
        trim(&mut self.named, items);
        trim(&mut self.apart, items);
        trim(&mut self.tops, items);
    }

    /// Whether the record's slot and its kind state every fact of its node,
    /// `facts`, so its side record keeps none: a record its walk was handed
    /// the slot of (`cell`), under no extra or `ERROR`, of the kind its
    /// facts name, `kind`, with no alias, no extra or `MISSING` and holding
    /// no error, its field its slot's, and named, as every record a slot
    /// holds is.
    fn states(&self, facts: NodeFacts, kind: KindId) -> bool {
        self.cell.is_some_and(|cell| {
            !self.within
                && facts.alias.is_none()
                && !(facts.extra || facts.missing || facts.holds_error)
                && facts.kind == kind
                && facts.field == cell.field
                && facts.named
        })
    }

    /// Whether the entry at `entry` is written: a row the run holds or a
    /// cell states, or a record the run or a cell names.
    fn writes(&self, entry: usize) -> bool {
        self.beside[entry].kept
    }

    /// Whether the written run holds the entry at `entry`: one written that
    /// no cell states in its place (`Beside::in_cell`).
    fn in_run(&self, entry: usize) -> bool {
        self.writes(entry) && !self.beside[entry].in_cell
    }

    /// Leaves out of the written run each entry a cell of the record states
    /// in its place, which a reader finds from its cell, after the run's
    /// entries that end at or before its start (`RunNodes::list_cell`): the
    /// entry of each child record a cell names (`named`), and the row of each
    /// leaf its cell states (`Beside::stated`), in a record that lies under
    /// no extra or `ERROR` (`within`), holds no error, and
    /// writes each row at the top of its run, describing a cell, neither a
    /// `MISSING` node, an extra nor holding an error. Every entry stays where
    /// the cells, in their render body's order (`RecordShape::order`), name
    /// the entries at the run's top in another order than the run holds
    /// them, or name a record the run holds below its top; and an entry stays
    /// where the reader would take the entry the run holds after it first:
    /// one ending at or before its start, or a row holding entries that
    /// starts there or before.
    fn leave_named_out(&mut self, shape: Option<super::RecordShape>) {
        let rows = self.stated && !(self.within || self.facts.is_some_and(|facts| facts.holds_error));
        let Some(shape) = shape.filter(|_| rows || !self.named.is_empty()) else { return };
        let mut tops = std::mem::take(&mut self.tops);
        self.named.sort_unstable_by_key(|&(_, at)| at);
        #[cfg(feature = "read-debug-checks")]
        {
            let (mut entry, mut kept) = (0, tops.iter());
            while entry < self.entries.len() {
                assert_eq!(kept.next().map(|&(top, _)| top), Some(entry), "the entries a run's walk met with no row open are the run's top");
                let inside = match self.entries[entry] {
                    RunEntry::Row { inner, .. } => inner as usize,
                    RunEntry::Record { .. } => 0,
                };
                assert!(self.beside[entry].top && self.beside[entry + 1..entry + 1 + inside].iter().all(|beside| !beside.top), "an entry is marked at the top where it is one");
                entry += 1 + inside;
            }
            assert!(kept.next().is_none(), "the entries a run's walk met with no row open are the run's top");
        }
        let rows = rows
            && (0..self.entries.len()).all(|entry| match self.entries[entry] {
                RunEntry::Row { facts, site, .. } if self.writes(entry) => site.is_some() && !(facts.missing || facts.holds_error || facts.extra) && self.beside[entry].top,
                _ => true,
            });
        let (mut last, mut in_order, mut at_top) = (None, true, 0);
        for (entry, named) in &mut tops {
            let site = match self.entries[*entry] {
                RunEntry::Record { at } => {
                    *named = self.named.binary_search_by_key(&at, |&(_, at)| at).ok().map(|found| self.named[found].0);
                    at_top += usize::from(named.is_some());
                    *named
                }
                RunEntry::Row { site, .. } if self.writes(*entry) => site,
                RunEntry::Row { .. } => None,
            };
            let Some(site) = site else { continue };
            match shape.ranks.get(site.word as usize) {
                Some(&rank) if rank < super::RecordShape::RANKED_TWICE && last.is_none_or(|last| last <= (rank, site.item)) => last = Some((rank, site.item)),
                _ => {
                    in_order = false;
                    break;
                }
            }
        }
        if in_order && at_top == self.named.len() {
            let mut next: Option<usize> = None;
            for &(entry, named) in tops.iter().rev() {
                if !self.writes(entry) {
                    continue;
                }
                let span = self.beside[entry].span;
                let read_first = next.is_some_and(|after| {
                    let after_span = self.beside[after].span;
                    after_span.end <= span.start || (after_span.start <= span.start && self.holds_written(after))
                });
                let stated = match self.entries[entry] {
                    RunEntry::Record { .. } => named.is_some(),
                    RunEntry::Row { .. } => rows && self.beside[entry].stated,
                };
                if stated && !read_first {
                    self.beside[entry].in_cell = true;
                } else {
                    next = Some(entry);
                }
            }
            self.numbered = false;
        }
        self.tops = tops;
    }


    /// Whether the entry at `entry` is a row holding a written entry.
    fn holds_written(&self, entry: usize) -> bool {
        matches!(self.entries[entry], RunEntry::Row { inner, .. } if (entry + 1..entry + 1 + inner as usize).any(|inside| self.writes(inside)))
    }

    /// The flanks of the record's node, the root of `text`: the gap kinds
    /// beside the first and the last child it was met with that is an item,
    /// an extra or an `ERROR`, a separator and a fixed token being none, or
    /// beside its text for an `ERROR`, as a tree's root has them
    /// (`Backing::flanks`).
    fn flanks(&self, text: &[u8]) -> crate::layout_kinds::Flanks {
        if self.facts.is_some_and(|facts| facts.kind == KindId::ERROR) {
            return crate::layout_kinds::Flanks::around(text);
        }
        let mut standing = self.tops.iter().map(|&(entry, _)| entry).filter(|&entry| self.writes(entry) || self.dropped_unit(entry)).map(|entry| self.beside[entry].span);
        let Some(first) = standing.next() else { return crate::layout_kinds::Flanks::default() };
        crate::layout_kinds::Flanks::beside(text, first.start, standing.next_back().unwrap_or(first).end)
    }

    /// Counts the words of the written entries before each entry, once the
    /// entries it counts are met.
    fn number(&mut self) {
        if self.numbered {
            return;
        }
        let mut numbers = std::mem::take(&mut self.numbers);
        numbers.clear();
        numbers.reserve(self.entries.len() + 1);
        let mut written = 0;
        for entry in 0..self.entries.len() {
            numbers.push(written);
            if self.in_run(entry) {
                written += self.entries[entry].words();
            }
        }
        numbers.push(written);
        self.numbers = numbers;
        self.numbered = true;
    }

    /// The word of the written run `entry` starts at, counted by
    /// `OpenRun::number`, which every caller runs first.
    fn written_word(&self, entry: usize) -> u32 {
        assert!(self.numbered, "a run's entries are numbered before one is named");
        self.numbers[entry]
    }

    /// The run as the read writes it, compacted in place: the
    /// entries it keeps, each row's `inner` counting the words of the ones it
    /// keeps inside it. The walk over this run has ended.
    fn written_run(&mut self) -> Vec<RunEntry> {
        self.number();
        let mut kept = 0;
        for at in 0..self.entries.len() {
            if !self.in_run(at) {
                continue;
            }
            self.entries[kept] = match self.entries[at] {
                RunEntry::Row { facts, span, inner, site } => RunEntry::Row { facts, span, inner: self.written_word(at + 1 + inner as usize) - self.written_word(at + 1), site },
                record @ RunEntry::Record { .. } => record,
            };
            kept += 1;
        }
        self.entries.truncate(kept);
        std::mem::take(&mut self.entries)
    }

    /// The entry the node at descendant index `row` was met as.
    fn entry_of(&self, row: NodeIndex) -> Option<usize> {
        self.met.binary_search_by_key(&row, |&(index, _)| index).ok().map(|found| self.met[found].1 as usize)
    }

    /// The last entry met is a fixed token or a presence slot's keyword: no
    /// row of it, or of
    /// what lies inside it, is written.
    fn drop_last(&mut self) {
        if let Some(last) = self.beside.last_mut() {
            last.kept = false;
        }
        self.numbered = false;
    }

    /// The entry at `entry`, the last child met with all under it, is a
    /// unit: none of those rows are written.
    fn drop_from(&mut self, entry: usize) {
        for beside in &mut self.beside[entry..] {
            beside.kept = false;
        }
        self.numbered = false;
    }

    /// Whether the entry at `entry`, the last child met with all under it,
    /// is or holds a `MISSING` token, whose text the source doesn't hold.
    fn keeps_unit_row(&self, entry: usize) -> bool {
        (entry..self.entries.len()).any(|at| matches!(self.entries[at], RunEntry::Row { facts, .. } if facts.missing))
    }

    /// Whether the entry at `entry` is a unit whose row is not written.
    fn dropped_unit(&self, entry: usize) -> bool {
        self.units.iter().any(|&(unit, ..)| unit == entry)
    }

    /// Whether a side can be placed on the entry at `entry`: a holder that
    /// is written or is a unit, which keeps its side by its site.
    fn seats(&self, entry: usize) -> bool {
        self.beside[entry].holder && (self.writes(entry) || self.dropped_unit(entry))
    }

    /// The word and bit of the flag whose keyword the entry at `entry` is,
    /// which keeps the flag's sides by its site.
    fn flag_of(&self, entry: usize) -> Option<(u32, u8)> {
        match self.beside[entry].presence? {
            crate::read::Presence::Flag { word, bit } => Some((word, bit)),
            crate::read::Presence::Count => None,
        }
    }

    /// `site`, whose row of this run an open run names by its entry, as the
    /// written run names it: a row by the word it starts at, a leaf a cell
    /// states in its place and a unit by its cell's site, and none for a
    /// fixed token.
    fn written_site(&self, site: super::NodeSite) -> Option<super::NodeSite> {
        let super::NodeSite::Row { holder, word: entry } = site else { return Some(site) };
        if holder != self.at {
            return Some(site);
        }
        let at = entry as usize;
        if self.in_run(at) {
            return Some(super::NodeSite::Row { holder, word: self.written_word(at) });
        }
        if let (true, RunEntry::Row { site: Some(cell), .. }) = (self.writes(at), self.entries[at]) {
            return Some(super::NodeSite::Leaf(crate::trivia_store::Site { holder, word: cell.word, item: crate::types::ItemIndex(cell.item) }));
        }
        self.units.iter().find(|&&(unit, ..)| unit == at).map(|&(_, word, item)| super::NodeSite::Unit(crate::trivia_store::Site { holder, word, item }))
    }

    /// Closes each open row whose subtree ends at or before `index`: the
    /// entries after it so far are the ones inside it.
    fn close_to(&mut self, index: u32) {
        while let Some(&(entry, end)) = self.rows.last() {
            if end > index {
                break;
            }
            self.rows.pop();
            let inside = crate::types::narrow(self.entries.len() - entry - 1);
            if let RunEntry::Row { inner, .. } = &mut self.entries[entry] {
                *inner = inside;
            }
        }
    }

    /// Adds the node `kid` the walk met, with `facts`: the record its walk
    /// already wrote, else its row.
    fn meet(&mut self, kid: &crate::nodes::Kid, facts: NodeFacts, depth: i32, beside: Beside) {
        self.close_to(kid.index.get());
        if self.index == Some(kid.index) {
            return;
        }
        if let Some(found) = self.early.iter().position(|&(index, ..)| index == kid.index) {
            let (_, at, edges) = self.early.swap_remove(found);
            let top = self.rows.is_empty();
            if top {
                self.tops.push((self.entries.len(), None));
            }
            self.passes.extend(edges.map(|edges| (self.entries.len(), edges)));
            self.entries.push(RunEntry::Record { at });
            self.beside.push(Beside { top, ..beside });
            self.numbered = false;
            return;
        }
        let kept = self.rows.last().is_none_or(|&(open, _)| self.beside[open].kept);
        let top = self.rows.is_empty();
        self.beside.push(Beside { kept, top, ..beside });
        let entry = self.entries.len();
        if top {
            self.tops.push((entry, None));
        }
        self.numbered = false;
        self.entries.push(RunEntry::Row { facts, span: kid.span(), inner: 0, site: None });
        self.rows.push((entry, kid.index.get() + kid.count));
        self.last = Some((kid.index, entry));
        self.met.push((kid.index, crate::types::narrow(entry)));
        self.depth += depth;
    }

    /// Names the record at `at` of the child at `index`, whose walk ended:
    /// in place of its row when the walk met it last, else kept until the
    /// walk meets it.
    /// `depth` is the child's depth move and `own` its own kind's share,
    /// which this run counted already when it met the child.
    fn name(&mut self, index: Option<NodeIndex>, at: Address, depth: i32, own: i32, edges: Option<Edges>) {
        match (index, self.last) {

            (Some(index), Some((last, entry))) if last == index && entry + 1 == self.entries.len() => {
                self.rows.pop_if(|&mut (open, _)| open == entry);
                self.entries[entry] = RunEntry::Record { at };
                self.numbered = false;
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

    /// Whether the node kept at `site` is a row of this record its node keeps
    /// as a fixed token or a presence slot's keyword.
    fn keeps_as_fixed_token_or_presence(&self, site: super::NodeSite) -> bool {
        matches!(site, super::NodeSite::Row { holder, word: entry } if holder == self.at && self.beside[entry as usize].fixed_token_or_presence)
    }

    /// Where the entry at `entry` is kept: its record, else its row here,
    /// named by its entry until `written_site` names it by its word.
    fn site(&self, entry: usize) -> super::NodeSite {
        match self.entries[entry] {
            RunEntry::Record { at, .. } => super::NodeSite::Record(at),
            RunEntry::Row { .. } => super::NodeSite::Row { holder: self.at, word: crate::types::narrow(entry) },
        }
    }

    /// The entries directly under the row at `holder`, or under the
    /// record's node for none, that a side is placed on: no extra, no
    /// `ERROR`, and no content the node shares.
    fn children(&self, holder: Option<usize>) -> impl Iterator<Item = usize> + '_ {
        let (at, end) = match holder {
            None => (0, self.entries.len()),
            Some(holder) => match self.entries[holder] {
                RunEntry::Row { inner, .. } => (holder + 1, holder + 1 + inner as usize),
                RunEntry::Record { .. } => (0, 0),
            },
        };
        let mut next = at;
        let tops = std::iter::from_fn(move || {
            (next < end).then(|| {
                let top = next;
                next += 1 + match self.entries[top] {
                    RunEntry::Row { inner, .. } => inner as usize,
                    RunEntry::Record { .. } => 0,
                };
                top
            })
        });
        tops.filter(|&top| !self.beside[top].aside)
    }

    /// The item a list or wrapper of `kind` spanning `span` passes an extra
    /// on `side` to (`SurfaceKinds::exposes_in_place`): its first or last
    /// holder child (`children`, under the row at `holder` or the record's
    /// node), when that child takes the edge (`SurfaceKinds::takes_edge`).
    fn passed(&self, kind: KindId, span: Span, holder: Option<usize>, leading: bool, kinds: crate::trivia_table::SurfaceKinds) -> Option<usize> {
        use crate::trivia_table::TriviaSide;
        if !kinds.exposes_in_place(kind) {
            return None;
        }
        let mut holders = self.children(holder).filter(|&child| self.seats(child));
        let item = if leading { holders.next() } else { holders.last() }?;
        let beside = &self.beside[item];
        let side = if leading { TriviaSide::Leading } else { TriviaSide::Trailing };
        kinds.takes_edge(beside.kind, beside.span, span, side).then_some(item)
    }

    /// Where the node an extra on a side of the entry at `entry` is placed
    /// on is kept: the entry's own node, or the item its list passes the
    /// extra to.
    fn target(&self, entry: usize, leading: bool, kinds: Option<crate::trivia_table::SurfaceKinds>) -> super::NodeSite {
        if let Some((word, bit)) = self.flag_of(entry) {
            return super::NodeSite::Flag { holder: self.at, word, bit };
        }
        if let Some(&(_, (lead, trail))) = self.passes.iter().find(|&&(passing, _)| passing == entry) {
            return if leading { lead } else { trail };
        }
        if let RunEntry::Record { at, .. } = self.entries[entry] {
            return super::NodeSite::Record(at);
        }
        let beside = &self.beside[entry];
        match kinds.and_then(|kinds| self.passed(beside.kind, beside.span, Some(entry), leading, kinds)) {
            Some(item) => self.target(item, leading, kinds),
            None => self.site(entry),
        }
    }

    /// Where the nodes an extra leading the record's node and one trailing
    /// it are placed on are kept, for a list or a wrapper
    /// (`SurfaceKinds::exposes_in_place`); none for any other node, which
    /// takes them itself.
    fn edges(&self, span: Option<Span>, kinds: Option<crate::trivia_table::SurfaceKinds>) -> Option<Edges> {
        let (facts, span, kinds) = (self.facts?, span?, kinds?);
        if !kinds.exposes_in_place(facts.kind) {
            return None;
        }
        let own = super::NodeSite::Record(self.at);
        let edge = |leading: bool| self.passed(facts.kind, span, None, leading, kinds).and_then(|item| self.written_site(self.target(item, leading, Some(kinds)))).unwrap_or(own);
        Some((edge(true), edge(false)))
    }

    /// `siblings`, the siblings of `children`, as a tree read gives them: a
    /// named child with width holds sides whether or not its row is written
    /// (`Kid::holder`).
    fn read_siblings(&self, children: &[usize], siblings: &[crate::trivia_table::Sibling]) -> Vec<crate::trivia_table::Sibling> {
        children.iter().zip(siblings).map(|(&child, &sibling)| crate::trivia_table::Sibling { holder: self.beside[child].holder || self.flag_of(child).is_some(), ..sibling }).collect()
    }

    /// The facts of the row at `holder`, or of the record's node for none.
    fn holder_facts(&self, holder: Option<usize>) -> Option<NodeFacts> {
        match holder {
            None => self.facts,
            Some(holder) => match self.entries[holder] {
                RunEntry::Row { facts, .. } => Some(facts),
                RunEntry::Record { .. } => None,
            },
        }
    }

    /// Each extra among the children of the record's node and of the rows
    /// under it, on the side of the child it is placed on
    /// (`trivia_table::owner`, its siblings the children around it), the
    /// node that side is kept on its `target`, or the `inner` of the record's
    /// node, where the surface places it there
    /// (`SurfaceKinds::places_inner`), or where the node has an inside and a
    /// tree read places it there too (`read_siblings`). A row's node keeps no
    /// inner side: what lies inside it is in the text it renders. A flag's
    /// keyword is one child, as a dropped unit is, whatever tokens its node
    /// holds.
    fn placed(&self, kinds: Option<crate::trivia_table::SurfaceKinds>, text: &[u8], out: &mut Vec<Placed>) {
        use crate::trivia_table::{owner, Owner, Sibling, TriviaSide};
        if self.within || self.beside.iter().all(|beside| beside.extra.is_none()) {
            return;
        }
        let mut open: Vec<(Option<usize>, usize, Vec<usize>)> = vec![(None, self.entries.len(), Vec::new())];
        let close = |holder: Option<usize>, children: &[usize], out: &mut Vec<Placed>| {
            let siblings: Vec<Sibling> = children
                .iter()
                .map(|&child| {
                    let beside = &self.beside[child];
                    Sibling { span: beside.span, holder: self.seats(child) || self.flag_of(child).is_some(), entry: beside.aside, count: beside.presence == Some(crate::read::Presence::Count), fixed: beside.fixed_token_or_presence && beside.presence.is_none() }
                })
                .collect();
            let inner = kinds.is_none_or(|kinds| self.holder_facts(holder).is_none_or(|facts| kinds.holds_inner(facts.kind, facts.stamped_kind())));
            for (position, &child) in children.iter().enumerate() {
                let (Some(kind), RunEntry::Record { at: extra, .. }) = (self.beside[child].extra, self.entries[child]) else { continue };
                let span = self.beside[child].span;
                let (site, side) = match owner(&siblings[..position], span, kind, &siblings[position + 1..], text, inner) {
                    Owner::Trailing { at } => (self.target(children[at], false, kinds), TriviaSide::Trailing),
                    Owner::Leading { at } => (self.target(children[position + 1 + at], true, kinds), TriviaSide::Leading),
                    Owner::Inner
                        if holder.is_some()
                            || kinds.zip(self.facts).is_some_and(|(kinds, facts)| {
                                let read = || {
                                    let read = self.read_siblings(children, &siblings);
                                    matches!(owner(&read[..position], span, kind, &read[position + 1..], text, inner), Owner::Inner)
                                };
                                !(kinds.places_inner(kind, facts.kind, facts.stamped_kind()) || (kinds.has_inside(facts.kind) && read()))
                            }) =>
                    {
                        continue
                    }
                    Owner::Inner => (super::NodeSite::Record(self.at), TriviaSide::Inner),
                };
                if self.keeps_as_fixed_token_or_presence(site) {
                    continue;
                }
                if let Some(site) = self.written_site(site) {
                    let (before, after) = crate::trivia_table::line_breaks_beside(text, span, kind);
                    out.push(Placed { site, side, extra, kind, span, before, after });
                }
            }
        };
        let mut skip_to = 0;
        for (at, entry) in self.entries.iter().enumerate() {
            if at < skip_to {
                continue;
            }
            while open.len() > 1 && open.last().is_some_and(|&(_, end, _)| end <= at) {
                if let Some((holder, _, children)) = open.pop() {
                    close(holder, &children, out);
                }
            }
            let inner = if let RunEntry::Row { inner, .. } = *entry { inner as usize } else { 0 };
            if !self.writes(at) && inner > 0 {
                if self.dropped_unit(at) || self.flag_of(at).is_some() {
                    skip_to = at + 1 + inner;
                } else {
                    continue;
                }
            }
            if let Some((_, _, children)) = open.last_mut() {
                children.push(at);
            }
            if inner > 0 && self.writes(at) {
                open.push((Some(at), at + 1 + inner, Vec::new()));
            }
        }
        while let Some((holder, _, children)) = open.pop() {
            close(holder, &children, out);
        }
    }
}

/// The extra the cursor stands on (`kid`) walked whole into `N` when `N`
/// reads it as a record (`ReadNode::router`).
fn extra_walk<N: HydrateNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, records: &mut Hydration<'_>, kid: &crate::nodes::Kid) -> Result<bool, HydrateError> {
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
        Self { tree, extras: None, runs: Vec::new(), open: 0, opened: 0, met: None, entering: None, met_at: None, read: None, kinds: None, stamp: None, placed: Vec::new(), text: b"", apart: Vec::new(), places: false, positions: Vec::new(), options: None, tokens: None, slot: None }
    }

    /// The levels a node of `kind` opens (1), closes (-1) or neither, as
    /// the grammar's depth members go; 0 for a walk that stamps none.
    fn depth_of(&self, kind: KindId) -> i32 {
        self.kinds.map_or(0, |kinds| kinds.depth_of(kind))
    }

    /// What navigation reads of `node`, `kid` its facts.
    fn facts_of(&self, kid: &crate::nodes::Kid, node: &crate::tree_sitter::Node<'_>) -> NodeFacts {
        let facts = NodeFacts::of(kid, node.is_missing(), node.has_error() || node.is_missing() || kid.error());
        match self.stamp {
            Some(decided) => NodeFacts { alias: Some(decided(kid.grammar, kid.display)).filter(|kind| *kind != kid.grammar), ..facts },
            None => NodeFacts { alias: None, ..facts },
        }
    }

    /// Tells the hydration the node `at` the walk about to draft a record
    /// stands on, `node`.
    pub fn node(&mut self, at: &crate::nodes::Kid, node: &crate::tree_sitter::Node<'_>) {
        self.entering = Some((at.index, self.facts_of(at, node)));
    }

    /// Writes the record of the extra `kid` the cursor stands on, read whole
    /// as the walk's reader reads it, when the reader reads it as a record:
    /// no cell names an extra, so its tree holds the record. Whether the walk
    /// entered the extra, writing every row under it; not for a leaf extra,
    /// an `ERROR`, an extra its tree already holds, or a hydration whose
    /// walks hold none, whose rows the walk writes itself. Where the
    /// records outlive their tree, an extra no reader reads as a record
    /// gets one the hydration writes itself, as an `ERROR` does
    /// (`Hydration::error`): a header of its kind, and the rows under it as
    /// its run, so a side's node is always a record.
    ///
    /// # Errors
    ///
    /// What the extra's hydration and the arena refuse.
    pub fn extra(&mut self, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, kid: &crate::nodes::Kid) -> Result<bool, HydrateError> {
        let Some(walk) = self.extras else { return Ok(false) };
        if !kid.extra || kid.error() {
            return Ok(false);
        }
        let read = walk(cursor, ctx, self, kid)?;
        if !read && self.met_at == Some(kid.index) {
            self.entering = self.met.map(|facts| (kid.index, facts));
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
        let node = self.entering.map(|(index, _)| index).or(self.met_at);
        let cell = self.slot.take().filter(|&(_, child)| node == Some(child)).map(|(cell, _)| cell);
        let draft = self.open_record(kind, words)?;
        if let Some(open) = self.runs[..self.open].last_mut() {
            open.cell = cell;
        }
        Ok(draft)
    }

    /// `draft`, for any kind a header holds: an `ERROR`'s record is the
    /// hydration's own to write.
    fn open_record(&mut self, kind: KindId, words: u32) -> Result<Draft, HydrateError> {
        if words < HEADER_WORDS || kind == KindId::BLANK {
            return Err(ArenaError::Malformed { what: "record header", word: u32::from(kind.0) }.into());
        }
        let at = self.tree.alloc(words)?;
        self.tree.words_mut(at, 1)?[0] = super::header(kind, 0);
        let entering = self.entering.take().or_else(|| self.met_at.zip(self.met));
        let own = entering.map_or(0, |(_, facts)| self.depth_of(facts.kind));
        let within = self.runs[..self.open].last().is_some_and(|open| open.within) || entering.is_some_and(|(_, facts)| facts.extra || facts.kind == KindId::ERROR);
        match self.runs.get_mut(self.open) {
            Some(run) => run.reset(at, entering, own, within),
            None => self.runs.push(OpenRun::new(at, entering, own, within)),
        }
        self.open += 1;
        self.opened = self.opened.max(self.open);
        Ok(Draft { at, words, in_comment: within && kind != KindId::ERROR })
    }

    /// The cell of `value`, held at `site` of `draft` in a slot of shape
    /// `shape`: a record's address; a unit's kind; a leaf's or captured
    /// text's `TextRef`, of its kind or the blank kind, naming its bytes of
    /// the read's source. The row a leaf or a kept unit's node was met as
    /// records `site` (`Hydration::describe`); a unit that is the record's
    /// own node records none. A record's run notes the child record its cell
    /// names (`OpenRun::named`).
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for a node the record's walk did not meet, and
    /// what writing the `TextRef` or the cell refuses.
    fn held(&mut self, draft: Draft, value: Hydrated, site: CellSite, shape: CellShape) -> Result<CellWord, ArenaError> {
        let none = crate::slot::ChangedEdges::default();
        match value {
            Hydrated::Record { at, .. } => {
                if let Some(open) = self.runs[..self.open].iter_mut().rfind(|open| open.at == draft.at) {
                    open.named.push((site, at));
                }
                CellWord::of(at, none)
            }
            Hydrated::Text { span } => CellWord::of(self.text_ref(draft, KindId::BLANK, span)?, none),
            Hydrated::Leaf { kind, row, span } => {
                self.describe(draft, row, site, Some((kind, shape)))?;
                let text = self.text_ref(draft, kind, span)?;
                if draft.in_comment {
                    self.positions.push((text, span));
                }
                CellWord::of(text, none)
            }
            Hydrated::Unit { kind, row } => {
                if let Some(row) = row.filter(|&row| self.runs[..self.open].iter().rfind(|open| open.at == draft.at).is_none_or(|open| open.index != Some(row))) {
                    self.describe(draft, row, site, None)?;
                }
                CellWord::unit(kind)
            }
        }
    }

    /// The `TextRef` of `kind` for the bytes `span` of the source, which a
    /// cell of `draft` is to name: a slice of the source, or, for a comment's
    /// record and those inside it, a text of its own.
    fn text_ref(&mut self, draft: Draft, kind: KindId, span: Span) -> Result<Address, ArenaError> {
        if !draft.in_comment {
            return self.tree.text_ref(kind, span);
        }
        let text = self.own_text(span)?;
        self.tree.own_text_ref(kind, text)
    }

    /// The bytes `span` of the source, which a comment or an opaque token is
    /// to hold as its own.
    fn own_text(&self, span: Span) -> Result<&'a [u8], ArenaError> {
        self.text.get(span.range()).ok_or(ArenaError::Malformed { what: "a comment's text", word: span.start })
    }

    /// Records that the cell at `site` of `draft` describes the node met at
    /// descendant index `row`: on the record's own row for its own node,
    /// else on the row of its run the node was met as, which keeps it if
    /// the run writes the row; and for a leaf, `leaf`, its `TextRef`'s kind
    /// and its slot's shape, whether the cell states that row
    /// (`Beside::stated`).
    fn describe(&mut self, draft: Draft, row: NodeIndex, site: CellSite, leaf: Option<(KindId, CellShape)>) -> Result<(), ArenaError> {
        let outside = ArenaError::Malformed { what: "cell row outside its holder's run", word: row.0 };
        let open = self.runs[..self.open].iter_mut().rfind(|open| open.at == draft.at).ok_or(outside.clone())?;
        if open.index == Some(row) {
            open.at_site = Some(site);
            return Ok(());
        }
        let entry = open.entry_of(row).ok_or(outside)?;
        if let RunEntry::Row { site: described, facts, .. } = &mut open.entries[entry] {
            *described = Some(site);
            if let Some((kind, cell)) = leaf {
                let stated = facts.alias.is_none() && facts.kind == kind && facts.field == cell.field && facts.named;
                open.beside[entry].stated = stated;
                open.stated |= stated;
            }
        }
        Ok(())
    }

    /// Keeps where the unit `value` sits in
    /// `draft`, at item `item` of the slot at `word`: a unit has no row to
    /// name it.
    fn note_unit(&mut self, draft: Draft, value: Hydrated, word: u32, item: usize) {
        let Hydrated::Unit { row: Some(row), .. } = value else { return };
        let Some(open) = self.runs[..self.open].iter_mut().rfind(|open| open.at == draft.at) else { return };
        if open.index != Some(row) {
            if let Some(entry) = open.entry_of(row).filter(|&entry| !open.writes(entry)) {
                open.units.push((entry, word, crate::types::ItemIndex(crate::types::narrow(item))));
            }
        }
    }

    /// The child a slot just took is `value`: where the read holds it as a
    /// unit, its row and what lies inside it are not written, unless
    /// it is `MISSING` or an extra, an `ERROR` or a `MISSING` token lies
    /// inside it.
    fn took(&mut self, value: &Hydrated) {
        let &Hydrated::Unit { row: Some(row), .. } = value else { return };
        let Some(open) = self.runs[..self.open].last_mut() else { return };
        if open.index != Some(row) {
            if let Some(entry) = open.entry_of(row).filter(|&entry| !open.keeps_unit_row(entry)) {
                open.drop_from(entry);
            }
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
            self.note_unit(draft, value, shape.word, 0);
        }
        let word = value.map(|value| self.held(draft, value, CellSite { word: shape.word, item: 0 }, shape)).transpose()?.unwrap_or(CellWord(0));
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
        for (at, item) in items.iter().enumerate() {
            if let Some(item) = *item {
                self.note_unit(draft, item, shape.word, at);
            }
        }
        if let Some(item) = (crate::types::NodeId::SITE_ITEMS..len).zip(&items[crate::types::NodeId::SITE_ITEMS.min(len) as usize..]).find_map(|(item, value)| matches!(value, Some(Hydrated::Leaf { .. })).then_some(item)) {
            return Err(ArenaError::LeafItemPastNames { item }.into());
        }
        self.set_apart(draft, &items);
        let run = self.tree.alloc(words)?;
        self.tree.words_mut(run, words)?[0] = len;
        for (at, item) in (0..).zip(items) {
            let held = item.map(|item| self.held(draft, item, CellSite { word: shape.word, item: at }, shape)).transpose()?.unwrap_or(CellWord(0));
            self.tree.words_mut(run, words)?[1 + at as usize] = held.0;
        }
        self.tree.words_mut(cell, 1)?[0] = ListCell::word(run)?.0;
        Ok(())
    }

    /// Notes each of `items`, the list of `draft` as its run holds them,
    /// that the source sets apart from the item after it with a blank line
    /// (`list_slots::sets_apart`), the children between the two being the
    /// run's entries there: the node the item passes its trailing side
    /// to (`OpenRun::target`), the item itself or the element its wrapper
    /// exposes, ends that side with the blank line's kind, which the
    /// record's end writes (`end_apart`).
    fn set_apart(&mut self, draft: Draft, items: &[Option<Hydrated>]) {
        let Some(open) = self.runs[..self.open].iter_mut().rfind(|open| open.at == draft.at) else { return };
        let mut unsearched = 0;
        let mut before: Option<usize> = None;
        for item in items.iter().flatten() {
            let entry = match *item {
                Hydrated::Record { at, .. } => open.entries[unsearched..].iter().position(|entry| matches!(*entry, RunEntry::Record { at: held, .. } if held == at)).map(|found| unsearched + found),
                Hydrated::Leaf { row, .. } | Hydrated::Unit { row: Some(row), .. } => open.entry_of(row),
                Hydrated::Unit { row: None, .. } | Hydrated::Text { .. } => None,
            };
            let Some(entry) = entry else { continue };
            unsearched = unsearched.max(entry + 1);
            let Some(last) = before.replace(entry) else { continue };
            let between = open.beside[last + 1..entry].iter().map(|child| (child.span, child.aside));
            if let Some(kind) = crate::list_slots::sets_apart(self.text, open.beside[last].span.end, open.beside[entry].span.start, between) {
                let site = open.target(last, false, self.kinds);
                open.apart.push((site, kind));
            }
        }
    }

    /// Ends the trailing side of each node an item of `run`'s lists sets
    /// apart (`set_apart`) with the blank line's kind, named as the written
    /// run names it: in its header's layout (`HeaderLayout`) when it has a
    /// record, and noted for its side with the kind when it has none.
    ///
    /// # Errors
    ///
    /// What reading or writing an item record's header refuses.
    fn end_apart(run: &mut OpenRun, kept: &mut Vec<(super::NodeSite, crate::layout_kinds::LayoutKinds)>, tree: &mut dyn HydrateInto) -> Result<(), ArenaError> {
        let apart = std::mem::take(&mut run.apart);
        for &(site, kind) in &apart {
            let Some(site) = run.written_site(site) else { continue };
            let super::NodeSite::Record(at) = site else {
                kept.push((site, kind));
                continue;
            };
            super::rewrite_layout(tree.words_mut(at, 1)?, |layout| layout.trailing = kind)?;
        }
        run.apart = apart;
        run.apart.clear();
        Ok(())
    }

    /// The facts of the node `cursor` stands on (`Kid::at`), met by the
    /// record open over it. An `ERROR`'s record is written as it is met
    /// (`Hydration::error`).
    ///
    /// # Errors
    ///
    /// What writing an `ERROR`'s record refuses.
    pub fn meet(&mut self, cursor: &TreeCursor<'_>) -> Result<crate::nodes::Kid, HydrateError> {
        let node = cursor.node();
        let kid = crate::nodes::Kid::of(&node, crate::read::index_of(cursor), crate::read::field_id(cursor));
        if let Some(tokens) = &mut self.tokens {
            tokens.meet(&kid, &node);
        }
        let facts = self.facts_of(&kid, &node);
        let depth = self.depth_of(kid.grammar);
        let aside = kid.entry();
        let kind = if kid.error() { KindId::ERROR } else { facts.stamped_kind() };
        let beside = Beside { kind: kid.grammar, holder: kid.holder(), aside, extra: aside.then_some(kind), span: kid.span(), fixed_token_or_presence: false, presence: None, kept: true, top: false, stated: false, in_cell: false };
        if let Some(open) = self.runs[..self.open].last_mut() {
            open.meet(&kid, facts, depth, beside);
        }
        self.met = Some(facts);
        self.met_at = Some(kid.index);
        if kid.error() {
            self.error(&kid, &node, facts)?;
        }
        Ok(kid)
    }

    /// The record of the `ERROR` `node`, `kid` and `facts` what was read of
    /// it: its text whole, so no node under it is met. What follows it is
    /// indented by the levels that text opens net of those it closes, so its
    /// record holds them as any other's does.
    fn error(&mut self, kid: &crate::nodes::Kid, node: &crate::tree_sitter::Node<'_>, facts: NodeFacts) -> Result<Address, HydrateError> {
        self.entering = Some((kid.index, facts));
        let draft = self.open_record(KindId::ERROR, HEADER_WORDS)?;
        let depth = self.depth_under(kid, node);
        if let Some(run) = self.runs[..self.open].last_mut() {
            run.depth += depth;
        }
        self.finish(draft, kid.span(), parsed_side(None, None), KindId::ERROR)?;
        Ok(draft.at)
    }

    /// The levels the nodes under `node`, whose facts are `kid`, open net of
    /// those they close (`Hydration::depth_of`), found by a walk of them only
    /// where the grammar has depth members.
    fn depth_under(&self, kid: &crate::nodes::Kid, node: &crate::tree_sitter::Node<'_>) -> i32 {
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
    /// slots `presences`) has no cell, so no side is placed on it.
    /// No row is written for that node or for a separator.
    pub fn role(&mut self, route: crate::read::Route, presences: &[Option<crate::read::Presence>]) {
        let Some(open) = self.runs[..self.open].last_mut() else { return };
        let fixed = route.keeps_as_fixed_token_or_presence(presences);
        if fixed {
            if let Some(beside) = open.beside.last_mut() {
                beside.fixed_token_or_presence = true;
                beside.presence = route.presence(presences);
            }
        }
        if fixed || matches!(route, crate::read::Route::Separator { .. }) {
            open.drop_last();
        }
    }

    /// Hands the facts of the source's bytes to its records' end, every
    /// token met.
    fn keep_facts(&mut self) {
        if let Some(tokens) = self.tokens.take() {
            self.tree.keep_facts(tokens.facts());
        }
    }

    /// Writes the row of every node under the one `cursor` stands on, `kid`:
    /// a subtree the walk does not enter. What an `ERROR` holds is its text
    /// and gets none (`Hydration::error`). The cursor ends where it started.
    ///
    /// # Errors
    ///
    /// What writing a row refuses.
    pub fn meet_under(&mut self, cursor: &mut TreeCursor<'_>, kid: &crate::nodes::Kid) -> Result<(), HydrateError> {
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
    /// names the bytes `span` of the source. That of a comment's record, or
    /// of one inside a comment, names none, and `span` is its position
    /// (`SideRecord::positions`). A directive's and an opaque token's name
    /// the text they keep, and `span` is their position too.
    ///
    /// # Errors
    ///
    /// What the arena refuses.
    pub fn finish(&mut self, draft: Draft, span: Span, side: SideRecord, kind: KindId) -> Result<Hydrated, HydrateError> {
        let opened = |open: &[OpenRun], at: Address| open.iter().rposition(|open| open.at == at);
        let shape = self.tree.shape(kind);
        if shape.is_none() && kind != KindId::ERROR {
            return Err(ArenaError::Malformed { what: "a parsed record of a kind with no shape", word: u32::from(kind.0) }.into());
        }
        let mut keeps_text = false;
        let at = if side.opaque_token || (draft.in_comment && shape.is_some_and(|shape| !shape.cells.is_empty())) {
            self.positions.push((draft.at, span));
            keeps_text = side.opaque_token || self.options.is_some_and(|options| options.kind_has(kind, crate::options::KindFlags::KEEPS_TEXT));
            keeps_text.then(|| self.own_text(span).and_then(|text| self.tree.kept_text(text))).transpose()?
        } else {
            Some(self.tree.span(span)?)
        };
        let side = SideRecord { keeps_text, ..side };
        let found = opened(&self.runs[..self.open], draft.at);
        let names_read = if found.is_some() { self.read.is_some() } else { side.read.is_some() };
        let side = match found {
            Some(found) => {
                self.open = found;
                let (holders, ended) = self.runs.split_at_mut(found);
                let run = &mut ended[0];
                run.close_to(u32::MAX);
                run.leave_named_out(shape);
                run.number();
                Self::end_apart(run, &mut self.apart, &mut *self.tree)?;
                let edges = if self.places {
                    run.placed(self.kinds, self.text, &mut self.placed);
                    run.edges(Some(span), self.kinds)
                } else {
                    None
                };
                let holder = holders.last_mut();
                let parent = holder.as_ref().map(|holder| holder.at);
                if let Some(holder) = holder {
                    holder.name(run.index, draft.at, run.depth, run.own, edges);
                }
                let flanks = if parent.is_none() && self.read.is_some() {
                    self.tree.keep_positions(std::mem::take(&mut self.positions));
                    run.flanks(self.text)
                } else {
                    crate::layout_kinds::Flanks::default()
                };
                for at in 0..run.entries.len() {
                    if let RunEntry::Record { at: record } = run.entries[at] {
                        if !run.writes(at) {
                            self.tree.leaves_unwritten(record);
                        }
                    }
                }
                let entries = run.written_run();
                let node = run.facts.filter(|&facts| !run.states(facts, kind));
                let record = SideRecord { at, parent, node, flanks, read: self.read, depth: run.depth, run: entries, at_site: run.at_site, ..side };
                let at = record.write_in(&mut *self.tree);
                run.entries = record.run;
                at?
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

/// The child the cursor is on, as its holder's slot of shape `shape` holds
/// it: the record the child opens takes the slot (`Hydration::draft`).
fn hydrate_value<T: HydrateNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, records: &mut Hydration<'_>, shape: CellShape) -> Result<Hydrated, HydrateError> {
    records.slot = Some((shape, crate::read::index_of(cursor)));
    let value = crate::stack::grown(|| T::hydrate(cursor, ctx, &mut *records));
    records.slot = None;
    let value = value?;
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
pub fn hydrate_wrapped<T: HydrateNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, records: &mut Hydration<'_>, shape: CellShape, unwrapped: HydrateError) -> Result<Hydrated, HydrateError> {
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
            content = Some(hydrate_value::<T>(cursor, ctx, records, shape));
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
    /// Takes the child the cursor is on into `held`, for the cell of the
    /// slot of shape `shape`.
    ///
    /// # Errors
    ///
    /// A second child of a single slot, and what the child's hydration
    /// refuses.
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, shape: CellShape, records: &mut Hydration<'_>) -> Result<(), HydrateError>;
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
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, shape: CellShape, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        one(held, at, || hydrate_value::<T>(cursor, ctx, records, shape))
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
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, shape: CellShape, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        one(held, at, || hydrate_value::<T>(cursor, ctx, records, shape))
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
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, _: SlotSite, shape: CellShape, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        held.push(hydrate_value::<T>(cursor, ctx, records, shape)?);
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
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, shape: CellShape, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        <Vec<SlotValue<T, A>> as HydrateSlot>::take_held(held, cursor, ctx, at, shape, records)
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
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, _: SlotSite, shape: CellShape, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        held.push(hydrate_value::<T>(cursor, ctx, records, shape)?);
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
    fn take_held(held: &mut Self::Held, cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, at: SlotSite, shape: CellShape, records: &mut Hydration<'_>) -> Result<(), HydrateError> {
        <Vec<Option<SlotValue<T, A>>> as HydrateSlot>::take_held(held, cursor, ctx, at, shape, records)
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
/// `kinds`, each run holding the slot content and trivia its cells cannot
/// state: the root's record, `None` when it has none. The facts of the
/// source's bytes, whose layout is `whitespace`'s, go to `into` too. Each
/// extra and `ERROR` it places goes to `placed`, and where each list item
/// the source sets apart is kept to `apart`.
///
/// # Errors
///
/// What the hydration refuses; what it wrote before stays written.
#[allow(clippy::too_many_arguments, reason = "the walk's inputs and the two lists it hands back")]
pub fn hydrate_whole<N: HydrateNode>(cursor: &mut TreeCursor<'_>, ctx: &mut ReadCtx<'_>, read: Option<Address>, kinds: crate::trivia_table::SurfaceKinds, whitespace: &'static crate::render::WhitespaceTable, into: &mut dyn HydrateInto, placed: &mut Vec<Placed>, apart: &mut Vec<(super::NodeSite, crate::layout_kinds::LayoutKinds)>, room: &mut HydrationRoom) -> Result<Option<Address>, HydrateError> {
    crate::read::goto(cursor, NodeIndex::ROOT);
    let places = kinds.named_extras || cursor.node().has_error();
    let records = &mut Hydration { extras: Some(extra_walk::<N>), read, kinds: Some(kinds), stamp: Some(ctx.decided_kind), text: ctx.source.as_bytes(), places, options: ctx.read_options, tokens: Some(crate::byte_facts::Tokens::new(ctx.source.as_bytes(), whitespace, ctx.read_options)), runs: std::mem::take(&mut room.runs), ..Hydration::new(into) };
    records.meet(cursor)?;
    ctx.begin_read();
    ctx.at = None;
    let root = N::hydrate(cursor, ctx, records);
    room.keep(std::mem::take(&mut records.runs), records.opened);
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
    let (kid, node) = (crate::nodes::Kid::at(cursor), cursor.node());
    if let Some(tokens) = &mut records.tokens {
        tokens.meet(&kid, &node);
    }
    let facts = records.facts_of(&kid, &node);
    let Span { start, end } = Span::whole(ctx.source);
    let root = records.error(&crate::nodes::Kid { start, end, ..kid }, &node, facts)?;
    records.keep_facts();
    Ok(root)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::{BodySlot, RecordShape};

    /// A record shape of `cells` one-word cells, at words 2 on, its render
    /// body writing them in `order`, each an index of its cells.
    fn shape(cells: u32, order: &[u8]) -> RecordShape {
        let cells: &'static [CellShape] = Box::leak((0..cells).map(|cell| CellShape { word: 2 + cell, key: "_cell", ..CellShape::BARE }).collect::<Vec<_>>().into_boxed_slice());
        let order: &'static [BodySlot] = Box::leak(order.iter().map(|&cell| BodySlot::Cell(cell)).collect::<Vec<_>>().into_boxed_slice());
        let unranked = RecordShape { words: 2 + u32::try_from(cells.len()).expect("a few cells"), cells, order, ..RecordShape::BARE };
        let mut ranks = vec![0; unranked.words as usize];
        unranked.rank_words(&mut ranks);
        RecordShape { ranks: Box::leak(ranks.into_boxed_slice()), ..unranked }
    }

    /// What placing reads of a child at `at` of a run, written.
    fn beside(at: u32) -> Beside {
        Beside { kind: KindId(7), holder: true, aside: false, extra: None, span: Span { start: 2 * at, end: 2 * at + 1 }, fixed_token_or_presence: false, presence: None, kept: true, top: true, stated: false, in_cell: false }
    }

    /// A run whose entries are child records at its top, in the order the
    /// walk met them, each named by the cell at the site (word, item) `sites`
    /// gives it.
    fn run_naming(sites: &[(u32, u32)]) -> OpenRun {
        let mut run = OpenRun::new(Address(1), None, 0, false);
        for (at, &(word, item)) in (0..).zip(sites) {
            let record = Address(100 + at);
            run.tops.push((run.entries.len(), None));
            run.entries.push(RunEntry::Record { at: record });
            run.beside.push(beside(at));
            run.named.push((CellSite { word, item }, record));
        }
        run
    }

    /// Which entries of `run` its cells state in their place once it leaves
    /// out those of `shape`.
    fn left_out(mut run: OpenRun, shape: RecordShape) -> Vec<bool> {
        run.leave_named_out(Some(shape));
        run.beside.iter().map(|beside| beside.in_cell).collect()
    }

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

    #[test]
    fn records_the_cells_name_in_their_render_body_s_order_are_left_out_of_the_run() {
        assert_eq!(left_out(run_naming(&[(2, 0), (3, 0), (4, 0)]), shape(3, &[0, 1, 2])), [true; 3]);
        assert_eq!(left_out(run_naming(&[(3, 0), (2, 0), (4, 0)]), shape(3, &[1, 0, 2])), [true; 3], "the body's order, not the cells'");
        assert_eq!(left_out(run_naming(&[(2, 0), (2, 1), (2, 2)]), shape(1, &[0])), [true; 3], "a list's items in item order");
        assert_eq!(left_out(run_naming(&[(2, 0), (3, 0)]), shape(3, &[0, 1, 2, 2])), [true; 2], "a word the body names twice that no entry is named by");
    }

    #[test]
    fn records_are_left_out_where_their_cells_are_written_in_another_order_than_the_records() {
        let mut run = run_naming(&[(2, 0), (3, 0), (4, 0)]);
        run.named.reverse();
        assert_eq!(left_out(run, shape(3, &[0, 1, 2])), [true; 3]);
    }

    #[test]
    fn every_entry_stays_where_the_cells_name_the_run_s_top_in_another_order() {
        assert_eq!(left_out(run_naming(&[(3, 0), (2, 0), (4, 0)]), shape(3, &[0, 1, 2])), [false; 3]);
        assert_eq!(left_out(run_naming(&[(2, 1), (2, 0)]), shape(1, &[0])), [false; 2], "a list's items out of item order");
        assert_eq!(left_out(run_naming(&[(2, 0), (3, 0)]), shape(2, &[0, 1, 0])), [false; 2], "a word the body names twice");
        assert_eq!(left_out(run_naming(&[(2, 0), (3, 0)]), shape(2, &[0])), [false; 2], "a word the body does not name");
    }

    #[test]
    fn every_entry_stays_where_a_named_record_lies_below_the_run_s_top() {
        let mut run = OpenRun::new(Address(1), None, 0, false);
        let facts = NodeFacts { kind: KindId(8), field: None, alias: None, named: true, extra: false, missing: false, holds_error: false };
        run.tops.push((0, None));
        run.entries.push(RunEntry::Row { facts, span: Span { start: 0, end: 4 }, inner: 1, site: None });
        run.beside.push(beside(0));
        run.entries.push(RunEntry::Record { at: Address(100) });
        run.beside.push(Beside { top: false, ..beside(1) });
        run.named.push((CellSite { word: 2, item: 0 }, Address(100)));
        assert_eq!(left_out(run, shape(1, &[0])), [false; 2]);
    }

    #[test]
    fn a_room_keeps_a_bounded_number_of_runs_each_holding_bounded_room() {
        let mut room = HydrationRoom::default();
        let runs = (0..2 * HydrationRoom::RUNS).map(|at| {
            let mut run = OpenRun::new(Address(crate::types::narrow(at)), None, 0, false);
            run.entries.reserve(4 * HydrationRoom::ITEMS);
            run.beside.reserve(4 * HydrationRoom::ITEMS);
            run.met.reserve(4 * HydrationRoom::ITEMS);
            run
        });
        room.keep(runs.collect(), 2 * HydrationRoom::RUNS);
        assert_eq!(room.runs.len(), HydrationRoom::RUNS);
        assert!(room.runs.iter().all(|run| run.entries.capacity() <= HydrationRoom::ITEMS && run.beside.capacity() <= HydrationRoom::ITEMS && run.met.capacity() <= HydrationRoom::ITEMS));
    }

    #[test]
    fn a_room_keeps_bounded_room_after_a_read_wider_and_deeper_than_its_bounds() {
        let mut room = HydrationRoom::default();
        let mut runs = Vec::with_capacity(4 * HydrationRoom::RUNS);
        runs.extend((0..2 * HydrationRoom::RUNS).map(|at| {
            let mut run = OpenRun::new(Address(crate::types::narrow(at)), None, 0, false);
            run.tops.extend((0..4 * HydrationRoom::ITEMS).map(|entry| (entry, None)));
            run
        }));
        room.keep(runs, 2 * HydrationRoom::RUNS);
        assert!(room.runs.capacity() <= HydrationRoom::RUNS);
        assert!(room.runs.iter().all(|run| run.tops.is_empty() && run.tops.capacity() <= HydrationRoom::ITEMS));
    }

    #[test]
    fn leaving_named_records_out_takes_time_linear_in_the_cells_naming_them() {
        crate::arena::growth::assert_linear("leaving out the records a record's cells name", [64, 256], |cells| {
            let order: Vec<u8> = (0..cells).map(|cell| u8::try_from(cell).expect("at most 256 cells")).collect();
            let shape = shape(cells, &order);
            let mut run = run_naming(&(0..cells).map(|cell| (2 + cell, 0)).collect::<Vec<_>>());
            let start = std::time::Instant::now();
            for _ in 0..200 {
                run.leave_named_out(Some(shape));
            }
            let took = start.elapsed();
            assert!(run.beside.iter().all(|beside| beside.in_cell));
            took
        });
    }
}
