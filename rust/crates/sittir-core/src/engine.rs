//! Shared native engine state for grammar-specific N-API bindings.
//!
//! Grammar crates provide a small [`EngineGrammar`] adapter for parser setup,
//! template hash lookup, and render dispatch. This module owns the generic
//! parse/read/render/edit state machine so `sittir-{lang}` crates stay
//! thin and grammar-owned.
//!
//! ## Engine / `ParsedTree` split
//!
//! `Engine<G>` is stateless (parser + grammar config). Parsing returns a
//! `ParsedTree<G>` that owns the tree, its source and what the source infers. A handle names a
//! node by its tree's id and its descendant index, re-resolved through a
//! cursor on each access — no lifetime-erasure needed.

use crate::tree_sitter;
use crate::heap::HeapBytes;
use crate::nodes::{Kid, Navigation, Nodes, Step, TreeNodes, Visit};
use crate::options::ResolvedOptions;
use crate::query::{Address, DescendantBatch, Plan, QueryCoordinate, QueryItem};
use crate::read::SideEntry;
use crate::types::Span;
use crate::render::SourceTable;
use crate::slot::{NodeCoordinate, SlotValue};
use crate::trivia::{FromTriviaText, TriviaEntry, TriviaText};
use crate::trivia_store::TriviaStore;
use crate::trivia_table::{Placement, TriviaSide};
use crate::types::{ChildPosition, KindId, NodeIndex, TreeHandle, TreeId};
use std::collections::HashMap;
use std::sync::Arc;

/// Grammar-specific hooks used by the shared native engine.
pub trait EngineGrammar: Copy {
    fn configure_parser(self, parser: &mut tree_sitter::Parser) -> Result<(), String>;
    fn render_module_hash(self) -> &'static str;
    /// The name of a kind of this grammar, for messages that name one.
    fn kind_name(kind: KindId) -> &'static str;
    /// The kind a node with a grammar id and a display id stamps: the display
    /// id where this grammar claims the node by it or relaxes the keyword
    /// into its word rule, the grammar id everywhere else.
    fn decided_kind(self) -> fn(KindId, KindId) -> KindId;
    /// The grammar's trivia type: what a side of a parsed node holds.
    type Trivia: crate::trivia::FromTriviaText + crate::trivia::TriviaItem;
    /// The grammar's whitespace table.
    const WHITESPACE: &'static crate::render::WhitespaceTable;
    /// The grammar's layout kinds, the whitespace table's domain.
    const LAYOUT_KINDS: &'static [KindId];
    /// The grammar's whitespace table, and its layout kinds (the table's domain).
    fn whitespace(self) -> (&'static crate::render::WhitespaceTable, &'static [KindId]) {
        (Self::WHITESPACE, Self::LAYOUT_KINDS)
    }
    /// The grammar's surface kinds the trivia placement reads
    /// (`Placement`).
    fn surface_kinds(self) -> crate::trivia_table::SurfaceKinds;
    /// The grammar's option tables: each site's arms and the address an
    /// options object names it by.
    fn option_tables(self) -> &'static crate::options::OptionTables;
    /// The record a node of `kind` is written as (`RecordCells::shape` of
    /// the grammar's node); none for a kind that has no record, and for a
    /// grammar with no records.
    #[cfg(feature = "arena")]
    #[must_use]
    fn shape(kind: KindId) -> Option<crate::arena::RecordShape> {
        let _ = kind;
        None
    }
    /// Whether `kind` is a named kind of this grammar; none is for a grammar
    /// with no records.
    #[cfg(feature = "arena")]
    #[must_use]
    fn named_kind(kind: KindId) -> bool {
        let _ = kind;
        false
    }
    /// What navigation over this grammar's records reads of it.
    #[cfg(feature = "arena")]
    #[must_use]
    fn read_shape() -> crate::arena::ReadShape {
        (Self::shape, Self::named_kind)
    }
    /// The children of the node `at`, found through `nodes`, as its read
    /// routes them (`ReadNode::routes`); none for a node read without
    /// routes, or a grammar with no nodes.
    fn slot_routes(self, nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<crate::read::Routed> {
        let _ = (nodes, at);
        None
    }
    /// How a node with these ids finds its slots, as its read does
    /// (`ReadNode::router`); none for a node read without slots, or a
    /// grammar with no nodes.
    fn router(self, grammar: KindId, display: KindId) -> Option<crate::read::Router> {
        let _ = (grammar, display);
        None
    }
    /// Writes the parsed node `at` names into `w` as a render writes a node
    /// whose own inner side a write replaced, read from its tree one level into the grammar's
    /// node (`prepare::render_read_node`); a grammar with no nodes refuses.
    ///
    /// # Errors
    ///
    /// What the node's read, prepare or render refuses.
    fn render_read_node(self, at: crate::slot::NodeIdOrCoordinate<'_>, ctx: &crate::prepare::RenderContext<'_>, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        let _ = (ctx, w);
        Err(at.unknown().into())
    }
    /// Whether the read takes a node with these ids (`ReadNode::admits`);
    /// every node for a grammar with no nodes.
    fn admits(self, grammar: KindId, display: KindId) -> bool {
        let _ = (grammar, display);
        true
    }
    /// The id the read stores for the node `at`, found through `nodes`,
    /// when it stores the node as a unit (`ReadNode::unit_id`: an enum
    /// kind's member, a choice's unit variant); none for a node it stores as
    /// a node, or a grammar with no nodes.
    fn unit_id(self, nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<KindId> {
        let _ = (nodes, at);
        None
    }
    /// The delimiter flags the read stamps on the list `at`, found through
    /// `nodes` (`ReadNode::delimiter`); none for a node that is no list with
    /// an optional flank, or a grammar with no nodes.
    fn delimiter(self, nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<crate::types::Delimiter> {
        let _ = (nodes, at);
        None
    }
}

/// Whether descendant `index` names a node of `tree`.
#[must_use]
pub fn names_node(tree: &tree_sitter::Tree, index: NodeIndex) -> bool {
    index.index() < crate::read::descendant_count(&tree.root_node()) as usize
}

/// The node at descendant `index` of `tree`, or `None` past its last node,
/// found from the root: a test's lookup of a node as tree-sitter gives it.
#[must_use]
pub fn node_at_index(tree: &tree_sitter::Tree, index: NodeIndex) -> Option<tree_sitter::Node<'_>> {
    if !names_node(tree, index) {
        return None;
    }
    let mut cursor = tree.walk();
    crate::read::goto(&mut cursor, index);
    Some(cursor.node())
}

/// The node at `index` that `nodes` navigates, `None` past the tree's last
/// node.
fn node(nodes: &mut dyn Nodes<'_>, index: NodeIndex) -> Option<Kid> {
    nodes.names(index).then(|| nodes.kid(index))
}

/// The display kind's name of the node at `index` of `tree` when a write of
/// `side` to it is refused: an inner side of a node that is not empty
/// (`Backing::is_empty`), whose trivia is its children's leading and
/// trailing sides, as the `$trivia` surface refuses it (`not_empty`).
pub(crate) fn refuses_inner<G: EngineGrammar, B: Backing<G>>(tree: &B, index: NodeIndex, side: TriviaSide) -> Option<&'static str> {
    if side != TriviaSide::Inner || tree.is_empty(index) {
        return None;
    }
    let mut nodes = tree.nodes();
    Some(G::kind_name(node(&mut nodes, index).map_or(KindId::ERROR, |kid| kid.display)))
}

/// What the `$trivia` surface says when it refuses an inner side written to
/// a node of the kind `kind` names that is not empty (`refuses_inner`).
pub(crate) fn not_empty(kind: &str) -> String {
    format!("trivia: {kind} is not empty; attach to a child with leading/trailing")
}

/// The spans of the extras and `ERROR`s a parse placed on `side` of the
/// node at `index`, as `tree`'s table of placements assigns them
/// (`Backing::cover_side`); none for a backer that keeps no such table.
fn placed_records<'t, G: EngineGrammar, B: Backing<G>>(tree: &'t B, nodes: &mut Navigation<'t>, index: NodeIndex, side: TriviaSide) -> Vec<Span> {
    let Some(table) = tree.cover_side(nodes, index, side) else { return Vec::new() };
    let placed: Vec<NodeIndex> = table.side(index, side).iter().filter(|assigned| !matches!(assigned, crate::trivia_table::Assigned::Member(_))).map(|assigned| assigned.index()).collect();
    placed.into_iter().map(|at| nodes.kid(at).span()).collect()
}

/// The byte offsets in `source` of the lines under the node at `index` that
/// begin inside a token spanning lines (a multi-line string or comment), or
/// right after a token whose text goes on after the line break it ends in
/// (`Kid::breaks_inside_text`, `table` the grammar's), with the next token
/// starting at that very offset (a string's content continuing past an
/// interpolation): shifting such a line changes the text, so anything that
/// re-indents text leaves it where it is. The tokens are the token walk's
/// (`trivia_table::walk`) and its entries, each an extra or an `ERROR` taken
/// whole. In source order, each offset once.
#[must_use]
pub fn line_starts_inside_tokens(nodes: &mut dyn Nodes<'_>, index: NodeIndex, source: &[u8], table: &crate::render::WhitespaceTable) -> Vec<u32> {
    starts_inside(&crate::trivia_table::walk(nodes, index, source, table), source)
}

/// The line breaks of `source` that are bytes of a token under the node at
/// `index`, each by its last byte's offset, in source order: the breaks a
/// slice of the node keeps as they are. A token is a node with no children,
/// an extra, whole, or the text between two nodes that no node covers, as a
/// comment a scanner passed over. The nodes an `ERROR` holds are tokens as
/// anywhere else, but the rest of its text is none's. The run of breaks
/// that ends a text that ends in layout (`Kid::ends_in_layout`, `layout` the
/// kinds whose text does) is layout. Nothing under a node whose bytes hold
/// no break is visited.
pub(crate) fn token_breaks(nodes: &mut dyn Nodes<'_>, index: NodeIndex, source: &[u8], table: &crate::render::WhitespaceTable, layout: &dyn Fn(KindId) -> bool) -> Vec<u32> {
    let mut breaks = Vec::new();
    let mut entered: Vec<(Kid, u32)> = Vec::new();
    let uncovered = |holder: &Kid, from: u32, to: u32, breaks: &mut Vec<u32>| {
        let Some(text) = source.get(from as usize..to as usize).filter(|text| !holder.error() && !text.iter().all(u8::is_ascii_whitespace)) else { return };
        let start = from + crate::types::narrow(text.len() - crate::utf8::trim_start(text).len());
        let end = start + crate::types::narrow(crate::utf8::trim(text).len());
        crate::line_endings::breaks_within(source, Span { start, end }, false, breaks);
    };
    nodes.walk(index, &mut |step, kid| {
        if step == Step::Leave {
            if let Some((holder, at)) = entered.pop() {
                uncovered(&holder, at, holder.end, &mut breaks);
            }
        } else {
            if let Some((holder, at)) = entered.last() {
                uncovered(holder, *at, kid.start, &mut breaks);
            }
            if source.get(kid.span().range()).is_some_and(crate::line_endings::holds_break) {
                if kid.count > 1 && (kid.error() || !kid.extra) {
                    entered.push((*kid, kid.start));
                    return Visit::Enter;
                }
                if !kid.is_line_break(source, table) {
                    crate::line_endings::breaks_within(source, kid.span(), kid.ends_in_layout(layout), &mut breaks);
                }
            }
        }
        if let Some((_, at)) = entered.last_mut() {
            *at = kid.end;
        }
        Visit::Pass
    });
    breaks
}

/// How `source`, parsed as `tree`, spells its line breaks outside tokens
/// (`line_endings::BreakSpelling`): with no `\r`, each `\n`; with each break
/// a `\r\n`, each `\r\n`, wherever its breaks lie; otherwise as the breaks
/// that are no token's bytes spell them (`token_breaks`, `layout` the kinds
/// whose text ends in layout). Each storage stamps it once, as it parses.
pub(crate) fn break_spelling(tree: &tree_sitter::Tree, source: &[u8], table: &crate::render::WhitespaceTable, layout: &dyn Fn(KindId) -> bool) -> crate::line_endings::BreakSpelling {
    use crate::line_endings::BreakSpelling;
    if !source.contains(&b'\r') {
        return BreakSpelling::Lf;
    }
    if crate::line_endings::breaks(source).all(|(_, len)| len == 2) {
        return BreakSpelling::Crlf;
    }
    let work = crate::layout::LayoutWorkCounter::default();
    let inside = token_breaks(&mut TreeNodes::new(tree, source, &work), NodeIndex::ROOT, source, table, layout);
    BreakSpelling::of_breaks(source, &inside)
}

/// The line starts `walk` finds inside its tokens and entries
/// (`line_starts_inside_tokens`).
fn starts_inside(walk: &crate::trivia_table::Walk, source: &[u8]) -> Vec<u32> {
    let mut spans: Vec<(u32, u32)> = walk.tokens.iter().map(|token| (token.start, token.end)).collect();
    spans.extend(walk.entries.iter().map(|&entry| walk.span(entry)));
    spans.sort_unstable();
    let mut starts = Vec::new();
    let mut broken = walk.broken.iter().copied().peekable();
    for (start, end) in spans {
        while broken.next_if(|&at| at < start).is_some() {}
        if broken.peek() == Some(&start) {
            starts.push(start);
        }
        let mut at = start;
        while let Some(found) = source.get(Span { start: at, end }.range()).and_then(|text| text.iter().position(|&byte| byte == b'\n')) {
            let line = at + crate::types::narrow(found) + 1;
            if line >= end {
                break;
            }
            starts.push(line);
            at = line;
        }
    }
    starts.dedup();
    starts
}

/// What kind of region of a source did not parse: an ERROR node error
/// recovery wrapped source in, or a MISSING node it inserted, with the node it
/// was inserted into.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ErrorRegionKind {
    Error,
    Missing { holder: ErrorHolder },
}

/// The node a MISSING token was inserted into: its span and the kind the
/// grammar parsed it as (`read::grammar_id`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
pub struct ErrorHolder {
    pub span: Span,
    pub kind: KindId,
}

/// One region of a source that did not parse, with its byte span. A MISSING
/// region is empty: it marks where the parser inserted a token.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
pub struct ErrorRegion {
    #[serde(flatten)]
    pub kind: ErrorRegionKind,
    pub span: Span,
}

/// Every ERROR and MISSING region of the tree `nodes` navigates, in source
/// order. The search goes into the children only of nodes that hold an
/// error, and never of an ERROR node: a region nested in another is part of
/// it.
#[must_use]
pub fn error_regions(nodes: &mut dyn Nodes<'_>) -> Vec<ErrorRegion> {
    let mut regions = Vec::new();
    let mut pending: Vec<(Kid, Option<Kid>)> = vec![(nodes.kid(NodeIndex::ROOT), None)];
    while let Some((kid, parent)) = pending.pop() {
        if kid.error() {
            regions.push(ErrorRegion { kind: ErrorRegionKind::Error, span: kid.span() });
        } else if nodes.missing(kid.index) {
            if let Some(parent) = parent {
                regions.push(ErrorRegion { kind: ErrorRegionKind::Missing { holder: ErrorHolder { span: parent.span(), kind: parent.grammar } }, span: kid.span() });
            }
        } else if nodes.holds_error(kid.index) {
            pending.extend(nodes.kids(kid.index).iter().rev().map(|&child| (child, Some(kid))));
        }
    }
    regions
}

/// The node a coordinate names: of the nodes spanning exactly `start..end`,
/// the outermost the read stamped `kind`, either the grammar symbol that
/// parsed it or the kind the parser shows it as (`identity`), since a node
/// read as an alias envelope is addressed by the kind it shows.
///
/// The search descends from the node at `from` by byte: at each level it steps to the
/// child at `start` (`Nodes::child_past`) without visiting the children
/// before it. A span of at least one byte can only sit in that child, since
/// siblings never overlap; a zero-width span can also sit at the end of a
/// sibling ending at `start` or in a zero-width sibling there, so the search
/// first steps back over the siblings ending at `start`, then tries each
/// child forward, in source order, while it starts at or before `start`.
#[must_use]
pub fn node_at_span(nodes: &mut dyn Nodes<'_>, from: NodeIndex, span: Span, kind: KindId) -> Option<Kid> {
    fn search(nodes: &mut dyn Nodes<'_>, node: Kid, span: Span, kind: KindId) -> Option<Kid> {
        if node.span() == span && (node.grammar == kind || node.display == kind) {
            return Some(node);
        }
        let mut child = match nodes.child_past(node.index, span.start) {
            Some(child) => child,
            None => nodes.edge(node.index, crate::options::Side::After)?,
        };
        if span.start == span.end {
            while let Some(back) = nodes.previous(child.index).filter(|back| back.end >= span.start) {
                child = back;
            }
        }
        loop {
            if child.start > span.start {
                return None;
            }
            if span.end <= child.end {
                if let Some(found) = search(nodes, child, span, kind) {
                    return Some(found);
                }
            }
            child = nodes.next(child.index)?;
        }
    }
    let from = nodes.kid(from);
    search(nodes, from, span, kind)
}

// ─── ParsedTree ────────────────────────────────────────────────────────────────────────────

/// Owned parse result — tree + source + format.
///
/// Created by [`Engine::parse`], or by [`ParsedTree::copied`] over the same
/// parsed source. Contains all tree-dependent state.
/// Grammar crate napi wrappers own the `ParsedTree` directly.
///
/// # Design
///
/// A handle names a node by its tree's id and its descendant index, and
/// resolves through the tree's navigation (`ParsedTree::nodes`).
pub struct ParsedTree<G: EngineGrammar> {
    /// The source it reads its nodes from, which its copies share (`copied`).
    parsed: Arc<ParsedSource<G>>,
    /// Whether the tree this one was copied from counts `parsed`.
    copy: bool,
    /// Identity this tree stamps into every handle it mints. Distinct per
    /// tree, so a handle names the tree it belongs to and cannot be spent
    /// against another one.
    tree_id: TreeId,
    /// The store of the engine that parsed the tree: the built arena the
    /// records its written sides name come from.
    store: TriviaStore<G::Trivia>,
    /// The sides writes set, by row: the tree's own, written through
    /// `&mut self` alone (`write_trivia_side`), so no read of them ever
    /// meets a write and none takes a lock.
    sides: crate::trivia_store::SideRows<NodeIndex, TriviaEntry<G::Trivia>>,
    /// Whether its sides grew since the last `take_grown`.
    grown: bool,
}

/// A parsed source and what reading it has measured, none of which a write
/// changes: the same for each tree over it.
struct ParsedSource<G: EngineGrammar> {
    /// The grammar's read facts, consulted by every read of the source.
    grammar: G,
    tree: tree_sitter::Tree,
    source: Box<str>,
    /// How the source spells its line breaks outside tokens
    /// (`break_spelling`, `SourceTable::breaks_spelled`).
    breaks: crate::line_endings::BreakSpelling,
    /// How many nodes the tree holds, stamped when it is made: the descendant
    /// indexes that name one (`names`).
    nodes: u32,
    /// What its reads keep once measured.
    caches: ReadCaches,
    /// The source's trivia, placed one layout owner at a time on the first
    /// read of a side the layout owner holds, each layout owner's sides
    /// published as a table a read of them reaches without a lock
    /// (`cover_side`).
    trivia: Placement,
    /// The tree's depth members, found on its first depth move
    /// (`Lookups::depth_move`).
    depth_members: std::sync::OnceLock<crate::trivia_table::DepthMembers>,
    /// Whether the tree can hold an extra or `ERROR` on a side: its grammar
    /// has trivia that isn't whitespace (`SurfaceKinds::named_extras`) or
    /// its root holds an `ERROR`. Stamped when it is made.
    entries: bool,
    /// The engine's options when the tree was read: what its regions record
    /// under.
    options: ResolvedOptions,
    /// The heap the values of `caches`' `slots` and `items` hold, added as
    /// each is inserted (`count_cached`).
    cached: std::sync::atomic::AtomicUsize,
    /// Whether a table it counts grew since the last `take_grown`.
    grown: std::sync::atomic::AtomicBool,
    /// The work its layout reads have done (`layout_work`).
    work: crate::layout::LayoutWorkCounter,
}

impl<G: EngineGrammar> ParsedSource<G> {
    /// Whether a table it counts grew since the last call.
    fn take_grown(&self) -> bool {
        self.grown.swap(false, std::sync::atomic::Ordering::Relaxed) | self.trivia.take_grown()
    }
}

impl<G: EngineGrammar> HeapBytes for ParsedSource<G> {
    /// Its source and every table's heap, each counted by its capacity.
    /// tree-sitter's tree is left out, and so is a B-tree's node slack
    /// (`heap`).
    fn heap_bytes(&self) -> usize {
        let Self {
            grammar: _,
            tree: _,
            source,
            breaks: _,
            nodes: _,
            caches: ReadCaches { lines, slots, items },
            trivia,
            depth_members,
            entries: _,
            options,
            cached,
            grown: _,
            work: _,
        } = self;
        source.heap_bytes()
            + lines.get().map_or(0, HeapBytes::heap_bytes)
            + trivia.heap_bytes()
            + depth_members.get().map_or(0, HeapBytes::heap_bytes)
            + options.heap_bytes()
            + locked(slots).allocation()
            + locked(items).allocation()
            + cached.load(std::sync::atomic::Ordering::Relaxed)
    }
}

/// What a backer's reads of its source keep once measured.
#[derive(Default)]
pub struct ReadCaches {
    /// The source's row starts, built on the first snapshot and shared by
    /// every later one.
    lines: std::sync::OnceLock<crate::points::LineTable>,
    /// Each node's list slots, by its index (`Lookups::node_slots`).
    slots: std::sync::Mutex<crate::heap::CountedMap<NodeIndex, Arc<NodeSlots>>>,
    /// Each node's routed children, by its index (`Backing::routed`).
    items: std::sync::Mutex<crate::heap::CountedMap<NodeIndex, Arc<Option<crate::read::Routed>>>>,
}

/// The id `holder`'s read stores `kid` as a unit by, when it stores it as
/// one, and the route a `holder` that routes its children gives `kid`. A
/// child routed to a slot takes that slot's id (`SlotUnit`); a flag's
/// keyword, whose slot has none, and any other node take
/// `EngineGrammar::unit_id`.
pub fn unit_under<G: EngineGrammar>(grammar: G, nodes: &mut dyn Nodes<'_>, holder: &Kid, kid: &Kid) -> (Option<KindId>, Option<Result<crate::read::Route, crate::read::ReadError>>) {
    let Some(crate::read::Router::Children(route, slot_unit, ..)) = grammar.router(holder.grammar, holder.display) else { return (grammar.unit_id(nodes, kid), None) };
    let routed = route(kid);
    let in_slot = if let Ok(crate::read::Route::Slot { slot, .. }) = &routed { slot_unit(*slot, nodes, kid) } else { None };
    (in_slot.or_else(|| grammar.unit_id(nodes, kid)), Some(routed))
}

/// What a call reads a parsed node through: a parsed tree in object
/// storage, the records a read left of one source in arena storage. Every
/// rule of reading a node is written once here, over what a backer answers.
pub trait Backing<G: EngineGrammar>: Sized {
    /// Whether this backer keeps its source's blank rows with its row starts
    /// (`LineTable::with_blank_rows`), which spare its lookups the routing
    /// of a list's holder whose bytes hold none (`Lookups::list_item_trailing`):
    /// a backer whose parse stamps the items it sets apart (`set_apart`)
    /// routes no holder and keeps none.
    const KEEPS_BLANK_ROWS: bool;

    /// Whether every extra and `ERROR` was placed by the parse, on the side
    /// the engine's store keeps for the node it went to: a node the store
    /// keeps no side of, a fixed token, a flag's keyword or a token, holds
    /// none, and no placement runs.
    const PLACED_AT_PARSE: bool;

    /// Whether this backer reads records, whose nodes are named by the call
    /// rather than rooted at their source's root (`ReadCtx::over_records`).
    const OVER_RECORDS: bool;

    /// The grammar the source was parsed with.
    fn grammar(&self) -> G;

    /// The source's text, as its read wrote it and as the backer holds it
    /// (`utf8::Text`): a parsed tree's `str`, or a source entry's bytes.
    fn source(&self) -> crate::utf8::Text<'_>;

    /// How the source spells its line breaks outside tokens, stamped when it
    /// was parsed (`break_spelling`, `SourceTable::breaks_spelled`).
    fn breaks(&self) -> crate::line_endings::BreakSpelling;

    /// The id a read of this backer stamps into the handles it mints; none
    /// for a backer over records, whose nodes are named by their ids.
    fn handle_tree(&self) -> Option<TreeId>;

    /// Whether `other` is over the same source as this backer: the same
    /// tree, or the same read of one arena (`SourceTable::same_source`). Two
    /// reads of one text are two sources, and two backers of one source are
    /// one, whatever objects they are.
    fn same_source_as(&self, other: &Self) -> bool;

    /// The engine's options when the source was read.
    fn options(&self) -> &ResolvedOptions;

    /// The store of the engine that parsed the source: the built arena the
    /// records its written sides name come from, and what answers them.
    fn store(&self) -> &TriviaStore<G::Trivia>;

    /// The list of replaced ranges of the read this backer is over
    /// (`TriviaStore::list_of_source`), read once a call; the empty list
    /// for a backer over no read's records.
    #[cfg(feature = "arena")]
    fn replaced_list(&self) -> crate::arena::CellWord {
        crate::arena::CellWord(0)
    }

    /// The work this backer's layout reads have done.
    fn work(&self) -> &crate::layout::LayoutWorkCounter;

    /// What this backer's reads keep once measured.
    fn caches(&self) -> &ReadCaches;

    /// Whether the node at `index` can hold an extra or `ERROR` on a side.
    fn holds_entries(&self, nodes: &mut dyn Nodes<'_>, index: NodeIndex) -> bool;

    /// The list slots the parse stamped on the node at `index`, of `kind`;
    /// none for a node whose slots are measured from its children.
    fn stamped_slots(&self, _index: NodeIndex, _kind: KindId) -> Option<Vec<crate::layout::SlotLayout>> {
        None
    }

    /// Counts the heap of `value`, inserted into a read cache, less what the
    /// value it replaced held, where this backer keeps a count.
    fn count_cached<V: HeapBytes>(&self, value: &V, replaced: Option<&V>);

    /// Marks a table this backer counts grown, where it keeps a count.
    fn grew(&self);

    /// Navigation of this backer's nodes for one call.
    fn nodes(&self) -> Navigation<'_>;

    /// The index `nodes` gives the node `at` names; none for a node this
    /// backer does not hold.
    fn node_index(&self, nodes: &mut Navigation<'_>, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<NodeIndex>;

    /// Whether this backer holds the source of the node `at` names.
    fn holds(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool;

    /// Whether `at` names this backer's source's root
    /// (`SourceTable::is_source_root`).
    fn is_source_root(&self, nodes: &mut Navigation<'_>, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool;

    /// Forgets the nodes the last answer of a render met; true where this
    /// backing's indexes last only as long as that answer.
    fn forget_met(&self) -> bool {
        false
    }

    /// Where an `ERROR` read on its own came from (`ErrorRead::at`); none
    /// for a node nothing past the call can name.
    fn error_origin(&self, error: &Kid, ctx: &crate::read::ReadCtx<'_>) -> Option<crate::read::Origin>;

    /// A cursor of tree-sitter's tree on the node at `index`, for a reader
    /// of it: `nodes`' own, moved there, or one of the tree's; none for a
    /// backer that holds no tree.
    fn reader_at<'t>(&'t self, nodes: &mut Navigation<'t>, index: NodeIndex) -> Option<tree_sitter::TreeCursor<'t>>;

    /// The arenas that hold this backer's records.
    #[cfg(feature = "arena")]
    fn reads(&self) -> Option<&dyn crate::arena::ArenaRead>;

    /// The read's own side record of the read this backer's records were
    /// left by, in the arena `reads` answers: the read's identity. None for
    /// a backer over no records.
    #[cfg(feature = "arena")]
    fn read_side(&self) -> Option<crate::arena::Address>;

    /// Where the engine's store keeps the written sides of the node at
    /// `index`; none for a backer that keeps its written sides itself.
    fn place(&self, index: NodeIndex) -> Option<crate::trivia_store::Place>;

    /// The entries a write gave `side` of the node at `index`, where this
    /// backer keeps its written sides itself.
    fn written_side(&self, index: NodeIndex, side: TriviaSide) -> Option<Vec<TriviaEntry<G::Trivia>>>;

    /// Each side the list of replaced ranges of the read this backer is over
    /// names: its node, by the id this call gives it, or for a unit, which
    /// has no id of its own, its holder's id and the unit's name; its side;
    /// and where its range starts in the source. None for a backer over no
    /// read.
    fn replaced_sides(&self) -> Vec<(NodeIndex, Option<crate::types::NodeId>, TriviaSide, u32)> {
        Vec::new()
    }

    /// Whether the read this backer is over has a list of replaced ranges,
    /// answered without reading it or naming a node; never for a backer over
    /// no read.
    fn replaces_ranges(&self) -> bool {
        false
    }

    /// Whether the node at `index` lies under the node at `holder`, or is
    /// it, through `nodes`.
    fn under(&self, nodes: &mut dyn Nodes<'_>, holder: NodeIndex, index: NodeIndex) -> bool {
        if index == holder {
            return true;
        }
        let mut at = index;
        while let Some(parent) = nodes.parent(at) {
            if parent == holder {
                return true;
            }
            at = parent;
        }
        false
    }

    /// The blank-line kind the parse set the list item after the node at
    /// `index` apart from it with, as the parse stamped it on the node
    /// (`Hydration::list`), `LayoutKinds::NONE` where it set it apart with
    /// none; none for a backer whose parse stamps no item.
    fn set_apart(&self, index: NodeIndex) -> Option<crate::layout_kinds::LayoutKinds> {
        let _ = index;
        None
    }

    /// The names this backer's nodes keep past a call; none for a tree whose
    /// nodes are named by its id and their indexes.
    fn node_names(&self) -> Option<&dyn crate::read::NodeNames>;

    /// The text a unit of `kind` writes, for a backer whose units hold no
    /// bytes of the source; none for any other.
    fn unit_text(&self, kind: KindId) -> Option<Vec<u8>> {
        let _ = kind;
        None
    }

    /// `answer` of the offsets, sorted, within which this backer's nodes
    /// hold a side with an entry, each within the node whose side it is;
    /// `answer` of none for a backer that keeps no account of them.
    fn entry_starts<R>(&self, answer: impl FnOnce(Option<&[u32]>) -> R) -> R {
        answer(None)
    }

    /// Whether a node within `span`, both ends included, can hold a side
    /// with an entry (`entry_starts`): a frame over `span` reads no side
    /// where none can. True for a backer that keeps no account of them.
    fn entries_within(&self, span: Span) -> bool {
        self.entry_starts(|starts| starts.is_none_or(|starts| EntryCursor::default().within(starts, span)))
    }

    /// Where the node `name` names is kept in this backer's records; none
    /// for a backer whose nodes have no names, or a name its records hold no
    /// node of.
    #[cfg(feature = "arena")]
    fn named(&self, name: crate::types::NodeId) -> Option<crate::arena::NodeSite> {
        let _ = name;
        None
    }

    /// The table of the layout owner that holds `side` of the node at
    /// `index`, placed on its first read through `nodes` (`Placement::cover`);
    /// none for a backer its parse placed.
    fn cover_side<'t>(&'t self, nodes: &mut Navigation<'t>, index: NodeIndex, side: TriviaSide) -> Option<&'t crate::trivia_table::Table>;

    /// The tree's depth members, found through `nodes` on first use; none
    /// for a backer whose records stamp each node's depth move.
    fn depth_members(&self, nodes: &mut Navigation<'_>) -> Option<&crate::trivia_table::DepthMembers>;

    /// The source's row starts (`LineTable`), built on first use, with its
    /// blank rows where the backer keeps them (`KEEPS_BLANK_ROWS`).
    fn lines(&self) -> &crate::points::LineTable {
        self.caches().lines.get_or_init(|| {
            self.grew();
            if Self::KEEPS_BLANK_ROWS { crate::points::LineTable::with_blank_rows(self.source().as_bytes()) } else { crate::points::LineTable::new(self.source().as_bytes()) }
        })
    }

    /// The sides of the unit children of the node at `index`, by slot and
    /// item, as a render read seats them for a client that stores each unit
    /// as its bare kind (`read::units_of`, `ReadCtx::inline_units`), found
    /// through the tree's navigation.
    fn unit_sides(&self, index: crate::types::NodeIndex) -> Vec<crate::layout::UnitSides<G::Trivia>> {
        self.seating().unit_sides(index)
    }

    /// The `ERROR` holding the node at `index`, read as the bytes its
    /// coordinate spans, or `None` when no `ERROR` holds it. An `ERROR`'s
    /// interior is trivia of its tree, so a node in it is no typed node: it
    /// reads as the outermost `ERROR` it lies in, itself included.
    fn read_error(&self, index: crate::types::NodeIndex) -> Option<crate::ErrorRead> {
        let mut nodes = self.nodes();
        node(&mut nodes, index)?;
        let error = nodes.error_holding(index)?;
        self.error_at(&error, &self.read_ctx())
    }

    fn error_at(&self, error: &Kid, ctx: &crate::read::ReadCtx<'_>) -> Option<crate::ErrorRead> {
        let span = ctx.span_at(error.index, error.span());
        let text = self.source().slice(span.range()).owned();
        Some(crate::ErrorRead { text, kind: Some(ctx.stamped_kind(error.grammar, error.display)), at: self.error_origin(error, ctx)? })
    }

    fn read_ctx(&self) -> crate::read::ReadCtx<'_> {
        crate::read::ReadCtx::new(self.source(), self.handle_tree(), self.grammar().decided_kind()).with_names(self.node_names()).over_records(Self::OVER_RECORDS)
    }

    /// The bytes the node at `index` renders between as its source: its span
    /// widened by the extras and `ERROR`s its frames hold
    /// (`SourceTable::framed_span`). A diagnostic; `None` past the last node.
    #[must_use]
    fn framed_span_at(&self, index: crate::types::NodeIndex) -> Option<Span> {
        let mut lookups = lookups(self);
        let kid = lookups.kid(index)?;
        let span = self.read_ctx().span_at(index, kid.span());
        Some(lookups.framed_span(Named { index, span, stamp: None, changed: crate::slot::ChangedEdges::default() }))
    }

    /// What a snapshot of the node at `index` measures with: from the byte
    /// `holder`, or, when it has none, from `from`, the first byte the
    /// snapshot measures. The root has no holder and starts the source.
    /// Refuses a holder after `from`, which no offset could measure from
    /// (`ReadError::Unmeasured`).
    fn snapshot_measure(&self, index: crate::types::NodeIndex, from: u32, holder: Option<u32>) -> Result<crate::read::SnapshotCtx<'_>, crate::read::ReadError> {
        if holder.is_some_and(|byte| byte > from) {
            return Err(crate::read::ReadError::Unmeasured { index, byte: from });
        }
        let own = (Self::OVER_RECORDS || index != NodeIndex::ROOT).then_some(from);
        Ok(crate::read::SnapshotCtx::new(self.lines(), holder.or(own), index))
    }

    /// A snapshot's layout of the node at `root` and of each node under it
    /// that a read gives a layout of its own, each by its row, in preorder:
    /// its span from the node that holds it (`ReadCtx::hold`), its sides with
    /// each extra and `ERROR` as its text measured from there and the runs at
    /// the root's own outer edges dropped, its unit children's sides, and the
    /// root's flanks. The root is measured from the byte `holder`, or, when
    /// absent, from where it or its leading side begins, whichever is first.
    /// When an `ERROR` holds the root, the one row is that `ERROR`'s, its span
    /// measured from `holder` or its own start. `None` past the tree's last
    /// node. Refuses a holder after the first byte the snapshot measures
    /// (`ReadError::Unmeasured`), and a node the read refuses.
    fn snapshot_layouts(&self, root: NodeIndex, holder: Option<u32>) -> Option<Result<crate::layout::SnapshotLayouts<G::Trivia>, crate::read::ReadError>> {
        self.snapshot_rows(root, holder, None)
    }

    /// `snapshot_layouts`, each node's sides seated from `sides` instead of
    /// the tree's own lookups.
    fn snapshot_layouts_seated(&self, root: NodeIndex, holder: Option<u32>, sides: &dyn crate::read::SideLookup) -> Option<Result<crate::layout::SnapshotLayouts<G::Trivia>, crate::read::ReadError>> {
        self.snapshot_rows(root, holder, Some(sides))
    }

    /// `snapshot_layouts`, each node's sides seated from `sides`, or from the
    /// tree's own lookups when absent.
    fn snapshot_rows(&self, root: NodeIndex, holder: Option<u32>, sides: Option<&dyn crate::read::SideLookup>) -> Option<Result<crate::layout::SnapshotLayouts<G::Trivia>, crate::read::ReadError>> {
        let mut nodes = self.nodes();
        node(&mut nodes, root)?;
        if let Some(error) = nodes.error_holding(root) {
            return Some(self.error_row(&error, holder));
        }
        let mut lookups = lookups_over(self, nodes);
        let at = lookups.nodes.kid(root);
        let from = lookups.leading_start(root).map_or(at.start, |leading| leading.min(at.start));
        Some(self.snapshot_from(&Seating::new(lookups), sides, at, from, holder))
    }

    /// The rows of a snapshot of the node `at`, measured from the byte
    /// `from`, or from `holder` when given, each node's sides seated from
    /// `sides`, or from `seating` when absent.
    fn snapshot_from(&self, seating: &Seating<'_, G, Self>, sides: Option<&dyn crate::read::SideLookup>, at: Kid, from: u32, holder: Option<u32>) -> Result<crate::layout::SnapshotLayouts<G::Trivia>, crate::read::ReadError> {
        let measure = self.snapshot_measure(at.index, from, holder)?;
        if !self.grammar().admits(at.grammar, at.display) {
            return Err(crate::read::ReadError::Unadmitted { kind: at.grammar, index: at.index });
        }
        let mut ctx = self.read_ctx().inline_units().with_sides(sides.unwrap_or(seating)).snapshot(measure);
        let mut rows = Vec::new();
        self.snapshot_row(seating, &mut ctx, at, self.grammar().router(at.grammar, at.display), &mut rows)?;
        ctx.unmeasured().map_or(Ok(rows), |byte| Err(crate::read::ReadError::Unmeasured { index: at.index, byte }))
    }

    /// The one row of a snapshot of a node the `ERROR` `error` holds: the
    /// `ERROR`'s, with its span alone, measured from the byte `holder` or its
    /// own start.
    fn error_row(&self, error: &Kid, holder: Option<u32>) -> Result<crate::layout::SnapshotLayouts<G::Trivia>, crate::read::ReadError> {
        let ctx = self.read_ctx().snapshot(self.snapshot_measure(error.index, error.start, holder)?);
        let layout = Box::new(crate::read::placed_at(ctx.origin_of_kid(error)));
        ctx.unmeasured().map_or(Ok(vec![(error.index, layout)]), |byte| Err(crate::read::ReadError::Unmeasured { index: error.index, byte }))
    }

    /// Pushes onto `rows` the snapshot layout of the node `at`, read as
    /// `router` reads it, and then those of the nodes under it.
    fn snapshot_row(&self, seating: &Seating<'_, G, Self>, ctx: &mut crate::read::ReadCtx<'_>, at: Kid, router: Option<crate::read::Router>, rows: &mut crate::layout::SnapshotLayouts<G::Trivia>) -> Result<(), crate::read::ReadError> {
        let row = rows.len();
        rows.push((at.index, Box::default()));
        rows[row].1 = self.snapshot_layout(seating, ctx, at, router, rows)?;
        Ok(())
    }

    /// The snapshot layout of the node `at`, read as `router` reads it,
    /// pushing those of the nodes under it onto `rows`. A routed node, a
    /// token interior and a text leaf hold the context while their children
    /// are measured; an envelope holds nothing, and its content that is no
    /// unit has a row of its own (`envelope_layout`).
    fn snapshot_layout(&self, seating: &Seating<'_, G, Self>, ctx: &mut crate::read::ReadCtx<'_>, at: Kid, router: Option<crate::read::Router>, rows: &mut crate::layout::SnapshotLayouts<G::Trivia>) -> Result<Box<crate::layout::NodeLayout<G::Trivia>>, crate::read::ReadError> {
        use crate::read::{ReadError, Route, Router};
        let origin = ctx.origin_of_kid(&at);
        match router {
            Some(Router::Children(route, _, routes, _)) => {
                let Some(routed) = seating.navigated(|nodes| routes(nodes, &at)) else {
                    return Err(seating.navigated(|nodes| nodes.kids(at.index)).iter().find_map(|child| route(child).err()).unwrap_or(ReadError::Unadmitted { kind: at.grammar, index: at.index }));
                };
                ctx.hold(&at, &routed.children);
                for (child, route) in routed.children.iter().zip(&routed.routes) {
                    if matches!(route, Route::Slot { scalar: false, .. }) && self.grammar().admits(child.grammar, child.display) {
                        crate::stack::grown(|| self.snapshot_row(seating, ctx, *child, self.grammar().router(child.grammar, child.display), rows))?;
                    }
                }
                let units = crate::read::units_of(&routed, ctx);
                let mut layout = ctx.layout(at.index, origin, true);
                layout.units = units;
                Ok(layout)
            }
            Some(Router::Envelope { unit, inner }) => {
                let content = seating.navigated(|nodes| nodes.kids(at.index)).iter().find(|child| !child.entry()).copied().ok_or(ReadError::Unadmitted { kind: at.grammar, index: at.index })?;
                if seating.navigated(|nodes| unit(nodes, &content)).is_none() {
                    crate::stack::grown(|| self.snapshot_row(seating, ctx, content, inner(content.grammar, content.display), rows))?;
                }
                Ok(crate::read::envelope_layout(at.index, origin, None, ctx))
            }
            Some(Router::Interior(..)) | None => {
                ctx.hold(&at, &seating.navigated(|nodes| nodes.kids(at.index)));
                Ok(ctx.layout(at.index, origin, true))
            }
        }
    }

    /// Whether each of `addresses`, found through `index`, satisfies `plan`,
    /// in order. An address `index` refuses is refused.
    fn plan_holds_over<A: Copy>(&self, addresses: &[A], index: impl Fn(&mut Navigation<'_>, A) -> Result<NodeIndex, String>, plan: &Plan) -> Result<Vec<bool>, String> {
        let ctx = self.read_ctx();
        let stamp = |at: &Kid| ctx.stamped_kind(at.grammar, at.display);
        let router = |at: &Kid| self.grammar().router(at.grammar, at.display);
        let delimiter = |nodes: &mut dyn Nodes<'_>, at: &Kid| self.grammar().delimiter(nodes, at);
        let unit_text = |kind: KindId| self.unit_text(kind);
        let query = crate::query::QueryCtx { source: self.source().as_bytes(), stamp: &stamp, router: &router, delimiter: &delimiter, unit_text: &unit_text };
        let mut nodes = self.nodes();
        addresses
            .iter()
            .map(|&address| {
                let index = index(&mut nodes, address)?;
                let at = nodes.kid(index);
                Ok(plan.holds(&mut nodes, &at, stamp(&at), &query))
            })
            .collect()
    }

    /// Walk the subtree under the node at `index` in pre-order and return up
    /// to `limit` named, non-extra descendants whose stored id is in `kinds`
    /// (every one when `kinds` is empty) and that satisfy `plan`, and the
    /// path to resume after the last, when the walk stopped at `limit`. A
    /// node's stored id is the id its read stores: its unit id when the read
    /// stores it as a unit (`unit_under`), which the walk yields in place of
    /// the node, and otherwise its stamp.
    /// `resume` is the path of
    /// child indices, from the node at `index`, of the last node an earlier
    /// batch visited; the walk continues after it. `depth` bounds the levels
    /// walked below it (every level when absent). An extra is trivia: the
    /// walk neither returns nor enters it. A depth member the parser issues
    /// (`SurfaceKinds::indent`, `dedent`) is the op that opens or closes a
    /// level, not structure: the walk does not return it. Nor does it return
    /// a node the read does not take (`EngineGrammar::admits`), such as a
    /// capture inside a token, which is part of its token; an `ERROR` it does.
    /// A node whose kind is one token, its own text, whether built or read (a
    /// text leaf or an interior kind, `KindFlags::OWN_TEXT`), the walk
    /// returns but does not enter: what the parser nests inside it is part
    /// of that token.
    /// It returns a child of a kind whose read routes its children as a
    /// coordinate only when that read stores the child in a slot: a child
    /// the kind's own template writes is no node of its surface, and is
    /// returned only as the unit it is read as. A walk from an `ERROR` returns
    /// nothing: what an `ERROR` holds was read as no node.
    #[allow(clippy::too_many_arguments, reason = "the walk's start, then its filters, then where it stops")]
    fn descendants_under(
        &self,
        nodes: &mut Navigation<'_>,
        index: NodeIndex,
        kinds: &[KindId],
        plan: Option<&Plan>,
        resume: Option<&[ChildPosition]>,
        limit: u32,
        depth: Option<u32>,
    ) -> Result<(Vec<Descendant>, Option<Vec<ChildPosition>>), String> {
        let mut items = Vec::new();
        let resume = self.each_descendant_under(nodes, index, kinds, plan, resume, limit, depth, &mut |_, _, item| items.push(item))?;
        Ok((items, resume))
    }

    /// The walk `descendants_under` makes, giving `found` each item as the
    /// walk stands on it, with the children of each node the walk is inside
    /// and where it is among them, and answering the path to resume after.
    #[allow(clippy::too_many_arguments, reason = "the walk's start, then its filters, then where it stops, then what takes its items")]
    fn each_descendant_under(
        &self,
        nodes: &mut Navigation<'_>,
        index: NodeIndex,
        kinds: &[KindId],
        plan: Option<&Plan>,
        resume: Option<&[ChildPosition]>,
        limit: u32,
        depth: Option<u32>,
        found: &mut dyn FnMut(&mut Navigation<'_>, &[Level], Descendant),
    ) -> Result<Option<Vec<ChildPosition>>, String> {
        let depth = depth.map_or(usize::MAX, |levels| levels as usize);
        let start = nodes.kid(index);
        let mut levels: Vec<Level> = Vec::new();
        let mut items = 0;
        let ctx = self.read_ctx();
        let stamp = |at: &Kid| ctx.stamped_kind(at.grammar, at.display);
        let router = |at: &Kid| self.grammar().router(at.grammar, at.display);
        let delimiter = |nodes: &mut dyn Nodes<'_>, at: &Kid| self.grammar().delimiter(nodes, at);
        let unit_text = |kind: KindId| self.unit_text(kind);
        let query = crate::query::QueryCtx { source: self.source().as_bytes(), stamp: &stamp, router: &router, delimiter: &delimiter, unit_text: &unit_text };
        let surface = self.grammar().surface_kinds();
        let options = self.options();
        let own_text = |at: &Kid| options.kind_has(stamp(at), crate::options::KindFlags::OWN_TEXT);
        for &child in resume.unwrap_or_default() {
            let parent = levels.last().map_or(start, |(kids, at)| kids[*at]);
            let kids = nodes.kids(parent.index);
            let at = child.get() as usize;
            if at >= kids.len() {
                return Err("resume path leaves the tree".to_string());
            }
            levels.push((kids, at));
        }
        let path = |levels: &[Level]| levels.iter().map(|&(_, at)| ChildPosition(crate::types::narrow(at))).collect();
        if start.error() {
            return Ok(None);
        }
        while let Some(kid) = Self::advance(nodes, start, &mut levels, depth, own_text) {
            let held_unit = nodes.is_unit(kid.index);
            if !kid.named || kid.extra || surface.is_depth_member(kid.grammar) || !(held_unit || kid.error() || self.grammar().admits(kid.grammar, kid.display)) {
                continue;
            }
            let holder = levels.len().checked_sub(2).map_or(start, |above| levels[above].0[levels[above].1]);
            let (unit, routed) = if held_unit { (Some(kid.grammar), None) } else { unit_under(self.grammar(), nodes, &holder, &kid) };
            if let Some(routed) = routed.filter(|routed| !matches!(routed, Ok(crate::read::Route::Slot { .. }))) {
                let written_by_holder = if unit.is_some() { matches!(routed, Ok(crate::read::Route::Layout | crate::read::Route::Separator { .. })) } else { !kid.error() };
                if written_by_holder {
                    continue;
                }
            }
            let kind = || unit.unwrap_or_else(|| stamp(&kid));
            if (kinds.is_empty() || kinds.contains(&kind())) && plan.is_none_or(|plan| plan.holds(nodes, &kid, kind(), &query)) {
                found(nodes, &levels, unit.map_or(Descendant::Node(kid), Descendant::Unit));
                items += 1;
                if items >= limit {
                    return Ok(Some(path(&levels)));
                }
            }
        }
        Ok(None)
    }

    /// The node after the walk's last in pre-order below `start`, at most
    /// `depth` levels down and never into an extra or a node `own_text` says
    /// is one token, its own text, `levels` holding the children of each node
    /// the walk is inside and where it is among them; `None` once the walk is
    /// done.
    fn advance(nodes: &mut Navigation<'_>, start: Kid, levels: &mut Vec<Level>, depth: usize, own_text: impl Fn(&Kid) -> bool) -> Option<Kid> {
        let current = levels.last().map_or(start, |(kids, at)| kids[*at]);
        if levels.len() < depth && !current.extra && nodes.has_children(current.index) && !own_text(&current) {
            let kids = nodes.kids(current.index);
            let first = kids[0];
            levels.push((kids, 0));
            return Some(first);
        }
        loop {
            let (kids, at) = levels.last_mut()?;
            if let Some(&next) = kids.get(*at + 1) {
                *at += 1;
                return Some(next);
            }
            levels.pop();
        }
    }

    /// The lines under the node at `index` that begin inside a token
    /// (`line_starts_inside_tokens`); `None` past the tree's last node.
    #[must_use]
    fn line_starts_inside_tokens(&self, index: NodeIndex) -> Option<Vec<u32>> {
        lookups(self).line_starts(index)
    }

    /// Every ERROR and MISSING region of the parse (`error_regions`).
    fn error_regions(&self) -> Vec<ErrorRegion> {
        error_regions(&mut self.nodes())
    }

    /// The bytes `span` covers in the source, or `None` when it is not a
    /// character range of the source (`utf8::span`).
    #[must_use]
    fn text(&self, span: crate::types::Span) -> Option<&[u8]> {
        crate::utf8::span(self.source().as_bytes(), span.range())
    }

    /// The work the tree's layout reads have done so far.
    fn layout_work(&self) -> crate::layout::LayoutWork {
        self.work().counts()
    }

    /// The children of the node at `index`, found through `nodes`, as its
    /// read routes them (`EngineGrammar::slot_routes`), measured on first
    /// use and kept; `None` where its read routes none.
    fn routed(&self, nodes: &mut Navigation<'_>, index: crate::types::NodeIndex) -> Arc<Option<crate::read::Routed>> {
        if let Some(routed) = locked(&self.caches().items).get(&index) {
            return Arc::clone(routed);
        }
        let at = nodes.kid(index);
        let routed = Arc::new(self.grammar().slot_routes(nodes, &at));
        let replaced = locked(&self.caches().items).insert(index, Arc::clone(&routed));
        self.count_cached(&routed, replaced.as_ref());
        routed
    }

    /// The grammar's whitespace member of the gap kind `gap`, with its own
    /// text; none when the grammar has no member of that kind.
    fn layout_member(&self, gap: crate::layout_kinds::LayoutKinds) -> Option<G::Trivia> {
        let (table, _) = self.grammar().whitespace();
        let kind = table.gap_kind(gap)?;
        G::Trivia::from_layout(TriviaText::of(kind, (table.text_of)(kind)))
    }

    /// The whitespace member a run reads as: among the grammar's layout kinds
    /// whose text holds a line break when the run holds one, and none when it
    /// does not, the one of its seam rank (`classify_whitespace`).
    fn layout_kind(&self, run: &[u8]) -> Option<KindId> {
        let (table, kinds) = self.grammar().whitespace();
        let breaks = run.contains(&b'\n');
        let class: Vec<KindId> = kinds.iter().copied().filter(|&kind| (table.text_of)(kind).contains('\n') == breaks).collect();
        crate::classify::classify_whitespace(run, &class, table)
    }

    /// This tree's sides and source table for one call (`Seating`).
    #[must_use]
    fn seating(&self) -> Seating<'_, G, Self> {
        Seating::new(lookups(self))
    }

    /// The separator the list at `index` writes between its items: the one
    /// its slot stores where its source's gaps differ from what the read-time
    /// options render, else the one those options render, which is also the
    /// answer for a list of no gap. None for a node that is no list.
    fn slot_separator(&self, index: crate::types::NodeIndex) -> Option<KindId> {
        lookups(self).slot_separator(index)
    }

    /// The stored layout of each list slot of the node at `index` that
    /// stores any (`Lookups::node_slots`).
    fn slot_layouts(&self, index: crate::types::NodeIndex) -> Vec<crate::layout::SlotLayout> {
        lookups(self).slot_layouts(index)
    }

    /// How much of its layout the tree stores apart from its read-time
    /// options: each list slot storing a layout (`slot_layouts`), over every
    /// node no `ERROR` or extra holds: what one of those holds was read as no
    /// slot.
    fn stored_layout(&self) -> crate::layout::StoredLayout {
        let count = |n: usize| u32::try_from(n).unwrap_or(u32::MAX);
        let mut lookups = lookups(self);
        let mut nodes = Vec::new();
        lookups.nodes.walk(NodeIndex::ROOT, &mut |step, kid| {
            if kid.entry() {
                return Visit::Pass;
            }
            if step == Step::Meet {
                nodes.push(kid.index);
            }
            Visit::Enter
        });
        let slots = nodes.into_iter().map(|index| lookups.node_slots(index)).map(|slots| slots.layouts.iter().filter(|layout| !layout.is_empty()).count()).sum();
        crate::layout::StoredLayout { slots: count(slots) }
    }

    /// The entries of `side` of the node at `index`: the ones a write gave it,
    /// else the assigned ones, each as a value. An extra is its coordinate, an
    /// `ERROR` its kind and source text, and a layout run its whitespace
    /// member.
    fn trivia_side(&self, index: crate::types::NodeIndex, side: TriviaSide) -> Vec<TriviaEntry<G::Trivia>> {
        self.side_entries(index, side, false).into_iter().map(SideEntry::into_entry).collect()
    }

    /// `trivia_side` with where each entry came from, and when `edge_changed`
    /// as a changed edge keeps it (`trivia::on_changed_edge`).
    fn side_entries(&self, index: crate::types::NodeIndex, side: TriviaSide, edge_changed: bool) -> Vec<SideEntry<G::Trivia>> {
        lookups(self).side_entries(index, side, edge_changed)
    }

    /// Whether the node at `index` is empty (`trivia_table::is_empty`): no
    /// child of it has width, so its trivia is its `inner`.
    fn is_empty(&self, index: crate::types::NodeIndex) -> bool {
        let mut nodes = self.nodes();
        node(&mut nodes, index).is_some() && crate::trivia_table::is_empty(&mut nodes, index, &|kind| self.options().token_seam(kind).is_some())
    }
}

/// The children of a node a walk is inside, and where it is among them.
pub(crate) type Level = (crate::nodes::Kids, usize);

/// What a walk of a node's descendants found (`Backing::descendants_under`).
#[derive(Debug, Clone, Copy)]
pub enum Descendant {
    Node(Kid),
    Unit(KindId),
}

/// One call's lookups in `tree` (`Lookups`).
fn lookups<G: EngineGrammar, B: Backing<G>>(tree: &B) -> Lookups<'_, G, B> {
    lookups_over(tree, tree.nodes())
}

fn lookups_over<'t, G: EngineGrammar, B: Backing<G>>(tree: &'t B, nodes: Navigation<'t>) -> Lookups<'t, G, B> {
    Lookups { tree, nodes, apart: HashMap::default(), unbroken: NodeIndex::ROOT..NodeIndex::ROOT, ids: HashMap::default(), entries: EntryCursor::default(), answers_alone: false, grammar: std::marker::PhantomData }
}

impl<G: EngineGrammar> Backing<G> for ParsedTree<G> {
    const KEEPS_BLANK_ROWS: bool = true;
    const PLACED_AT_PARSE: bool = false;
    const OVER_RECORDS: bool = false;

    fn grammar(&self) -> G {
        self.parsed.grammar
    }

    fn source(&self) -> crate::utf8::Text<'_> {
        crate::utf8::Text::Str(&self.parsed.source)
    }

    fn breaks(&self) -> crate::line_endings::BreakSpelling {
        self.parsed.breaks
    }

    fn handle_tree(&self) -> Option<TreeId> {
        Some(self.tree_id)
    }

    fn same_source_as(&self, other: &Self) -> bool {
        self.tree_id == other.tree_id
    }

    fn options(&self) -> &ResolvedOptions {
        &self.parsed.options
    }

    fn store(&self) -> &TriviaStore<G::Trivia> {
        &self.store
    }

    fn work(&self) -> &crate::layout::LayoutWorkCounter {
        &self.parsed.work
    }

    fn caches(&self) -> &ReadCaches {
        &self.parsed.caches
    }

    fn holds_entries(&self, _: &mut dyn Nodes<'_>, _: NodeIndex) -> bool {
        self.parsed.entries
    }

    fn count_cached<V: HeapBytes>(&self, value: &V, replaced: Option<&V>) {
        use std::sync::atomic::Ordering::Relaxed;
        self.parsed.cached.fetch_add(value.heap_bytes(), Relaxed);
        if let Some(replaced) = replaced {
            self.parsed.cached.fetch_sub(replaced.heap_bytes(), Relaxed);
        }
        self.grew();
    }

    fn grew(&self) {
        self.parsed.grown.store(true, std::sync::atomic::Ordering::Relaxed);
    }

    fn nodes(&self) -> Navigation<'_> {
        Navigation::Tree(self.tree_nodes())
    }

    fn node_index(&self, _: &mut Navigation<'_>, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<NodeIndex> {
        match at {
            crate::slot::NodeIdOrCoordinate::Coordinate(coord) if coord.tree == self.tree_id => Some(coord.index),
            _ => None,
        }
    }

    fn holds(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        at.tree() == Some(self.tree_id)
    }

    fn is_source_root(&self, _: &mut Navigation<'_>, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        matches!(at, crate::slot::NodeIdOrCoordinate::Coordinate(coord) if coord.index == NodeIndex::ROOT)
    }

    fn error_origin(&self, error: &Kid, ctx: &crate::read::ReadCtx<'_>) -> Option<crate::read::Origin> {
        Some(ctx.origin_of(ctx.coordinate_of(error)))
    }

    fn reader_at<'t>(&'t self, nodes: &mut Navigation<'t>, index: NodeIndex) -> Option<tree_sitter::TreeCursor<'t>> {
        Some(match nodes.reader(index) {
            Some(cursor) => cursor.clone(),
            None => self.tree_nodes().reader(index).clone(),
        })
    }

    #[cfg(feature = "arena")]
    fn reads(&self) -> Option<&dyn crate::arena::ArenaRead> {
        None
    }

    #[cfg(feature = "arena")]
    fn read_side(&self) -> Option<crate::arena::Address> {
        None
    }

    fn place(&self, _: NodeIndex) -> Option<crate::trivia_store::Place> {
        None
    }

    fn written_side(&self, index: NodeIndex, side: TriviaSide) -> Option<Vec<TriviaEntry<G::Trivia>>> {
        self.sides.get(index, side).map(|written| self.store.answered(written))
    }

    fn replaces_ranges(&self) -> bool {
        !self.sides.is_empty()
    }

    /// Each side a write gave a parsed node, keyed by its node, a unit's
    /// included, with where its range starts: where the first record its
    /// parse placed on a leading or inner side starts, else where the node
    /// starts, and where the node ends for a trailing side.
    fn replaced_sides(&self) -> Vec<(NodeIndex, Option<crate::types::NodeId>, TriviaSide, u32)> {
        if self.sides.is_empty() {
            return Vec::new();
        }
        let written: Vec<(NodeIndex, TriviaSide)> = self.sides.range(..).map(|(&key, _)| key).collect();
        let mut nodes = self.nodes();
        written
            .into_iter()
            .filter_map(|(index, side)| {
                let kid = node(&mut nodes, index)?;
                let offset = match side {
                    TriviaSide::Trailing => kid.end,
                    TriviaSide::Leading | TriviaSide::Inner => placed_records(self, &mut nodes, index, side).first().map_or(kid.start, |span| span.start),
                };
                Some((index, None, side, offset))
            })
            .collect()
    }

    fn node_names(&self) -> Option<&dyn crate::read::NodeNames> {
        None
    }

    fn cover_side<'t>(&'t self, nodes: &mut Navigation<'t>, index: NodeIndex, side: TriviaSide) -> Option<&'t crate::trivia_table::Table> {
        let grammar = self.parsed.grammar;
        self.parsed.trivia.cover(crate::trivia_table::Source { nodes, routes: &|nodes: &mut dyn Nodes<'_>, at: &Kid| grammar.slot_routes(nodes, at) }, index, side)
    }

    fn depth_members(&self, nodes: &mut Navigation<'_>) -> Option<&crate::trivia_table::DepthMembers> {
        Some(self.parsed.depth_members.get_or_init(|| {
            self.grew();
            let members = crate::trivia_table::DepthMembers::of(nodes, self.parsed.grammar.surface_kinds());
            self.parsed.work.depth_nodes(members.walked());
            members
        }))
    }
}

/// The records a read left of one source, in an engine's built arena, as one
/// call reads them: made once for that source and dropped with the call. It
/// holds what the call needs of the source, and the nodes the call's
/// navigations have met, by the ids they gave them.
#[cfg(feature = "arena")]
pub struct Records<'a, G: EngineGrammar> {
    grammar: G,
    built: &'a dyn crate::arena::ArenaRead,
    table: crate::arena::RunTable,
    /// How the grammar lays a record of each kind out, and its kind bits:
    /// what finds a slot's site from its node's row and back.
    shape: crate::arena::ReadShape,
    /// The node the answer running was asked about, by its index, with the
    /// name it was asked by: what names a row with no read of its holder's
    /// cells.
    asked: PerCall<Option<(NodeIndex, crate::types::NodeId)>>,
    /// Where the call's lookups of a node by its name last stood in the runs
    /// of the holders they asked about (`node_site`).
    sites: PerCall<crate::arena::site::SiteRows>,
    /// The source's entry starts, read on the call's first frame
    /// (`Backing::entry_starts`); none where they could not be read.
    entry_starts: PerCall<std::cell::OnceCell<Option<std::borrow::Cow<'a, [u32]>>>>,
    /// The read's own side record, which names the read's source, its entry
    /// starts and its list of replaced ranges, and which each of its records
    /// names.
    read: crate::arena::Address,
    text: &'a [u8],
    breaks: crate::line_endings::BreakSpelling,
    caches: ReadCaches,
    options: &'a ResolvedOptions,
    store: TriviaStore<G::Trivia>,
    work: crate::layout::LayoutWorkCounter,
    /// Renders a unit of a kind on its own.
    render_unit: fn(&Self, KindId) -> Option<Vec<u8>>,
    /// The wire key and item of the slot a record of a kind holds a site of
    /// (`RecordGrammar::slot_key`).
    slot_key: fn(KindId, u32, u32) -> Option<(&'static str, u32)>,
    /// The text of each unit kind the call asked about.
    unit_texts: PerCall<HashMap<KindId, Option<Vec<u8>>, crate::heap::IndexState>>,
    /// The read's list of replaced ranges, read on the call's first ask
    /// (`Backing::replaced_list`).
    replaced: std::cell::OnceCell<crate::arena::CellWord>,
}

#[cfg(feature = "arena")]
impl<'a, G: EngineGrammar> Records<'a, G> {
    fn read_starts(&self) -> Option<std::borrow::Cow<'a, [u32]>> {
        let stored = crate::arena::read_entry_starts(self.built, self.read).ok()??;
        let written = self.written_sites()?;
        if written.is_empty() {
            return Some(std::borrow::Cow::Borrowed(stored));
        }
        let mut starts = stored.to_vec();
        let mut runs = crate::arena::RunNodes::over(self.built, self.text, &self.table, self.shape);
        for (site, _) in written {
            let held = match site {
                crate::arena::NodeSite::Unit(crate::trivia_store::Site { holder, .. }) | crate::arena::NodeSite::Flag { holder, .. } => crate::arena::NodeSite::Record(holder),
                site => site,
            };
            if let Some(index) = runs.index_at(held) {
                starts.push(runs.kid(index).start);
            }
        }
        starts.sort_unstable();
        starts.dedup();
        Some(std::borrow::Cow::Owned(starts))
    }

    /// The id this call gives the node `name` names; none for a name no
    /// record of the source holds a node of.
    #[must_use]
    pub fn index_named(&self, name: crate::types::NodeId) -> Option<NodeIndex> {
        self.index_at(self.named(name)?)
    }

    /// The id this call gives the node kept at `site`; none for a site no
    /// record of the source holds.
    #[must_use]
    pub fn index_at(&self, site: crate::arena::NodeSite) -> Option<NodeIndex> {
        crate::arena::RunNodes::over(self.built, self.text, &self.table, self.shape).index_at(site)
    }

    /// Where each side a write gave a node of the source is kept: its read's
    /// list of replaced ranges (`TriviaStore::written`).
    fn written_sites(&self) -> Option<Vec<(crate::arena::NodeSite, TriviaSide)>> {
        let (shape, _) = self.shape;
        let written = crate::trivia_store::TriviaStore::<G::Trivia>::written(self.replaced_list(), self.built).ok()?;
        Some(self.sites.with(|sites| written.into_iter().filter_map(|(name, side)| Some((crate::arena::site::node_site(self.built, shape, name, sites).ok()?, side))).collect()))
    }
}

#[cfg(feature = "arena")]
impl<G: EngineGrammar> Backing<G> for Records<'_, G> {
    const KEEPS_BLANK_ROWS: bool = false;
    const PLACED_AT_PARSE: bool = true;
    const OVER_RECORDS: bool = true;

    fn grammar(&self) -> G {
        self.grammar
    }

    fn source(&self) -> crate::utf8::Text<'_> {
        crate::utf8::Text::Bytes(self.text)
    }

    fn breaks(&self) -> crate::line_endings::BreakSpelling {
        self.breaks
    }

    fn handle_tree(&self) -> Option<TreeId> {
        None
    }

    fn same_source_as(&self, other: &Self) -> bool {
        std::ptr::addr_eq(self.built, other.built) && self.read == other.read
    }

    fn options(&self) -> &ResolvedOptions {
        self.options
    }

    fn store(&self) -> &TriviaStore<G::Trivia> {
        &self.store
    }

    fn replaced_list(&self) -> crate::arena::CellWord {
        *self.replaced.get_or_init(|| self.store.list_of_read(self.read, self.built).unwrap_or(crate::arena::CellWord(0)))
    }

    fn work(&self) -> &crate::layout::LayoutWorkCounter {
        &self.work
    }

    fn caches(&self) -> &ReadCaches {
        &self.caches
    }

    /// A source's root that is an `ERROR` is placed on no side, so the entry
    /// starts don't show it: the node's own error fact does.
    fn holds_entries(&self, nodes: &mut dyn Nodes<'_>, index: NodeIndex) -> bool {
        self.grammar.surface_kinds().named_extras || nodes.holds_error(index) || self.entry_starts(|starts| starts.is_none_or(|starts| !starts.is_empty()))
    }

    /// A record holds its list's separator, in its side record's slot entry,
    /// where it differs from the arm of the options it was read with; a kind
    /// with no separator site holds none.
    fn stamped_slots(&self, index: NodeIndex, kind: KindId) -> Option<Vec<crate::layout::SlotLayout>> {
        if self.options.separator_of(kind).is_none() {
            return Some(Vec::new());
        }
        let crate::arena::NodeSite::Record(at) = self.table.site(index)? else { return None };
        let (shape, _) = self.shape;
        let record = shape(crate::arena::ArenaRead::header_kind(self.built, at).ok()?)?;
        let side = crate::arena::SideRecord::read_slots(self.built, crate::arena::side_of(self.built, at).ok()?).ok()?;
        Some(side.slots.iter().filter(|slot| slot.separator.is_some()).filter_map(|slot| Some(crate::layout::SlotLayout { slot: record.cells.iter().find(|cell| cell.word == slot.word)?.key.to_string(), separator: slot.separator, ..crate::layout::SlotLayout::default() })).collect())
    }

    /// A record's units are named by their sites, which keep their items
    /// around a list's holes where no separator is left to count them; a
    /// flag's site is its word and bit, the flag its slot's item 0.
    fn unit_sides(&self, index: NodeIndex) -> Vec<crate::layout::UnitSides<G::Trivia>> {
        let Some(crate::arena::NodeSite::Record(at)) = self.table.site(index) else { return Vec::new() };
        let Ok(kind) = crate::arena::ArenaRead::header_kind(self.built, at) else { return Vec::new() };
        let units = self.store.units_with(at, self.replaced_list(), self.built).unwrap_or_default();
        units
            .into_iter()
            .filter_map(|(word, item, trivia)| {
                let (slot, item) = (self.slot_key)(kind, word, item.0)?;
                Some(crate::layout::UnitSides { slot: slot.to_owned(), item: crate::types::ItemIndex(item), trivia })
            })
            .collect()
    }

    fn count_cached<V: HeapBytes>(&self, _: &V, _: Option<&V>) {}

    fn grew(&self) {}

    fn forget_met(&self) -> bool {
        self.table.begin_answer();
        self.asked.with(|asked| *asked = None);
        locked(&self.caches.slots).empty();
        locked(&self.caches.items).empty();
        true
    }

    fn nodes(&self) -> Navigation<'_> {
        Navigation::Runs(crate::arena::RunNodes::over(self.built, self.text, &self.table, self.shape))
    }

    fn node_index(&self, nodes: &mut Navigation<'_>, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<NodeIndex> {
        let crate::slot::NodeIdOrCoordinate::NodeId { id, .. } = at else { return None };
        let site = self.named(id)?;
        let index = match nodes {
            Navigation::Runs(runs) => runs.index_at(site),
            Navigation::Tree(_) => None,
        }?;
        if matches!(site, crate::arena::NodeSite::Row { .. }) {
            self.asked.with(|asked| *asked = Some((index, id)));
        }
        Some(index)
    }

    fn holds(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        matches!(at, crate::slot::NodeIdOrCoordinate::NodeId { id, .. } if crate::arena::RunNodes::read_of(self.built, crate::arena::Address(id.address())).is_ok_and(|read| read == self.read))
    }

    fn is_source_root(&self, nodes: &mut Navigation<'_>, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        let crate::slot::NodeIdOrCoordinate::NodeId { id, .. } = at else { return false };
        match (self.named(id), nodes) {
            (Some(site), Navigation::Runs(runs)) => runs.is_source_root(site),
            _ => false,
        }
    }

    fn error_origin(&self, error: &Kid, ctx: &crate::read::ReadCtx<'_>) -> Option<crate::read::Origin> {
        let name = crate::read::NodeNames::name(self, error.index)?;
        Some(crate::read::Origin::Node(crate::query::NamedCoordinate { name, span: error.span(), kind: ctx.stamped_kind(error.grammar, error.display) }))
    }

    fn reader_at<'t>(&'t self, _: &mut Navigation<'t>, _: NodeIndex) -> Option<tree_sitter::TreeCursor<'t>> {
        None
    }

    fn reads(&self) -> Option<&dyn crate::arena::ArenaRead> {
        Some(self.built)
    }

    fn read_side(&self) -> Option<crate::arena::Address> {
        Some(self.read)
    }

    fn place(&self, index: NodeIndex) -> Option<crate::trivia_store::Place> {
        crate::read::NodeNames::name(self, index).map(crate::trivia_store::Place::Node)
    }

    fn written_side(&self, _: NodeIndex, _: TriviaSide) -> Option<Vec<TriviaEntry<G::Trivia>>> {
        None
    }

    fn under(&self, _: &mut dyn Nodes<'_>, holder: NodeIndex, index: NodeIndex) -> bool {
        let Some(site) = crate::read::NodeNames::name(self, index).and_then(|name| self.named(name)) else { return false };
        crate::arena::RunNodes::over(self.built, self.text, &self.table, self.shape).under(holder, site)
    }

    fn replaces_ranges(&self) -> bool {
        self.replaced_list() != crate::arena::CellWord(0)
    }

    fn replaced_sides(&self) -> Vec<(NodeIndex, Option<crate::types::NodeId>, TriviaSide, u32)> {
        let list = self.replaced_list();
        if list == crate::arena::CellWord(0) {
            return Vec::new();
        }
        crate::arena::Replaced::read(self.built, list)
            .ok()
            .into_iter()
            .flatten()
            .filter_map(|entry| match self.index_named(entry.node) {
                Some(index) => Some((index, None, entry.side, entry.offset)),
                None if entry.node.site().is_some() => Some((self.index_named(crate::types::NodeId::record(entry.node.address()))?, Some(entry.node), entry.side, entry.offset)),
                None => None,
            })
            .collect()
    }

    fn set_apart(&self, index: NodeIndex) -> Option<crate::layout_kinds::LayoutKinds> {
        use crate::layout_kinds::LayoutKinds;
        let blank = [LayoutKinds::BLANKLINE, LayoutKinds::DOUBLE_BLANKLINE];
        let gaps = self.grammar.whitespace().0;
        Some(match self.place(index) {
            Some(place @ crate::trivia_store::Place::Node(_)) => blank.into_iter().find(|&gap| gaps.gap_kind(gap).is_some_and(|kind| self.store.ends_with_layout(place, TriviaSide::Trailing, kind, self.replaced_list(), self.built).unwrap_or(false))).unwrap_or(LayoutKinds::NONE),
            _ => LayoutKinds::NONE,
        })
    }

    fn node_names(&self) -> Option<&dyn crate::read::NodeNames> {
        Some(self)
    }

    fn unit_text(&self, kind: KindId) -> Option<Vec<u8>> {
        self.unit_texts.with(|texts| texts.entry(kind).or_insert_with(|| (self.render_unit)(self, kind)).clone())
    }

    /// The starts the parse of the source's read kept in the side record its
    /// entry names (`read_entry_starts`), and those of the nodes a write gave
    /// a side since (`written_sites`), read once a call.
    fn entry_starts<R>(&self, answer: impl FnOnce(Option<&[u32]>) -> R) -> R {
        self.entry_starts.with(|starts| answer(starts.get_or_init(|| self.read_starts()).as_deref()))
    }

    fn named(&self, name: crate::types::NodeId) -> Option<crate::arena::NodeSite> {
        let (shape, _) = self.shape;
        self.sites.with(|sites| crate::arena::site::node_site(self.built, shape, name, sites)).ok().filter(|site| !matches!(site, crate::arena::NodeSite::Unit(_) | crate::arena::NodeSite::Flag { .. }))
    }

    fn cover_side<'t>(&'t self, _: &mut Navigation<'t>, _: NodeIndex, _: TriviaSide) -> Option<&'t crate::trivia_table::Table> {
        None
    }

    fn depth_members(&self, _: &mut Navigation<'_>) -> Option<&crate::trivia_table::DepthMembers> {
        None
    }
}

#[cfg(feature = "arena")]
impl<G: EngineGrammar> crate::read::NodeNames for Records<'_, G> {
    fn name(&self, index: NodeIndex) -> Option<crate::types::NodeId> {
        let site = self.table.site(index)?;
        if let Some((_, name)) = self.asked.with(|asked| *asked).filter(|&(at, _)| at == index && matches!(site, crate::arena::NodeSite::Row { .. })) {
            return Some(name);
        }
        crate::arena::site::site_name_in_place(self.built, site).ok().flatten()
    }
}

#[cfg(feature = "arena")]
impl<'a, G: crate::arena::RecordGrammar> Records<'a, G> {
    /// The records a read left in `built` of the source the record at
    /// `record` was read from, as one call reads them through `engine`, the
    /// node of `record` the first the call names (`NodeIndex::ROOT`).
    ///
    /// # Errors
    ///
    /// What reading the record or its source's entry refuses,
    /// `ArenaError::Malformed` for a record that names no source and for a
    /// record an `ERROR` holds.
    pub fn over(engine: &'a Engine<G>, built: &'a crate::arena::ArenaChunks, record: crate::arena::Address) -> Result<Self, crate::arena::ArenaError> {
        let records = Self::of_read(engine, built, crate::arena::RunNodes::read_of(built, record)?)?;
        crate::arena::RunNodes::holding(built, records.text, record, &records.table, records.shape)?;
        Ok(records)
    }

    /// The records the read `read` left in `built`, as `over` reads them
    /// from the record at `record`, once `read` is still the read its holder
    /// named and `record` lies in its spans; `None` for a record outside
    /// them, which the read did not write.
    ///
    /// # Errors
    ///
    /// `ArenaError::Released` for a read released, or whose directory's
    /// chunk was freed or handed out again, and what reading the read
    /// refuses.
    pub fn in_read(engine: &'a Engine<G>, built: &'a crate::arena::ArenaChunks, read: crate::arena::ReadIdentity, record: crate::arena::Address) -> Result<Option<Self>, crate::arena::ArenaError> {
        if !built.read_wrote(read, record)? {
            return Ok(None);
        }
        let records = Self::of_read(engine, built, read.at)?;
        crate::arena::RunNodes::holding(built, records.text, record, &records.table, records.shape)?;
        Ok(Some(records))
    }

    /// The records the read whose own side record is at `read` left in
    /// `built`, as one call reads them through `engine`, no node named yet.
    ///
    /// # Errors
    ///
    /// What reading the read's side record and its source's entry refuses.
    pub fn of_read(engine: &'a Engine<G>, built: &'a crate::arena::ArenaChunks, read: crate::arena::Address) -> Result<Self, crate::arena::ArenaError> {
        let text = crate::arena::source::text(built, crate::arena::read_source(built, read)?)?;
        let breaks = crate::arena::read_breaks(built, read)?;
        Ok(Self {
            grammar: engine.grammar,
            built,
            table: crate::arena::RunTable::default(),
            shape: G::read_shape(),
            asked: PerCall::default(),
            sites: PerCall::default(),
            entry_starts: PerCall::default(),
            read,
            text,
            breaks,
            caches: ReadCaches::default(),
            options: &engine.options,
            store: engine.written.clone(),
            work: crate::layout::LayoutWorkCounter::default(),
            render_unit: Self::rendered_unit,
            slot_key: G::slot_key,
            unit_texts: PerCall::default(),
            replaced: std::cell::OnceCell::new(),
        })
    }

    /// A unit of `kind` rendered on its own: its kind's text, its line
    /// breaks `\n` whatever newline the options write.
    fn rendered_unit(&self, kind: KindId) -> Option<Vec<u8>> {
        struct NoSources;
        impl SourceTable for NoSources {
            fn source_of(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
                None
            }
        }
        let root = crate::arena::CellAt { cell: crate::arena::Cell::Unit { kind }, node: None, site: None };
        let text = G::render_record(self.grammar, root, None, self.built, &self.store, &crate::prepare::RenderContext::new(self.options, &NoSources)).ok()?;
        Some(crate::line_endings::to_internal(&text).into_owned())
    }

    /// The index the call gives the node `address` names.
    ///
    /// # Errors
    ///
    /// A name of another read, whose nodes this call does not read,
    /// a name no record of the source holds a node of, and a child past its
    /// parent's last.
    pub fn address_index(&self, nodes: &mut Navigation<'_>, address: crate::query::NamedAddress) -> Result<NodeIndex, String> {
        use crate::query::NamedAddress;
        let index = |name: crate::types::NodeId| {
            if crate::arena::RunNodes::read_of(self.built, crate::arena::Address(name.address())).map_err(|e| e.to_string())? != self.read {
                return Err(format!("{name:?} names a node of another read than the one this call reads"));
            }
            self.index_named(name).ok_or_else(|| format!("{name:?} names no node its source's records hold"))
        };
        match address {
            NamedAddress::Own(name) => index(name),
            NamedAddress::Child { parent, index: child } => {
                let parent = index(parent)?;
                nodes.kids(parent).get(child.get() as usize).map(|kid| kid.index).ok_or_else(|| format!("{address:?} names no node its source's records hold"))
            }
        }
    }

    /// The routes from the node `start` names to `items` items this call met
    /// below it, none written yet.
    pub(crate) fn routes_from(&self, start: crate::types::NodeId, items: usize) -> crate::arena::RouteWriter<'_> {
        crate::arena::RouteWriter::new(self.built, &self.table, self.shape, start, items)
    }

    /// The arena the records lie in.
    #[must_use]
    pub fn records_arena(&self) -> &'a dyn crate::arena::ArenaRead {
        self.built
    }

    /// The name the node this call knows by `index` keeps past it; none
    /// for an index the call gave no node, and for a node with no record
    /// of its own that no slot of its holder holds.
    #[must_use]
    pub fn name_at(&self, index: NodeIndex) -> Option<crate::types::NodeId> {
        crate::read::NodeNames::name(self, index)
    }
}

impl<G: EngineGrammar> Drop for ParsedTree<G> {
    /// Drops the tree's sides (`release_sides`).
    fn drop(&mut self) {
        let _ = self.release_sides();
    }
}

/// A value the lookups of one call share and each changes in turn, for the
/// length of one answer: none holds it across another's.
#[derive(Default)]
pub struct PerCall<T>(std::cell::RefCell<T>);

impl<T> PerCall<T> {
    /// What `f` answers given the value to change.
    pub fn with<R>(&self, f: impl FnOnce(&mut T) -> R) -> R {
        f(&mut self.0.borrow_mut())
    }
}

/// What `mutex` holds, whether or not a holder panicked.
fn locked<T>(mutex: &std::sync::Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// What a read of a node by its index answers (`ParsedTree::read_node`):
/// the node, or, when an `ERROR` holds it, that `ERROR`.
#[derive(Debug, Clone, PartialEq)]
pub enum NodeRead<T> {
    Node(T),
    Error(crate::ErrorRead),
}

/// A node's list slots as its tree measures them (`ParsedTree::node_slots`):
/// each slot's stored separator.
#[derive(Debug, Default)]
pub struct NodeSlots {
    layouts: Vec<crate::layout::SlotLayout>,
}

impl HeapBytes for NodeSlots {
    fn heap_bytes(&self) -> usize {
        let Self { layouts } = self;
        layouts.heap_bytes()
    }
}

/// Bits of a handle given over to the node index; the rest carry the tree id.
///
/// Handles cross into JavaScript as JSON numbers and come back as doubles, so
/// the two fields together must stay inside the 53-bit range where a double
/// still counts integers exactly. 32 bits of index (4B nodes in one tree) and
/// 21 of tree id (2M parses in one process) spends that budget exactly.
const HANDLE_INDEX_BITS: u32 = 32;
const HANDLE_INDEX_MASK: u64 = (1u64 << HANDLE_INDEX_BITS) - 1;
/// Largest tree id that still fits beside an index in an exact double.
pub const MAX_TREE_ID: u32 = (1u32 << (53 - HANDLE_INDEX_BITS)) - 1;

/// Mint the next tree id from the process's one counter, which the engine
/// library holds (`sittir_engine::claim_tree_id`). Every engine of every
/// grammar claims from it, so no two of them ever hold a tree under the same
/// id: a coordinate names its tree unambiguously, and an engine handed
/// another engine's coordinate finds no such tree and refuses it rather than
/// slicing whatever tree sits at that index in its own table. Ids are never
/// reused — a stale handle must not come back to life under a later tree —
/// and a handle carries only ids up to `MAX_TREE_ID`, so every claim past it
/// gets `None`.
#[must_use]
pub fn claim_tree_id() -> Option<TreeClaim> {
    claim_on(sittir_engine::claim_tree_id())
}

fn claim_on(id: Option<u32>) -> Option<TreeClaim> {
    id.filter(|&id| id <= MAX_TREE_ID).map(|id| TreeClaim(TreeId(id)))
}

/// The one claim on a tree id a parse consumes (`Engine::parse`): minted only
/// by `claim_tree_id`, and neither copied nor cloned, so each tree holds an
/// id its own claim minted.
#[derive(Debug, PartialEq, Eq)]
pub struct TreeClaim(TreeId);

impl TreeClaim {
    /// The id this claim is on.
    #[must_use]
    pub fn id(&self) -> TreeId {
        self.0
    }

    /// The id, the claim spent on it.
    fn into_id(self) -> TreeId {
        self.0
    }
}

/// Pack a tree id and a node index into one self-identifying handle.
#[must_use]
pub fn encode_handle(tree_id: TreeId, index: NodeIndex) -> TreeHandle {
    TreeHandle((u64::from(tree_id.get()) << HANDLE_INDEX_BITS) | u64::from(index.get()))
}

/// Split a handle back into the tree that minted it and the index within it.
#[must_use]
pub fn decode_handle(handle: TreeHandle) -> (TreeId, NodeIndex) {
    let handle = handle.get();
    (
        TreeId((handle >> HANDLE_INDEX_BITS) as u32),
        NodeIndex((handle & HANDLE_INDEX_MASK) as u32),
    )
}

impl<G: EngineGrammar> ParsedTree<G> {
    /// This tree's identity — the tag carried by every handle it mints.
    #[must_use]
    pub fn tree_id(&self) -> TreeId {
        self.tree_id
    }

    /// The coordinate a read of this tree names the node at `index` by
    /// (`ReadCtx::coordinate_of`); `None` past its last node.
    #[must_use]
    pub fn row_coordinate(&self, index: NodeIndex) -> Option<NodeCoordinate> {
        lookups(self).coordinate(index)
    }

    /// Reject a handle minted by a different tree.
    ///
    /// Indexes are dense and restart at 0 every parse, so without this an
    /// out-of-tree handle lands in range and resolves to whatever node happens
    /// to sit at that index — an unrelated node returned as though it were the
    /// one asked for. The tag turns that into a refusal.
    ///
    /// # Errors
    ///
    /// A handle another tree minted.
    pub fn local_index(&self, handle: TreeHandle) -> Result<NodeIndex, String> {
        let (tree_id, index) = decode_handle(handle);
        if tree_id != self.tree_id {
            return Err(format!("handle {handle} belongs to tree {tree_id}, not tree {}", self.tree_id));
        }
        Ok(index)
    }

    /// Whether this tree minted `handle`.
    #[must_use]
    pub fn owns_handle(&self, handle: TreeHandle) -> bool {
        decode_handle(handle).0 == self.tree_id
    }

    /// Whether each node `addresses` names satisfies `plan`, in order. An
    /// address that names no node of this tree is refused.
    ///
    /// # Errors
    ///
    /// An address that names no node of this tree.
    pub fn plan_holds(&self, addresses: &[Address], plan: &Plan) -> Result<Vec<bool>, String> {
        self.plan_holds_over(addresses, |nodes, address| self.index_in(nodes, address), plan)
    }

    /// The descendant index of the node `address` names, found through
    /// `nodes`.
    fn index_in(&self, nodes: &mut Navigation<'_>, address: Address) -> Result<NodeIndex, String> {
        let missing = || format!("{address:?} names no node of tree {}", self.tree_id);
        let mut resolve = |handle: TreeHandle| -> Result<NodeIndex, String> { node(nodes, self.local_index(handle)?).map(|kid| kid.index).ok_or_else(missing) };
        match address {
            Address::Own { handle } => resolve(handle),
            Address::Child { parent, index } => {
                let parent = resolve(parent)?;
                nodes.kids(parent).get(index.get() as usize).map(|kid| kid.index).ok_or_else(missing)
            }
        }
    }

    /// One batch of the walk under the node `from` names
    /// (`Backing::descendants_under`), each node it finds as the item a read
    /// hands out for it (`QueryItem`), with the route from the start to each
    /// (`BatchRoutes`).
    ///
    /// # Errors
    ///
    /// An address that names no node of this tree, and a resume path that
    /// leaves it.
    pub fn descendants(&self, from: Address, kinds: &[KindId], plan: Option<&Plan>, resume: Option<&[ChildPosition]>, limit: u32, depth: Option<u32>) -> Result<DescendantBatch, String> {
        let mut nodes = Backing::nodes(self);
        let index = self.index_in(&mut nodes, from)?;
        let ctx = self.read_ctx();
        let mut routes = crate::slot_routes::SlotRoutes::new(self.grammar(), nodes.kid(index));
        let mut items = Vec::new();
        let resume = self.each_descendant_under(&mut nodes, index, kinds, plan, resume, limit, depth, &mut |nodes, levels, item| {
            items.push(match item {
                Descendant::Node(kid) => {
                    routes.node(levels);
                    QueryItem::Node(QueryCoordinate::from(ctx.coordinate_of(&nodes.counted(kid))))
                }
                Descendant::Unit(kind) => {
                    routes.unit();
                    QueryItem::Unit(kind)
                }
            });
        })?;
        let crate::query::BatchRoutes { prefixes, routes } = routes.finish();
        Ok(DescendantBatch { items, resume, origin: encode_handle(self.tree_id, index), prefixes, routes })
    }

    /// Whether a table the tree counts grew since the last call, and so
    /// holds other than its last report (`native_bytes`). A new tree has
    /// grown.
    pub fn take_grown(&mut self) -> bool {
        std::mem::take(&mut self.grown) | (!self.copy && self.parsed.take_grown())
    }

    /// What a walk of the read caches finds their values hold: the count
    /// `count_cached` keeps.
    #[cfg(test)]
    fn cached_by_walk(&self) -> usize {
        let ReadCaches { lines: _, slots, items } = &self.parsed.caches;
        locked(slots).values().map(HeapBytes::heap_bytes).sum::<usize>() + locked(items).values().map(HeapBytes::heap_bytes).sum::<usize>()
    }

    /// Drops the tree's written sides, releasing the built records those
    /// held (`TriviaStore::release_rows`), and answers whether one did.
    /// Dropping the tree releases them too; once released, a release finds
    /// none.
    #[must_use]
    pub fn release_sides(&mut self) -> bool {
        self.store.release_rows(&self.sides.take())
    }

    /// A tree over the same parsed source, under the id `claim` is on, that
    /// has the sides written to this one so far as its own, holding the built
    /// records among them: a write to either tree leaves the other's sides,
    /// and either is dropped without the other. Those sides are all it takes
    /// up beside its own size, which this one goes on counting without
    /// (`native_bytes`): what reading either measures of the source is kept
    /// for both.
    ///
    /// # Errors
    ///
    /// What holding a built record refuses.
    pub fn copied(&self, claim: TreeClaim) -> Result<Self, String> {
        let mut copy = Self {
            parsed: Arc::clone(&self.parsed),
            copy: true,
            tree_id: claim.into_id(),
            store: self.store.clone(),
            sides: crate::trivia_store::SideRows::default(),
            grown: true,
        };
        for (&(index, side), entries) in self.sides.range(..) {
            #[cfg(feature = "arena")]
            copy.store.adopt(entries).map_err(|e| e.to_string())?;
            copy.sides.insert(index, side, entries.clone());
        }
        Ok(copy)
    }

    /// Whether descendant `index` names a node of the tree.
    #[must_use]
    pub fn names(&self, index: NodeIndex) -> bool {
        index.index() < self.parsed.nodes as usize
    }

    /// How many steps the tree's placement has taken so far
    /// (`Placement::steps`), placing nothing.
    #[must_use]
    pub fn placement_steps(&self) -> u64 {
        self.parsed.trivia.steps()
    }

    /// The tree's trivia with every layout owner placed.
    #[must_use]
    pub fn placed_trivia(&self) -> &Placement {
        let grammar = self.parsed.grammar;
        self.parsed.trivia.place_all(crate::trivia_table::Source { nodes: &mut self.nodes(), routes: &|nodes: &mut dyn Nodes<'_>, at: &Kid| grammar.slot_routes(nodes, at) });
        &self.parsed.trivia
    }
}

impl<G: EngineGrammar> ParsedTree<G> {
    /// The bytes the tree holds natively: its own size, its written sides,
    /// and its parsed source with every table measured of it, which a copy
    /// leaves to the tree it was copied from.
    ///
    /// A count is refused while anything borrows the tree:
    ///
    /// ```compile_fail,E0502
    /// use sittir_core::engine::Backing as _;
    /// fn count<G: sittir_core::engine::EngineGrammar>(tree: &mut sittir_core::ParsedTree<G>) -> usize {
    ///     let source = tree.source();
    ///     let bytes = tree.native_bytes();
    ///     source.len() + bytes
    /// }
    /// ```
    #[must_use]
    pub fn native_bytes(&mut self) -> usize {
        let Self { parsed, copy, tree_id: _, store: _, sides, grown: _ } = self;
        let source = if *copy { 0 } else { std::mem::size_of::<ParsedSource<G>>() + parsed.heap_bytes() };
        std::mem::size_of::<Self>() + source + sides.bytes()
    }
}


impl<G: EngineGrammar> ParsedTree<G> {
    /// The parsed tree-sitter tree, each call counted in the tree's layout
    /// work (`LayoutWork::tree_reads`): every path to the tree passes here.
    #[must_use]
    pub fn tree(&self) -> &tree_sitter::Tree {
        self.parsed.work.tree_reads(1);
        &self.parsed.tree
    }
}


impl<G: EngineGrammar> ParsedTree<G> {
    /// Navigation of tree-sitter's tree for one call, its moves counted in
    /// the tree's layout work: what a reader of the tree's nodes reads
    /// through.
    #[must_use]
    pub fn tree_nodes(&self) -> TreeNodes<'_> {
        TreeNodes::new(self.tree(), self.parsed.source.as_bytes(), &self.parsed.work)
    }
}


impl<G: EngineGrammar> ParsedTree<G> {
    /// The node at `index` read into `T`, `depth` levels down, seating no
    /// sides; index 0 is the root.
    pub fn read<T: crate::read::ReadNode>(&self, index: crate::types::NodeIndex, depth: crate::read::Depth) -> Result<T, crate::read::ReadError> {
        crate::read::read_from::<T>(self.tree_nodes().reader(index), &mut self.read_ctx(), depth)
    }
}


impl<G: EngineGrammar> ParsedTree<G> {
    /// The node at `index` read into `T`, `depth` levels down, seating no
    /// sides and reading a list's items with it (`ReadCtx::inline_items`),
    /// or, when an `ERROR` holds it, that `ERROR` as `read_error` reads it:
    /// one navigation answers both. `None` past the tree's last node.
    pub fn read_node<T: crate::read::ReadNode>(&self, index: crate::types::NodeIndex, depth: crate::read::Depth) -> Option<Result<NodeRead<T>, crate::read::ReadError>> {
        let mut nodes = self.nodes();
        node(&mut nodes, index)?;
        let mut ctx = self.read_ctx().inline_items();
        if let Some(error) = nodes.error_holding(index) {
            return Some(Ok(NodeRead::Error(self.error_at(&error, &ctx)?)));
        }
        let mut cursor = self.reader_at(&mut nodes, index)?;
        Some(T::read(&mut cursor, &mut ctx, depth).map(NodeRead::Node))
    }
}


impl<G: EngineGrammar> ParsedTree<G> {
    /// The layout of the node at `index` that a node rebuilt from it takes
    /// over: each side with entries (`trivia_side`), its units' sides
    /// (`unit_sides`), its list slots' stored layouts (`slot_layouts`) and,
    /// for the source's root, the flanks beside its inner entries
    /// (`inner_flanks`), found through one set of lookups.
    #[must_use]
    pub fn node_layout(&self, index: crate::types::NodeIndex) -> crate::layout::NodeLayout<G::Trivia> {
        let seating = self.seating();
        let side = |side| seating.lookups.borrow_mut().side_entries(index, side, false);
        let inner = side(TriviaSide::Inner);
        crate::layout::NodeLayout {
            flanks: if index == NodeIndex::ROOT { inner_flanks(&inner, self.source().as_bytes()) } else { crate::layout_kinds::Flanks::default() },
            trivia: trivia_of([side(TriviaSide::Leading), side(TriviaSide::Trailing), inner]),
            units: seating.unit_sides(index),
            slots: crate::read::SideLookup::slots(&seating, index),
            ..crate::layout::NodeLayout::default()
        }
    }

    /// Replace `side` of the node at `index` with `entries`, holding the
    /// built records among them (`TriviaStore::hold`) and releasing those the
    /// side held, and mark the tree grown: its rows count in its native
    /// bytes. The tree is marked even when the release is refused, since it
    /// comes after the side is written.
    ///
    /// # Errors
    ///
    /// An inner side of a node that is not empty (`refuses_inner`), and what
    /// holding or releasing a built record refuses, before the side is
    /// written when a new entry's record is refused.
    #[cfg(feature = "arena")]
    pub fn write_trivia_side(&mut self, index: crate::types::NodeIndex, side: TriviaSide, entries: Vec<TriviaEntry<G::Trivia>>) -> Result<(), String> {
        if let Some(kind) = refuses_inner(self, index, side) {
            return Err(not_empty(kind));
        }
        let entries = crate::trivia_store::kept(entries);
        self.store.adopt(&entries).map_err(|e| e.to_string())?;
        let replaced = self.sides.insert(index, side, entries);
        self.grown = true;
        self.store.release_entries(replaced.as_deref().unwrap_or_default()).map_err(|e| e.to_string())
    }

    /// Replace `side` of the node at `index` with `entries`, and mark the
    /// tree grown: its rows count in its native bytes.
    ///
    /// # Errors
    ///
    /// An inner side of a node that is not empty (`refuses_inner`); no entry
    /// names a built record.
    #[cfg(not(feature = "arena"))]
    pub fn write_trivia_side(&mut self, index: crate::types::NodeIndex, side: TriviaSide, entries: Vec<TriviaEntry<G::Trivia>>) -> Result<(), String> {
        if let Some(kind) = refuses_inner(self, index, side) {
            return Err(not_empty(kind));
        }
        self.sides.insert(index, side, crate::trivia_store::kept(entries));
        self.grown = true;
        Ok(())
    }

    /// Replace each side `units` gives of a unit child of the node at
    /// `index`, the unit named by its slot's key and its item there
    /// (`read::unit_child`), as `write_trivia_side` replaces a node's side;
    /// the sides `units` does not give stay.
    ///
    /// # Errors
    ///
    /// A unit no child of the node is, and what `write_trivia_side`
    /// refuses, before any side is written when a unit is none.
    pub fn write_unit_sides(&mut self, index: crate::types::NodeIndex, units: Vec<crate::layout::UnitSides<G::Trivia>>) -> Result<(), String> {
        let targets = {
            let seating = self.seating();
            let routed = seating.routed(index);
            let routed = routed.as_ref().as_ref().ok_or_else(|| format!("the node at {index:?} has no unit children"))?;
            units
                .into_iter()
                .map(|unit| crate::read::unit_child(routed, &unit.slot, unit.item).map(|at| (at, unit.trivia)).ok_or_else(|| format!("the node at {index:?} has no unit at {} item {:?}", unit.slot, unit.item)))
                .collect::<Result<Vec<_>, String>>()?
        };
        for (at, trivia) in targets {
            for (side, entries) in [(TriviaSide::Leading, trivia.leading), (TriviaSide::Trailing, trivia.trailing), (TriviaSide::Inner, trivia.inner)] {
                if let Some(entries) = entries {
                    self.write_trivia_side(at, side, entries)?;
                }
            }
        }
        Ok(())
    }
}


// ─── Lookups ─────────────────────────────────────────────────────────────────

/// The lookups by descendant index one call makes in a tree, each through
/// the call's one navigation (`Navigation`), which moves its cursor from
/// where the last left it: a pass that looks up nodes near one another, as a
/// read in order does, costs the path between them, not the path from the
/// root. A lookup that reads or renders a node lends the cursor to that
/// read.
struct Lookups<'t, G: EngineGrammar, B: Backing<G>> {
    tree: &'t B,
    grammar: std::marker::PhantomData<fn() -> G>,
    nodes: Navigation<'t>,
    /// Each child of a node one of whose children's leading side was asked,
    /// by its index: for an item of a list slot, the blank-line kind the
    /// source sets it apart with (`list_slots::list_items`); none for any
    /// other child and for an item set apart with none.
    apart: HashMap<NodeIndex, Option<crate::layout_kinds::LayoutKinds>, crate::heap::IndexState>,
    /// The nodes under the last holder asked about whose bytes hold no blank
    /// line (`LineTable::holds_blank_line`), none of which the source sets
    /// apart from another.
    unbroken: std::ops::Range<NodeIndex>,
    /// The index the call gave each node it was asked about by its id.
    ids: HashMap<crate::types::NodeId, NodeIndex, crate::heap::IndexState>,
    /// Where the call's frames stand in the tree's entry starts.
    entries: EntryCursor,
    /// Whether these are a render's: each answer forgets the nodes the one
    /// before it met (`Backing::forget_met`).
    answers_alone: bool,
}

/// The node a source-table call names, as its lookups read it: its index
/// here, the bytes it is named over, the kind a read stamped on it, and the
/// edges whose neighbour its holder changed.
#[derive(Debug, Clone, Copy)]
struct Named {
    index: NodeIndex,
    span: Span,
    stamp: Option<KindId>,
    changed: crate::slot::ChangedEdges,
}

/// Where a walk stands in a sorted list of entry starts: the first start
/// not before the last span it asked about, and that span's start. A walk
/// that keeps to source order steps through the starts once and, past the
/// last, asks nothing; a span before the last one asked about, and the
/// first, seeks.
#[derive(Debug, Default, Clone, Copy)]
struct EntryCursor {
    at: Option<(usize, u32)>,
}

impl EntryCursor {
    /// Whether one of `starts` lies within `span`, both ends included.
    fn within(&mut self, starts: &[u32], span: Span) -> bool {
        let at = match self.at {
            Some((at, last)) if span.start >= last => {
                if at == starts.len() {
                    return false;
                }
                at + starts[at..].iter().take_while(|&&start| start < span.start).count()
            }
            _ => starts.partition_point(|&start| start < span.start),
        };
        self.at = Some((at, span.start));
        starts.get(at).is_some_and(|&start| start <= span.end)
    }
}

impl<G: EngineGrammar, B: Backing<G>> Lookups<'_, G, B> {
    /// The node at `index`, `None` past the tree's last node.
    fn kid(&mut self, index: NodeIndex) -> Option<Kid> {
        node(&mut self.nodes, index)
    }

    /// The coordinate a read of the tree names the node at `index` by
    /// (`ReadCtx::coordinate_of`); `None` past its last node.
    fn coordinate(&mut self, index: NodeIndex) -> Option<NodeCoordinate> {
        let kid = self.kid(index)?;
        let kid = self.nodes.counted(kid);
        Some(self.tree.read_ctx().coordinate_of(&kid))
    }

    /// Starts an answer of a render: where the backing names nodes by the
    /// ids its navigations give them, what the last answer met is forgotten.
    fn begin_answer(&mut self) {
        if self.answers_alone && self.tree.forget_met() {
            crate::heap::emptied(&mut self.ids);
            crate::heap::emptied(&mut self.apart);
            self.unbroken = NodeIndex::ROOT..NodeIndex::ROOT;
        }
    }

    /// The index of the node `at` names, an id's kept for the call.
    fn index_of(&mut self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<NodeIndex> {
        let id = match at {
            crate::slot::NodeIdOrCoordinate::NodeId { id, .. } => Some(id),
            crate::slot::NodeIdOrCoordinate::Coordinate(_) => None,
        };
        if let Some(index) = id.and_then(|id| self.ids.get(&id).copied()) {
            return Some(index);
        }
        let tree = self.tree;
        let index = tree.node_index(&mut self.nodes, at)?;
        if let Some(id) = id {
            self.ids.insert(id, index);
        }
        Some(index)
    }

    /// The node `at` names, a coordinate's facts its own and an id's read
    /// from its record through the id.
    fn named(&mut self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<Named> {
        let index = self.index_of(at)?;
        Some(match at {
            crate::slot::NodeIdOrCoordinate::Coordinate(coord) => Named { index, span: coord.span, stamp: coord.kind, changed: coord.changed() },
            crate::slot::NodeIdOrCoordinate::NodeId { changed, .. } => {
                let kid = self.kid(index)?;
                Named { index, span: kid.span(), stamp: Some(self.tree.read_ctx().stamped_kind(kid.grammar, kid.display)), changed }
            }
        })
    }

    /// The entries `ParsedTree::side_entries` answers.
    fn side_entries(&mut self, index: NodeIndex, side: TriviaSide, edge_changed: bool) -> Vec<SideEntry<G::Trivia>> {
        let mut entries = self.seated(index, side, true);
        if edge_changed {
            crate::trivia::without_edge_runs(&mut entries, side, |entry| match entry {
                SideEntry::Layout(_) => true,
                SideEntry::Written(entry) => entry.is_layout(),
                SideEntry::Source { .. } => false,
            });
        }
        entries
    }


    /// The list slots of the node at `index`, measured on first use and
    /// kept (`list_slots::slot_gaps`). A slot's separator is the one most of
    /// its gaps hold, a tie going to the one the options write there
    /// (`ResolvedOptions::separator_of`), stored only where the options hold
    /// a separator site and it differs from that site's arm: a list with no
    /// site has the one separator its template writes.
    fn node_slots(&mut self, index: crate::types::NodeIndex) -> Arc<NodeSlots> {
        use crate::list_slots::{stored_separator, SlotGaps};
        let tree = self.tree;
        if let Some(slots) = locked(&tree.caches().slots).get(&index) {
            return Arc::clone(slots);
        }
        let at = self.nodes.kid(index);
        let mut measured = NodeSlots::default();
        if let Some(stamped) = tree.stamped_slots(index, at.grammar) {
            measured.layouts = stamped;
        } else {
            let slots = tree.grammar().slot_routes(&mut self.nodes, &at).map_or_else(Vec::new, |routed| crate::list_slots::slot_gaps(&routed));
            let preferred = tree.options().separator_of(at.grammar);
            for SlotGaps { key, gaps } in &slots {
                let kinds: Vec<KindId> = gaps.iter().map(|gap| gap.separator.kind).collect();
                let separator = stored_separator(&kinds, preferred);
                measured.layouts.push(crate::layout::SlotLayout { slot: (*key).to_string(), separator, ..crate::layout::SlotLayout::default() });
            }
        }
        let measured = Arc::new(measured);
        let replaced = locked(&tree.caches().slots).insert(index, Arc::clone(&measured));
        tree.count_cached(&measured, replaced.as_ref());
        measured
    }

    /// What `ParsedTree::slot_separator` answers.
    fn slot_separator(&mut self, index: NodeIndex) -> Option<KindId> {
        let stored = self.node_slots(index).layouts.iter().find_map(|layout| layout.separator);
        stored.or_else(|| self.tree.options().separator_of(self.kid(index)?.grammar))
    }

    /// What `ParsedTree::slot_layouts` answers.
    fn slot_layouts(&mut self, index: NodeIndex) -> Vec<crate::layout::SlotLayout> {
        self.node_slots(index).layouts.iter().filter(|layout| !layout.is_empty()).cloned().collect()
    }

    /// The entries of `side` of the node at `index`. A node the engine's
    /// store keeps the sides of has the ones its store holds, each record a
    /// read left as its node's coordinate while that node renders as its
    /// source (`parse_placed`, `read_entry`): those a write gave it, as
    /// written, else those its parse placed, as the assignment gives them.
    /// Any other node
    /// has the ones a write gave it, else, in a tree its parse did not place
    /// (`Backing::PLACED_AT_PARSE`), the ones the assignment gives it
    /// (`assigned`, with its layout when `layout`).
    fn seated(&mut self, index: NodeIndex, side: TriviaSide, layout: bool) -> Vec<SideEntry<G::Trivia>> {
        let tree = self.tree;
        let stored = match tree.place(index) {
            #[cfg(feature = "arena")]
            Some(place) => return self.seated_at(place, side, layout),
            #[cfg(not(feature = "arena"))]
            Some(_) => Vec::new(),
            None => match tree.written_side(index, side) {
                Some(written) => written,
                None if B::PLACED_AT_PARSE => Vec::new(),
                None => return self.assigned(index, side, layout),
            },
        };
        stored.into_iter().map(SideEntry::Written).collect()
    }

    /// `side` of the node or site at `place`, as `seated` seats a node this
    /// tree's read keeps: the entries its parse placed, or the row its
    /// read's list of replaced ranges holds for the side in their place.
    #[cfg(feature = "arena")]
    fn seated_at(&mut self, place: crate::trivia_store::Place, side: TriviaSide, layout: bool) -> Vec<SideEntry<G::Trivia>> {
        let tree = self.tree;
        let list = tree.replaced_list();
        let stored = tree.reads().and_then(|arena| tree.store().side_in(place, side, list, arena).ok().flatten()).unwrap_or_default();
        let edited = tree.reads().is_some_and(|arena| crate::trivia_store::TriviaStore::<G::Trivia>::edited(place, side, list, arena).unwrap_or(false));
        let placed = stored.into_iter().filter_map(|entry| self.parse_placed(entry, layout || edited));
        if !edited {
            return placed.collect();
        }
        placed.map(|entry| SideEntry::Written(entry.into_entry())).collect()
    }

    /// The index of the node this tree's read left `entry`'s record for,
    /// while that node renders as its source (`renders_as_source`). A record
    /// another read left, of the same text or not, keeps its own source.
    #[cfg(feature = "arena")]
    fn read_index(&mut self, entry: &TriviaEntry<G::Trivia>) -> Option<NodeIndex> {
        let TriviaEntry::Record(record) = entry else { return None };
        let tree = self.tree;
        let ours = tree.reads().and_then(|arena| crate::arena::RunNodes::read_of(arena, record.record.at).ok()).is_some_and(|read| tree.read_side() == Some(read));
        if !ours {
            return None;
        }
        let index = match &mut self.nodes {
            Navigation::Runs(runs) => runs.index_of(record.record.at).ok(),
            Navigation::Tree(_) => None,
        }?;
        self.renders_as_source(index).then_some(index)
    }

    /// An entry of a side its parse placed, as the assignment gives it
    /// (`placement_side`): a read's record that renders as its source
    /// (`read_index`) as that, an `ERROR` as its text, which holds no sides,
    /// and a whitespace member as layout, kept only when `layout`.
    #[cfg(feature = "arena")]
    fn parse_placed(&mut self, entry: TriviaEntry<G::Trivia>, layout: bool) -> Option<SideEntry<G::Trivia>> {
        let Some(kid) = self.read_index(&entry).and_then(|index| self.kid(index)) else {
            return if entry.is_layout() { layout.then_some(SideEntry::Layout(entry)) } else { Some(SideEntry::Written(entry)) };
        };
        let (kind, span) = (self.tree.read_ctx().stamped_kind(kid.grammar, kid.display), kid.span());
        if kind == KindId::ERROR {
            let text = TriviaText::of_source(KindId::ERROR, self.tree.source(), span, None);
            return Some(SideEntry::Source { kind, span, entry: TriviaEntry::new(SlotValue::Node(G::Trivia::from_text(text))) });
        }
        let TriviaEntry::Record(mut record) = entry else { return None };
        record.as_source = Some(crate::trivia::SourceEntry { span, read: self.tree.read_side()?, edges: None });
        Some(SideEntry::Source { kind, span, entry: TriviaEntry::Record(record) })
    }

    /// The entries the assignment gives `side` of the node at `index`: each
    /// extra, `ERROR` and member, and when `layout` the line-break members of
    /// the gaps the side holds and a list item's blank line, as a parse
    /// places them in arena storage. Every other gap takes the options.
    fn assigned(&mut self, index: NodeIndex, side: TriviaSide, layout: bool) -> Vec<SideEntry<G::Trivia>> {
        let mut entries = self.placement_side(index, side, layout);
        if side == TriviaSide::Trailing && layout {
            self.list_item_trailing(index, &mut entries);
        }
        entries
    }

    /// The trailing side of the node at `index` as a rebuilt list writes it
    /// when the node is an item of a list slot the source sets apart from
    /// the item after it (`list_slots::list_items`): the member of the
    /// blank-line kind it sets it apart with last.
    fn list_item_trailing(&mut self, index: NodeIndex, entries: &mut Vec<SideEntry<G::Trivia>>) {
        let apart = match self.tree.set_apart(index) {
            Some(apart) => Some(apart).filter(|&kind| kind != crate::layout_kinds::LayoutKinds::NONE),
            None => self.routed_apart(index),
        };
        let Some(kind) = apart else { return };
        let blank = self.tree.layout_member(kind);
        entries.extend(blank.map(|member| SideEntry::Layout(TriviaEntry::new(SlotValue::Node(member)))));
    }

    /// The blank-line kind the source sets the item after the node at
    /// `index` apart from it with, the node an item of a list slot
    /// (`list_slots::list_items`) or the element at the trailing edge of the
    /// wrapper that item is (`SurfaceKinds::exposes_in_place`), its holder routed
    /// once for all its children. A holder whose bytes hold no blank line
    /// (`LineTable::holds_blank_line`) is not routed, and answers for every
    /// node under it (`unbroken`), but for a wrapper, whose own edge may be
    /// its list's.
    fn routed_apart(&mut self, index: NodeIndex) -> Option<crate::layout_kinds::LayoutKinds> {
        if self.unbroken.contains(&index) {
            return None;
        }
        if !self.apart.contains_key(&index) {
            let wrappers = self.tree.grammar().surface_kinds().wrappers;
            let mut item = index;
            let parent = loop {
                let parent = self.nodes.parent(item)?;
                if !wrappers.contains(&self.nodes.kid(parent).grammar) || self.edge_item(parent, TriviaSide::Trailing) != Some(item) {
                    break parent;
                }
                item = parent;
            };
            let tree = self.tree;
            let at = self.nodes.kid(parent);
            if tree.lines().holds_blank_line(at.span()) == Some(false) {
                if !wrappers.contains(&at.grammar) {
                    self.unbroken = at.index + 1..at.index + at.count;
                }
                return None;
            }
            if let Some(routed) = tree.grammar().slot_routes(&mut self.nodes, &at) {
                self.apart.extend(routed.children.iter().map(|child| (child.index, None)));
                for (item, kind) in crate::list_slots::list_items(&routed, tree.source().as_bytes()) {
                    let mut at = item;
                    for inner in self.edge_items(item, TriviaSide::Trailing) {
                        self.apart.entry(at).or_insert(None);
                        at = inner;
                    }
                    self.apart.insert(at, kind);
                }
            } else {
                let kids = self.nodes.kids(parent);
                self.apart.extend(kids.iter().map(|kid| (kid.index, None)));
            }
            self.apart.entry(index).or_insert(None);
        }
        self.apart[&index]
    }

    /// The entries the placement gives `side` of the node at `index`
    /// (`assigned`), before a list writes its item's leading side: each
    /// extra, `ERROR` and member in source order, and when `layout` the
    /// layout members of the gaps the side holds
    /// (`trivia_table::with_line_breaks`), but none for the single line
    /// break after an entry that ends its line (`ResolvedOptions::ends_line`),
    /// which is its own (`After::beyond_own_break`); none inside a node that
    /// has no inside
    /// (`SurfaceKinds::has_inside`).
    fn placement_side(&mut self, index: NodeIndex, side: TriviaSide, layout: bool) -> Vec<SideEntry<G::Trivia>> {
        let tree = self.tree;
        let Some(table) = tree.cover_side(&mut self.nodes, index, side) else { return Vec::new() };
        let assigned = table.side(index, side);
        if assigned.is_empty() || side == TriviaSide::Inner && self.kid(index).is_some_and(|kid| !tree.grammar().surface_kinds().has_inside(kid.grammar)) {
            return Vec::new();
        }
        let ctx = tree.read_ctx();
        let entry = TriviaEntry::new;
        let entries: Vec<_> = assigned
            .iter()
            .filter_map(|&assigned| {
                let kid = self.kid(assigned.index())?;
                let (before, after) = crate::trivia_table::line_breaks_beside(tree.source().as_bytes(), kid.span(), kid.grammar);
                let breaks = (before, crate::trivia_table::beyond_own_break(after, tree.options().ends_line(kid.grammar)));
                if let crate::trivia_table::Assigned::Error(_) = assigned {
                    let text = TriviaText::of_source(kid.grammar, tree.source(), kid.span(), None);
                    return Some((SideEntry::Source { kind: kid.grammar, span: kid.span(), entry: entry(SlotValue::Node(G::Trivia::from_text(text))) }, breaks));
                }
                let coord = ctx.coordinate_of(&self.nodes.counted(kid));
                Some((SideEntry::Source { kind: coord.kind?, span: coord.span, entry: entry(SlotValue::Coord(coord)) }, breaks))
            })
            .collect();
        let mut seated = Vec::with_capacity(2 * entries.len());
        if layout {
            let layout_of = |gap| tree.layout_member(gap).map(|member| SideEntry::Layout(entry(SlotValue::Node(member))));
            crate::trivia_table::with_line_breaks(side, entries, layout_of, &mut seated);
        } else {
            seated.extend(entries.into_iter().map(|(entry, _)| entry));
        }
        seated
    }

    /// What `SideLookup::leading_start` answers: the first byte of the source
    /// extras and `ERROR`s seated on the leading side of the node at `index`
    /// and of each edge item it passes that side to (`edge_items`), as its
    /// render frames them (`frame_levels`), the sides' layout left
    /// unmeasured; none on a side a write gave it, whose entries a snapshot
    /// does not measure.
    fn leading_start(&mut self, index: NodeIndex) -> Option<u32> {
        let passed = self.edge_items(index, TriviaSide::Leading);
        let starts = |entry: SideEntry<G::Trivia>| match entry {
            SideEntry::Source { span, .. } => Some(span.start),
            SideEntry::Layout(_) | SideEntry::Written(_) => None,
        };
        std::iter::once(index).chain(passed).flat_map(|node| self.seated(node, TriviaSide::Leading, false)).filter_map(starts).min()
    }

    /// The first and last child of the node at `index`, extras and `ERROR`s
    /// included, a fixed token or unit its render body writes at an edge
    /// standing at that edge of its bytes (`SideLookup::end_children`).
    fn end_children(&mut self, index: NodeIndex) -> Option<[Kid; 2]> {
        let holder = self.kid(index)?;
        let options = self.tree.options();
        let mut at = |side: crate::options::Side| {
            if self.nodes.edge_token(&holder, side, &|kind| options.separator_of(kind)).is_none() {
                return self.nodes.edge(index, side);
            }
            let edge = if side == crate::options::Side::Before { holder.start } else { holder.end };
            Some(Kid { start: edge, end: edge, count: 1, extra: false, ..holder })
        };
        Some([at(crate::options::Side::Before)?, at(crate::options::Side::After)?])
    }

    /// The sides a coordinate of the node at `index` renders between, as
    /// `entries` gives each node's, outermost first, each frame's leading,
    /// trailing and inner sides: the node's own, then a frame for each item
    /// a list at its start or its end passes the extras and `ERROR`s of that
    /// edge to (`edge_items`), holding that one side, as the item
    /// frames itself where the list is read as a node. The coordinate's bytes
    /// hold each item's. A node no entry can be within reads no side
    /// (`Backing::entry_starts`, through the call's cursor): its one frame
    /// is empty.
    fn frame_levels(&mut self, index: NodeIndex, mut entries: impl FnMut(&mut Self, NodeIndex, TriviaSide) -> Vec<SideEntry<G::Trivia>>) -> Vec<[Vec<SideEntry<G::Trivia>>; 3]> {
        if let Some(span) = self.kid(index).map(|kid| kid.span()) {
            let cursor = &mut self.entries;
            if !self.tree.entry_starts(|starts| starts.is_none_or(|starts| cursor.within(starts, span))) {
                return vec![[Vec::new(), Vec::new(), Vec::new()]];
            }
        }
        let mut levels = vec![[entries(self, index, TriviaSide::Leading), entries(self, index, TriviaSide::Trailing), entries(self, index, TriviaSide::Inner)]];
        for side in [TriviaSide::Leading, TriviaSide::Trailing] {
            for item in self.edge_items(index, side) {
                let held = entries(self, item, side);
                levels.push(if side == TriviaSide::Leading { [held, Vec::new(), Vec::new()] } else { [Vec::new(), held, Vec::new()] });
            }
        }
        levels
    }

    /// Each item the extras and `ERROR`s at the node at `index`'s edge on
    /// `side` pass to, outermost first: a list's there (`edge_item`), then,
    /// where that item is a list or a wrapper, its own.
    fn edge_items(&mut self, index: NodeIndex, side: TriviaSide) -> Vec<NodeIndex> {
        let first = self.edge_item(index, side);
        std::iter::successors(first, |&item| self.edge_item(item, side)).collect()
    }

    /// The item of a list at the node at `index`'s edge on `side` that the
    /// edge's extras and `ERROR`s pass to (`trivia_table::edge_item`).
    fn edge_item(&mut self, index: NodeIndex, side: TriviaSide) -> Option<NodeIndex> {
        let tree = self.tree;
        if !tree.holds_entries(&mut self.nodes, index) {
            return None;
        }
        let list = self.kid(index)?;
        let kinds = self.tree.grammar().surface_kinds();
        crate::trivia_table::edge_item(&mut self.nodes, &list, kinds, side).map(|item| item.index)
    }

    /// The sides `at` renders between, as the tree's table and writes give
    /// each node's (`frame_levels`, `side_entries`).
    fn side_levels(&mut self, at: Named) -> Vec<[Vec<SideEntry<G::Trivia>>; 3]> {
        let changed = at.changed;
        self.frame_levels(at.index, |lookups, node, side| lookups.side_entries(node, side, changed.on(side)))
    }

    /// What `SourceTable::framed_span` answers for `at`: the extras and
    /// `ERROR`s of its sides as `side_levels` seats them, which their layout
    /// does not move.
    fn framed_span(&mut self, at: Named) -> Span {
        let levels = self.frame_levels(at.index, |lookups, node, side| lookups.seated(node, side, false));
        let spans = |side: usize| {
            levels.iter().flat_map(move |level| &level[side]).filter_map(|entry| match entry {
                SideEntry::Source { span, .. } => Some(*span),
                SideEntry::Layout(_) | SideEntry::Written(_) => None,
            })
        };
        Span {
            start: spans(0).map(|span| span.start).min().map_or(at.span.start, |start| start.min(at.span.start)),
            end: spans(1).map(|span| span.end).max().map_or(at.span.end, |end| end.max(at.span.end)),
        }
    }

    /// Whether the node at `index` renders through its template: the read's
    /// list of replaced ranges replaces its own inner side. Every other side
    /// the list holds is a hole in the bytes of a node above it (`holes`).
    fn renders_through_template(&mut self, index: NodeIndex) -> bool {
        self.tree.replaces_ranges() && self.tree.replaced_sides().iter().any(|&(at, unit, side, _)| at == index && unit.is_none() && side == TriviaSide::Inner)
    }

    /// Whether the node at `index` still renders as its source bytes, holes
    /// aside (`renders_through_template`). The one test a render's root
    /// (`arena::source_root`), a record's prepared sides
    /// (`SourceTable::renders_as_source`) and a side its parse placed
    /// (`parse_placed`) apply to a read's node.
    fn renders_as_source(&mut self, index: NodeIndex) -> bool {
        !self.renders_through_template(index)
    }

    /// The node `at` names, when `at` spans the bytes a coordinate of that
    /// node spans (`ReadCtx::span_at`): none for a coordinate over other
    /// bytes, as one of an extra its node holds is.
    fn named_kid(&mut self, at: Named) -> Option<Kid> {
        let kid = self.kid(at.index)?;
        (self.tree.read_ctx().span_at(kid.index, kid.span()) == at.span).then_some(kid)
    }

    /// What `SourceTable::holes` answers for `at`: each side the read's
    /// list names of a node under it that none of its frames holds
    /// (`framed_items`), over its range of the source, filled by its written
    /// entries; none for a coordinate over other bytes than its node's, as
    /// an extra its node holds is. A leading side's range runs
    /// from where the list says it starts to where its node starts; a
    /// trailing side's from where its node ends to where the last record
    /// its parse placed on it ends. At one offset a trailing side comes
    /// before a leading one, an inner node's trailing side before an outer
    /// node's, and an outer node's leading side before an inner node's.
    fn holes(&mut self, at: Named) -> Vec<crate::trivia::Hole> {
        let replaced = self.tree.replaced_sides();
        if replaced.is_empty() {
            return Vec::new();
        }
        let Some(holder) = self.named_kid(at) else { return Vec::new() };
        let framed = self.framed_items(holder.index);
        let mut holes = Vec::new();
        for (index, unit, side, offset) in replaced {
            if let Some(unit) = unit {
                if framed.iter().any(|&(item, edge)| edge == side && self.tree.node_names().and_then(|names| names.name(item)) == Some(unit)) {
                    continue;
                }
                if index == holder.index || self.tree.under(&mut self.nodes, holder.index, index) {
                    holes.extend(self.unit_hole(holder, index, unit, side, offset).map(|hole| (index, hole)));
                }
                continue;
            }
            if index == holder.index || framed.contains(&(index, side)) || !self.tree.under(&mut self.nodes, holder.index, index) {
                continue;
            }
            let Some(node) = self.kid(index) else { continue };
            let (range, trivia) = match side {
                TriviaSide::Inner => {
                    let Some(through) = self.through_template(index) else { continue };
                    (node.start..node.end, through)
                }
                TriviaSide::Leading => (offset..node.start, Box::new(crate::trivia::NodeTrivia { leading: Some(self.side_entries(index, side, false).into_iter().map(SideEntry::into_entry).collect()), trailing: None, inner: None }) as Box<dyn crate::trivia::FramedTrivia>),
                TriviaSide::Trailing => {
                    let end = self.placed_end(index, side).map_or(node.end, |end| end.max(node.end));
                    (node.end..end, Box::new(crate::trivia::NodeTrivia { leading: None, trailing: Some(self.side_entries(index, side, false).into_iter().map(SideEntry::into_entry).collect()), inner: None }) as Box<dyn crate::trivia::FramedTrivia>)
                }
            };
            let Some(name) = self.render_name(index) else { continue };
            let line = self.line_node(holder, node);
            let from = if line == index { None } else { self.render_name(line) };
            holes.push((index, crate::trivia::Hole { range, side, fill: trivia, line: node.start, after_node: side == TriviaSide::Trailing, node: name, from }));
        }
        let templates: Vec<_> = holes.iter().filter(|(_, hole)| hole.side == TriviaSide::Inner).map(|(_, hole)| hole.range.clone()).collect();
        holes.retain(|(_, hole)| hole.side == TriviaSide::Inner || !templates.iter().any(|range| range.start <= hole.range.start && hole.range.end <= range.end && range.start < range.end));
        let tree = self.tree;
        let nodes = &mut self.nodes;
        holes.sort_by(|(one, a), (other, b)| {
            let order = |side: TriviaSide| u8::from(side != TriviaSide::Trailing);
            let outer_first = if tree.under(nodes, *one, *other) { std::cmp::Ordering::Less } else if tree.under(nodes, *other, *one) { std::cmp::Ordering::Greater } else { std::cmp::Ordering::Equal };
            let nested = if a.side == TriviaSide::Trailing { outer_first.reverse() } else { outer_first };
            a.range.start.cmp(&b.range.start).then(order(a.side).cmp(&order(b.side))).then(nested)
        });
        holes.into_iter().map(|(_, hole)| hole).collect()
    }

    /// The sides of the items under the node at `index` that its frames
    /// hold (`frame_levels`): the leading side of each item a list at its
    /// start passes that edge's entries to, and the trailing side of each at
    /// its end.
    fn framed_items(&mut self, index: NodeIndex) -> Vec<(NodeIndex, TriviaSide)> {
        [TriviaSide::Leading, TriviaSide::Trailing].into_iter().flat_map(|side| self.edge_items(index, side).into_iter().map(move |item| (item, side))).collect()
    }

    /// The node at `index` as an entry that renders it through its template:
    /// its record, with the store its sides are read from; none for a node
    /// with no record of its own.
    fn through_template(&mut self, index: NodeIndex) -> Option<Box<dyn crate::trivia::FramedTrivia>> {
        Some(Box::new(crate::trivia::ThroughTemplate { at: self.render_name(index)? }))
    }

    /// What a render names the node at `index` by: its id, where the
    /// backer's nodes keep names past a call, else its coordinate.
    fn render_name(&mut self, index: NodeIndex) -> Option<crate::slot::NodeIdOrOwnedCoordinate> {
        match self.tree.node_names() {
            Some(names) => names.name(index).map(crate::slot::NodeIdOrOwnedCoordinate::NodeId),
            None => self.coordinate(index).map(crate::slot::NodeIdOrOwnedCoordinate::Coordinate),
        }
    }

    /// The outermost node from `holder` down to `node` that starts on the
    /// line `node` starts on: the first node of that line within `holder`,
    /// from which a break inside one of `node`'s ranges counts the levels
    /// its template opens; `node` itself when it starts that line.
    /// The hole a written side of the unit `unit`, of the node at `owner`,
    /// makes in the bytes of `holder`, the node a render slices: from
    /// `offset` to where the unit starts, past the records its parse placed
    /// on the side and the whitespace after them, for a leading side, and
    /// from `offset` to where the last of those ends for a trailing side;
    /// filled by the side's entries as its read seats them (`seated_at`).
    /// A unit has no inside. A render writes the unit from its kind within
    /// a slice of its owner, so a break in the hole counts the levels down
    /// to the owner, the last node that render slices, from the first node
    /// of the unit's line, when the owner starts on that line.
    #[cfg(feature = "arena")]
    fn unit_hole(&mut self, holder: Kid, owner: NodeIndex, unit: crate::types::NodeId, side: TriviaSide, offset: u32) -> Option<crate::trivia::Hole> {
        let tree = self.tree;
        let [word, item] = unit.site()?;
        let place = crate::trivia_store::Place::site(crate::trivia_store::Site { holder: crate::arena::Address(unit.address()), word, item: crate::types::ItemIndex(item) });
        let placed = self.placed_spans(place, side);
        let source = tree.source().as_bytes();
        let (range, line) = match side {
            TriviaSide::Leading => {
                let start = placed.iter().map(|span| span.end).max().map_or(offset, |end| end + crate::types::narrow(source[end as usize..].iter().take_while(|byte| byte.is_ascii_whitespace()).count()));
                (offset..start, start)
            }
            TriviaSide::Trailing => (offset..placed.iter().map(|span| span.end).fold(offset, u32::max), offset),
            TriviaSide::Inner => return None,
        };
        let entries: Vec<_> = self.seated_at(place, side, true).into_iter().map(SideEntry::into_entry).collect();
        let fill = crate::trivia::NodeTrivia { leading: (side == TriviaSide::Leading).then(|| entries.clone()), trailing: (side == TriviaSide::Trailing).then_some(entries), inner: None };
        let node = self.render_name(owner)?;
        let owned = self.kid(owner)?;
        let line_start = |at: u32| source[..at as usize].iter().rposition(|&byte| byte == b'\n').map_or(0, |at| at + 1);
        let from = if line_start(owned.start) == line_start(line) {
            let first = self.line_node(holder, owned);
            if first == owner { None } else { self.render_name(first) }
        } else {
            None
        };
        Some(crate::trivia::Hole { range, side, fill: Box::new(fill), line, after_node: false, node, from })
    }

    #[cfg(not(feature = "arena"))]
    fn unit_hole(&mut self, holder: Kid, owner: NodeIndex, unit: crate::types::NodeId, side: TriviaSide, offset: u32) -> Option<crate::trivia::Hole> {
        let _ = (&self, holder, owner, unit, side, offset);
        None
    }

    fn line_node(&mut self, holder: Kid, node: Kid) -> NodeIndex {
        let line = crate::types::narrow(self.tree.source().as_bytes()[..node.start as usize].iter().rposition(|&byte| byte == b'\n').map_or(0, |at| at + 1));
        let tree = self.tree;
        let mut at = holder;
        while at.index != node.index && at.start < line {
            let kids = self.nodes.kids(at.index);
            let Some(next) = kids.iter().find(|kid| kid.start <= node.start && node.end <= kid.end && tree.under(&mut self.nodes, kid.index, node.index)) else { return node.index };
            at = *next;
        }
        at.index
    }

    /// Where the last record the parse placed on `side` of the node at
    /// `index` ends, the list's writes aside; none where it placed none.
    fn placed_end(&mut self, index: NodeIndex, side: TriviaSide) -> Option<u32> {
        #[cfg(feature = "arena")]
        if let Some(place) = self.tree.place(index) {
            return self.placed_spans(place, side).into_iter().map(|span| span.end).max();
        }
        placed_records(self.tree, &mut self.nodes, index, side).into_iter().map(|span| span.end).max()
    }

    /// The bytes of each record the parse placed on `side` of the node or
    /// site at `place`, the list's writes aside.
    #[cfg(feature = "arena")]
    fn placed_spans(&mut self, place: crate::trivia_store::Place, side: TriviaSide) -> Vec<Span> {
        let tree = self.tree;
        let Some(arena) = tree.reads() else { return Vec::new() };
        let stored = tree.store().side_in(place, side, crate::arena::CellWord(0), arena).ok().flatten().unwrap_or_default();
        stored.into_iter().filter_map(|entry| match self.parse_placed(entry, true)? {
            SideEntry::Source { span, .. } => Some(span),
            _ => None,
        }).collect()
    }

    /// What `SourceTable::for_each_descendant` answers for the node at
    /// `index`: each node of its subtree in preorder, below a node `visit`
    /// refuses none.
    fn for_each_descendant(&mut self, index: NodeIndex, visit: &mut dyn FnMut(KindId, &[u8]) -> bool) {
        if self.kid(index).is_none() {
            return;
        }
        let source = self.tree.source().as_bytes();
        self.nodes.walk(index, &mut |step, kid| {
            if step == Step::Leave {
                return Visit::Pass;
            }
            if visit(kid.grammar, source.get(kid.span().range()).unwrap_or_default()) {
                Visit::Enter
            } else {
                Visit::Pass
            }
        });
    }

    /// The lines under the node at `index` that begin inside a token
    /// (`line_starts_inside_tokens`); `None` past the tree's last node.
    fn line_starts(&mut self, index: NodeIndex) -> Option<Vec<u32>> {
        self.kid(index)?;
        #[cfg(feature = "arena")]
        if let Navigation::Runs(runs) = &mut self.nodes {
            return runs.line_starts(index, self.tree.source().as_bytes(), G::WHITESPACE).ok();
        }
        Some(line_starts_inside_tokens(&mut self.nodes, index, self.tree.source().as_bytes(), G::WHITESPACE))
    }

    /// The line breaks that are bytes of a token under the node at `index`,
    /// `layout` naming the kinds whose text ends in layout (`token_breaks`);
    /// `None` past the tree's last node.
    fn token_breaks(&mut self, index: NodeIndex, layout: &dyn Fn(KindId) -> bool) -> Option<Vec<u32>> {
        self.kid(index)?;
        #[cfg(feature = "arena")]
        if let Navigation::Runs(runs) = &mut self.nodes {
            return runs.token_breaks(index, self.tree.source().as_bytes(), G::WHITESPACE, layout).ok();
        }
        Some(token_breaks(&mut self.nodes, index, self.tree.source().as_bytes(), G::WHITESPACE, layout))
    }

    /// What `SourceTable::list_delimiter` answers: the delimiter of the node
    /// of `kind` at the span `at` names, going down from it.
    fn list_delimiter(&mut self, at: Named, kind: KindId) -> Option<crate::types::Delimiter> {
        let list = node_at_span(&mut self.nodes, at.index, at.span, kind)?;
        self.tree.grammar().delimiter(&mut self.nodes, &list)
    }

    /// Visits the levels at the edge on `side` of `at`
    /// (`SourceTable::for_each_edge_level`).
    fn edge_levels(&mut self, at: Named, side: crate::options::Side, f: &mut dyn FnMut(crate::render::EdgeLevel)) {
        let Some(kid) = self.kid(at.index) else { return };
        f(crate::render::EdgeLevel { stamp: at.stamp.unwrap_or(kid.grammar), grammar: kid.grammar, display: kid.display, field: None });
        let (ctx, options) = (self.tree.read_ctx(), self.tree.options());
        let holder = Kid { start: at.span.start, end: at.span.end, ..kid };
        let grammar = self.tree.grammar();
        crate::nodes::for_each_edge_part(&mut self.nodes, &holder, side, &|grammar, display| ctx.stamped_kind(grammar, display), &|nodes, holder, child| unit_under(grammar, nodes, holder, child).0, &|kind| options.separator_of(kind), f);
    }

    /// The kind the bytes of the node `at` names end in, where a node under
    /// it spells them (`nodes::spelled_end`).
    fn spelled_end_kind(&mut self, at: Named) -> Option<KindId> {
        let kid = self.named_kid(at)?;
        let end = crate::nodes::spelled_end(&mut self.nodes, &kid);
        (end.index != kid.index).then_some(end.grammar)
    }

    /// The levels `at` opens net of those it closes
    /// (`SourceTable::depth_move`), its node found only when the grammar has
    /// depth members.
    fn depth_move(&mut self, at: Named) -> i32 {
        let tree = self.tree;
        if !tree.grammar().surface_kinds().has_depth_members() {
            return 0;
        }
        let Some(kid) = self.named_kid(at) else {
            return 0;
        };
        #[cfg(feature = "arena")]
        if let Navigation::Runs(runs) = &mut self.nodes {
            return runs.depth_move(at.index, tree.grammar().surface_kinds()).unwrap_or(0);
        }
        tree.depth_members(&mut self.nodes).map_or(0, |members| members.between(at.index, at.index + kid.count))
    }

    /// The seat of the node at `index` through the wrappers it is
    /// (`SourceTable::seat_through`).
    fn seat_through(&mut self, index: NodeIndex, wrappers: &[Option<crate::options::SeatPath>], seat: &dyn Fn(KindId) -> Option<crate::types::SiteId>) -> Option<crate::types::SiteId> {
        let mut at = self.kid(index)?;
        loop {
            let kids = self.nodes.kids(at.index);
            at = match (*wrappers.get(at.grammar.index())?)? {
                crate::options::SeatPath::Content => kids.iter().copied().find(|child| child.named && !child.extra)?,
                crate::options::SeatPath::Field(field) => kids.iter().copied().find(|child| child.field == Some(field))?,
            };
            if let Some(site) = seat(at.grammar) {
                return Some(site);
            }
        }
    }
}

/// One call's lookups in a tree as its sides and its source table: with its
/// layout (its layout runs, the layout its list slots store, and its
/// writes), or without it: the sides as its source has them, which a record
/// renders (`Lookups::recorded`). A lookup borrows the cell only while it
/// runs, and none runs inside another, so the cell is never borrowed twice;
/// a read it hands a cursor reads a copy of it, so the read's sides move
/// the lookups' own.
pub struct Seating<'t, G: EngineGrammar, B: Backing<G> = ParsedTree<G>> {
    lookups: std::cell::RefCell<Lookups<'t, G, B>>,
}

impl<'t, G: EngineGrammar, B: Backing<G>> Seating<'t, G, B> {
    /// The sides of `lookups`' tree with their layout and writes.
    fn new(lookups: Lookups<'t, G, B>) -> Self {
        Self { lookups: std::cell::RefCell::new(lookups) }
    }

    /// The tree these lookups are in.
    fn tree(&self) -> &'t B {
        self.lookups.borrow().tree
    }

    /// These lookups as a render's: each answer holds its nodes alone.
    fn answering_alone(self) -> Self {
        self.lookups.borrow_mut().answers_alone = true;
        self
    }

    /// The lookups and the node `at` names, when their tree holds it.
    fn own(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<(std::cell::RefMut<'_, Lookups<'t, G, B>>, Named)> {
        let mut lookups = self.lookups.borrow_mut();
        lookups.begin_answer();
        let named = lookups.named(at)?;
        Some((lookups, named))
    }

    /// The context a read of the tree seats each node's sides with from
    /// these lookups.
    #[must_use]
    pub fn ctx(&self) -> crate::read::ReadCtx<'_> {
        self.tree().read_ctx().with_sides(self)
    }

    /// The routed children of the node at `index` (`ParsedTree::routed`),
    /// found through the lookups' own navigation.
    fn routed(&self, index: NodeIndex) -> Arc<Option<crate::read::Routed>> {
        let mut lookups = self.lookups.borrow_mut();
        let tree = lookups.tree;
        tree.routed(&mut lookups.nodes, index)
    }

    /// What `Backing::unit_sides` answers, found through these lookups.
    fn unit_sides(&self, index: NodeIndex) -> Vec<crate::layout::UnitSides<G::Trivia>> {
        let routed = self.routed(index);
        let Some(routed) = routed.as_ref() else { return Vec::new() };
        crate::read::units_of(routed, &self.ctx().inline_units().units_only())
    }

    /// `f` of the lookups' own navigation.
    fn navigated<R>(&self, f: impl FnOnce(&mut dyn Nodes<'t>) -> R) -> R {
        f(&mut self.lookups.borrow_mut().nodes)
    }

}

impl<'t, G: EngineGrammar> Seating<'t, G> {
    /// A cursor on the node at `index`, created at the tree's root: a copy
    /// of the lookups' own, moved there from where it stood.
    #[must_use]
    pub fn cursor(&self, index: NodeIndex) -> tree_sitter::TreeCursor<'t> {
        let mut lookups = self.lookups.borrow_mut();
        let tree = lookups.tree;
        match lookups.nodes.reader(index) {
            Some(cursor) => cursor.clone(),
            None => tree.tree_nodes().reader(index).clone(),
        }
    }
}

impl<G: EngineGrammar, B: Backing<G>> crate::read::SideLookup for Seating<'_, G, B> {
    fn side(&self, index: NodeIndex, side: TriviaSide, edge_changed: bool) -> Box<dyn std::any::Any> {
        let mut lookups = self.lookups.borrow_mut();
        Box::new(lookups.side_entries(index, side, edge_changed))
    }

    fn slots(&self, index: NodeIndex) -> Vec<crate::layout::SlotLayout> {
        self.lookups.borrow_mut().slot_layouts(index)
    }

    fn end_children(&self, index: NodeIndex) -> Option<[Kid; 2]> {
        self.lookups.borrow_mut().end_children(index)
    }

    fn leading_start(&self, index: NodeIndex) -> Option<u32> {
        self.lookups.borrow_mut().leading_start(index)
    }
}

/// The leading, trailing and inner `sides` as a node's trivia, each side only
/// when it holds an entry; `None` when none does.
fn trivia_of<T: crate::trivia::TriviaItem>(sides: [Vec<SideEntry<T>>; 3]) -> Option<crate::trivia::NodeTrivia<T>> {
    let [leading, trailing, inner] = sides.map(|entries| (!entries.is_empty()).then(|| entries.into_iter().map(SideEntry::into_entry).collect()));
    (leading.is_some() || trailing.is_some() || inner.is_some()).then_some(crate::trivia::NodeTrivia { leading, trailing, inner })
}

/// The flanks beside the entries the source itself has on `inner`, the inner
/// side of the root of `text` (`Flanks::beside`); none where a write gave the
/// side an entry of its own, or where it holds no entry.
fn inner_flanks<T: crate::trivia::TriviaItem>(inner: &[SideEntry<T>], text: &[u8]) -> crate::layout_kinds::Flanks {
    let mut extent: Option<Span> = None;
    for entry in inner {
        match entry {
            SideEntry::Source { span, .. } => extent = Some(extent.map_or(*span, |held| Span { start: held.start.min(span.start), end: held.end.max(span.end) })),
            SideEntry::Written(entry) if !entry.is_layout() => return crate::layout_kinds::Flanks::default(),
            SideEntry::Layout(_) | SideEntry::Written(_) => {}
        }
    }
    extent.map_or_else(crate::layout_kinds::Flanks::default, |held| crate::layout_kinds::Flanks::beside(text, held.start, held.end))
}

/// The frames of `levels` that hold any side, outermost first.
fn framed<T: crate::trivia::TriviaItem>(levels: impl IntoIterator<Item = [Vec<SideEntry<T>>; 3]>) -> Vec<Box<dyn crate::trivia::FramedTrivia>> {
    levels.into_iter().filter_map(trivia_of).map(|trivia| Box::new(trivia) as Box<dyn crate::trivia::FramedTrivia>).collect()
}

/// The frames of `levels`, the first the node's own (`framed`).
fn frames_of<T: crate::trivia::TriviaItem>(levels: Vec<[Vec<SideEntry<T>>; 3]>) -> crate::trivia::Frames {
    let mut levels = levels.into_iter();
    crate::trivia::Frames { own: framed(levels.next()).pop(), items: framed(levels) }
}

/// One source as a render's source table: the nodes it holds resolve, any
/// other's do not.
impl<G: EngineGrammar, B: Backing<G>> SourceTable for Seating<'_, G, B> {
    fn source_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
        let tree = self.tree();
        tree.holds(at).then_some(tree.source().as_bytes())
    }

    fn breaks_spelled(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> crate::line_endings::BreakSpelling {
        let tree = self.tree();
        if tree.holds(at) {
            tree.breaks()
        } else {
            crate::line_endings::BreakSpelling::Other
        }
    }

    fn kind_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
        let (mut lookups, named) = self.own(at)?;
        lookups.kid(named.index).map(|kid| kid.grammar)
    }

    fn for_each_descendant(&self, at: crate::slot::NodeIdOrCoordinate<'_>, visit: &mut dyn FnMut(KindId, &[u8]) -> bool) {
        if let Some((mut lookups, named)) = self.own(at) {
            lookups.for_each_descendant(named.index, visit);
        }
    }

    fn line_starts_inside_tokens(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Vec<u32> {
        self.own(at).and_then(|(mut lookups, named)| lookups.line_starts(named.index)).unwrap_or_default()
    }

    fn token_breaks(&self, at: crate::slot::NodeIdOrCoordinate<'_>, layout: &dyn Fn(KindId) -> bool) -> Vec<u32> {
        self.own(at).and_then(|(mut lookups, named)| lookups.token_breaks(named.index, layout)).unwrap_or_default()
    }

    fn slot_layouts(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Vec<crate::layout::SlotLayout> {
        self.own(at).map_or_else(Vec::new, |(mut lookups, named)| lookups.slot_layouts(named.index))
    }

    fn sides(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<Box<dyn crate::trivia::FramedTrivia>> {
        let (mut lookups, named) = self.own(at)?;
        let levels = lookups.side_levels(named);
        framed(levels.into_iter().take(1)).pop()
    }

    fn frames(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> crate::trivia::Frames {
        self.own(at).map_or_else(crate::trivia::Frames::default, |(mut lookups, named)| frames_of(lookups.side_levels(named)))
    }

    fn holes(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Result<Vec<crate::trivia::Hole>, crate::render::RenderError> {
        if !self.tree().replaces_ranges() {
            return Ok(Vec::new());
        }
        Ok(self.own(at).map_or_else(Vec::new, |(mut lookups, named)| lookups.holes(named)))
    }

    fn framed_span(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<Span> {
        match self.own(at) {
            Some((mut lookups, named)) => Some(lookups.framed_span(named)),
            None => match at {
                crate::slot::NodeIdOrCoordinate::Coordinate(coord) => Some(coord.span),
                crate::slot::NodeIdOrCoordinate::NodeId { .. } => None,
            },
        }
    }

    fn renders_through_template(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.own(at).is_some_and(|(mut lookups, named)| lookups.renders_through_template(named.index))
    }

    fn renders_as_source(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.own(at).is_some_and(|(mut lookups, named)| lookups.renders_as_source(named.index))
    }

    fn seat_through(&self, at: crate::slot::NodeIdOrCoordinate<'_>, wrappers: &[Option<crate::options::SeatPath>], seat: &dyn Fn(KindId) -> Option<crate::types::SiteId>) -> Option<crate::types::SiteId> {
        let (mut lookups, named) = self.own(at)?;
        lookups.seat_through(named.index, wrappers, seat)
    }

    fn read_node(&self, coord: &NodeCoordinate, read: &mut dyn FnMut(&mut tree_sitter::TreeCursor<'_>, &mut crate::read::ReadCtx<'_>)) -> bool {
        let cursor = self.own(coord.into()).and_then(|(mut lookups, named)| {
            lookups.kid(named.index)?;
            let tree = lookups.tree;
            tree.reader_at(&mut lookups.nodes, named.index)
        });
        let Some(mut cursor) = cursor else { return false };
        read(&mut cursor, &mut self.ctx());
        true
    }

    fn list_delimiter(&self, at: crate::slot::NodeIdOrCoordinate<'_>, kind: KindId) -> Option<crate::types::Delimiter> {
        let (mut lookups, named) = self.own(at)?;
        lookups.list_delimiter(named, kind)
    }

    fn for_each_edge_level(&self, at: crate::slot::NodeIdOrCoordinate<'_>, side: crate::options::Side, f: &mut dyn FnMut(crate::render::EdgeLevel)) {
        if let Some((mut lookups, named)) = self.own(at) {
            lookups.edge_levels(named, side, f);
        }
    }

    fn spelled_end_kind(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
        let (mut lookups, named) = self.own(at)?;
        lookups.spelled_end_kind(named)
    }

    fn depth_move(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> i32 {
        self.own(at).map_or(0, |(mut lookups, named)| lookups.depth_move(named))
    }

    fn span_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<Span> {
        self.own(at).map(|(_, named)| named.span)
    }

    fn stamp_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
        self.own(at).and_then(|(_, named)| named.stamp)
    }

    fn same_node(&self, one: crate::types::NodeId, other: crate::types::NodeId) -> bool {
        one == other || self.own(crate::slot::NodeIdOrCoordinate::of(one)).is_some_and(|(mut lookups, named)| lookups.index_of(crate::slot::NodeIdOrCoordinate::of(other)) == Some(named.index))
    }

    fn is_source_root(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        let mut lookups = self.lookups.borrow_mut();
        lookups.begin_answer();
        let tree = lookups.tree;
        tree.is_source_root(&mut lookups.nodes, at)
    }
}

// ─── Engine ──────────────────────────────────────────────────────────────────

/// Stateless native engine — parser + grammar config + render options.
///
/// The engine owns the parser (which is mutable for `parse` calls) and its
/// resolved render options. Parsing returns a [`ParsedTree`] that owns all
/// tree-dependent state.
pub struct Engine<G: EngineGrammar> {
    grammar: G,
    parser: tree_sitter::Parser,
    /// The render options: resolved at construction, replaced by
    /// `set_options`; a render call may resolve another table over them.
    options: ResolvedOptions,
    /// The sides a write set on any node this engine renders, shared with
    /// every tree it parses.
    written: TriviaStore<G::Trivia>,
    /// The room each read's hydration reuses from the reads before it.
    #[cfg(feature = "arena")]
    room: crate::arena::HydrationRoom,
}

impl<G: EngineGrammar> Engine<G> {
    pub fn new(grammar: G, options: ResolvedOptions) -> Result<Self, String> {
        #[cfg(feature = "arena")]
        let written = TriviaStore::for_records(G::shape).with_whitespace(grammar.whitespace().0);
        #[cfg(not(feature = "arena"))]
        let written = TriviaStore::default();
        Self::with_store(grammar, options, written)
    }

    /// An engine whose store of written sides, and the built arena it
    /// holds, is `written`.
    ///
    /// # Errors
    ///
    /// What the grammar's parser configuration refuses, and, with arena
    /// storage, a grammar with more field ids than a node's packed facts hold
    /// (`arena::side::FIELD_BITS`).
    pub fn with_store(grammar: G, options: ResolvedOptions, written: TriviaStore<G::Trivia>) -> Result<Self, String> {
        let mut parser = tree_sitter::Parser::new();
        grammar.configure_parser(&mut parser)?;
        #[cfg(feature = "arena")]
        if let Some(fields) = parser.language().map(|language| language.field_count()).filter(|&fields| fields >> crate::arena::side::FIELD_BITS != 0) {
            return Err(format!("the grammar has {fields} field ids, more than a node's {} field bits hold", crate::arena::side::FIELD_BITS));
        }
        Ok(Self {
            grammar,
            parser,
            options,
            written,
            #[cfg(feature = "arena")]
            room: crate::arena::HydrationRoom::default(),
        })
    }

    pub fn options(&self) -> &ResolvedOptions {
        &self.options
    }

    /// Replace the engine's render options with `table`. Trees parsed
    /// earlier read their nodes under the options they were read with; a
    /// render takes the engine's options as they stand when it runs.
    pub fn set_options(&mut self, table: ResolvedOptions) {
        self.options = table;
    }

    /// The grammar the engine parses and renders with.
    pub fn grammar(&self) -> G {
        self.grammar
    }

    /// The store of the sides a write set, shared with every tree the
    /// engine parses.
    pub fn written(&self) -> &TriviaStore<G::Trivia> {
        &self.written
    }

    pub fn render_module_hash(&self) -> &'static str {
        self.grammar.render_module_hash()
    }

    /// Parse source and return an owned `ParsedTree` under the id `claim` is
    /// on (`claim_tree_id`).
    ///
    /// # Errors
    ///
    /// The parser's failure.
    pub fn parse(&mut self, source: &str, claim: TreeClaim) -> Result<ParsedTree<G>, String> {
        let tree_id = claim.into_id();
        let tree = self.parser.parse(source, None).ok_or_else(|| {
            let snippet: String = source.chars().take(80).collect();
            format!("parse failed (source: {snippet:?})")
        })?;
        let nodes = crate::read::descendant_count(&tree.root_node());
        let breaks = self.break_spelling(&tree, source);
        Ok(self.tree_of(tree, Box::from(source), breaks, nodes, tree_id))
    }

    /// How `source`, parsed as `tree`, spells its line breaks outside tokens
    /// (`break_spelling`), the kinds whose text ends in layout read from
    /// the engine's options (`options::KindFlags::LAYOUT_BREAKS`).
    fn break_spelling(&self, tree: &tree_sitter::Tree, source: &str) -> crate::line_endings::BreakSpelling {
        let options = &self.options;
        break_spelling(tree, source.as_bytes(), G::WHITESPACE, &|kind| options.kind_has(kind, crate::options::KindFlags::LAYOUT_BREAKS))
    }

    /// A tree of this engine over `tree` and its `source`, read under the
    /// engine's options.
    fn tree_of(&self, tree: tree_sitter::Tree, source: Box<str>, breaks: crate::line_endings::BreakSpelling, nodes: u32, tree_id: TreeId) -> ParsedTree<G> {
        let work = crate::layout::LayoutWorkCounter::default();
        let entries = self.grammar.surface_kinds().named_extras || TreeNodes::new(&tree, source.as_bytes(), &work).holds_error(NodeIndex::ROOT);
        let parsed = ParsedSource {
            grammar: self.grammar,
            nodes,
            tree,
            source,
            breaks,
            caches: ReadCaches::default(),
            trivia: Placement::new(self.grammar.surface_kinds()),
            depth_members: std::sync::OnceLock::new(),
            entries,
            options: self.options.clone(),
            cached: std::sync::atomic::AtomicUsize::new(0),
            grown: std::sync::atomic::AtomicBool::new(true),
            work,
        };
        ParsedTree {
            parsed: Arc::new(parsed),
            copy: false,
            tree_id,
            store: self.written.clone(),
            sides: crate::trivia_store::SideRows::default(),
            grown: true,
        }
    }

    #[cfg(feature = "arena")]
    /// Writes each side a parse placed its source's extras and `ERROR`s on,
    /// as a caller writes a built node's: its entries in document order,
    /// each the record it names, with the layout members of the gaps the
    /// side holds as the source spaces them (`trivia_table::with_line_breaks`),
    /// save the single line break after an entry that ends its line
    /// (`trivia_table::beyond_own_break`). The rest are the gaps a parent
    /// writes. On the trailing side of each list item the parse set apart
    /// from the item after it (`apart`, or a record's header) the member of
    /// the blank-line kind it set it apart with comes last. Each side is
    /// written through the read's `writer`, before the read finishes
    /// (`TriviaStore::write_read_sides`).
    fn place_extras(&self, writer: &mut crate::arena::ParsedWriter<'_>, placed: Vec<crate::arena::Placed>, apart: Vec<(crate::arena::NodeSite, crate::layout_kinds::LayoutKinds)>) -> Result<(), crate::arena::ArenaError> {
        use crate::layout_kinds::LayoutKinds;
        use crate::trivia_store::CompactEntry;
        let gaps = self.grammar.whitespace().0;
        let member = |gap| gaps.gap_kind(gap).map(|kind| CompactEntry::Layout { kind });
        let mut met: Vec<((crate::arena::NodeSite, TriviaSide), Result<crate::arena::Placed, LayoutKinds>)> = Vec::with_capacity(placed.len() + apart.len());
        met.extend(apart.into_iter().map(|(site, kind)| ((site, TriviaSide::Trailing), Err(kind))));
        met.extend(placed.into_iter().map(|extra| ((extra.site, extra.side), Ok(extra))));
        met.sort_by_key(|&(key, _)| key);
        let mut sides = Vec::new();
        for run in met.chunk_by(|(one, _), (other, _)| one == other) {
            let ((site, side), _) = run[0];
            let mut kept = Vec::with_capacity(2 * run.len());
            let header_apart = match (site, side) {
                (crate::arena::NodeSite::Record(at), TriviaSide::Trailing) => Some(crate::arena::cell::HeaderLayout::of(crate::arena::ArenaRead::word(&*writer, at)?)?.trailing).filter(|kind| [LayoutKinds::BLANKLINE, LayoutKinds::DOUBLE_BLANKLINE].contains(kind)),
                _ => None,
            };
            let extras = run.iter().filter_map(|&(_, met)| met.ok()).map(|extra| (CompactEntry::Record { kind: extra.kind, at: extra.extra }, (extra.before, crate::trivia_table::beyond_own_break(extra.after, self.options.ends_line(extra.kind)))));
            crate::trivia_table::with_line_breaks(side, extras, member, &mut kept);
            if let Some(kind) = header_apart.or_else(|| run.iter().find_map(|(_, met)| met.err())) {
                kept.extend(member(kind));
            }
            sides.push((site, side, kept));
        }
        self.written.write_read_sides(writer, sides)
    }

    #[cfg(feature = "arena")]
    pub fn parse_records<N: crate::arena::HydrateNode>(&mut self, source: &str) -> Result<ParsedRecords, String> {
        self.read_records::<N>(source, None)
    }

    /// A read's `refusal`, naming what giving back what the read placed
    /// refused when `released` did.
    #[cfg(feature = "arena")]
    fn given_back(refusal: String, released: Result<(), crate::arena::ArenaError>) -> String {
        match released {
            Ok(()) => refusal,
            Err(release) => format!("{refusal}; giving back what the read placed refused: {release}"),
        }
    }

    /// `parse_records`, and each side the read placed. A diagnostic.
    ///
    /// # Errors
    ///
    /// The parser's failure, and what the read refuses.
    #[cfg(feature = "arena")]
    pub fn parse_placed<N: crate::arena::HydrateNode>(&mut self, source: &str) -> Result<(ParsedRecords, Vec<crate::arena::Placed>), String> {
        let mut kept = Vec::new();
        let parsed = self.read_records::<N>(source, Some(&mut kept))?;
        Ok((parsed, kept))
    }

    #[cfg(feature = "arena")]
    fn read_records<N: crate::arena::HydrateNode>(&mut self, source: &str, kept: Option<&mut Vec<crate::arena::Placed>>) -> Result<ParsedRecords, String> {
        let tree = self.parser.parse(source, None).ok_or_else(|| {
            let snippet: String = source.chars().take(80).collect();
            format!("parse failed (source: {snippet:?})")
        })?;
        let root = tree.root_node();
        let work = crate::layout::LayoutWorkCounter::default();
        let errors = error_regions(&mut TreeNodes::new(&tree, source.as_bytes(), &work));
        let grammar = self.grammar;
        let mut built = self.written.built_mut();
        let entry = built.intern(source).map_err(|refusal| refusal.to_string())?;
        let breaks = self.break_spelling(&tree, source);
        let mut writer = crate::arena::ParsedWriter::new(&mut built);
        let read = match writer.open_read(entry, breaks) {
            Ok(read) => read,
            Err(refusal) => return Err(Self::given_back(refusal.to_string(), writer.abandon(entry))),
        };
        let Some(allocation) = writer.chunks_mut().allocation(read.chunk()) else {
            return Err(Self::given_back("the read's own side record lies in no live chunk".to_owned(), writer.abandon(entry)));
        };
        let refused = |writer: crate::arena::ParsedWriter<'_>, refusal: crate::arena::HydrateError| Self::given_back(refusal.describe(&G::kind_name), writer.abandon(entry));
        let mut ctx = crate::read::ReadCtx::new(source.as_bytes(), crate::types::TreeId(0), grammar.decided_kind()).with_read_options(&self.options);
        let root = if root.is_error() {
            let root = match crate::arena::hydrate_error(&mut tree.walk(), &ctx, Some(read), grammar.surface_kinds(), G::WHITESPACE, &mut writer) {
                Ok(root) => root,
                Err(refusal) => return Err(refused(writer, refusal)),
            };
            writer.finish(entry, root).map_err(|refusal| refusal.to_string())?;
            root
        } else {
            let (mut placed, mut apart) = (Vec::new(), Vec::new());
            let root = match crate::arena::hydrate_whole::<N>(&mut tree.walk(), &mut ctx, Some(read), grammar.surface_kinds(), G::named_kind, G::WHITESPACE, &mut writer, &mut placed, &mut apart, &mut self.room) {
                Ok(root) => root,
                Err(refusal) => return Err(refused(writer, refusal)),
            };
            if let Some(kept) = kept {
                kept.extend_from_slice(&placed);
            }
            if let Err(refusal) = self.place_extras(&mut writer, placed, apart) {
                return Err(Self::given_back(refusal.to_string(), writer.abandon(entry)));
            }
            writer.finish(entry, root).map_err(|refusal| refusal.to_string())?;
            root
        };
        Ok(ParsedRecords { root, source: entry, read, allocation, errors })
    }

    /// Parses `source` twice, as a tree and as the records a read of it
    /// leaves (`parse_records`), and compares each node of the tree with the
    /// node the records answer in its place (`arena::runs_agree`); with it,
    /// the records' layout baseline, its runs naming nodes by their indexes
    /// in the tree. The read's records stay in the engine's arena, as any
    /// read's do. A source whose root has no record compares no node. A
    /// diagnostic.
    ///
    /// # Errors
    ///
    /// The parser's failure, and what the read or the comparison refuses.
    #[cfg(feature = "arena")]
    pub fn backer_parity<N>(&mut self, source: &str) -> Result<crate::arena::BackerParity, String>
    where
        G: crate::arena::RecordGrammar,
        N: crate::arena::HydrateNode + crate::arena::RecordCells,
    {
        let tree = self.parser.parse(source, None).ok_or("parse failed")?;
        let parsed = self.parse_records::<N>(source)?;
        let work = crate::layout::LayoutWorkCounter::default();
        let kinds = self.grammar.surface_kinds();
        let answer = match parsed.root {
            Some(root) => self
                .read_node(parsed.identity(), root, |parsed, at| crate::arena::runs_agree::<G, N>(parsed, at, &mut TreeNodes::new(&tree, source.as_bytes(), &work), kinds))
                .map_err(|refusal| refusal.to_string())?
                .ok_or("the read left no record at its root")?,
            None => Ok(crate::arena::BackerParity::default()),
        };
        answer
    }

    pub fn find_and_read(&mut self, _source: String, _pattern: String) -> Result<String, String> {
        Err("find_and_read not yet implemented — ast-grep-core integration pending".to_string())
    }

}

/// What an arena parse leaves: the root's record, none for a root its
/// reader writes none for, the source's entry, the read's own side record,
/// which every record of the read names, the allocation identity of the
/// chunk that holds it, and the parse's `ERROR` and `MISSING` regions.
#[cfg(feature = "arena")]
#[derive(Debug)]
pub struct ParsedRecords {
    pub root: Option<crate::arena::Address>,
    pub source: crate::arena::Address,
    pub read: crate::arena::Address,
    pub allocation: crate::arena::AllocationIdentity,
    pub errors: Vec<ErrorRegion>,
}

#[cfg(feature = "arena")]
impl ParsedRecords {
    /// The read as its holder names it to the calls that take one.
    #[must_use]
    pub fn identity(&self) -> crate::arena::ReadIdentity {
        crate::arena::ReadIdentity { at: self.read, allocation: self.allocation }
    }
}

/// `trees`, borrowed to change: refused by name while a read holds them,
/// so a call that changes a live tree inside a read of the live trees fails
/// as an error instead of meeting that read.
///
/// # Errors
///
/// While a read of `trees` is in progress.
pub fn change_trees<T>(trees: &std::cell::RefCell<T>) -> Result<std::cell::RefMut<'_, T>, String> {
    trees.try_borrow_mut().map_err(|_| "a live tree can't change while the live trees are being read".to_owned())
}

#[must_use]
pub fn panic_msg(payload: &(dyn std::any::Any + Send), fallback: &str) -> String {
    if let Some(s) = payload.downcast_ref::<String>() {
        s.clone()
    } else if let Some(s) = payload.downcast_ref::<&str>() {
        s.to_string()
    } else {
        fallback.to_string()
    }
}

/// What a call's lookups read a node's source through.
pub trait Trees<G: EngineGrammar, B: Backing<G> = ParsedTree<G>> {
    /// The tree `id` names; none for an id that names none, and for sources
    /// whose nodes are named by their ids.
    fn tree(&self, id: TreeId) -> Option<&B>;

    /// What holds the source of the node `at` names.
    fn holding(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&B> {
        self.tree(at.tree()?)
    }

    /// Renders the built record `record`, which the store `held` answered,
    /// into `w` as a trivia entry, under `options` over `table`, from the
    /// arena these trees are read from. Trees that reach no arena refuse.
    ///
    /// # Errors
    ///
    /// What the record's render refuses, and `RenderError::Record` when no
    /// arena is reachable from here.
    #[cfg(feature = "arena")]
    fn render_record_entry(&self, record: crate::trivia::RecordRef, held: &dyn std::any::Any, options: &crate::options::ResolvedOptions, table: &dyn SourceTable, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        let _ = (record, held, options, table, w);
        Err(crate::render::RenderError::Record(crate::render::NO_ARENA))
    }

    /// Writes the parsed node `at` names into `w` through its template,
    /// under `options` over `table` (`SourceTable::render_through_template`):
    /// read from the tree that holds it, by its grammar
    /// (`EngineGrammar::render_read_node`).
    ///
    /// # Errors
    ///
    /// A node no tree here holds, and what its render refuses.
    fn render_through_template(&self, at: crate::slot::NodeIdOrCoordinate<'_>, options: &crate::options::ResolvedOptions, table: &dyn SourceTable, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        let tree = self.holding(at).ok_or_else(|| at.unknown())?;
        tree.grammar().render_read_node(at, &crate::prepare::RenderContext::new(options, table), w)
    }

    /// The kind of the built record `at` names, from its header
    /// (`SourceTable::is_built`); none for a node a read left, and from
    /// trees that hold no arena.
    fn built_kind(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
        let _ = at;
        None
    }

    /// The node `id` names as the root of a render of its own
    /// (`SourceTable::record_root`); trees that hold no arena hold none.
    #[cfg(feature = "arena")]
    fn record_root(&self, id: crate::types::NodeId) -> Option<crate::arena::RecordRoot<'_>> {
        let _ = id;
        None
    }
}

impl<G: EngineGrammar, H: std::hash::BuildHasher> Trees<G, ParsedTree<G>> for HashMap<TreeId, ParsedTree<G>, H> {
    fn tree(&self, id: TreeId) -> Option<&ParsedTree<G>> {
        self.get(&id)
    }
}

/// Whether a side may hold a built record of a kind: `Ok` for a kind the
/// grammar's trivia type names, else the refusal a render of the entry
/// answers with.
#[cfg(feature = "arena")]
pub type AdmitEntry = fn(crate::types::KindId) -> Result<(), crate::arena::ArenaError>;

/// How many chunks of `Made` a call can fill: the last holds half of what a
/// `usize` counts.
const MADE_CHUNKS: usize = usize::BITS as usize;

/// The chunks of a `Made`, each of doubling size, made on first use.
type MadeChunks<T> = [std::cell::OnceCell<Box<[std::cell::OnceCell<T>]>>; MADE_CHUNKS];

/// What a call made, each value where it was put: in chunks of doubling
/// size, so a value keeps its place as the list grows. A call that makes
/// nothing holds no chunk table.
struct Made<T> {
    chunks: std::cell::OnceCell<Box<MadeChunks<T>>>,
    len: std::cell::Cell<usize>,
}

impl<T> Made<T> {
    fn new() -> Self {
        Self { chunks: std::cell::OnceCell::new(), len: std::cell::Cell::new(0) }
    }

    /// The chunk the value at `at` lies in, and its place there.
    fn place(at: usize) -> (usize, usize) {
        let chunk = (at + 1).ilog2() as usize;
        (chunk, at + 1 - (1 << chunk))
    }

    fn get(&self, at: usize) -> Option<&T> {
        let (chunk, place) = Self::place(at);
        self.chunks.get()?[chunk].get()?.get(place)?.get()
    }

    /// Each value, in the order put.
    fn iter(&self) -> impl Iterator<Item = &T> {
        (0..self.len.get()).filter_map(|at| self.get(at))
    }

    /// Puts `value` last and answers where.
    fn push(&self, value: T) -> usize {
        let at = self.len.get();
        let (chunk, place) = Self::place(at);
        let chunks = self.chunks.get_or_init(|| Box::new(std::array::from_fn(|_| std::cell::OnceCell::new())));
        let held = chunks[chunk].get_or_init(|| (0..1_usize << chunk).map(|_| std::cell::OnceCell::new()).collect());
        held[place].get_or_init(|| value);
        self.len.set(at + 1);
        at
    }
}

/// The records reads left in an engine's built arena, as one call reads
/// them: each source's made once, when the call first names a node of it,
/// and dropped with the call.
#[cfg(feature = "arena")]
pub struct SourceRecords<'a, G: EngineGrammar> {
    engine: &'a Engine<G>,
    built: &'a crate::arena::ArenaChunks,
    admit: AdmitEntry,
    made: Made<Records<'a, G>>,
    at: std::cell::RefCell<HashMap<crate::arena::Address, usize, crate::heap::IndexState>>,
    /// The record the call last asked about, and where its source's records
    /// are: a render asks about one node many times in a row.
    last: std::cell::Cell<Option<(u32, usize)>>,
}

#[cfg(feature = "arena")]
impl<'a, G: EngineGrammar> SourceRecords<'a, G> {
    /// The records in `built`, read through `engine`, whose renders hold in
    /// a side only the built records `admit` passes; none made yet.
    #[must_use]
    pub fn new(engine: &'a Engine<G>, built: &'a crate::arena::ArenaChunks, admit: AdmitEntry) -> Self {
        Self { engine, built, admit, made: Made::new(), at: std::cell::RefCell::default(), last: std::cell::Cell::new(None) }
    }
}

#[cfg(feature = "arena")]
impl<'a, G: crate::arena::RecordGrammar> Trees<G, Records<'a, G>> for SourceRecords<'a, G> {
    fn render_record_entry(&self, record: crate::trivia::RecordRef, held: &dyn std::any::Any, options: &crate::options::ResolvedOptions, table: &dyn SourceTable, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        use crate::arena::ArenaRead;
        if self.built.read_record(record.at) && G::shape(record.kind).is_none() {
            let unread = || -> Result<&[u8], crate::arena::ArenaError> {
                let span = crate::arena::SideRecord::read_slots(self.built, crate::arena::side_of(self.built, record.at)?)?.at.ok_or(crate::arena::ArenaError::Malformed { what: "parsed record span", word: record.at.0 })?;
                self.built.text_of(span)
            };
            let text = unread().map_err(crate::render::RenderError::Record)?;
            return crate::trivia::TriviaText::write(record.kind, text, w);
        }
        (self.admit)(record.kind).map_err(crate::render::RenderError::Record)?;
        let store = held
            .downcast_ref::<crate::trivia_store::TriviaStore<G::Trivia>>()
            .ok_or(crate::render::RenderError::Record(crate::arena::ArenaError::Unwritable("a trivia entry's store is another grammar's")))?;
        crate::arena::render_entry_at(self.engine.grammar(), self.built, record, store, &crate::prepare::RenderContext::new(options, table), w)
    }

    fn render_through_template(&self, at: crate::slot::NodeIdOrCoordinate<'_>, options: &crate::options::ResolvedOptions, table: &dyn SourceTable, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        let crate::slot::NodeIdOrCoordinate::NodeId { id, facet, .. } = at else { return Err(at.unknown().into()) };
        crate::arena::render_named_at(self.engine.grammar(), self.built, id, facet, self.engine.written(), &crate::prepare::RenderContext::new(options, table), w)
    }

    fn built_kind(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
        use crate::arena::ArenaRead;
        let crate::slot::NodeIdOrCoordinate::NodeId { id, .. } = at else { return None };
        let record = crate::arena::Address(id.address());
        if id.site().is_some() || self.built.read_record(record) {
            return None;
        }
        self.built.header_kind(record).ok()
    }

    fn record_root(&self, id: crate::types::NodeId) -> Option<crate::arena::RecordRoot<'_>> {
        let root = crate::arena::named_root::<G>(self.built, id).ok()?;
        Some(crate::arena::RecordRoot { root, arena: self.built, store: self.engine.written() })
    }

    fn tree(&self, _: TreeId) -> Option<&Records<'a, G>> {
        None
    }

    fn holding(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&Records<'a, G>> {
        let crate::slot::NodeIdOrCoordinate::NodeId { id, .. } = at else { return None };
        let record = id.address();
        if let Some((known, place)) = self.last.get() {
            if known == record {
                return self.made.get(place);
            }
        }
        let read = crate::arena::RunNodes::read_of(self.built, crate::arena::Address(record)).ok()?;
        let found = self.at.borrow().get(&read).copied();
        let place = if let Some(place) = found {
            place
        } else {
            let place = self.made.push(Records::of_read(self.engine, self.built, read).ok()?);
            self.at.borrow_mut().insert(read, place);
            place
        };
        self.last.set(Some((record, place)));
        self.made.get(place)
    }
}

/// The sources one call renders through, each a lookup hands out noted, so
/// the call can report the trees it read (`ReadSources::read`): a tree grows
/// during a render only through a lookup of it. Each source read keeps one
/// `Seating` for the call, so its lookups move one cursor.
pub struct ReadSources<'t, G: EngineGrammar, B: Backing<G> = ParsedTree<G>> {
    trees: &'t dyn Trees<G, B>,
    read: Made<Seating<'t, G, B>>,
    at: std::cell::RefCell<HashMap<usize, usize, crate::heap::IndexState>>,
}

impl<'t, G: EngineGrammar> ReadSources<'t, G> {
    /// The live `trees`, none read yet.
    #[must_use]
    pub fn new<H: std::hash::BuildHasher>(trees: &'t HashMap<crate::types::TreeId, ParsedTree<G>, H>) -> Self {
        Self::over(trees)
    }

    /// Each live tree a lookup handed out, once, in the order first read.
    #[must_use]
    pub fn read(self) -> Vec<crate::types::TreeId> {
        self.read.iter().map(|seating| seating.tree().tree_id()).collect()
    }
}

impl<'t, G: EngineGrammar, B: Backing<G>> ReadSources<'t, G, B> {
    /// The sources `trees` finds, none read yet.
    #[must_use]
    pub fn over(trees: &'t dyn Trees<G, B>) -> Self {
        Self { trees, read: Made::new(), at: std::cell::RefCell::default() }
    }

    /// The live tree `tree`, noted as read, or `None` when it is not live.
    #[must_use]
    pub fn get(&self, tree: crate::types::TreeId) -> Option<&'t B> {
        let tree = self.trees.tree(tree)?;
        self.seated(tree)?;
        Some(tree)
    }

    /// What holds the source of the node `at` names, noted as read.
    #[must_use]
    pub fn holding(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&'t B> {
        let tree = self.trees.holding(at)?;
        self.seated(tree)?;
        Some(tree)
    }

    /// The call's lookups in `tree`, made on its first read and noted.
    fn seated(&self, tree: &'t B) -> Option<&Seating<'t, G, B>> {
        let key = std::ptr::from_ref(tree).addr();
        let known = self.at.borrow().get(&key).copied();
        let at = known.unwrap_or_else(|| {
            let at = self.read.push(tree.seating().answering_alone());
            self.at.borrow_mut().insert(key, at);
            at
        });
        self.read.get(at)
    }

    /// The call's lookups in the source of the node `at` names.
    fn seating(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&Seating<'t, G, B>> {
        self.seated(self.trees.holding(at)?)
    }
}

/// The sources as the render context's source table: what a node is named by
/// finds its source, which owns the text its spans index into.
impl<G: EngineGrammar, B: Backing<G>> SourceTable for ReadSources<'_, G, B> {
    fn same_source(&self, one: crate::slot::NodeIdOrCoordinate<'_>, other: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        match (self.holding(one), self.holding(other)) {
            (Some(one), Some(other)) => one.same_source_as(other),
            _ => false,
        }
    }

    #[cfg(feature = "arena")]
    fn render_record_entry(&self, record: crate::trivia::RecordRef, held: &dyn std::any::Any, options: &crate::options::ResolvedOptions, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        self.trees.render_record_entry(record, held, options, self, w)
    }

    fn render_through_template(&self, at: crate::slot::NodeIdOrCoordinate<'_>, options: &crate::options::ResolvedOptions, table: &dyn SourceTable, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
        self.trees.render_through_template(at, options, table, w)
    }

    fn is_built(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.trees.built_kind(at).is_some()
    }

    #[cfg(feature = "arena")]
    fn record_root(&self, id: crate::types::NodeId) -> Option<crate::arena::RecordRoot<'_>> {
        self.trees.record_root(id)
    }

    fn source_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
        Some(self.holding(at)?.source().as_bytes())
    }

    fn breaks_spelled(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> crate::line_endings::BreakSpelling {
        self.holding(at).map_or(crate::line_endings::BreakSpelling::Other, B::breaks)
    }

    fn kind_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
        self.seating(at).and_then(|seating| seating.kind_of(at)).or_else(|| self.trees.built_kind(at))
    }

    fn for_each_descendant(&self, at: crate::slot::NodeIdOrCoordinate<'_>, visit: &mut dyn FnMut(KindId, &[u8]) -> bool) {
        if let Some(seating) = self.seating(at) {
            seating.for_each_descendant(at, visit);
        }
    }

    fn line_starts_inside_tokens(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Vec<u32> {
        self.seating(at).map_or_else(Vec::new, |seating| seating.line_starts_inside_tokens(at))
    }

    fn token_breaks(&self, at: crate::slot::NodeIdOrCoordinate<'_>, layout: &dyn Fn(KindId) -> bool) -> Vec<u32> {
        self.seating(at).map_or_else(Vec::new, |seating| seating.token_breaks(at, layout))
    }

    fn sides(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<Box<dyn crate::trivia::FramedTrivia>> {
        self.seating(at)?.sides(at)
    }

    fn frames(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> crate::trivia::Frames {
        self.seating(at).map_or_else(crate::trivia::Frames::default, |seating| seating.frames(at))
    }

    fn holes(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Result<Vec<crate::trivia::Hole>, crate::render::RenderError> {
        self.seating(at).map_or_else(|| Ok(Vec::new()), |seating| seating.holes(at))
    }

    fn slot_layouts(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Vec<crate::layout::SlotLayout> {
        self.seating(at).map_or_else(Vec::new, |seating| seating.slot_layouts(at))
    }

    fn framed_span(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<Span> {
        match self.seating(at) {
            Some(seating) => seating.framed_span(at),
            None => match at {
                crate::slot::NodeIdOrCoordinate::Coordinate(coord) => Some(coord.span),
                crate::slot::NodeIdOrCoordinate::NodeId { .. } => None,
            },
        }
    }

    fn renders_through_template(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.seating(at).is_some_and(|seating| seating.renders_through_template(at))
    }

    fn renders_as_source(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.seating(at).is_some_and(|seating| seating.renders_as_source(at))
    }

    fn seat_through(&self, at: crate::slot::NodeIdOrCoordinate<'_>, wrappers: &[Option<crate::options::SeatPath>], seat: &dyn Fn(KindId) -> Option<crate::types::SiteId>) -> Option<crate::types::SiteId> {
        self.seating(at)?.seat_through(at, wrappers, seat)
    }

    fn read_node(&self, coord: &NodeCoordinate, read: &mut dyn FnMut(&mut tree_sitter::TreeCursor<'_>, &mut crate::read::ReadCtx<'_>)) -> bool {
        self.seating(coord.into()).is_some_and(|seating| seating.read_node(coord, read))
    }

    fn list_delimiter(&self, at: crate::slot::NodeIdOrCoordinate<'_>, kind: KindId) -> Option<crate::types::Delimiter> {
        self.seating(at)?.list_delimiter(at, kind)
    }

    fn for_each_edge_level(&self, at: crate::slot::NodeIdOrCoordinate<'_>, side: crate::options::Side, f: &mut dyn FnMut(crate::render::EdgeLevel)) {
        if let Some(seating) = self.seating(at) {
            seating.for_each_edge_level(at, side, f);
        }
    }

    fn spelled_end_kind(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
        self.seating(at)?.spelled_end_kind(at)
    }

    fn depth_move(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> i32 {
        self.seating(at).map_or(0, |seating| seating.depth_move(at))
    }

    fn span_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<Span> {
        self.seating(at)?.span_of(at)
    }

    fn stamp_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
        self.seating(at)?.stamp_of(at)
    }

    fn same_node(&self, one: crate::types::NodeId, other: crate::types::NodeId) -> bool {
        one == other || self.seating(crate::slot::NodeIdOrCoordinate::of(one)).is_some_and(|seating| seating.same_node(one, other))
    }

    fn is_source_root(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.seating(at).is_some_and(|seating| seating.is_source_root(at))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_walk_s_cursor_answers_as_a_seek_does_in_order_out_of_order_and_past_the_last_start() {
        let starts = [3, 10, 20];
        let spans = [(0, 2), (0, 30), (3, 3), (4, 9), (9, 10), (11, 19), (5, 6), (20, 20), (21, 40), (25, 26), (0, 3)];
        let mut cursor = EntryCursor::default();
        for (start, end) in spans {
            let span = Span { start, end };
            let sought = EntryCursor::default().within(&starts, span);
            assert_eq!(sought, starts.iter().any(|&at| start <= at && at <= end), "{span:?}: a seek");
            assert_eq!(cursor.within(&starts, span), sought, "{span:?}: the walk's cursor");
        }
    }

    #[test]
    fn an_id_past_the_handle_range_is_refused() {
        assert_eq!(claim_on(Some(MAX_TREE_ID)), Some(TreeClaim(TreeId(MAX_TREE_ID))));
        assert_eq!(claim_on(Some(MAX_TREE_ID + 1)), None);
        assert_eq!(claim_on(None), None);
    }

    const FUNCTION_ITEM_SLOTS: crate::read::KindSlots = crate::read::KindSlots { keys: &["_name", "_return_type", "_parameters", "_body"], lists: &[false; 4], elided: &[false; 4], presences: &[None; 4] };
    const ITEM_SLOTS: crate::read::KindSlots = crate::read::KindSlots { keys: &["_items"], lists: &[true], elided: &[false], presences: &[None] };

    /// A test `function_item`'s slots, by number (`FUNCTION_ITEM_SLOTS`).
    #[allow(clippy::unnecessary_wraps, reason = "a `Router::Children` route, whose type returns a `Result`")]
    fn function_item_route(child: &crate::read::Kid) -> Result<crate::read::Route, crate::read::ReadError> {
        let language: tree_sitter::Language = tree_sitter_rust::LANGUAGE.into();
        let field = child.field.and_then(|field| crate::read::field_name(&language, field));
        Ok(match field {
            _ if child.entry() => crate::read::Route::Trivia,
            Some("name") => crate::read::Route::Slot { slot: crate::types::SlotId(0), scalar: false },
            Some("return_type") => crate::read::Route::Slot { slot: crate::types::SlotId(1), scalar: false },
            Some("parameters") => crate::read::Route::Slot { slot: crate::types::SlotId(2), scalar: false },
            Some("body") => crate::read::Route::Slot { slot: crate::types::SlotId(3), scalar: false },
            _ => crate::read::Route::Layout,
        })
    }

    /// A test block's or declaration list's one slot: each `function_item`.
    #[allow(clippy::unnecessary_wraps, reason = "a `Router::Children` route, whose type returns a `Result`")]
    fn item_route(child: &crate::read::Kid) -> Result<crate::read::Route, crate::read::ReadError> {
        let language: tree_sitter::Language = tree_sitter_rust::LANGUAGE.into();
        Ok(match crate::read::kind_name(&language, child.grammar) {
            _ if child.entry() => crate::read::Route::Trivia,
            Some("function_item") => crate::read::Route::Slot { slot: crate::types::SlotId(0), scalar: false },
            _ => crate::read::Route::Layout,
        })
    }

    /// `slots` JSON for slot `n` of each kind.
    fn slots(of: &[(&str, u16)]) -> String {
        let pairs: Vec<String> = of.iter().map(|(kind, n)| format!(r#""{}":{n}"#, kind_id(kind))).collect();
        format!(r#""slots":{{{}}}"#, pairs.join(","))
    }

    #[derive(Clone, Copy)]
    struct TestGrammar;

    impl EngineGrammar for TestGrammar {
        fn configure_parser(
            self,
            parser: &mut tree_sitter::Parser,
        ) -> std::result::Result<(), String> {
            let language: tree_sitter::Language = tree_sitter_rust::LANGUAGE.into();
            parser
                .set_language(&language)
                .map_err(|e| format!("failed to set parser language: {e}"))
        }

        fn render_module_hash(self) -> &'static str {
            "test"
        }

        fn kind_name(_kind: KindId) -> &'static str {
            "test"
        }

        fn router(self, grammar: KindId, _display: KindId) -> Option<crate::read::Router> {
            let language: tree_sitter::Language = tree_sitter_rust::LANGUAGE.into();
            match crate::read::kind_name(&language, grammar)? {
                "function_item" => Some(crate::read::Router::Children(function_item_route, |_, _, _| None, |_, _| None, &FUNCTION_ITEM_SLOTS)),
                "declaration_list" | "block" => Some(crate::read::Router::Children(item_route, |_, _, _| None, |_, _| None, &ITEM_SLOTS)),
                _ => None,
            }
        }

        fn unit_id(self, _nodes: &mut dyn Nodes<'_>, at: &Kid) -> Option<KindId> {
            let language: tree_sitter::Language = tree_sitter_rust::LANGUAGE.into();
            (crate::read::kind_name(&language, at.display) == Some("primitive_type")).then(|| crate::read::kind_named(&language, "u8", false))
        }

        fn decided_kind(self) -> fn(KindId, KindId) -> KindId {
            |grammar, _| grammar
        }

        type Trivia = TestTrivia;

        const WHITESPACE: &'static crate::render::WhitespaceTable = &TEST_WHITESPACE;
        const LAYOUT_KINDS: &'static [KindId] = &[KindId(1), KindId(2)];

        fn surface_kinds(self) -> crate::trivia_table::SurfaceKinds {
            crate::trivia_table::SurfaceKinds::default()
        }

        fn option_tables(self) -> &'static crate::options::OptionTables {
            &TEST_TABLES
        }
    }

    static TEST_TABLES: crate::options::OptionTables = crate::options::OptionTables {
        addresses: &[],
        allowed: |_| &[],
        delimiter_allowed: |_| crate::types::Delimiter::NONE,
        depth_sites: &[],
        indent: KindId(0),
        dedent: KindId(0),
        indent_chars: " \t",
        newline_arms: &["\n"],
        width: false,
    };

    /// A trivia type with text and one whitespace member, the break (kind 2).
    #[derive(Debug, Clone, PartialEq)]
    enum TestTrivia {
        Text(TriviaText),
        Newline,
    }

    crate::refuse_napi_codec!(TestTrivia);
    crate::grammar_nodes!(TestTrivia; TestTrivia);

    #[cfg(feature = "napi-bindings")]
    mod nodeless {
        use super::TestTrivia;
        use crate::codec::{Codec, Steps};
        use crate::trivia::TriviaText;

        fn no_decode_wait(wait: <TriviaText as Codec<TestTrivia>>::DecodeWait) -> ! {
            match wait {}
        }

        fn no_encode_wait(wait: <TriviaText as Codec<TestTrivia>>::EncodeWait) -> ! {
            match wait {}
        }

        fn no_decoding(frame: <TestTrivia as Steps<TestTrivia>>::Decoding) -> ! {
            match frame {}
        }

        fn no_encoding(frame: <TestTrivia as Steps<TestTrivia>>::Encoding) -> ! {
            match frame {}
        }

        #[test]
        fn a_nodeless_value_waits_on_and_frames_nothing() {
            let _ = (no_decode_wait, no_encode_wait, no_decoding, no_encoding);
        }
    }

    impl FromTriviaText for TestTrivia {
        fn from_text(text: TriviaText) -> Self {
            TestTrivia::Text(text)
        }

        fn from_layout(text: TriviaText) -> Option<Self> {
            (text.kind == KindId(2)).then_some(TestTrivia::Newline)
        }
    }

    impl crate::render::Render for TestTrivia {
        fn render(&self, w: &mut dyn crate::render::RenderSink) -> crate::render::RenderResult {
            match self {
                TestTrivia::Text(text) => w.text(&text.text),
                TestTrivia::Newline => Ok(()),
            }
        }
    }

    impl HeapBytes for TestTrivia {
        fn heap_bytes(&self) -> usize {
            match self {
                TestTrivia::Text(text) => text.heap_bytes(),
                TestTrivia::Newline => 0,
            }
        }
    }

    impl crate::trivia::TriviaSeam for TestTrivia {
        fn seam_gap(&self) -> Option<crate::layout_kinds::LayoutKinds> {
            matches!(self, TestTrivia::Newline).then_some(crate::layout_kinds::LayoutKinds::NEWLINE)
        }
    }

    impl crate::prepare::Prepare for TestTrivia {
        fn prepare(&mut self, _: &crate::prepare::RenderContext<'_>) -> Result<(), crate::render::RenderError> {
            Ok(())
        }
    }

    fn test_spacing_text(kind: KindId) -> &'static str {
        match kind {
            KindId(1) => " ",
            KindId(2) => "\n",
            _ => "",
        }
    }

    const TEST_WHITESPACE: crate::render::WhitespaceTable =
        crate::render::WhitespaceTable { text_of: test_spacing_text, indent: KindId(0), dedent: KindId(0), leaf_edges: &[], gaps: &[(crate::layout_kinds::LayoutKinds::SPACE.0, KindId(1)), (crate::layout_kinds::LayoutKinds::NEWLINE.0, KindId(2))] };

    fn rust_tree(source: &str) -> tree_sitter::Tree {
        let mut parser = tree_sitter::Parser::new();
        TestGrammar.configure_parser(&mut parser).unwrap();
        parser.parse(source, None).unwrap()
    }

    #[test]
    fn a_line_inside_a_string_or_block_comment_starts_inside_a_token() {
        let source = "fn f() {\n    let s = \"a\n  b\";\n    /* x\n  y\n*/\n    g();\n}\n";
        let tree = rust_tree(source);
        let b = source.find("  b").unwrap();
        let y = source.find("  y").unwrap();
        let close = source.find("*/").unwrap();
        let work = crate::layout::LayoutWorkCounter::default();
        assert_eq!(line_starts_inside_tokens(&mut TreeNodes::new(&tree, source.as_bytes(), &work), NodeIndex::ROOT, source.as_bytes(), &TEST_WHITESPACE), vec![crate::types::narrow(b), crate::types::narrow(y), crate::types::narrow(close)]);
    }

    #[test]
    fn a_line_break_is_a_token_s_byte_inside_a_token_alone_and_no_break_between_the_tokens_of_an_error_is_one() {
        let comment = |kind: KindId| kind == kind_id("line_comment");
        let breaks = |source: &str| {
            let tree = rust_tree(source);
            let work = crate::layout::LayoutWorkCounter::default();
            let mut nodes = TreeNodes::new(&tree, source.as_bytes(), &work);
            token_breaks(&mut nodes, NodeIndex::ROOT, source.as_bytes(), &TEST_WHITESPACE, &comment)
        };
        let at = |source: &str, line: &str| crate::types::narrow(source.find(line).expect("the line")) - 1;
        let source = "fn f() {\r\n    let s = \"a\r\n  b\"; // c\r\n    /* x\n  y\r\n*/\r\n    g();\r\n}\r\n";
        assert_eq!(breaks(source), [at(source, "  b"), at(source, "  y"), at(source, "*/")]);
        let broken = "fn a() {}\r\nfn f() {\r\n    b(;\r\n    c(\"a\r\n  b\");\r\nfn g() {}\r\n";
        assert!(rust_tree(broken).root_node().has_error());
        assert_eq!(breaks(broken), [at(broken, "  b\"")]);
    }

    #[test]
    fn lines_between_tokens_start_outside_every_token() {
        let source = "fn f() {\n    g();\n    // c\n    h();\n}\n// d\nfn i() {}\n";
        let tree = rust_tree(source);
        let work = crate::layout::LayoutWorkCounter::default();
        assert_eq!(line_starts_inside_tokens(&mut TreeNodes::new(&tree, source.as_bytes(), &work), NodeIndex::ROOT, source.as_bytes(), &TEST_WHITESPACE), Vec::<u32>::new());
    }

    const FNS: &str = "fn a() {}\nmod m { fn b() -> u8 { 0 } fn _c() {} }\nfn _d() { fn e() {} }\n";

    fn kind_id(name: &str) -> KindId {
        let language: tree_sitter::Language = tree_sitter_rust::LANGUAGE.into();
        crate::read::kind_named(&language, name, true)
    }

    /// A claim on the next id of the process's counter.
    fn claim() -> TreeClaim {
        claim_tree_id().expect("a claim")
    }

    fn parsed(source: &str) -> (ParsedTree<TestGrammar>, TreeHandle) {
        parsed_with(source, ResolvedOptions::default())
    }

    fn parsed_with(source: &str, options: ResolvedOptions) -> (ParsedTree<TestGrammar>, TreeHandle) {
        let mut engine = Engine::new(TestGrammar, options).expect("engine");
        let tree = engine.parse(source, claim()).expect("parse");
        let handle = encode_handle(tree.tree_id(), crate::types::NodeIndex(0));
        (tree, handle)
    }

    #[test]
    fn an_error_node_reads_as_the_bytes_its_coordinate_spans() {
        let (tree, _) = parsed("fn f() {} @@ fn g() {}");
        let index = (0..64).map(NodeIndex::new).find(|&i| node_at_index(tree.tree(), i).is_some_and(|node| node.is_error())).expect("the parse holds an ERROR");
        let error = tree.read_error(index).expect("an ERROR reads");
        let crate::read::Origin::Tree(at) = &error.at else { panic!("a live read names a coordinate") };
        assert_eq!((error.text.as_str(), at.span.start, at.span.end), ("@@", 10, 12));
        assert_eq!((error.kind, at.kind, at.tree), (Some(KindId(u16::MAX)), Some(KindId(u16::MAX)), tree.tree_id()));
        assert_eq!(tree.read_error(NodeIndex::ROOT), None);
        let inside = NodeIndex(index.0 + 1);
        assert!(node_at_index(tree.tree(), inside).is_some_and(|node| node.parent().is_some_and(|parent| parent.is_error())), "the ERROR holds a node");
        assert_eq!(tree.read_error(inside), Some(error.clone()), "a node an ERROR holds reads as its ERROR");
        assert_eq!(tree.snapshot_layouts(inside, None), tree.snapshot_layouts(index, None), "a node an ERROR holds snapshots as its ERROR");
        let snapped = tree.snapshot_layouts(index, None).expect("an ERROR snapshots").expect("from its own start");
        let span = crate::points::PointSpan { start: crate::points::Point::ZERO, end: crate::points::Point { row: 0, column: 2 } };
        assert_eq!(snapped, [(index, Box::new(crate::read::placed_at(crate::read::Origin::Snapshot(span))))], "the ERROR's one row, its span alone");
        assert_eq!(tree.snapshot_layouts(index, Some(11)), Some(Err(crate::read::ReadError::Unmeasured { index, byte: 10 })), "a holder after the ERROR is refused");
    }

    #[test]
    fn the_error_holding_a_node_is_the_outermost_error_among_its_ancestors() {
        for source in ["fn f() {} @@ fn g() {}", "fn f() { if @@ { while @@ { ] } } }", "@@ ( @@ [ @@ { @@", "@@ @@", "fn f() {}\nfn g() {}\n", ""] {
            let (tree, _) = parsed(source);
            for index in (0..crate::read::descendant_count(&tree.tree().root_node())).map(NodeIndex) {
                let mut outermost = None;
                let mut at = node_at_index(tree.tree(), index);
                while let Some(node) = at {
                    if node.is_error() {
                        outermost = Some(node.id());
                    }
                    at = node.parent();
                }
                let found = tree.nodes().error_holding(index);
                assert!(found.is_none_or(|error| error.error()), "{source:?} at {index:?}: an ERROR");
                assert_eq!(found.and_then(|error| node_at_index(tree.tree(), error.index)).map(|node| node.id()), outermost, "{source:?} at {index:?}");
            }
        }
    }

    fn texts(tree: &ParsedTree<TestGrammar>, found: &[QueryItem]) -> Vec<String> {
        found
            .iter()
            .map(|item| match item {
                QueryItem::Node(coord) => tree.source().slice(coord.span.range()).owned().lines().next().unwrap_or("").to_owned(),
                QueryItem::Unit(kind) => format!("#{kind:?}"),
            })
            .collect()
    }

    /// The coordinates among a walk's items, its units left out.
    fn coordinates(found: &[QueryItem]) -> Vec<QueryCoordinate> {
        found.iter().filter_map(|item| if let QueryItem::Node(coord) = item { Some(*coord) } else { None }).collect()
    }

    fn walk(tree: &ParsedTree<TestGrammar>, root: TreeHandle, kinds: &[KindId], plan: Option<&Plan>, limit: u32) -> Vec<QueryItem> {
        let mut found = Vec::new();
        let mut resume: Option<Vec<ChildPosition>> = None;
        loop {
            let batch = tree.descendants(crate::query::Address::Own { handle: root }, kinds, plan, resume.as_deref(), limit, None).expect("walk");
            assert!(crate::types::narrow(batch.items.len()) <= limit);
            found.extend(batch.items);
            match batch.resume {
                Some(path) => resume = Some(path),
                None => return found,
            }
        }
    }

    fn plan(json: &str) -> Plan {
        Plan::compile(serde_json::from_str(json).expect("plan json")).expect("plan compiles")
    }

    /// The descendant index of every node of `tree`, by its id.
    fn indexes(tree: &tree_sitter::Tree) -> std::collections::HashMap<usize, NodeIndex> {
        let mut out = std::collections::HashMap::new();
        let mut cursor = tree.walk();
        loop {
            out.insert(cursor.node().id(), crate::read::index_of(&cursor));
            if cursor.goto_first_child() {
                continue;
            }
            loop {
                if cursor.goto_next_sibling() {
                    break;
                }
                if !cursor.goto_parent() {
                    return out;
                }
            }
        }
    }

    #[test]
    fn each_coordinate_names_its_own_node_by_its_descendant_index() {
        let (tree, root) = parsed(FNS);
        let expected = indexes(tree.tree());
        for coord in coordinates(&walk(&tree, root, &[], None, u32::MAX)) {
            let index = decode_handle(coord.handle).1;
            let node = node_at_index(tree.tree(), index).expect("the coordinate names a node");
            assert_eq!(Some(&index), expected.get(&node.id()));
            assert_eq!((Span::of(&node), crate::read::grammar_id(&node)), (coord.span, coord.kind));
        }
    }

    #[test]
    fn a_walk_selects_a_unit_node_by_the_id_its_read_stores() {
        let (tree, root) = parsed(FNS);
        let language: tree_sitter::Language = tree_sitter_rust::LANGUAGE.into();
        let member = crate::read::kind_named(&language, "u8", false);
        assert_eq!(walk(&tree, root, &[member], None, u32::MAX), [QueryItem::Unit(member)], "a unit is found as the id its read stores, as a slot read stores it");
        assert!(walk(&tree, root, &[], None, u32::MAX).contains(&QueryItem::Unit(member)), "an unfiltered walk yields the unit as its id too");
        assert!(walk(&tree, root, &[kind_id("primitive_type")], None, u32::MAX).is_empty(), "the read stores the member, not its enum kind");
        let own = |kind: KindId| plan(&format!(r#"{{"op":"is","self":true,"types":[{kind}]}}"#));
        assert_eq!(walk(&tree, root, &[member], Some(&own(member)), u32::MAX), [QueryItem::Unit(member)], "a plan tests a unit as that id as well");
        assert_eq!(walk(&tree, root, &[member], Some(&own(kind_id("primitive_type"))), u32::MAX), [], "and not as its enum kind");
    }

    #[test]
    fn a_walk_from_a_deep_start_hands_out_root_indexes() {
        let (tree, root) = parsed(FNS);
        let expected = indexes(tree.tree());
        let module = tree.descendants(Address::Own { handle: root }, &[kind_id("mod_item")], None, None, 1, None).expect("walk");
        let start = Address::Own { handle: coordinates(&module.items)[0].handle };
        let inner = tree.descendants(start, &[kind_id("function_item")], None, None, 16, None).expect("walk");
        assert_eq!(inner.items.len(), 2, "fn b and fn _c");
        for coord in &coordinates(&inner.items) {
            let node = node_at_index(tree.tree(), decode_handle(coord.handle).1).expect("the coordinate names a node");
            assert_eq!(Some(&decode_handle(coord.handle).1), expected.get(&node.id()));
            assert_eq!((Span::of(&node), crate::read::grammar_id(&node)), (coord.span, coord.kind));
        }
    }

    #[test]
    fn a_walk_returns_a_node_whose_kind_is_its_own_text_but_not_what_the_parser_nests_inside_it() {
        let literal = kind_id("string_literal").index();
        let mut kind_flags = vec![crate::options::KindFlags::NONE; literal + 1];
        kind_flags[literal] = crate::options::KindFlags::OWN_TEXT;
        let (tree, root) = parsed_with("fn f() { let s = \"a\\n\"; }\n", ResolvedOptions { kind_flags: Box::leak(kind_flags.into_boxed_slice()), ..ResolvedOptions::default() });
        let literals = walk(&tree, root, &[kind_id("string_literal")], None, u32::MAX);
        assert_eq!(texts(&tree, &literals), ["\"a\\n\""]);
        assert_eq!(texts(&tree, &walk(&tree, root, &[kind_id("string_content"), kind_id("escape_sequence")], None, u32::MAX)), Vec::<String>::new());
    }

    #[test]
    fn descendants_of_a_kind_come_in_pre_order() {
        let (tree, root) = parsed(FNS);
        let stubs = walk(&tree, root, &[kind_id("function_item")], None, u32::MAX);
        assert_eq!(texts(&tree, &stubs), ["fn a() {}", "fn b() -> u8 { 0 }", "fn _c() {}", "fn _d() { fn e() {} }", "fn e() {}"]);
    }

    #[test]
    fn every_batch_limit_yields_the_same_descendants() {
        let (tree, root) = parsed(FNS);
        let all = walk(&tree, root, &[], None, u32::MAX);
        for limit in [1, 2, 3, 4, 16] {
            let batched = walk(&tree, root, &[], None, limit);
            assert_eq!(texts(&tree, &batched), texts(&tree, &all), "limit {limit}");
        }
    }

    #[test]
    fn a_where_plan_selects_by_a_slot_text() {
        let (tree, root) = parsed(FNS);
        let fns = [kind_id("function_item")];
        let name = slots(&[("function_item", 0)]);
        let eq = plan(&format!(r#"{{ "op": "eq", {name}, "text": "b" }}"#));
        let eq_stubs = walk(&tree, root, &fns, Some(&eq), 1);
        assert_eq!(texts(&tree, &eq_stubs), ["fn b() -> u8 { 0 }"]);
        let private = plan(&format!(r#"{{ "op": "and", "of": [{{ "op": "match", {name}, "pattern": "^_" }}, {{ "op": "not", "of": {{ "op": "eq", {name}, "text": "_c" }} }}] }}"#));
        let private_stubs = walk(&tree, root, &fns, Some(&private), 1);
        assert_eq!(texts(&tree, &private_stubs), ["fn _d() { fn e() {} }"]);
        let returns = slots(&[("function_item", 1)]);
        let typed = plan(&format!(r#"{{ "op": "or", "of": [{{ "op": "eq", {returns}, "text": "u8" }}, {{ "op": "eq", {name}, "text": "e" }}] }}"#));
        let typed_stubs = walk(&tree, root, &fns, Some(&typed), 4);
        assert_eq!(texts(&tree, &typed_stubs), ["fn b() -> u8 { 0 }", "fn e() {}"]);
    }

    #[test]
    fn a_slot_is_read_by_each_kind_through_its_own_number() {
        let (tree, root) = parsed(FNS);
        let lists = [kind_id("declaration_list"), kind_id("block")];
        let items = slots(&[("declaration_list", 0), ("block", 0)]);
        let by_item = plan(&format!(r#"{{ "op": "match", {items}, "pattern": "^fn e" }}"#));
        let blocks = walk(&tree, root, &lists, Some(&by_item), 4);
        assert_eq!(texts(&tree, &blocks), ["{ fn e() {} }"]);
        let unnumbered = plan(&format!(r#"{{ "op": "eq", {}, "text": "b" }}"#, slots(&[("block", 0)])));
        let found = walk(&tree, root, &[kind_id("function_item")], Some(&unnumbered), 4);
        assert!(found.is_empty(), "{found:?}");
    }

    fn walk_from(tree: &ParsedTree<TestGrammar>, from: crate::query::Address, kinds: &[KindId]) -> Vec<String> {
        let batch = tree.descendants(from, kinds, None, None, u32::MAX, None).expect("walk");
        texts(tree, &batch.items)
    }

    #[test]
    fn a_walk_starts_from_a_coordinate_address() {
        let (tree, root) = parsed(FNS);
        let fns = [kind_id("function_item")];
        let module = coordinates(&walk(&tree, root, &[kind_id("mod_item")], None, u32::MAX)).remove(0);
        assert_eq!(walk_from(&tree, crate::query::Address::Own { handle: module.handle }, &fns), ["fn b() -> u8 { 0 }", "fn _c() {}"]);
    }

    #[test]
    fn a_plan_holds_over_a_list_of_addresses_in_order() {
        let (tree, root) = parsed(FNS);
        let found = coordinates(&walk(&tree, root, &[kind_id("function_item")], None, u32::MAX));
        let addresses: Vec<crate::query::Address> = found.iter().map(|coord| crate::query::Address::Own { handle: coord.handle }).collect();
        let private = plan(&format!(r#"{{ "op": "match", {}, "pattern": "^_" }}"#, slots(&[("function_item", 0)])));
        assert_eq!(tree.plan_holds(&addresses, &private).expect("holds"), [false, false, true, true, false]);
        let elsewhere = crate::query::Address::Own { handle: encode_handle(crate::types::TreeId(tree.tree_id().0 + 1), crate::types::NodeIndex(0)) };
        assert!(tree.plan_holds(&[elsewhere], &private).is_err());
        let past_end = crate::query::Address::Own { handle: encode_handle(decode_handle(root).0, NodeIndex(u32::MAX >> 1)) };
        assert!(tree.plan_holds(&[past_end], &private).is_err());
        assert!(tree.plan_holds(&[addresses[0], past_end], &private).is_err());
    }

    #[test]
    fn a_depth_limit_stops_the_walk_below_it() {
        let (tree, root) = parsed(FNS);
        let children = tree.descendants(crate::query::Address::Own { handle: root }, &[], None, None, u32::MAX, Some(1)).expect("walk");
        assert_eq!(texts(&tree, &children.items), ["fn a() {}", "mod m { fn b() -> u8 { 0 } fn _c() {} }", "fn _d() { fn e() {} }"]);
        let mut resumed = Vec::new();
        let mut resume: Option<Vec<ChildPosition>> = None;
        loop {
            let batch = tree.descendants(crate::query::Address::Own { handle: root }, &[], None, resume.as_deref(), 1, Some(1)).expect("walk");
            resumed.extend(batch.items);
            match batch.resume {
                Some(path) => resume = Some(path),
                None => break,
            }
        }
        assert_eq!(texts(&tree, &resumed), texts(&tree, &children.items));
    }

    #[test]
    fn an_extra_and_its_interior_are_never_descendants() {
        let (tree, root) = parsed("/// doc\nfn a() {}\n");
        let kinds: Vec<KindId> = coordinates(&walk(&tree, root, &[], None, u32::MAX)).iter().map(|coord| coord.kind).collect();
        for extra in ["line_comment", "doc_comment", "outer_doc_comment_marker"] {
            assert!(!kinds.contains(&kind_id(extra)), "{extra} walked");
        }
        assert!(kinds.contains(&kind_id("function_item")));
    }

    #[test]
    fn a_pattern_the_native_matcher_cannot_compile_is_refused() {
        let spec = serde_json::from_str(r#"{ "op": "match", "slots": { "1": 0 }, "pattern": "(a)\\1" }"#).expect("plan json");
        assert!(Plan::compile(spec).is_err());
    }

    fn index_of_kind(tree: &ParsedTree<TestGrammar>, kind: &str, nth: usize) -> NodeIndex {
        (0..crate::read::descendant_count(&tree.tree().root_node()))
            .map(NodeIndex::new)
            .filter(|&at| node_at_index(tree.tree(), at).is_some_and(|node| node.kind() == kind))
            .nth(nth)
            .unwrap_or_else(|| panic!("no {kind} number {nth}"))
    }

    #[test]
    fn a_side_reads_an_extra_as_its_coordinate_and_a_layout_run_as_its_member() {
        let (tree, _) = parsed("// c\nfn f() {}\n");
        let f = index_of_kind(&tree, "function_item", 0);
        let comment = index_of_kind(&tree, "line_comment", 0);
        let leading = tree.trivia_side(f, TriviaSide::Leading);
        let Some(SlotValue::Coord(coord)) = leading[0].value() else { panic!("an extra reads as its coordinate: {leading:?}") };
        assert_eq!((coord.tree, coord.index, coord.span.start, coord.span.end), (tree.tree_id(), comment, 0, 4));
        let newline = TriviaEntry::new(SlotValue::Node(TestTrivia::Newline));
        assert_eq!(leading[1..], *std::slice::from_ref(&newline));
        assert_eq!(tree.trivia_side(f, TriviaSide::Trailing), []);
    }

    #[test]
    fn a_same_line_trailing_comment_has_no_line_break_before_it() {
        let (tree, _) = parsed("fn f() {} // c\nfn g() {}\n");
        let f = index_of_kind(&tree, "function_item", 0);
        let trailing = tree.trivia_side(f, TriviaSide::Trailing);
        assert!(matches!(trailing.first().and_then(TriviaEntry::value), Some(SlotValue::Coord(_))), "{trailing:?}");
    }

    #[test]
    fn a_changed_edge_keeps_the_line_breaks_between_a_side_s_entries_and_its_owner() {
        let (tree, _) = parsed("mod m {\n    // c\n    fn f() {}\n    // d\n}\n");
        let f = index_of_kind(&tree, "function_item", 0);
        let entries = |side, changed| tree.side_entries(f, side, changed).into_iter().map(|entry| SideEntry::into_entry(entry).value().cloned()).collect::<Vec<_>>();
        let newline = Some(SlotValue::Node(TestTrivia::Newline));
        for side in [TriviaSide::Leading, TriviaSide::Trailing] {
            assert_eq!(entries(side, true), entries(side, false), "{side:?}");
        }
        assert_eq!(entries(TriviaSide::Leading, false)[1..], *std::slice::from_ref(&newline));
        assert_eq!(entries(TriviaSide::Trailing, false)[..1], [newline]);
    }

    #[test]
    fn an_error_in_a_side_reads_as_its_kind_and_source_text_alone() {
        let (tree, _) = parsed("fn f() {} @@ fn g() {}");
        let sides = (0..crate::read::descendant_count(&tree.tree().root_node()))
            .map(NodeIndex::new)
            .flat_map(|at| [TriviaSide::Leading, TriviaSide::Trailing, TriviaSide::Inner].map(|side| tree.trivia_side(at, side)))
            .flatten()
            .collect::<Vec<_>>();
        let text = TriviaText { kind: KindId(u16::MAX), text: "@@".to_owned(), span: None, before: None, after: None };
        assert_eq!(sides, [TriviaEntry::new(SlotValue::Node(TestTrivia::Text(text)))]);
    }

    #[test]
    fn a_written_side_replaces_the_assigned_one_and_leaves_every_node_rendering_as_its_source() {
        let (mut tree, _) = parsed("fn f() { a(); }\nfn g() {}\n");
        let f = index_of_kind(&tree, "function_item", 0);
        let g = index_of_kind(&tree, "function_item", 1);
        let a = index_of_kind(&tree, "expression_statement", 0);
        let written = vec![TriviaEntry::new(SlotValue::Node(TestTrivia::Text(TriviaText { kind: KindId(1), text: "// w".to_owned(), span: None, before: None, after: None })))];
        tree.write_trivia_side(a, TriviaSide::Leading, written.clone()).expect("a side write");
        assert_eq!(tree.trivia_side(a, TriviaSide::Leading), written);
        let mut lookups = lookups(&tree);
        for at in [NodeIndex::ROOT, f, g, a] {
            assert!(lookups.renders_as_source(at), "a leading side is a hole in the bytes of a node above {at:?}");
        }
    }

    #[test]
    fn a_written_inner_side_renders_its_node_alone_through_its_template() {
        let (mut tree, _) = parsed("fn f() {}\n");
        let f = index_of_kind(&tree, "function_item", 0);
        let block = index_of_kind(&tree, "block", 0);
        tree.write_trivia_side(block, TriviaSide::Inner, Vec::new()).expect("a side write");
        let mut lookups = lookups(&tree);
        assert!(lookups.renders_through_template(block));
        assert!(lookups.renders_as_source(f), "the block is a hole in its function's bytes");
    }

    #[test]
    fn a_written_side_shadows_the_assigned_one_and_the_source_s_own_view_still_reads_the_source() {
        for read_first in [true, false] {
            let (mut tree, _) = parsed("// c\nfn f() {}\n");
            let f = index_of_kind(&tree, "function_item", 0);
            let comment = index_of_kind(&tree, "line_comment", 0);
            if read_first {
                assert_eq!(tree.trivia_side(f, TriviaSide::Leading).len(), 2, "the comment and its line break");
            }
            let note = TriviaEntry::Value(SlotValue::Node(TestTrivia::Text(TriviaText::of(KindId(3), "// a note"))));
            tree.write_trivia_side(f, TriviaSide::Leading, vec![note.clone()]).expect("a side write");
            assert_eq!(tree.trivia_side(f, TriviaSide::Leading), [note], "the side reads the write alone");
            let source: Vec<TriviaEntry<TestTrivia>> = lookups(&tree).assigned(f, TriviaSide::Leading, false).into_iter().map(SideEntry::into_entry).collect();
            let [entry] = source.as_slice() else { panic!("the source's own view reads the comment alone: {source:?}") };
            assert!(matches!(entry.value(), Some(SlotValue::Coord(coord)) if coord.index == comment), "the comment: {entry:?}");
        }
    }

    #[test]
    fn a_root_s_layout_holds_the_gaps_beside_its_inner_entries_until_a_write_gives_it_another() {
        use crate::layout_kinds::{Flanks, LayoutKinds};
        let layout = |tree: &ParsedTree<TestGrammar>| tree.node_layout(NodeIndex::ROOT).flanks;
        for source in ["\n\n// c\n", "\n\n#\n", "\n\n// a\n#\n"] {
            let (mut tree, _) = parsed(source);
            assert_eq!(layout(&tree), Flanks { before: LayoutKinds::BLANKLINE, after: LayoutKinds::NEWLINE }, "{source:?}");
            let note = TriviaEntry::Value(SlotValue::Node(TestTrivia::Text(TriviaText::of(KindId(3), "// a note"))));
            tree.write_trivia_side(NodeIndex::ROOT, TriviaSide::Inner, vec![note]).expect("a side write");
            assert_eq!(layout(&tree), Flanks::default(), "{source:?}, written");
        }
        let (tree, _) = parsed("\n// c\nfn f() {}\n");
        assert_eq!(layout(&tree), Flanks::default(), "a root with an item reads its gaps beside that");
        let block = index_of_kind(&parsed("fn f() { /* c */ }\n").0, "block", 0);
        assert_eq!(parsed("fn f() { /* c */ }\n").0.node_layout(block).flanks, Flanks::default(), "no other node has any");
    }

    #[test]
    fn a_tree_s_trivia_placement_counts_what_a_walk_of_it_finds_as_its_layout_owners_are_placed() {
        let (tree, _) = parsed("// a\nfn f() {\n    let v = [\n        1,\n            2,\n    ];\n    g()\n        .h();\n}\nmod m { fn b() -> u8 { 0 } }\n");
        assert_eq!(tree.parsed.trivia.heap_bytes(), tree.parsed.trivia.walked_bytes(), "nothing placed");
        let _ = tree.trivia_side(index_of_kind(&tree, "function_item", 0), TriviaSide::Leading);
        let _ = tree.trivia_side(index_of_kind(&tree, "block", 0), TriviaSide::Inner);
        assert!(tree.parsed.trivia.walked_bytes() > 0, "the reads placed their layout owners");
        assert_eq!(tree.parsed.trivia.heap_bytes(), tree.parsed.trivia.walked_bytes(), "some layout owners placed");
        let _ = tree.placed_trivia();
        assert_eq!(tree.parsed.trivia.heap_bytes(), tree.parsed.trivia.walked_bytes(), "every layout owner placed");
    }

    #[test]
    fn an_unedited_tree_renders_every_node_as_its_source_once_its_reads_placed_its_sides() {
        let (tree, _) = parsed("mod m {\n    // c\n    fn f() { a(); }\n}\nfn g() {}\n");
        let count = crate::read::descendant_count(&tree.tree().root_node());
        for index in (0..count).map(NodeIndex::new) {
            for side in [TriviaSide::Leading, TriviaSide::Trailing, TriviaSide::Inner] {
                let _ = tree.trivia_side(index, side);
            }
        }
        assert!(tree.parsed.trivia.tables().next().is_some(), "the reads placed the source's sides");
        let coordinates: Vec<NodeCoordinate> = (0..count).map(|at| coordinate(&tree, NodeIndex::new(at))).collect();
        let trees = table(tree);
        let sources = ReadSources::new(&trees);
        for at in &coordinates {
            assert!(sources.renders_as_source(at.into()), "nothing was written under {at:?}");
        }
    }

    #[test]
    fn each_tree_keeps_the_sides_written_to_it_and_takes_them_with_it() {
        let mut engine = Engine::new(TestGrammar, ResolvedOptions::default()).expect("engine");
        let mut first = engine.parse("fn f() {}\n", claim()).expect("parse");
        let mut second = engine.parse("fn f() {}\n", claim()).expect("parse");
        let f = index_of_kind(&first, "function_item", 0);
        first.write_trivia_side(f, TriviaSide::Leading, Vec::new()).expect("a side write");
        second.write_trivia_side(f, TriviaSide::Trailing, Vec::new()).expect("a side write");
        assert!(first.replaces_ranges());
        assert_eq!(second.trivia_side(f, TriviaSide::Leading), first.trivia_side(f, TriviaSide::Trailing), "each tree reads its own writes");
        assert_eq!((first.sides.len(), second.sides.len()), (1, 1), "each tree holds its own writes");
        drop(first);
        assert!(second.replaces_ranges());
    }

    #[test]
    fn a_copied_tree_has_the_sides_written_so_far_and_neither_sees_what_the_other_is_given_next() {
        let mut engine = Engine::new(TestGrammar, ResolvedOptions::default()).expect("engine");
        let mut tree = engine.parse("fn f() {}\n", claim()).expect("parse");
        let f = index_of_kind(&tree, "function_item", 0);
        let note = |text: &str| vec![TriviaEntry::Value(SlotValue::Node(TestTrivia::Text(TriviaText::of(KindId(3), text))))];
        let leading = |tree: &ParsedTree<TestGrammar>| tree.sides.get(f, TriviaSide::Leading).map(<[_]>::to_vec);
        tree.write_trivia_side(f, TriviaSide::Leading, note("// a")).expect("a side write");
        let mut copy = tree.copied(claim()).expect("copied");
        assert_ne!(copy.tree_id(), tree.tree_id());
        assert_eq!((leading(&copy), copy.sides.bytes()), (leading(&tree), tree.sides.bytes()));
        copy.write_trivia_side(f, TriviaSide::Leading, note("// b")).expect("a side write");
        tree.write_trivia_side(f, TriviaSide::Trailing, note("// c")).expect("a side write");
        assert_eq!((leading(&tree), leading(&copy)), (Some(note("// a")), Some(note("// b"))));
        assert!(!copy.sides.contains(f, TriviaSide::Trailing), "written after the copy");
        assert_eq!(node_at_index(copy.tree(), f).map(|node| node.id()), node_at_index(tree.tree(), f).map(|node| node.id()), "the same nodes");
        drop(tree);
        assert_eq!(copy.text(Span { start: 0, end: 9 }), Some(&b"fn f() {}"[..]));
    }

    #[test]
    fn a_copied_tree_takes_up_its_sides_beside_its_own_size_however_long_the_source() {
        let mut engine = Engine::new(TestGrammar, ResolvedOptions::default()).expect("engine");
        let own = std::mem::size_of::<ParsedTree<TestGrammar>>();
        for count in [1, 400] {
            let mut tree = engine.parse(&"/* a */ fn f() { a(); }\n\n".repeat(count), claim()).expect("parse");
            let mut copy = tree.copied(claim()).expect("copied");
            assert_eq!((copy.take_grown(), copy.native_bytes()), (true, own), "{count} items");
            assert!(tree.take_grown());
            let before = tree.native_bytes();
            let f = index_of_kind(&tree, "function_item", 0);
            let _ = (copy.trivia_side(f, TriviaSide::Leading), copy.slot_layouts(f), copy.snapshot_layouts(f, None));
            assert_eq!((copy.take_grown(), copy.native_bytes()), (false, own), "{count} items, what its reads measured is the first tree's");
            assert!(tree.take_grown() && tree.native_bytes() > before, "{count} items, which counts it");
            copy.write_trivia_side(f, TriviaSide::Leading, Vec::new()).expect("a side write");
            assert_eq!((copy.take_grown(), copy.native_bytes()), (true, own + copy.sides.bytes()), "{count} items, written");
            assert!(!tree.take_grown(), "and its sides are its own");
        }
    }

    #[cfg(feature = "arena")]
    #[test]
    fn a_copied_tree_holds_the_built_records_of_its_sides_itself() {
        let mut engine = Engine::new(TestGrammar, ResolvedOptions::default()).expect("engine");
        let mut tree = engine.parse("fn f() {}\n", claim()).expect("parse");
        let at = {
            let mut built = engine.written().built_mut();
            crate::arena::BuiltWriter::new(&mut built).record(&[crate::arena::header(KindId(1), 0), 0], true).expect("a record")
        };
        let record = crate::trivia::RecordEntry { record: crate::trivia::RecordRef { kind: KindId(1), at }, store: None, as_source: None };
        tree.write_trivia_side(NodeIndex::ROOT, TriviaSide::Leading, vec![TriviaEntry::Record(record)]).expect("a side write");
        let released = |engine: &Engine<TestGrammar>| crate::arena::ArenaRead::released(&*engine.written().built_mut(), at);
        let copy = tree.copied(claim()).expect("copied");
        drop(tree);
        assert!(!released(&engine), "the copy's side holds it");
        drop(copy);
        assert!(released(&engine), "and no other");
    }

    #[test]
    fn a_tree_counts_what_its_read_caches_and_its_written_rows_hold() {
        let mut engine = Engine::new(TestGrammar, ResolvedOptions::default()).expect("engine");
        let mut tree = engine.parse("fn f() {}\n", claim()).expect("parse");
        assert!(tree.take_grown(), "a new tree has grown");
        assert!(!tree.take_grown(), "until its growth is taken");
        let parsed = tree.native_bytes();
        assert!(parsed >= std::mem::size_of::<ParsedTree<TestGrammar>>() + "fn f() {}\n".len(), "the tree and its source");
        let f = index_of_kind(&tree, "function_item", 0);
        let _ = tree.slot_layouts(f);
        assert!(tree.take_grown(), "a read that fills a cache marks its tree grown");
        let read = tree.native_bytes();
        assert!(read > parsed, "the read's caches add to the count");
        assert_eq!(tree.parsed.cached.load(std::sync::atomic::Ordering::Relaxed), tree.cached_by_walk(), "the count kept at each insert is what a walk of the caches finds");
        let note = TriviaEntry::Value(SlotValue::Node(TestTrivia::Text(TriviaText::of(KindId(3), "// a note"))));
        tree.write_trivia_side(f, TriviaSide::Leading, vec![note]).expect("a side write");
        assert!(tree.take_grown(), "a write to a row marks its tree grown");
        let row = std::mem::size_of::<((NodeIndex, TriviaSide), Vec<TriviaEntry<TestTrivia>>)>();
        let entry = std::mem::size_of::<TriviaEntry<TestTrivia>>() + "// a note".len();
        assert_eq!(tree.native_bytes(), read + row + entry, "the row and its entry");
        tree.write_trivia_side(f, TriviaSide::Leading, Vec::new()).expect("a side write");
        assert_eq!(tree.native_bytes(), read + row, "a write replaces what the row held");
    }

    #[cfg(feature = "arena")]
    #[test]
    fn a_tree_answers_that_its_sides_held_a_built_record() {
        let mut engine = Engine::new(TestGrammar, ResolvedOptions::default()).expect("engine");
        let mut tree = engine.parse("fn f() {}\n", claim()).expect("parse");
        assert!(!tree.release_sides(), "a tree with no sides");
        let record = crate::trivia::RecordEntry { record: crate::trivia::RecordRef { kind: KindId(1), at: crate::arena::Address(5) }, store: None, as_source: None };
        tree.sides.insert(NodeIndex::ROOT, TriviaSide::Leading, vec![TriviaEntry::Record(record)]);
        assert!(tree.release_sides(), "its side held a built record");
        assert!(!tree.release_sides(), "once released, none is left");
    }

    #[cfg(feature = "arena")]
    #[test]
    fn a_side_write_refused_after_its_row_changed_still_marks_its_tree_grown() {
        let mut engine = Engine::new(TestGrammar, ResolvedOptions::default()).expect("engine");
        let mut tree = engine.parse("fn f() {}\n", claim()).expect("parse");
        let record = crate::trivia::RecordEntry { record: crate::trivia::RecordRef { kind: KindId(1), at: crate::arena::Address(5) }, store: None, as_source: None };
        tree.sides.insert(NodeIndex::ROOT, TriviaSide::Leading, vec![TriviaEntry::Record(record)]);
        let _ = tree.take_grown();
        let note = TriviaEntry::Value(SlotValue::Node(TestTrivia::Text(TriviaText::of(KindId(3), "// a note"))));
        assert!(tree.write_trivia_side(NodeIndex::ROOT, TriviaSide::Leading, vec![note]).is_err(), "the record the side named holds no count to release");
        let written = tree.sides.get(NodeIndex::ROOT, TriviaSide::Leading).expect("a written side");
        assert!(matches!(written, [TriviaEntry::Value(_)]), "the new side was written before the release was refused");
        assert!(tree.take_grown(), "so its tree grew");
    }

    fn table(tree: ParsedTree<TestGrammar>) -> HashMap<crate::types::TreeId, ParsedTree<TestGrammar>> {
        HashMap::from([(tree.tree_id(), tree)])
    }

    fn coordinate(tree: &ParsedTree<TestGrammar>, index: crate::types::NodeIndex) -> NodeCoordinate {
        let node = node_at_index(tree.tree(), index).expect("a node");
        NodeCoordinate::new(tree.tree_id(), index, index + crate::read::descendant_count(&node), Span::of(&node))
    }

    /// The parsed root of `source` rendered through the live trees, and the
    /// texts `to_internal` scanned meanwhile.
    fn root_rendered(source: &str) -> (String, usize) {
        root_rendered_with(source, None)
    }

    /// `root_rendered` with `options` given to the engine and the writer.
    fn root_rendered_with(source: &str, options: Option<&ResolvedOptions>) -> (String, usize) {
        let (tree, _) = parsed_with(source, options.cloned().unwrap_or_default());
        let root = coordinate(&tree, NodeIndex::ROOT);
        let trees = table(tree);
        let sources = ReadSources::new(&trees);
        let scans = || crate::line_endings::SCANS.with(std::cell::Cell::get);
        let before = scans();
        let mut out = Vec::new();
        let mut w = crate::spacing::SpacingWriter::new(&mut out, crate::spacing::WordMatcher::default_ident()).with_sources(&sources);
        if let Some(options) = options {
            w = w.with_options(options);
        }
        crate::render::Render::render(&SlotValue::<TestTrivia>::Coord(root), &mut w).expect("a render");
        w.finish().expect("a finished render");
        drop(w);
        (String::from_utf8(out).unwrap(), scans() - before)
    }

    #[test]
    fn a_source_with_no_carriage_return_enters_the_writer_unscanned_and_one_with_a_crlf_is_respelled() {
        let (lf, unscanned) = root_rendered("fn f() {}\nfn g() {}\nfn h() {}\n");
        assert_eq!(lf, "fn f() {}\nfn g() {}\nfn h() {}\n");
        assert_eq!(unscanned, 0, "a slice of a source its parse found holds no `\\r` is not scanned");
        let (mixed, scanned) = root_rendered("fn f() {}\nfn g() {}\r\nfn h() {}\n");
        assert!(scanned > 0, "a source holding a `\\r` is respelled");
        assert_eq!(mixed, lf, "its `\\r\\n` is written `\\n`");
    }

    #[test]
    fn a_source_s_breaks_outside_tokens_are_stamped_once_as_it_is_parsed() {
        use crate::line_endings::BreakSpelling;
        let stamp = |source: &str| parsed(source).0.breaks();
        assert_eq!(stamp("fn f() {}\nfn g() {}\n"), BreakSpelling::Lf);
        assert_eq!(stamp("fn f() {}\r\nfn g() {}\r\n"), BreakSpelling::Crlf);
        assert_eq!(stamp("fn f() {}\r\nfn g() {}\n"), BreakSpelling::Other);
        assert_eq!(stamp("fn f() {}\rfn g() {}\n"), BreakSpelling::Other);
        assert_eq!(stamp("fn f() {}\nconst S: &str = r\"a\r\nb\";\n"), BreakSpelling::Lf, "a CRLF inside a raw string never sets it");
        assert_eq!(stamp("fn f() {}\r\nconst S: &str = r\"a\nb\";\r\n"), BreakSpelling::Crlf, "nor an LF inside one");
        assert_eq!(stamp("fn f() {} // c\r\nconst S: &str = r\"a\nb\";\r\n"), BreakSpelling::Crlf, "a line comment's swallowed `\\r` begins the break after it");
        assert_eq!(stamp("fn f() {} /* a\r\nb */\nfn g() {}\n"), BreakSpelling::Lf, "a block comment's own breaks never set it");
    }

    #[test]
    fn a_slice_whose_source_spells_its_layout_as_the_newline_goes_out_whole_and_any_other_keeps_its_tokens_bytes() {
        let lf = "fn f() {}\nconst S: &str = r\"a\r\nb\";\n";
        let (written, scanned) = root_rendered(lf);
        assert_eq!((written.as_str(), scanned), (lf, 0), "an LF source with a CRLF inside a raw string goes out as it is, with no walk");
        let (written, scanned) = root_rendered("fn f() {}\r\nconst S: &str = r\"a\r\nb\";\r\n");
        assert!(scanned > 0, "a CRLF source under `\\n` splits along its tokens");
        assert_eq!(written, lf, "its layout takes `\\n`; the raw string keeps its `\\r\\n`");
        let (written, _) = root_rendered("fn f() {}\r\nconst S: &str = r\"a\rb\nc\";\r\n");
        assert_eq!(written, "fn f() {}\nconst S: &str = r\"a\rb\nc\";\n", "a lone `\\r` and an LF inside a token stay too");
        let (written, _) = root_rendered("fn f() {}\r\nconst S: &str = \"a\\\r\n b\";\r\n");
        assert_eq!(written, "fn f() {}\nconst S: &str = \"a\\\r\n b\";\n", "a `\\r\\n` split between an escape and the string's content stays");
    }

    #[test]
    fn the_line_breaks_that_end_a_line_terminated_kind_s_token_are_layout_and_any_other_is_its_own() {
        use crate::line_endings::BreakSpelling;
        let comment = kind_id("line_comment").index();
        let mut kind_flags = vec![crate::options::KindFlags::NONE; comment + 1];
        kind_flags[comment] = crate::options::KindFlags::LAYOUT_BREAKS;
        let options = ResolvedOptions { kind_flags: Box::leak(kind_flags.into_boxed_slice()), ..ResolvedOptions::default() };
        let doc = "fn f() {}\n/// a\r\nfn g() {}\n";
        assert_eq!(parsed_with(doc, options.clone()).0.breaks(), BreakSpelling::Other, "the `\\r\\n` a doc comment's token ends with is its line's break");
        assert_eq!(root_rendered_with(doc, Some(&options)).0, "fn f() {}\n/// a\nfn g() {}\n");
        assert_eq!(root_rendered_with("fn f() {} // a\rfn g() {}\r", Some(&options)).0, "fn f() {} // a\rfn g() {}\n", "a lone `\\r` inside a line comment is a byte of it: what follows it is commented out");
    }

    #[test]
    fn the_tree_table_gives_a_coordinate_its_sides() {
        let (tree, _) = parsed("mod m {\n    // c\n    fn f() {}\n}\n");
        let f = coordinate(&tree, index_of_kind(&tree, "function_item", 0));
        let leading = tree.trivia_side(f.index, TriviaSide::Leading);
        let trailing = tree.trivia_side(f.index, TriviaSide::Trailing);
        let trees = table(tree);
        let sources = ReadSources::new(&trees);
        let sides = sources.sides((&f).into()).expect("the function has sides");
        let sides = sides.as_any().downcast_ref::<crate::trivia::NodeTrivia<TestTrivia>>().expect("the grammar's trivia");
        let held = |entries: &[TriviaEntry<TestTrivia>]| (!entries.is_empty()).then(|| entries.to_vec());
        assert_eq!((sides.leading.clone(), sides.trailing.clone(), sides.inner.clone()), (held(&leading), held(&trailing), None));
    }

    #[test]
    fn a_coordinate_with_no_side_has_no_frame() {
        let (tree, _) = parsed("fn f() { a(); }\n");
        let a = coordinate(&tree, index_of_kind(&tree, "call_expression", 0));
        assert!(ReadSources::new(&table(tree)).sides((&a).into()).is_none());
    }

    #[test]
    fn a_change_to_the_live_trees_while_a_read_holds_them_is_refused_as_an_error() {
        let (tree, _) = parsed("fn f() {}\n");
        let f = index_of_kind(&tree, "function_item", 0);
        let trees = std::cell::RefCell::new(table(tree));
        let read = trees.borrow();
        let reading = ReadSources::new(&read);
        let refused = change_trees(&trees).map(|_| ()).expect_err("a write while the trees are being read");
        assert!(refused.contains("being read"), "refused by name: {refused}");
        assert!(reading.renders_as_source((&coordinate(&read[&read.keys().next().copied().expect("a tree")], f)).into()), "the read saw no write");
        drop(reading);
        drop(read);
        let mut trees = change_trees(&trees).expect("a write once the read is over");
        let tree = trees.values_mut().next().expect("a tree");
        tree.write_trivia_side(f, TriviaSide::Leading, Vec::new()).expect("a side write");
        assert!(tree.replaces_ranges());
    }

    #[test]
    fn the_tree_table_answers_whether_a_coordinate_renders_through_its_template() {
        let (mut tree, _) = parsed("fn f() { a(); }\nfn g() {}\n");
        let f = coordinate(&tree, index_of_kind(&tree, "function_item", 0));
        let g = coordinate(&tree, index_of_kind(&tree, "function_item", 1));
        let block = coordinate(&tree, index_of_kind(&tree, "block", 1));
        tree.write_trivia_side(index_of_kind(&tree, "expression_statement", 0), TriviaSide::Leading, Vec::new()).expect("a side write");
        tree.write_trivia_side(block.index, TriviaSide::Inner, Vec::new()).expect("a side write");
        let trees = table(tree);
        let sources = ReadSources::new(&trees);
        assert!(sources.renders_as_source((&f).into()) && !sources.renders_through_template((&f).into()), "a leading side is a hole in its function's bytes");
        assert!(sources.renders_as_source((&g).into()), "the block is a hole in its function's bytes");
        assert!(sources.renders_through_template((&block).into()) && !sources.renders_as_source((&block).into()));
    }

    #[test]
    fn the_root_of_a_source_has_the_holes_of_the_sides_written_under_it_wherever_its_first_token_is() {
        for blank in ["", "\n", "  ", "\r\n"] {
            let (mut tree, _) = parsed(&format!("{blank}fn f() {{}}\n"));
            let f = index_of_kind(&tree, "function_item", 0);
            tree.write_trivia_side(f, TriviaSide::Leading, Vec::new()).expect("a side write");
            let root = tree.row_coordinate(NodeIndex::ROOT).expect("the root");
            let trees = table(tree);
            let sources = ReadSources::new(&trees);
            let holes = |at: &NodeCoordinate| sources.holes(at.into()).expect("the live trees").into_iter().map(|hole| (hole.range.start, hole.range.end)).collect::<Vec<_>>();
            let start = crate::types::narrow(blank.len());
            assert_eq!(holes(&root), [(start, start)], "{blank:?}");
            let within = NodeCoordinate { span: Span { start: root.span.start, end: root.span.end - 1 }, ..root };
            assert_eq!(holes(&within), [], "a coordinate over other bytes than its node's: {blank:?}");
        }
    }

    fn at(tree: TreeId, index: NodeIndex) -> NodeCoordinate {
        NodeCoordinate::new(tree, index, index + 1, Span { start: 0, end: 0 })
    }

    #[test]
    fn the_tree_table_hands_out_a_cursor_on_a_node_and_its_read_context() {
        let (tree, _) = parsed("fn f() {}\n");
        let id = tree.tree_id();
        let past = NodeIndex(crate::read::descendant_count(&tree.tree().root_node()));
        let trees = table(tree);
        let sources = ReadSources::new(&trees);
        let mut read = None;
        assert!(sources.read_node(&at(id, NodeIndex::ROOT), &mut |cursor, ctx| read = Some(format!("{}: {}", cursor.node().kind(), ctx.text(&cursor.node()).owned()))));
        assert_eq!(read.as_deref(), Some("source_file: fn f() {}\n"));
        assert!(!sources.read_node(&at(TreeId(id.0 + 1), NodeIndex::ROOT), &mut |_, _| {}), "no tree");
        assert!(!sources.read_node(&at(id, past), &mut |_, _| {}), "no node");
    }

    #[test]
    fn the_tree_table_notes_each_live_tree_a_lookup_hands_out_once() {
        let (first, _) = parsed("fn f() {}\n");
        let (second, _) = parsed("fn g() {}\n");
        let (a, b) = (first.tree_id(), second.tree_id());
        let trees = HashMap::from([(a, first), (b, second)]);
        let sources = ReadSources::new(&trees);
        assert!(!sources.read_node(&at(TreeId(a.0.max(b.0) + 1), NodeIndex::ROOT), &mut |_, _| {}));
        assert!(sources.read_node(&at(b, NodeIndex::ROOT), &mut |_, _| {}));
        assert!(sources.source_of((&at(a, NodeIndex::ROOT)).into()).is_some());
        assert!(sources.source_of((&at(b, NodeIndex::ROOT)).into()).is_some());
        assert_eq!(sources.read(), vec![b, a], "each once, in the order first read, and none that is not live");
    }

    #[test]
    fn a_value_with_no_read_reads_no_coordinate() {
        let (tree, _) = parsed("fn f() {}\n");
        let id = tree.tree_id();
        let trees = table(tree);
        let sources = ReadSources::new(&trees);
        assert!(sources.read_node(&at(id, NodeIndex::ROOT), &mut |cursor, ctx| assert!(<TestTrivia as crate::prepare::Prepare>::read_coordinate(cursor, ctx).is_none())));
    }
}
