//! `SpacingWriter` — a `RenderSink` that inserts render-time word-boundary
//! spacing and resolves whitespace sites against a grammar's
//! `WhitespaceTable`.
//!
//! Insert a space at any write seam where a word-class character would
//! collide with a word-class character. If two word-class characters from
//! different tokens were ever legally adjacent in output, the lexer would
//! have merged them into one token — so the insert is the definition of
//! tokenization, not a heuristic. Style spaces stay in template literals;
//! this writer supplies only lexically-required spaces at dynamic seams.
//!
//! Every other whitespace decision — a site's arm, a fixed seam, a
//! whitespace token, depth — arrives as a `RenderSink` method call, never as
//! a character in the text stream: `site` resolves an id through the
//! attached `WhitespaceTable`, `seam`/`token_seam` hold a payload that
//! coalesces to the widest of what a run of calls asks for, and
//! `indent`/`dedent` move the depth the next line is paid at. Literal text
//! is never part of this coalescing, even when it is itself whitespace.
//!
//! Wrap the destination ONCE at the root render call. Wrapping per
//! nesting level instead monomorphizes recursive render paths into an
//! infinitely growing wrapper type (E0275) — don't.
use crate::output::{GapFacts, Output};
use crate::layout_kinds::LayoutKinds;
use std::borrow::Cow;

mod depth;
mod splice;


/// Per-grammar word-character class. An ASCII table plus a fallback for
/// `char >= 0x80` (Unicode identifiers). A full regex engine is not needed
/// for a single-char class test.
pub struct WordMatcher {
    ascii: [bool; 128],
    unicode_fallback: fn(char) -> bool,
    /// Ordered character pairs at which two tokens of this grammar, written
    /// side by side, lex as a third token (rust's `('.', '=')`: `..` then
    /// `=>` lexes as `..=`). Codegen derives them from the grammar's parse
    /// table and keeps a pair only where a parse of the joined text does not
    /// rule it out. A writer spaces a pair only between two writes armed to
    /// join there (`JoinArm`).
    join_pairs: &'static [(u8, u8)],
}

impl WordMatcher {
    pub const fn new(ascii: [bool; 128], unicode_fallback: fn(char) -> bool) -> Self {
        Self {
            ascii,
            unicode_fallback,
            join_pairs: &[],
        }
    }

    #[must_use]
    pub const fn with_join_pairs(mut self, join_pairs: &'static [(u8, u8)]) -> Self {
        self.join_pairs = join_pairs;
        self
    }

    /// The default identifier class shared by the rust/typescript/python
    /// grammars: `[A-Za-z0-9_]` plus Unicode alphanumerics. Per-grammar
    /// tables derived from the Link-pinned `wordMatcher` can replace this
    /// via `WordMatcher::new` without touching call sites.
    #[must_use]
    pub fn default_ident() -> &'static WordMatcher {
        static DEFAULT: WordMatcher =
            WordMatcher::new(default_ascii_table(), char::is_alphanumeric);
        &DEFAULT
    }

    #[inline]
    #[must_use]
    pub fn is_word(&self, c: char) -> bool {
        if (c as u32) < 128 {
            self.ascii[c as usize]
        } else {
            (self.unicode_fallback)(c)
        }
    }

    #[inline]
    #[must_use]
    pub fn is_join_pair(&self, left: char, right: char) -> bool {
        if (left as u32) >= 128 || (right as u32) >= 128 {
            return false;
        }
        let (l, r) = (left as u8, right as u8);
        self.join_pairs.iter().any(|&(a, b)| a == l && b == r)
    }
}

const fn default_ascii_table() -> [bool; 128] {
    let mut t = [false; 128];
    let mut i = 0u8;
    while i < 128 {
        t[i as usize] = (i >= b'a' && i <= b'z')
            || (i >= b'A' && i <= b'Z')
            || (i >= b'0' && i <= b'9')
            || i == b'_';
        i += 1;
    }
    t
}

/// A seam mark's payload, ranked so two consecutive payloads coalesce to
/// the higher-ranked: a run of spaces, then no whitespace at all, then a
/// run by how many lines it breaks. Tight beats space (a declared "glue
/// here" is the specific intent; an undeclared space only says "no word
/// glued here"), and a line break beats both — whitespace that carries
/// line structure is never swallowed by a tight or space seam meeting it.
/// A blank line outranks a plain newline, and two blank lines outrank one,
/// so a separator asking for more survives meeting a kind edge that asks
/// for less. Depth marks (indent/dedent) rank above all of this and are
/// carried on `depth`/`indent_pending`, never through this scale.
pub type SeamRank = usize;

/// How firmly a mark holds its gap against the mark meeting it there. A
/// whitespace trivia entry beats everything: it replaces the gap's default,
/// save that a blank-line entry leaves a wider seam standing there, so the
/// gap takes the larger of the two.
/// A list slot's stored layout (`layout::SlotLayout`) beats every option
/// and yields only to a gap's own entry. A declared arm (a grammar row, or a
/// value set on the node) beats one the kind edge took from its edge token's
/// face (cascade), which beats the bare fallback; rank decides only between
/// marks of one strength. Depth marks stay above the whole scale.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Default)]
#[repr(u8)]
pub enum SeamStrength {
    #[default]
    Fallback = 0,
    Cascade = 1,
    Declared = 2,
    Slot = 3,
    Trivia = 4,
    /// A site's arm the caller's options object named. It weighs what
    /// `Declared` does.
    Named = 5,
}

impl SeamStrength {
    /// The strength whose discriminant is `code`.
    #[must_use]
    pub const fn from_code(code: u8) -> Option<Self> {
        match code {
            0 => Some(Self::Fallback),
            1 => Some(Self::Cascade),
            2 => Some(Self::Declared),
            3 => Some(Self::Slot),
            4 => Some(Self::Trivia),
            5 => Some(Self::Named),
            _ => None,
        }
    }

    /// The strength this one is compared at where two marks meet.
    #[must_use]
    pub const fn weight(self) -> Self {
        match self {
            Self::Named => Self::Declared,
            other => other,
        }
    }

    /// Whether the caller or the node asked for the mark's spelling.
    #[must_use]
    pub const fn is_explicit(self) -> bool {
        matches!(self, Self::Named | Self::Slot | Self::Trivia)
    }

    /// The heavier of two marks' strengths; this one on a tie.
    #[must_use]
    pub fn or_heavier(self, other: Self) -> Self {
        if other.weight() > self.weight() { other } else { self }
    }
}

/// The whitespace token that wrote a held seam. Either one survives the end
/// of a render.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SeamToken {
    /// A whitespace token (`RenderSink::seam` of one kind).
    Whitespace,
    /// Whitespace a lexed token's own pattern spells, inside the token's
    /// span (`RenderSink::lexeme_seam`). The root's gap at a render's flank
    /// replaces it only with a wider one.
    Lexeme,
}

/// The rank of a seam's text: empty 2, no break 1, otherwise 2 plus the number
/// of logical breaks (`\r\n` counts once).
#[must_use]
pub fn seam_rank(text: &[u8]) -> SeamRank {
    match crate::line_endings::logical_breaks(text) {
        0 if text.is_empty() => 2,
        0 => 1,
        breaks => 2 + breaks,
    }
}

/// An open node of a render (`RenderSink::open_frame`): the source node it
/// was read from, by what names it across the render, when it was, with the
/// kind it was read as where a coordinate says it, and the excess
/// indentation it began with, which it restores when it closes.
#[derive(Debug)]
struct Frame {
    origin: Option<Result<crate::types::NodeId, crate::types::TreeHandle>>,
    kind: Option<crate::types::KindId>,
    excess: i32,
    /// Where its first byte stands in the output, once it is written, for a
    /// render that asks where nodes land (`Placed::frames`).
    start: Option<usize>,
    /// Whether what it writes reaches the output.
    live: bool,
    /// The record it is the frame of (`RenderSink::name_frame`).
    named: Option<crate::types::NodeId>,
    /// The changed nodes that were being written over their base slices
    /// when it opened (`SpacingWriter::over`): a run of one of these lies
    /// around the frame, a run of one that began later in it.
    around: usize,
    /// Where what its template writes itself lies, for a changed node the
    /// base slice around it goes on through (`SpacingWriter::join_frame`).
    fills: Option<Fills>,
    /// How many runs were deferred before it opened
    /// (`SpacingWriter::run_ends`): none of those lies in it.
    runs: usize,
}

impl Frame {
    /// Whether the run `run`, being written, was deferred inside it; with
    /// none, what is written is no deferred run's.
    fn holds_run(&self, run: Option<usize>) -> bool {
        run.is_none_or(|run| run >= self.runs)
    }
}

/// Where the bytes a changed node's template writes lie in the output, beside
/// those copied from the base slice that goes on through the node, its outer
/// sides left out: each range from the first that is not blank to the end of
/// the last.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct Fills {
    /// Those of the values it holds and of its own tokens.
    own: Option<std::ops::Range<usize>>,
    /// Those of the entries the sides of what it holds have.
    sides: Option<std::ops::Range<usize>>,
    /// Whether one of its own had not reached the output when it was written.
    unknown: bool,
    /// The run deferred last when the node ended, a side's of the last value
    /// in it, whose end is then the node's (`SpacingWriter::run_ends`).
    run: Option<usize>,
}

impl Fills {
    /// A byte of them, an entry's where `side` says so, starts or ends at
    /// `at` of the output; nowhere, for one that does not reach it yet.
    fn reach(&mut self, at: Option<usize>, side: bool) {
        let Some(at) = at else {
            self.unknown |= !side;
            return;
        };
        let bytes = if side { &mut self.sides } else { &mut self.own };
        *bytes = Some(bytes.take().map_or(at..at, |bytes| bytes.start.min(at)..bytes.end.max(at)));
    }
}

/// A list the writer is inside.
struct OpenList {
    /// The levels of the list's last gap. A comment whose line break lands at
    /// these levels stands in that gap, not inside an item.
    gap_levels: usize,
    /// Whether one of its own gaps broke, for a list that asks in a render
    /// that lays nothing out.
    broken: Option<bool>,
}

/// Streaming writer inserting lexically-required spaces at write seams.
/// See the module doc. Every whitespace decision reaches the writer as a
/// `RenderSink` call, never as a character in the text stream.
///
/// a seam following `"fn "` has `last = ' '` (not word-class) → no insert.
/// It writes bytes, as rendered, into its output.
pub struct SpacingWriter<'a, O: Output + ?Sized = Vec<u8>> {
    /// The open lists the writer follows, innermost last: every list when
    /// the output lays lists out, else the ones from the first that asks
    /// whether it broke. Empty unless there is one.
    open_lists: Vec<OpenList>,
    /// Whether the next gap is one of the innermost watched list's own.
    own_gap: bool,
    inner: &'a mut O,
    last: Option<char>,
    /// How many line breaks in a row end the written text. Each counts
    /// toward the next gap's own (`flush_seam`).
    line_breaks: u8,
    word: &'a WordMatcher,
    table: Option<&'a crate::render::WhitespaceTable>,
    indent: &'a str,
    depth: depth::Depth,
    /// The levels the current output line's indentation was paid at: what a
    /// re-indented slice's continuation lines take.
    line_depth: usize,
    indent_pending: bool,
    seam: Option<SeamRank>,
    seam_strength: SeamStrength,
    /// Whether any mark that met at the held seam was asked for
    /// (`SeamStrength::is_explicit`).
    seam_explicit: bool,
    seam_set: LayoutKinds,
    seam_pick: LayoutKinds,
    seam_token: Option<SeamToken>,
    seam_is_flank: bool,
    seam_is_root: bool,
    /// The blank space at the two ends of the file whose root is written over
    /// its base slice, which the root's edges write as it is (`root_edge`).
    flanks: [Option<&'a [u8]>; 2],
    /// The one the root's held edge is written as.
    root_flank: Option<&'a [u8]>,
    seam_template: bool,
    /// Whether the held seam is a join between trivia entries, or between
    /// an entry and its owner (`RenderSink::trivia_join`): it holds its gap
    /// at trivia strength, but verbatim text refuses it as it refuses a
    /// template's seam (`Glued::refuses`).
    seam_is_join: bool,
    leaf_leading: Option<LayoutKinds>,
    flushed_template: Option<LayoutKinds>,
    sources: Option<&'a dyn crate::render::SourceTable>,
    options: Option<&'a crate::options::ResolvedOptions>,
    /// The render's newline (`with_options`): the spelling a token's bytes
    /// already take where they reach the output as layout would.
    newline: &'a str,
    deferring: Option<Vec<u8>>,
    /// The bytes of a source the writer copied into the output as they are,
    /// while a render asks for them (`with_copies`); none once one could not
    /// be placed, the output still arranging what it took.
    copies: Option<Placed>,
    /// The values whose templates run, innermost last, while a render asks
    /// for where they land.
    items: Vec<OpenItem>,
    /// Whether an open value waits for its first byte (`OpenItem::start`).
    marks: bool,
    /// How many changed nodes are being written over their base slices,
    /// while a render asks for where values and records land.
    over: usize,
    /// The sides whose entries are being written, while a render asks for
    /// where values and changed nodes land: a first or last byte that is a
    /// side's does not say whose value it lies in.
    sides: usize,
    /// Whether an open frame waits for its first byte (`Frame::start`).
    frame_marks: bool,
    /// How many of the open frames are of a changed node the base slice
    /// around it goes on through (`Frame::fills`).
    joined: usize,
    /// Where the last byte that is not blank ends in the output, written
    /// while a value or a changed node was followed, and whether it is a
    /// side's, and how many of the open frames, from the outermost, it lies
    /// in (`Frame::around`); none for one that did not reach the output.
    last_own: Option<(usize, bool, usize)>,
    /// While a trailing run defers, the records written into its buffer as
    /// entries (`DeferredRun::entries`).
    deferring_entries: Vec<WrittenNode>,
    /// The copies written into its buffer (`DeferredRun::copies`), while a
    /// render asks for where they land.
    deferring_copies: Vec<Copied>,
    /// Where each run deferred so far ends in the output, once it is written
    /// there, while a render asks for where changed nodes land.
    run_ends: Vec<Option<usize>>,
    /// The run being written to the output (`run_ends`).
    writing_run: Option<usize>,
    /// The nodes of `Placed::frames` that end where a run does, each with
    /// that run: one still deferred when the node ended.
    ends_with: Vec<(usize, usize)>,
    /// Whether the text being written is a run of a base slice's bytes,
    /// which may start before an open value does.
    in_run: bool,
    /// The bytes a run is about to write as they stand in its source: where
    /// they stand there, and the address and length of the text to write.
    copying: Option<(usize, usize, usize)>,
    /// While a trailing run defers, the ranges of its buffer that hold a
    /// token's bytes the output must take as they are (`DeferredRun::exact`).
    deferring_exact: Vec<std::ops::Range<usize>>,
    swallow_cr: bool,
    deferred: Vec<DeferredRun<'a>>,
    line_end_held: Option<crate::render::LineHold>,
    leaf_trailing: Option<LayoutKinds>,
    leaf_lexed: bool,
    /// Whether the next text is a leaf's own (`leaf_kind`), which ends the
    /// leaf even when it is empty. The edges a list gives its next item
    /// (`leaf_edges`) hold until the item's first text.
    leaf_open: bool,
    indent_lazy: bool,
    trailing_accepts: LayoutKinds,
    /// Whether the render is a document: its root is a node of the
    /// grammar's root kind (`with_document`).
    document: bool,
    /// The open nodes (`open_frame`).
    frames: Vec<Frame>,
    /// The levels the trivia's depth members add to the template's depth
    /// (`layout_depth`); negative where a line sits below it.
    excess: i32,
    /// Whether the last text was verbatim (`RenderSink::verbatim`), and how
    /// the source spells its after side: until the next text, the seams that
    /// side refuses write nothing (`Glued::refuses`).
    glued: Option<Glued>,
    /// While a trailing run defers (`defer_trailing`), whether its first text
    /// was verbatim; `None` until it writes any.
    glued_open: Option<bool>,
    /// Whether the next text meets the text before it as the source had
    /// them, with no word-collision space, because one of the two is
    /// verbatim; the next non-empty `write_text` takes it.
    tight: bool,
    /// The join arms given for the next write (`join_arm`), combined.
    join_pending: crate::render::JoinArm,
    /// The join arms of the write in progress, which `write_text` tests.
    join_at: crate::render::JoinArm,
    /// The last characters after which the last token written joins what
    /// follows it (`JoinArm::next`).
    joins_next: crate::render::TokenEnds,
    /// The in-line run after the last verbatim text, written ahead of the
    /// next text unless that text breaks the line. It is layout: its breaks
    /// are spelled `\n` as it enters. One that borrows its bytes is a gap of
    /// a base slice as it stands in the source (`Run::gap`).
    tail: Option<Cow<'a, [u8]>>,
    /// While a trailing run defers, the length of the in-line run its
    /// opening verbatim text carries before it.
    open_before: usize,
    /// The edge chain of the coordinate whose boundary is being placed
    /// (`RenderSink::boundary`), kept to reuse its allocation.
    edge_levels: Vec<crate::render::EdgeLevel>,
    /// The indentation a line the writer breaks inside a range it fills
    /// takes (`indent_fill`), and the levels open when that began, past which
    /// each level a template opens inside it indents.
    fill_indent: Option<(Vec<u8>, usize)>,
    /// The free-text leaves whose built text is checked (`with_leaf_probe`).
    probe: Option<LeafProbe<'a>>,
    /// The kind of the leaf whose text comes next, while a probe is attached.
    probe_kind: Option<crate::types::KindId>,
    /// The first probed leaf whose text held a refused character, or the
    /// first refused content arm.
    probe_hit: Option<ProbeHit<'a>>,
    /// Whether each kind entered while a probe is attached pauses it.
    probe_frames: Vec<bool>,
    /// How many entered kinds pause the probe.
    probe_paused: usize,
}

/// The content a render checks: the free-text leaves whose text, built or
/// read from source, may not hold `excluded`, and the content arms those
/// characters open, which the render refuses or, when admitted, leaves to
/// check themselves. The probe pauses inside a `nested` composite of its own
/// kind, whose content checks itself.
#[derive(Debug, Clone, Copy)]
pub struct LeafProbe<'a> {
    pub leaves: &'a [crate::delimiters::ContentKind],
    pub excluded: &'a [(u32, u32)],
    pub nested: crate::types::KindId,
    pub arms: &'a [crate::delimiters::ContentKind],
    pub refuses_arms: bool,
}

/// What a probe found: a leaf's text holding a refused character, or a
/// refused content arm.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProbeHit<'a> {
    Text(&'a crate::delimiters::ContentKind, char),
    Arm(&'a crate::delimiters::ContentKind),
}

enum ProbeStep<'a> {
    Pause,
    Hit(ProbeHit<'a>),
    Leaf(&'a crate::delimiters::ContentKind),
    Walk,
}

impl<'a> LeafProbe<'a> {
    fn refused_char(&self, text: &[u8]) -> Option<char> {
        crate::utf8::chars(text).find(|char| self.excluded.iter().any(|&(lo, hi)| (lo..=hi).contains(&u32::from(*char))))
    }

    fn step(&self, kind: crate::types::KindId) -> ProbeStep<'a> {
        if kind == self.nested {
            return ProbeStep::Pause;
        }
        if let Some(arm) = self.arms.iter().find(|arm| arm.kind == kind) {
            return if self.refuses_arms { ProbeStep::Hit(ProbeHit::Arm(arm)) } else { ProbeStep::Pause };
        }
        self.leaves.iter().find(|leaf| leaf.kind == kind).map_or(ProbeStep::Walk, ProbeStep::Leaf)
    }
}

/// A trailing run rendered ahead of where it is written: its text, and the
/// seam its last entry left (its after edge) with the strength that seam
/// holds and whether it is a line-terminated entry's break.
/// How the source spells a side of verbatim text (`RenderSink::verbatim`):
/// in-line, its run touching what is beside it or holding no line break,
/// or with a line break or the file's edge between. `Replaced` is a side of
/// a range of a node's bytes that is filled anew (`Run`): in-line too, but
/// what fills it is other text than the source has there, so a space two
/// tokens need between them is still written.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Glued {
    InLine,
    Breaking,
    Replaced,
}

impl Glued {
    fn of(run: Option<&[u8]>) -> Self {
        if run.is_some() {
            Self::InLine
        } else {
            Self::Breaking
        }
    }

    /// Whether a seam, breaking the line when `breaks`, is refused on this
    /// side: any but a whitespace entry's (`entry`), on a side spelled
    /// in-line, and one that keeps the line on a side that breaks.
    fn refuses(self, entry: bool, breaks: bool) -> bool {
        !entry && (self != Self::Breaking || !breaks)
    }
}

/// What a held seam writes: the kinds valid at its gap and the one kind it
/// resolved to.
#[derive(Clone, Copy, Default)]
struct Payload {
    set: LayoutKinds,
    pick: LayoutKinds,
}

struct DeferredRun<'a> {
    text: Vec<u8>,
    /// The seam the run ends with, and whether it is a whitespace entry's
    /// (`holds_entry`), which the run's seating holds again as one. A run
    /// holds a side's entries up to its first line break, so a break it
    /// ends with is the one a line comment leaves, never an entry's.
    end: Option<(SeamStrength, Payload, bool)>,
    line_end: Option<crate::render::LineHold>,
    /// Whether the run opens with verbatim text, and how the verbatim text
    /// it ends with spells its after side (`RenderSink::verbatim`).
    glued: (bool, Option<Glued>),
    /// The length of the in-line run the run's opening verbatim text
    /// carries before it, dropped where the run lands at a line start.
    open_before: usize,
    /// The in-line run after the run's closing verbatim text.
    tail: Option<Cow<'a, [u8]>>,
    /// The ranges of `text` that hold a token's bytes, each reaching the
    /// output as it is (`Write::Spans`): kept only where the output spells
    /// layout otherwise than a token's bytes may be spelled.
    exact: Vec<std::ops::Range<usize>>,
    /// The records written as entries into `text`, each with the bytes of it
    /// that are its own.
    entries: Vec<WrittenNode>,
    /// The bytes copied from a source as they are, each where it stands in
    /// `text`.
    copies: Vec<Copied>,
    /// Its place in `SpacingWriter::run_ends`, while the writer records
    /// copies.
    place: Option<usize>,
}

/// How a write reaches the output (`SpacingWriter::write_as`): layout, its
/// line breaks spelled `\n`; a resolved gap; the bytes of a token or a
/// comment, as they are (`Output::exact`); or layout holding a token's bytes
/// at the given ranges of the write, which starts at the given offset of
/// what they count from. However a text is written, a line ends in it at a
/// `\n`, the last byte of a break spelled either way: a `\r` alone, which
/// only a token's bytes hold, ends none.
#[derive(Clone, Copy)]
enum Write<'r> {
    Layout,
    Gap(GapFacts),
    Exact,
    Spans(&'r [std::ops::Range<usize>], usize),
}

impl<'r> Write<'r> {
    /// How the writer writes a text it took with the ranges `exact`
    /// (`line_endings::Taken`).
    fn of(exact: Option<&'r [std::ops::Range<usize>]>) -> Self {
        exact.map_or(Self::Exact, |exact| Self::Spans(exact, 0))
    }
}

/// Whether `s` starts with a line break.
fn starts_with_break(s: &[u8]) -> bool {
    s.starts_with(b"\n") || s.starts_with(b"\r\n")
}

/// The writer's spacing state, set aside while a deferred run renders on its
/// own and put back after.
struct HeldContext<'a> {
    last: Option<char>,
    join_pending: crate::render::JoinArm,
    joins_next: crate::render::TokenEnds,
    line_breaks: u8,
    indent_pending: bool,
    indent_armed: bool,
    seam: Option<SeamRank>,
    seam_strength: SeamStrength,
    seam_explicit: bool,
    seam_set: LayoutKinds,
    seam_pick: LayoutKinds,
    seam_token: Option<SeamToken>,
    seam_is_flank: bool,
    seam_is_root: bool,
    seam_template: bool,
    seam_is_join: bool,
    line_end_held: Option<crate::render::LineHold>,
    tail: Option<Cow<'a, [u8]>>,
}

/// How a slice moves a node's lines (`SpacingWriter::shift_of`): a line
/// that starts with `base`, the source indentation of the node's first line,
/// takes `target` in its place.
struct Shift {
    base: Vec<u8>,
    target: Vec<u8>,
}

/// The spaces and tabs `text` starts with.
fn indent_run(text: &[u8]) -> &[u8] {
    &text[..text.iter().take_while(|&&byte| byte == b' ' || byte == b'\t').count()]
}

/// Where the line of `text` that starts at `at` ends: its `\n`, or `end`.
fn line_end(text: &[u8], at: usize, end: usize) -> usize {
    text[at..end].iter().position(|&byte| byte == b'\n').map_or(end, |found| at + found)
}

impl Shift {
    /// The bytes of `range` of a node over `span` of `source` with its lines
    /// moved: each line after the node's first that holds text, starts with
    /// `base` and does not start inside a token (`inside`, the source
    /// offsets of such lines) takes `target` for `base`. A line's text is
    /// judged whole, though `range` holds only part of it.
    fn moved(&self, source: &[u8], span: crate::types::Span, range: std::ops::Range<usize>, inside: &[u32]) -> Vec<u8> {
        let mut out = Vec::with_capacity(range.len());
        self.move_into(source, span, range, inside, &mut out, |out, part| out.extend_from_slice(&source[part]));
        out
    }

    /// `moved` into `out`, each run of the source's bytes it keeps handed to
    /// `copy`, which appends it.
    fn move_into(&self, source: &[u8], span: crate::types::Span, range: std::ops::Range<usize>, inside: &[u32], out: &mut Vec<u8>, mut copy: impl FnMut(&mut Vec<u8>, std::ops::Range<usize>)) {
        let end = span.range().end;
        let mut at = range.start;
        while at < range.end {
            let stop = (line_end(source, at, range.end) + 1).min(range.end);
            let starts_line = at > span.range().start && source[at - 1] == b'\n';
            let line = &source[at..line_end(source, at, end)];
            let moved = starts_line && !crate::utf8::trim(line).is_empty() && line.starts_with(&self.base) && inside.binary_search(&crate::types::narrow(at)).is_err();
            if moved && stop >= at + self.base.len() {
                out.extend_from_slice(&self.target);
                copy(out, at + self.base.len()..stop);
            } else {
                copy(out, at..stop);
            }
            at = stop;
        }
    }

    /// The indentation of the source line that holds `at`, moved as a line
    /// starting with `base` is.
    fn line_indent(shift: Option<&Self>, source: &[u8], at: usize) -> Vec<u8> {
        let line_start = source[..at].iter().rposition(|&byte| byte == b'\n').map_or(0, |found| found + 1);
        let indent = indent_run(&source[line_start..]);
        match shift {
            Some(shift) if indent.starts_with(&shift.base) => [shift.target.as_slice(), &indent[shift.base.len()..]].concat(),
            _ => indent.to_vec(),
        }
    }
}

/// Appends `range` of `source`, bytes of a node over `span`, to `out`, moved
/// as `shift` moves its lines (`Shift::moved`, `lines.0` the line starts
/// inside its tokens), each line break outside a token spelled `\n` and each
/// inside one (`lines.1`) as it is, the range in `out` of each of these that
/// holds a `\n` pushed to `exact` (`line_endings::layout_spelled_lf`).
fn split_into(source: &[u8], span: crate::types::Span, range: std::ops::Range<usize>, shift: Option<&Shift>, lines: (&[u32], &[u32]), out: &mut Vec<u8>, exact: &mut Vec<std::ops::Range<usize>>) {
    let (inside, breaks) = lines;
    let copy = |out: &mut Vec<u8>, part: std::ops::Range<usize>| crate::line_endings::layout_spelled_lf(&source[part.clone()], part.start, breaks, out, exact);
    if let Some(shift) = shift {
        shift.move_into(source, span, range, inside, out, copy);
    } else {
        let mut copy = copy;
        copy(out, range);
    }
}

/// A value a holder's template wrote anew: the item `item` of the slot
/// `slot` of the node `holder`, and the bytes of the output that are its
/// own, between its outer sides.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WrittenValue {
    pub holder: crate::types::NodeId,
    pub slot: Box<str>,
    pub item: crate::types::ItemIndex,
    pub out: std::ops::Range<usize>,
}

/// A record written through a frame of its own: the record, and the bytes
/// of the output that are its own, from the first that is not blank to the
/// end of the last, between its outer sides.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WrittenNode {
    pub node: crate::types::NodeId,
    pub out: std::ops::Range<usize>,
}

/// What a render that asks for it leaves beside its output
/// (`SpacingWriter::with_copies`): the bytes copied from a source as they
/// are, in the order written, the values of changed holders written anew,
/// and each record written through a frame of its own
/// (`RenderSink::name_frame`), a changed one over its base slice or a built
/// one from its slots, when its frame closes.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Placed {
    pub copies: Vec<Copied>,
    pub values: Vec<WrittenValue>,
    pub frames: Vec<WrittenNode>,
    /// Where the last token or entry ends: after it the output holds no more
    /// than the blank space a file ends in.
    pub end: usize,
    /// Whether the print wrote a line break inside a token whose bytes it
    /// copied from no source: the facts of those bytes are nowhere kept.
    pub token_breaks: bool,
    /// Whether the print wrote bytes of a source that none of `copies` holds
    /// as they stood together there: a slice whose lines moved or whose line
    /// breaks are spelled anew, one held back in a trailing run, or an
    /// `ERROR`'s text. Without any, each node written as it was lies in one
    /// copy, save for the blanks it starts or ends with beside what was
    /// written anew, which the print may have left out as layout.
    pub uncopied: bool,
    /// Whether the print wrote a record through a frame of its own that
    /// `frames` has no place for: one of no bytes, or one that started or
    /// ended where the writer can't tell. An output of no bytes leaves none,
    /// and a record whose bytes went out with those of the base slice around
    /// it was not written.
    pub unplaced: bool,
}

impl Placed {
    /// Adds `copy`, written last: to the copy before it, where it follows
    /// that in the source and in the output.
    fn copy(&mut self, copy: Copied) {
        match self.copies.last_mut().filter(|last| last.from + last.len == copy.from && last.out + last.len == copy.out) {
            Some(last) => last.len += copy.len,
            None => self.copies.push(copy),
        }
    }
}

/// Copies of a print in the order of their source addresses, no two of which
/// share a source byte: each such byte went to one place of the output.
#[derive(Debug, Clone, Default)]
pub struct Pieces(Vec<Copied>);

impl Pieces {
    /// Those of `copies` that share no source byte with another, and the
    /// others in the order they stand in the output: bytes written to two
    /// places, as those of a node that stands twice, do not say which place
    /// is whose.
    #[must_use]
    pub fn of(mut copies: Vec<Copied>) -> (Self, Vec<Copied>) {
        copies.sort_unstable_by_key(|copy| (copy.from, copy.len));
        let mut reached = 0;
        let mut shares = Vec::with_capacity(copies.len());
        for (at, copy) in copies.iter().enumerate() {
            let end = copy.from + copy.len;
            shares.push(copy.from < reached || copies.get(at + 1).is_some_and(|next| next.from < end));
            reached = reached.max(end);
        }
        let mut shares = shares.into_iter();
        let (mut shared, alone): (Vec<_>, Vec<_>) = copies.into_iter().partition(|_| shares.next().unwrap_or(false));
        shared.sort_unstable_by_key(|copy| copy.out);
        (Self(alone), shared)
    }

    /// The copy that holds the source byte at `at`: the one that starts last
    /// at or before it, when it reaches that far.
    fn holding(&self, at: usize) -> Option<&Copied> {
        let after = self.0.partition_point(|copy| copy.from <= at);
        self.0[..after].last().filter(|copy| at < copy.from + copy.len)
    }

    /// The copy that holds the `len` source bytes at `from`, all of which
    /// moved by its displacement; for no bytes, the one that holds the byte
    /// there or else the one before it. None for bytes no copy holds whole.
    #[must_use]
    pub fn piece(&self, from: usize, len: usize) -> Option<&Copied> {
        let Some(more) = len.checked_sub(1) else { return self.holding(from).or_else(|| self.holding(from.checked_sub(1)?)) };
        let last = from.checked_add(more)?;
        self.holding(from).filter(|copy| last < copy.from + copy.len)
    }
}

impl Copied {
    /// What of it comes after its first `before` bytes.
    fn after(&self, before: usize) -> Self {
        Self { from: self.from + before, out: self.out + before, len: self.len - before }
    }

    /// The part of it that lies in the bytes `out` of the output, which it
    /// reaches into.
    #[must_use]
    pub fn within(&self, out: &std::ops::Range<usize>) -> Self {
        let start = self.out.max(out.start);
        Self { from: self.from + (start - self.out), out: start, len: (self.out + self.len).min(out.end) - start }
    }
}

/// A value of a holder's slot while its template runs (`WrittenValue`).
struct OpenItem {
    holder: crate::types::NodeId,
    slot: Box<str>,
    item: crate::types::ItemIndex,
    /// The frames open in it that are its own.
    frames: usize,
    /// Whether the entries of one of its outer sides are being written.
    in_side: bool,
    /// Whether what it writes reaches the output.
    live: bool,
    /// Whether it is a changed node, written over a base slice of its own:
    /// its bytes are those of the slice around what fills it, so no write
    /// tells where it starts.
    spliced: bool,
    /// Where its first byte stands, once it is written.
    start: Option<usize>,
    /// Where the last byte written for it so far ends, and whether that
    /// byte is a side's (`SpacingWriter::sides`).
    end: Option<usize>,
    ends_in_side: bool,
    /// The changed nodes that were being written over their base slices
    /// when its template began (`SpacingWriter::over`): a run of one that
    /// began later lies in the value, a run of one of these around it.
    around: usize,
}

/// Bytes of a source the writer copied into the output as they are: the
/// address of the first in its source, where they start in the output, and
/// how many they are.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Copied {
    pub from: usize,
    pub out: usize,
    pub len: usize,
}

/// The bytes of a node, over `span` of `source`, as a writer copies them
/// around the ranges it fills in place of theirs: `at` is where the copy
/// stands, and `end` where it ends. Its lines move as a whole slice's do
/// (`shift`), and `split`, `inside` and `breaks` spell its line breaks as one
/// does (`SpacingWriter::copied`).
struct Run<'t> {
    source: &'t [u8],
    span: crate::types::Span,
    at: usize,
    end: usize,
    shift: Option<Shift>,
    split: bool,
    inside: Vec<u32>,
    breaks: Vec<u32>,
    kind: Option<crate::types::KindId>,
    /// Whether the seams before its first bytes are placed.
    opened: bool,
    /// What the range filled last was filled with, until bytes follow it.
    filled: Option<crate::layout::ReplacedPart>,
    /// The gap the copy stopped at, before the range that is filled next, and
    /// whether no token stands between it and the range filled before it.
    gap: Option<(Cow<'t, [u8]>, bool)>,
}

impl<'t> Run<'t> {
    /// `gap`, the blank bytes at `at` of the source as the run writes them,
    /// as layout: borrowed where they are the source's as they stand there.
    fn gap_text(&self, at: usize, gap: &[u8]) -> Cow<'t, [u8]> {
        if self.split || self.shift.is_some() || gap.contains(&b'\r') {
            return Cow::Owned(crate::line_endings::to_internal(gap).into_owned());
        }
        Cow::Borrowed(&self.source[at..at + gap.len()])
    }

    /// Where a range that starts or ends at `at` meets the run: before the
    /// line break `at` lies inside of.
    fn edge(&self, at: u32) -> usize {
        crate::line_endings::break_start(self.source, at as usize)
    }

    /// The bytes from where the copy stands up to `until`, where it stands
    /// from then on, as they are written, with the ranges of them that hold a
    /// token's line breaks when they split.
    fn text(&mut self, until: usize) -> (Vec<u8>, Vec<std::ops::Range<usize>>) {
        let range = std::mem::replace(&mut self.at, until)..until;
        let mut out = Vec::with_capacity(range.len());
        let mut exact = Vec::new();
        if self.split {
            split_into(self.source, self.span, range, self.shift.as_ref(), (&self.inside, &self.breaks), &mut out, &mut exact);
        } else {
            match &self.shift {
                Some(shift) => shift.move_into(self.source, self.span, range, &self.inside, &mut out, |out, part| out.extend_from_slice(&self.source[part])),
                None => out.extend_from_slice(&self.source[range]),
            }
        }
        (out, exact)
    }

    /// What announces `text`, the run's bytes from `at` of its source, as a
    /// copy of them (`SpacingWriter::copying`): none for a run whose breaks
    /// are spelled anew, or whose lines move so that it writes other bytes.
    /// One that starts no line writes the source's wherever it lands.
    fn copies_from(&self, at: usize, text: &[u8]) -> Option<(usize, usize, usize)> {
        let source = self.source.get(at..).filter(|source| !self.split && !text.is_empty() && (self.shift.is_none() || source.starts_with(text)))?;
        Some((source.as_ptr() as usize, text.as_ptr() as usize, text.len()))
    }

    /// The range filled last ends at `end`, filled with `part`.
    fn fill(&mut self, part: crate::layout::ReplacedPart, end: u32) {
        self.filled = Some(part);
        self.at = self.at.max(self.edge(end));
    }
}

/// Whether `byte` is a space, a tab or part of a line break.
fn is_blank(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t' | b'\n' | b'\r')
}

/// How a run of a slice reaches the output: split along its tokens, the
/// ranges `exact` of its bytes, which start at `from` of them, taking theirs
/// as they are (`Write::Spans`), or whole (`Write::Exact`).
fn run_write(split: bool, exact: &[std::ops::Range<usize>], from: usize) -> Write<'_> {
    if split {
        Write::Spans(exact, from)
    } else {
        Write::Exact
    }
}

impl<'a, O: Output + ?Sized> SpacingWriter<'a, O> {
    /// Writes `text`, a string, the bytes of one or a `utf8::Text`, as any
    /// sink does (`RenderSink::text_bytes`).
    ///
    /// # Errors
    ///
    /// What writing the text refuses.
    pub fn text(&mut self, text: impl AsRef<[u8]>) -> crate::render::RenderResult {
        crate::render::RenderSink::text_bytes(self, text.as_ref())
    }

    pub fn new(inner: &'a mut O, word: &'a WordMatcher) -> Self {
        Self {
            inner,
            last: None,
            line_breaks: 0,
            word,
            table: None,
            indent: "",
            depth: depth::Depth::default(),
            line_depth: 0,
            indent_pending: false,
            seam: None,
            seam_strength: SeamStrength::Fallback,
            seam_explicit: false,
            seam_set: LayoutKinds::NONE,
            seam_pick: LayoutKinds::NONE,
            seam_token: None,
            seam_is_flank: false,
            seam_is_root: false,
            flanks: [None; 2],
            root_flank: None,
            seam_template: false,
            seam_is_join: false,
            leaf_leading: None,
            flushed_template: None,
            sources: None,
            options: None,
            newline: "\n",
            deferring: None,
            copies: None,
            items: Vec::new(),
            marks: false,
            over: 0,
            sides: 0,
            frame_marks: false,
            joined: 0,
            last_own: None,
            deferring_entries: Vec::new(),
            deferring_copies: Vec::new(),
            run_ends: Vec::new(),
            writing_run: None,
            ends_with: Vec::new(),
            in_run: false,
            copying: None,
            deferring_exact: Vec::new(),
            swallow_cr: false,
            deferred: Vec::new(),
            line_end_held: None,
            leaf_trailing: None,
            open_lists: Vec::new(),
            own_gap: false,
            leaf_lexed: false,
            leaf_open: false,
            indent_lazy: false,
            trailing_accepts: LayoutKinds::ALL,
            document: false,
            frames: Vec::new(),
            fill_indent: None,
            excess: 0,
            glued: None,
            glued_open: None,
            tight: false,
            join_pending: crate::render::JoinArm::NONE,
            join_at: crate::render::JoinArm::NONE,
            joins_next: crate::render::TokenEnds::NONE,
            tail: None,
            open_before: 0,
            edge_levels: Vec::new(),
            probe: None,
            probe_kind: None,
            probe_hit: None,
            probe_frames: Vec::new(),
            probe_paused: 0,
        }
    }

    /// Check the built text of the probe's leaves as it is written.
    #[must_use]
    pub fn with_leaf_probe(mut self, probe: LeafProbe<'a>) -> Self {
        self.probe = Some(probe);
        self
    }

    /// What the probe found first, if anything.
    #[must_use]
    pub fn leaf_probe_hit(&self) -> Option<ProbeHit<'a>> {
        self.probe_hit
    }

    fn probe_text(&mut self, text: &[u8]) {
        let (Some(probe), Some(kind)) = (self.probe, self.probe_kind.take()) else { return };
        if self.probe_hit.is_some() || self.probe_paused > 0 {
            return;
        }
        self.probe_hit = match probe.step(kind) {
            ProbeStep::Hit(found) => Some(found),
            ProbeStep::Leaf(leaf) => probe.refused_char(text).map(|char| ProbeHit::Text(leaf, char)),
            ProbeStep::Pause | ProbeStep::Walk => None,
        };
    }

    fn probe_slice(&mut self, coord: crate::slot::NodeIdOrCoordinate<'_>) {
        let (Some(probe), Some(sources)) = (self.probe, self.sources) else { return };
        if self.probe_hit.is_some() || self.probe_paused > 0 {
            return;
        }
        let mut hit = None;
        sources.for_each_descendant(coord, &mut |kind, text| {
            if hit.is_some() {
                return false;
            }
            match probe.step(kind) {
                ProbeStep::Pause => false,
                ProbeStep::Hit(found) => {
                    hit = Some(found);
                    false
                }
                ProbeStep::Leaf(leaf) => {
                    hit = probe.refused_char(text).map(|char| ProbeHit::Text(leaf, char));
                    false
                }
                ProbeStep::Walk => true,
            }
        });
        self.probe_hit = hit;
    }

    /// Marks the render as a document, whose end no held line break
    /// outlasts (`finish`).
    #[must_use]
    pub fn with_document(mut self, document: bool) -> Self {
        self.document = document;
        self
    }

    /// The resolved options [`crate::render::RenderSink::site_at`] and
    /// [`crate::render::RenderSink::edge`] read. A render that writes option
    /// sites must attach them; a writer with none attached is a debug-mode
    /// bug, like a missing whitespace table.
    #[must_use]
    pub fn with_options(mut self, options: &'a crate::options::ResolvedOptions) -> Self {
        self.options = Some(options);
        self.newline = &options.newline;
        self
    }

    /// The text written once per depth level after every newline. It holds
    /// no line break, so a line's indentation is that many copies of it and
    /// tallies as that many of its tally (`pay_indent`).
    #[must_use]
    pub fn with_indent(mut self, indent: &'a str) -> Self {
        debug_assert!(!indent.contains(['\n', '\r']), "an indentation unit holds no line break: {indent:?}");
        self.indent = indent;
        self
    }

    /// The grammar's whitespace vocabulary for [`crate::render::RenderSink::site`].
    /// A render that resolves sites must attach one; a writer with none
    /// attached is a debug-mode bug, not a supported no-table mode.
    /// The live trees this render may slice. A writer with none refuses every
    /// coordinate rather than writing nothing in its place.
    #[must_use]
    pub fn with_sources(mut self, sources: &'a dyn crate::render::SourceTable) -> Self {
        self.sources = Some(sources);
        self
    }

    /// Has the writer record the bytes it copies from a source as they are
    /// (`take_copies`).
    #[must_use]
    pub fn with_copies(mut self) -> Self {
        self.copies = Some(Placed::default());
        self
    }

    /// The bytes copied from a source as they are and the values written
    /// anew, each where it lies in the output; none for a writer that was
    /// not asked, or whose output could not tell where one landed.
    pub fn take_copies(&mut self) -> Option<Placed> {
        let mut placed = self.copies.take()?;
        for (node, run) in std::mem::take(&mut self.ends_with) {
            let out = &mut placed.frames[node].out;
            out.end = self.run_ends[run].unwrap_or(out.start);
        }
        let written = placed.frames.len();
        placed.frames.retain(|node| node.out.start < node.out.end);
        placed.unplaced |= placed.frames.len() < written;
        placed.unplaced &= self.inner.written() != Some(0);
        Some(placed)
    }

    /// The template of the item `item` of the slot `slot` of `holder` runs
    /// until `item_end`: the frame it opens first, past its outer sides, is
    /// the value's. Answers whether the writer follows it.
    pub(crate) fn item_begin(&mut self, holder: crate::slot::NodeIdOrCoordinate<'_>, slot: &str, item: crate::types::ItemIndex) -> bool {
        let (Some(_), Ok(holder)) = (&self.copies, holder.key()) else { return false };
        self.items.push(OpenItem { holder, slot: slot.into(), item, frames: 0, in_side: false, live: false, spliced: false, start: None, end: None, ends_in_side: false, around: self.over });
        true
    }

    /// The template `item_begin` announced has run.
    pub(crate) fn item_end(&mut self, followed: bool) {
        if followed {
            self.items.pop();
        }
    }

    /// Whether what the value whose frame opened last, or closes next,
    /// writes reaches the output; a sink that drops or copies in its place
    /// says no, and the value is then not recorded.
    pub(crate) fn item_live(&mut self, live: bool) {
        if let Some(frame) = self.frames.last_mut().filter(|_| !live) {
            frame.live = false;
        }
        if let Some(item) = self.items.last_mut().filter(|item| item.frames == 1 && !item.in_side) {
            item.live = live;
            self.marks |= live && item.start.is_none();
        }
    }

    /// The innermost open value is written over a base slice, when its own
    /// frame is the one open (`OpenItem::spliced`).
    pub(crate) fn item_spliced(&mut self) {
        if let Some(item) = self.items.last_mut().filter(|item| item.frames == 1) {
            item.spliced = true;
        }
    }

    /// A frame opens (`open_frame`): the first of the innermost open value
    /// is the value's own.
    fn item_frame_opened(&mut self) {
        let Some(item) = self.items.last_mut().filter(|item| !item.in_side) else { return };
        item.frames += 1;
        if item.frames == 1 {
            item.live = true;
            item.start = None;
            item.end = None;
            self.marks = true;
        }
    }

    /// A frame closes (`close_frame`): with the value's own, the value is
    /// recorded when all it wrote reached the output.
    fn item_frame_closed(&mut self) {
        let Some(item) = self.items.last_mut().filter(|item| !item.in_side && item.frames > 0) else { return };
        item.frames -= 1;
        if item.frames > 0 {
            return;
        }
        let (live, start, end) = (std::mem::take(&mut item.live), item.start.take(), item.end.take());
        let (Some(placed), true, Some(start), Some(end)) = (self.copies.as_mut(), live && !item.spliced && !item.ends_in_side, start, end) else { return };
        if start < end {
            placed.values.push(WrittenValue { holder: item.holder, slot: item.slot.clone(), item: item.item, out: start..end });
        }
    }

    /// A changed node starts to be written over its base slice, until
    /// `node_end`. Answers whether the writer follows it.
    fn node_begin(&mut self) -> bool {
        if self.copies.is_some() {
            self.over += 1;
        }
        self.copies.is_some()
    }

    /// The node `node_begin` announced is written.
    fn node_end(&mut self, followed: bool) {
        if followed {
            self.over = self.over.saturating_sub(1);
        }
    }

    /// The first byte of each open value and named frame that waits for it
    /// stands at `at` of the output; nowhere, for text that does not reach
    /// it yet.
    fn mark_first(&mut self, at: Option<usize>) {
        self.note_fill(at);
        if self.marks {
            self.mark_items(at);
        }
        if self.frame_marks {
            let (written, run) = (self.frames_written(), self.writing_run);
            for frame in self.frames[..written].iter_mut().filter(|frame| frame.named.is_some() && frame.start.is_none() && frame.holds_run(run)) {
                frame.start = at.or(Some(usize::MAX));
            }
            self.frame_marks = self.frames.iter().any(|frame| frame.named.is_some() && frame.start.is_none());
        }
    }

    /// The text being written starts or ends at `at` of the output, as each
    /// changed node it lies in takes it (`Frame::fills`).
    fn note_fill(&mut self, at: Option<usize>) {
        if self.joined == 0 {
            return;
        }
        let (written, side, run) = (self.frames_written(), self.sides > 0, self.writing_run);
        self.frames[..written].iter_mut().filter(|frame| frame.holds_run(run)).filter_map(|frame| frame.fills.as_mut()).for_each(|fills| fills.reach(at, side));
    }

    /// The base slice being written goes on through the changed node `at`
    /// names, whose frame opened last, until `leave_joined`. Answers the
    /// node, when a render asks for where it lands.
    fn join_frame(&mut self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<crate::types::NodeId> {
        let frame = self.frames.last_mut().filter(|frame| self.copies.is_some() && frame.named.is_some() && frame.named == at.key().ok())?;
        frame.fills = Some(Fills::default());
        self.joined += 1;
        frame.named
    }

    /// Where what the template of the node `join_frame` answered wrote lies:
    /// the slice has gone on through it.
    fn leave_joined(&mut self) -> Fills {
        self.joined = self.joined.saturating_sub(1);
        let fills = self.frames.last_mut().and_then(|frame| frame.fills.take()).unwrap_or(Fills { unknown: true, ..Fills::default() });
        Fills { run: self.run_held(), ..fills }
    }

    /// The run deferred last, while it is not written yet: a node that ends
    /// here holds the value whose side it is, as any text written after that
    /// one would have been written after the run.
    fn run_held(&self) -> Option<usize> {
        self.deferred.last()?.place
    }

    /// Records that a record written has no place (`Placed::unplaced`).
    fn leave_unplaced(&mut self) {
        if let Some(placed) = self.copies.as_mut() {
            placed.unplaced = true;
        }
    }

    /// Records that `node` lies at `out` of the output, and, with `run`, that
    /// it ends where that run does.
    fn place_node(&mut self, node: crate::types::NodeId, out: std::ops::Range<usize>, run: Option<usize>) {
        let Some(placed) = self.copies.as_mut() else { return };
        self.ends_with.extend(run.map(|run| (placed.frames.len(), run)));
        placed.frames.push(WrittenNode { node, out });
    }

    /// How many of the open frames, from the outermost, the text being
    /// written lies in: all of them, but for a run of a base slice's bytes,
    /// which lies around each frame that opened after its node began.
    fn frames_written(&self) -> usize {
        if !self.in_run {
            return self.frames.len();
        }
        let over = self.over;
        self.frames.partition_point(|frame| frame.around < over)
    }

    /// The first byte of the open values that wait for it is about to be
    /// appended (`marks`).
    fn mark_items(&mut self, at: Option<usize>) {
        let (run, over) = (self.in_run, self.over);
        let mut waits = false;
        for item in self.items.iter_mut().filter(|item| item.frames > 0 && item.live && item.start.is_none()) {
            if run && over <= item.around {
                waits = true;
                continue;
            }
            match at.filter(|_| self.sides == 0) {
                Some(at) => item.start = Some(at),
                None => item.live = false,
            }
        }
        self.marks = waits;
    }

    /// The last byte written so far of each open value the text just
    /// written lies in ends at `at` of the output; nowhere, for text that
    /// does not reach it yet.
    fn note_end(&mut self, at: Option<usize>) {
        self.note_fill(at);
        self.last_own = at.map(|at| (at, self.sides > 0, self.frames_written()));
        let (run, over) = (self.in_run, self.over);
        for item in self.items.iter_mut().filter(|item| item.frames > 0 && item.live && !(run && over <= item.around)) {
            match at {
                Some(at) => (item.end, item.ends_in_side) = (Some(at), self.sides > 0),
                None => item.live = false,
            }
        }
    }

    /// Where the bytes of `s` that are not layout start and end, for a
    /// writer that follows an open value or a changed node; none for one
    /// that follows neither, and for layout alone. A token's bytes, `exact`,
    /// are its own to the last blank; in layout and in a run of a base
    /// slice a blank at either end lies between two values.
    fn followed(&self, s: &[u8], exact: bool) -> Option<(usize, usize)> {
        self.copies.as_ref()?;
        if exact && !self.in_run {
            return (!s.is_empty()).then_some((0, s.len()));
        }
        let first = s.iter().position(|&byte| !is_blank(byte))?;
        Some((first, s.len() - s.iter().rev().take_while(|&&byte| is_blank(byte)).count()))
    }

    #[must_use]
    pub fn with_table(mut self, table: &'a crate::render::WhitespaceTable) -> Self {
        self.table = Some(table);
        self
    }

    /// Indentation is deferred: a newline arms it, and the first text that is
    /// not itself a newline pays it at the depth current at that moment, so a
    /// dedent between the newline and a closing delimiter puts the delimiter
    /// at the outer depth and blank lines carry no trailing spaces. While a
    /// trailing run defers, the indentation is written into the run as text,
    /// which the writer writes later (`write_deferred`). Text joined to the
    /// text before it (`joins_text`) pays none.
    fn pay_indent(&mut self, first: char) {
        if first == '\n' {
            return;
        }
        if !std::mem::take(&mut self.indent_pending) || self.joins_text() {
            return;
        }
        self.line_depth = self.levels();
        if let Some(last) = self.emit_indent(self.line_depth) {
            self.last = Some(last);
        }
    }

    /// Whether the text about to be written is joined to the text before it:
    /// a template's tight gap lies between the two, or the text takes no
    /// layout before it (`leaf_edges`). A line break before such a text is
    /// content, and so is one it ends in: neither starts an indented line, as
    /// in a string over several lines.
    fn joins_text(&self) -> bool {
        self.leaf_lexed || self.flushed_template == Some(LayoutKinds::TIGHT)
    }

    /// The indentation of a line `levels` deep: that many units, or inside
    /// a range the writer fills, the range's indentation and a unit for each
    /// level opened since that began (`fill_indent`).
    fn indent_of(&self, levels: usize) -> Vec<u8> {
        let (base, depth) = self.indent_parts(levels);
        [base, self.indent.repeat(depth).as_bytes()].concat()
    }

    /// A line `levels` deep as the text before its units and the number of
    /// units.
    fn indent_parts(&self, levels: usize) -> (&[u8], usize) {
        match self.fill_indent.as_ref() {
            Some((base, from)) => (base.as_slice(), levels.saturating_sub(*from)),
            None => (b"", levels),
        }
    }

    /// The levels the next line indents: the template's depth and the
    /// trivia's excess, never below none.
    fn levels(&mut self) -> usize {
        self.depth.levels(self.sources).depth().saturating_add_signed(isize::try_from(self.excess).unwrap_or(0))
    }

    /// A slice's text moved to the column the writer puts it at: each
    /// continuation line that starts with the source indentation of the
    /// slice's first line has that prefix replaced by the indentation the
    /// writer gives the line the slice starts on, so the slice keeps its
    /// inner layout wherever it lands. Leading whitespace between tokens is
    /// layout, not content; a line that starts inside a token
    /// (`ByteFacts::lines`) keeps its bytes, as does a blank line. `range` is
    /// the slice's bytes in `source`, where the node stands at `span`.
    fn reindented<'t>(&mut self, coord: crate::slot::NodeIdOrCoordinate<'_>, (source, span): (&'t [u8], crate::types::Span), range: std::ops::Range<usize>, sources: &dyn crate::render::SourceTable) -> std::borrow::Cow<'t, [u8]> {
        let text = &source[range.clone()];
        if !text.contains(&b'\n') {
            return std::borrow::Cow::Borrowed(text);
        }
        let Some(shift) = self.shift_of(source, span) else { return std::borrow::Cow::Borrowed(text) };
        std::borrow::Cow::Owned(shift.moved(source, span, range, &Self::kept_lines(coord, span, Some(&shift), sources)))
    }

    /// The bytes of `source` a slice of the node `coord` names, at `span`,
    /// writes: the node's, at whole line breaks. A `\r\n` is one break and is
    /// written with the text that holds its `\n`, so where it is layout the
    /// `\r` that ends the node's bytes before it is not written with them,
    /// and a node that starts at that `\n` starts at the `\r`. The break
    /// after a node is layout where the node, or the last node in it with
    /// bytes, is of a kind that swallows its `\r`
    /// (`options::KindFlags::SWALLOWS_CR`): after any other the next token
    /// holds the `\n`, as in a string whose escape takes the `\r` of a line's
    /// end. A `\r` that ends both a node of such a kind and `source` is left
    /// out too, as a text of that kind leaves it
    /// (`line_endings::without_swallowed_cr`): a comment's own text ends
    /// before the `\n` that follows it in its file. The break a node starts
    /// inside of is layout where it is no byte of a token (`token_breaks`),
    /// as behind the zero-width token that opens a block.
    fn at_whole_breaks(&self, coord: crate::slot::NodeIdOrCoordinate<'_>, (source, span): (&[u8], crate::types::Span), sources: &dyn crate::render::SourceTable) -> std::ops::Range<usize> {
        let std::ops::Range { start, end } = span.range();
        if start == end {
            return start..end;
        }
        let (from, to) = (crate::line_endings::break_start(source, start), crate::line_endings::break_start(source, end));
        let swallows = |kind: Option<crate::types::KindId>| kind.is_some_and(|kind| crate::render::RenderSink::kind_has(self, kind, crate::options::KindFlags::SWALLOWS_CR));
        let first = crate::types::Span { start: span.start, end: span.start + 1 };
        let starts = if from < start && Self::token_breaks(coord, first, sources).is_empty() { from } else { start };
        let own = swallows(crate::render::RenderSink::kind_of(self, coord));
        let ends = if to < end && (own || swallows(sources.spelled_end_kind(coord))) {
            to
        } else if own && end == source.len() {
            start + crate::line_endings::without_swallowed_cr(&source[start..end]).len()
        } else {
            end
        };
        starts..ends
    }

    /// Whether `text`, bytes of a source that spells its line breaks outside
    /// tokens `spelling`, holds one spelled otherwise than the render's
    /// newline: the spelling does not agree with the newline, and `text`
    /// holds a byte that may begin a break so spelled.
    fn splits(&self, spelling: crate::line_endings::BreakSpelling, text: &[u8]) -> bool {
        use crate::line_endings::BreakSpelling;
        match spelling {
            spelling if spelling.agrees(self.newline) => false,
            BreakSpelling::Lf => text.contains(&b'\n'),
            BreakSpelling::Crlf => text.contains(&b'\r'),
            BreakSpelling::Other => crate::line_endings::holds_break(text),
        }
    }

    /// The line breaks at `span` of `coord`'s source that are a token's bytes
    /// (`ByteFacts::breaks`).
    fn token_breaks(coord: crate::slot::NodeIdOrCoordinate<'_>, span: crate::types::Span, sources: &dyn crate::render::SourceTable) -> Vec<u32> {
        sources.byte_facts(coord).map_or_else(Vec::new, |facts| facts.breaks(span))
    }

    /// The lines at `span` of `coord`'s source that begin inside a token,
    /// which a slice moved by `shift` leaves where they are
    /// (`ByteFacts::lines`); none asked for a slice that stays where it is.
    fn kept_lines(coord: crate::slot::NodeIdOrCoordinate<'_>, span: crate::types::Span, shift: Option<&Shift>, sources: &dyn crate::render::SourceTable) -> Vec<u32> {
        shift.and_then(|_| sources.byte_facts(coord)).map_or_else(Vec::new, |facts| facts.lines(span))
    }

    /// A slice's bytes as the writer writes them, those of the node `coord`
    /// names, at `span` of `source`, at whole line breaks
    /// (`at_whole_breaks`): re-indented (`reindented`), and where its line
    /// breaks outside tokens are spelled otherwise than the render's newline
    /// (`splits`), each such break spelled `\n`, the layout spelling of the
    /// writer, and each break inside a token as it is. A slice that does not
    /// split goes out as it is.
    fn copied<'t>(&mut self, coord: crate::slot::NodeIdOrCoordinate<'_>, (source, span): (&'t [u8], crate::types::Span), sources: &dyn crate::render::SourceTable) -> crate::line_endings::Taken<'t> {
        let range = self.at_whole_breaks(coord, (source, span), sources);
        let text = &source[range.clone()];
        if !self.splits(sources.breaks_spelled(coord), text) {
            return (self.reindented(coord, (source, span), range, sources), None);
        }
        let breaks = Self::token_breaks(coord, span, sources);
        let shift = if text.contains(&b'\n') { self.shift_of(source, span) } else { None };
        let inside = Self::kept_lines(coord, span, shift.as_ref(), sources);
        let mut out = Vec::with_capacity(text.len());
        let mut exact = Vec::new();
        split_into(source, span, range, shift.as_ref(), (&inside, &breaks), &mut out, &mut exact);
        (std::borrow::Cow::Owned(out), Some(exact))
    }

    /// How `reindented` moves the lines of a node over `span` of `source`:
    /// from the source indentation of its first line to the indentation the
    /// writer gives the line it starts on, or the one its file's blank start
    /// does where that is written before it; none where the two are the same.
    fn shift_of(&mut self, source: &[u8], span: crate::types::Span) -> Option<Shift> {
        let start = span.range().start;
        let line_start = source[..start].iter().rposition(|&byte| byte == b'\n').map_or(0, |at| at + 1);
        let base = indent_run(&source[line_start..start]);
        let target = if let Some(flank) = self.root_flank.filter(|_| self.seam_is_root) {
            indent_run(&flank[flank.iter().rposition(|&byte| byte == b'\n').map_or(0, |at| at + 1)..]).to_vec()
        } else {
            let levels = if self.indent_pending || (self.held_breaks() && !self.held_seam_dropped()) { self.levels() } else { self.line_depth };
            self.indent_of(levels)
        };
        (base != target.as_slice()).then(|| Shift { base: base.to_vec(), target })
    }

    /// What names the base slice `base`, and its bytes in their source: a
    /// root's without its file's blank ends, which the root's edges write
    /// where the root is the render's (`flanks`).
    fn base_slice(&mut self, base: crate::layout::BaseSlice<'_>, sources: &'a dyn crate::render::SourceTable) -> Result<(crate::slot::NodeIdOrOwnedCoordinate, &'a [u8], crate::types::Span), crate::render::RenderError> {
        let source = base.at.located(sources)?.0;
        let span = base.flanks.within(source, base.span);
        let mut at = crate::slot::NodeIdOrOwnedCoordinate::from(base.at);
        if let crate::slot::NodeIdOrOwnedCoordinate::Coordinate(at) = &mut at {
            at.span = span;
        }
        if !base.flanks.is_none() && self.frames.len() <= 1 {
            let std::ops::Range { start, end } = span.range();
            self.flanks = [(base.flanks.before, &source[..start]), (base.flanks.after, &source[end..])].map(|(kind, blank)| (!kind.is_empty()).then_some(blank));
        }
        Ok((at, source, span))
    }

    /// The bytes of the node `coord` names, over `span` of `source`, as they
    /// are written around the ranges filled in place of theirs (`Run`). A
    /// side stands between tokens, so a line break a range starts or ends
    /// inside of is layout, and a run ends or starts before it
    /// (`at_whole_breaks`).
    fn run_of<'t>(&mut self, coord: crate::slot::NodeIdOrCoordinate<'_>, (source, span): (&'t [u8], crate::types::Span), sources: &dyn crate::render::SourceTable) -> Run<'t> {
        let std::ops::Range { start, end } = self.at_whole_breaks(coord, (source, span), sources);
        let shift = self.shift_of(source, span);
        let split = self.splits(sources.breaks_spelled(coord), &source[start..end]);
        let inside = Self::kept_lines(coord, span, shift.as_ref(), sources);
        let breaks = if split { Self::token_breaks(coord, span, sources) } else { Vec::new() };
        Run { source, span, at: start, end, shift, split, inside, breaks, kind: crate::render::RenderSink::kind_of(self, coord), opened: false, filled: None, gap: None }
    }

    /// Writes `run` up to `until`, less the whitespace it ends in there: that
    /// is the gap before what fills the range that starts there, which
    /// `meet_run_gap` hands on. Which layout the run's last token takes after
    /// it is not known, so any may stand there. `glue` holds an empty gap as
    /// one too, for a range that starts where the token before it ends: what
    /// fills it touches that token as well.
    fn copy_run(&mut self, run: &mut Run<'a>, until: u32, glue: bool) {
        let start = run.at;
        let (text, exact) = run.text(run.edge(until).max(run.at));
        let from = self.enter_run(run, &text);
        let text = &text[from..];
        let body = &text[..text.len() - text.iter().rev().take_while(|&&byte| is_blank(byte)).count()];
        let copy = self.copies.as_ref().and_then(|_| run.copies_from(start + from, body));
        self.in_run = true;
        self.write_copy(copy, body.len(), |w| w.write_chunk(body, run_write(run.split, &exact, from)));
        self.in_run = false;
        if !body.is_empty() {
            self.trailing_accepts = LayoutKinds::ALL;
        }
        if body.len() < text.len() || (glue && !text.is_empty()) {
            run.gap = Some((run.gap_text(start + from + body.len(), &text[body.len()..]), body.is_empty()));
        }
    }

    /// Where what is left to write of `text`, the bytes `run` goes on with,
    /// starts: past the gap that what filled the range before it leaves out
    /// (`after_fill`), and at its start for the run's first bytes, before
    /// which the seams a source token has are placed (`open_leaf`).
    fn enter_run(&mut self, run: &mut Run<'_>, text: &[u8]) -> usize {
        if !std::mem::replace(&mut run.opened, true) {
            self.open_leaf(run.kind);
        }
        run.filled.take().map_or(0, |part| text.len() - self.after_fill(text, part).len())
    }

    /// Hands the gap `run` stopped at (`copy_run`) to what is written next:
    /// it is written before the first text, no seam is written there unless
    /// a whitespace entry writes it (`Glued`), and a whitespace entry takes
    /// its place (`tail`). An empty gap before a range whose own bytes
    /// `opens_a_line` is none: the break that stood there went with those
    /// bytes, so the seams of what fills the range apply, as they do to a
    /// built node.
    fn meet_run_gap(&mut self, run: &mut Run<'a>, opens_a_line: bool) {
        let Some((gap, alone)) = run.gap.take() else { return };
        if alone {
            self.meet_text_break(&gap);
        }
        if opens_a_line && gap.is_empty() {
            return;
        }
        self.tail = (!gap.is_empty()).then_some(gap);
        self.glued = Some(Glued::Replaced);
    }

    /// Sets the indentation of a line the writer breaks inside the range it
    /// fills next: that of the line of `run`'s source that holds `line`,
    /// moved as that line is, one unit further for each of `toward` levels.
    fn indent_fill(&mut self, run: &Run<'_>, line: u32, toward: usize) {
        let levels = self.levels();
        self.fill_indent = Some(([Shift::line_indent(run.shift.as_ref(), run.source, line as usize), self.indent.repeat(toward).into_bytes()].concat(), levels));
    }

    /// A template's seam whose every kind breaks the line is a break the
    /// grammar requires. The gap before a replaced range otherwise stands and
    /// takes no seam (`Glued::Replaced`); where that gap breaks no line, what
    /// fills the range can't follow on it, and the break takes the gap's
    /// place.
    fn break_replaced_gap(&mut self, kinds: LayoutKinds) {
        let stays_on_its_line = !self.tail.as_deref().is_some_and(|gap| gap.contains(&b'\n'));
        if self.glued == Some(Glued::Replaced) && kinds.only_breaks() && stays_on_its_line && !self.at_line_start() {
            self.glued = None;
            self.tail = None;
        }
    }

    /// Holds a line break before what is written next, as a declared seam
    /// does.
    fn break_line(&mut self) {
        self.merge_payload(Payload { set: LayoutKinds::NEWLINE, pick: LayoutKinds::NEWLINE }, SeamStrength::Declared, false);
    }

    /// Has the line end that is held (`hold_line_end`) keep the blank lines of
    /// `gap`, the blank space it takes the place of.
    fn widen_line_end(&mut self, gap: &[u8]) {
        let breaks = crate::line_endings::logical_breaks(gap);
        if self.line_end_held.is_some() && breaks > 1 {
            self.merge_seam_with(crate::classify::GeometryGap { breaks: crate::types::narrow(breaks), spaces: 0 }.kind(), SeamStrength::Trivia);
        }
    }

    /// Writes what is left of `run`, as a source token's bytes end
    /// (`close_leaf`).
    fn close_run(&mut self, mut run: Run<'_>) {
        let start = run.at;
        let (text, exact) = run.text(run.end.max(run.at));
        let from = self.enter_run(&mut run, &text);
        let copy = self.copies.as_ref().and_then(|_| run.copies_from(start + from, &text[from..]));
        self.in_run = true;
        self.write_copy(copy, text.len() - from, |w| w.close_leaf(run.kind, &text[from..], run_write(run.split, &exact, from)));
        self.in_run = false;
        self.fill_indent = None;
    }

    /// Text that starts with a line break breaks the line itself: a held
    /// line-break seam no whitespace entry wrote yields to it, and so does
    /// the break a line-terminated text left.
    fn meet_text_break(&mut self, s: &[u8]) {
        if !starts_with_break(s) {
            return;
        }
        if self.seam == Some(1) && self.seam_token.is_none() {
            self.clear_payload();
        }
        if self.line_end_held == Some(crate::render::LineHold::Terminated) && self.held_breaks() {
            self.take_written_break();
            self.line_end_held = None;
        }
    }

    /// The run after a filled range as it is written: the source's whitespace
    /// at its start spells the gap after the range, so the seam that what
    /// filled it left writes nothing, save that a side's whitespace entry
    /// takes the place of the gap, and a line break what filled it left, or
    /// one its text ended in, the place of an in-line gap. A range past its
    /// node, a trailing side's, leaves such a gap where the source wrote no
    /// whitespace too; a leading side's range ends where its node starts, so
    /// the seam to its node is the side's own.
    fn after_fill<'t>(&mut self, text: &'t [u8], part: crate::layout::ReplacedPart) -> &'t [u8] {
        use crate::layout::ReplacedPart;
        let gap = text.iter().take_while(|&&byte| is_blank(byte)).count();
        if gap == 0 && part == ReplacedPart::Leading {
            return text;
        }
        if self.holds_whitespace() || ((self.held_breaks() || self.at_line_start()) && !text[..gap].contains(&b'\n')) {
            return &text[gap..];
        }
        self.clear_payload();
        text
    }

    /// The depth move a slice of `coord` makes after its text: held for a
    /// tree root's slice that wrote text, made now for any other.
    fn moved_depth(&mut self, coord: crate::slot::NodeIdOrCoordinate<'_>, sources: &dyn crate::render::SourceTable, wrote: bool) {
        if wrote && sources.is_source_root(coord) {
            self.depth.hold(coord, self.sources);
            return;
        }
        let moved = sources.depth_move(coord);
        for _ in 0..moved.unsigned_abs() {
            if moved > 0 {
                crate::render::RenderSink::indent(self);
            } else {
                crate::render::RenderSink::dedent(self, LayoutKinds::NONE);
            }
        }
    }

    fn at_line_start(&self) -> bool {
        matches!(self.last, None | Some('\n'))
    }

    /// Where written text goes: the output, or the buffer of a deferred run.
    fn emit(&mut self, s: &[u8]) {
        let own = self.followed(s, false);
        if own.is_none() {
            self.note_copy(s);
        }
        let Some(buffer) = self.deferring.as_mut() else {
            let Some((first, end)) = own else { return self.inner.text(s) };
            if first > 0 {
                self.inner.text(&s[..first]);
            }
            self.mark_first(self.inner.written());
            self.inner.text(&s[first..end]);
            self.note_end(self.inner.written());
            if end < s.len() {
                self.inner.text(&s[end..]);
            }
            return;
        };
        buffer.extend_from_slice(s);
        if own.is_some() {
            self.mark_first(None);
            self.note_end(None);
        }
    }

    /// Writes a resolved gap, as `emit` writes text.
    fn emit_gap(&mut self, s: &[u8], facts: GapFacts) {
        match self.deferring.as_mut() {
            Some(buffer) => buffer.extend_from_slice(s),
            None => self.inner.gap(s, facts),
        }
    }

    /// Writes a token's bytes as they are, as `emit` writes text: into a
    /// deferred run's buffer, its range kept where it holds a `\n` the
    /// render's newline spells otherwise (`DeferredRun::exact`).
    fn emit_exact(&mut self, s: &[u8]) {
        let own = self.followed(s, true);
        let announced = self.copying.is_some();
        self.note_copy(s);
        let copied = announced && self.copying.is_none();
        if let Some(placed) = self.copies.as_mut() {
            placed.token_breaks |= !copied && s.iter().any(|&byte| matches!(byte, b'\n' | b'\r'));
        }
        if let Some(buffer) = self.deferring.as_mut() {
            if self.newline != "\n" && s.contains(&b'\n') {
                self.deferring_exact.push(buffer.len()..buffer.len() + s.len());
            }
            buffer.extend_from_slice(s);
            if own.is_some() {
                self.mark_first(None);
                self.note_end(None);
            }
        } else {
            let at = self.inner.written();
            if let Some((first, _)) = own {
                self.mark_first(at.map(|at| at + first));
            }
            self.inner.exact(s);
            if let Some((_, end)) = own {
                self.note_end(at.map(|at| at + end));
            }
        }
    }

    /// What announces `gap`, blank bytes of a source as they stand there, as
    /// a copy of them (`SpacingWriter::copying`): none for one whose line
    /// breaks the output spells otherwise.
    fn gap_copy(&self, gap: &[u8]) -> Option<(usize, usize, usize)> {
        let at = gap.as_ptr() as usize;
        (!gap.is_empty() && (self.newline == "\n" || !gap.contains(&b'\n'))).then_some((at, at, gap.len()))
    }

    /// Has `write` write the bytes of a source that `copy` announces
    /// (`copying`), which are to hold `own` bytes of a node or a base slice.
    /// Where none are announced, they are fewer, or `write` recorded no copy
    /// of them (`note_copy`), some of its own are in none
    /// (`Placed::uncopied`).
    fn write_copy(&mut self, copy: Option<(usize, usize, usize)>, own: usize, write: impl FnOnce(&mut Self)) {
        self.copying = copy.filter(|_| self.copies.is_some());
        write(self);
        let left = self.copying.take();
        if let Some(placed) = self.copies.as_mut() {
            let copied = copy.filter(|_| left.is_none()).map_or(0, |(.., len)| len);
            placed.uncopied |= copied < own;
        }
    }

    /// Records `s`, about to be appended, as bytes copied from a source
    /// when it is the text a run announced (`copying`), where it will stand
    /// in the output or in the buffer of a deferred run.
    fn note_copy(&mut self, s: &[u8]) {
        let Some((from, at, len)) = self.copying else { return };
        if at != s.as_ptr() as usize || len != s.len() {
            return;
        }
        self.copying = None;
        if let Some(buffer) = &self.deferring {
            self.deferring_copies.push(Copied { from, out: buffer.len(), len });
            return;
        }
        match (self.copies.as_mut(), self.inner.written()) {
            (Some(placed), Some(out)) => placed.copy(Copied { from, out, len }),
            _ => self.copies = None,
        }
    }

    /// Writes `s` as `how` says: layout holding a token's bytes in pieces,
    /// each part of a range of the token's bytes that lies within `s` as it
    /// is (`emit_exact`) and the rest as layout (`emit`).
    fn emit_as(&mut self, s: &[u8], how: Write<'_>) {
        match how {
            Write::Layout => self.emit(s),
            Write::Gap(facts) => self.emit_gap(s, facts),
            Write::Exact => self.emit_exact(s),
            Write::Spans(ranges, from) => {
                let mut at = 0;
                for range in ranges {
                    let (start, end) = (range.start.saturating_sub(from).min(s.len()), range.end.saturating_sub(from).min(s.len()));
                    if start >= end {
                        continue;
                    }
                    if at < start {
                        self.emit(&s[at..start]);
                    }
                    self.emit_exact(&s[start..end]);
                    at = end;
                }
                if at < s.len() {
                    self.emit(&s[at..]);
                }
            }
        }
    }

    /// Writes a line's indentation, `levels` deep (`indent_parts`), and
    /// returns its last character.
    fn emit_indent(&mut self, levels: usize) -> Option<char> {
        let unit = self.indent;
        let (base, depth) = self.indent_parts(levels);
        let base = base.to_vec();
        let last = if depth == 0 { None } else { unit.chars().next_back() };
        let last = last.or_else(|| crate::utf8::last_char(&base).map(|(char, _)| char));
        if let Some(buffer) = self.deferring.as_mut() {
            buffer.extend_from_slice(&base);
            for _ in 0..depth {
                buffer.extend_from_slice(unit.as_bytes());
            }
        } else {
            if !base.is_empty() {
                self.inner.text(&base);
            }
            self.inner.indent(unit, depth);
        }
        last
    }

    /// Whether writing `s` next would start a new line: it opens with a line
    /// break, or the held seam carries one.
    fn breaks_line(&self, s: &[u8]) -> bool {
        starts_with_break(s) || self.held_breaks()
    }

    fn hold_context(&mut self) -> HeldContext<'a> {
        HeldContext {
            last: self.last.take(),
            join_pending: std::mem::take(&mut self.join_pending),
            joins_next: std::mem::take(&mut self.joins_next),
            line_breaks: std::mem::take(&mut self.line_breaks),
            indent_pending: std::mem::replace(&mut self.indent_pending, false),
            indent_armed: self.depth.levels(self.sources).arm(false),
            seam: self.seam.take(),
            seam_strength: std::mem::replace(&mut self.seam_strength, SeamStrength::Fallback),
            seam_explicit: self.seam_explicit,
            seam_set: std::mem::take(&mut self.seam_set),
            seam_pick: std::mem::take(&mut self.seam_pick),
            seam_token: self.seam_token.take(),
            seam_is_flank: std::mem::replace(&mut self.seam_is_flank, false),
            seam_is_root: std::mem::replace(&mut self.seam_is_root, false),
            seam_template: std::mem::replace(&mut self.seam_template, false),
            seam_is_join: std::mem::replace(&mut self.seam_is_join, false),
            line_end_held: self.line_end_held.take(),
            tail: self.tail.take(),
        }
    }

    fn restore_context(&mut self, held: HeldContext<'a>) {
        self.last = held.last;
        self.join_pending = held.join_pending;
        self.joins_next = held.joins_next;
        self.line_breaks = held.line_breaks;
        self.indent_pending = held.indent_pending;
        self.depth.levels(self.sources).arm(held.indent_armed);
        self.seam = held.seam;
        self.seam_strength = held.seam_strength;
        self.seam_explicit = held.seam_explicit;
        self.seam_set = held.seam_set;
        self.seam_pick = held.seam_pick;
        self.seam_token = held.seam_token;
        self.seam_is_flank = held.seam_is_flank;
        self.seam_is_root = held.seam_is_root;
        self.seam_template = held.seam_template;
        self.seam_is_join = held.seam_is_join;
        self.line_end_held = held.line_end_held;
        self.tail = held.tail;
    }

    /// Writes the held trailing runs where the output stands, ahead of any
    /// held seam, each after a space. The seam the last run ended on (its
    /// entry's after edge) then meets the held seam under the seam law, as it
    /// would have had the run been written in place, save that a line break
    /// leaves a wider seam standing: the gap takes the larger of the two. A
    /// line-terminated entry's break is held as such. At the render's end
    /// (nothing is written after, `more` is false) only the held break
    /// remains. Text that ended in a line-terminated token owes a break no
    /// run may share, whatever gap is held there, a document's own end
    /// included: one break is written first, and the runs start the next
    /// line.
    fn write_deferred(&mut self, more: bool) {
        if self.deferring.is_some() || self.deferred.is_empty() {
            return;
        }
        if self.line_end_held == Some(crate::render::LineHold::Terminated) && !self.at_line_start() {
            let text = self.payload_text(Payload { set: LayoutKinds::NEWLINE, pick: LayoutKinds::NEWLINE });
            self.write_text(text.as_bytes());
            self.line_end_held = None;
            crate::render::RenderSink::hold_line_end(self, crate::render::LineHold::Break);
        }
        let mut last = None;
        self.sides += 1;
        let runs = std::mem::take(&mut self.deferred);
        for run in runs {
            self.writing_run = run.place;
            let mut text = run.text.as_slice();
            let mut from = 0;
            if run.glued.0 {
                self.tight = true;
                if self.at_line_start() {
                    text = &text[run.open_before..];
                    from = run.open_before;
                }
            } else if self.tail.is_none() && !self.at_line_start() && !matches!(text.first(), Some(b' ' | b'\t')) {
                self.write_text(self.payload_text(Payload { set: LayoutKinds::SPACE, pick: LayoutKinds::SPACE }).as_bytes());
            }
            self.write_as(text, Write::Spans(&run.exact, from));
            if let Some(place) = run.place {
                self.run_ends[place] = self.last_own.map(|(end, ..)| end);
            }
            self.place_written(&run, from, text);
            self.tail.clone_from(&run.tail);
            last = Some(run);
        }
        self.sides -= 1;
        self.writing_run = None;
        if let Some(glued) = last.as_ref().and_then(|run| run.glued.1) {
            if glued.refuses(self.holds_entry(), self.held_breaks()) {
                self.clear_payload();
            }
            self.glued = Some(glued);
        }
        if !more {
            if let Some(hold) = last.and_then(|run| run.line_end) {
                crate::render::RenderSink::hold_line_end(self, hold);
            }
            return;
        }
        if let Some(DeferredRun { end: Some((strength, payload, entry)), line_end, .. }) = last {
            if payload.pick != LayoutKinds::NONE && payload.pick != LayoutKinds::TIGHT {
                let wider_held = payload.pick.breaks() && self.seam.is_some_and(|held| held > Self::payload_rank(payload));
                if !wider_held && self.merge_payload(payload, strength, false) && entry {
                    self.seam_token = Some(SeamToken::Whitespace);
                }
                if let Some(hold) = line_end {
                    crate::render::RenderSink::hold_line_end(self, hold);
                }
            }
        }
    }

    /// One mark-free run of literal text. A statically spaced seam is not a
    /// seam: when either flank is whitespace there is nothing to decide.
    /// Otherwise a pending adjacency mark suppresses the check for this text
    /// only; `last` is always updated from the real text so the first
    /// NORMAL seam after an adjacent run sees the true preceding character.
    fn write_text(&mut self, s: &[u8]) {
        self.write_as(s, Write::Layout);
    }

    /// Records where each record and copy written into the buffer of the
    /// deferred `run` stands in the output, which `text`, that buffer from
    /// its byte `from` on, now ends with. None where the output spells a line
    /// break of it otherwise: the bytes copied are then in no copy.
    fn place_written(&mut self, run: &DeferredRun<'_>, from: usize, text: &[u8]) {
        let end = self.inner.written();
        let Some(placed) = self.copies.as_mut() else { return };
        let respelled = self.newline != "\n" && text.contains(&b'\n');
        let Some(start) = end.and_then(|end| end.checked_sub(text.len())).filter(|_| !respelled) else {
            placed.uncopied |= !run.copies.is_empty();
            placed.unplaced |= !run.entries.is_empty();
            placed.token_breaks |= !run.copies.is_empty() && respelled;
            return;
        };
        placed.unplaced |= run.entries.iter().any(|entry| entry.out.start < from);
        placed.frames.extend(run.entries.iter().filter(|entry| entry.out.start >= from).map(|entry| WrittenNode { node: entry.node, out: start + entry.out.start - from..start + entry.out.end - from }));
        for copy in &run.copies {
            match copy.out.checked_sub(from) {
                Some(at) => placed.copy(Copied { out: start + at, ..*copy }),
                None => placed.uncopied = true,
            }
        }
    }

    /// Records what the text just written ends with: its last character, and
    /// the line breaks in a row, those before it included where it is all
    /// line breaks.
    fn note_written(&mut self, s: &[u8]) {
        let Some((last, _)) = crate::utf8::last_char(s) else { return };
        let (breaks, only_breaks) = crate::line_endings::ending_breaks(s);
        let before = if only_breaks { self.line_breaks } else { 0 };
        self.line_breaks = before.saturating_add(breaks);
        self.last = Some(last);
    }

    /// `write_text`, as `how` says: a resolved gap reaches the output even
    /// when it spells nothing.
    fn write_as(&mut self, s: &[u8], how: Write<'_>) {
        let Some((first, _)) = crate::utf8::next_char(s) else {
            // empty write: context untouched (mark survives too)
            if let Write::Gap(facts) = how {
                self.emit_gap(s, facts);
            }
            return;
        };
        let first = if starts_with_break(s) { '\n' } else { first };
        let mut indented = false;
        if let Some(tail) = self.tail.take().filter(|_| first != '\n') {
            indented = self.indent_pending && matches!(tail.first(), Some(b' ' | b'\t'));
            let gap = if let Cow::Borrowed(gap) = tail { self.gap_copy(gap) } else { None };
            let text = std::mem::replace(&mut self.copying, gap);
            self.emit(&tail);
            self.copying = text;
            self.last = crate::utf8::last_char(&tail).map(|(char, _)| char);
        }
        let adjacent = std::mem::take(&mut self.tight) || !self.word_space_allowed();
        self.depth.disarm();
        if indented {
            self.indent_pending = false;
            self.line_depth = self.levels();
        } else {
            self.pay_indent(first);
        }
        if let Some(last) = self.last {
            if !adjacent && !last.is_whitespace() && !first.is_whitespace() {
                let word_seam = self.word.is_word(last) && self.word.is_word(first);
                let join_seam = self.join_at.previous && self.joins_next.hold(last) && self.word.is_join_pair(last, first);
                if word_seam || join_seam {
                    self.emit(b" ");
                }
            }
        }
        self.emit_as(s, how);
        self.note_written(s);
        if self.last.is_some_and(|c| !c.is_whitespace()) {
            self.joins_next = self.join_at.next;
        }
        if s.contains(&b'\n') {
            self.line_depth = 0;
        }
        if self.last == Some('\n') {
            self.indent_pending = true;
        }
    }

    /// Holds a blank line that an edge of what was written last asked for as
    /// one a trivia entry of it wrote (`trivia_seam`).
    fn own_blank(&mut self) {
        if self.seam.is_some_and(|rank| rank >= LayoutKinds::BLANKLINE.rank()) {
            self.seam_strength = SeamStrength::Trivia;
            self.seam_token = Some(SeamToken::Whitespace);
        }
    }

    /// Whether a collision of two words may be spelled with a space here: the
    /// leaf about to be written takes one before it, the leaf just written
    /// takes one after it, and a template join made
    /// at this gap did not ask for a tight one.
    fn word_space_allowed(&self) -> bool {
        self.leaf_leading.is_none_or(|leading| leading.has(LayoutKinds::SPACE))
            && self.trailing_accepts.has(LayoutKinds::SPACE)
            && self.flushed_template.is_none_or(|set| set.has(LayoutKinds::SPACE))
    }

    /// The text just written closes a leaf, an empty one too: layout after it
    /// must be a kind its trailing edge takes.
    fn end_leaf(&mut self) {
        let trailing = self.leaf_trailing.take().unwrap_or(LayoutKinds::ALL);
        self.leaf_lexed = false;
        self.leaf_open = false;
        self.trailing_accepts = trailing;
    }

    /// Writes a held seam's text as ordinary text and clears the held rank.
    /// A line break the text before it already ended with counts toward a
    /// breaking seam: the seam writes one fewer. Returns whether the gap, as
    /// its neighbours let it stand, breaks the line.
    fn flush_seam(&mut self) -> bool {
        let own_gap = std::mem::take(&mut self.own_gap);
        let trivia = self.seam_strength == SeamStrength::Trivia;
        let dropped = self.held_seam_dropped();
        let line_end = self.line_end_held.take();
        self.flushed_template = None;
        if self.seam.take().is_none() {
            return false;
        }
        let token = self.seam_token.take().is_some();
        let root = std::mem::replace(&mut self.seam_is_root, false);
        let flank = if root { self.root_flank.take() } else { None };
        let template = std::mem::replace(&mut self.seam_template, false);
        self.seam_is_flank = false;
        self.seam_is_join = false;
        let mut payload = self.take_payload();
        if dropped {
            return false;
        }
        if !token && !root && line_end.is_none() {
            let kept = payload.set.and(self.trailing_accepts);
            if kept.is_empty() {
                return false;
            }
            if !kept.has(payload.pick) {
                payload.pick = kept.narrowest();
            }
            payload.set = kept;
        }
        let breaks = payload.pick.breaks();
        if self.last == Some('\n') && breaks && flank.is_none() {
            for _ in 0..self.line_breaks {
                payload.pick = payload.pick.without_first_break();
                if payload.pick.is_empty() {
                    return true;
                }
            }
            payload.set = payload.pick;
        }
        if template {
            self.flushed_template = Some(payload.set);
        }
        let flank = flank.map(crate::line_endings::to_internal);
        let text = match flank.as_deref().map(std::str::from_utf8) {
            Some(Ok(text)) if self.last == Some('\n') => crate::layout_kinds::Flanks::after_break(text),
            Some(Ok(text)) => text,
            _ => self.payload_text(payload),
        };
        let between_items = !self.open_lists.is_empty() && self.note_list_gap(text, own_gap, trivia || line_end.is_some());
        let facts = O::LAYS_OUT.then_some(GapFacts { explicit: self.seam_explicit, between_items });
        self.write_as(text.as_bytes(), facts.map_or(Write::Layout, Write::Gap));
        breaks
    }

    /// Tells the innermost watched list about the gap `text`, and returns
    /// whether it is a comment's line break standing in that list's own gap.
    fn note_list_gap(&mut self, text: &str, own_gap: bool, comment: bool) -> bool {
        if !text.contains('\n') {
            return false;
        }
        let between_items = comment && {
            let levels = self.levels();
            self.open_lists.last().is_some_and(|list| list.gap_levels == levels)
        };
        if own_gap || between_items {
            if let Some(broken) = self.open_lists.last_mut().and_then(|list| list.broken.as_mut()) {
                *broken = true;
            }
        }
        between_items
    }

    /// Merges a mark's payload into the held one: a stronger mark replaces a
    /// weaker one whatever their widths; between marks of one strength a list
    /// flank beats any other mark, since it is written only inside a list
    /// that has members; otherwise the wider wins and a tie keeps the one
    /// already held. A held line end is a floor, not an override: a mark
    /// carrying a wider line break still widens it, whatever its strength,
    /// and the held strength stays; a mark without a line break never
    /// replaces it.
    fn merge_seam(&mut self, kinds: LayoutKinds) -> bool {
        self.merge_payload(Payload { set: kinds, pick: kinds.narrowest() }, SeamStrength::Declared, false)
    }

    fn merge_seam_with(&mut self, kinds: LayoutKinds, strength: SeamStrength) {
        self.merge_payload(Payload { set: kinds, pick: kinds.narrowest() }, strength, false);
    }

    /// The text a payload writes: the grammar's spelling of its picked kind,
    /// as the grammar admits it (`WhitespaceTable::text_of_gap`).
    fn payload_text(&self, payload: Payload) -> &'static str {
        match self.table {
            Some(table) => table.text_of_gap(payload.pick),
            None => payload.pick.default_text(),
        }
    }

    fn held_payload(&self) -> Payload {
        Payload { set: self.seam_set, pick: self.seam_pick }
    }

    fn take_payload(&mut self) -> Payload {
        Payload {
            set: std::mem::take(&mut self.seam_set),
            pick: std::mem::take(&mut self.seam_pick),
        }
    }

    fn set_payload(&mut self, payload: Payload) {
        self.seam = Some(Self::payload_rank(payload));
        self.seam_set = payload.set;
        self.seam_pick = payload.pick;
    }

    /// Drops the held seam and all it carries: its payload, its strength
    /// and its marks (token, flank, the root's edge, template, join).
    fn clear_payload(&mut self) {
        self.seam = None;
        self.take_payload();
        self.seam_strength = SeamStrength::Fallback;
        self.seam_token = None;
        self.seam_is_flank = false;
        self.seam_is_root = false;
        self.seam_template = false;
        self.seam_is_join = false;
    }

    /// Whether the held seam is a whitespace entry's: trivia strength, and
    /// no join (`seam_is_join`).
    fn holds_entry(&self) -> bool {
        self.seam.is_some() && self.seam_strength == SeamStrength::Trivia && !self.seam_is_join
    }

    /// Whether the held seam is what a whitespace entry of a side spells, not
    /// the line end a comment's own text or template owes.
    fn holds_whitespace(&self) -> bool {
        self.holds_entry() && self.seam_token == Some(SeamToken::Whitespace)
    }

    fn payload_rank(payload: Payload) -> SeamRank {
        payload.pick.rank()
    }

    /// Whether the held seam breaks the line.
    /// One break of a held breaking seam is already written: the text
    /// before it ended its line, or the text after it opens with the break.
    fn take_written_break(&mut self) {
        if self.seam.is_some() && self.seam_pick.breaks() {
            let rest = self.seam_pick.without_first_break();
            if rest.is_empty() {
                self.clear_payload();
            } else {
                self.seam_pick = rest;
                self.seam_set = rest;
                self.seam = Some(rest.rank());
            }
        }
    }

    fn held_breaks(&self) -> bool {
        self.seam.is_some() && self.seam_pick.breaks()
    }

    /// Whether the held seam writes nothing when it flushes (`flush_seam`):
    /// one no token and no root edge holds, at the very start of output or,
    /// for a space, right after a line break the text before it wrote,
    /// where the line already starts bare. Only a seam's own payload is
    /// dropped, never text (`literal_whitespace_is_never_coalesced`).
    fn held_seam_dropped(&self) -> bool {
        self.seam.is_some_and(|rank| self.seam_token.is_none() && !self.seam_is_root && (self.last.is_none() || (rank == 1 && self.last == Some('\n'))))
    }

    /// A spacing site's arm read from the resolved options, written as a
    /// flank mark when `flank` is set.
    fn option_site(&mut self, site: crate::types::SiteId, flank: bool) {
        debug_assert!(self.options.is_some(), "a render that writes option sites must attach the resolved options");
        let Some(options) = self.options else {
            return;
        };
        let crate::slot::SeamArm { arm, strength, .. } = options.site_arm(site);
        self.site_mark(arm, strength, flank);
    }

    /// What comes before the bytes of a source token of `kind`: any text held
    /// for a named one, and its leaf edges.
    fn open_leaf(&mut self, kind: Option<crate::types::KindId>) {
        let token = kind.is_some_and(|kind| crate::render::RenderSink::kind_has(self, kind, crate::options::KindFlags::ANON));
        if !token {
            self.write_deferred(true);
        }
        if let Some(kind) = kind {
            crate::render::RenderSink::leaf_kind(self, kind);
        }
    }

    /// Writes a source token's bytes `text`, of `kind`, as `how` says: its
    /// last token joins what follows when its kind says so, or when its kind
    /// is unknown.
    fn close_leaf(&mut self, kind: Option<crate::types::KindId>, text: &[u8], how: Write<'_>) {
        self.write_chunk(text, how);
        if !text.is_empty() {
            use crate::render::TokenEnds;
            self.joins_next = match kind {
                Some(kind) if kind != crate::types::KindId::ERROR && self.options.is_some() => {
                    if crate::render::RenderSink::kind_has(self, kind, crate::options::KindFlags::JOINS_NEXT) {
                        TokenEnds::ANY
                    } else {
                        TokenEnds::NONE
                    }
                }
                _ => TokenEnds::ALL,
            };
        }
        self.probe_kind = None;
        self.end_leaf();
    }

    /// Holds the seam each token at a coordinate's end writes in place of
    /// text (`ResolvedOptions::token_seam`). The whitespace such a token
    /// stands for follows it, outside the coordinate's bytes, so its seam
    /// would otherwise be lost. It is held as the gap it stands for, not as
    /// a token's text: a render that ends there drops it, as it drops any
    /// gap. At the coordinate's start that whitespace is inside its bytes,
    /// and the slice writes it.
    fn token_seams(&mut self, options: &crate::options::ResolvedOptions, levels: &[crate::render::EdgeLevel]) {
        for level in levels {
            if let Some(seam) = [level.stamp, level.display, level.grammar].into_iter().find_map(|kind| options.token_seam(kind)) {
                self.merge_seam(seam);
            }
        }
    }

    /// Places what `outer`'s template writes on `side` between its edge and
    /// `inner`, its child at that edge: the arm for `inner` in the row of
    /// `outer`'s stamped kind (`ResolvedOptions::boundary_marks`). A display
    /// kind's row holds the arms of the kind it shows on each side its own
    /// places nothing.
    fn boundary_marks(
        &mut self,
        options: &crate::options::ResolvedOptions,
        outer: crate::render::EdgeLevel,
        inner: crate::render::EdgeLevel,
        side: crate::options::Side,
    ) {
        let Some(arms) = options.boundary_arms(outer.stamp, side) else {
            return;
        };
        for mark in crate::options::ResolvedOptions::boundary_marks(arms, inner.stamp, inner.field) {
            match *mark {
                crate::options::BoundaryMark::Site(site) if !self.moves_depth(options.site_arm(site).arm) => {
                    crate::render::RenderSink::site_at(self, site);
                }
                crate::options::BoundaryMark::Flank(site) if !self.moves_depth(options.site_arm(site).arm) => {
                    crate::render::RenderSink::flank_at(self, site);
                }
                crate::options::BoundaryMark::Seam(kinds) => crate::render::RenderSink::seam(self, kinds),
                crate::options::BoundaryMark::Site(_) | crate::options::BoundaryMark::Flank(_) => {}
            }
        }
    }

    /// The levels at the edge on `side` of the node `coord` names, in the
    /// writer's own list, which the caller gives back.
    fn levels_along(&mut self, sources: &dyn crate::render::SourceTable, coord: crate::slot::NodeIdOrCoordinate<'_>, side: crate::options::Side) -> Vec<crate::render::EdgeLevel> {
        let mut levels = std::mem::take(&mut self.edge_levels);
        levels.clear();
        sources.for_each_edge_level(coord, side, &mut |level| levels.push(level));
        levels
    }

    /// Places what the templates of the nodes along the start of `outer`
    /// write there ahead of `inner`, one of these nodes
    /// (`RenderSink::boundary`, which goes on to the last of them).
    fn boundary_above(&mut self, outer: crate::slot::NodeIdOrCoordinate<'_>, inner: crate::slot::NodeIdOrCoordinate<'_>) {
        let (Some(sources), Some(options)) = (self.sources, self.options) else {
            return;
        };
        let mut below = 0;
        sources.for_each_edge_level(inner, crate::options::Side::Before, &mut |_| below += 1);
        let levels = self.levels_along(sources, outer, crate::options::Side::Before);
        for pair in levels.windows(2).take(levels.len().saturating_sub(below)) {
            self.boundary_marks(options, pair[0], pair[1], crate::options::Side::Before);
        }
        self.edge_levels = levels;
    }

    /// Whether `arm` is a depth move. A boundary places none: the depth move
    /// it pairs with lies inside the coordinate's bytes, which keep their own
    /// indentation.
    fn moves_depth(&self, arm: crate::types::KindId) -> bool {
        self.table.is_some_and(|table| arm == table.indent || arm == table.dedent)
    }

    /// Writes a whitespace kind's arm: a depth move plus its line break for
    /// the depth arms, otherwise the arm's text as a seam of `strength`.
    fn site_mark(&mut self, kind: crate::types::KindId, strength: SeamStrength, flank: bool) {
        if kind == crate::types::KindId::BLANK {
            return;
        }
        debug_assert!(
            self.table.is_some(),
            "a render that resolves sites must attach a whitespace table"
        );
        let Some(table) = self.table else {
            return;
        };
        let Some(gap) = table.gap_of(kind).or_else(|| (kind == table.indent || kind == table.dedent).then_some(LayoutKinds::NEWLINE)) else {
            return;
        };
        if kind == table.dedent {
            crate::render::RenderSink::dedent(self, gap);
            return;
        }
        if kind == table.indent {
            crate::render::RenderSink::indent(self);
        }
        self.merge_payload(Payload { set: gap, pick: gap }, strength, flank);
    }

    /// The seam one side of a kind's edge writes: the node's stamp when it
    /// carries one, else the kind's edge row; none for a kind with no edge
    /// site on that side.
    fn edge_seam(&self, kind: crate::types::KindId, side: crate::options::Side, stamped: Option<crate::options::EdgeArm>) -> Option<crate::slot::SeamArm> {
        debug_assert!(self.options.is_some(), "a render that writes kind edges must attach the resolved options");
        self.options?.edge_arm(kind, side, stamped, None)
    }

    /// The grammar root's edge at the top of a render: the render's own flank
    /// at its start or its end, which decides its gap outright instead of
    /// merging with the node edges it meets there, and which a later mark
    /// never replaces. Only the render's outermost node takes it
    /// (`root_edge`, at most one frame open): a node of the root kind nested
    /// inside another, such as a regex group's pattern, meets its neighbours
    /// as any edge does, or writes nothing on a flank side. A seam a
    /// lexed token's own pattern spells (`SeamToken::Lexeme`) floors it, a
    /// document's end included: that whitespace lies inside the token's span,
    /// so no gap after the token stands for it. So does a line-terminated
    /// entry's break, since without that break what follows would read as
    /// the entry's text, but not at a document's end (its `After` edge),
    /// where only the root's trailing entries follow, which start a new line
    /// all the same (`write_deferred`); a break the line already ended
    /// satisfies one line break of the edge. A line continuation held at that
    /// gap already ends the line, so it stands.
    ///
    /// `flank` is the blank space of the file's end the edge stands for, which
    /// is written in place of the gap's own text.
    fn render_flank(&mut self, side: crate::options::Side, arm: crate::types::KindId, strength: SeamStrength, flank: Option<&'a [u8]>) {
        let Some(table) = self.table else {
            return;
        };
        let Some(gap) = table.gap_of(arm) else {
            return;
        };
        let end = self.document && side == crate::options::Side::After;
        let floor = self.seam_token == Some(SeamToken::Lexeme) || (!end && self.line_end_held == Some(crate::render::LineHold::Terminated) && self.held_breaks());
        self.root_flank = None;
        if !(floor && self.seam.is_some_and(|held| held >= gap.rank())) {
            self.set_payload(Payload { set: gap, pick: gap });
            if O::LAYS_OUT {
                self.seam_explicit = strength.is_explicit();
            }
            self.seam_strength = strength;
            self.seam_is_flank = false;
            self.seam_token = None;
            self.seam_template = false;
            self.seam_is_join = false;
            self.root_flank = flank;
        }
        self.seam_is_root = true;
    }

    fn merge_payload(&mut self, payload: Payload, strength: SeamStrength, flank: bool) -> bool {
        if self.seam_is_root {
            return false;
        }
        let rank = Self::payload_rank(payload);
        let breaks = payload.pick.breaks();
        if self.glued.is_some_and(|glued| glued.refuses(strength == SeamStrength::Trivia, breaks)) {
            return false;
        }
        if O::LAYS_OUT {
            self.seam_explicit = (self.seam.is_some() && self.seam_explicit) || strength.is_explicit();
        }
        if let Some(current) = self.seam {
            let keeps = match strength.weight().cmp(&self.seam_strength.weight()) {
                std::cmp::Ordering::Less => true,
                std::cmp::Ordering::Greater => false,
                std::cmp::Ordering::Equal if flank != self.seam_is_flank => self.seam_is_flank,
                std::cmp::Ordering::Equal => current >= rank,
            };
            let widens_held_break = self.line_end_held.is_some() && breaks && rank > current;
            let drops_held_break = self.line_end_held.is_some() && !breaks && self.held_breaks();
            if (keeps && !widens_held_break) || drops_held_break {
                return false;
            }
        }
        let strength = if self.line_end_held.is_some() { strength.or_heavier(self.seam_strength) } else { strength };
        if self.glued.is_some() {
            self.tail = None;
        }
        self.set_payload(payload);
        self.seam_strength = strength;
        self.seam_is_flank = flank;
        self.seam_template = false;
        self.seam_is_join = false;
        true
    }

    /// One mark-free run of text from the caller, written as `how` says:
    /// flushes any held seam payload first, then writes the text itself.
    fn write_chunk(&mut self, s: &[u8], how: Write<'_>) {
        if s.is_empty() {
            return;
        }
        let join = std::mem::take(&mut self.join_pending);
        self.tight |= self.glued.take().is_some_and(|glued| glued != Glued::Replaced);
        if self.deferring.is_some() {
            self.glued_open.get_or_insert(false);
        }
        if self.breaks_line(s) {
            self.write_deferred(true);
        }
        self.meet_text_break(s);
        let breaks = self.flush_seam();
        if std::mem::take(&mut self.indent_lazy) && breaks {
            self.indent_pending = true;
        }
        self.join_at = join;
        self.write_as(s, how);
        self.join_at = crate::render::JoinArm::NONE;
        if self.joins_text() {
            self.indent_lazy = std::mem::take(&mut self.indent_pending) && s.ends_with(b"\n");
        }
        self.leaf_leading = None;
        self.flushed_template = None;
    }

    /// Writes a leaf's text `s` as `how` says, and ends the leaf
    /// (`RenderSink::text_bytes`, `RenderSink::layout_text_bytes`).
    fn leaf_text(&mut self, s: &[u8], how: Write<'_>) {
        self.write_chunk(s, how);
        if !s.is_empty() {
            self.own_gap = false;
        }
        if !s.is_empty() || self.leaf_open {
            self.end_leaf();
        }
    }

    /// Writes a leaf's text `s`, which ends in layout
    /// (`line_endings::ends_in_layout`, `leaf_text`).
    fn layout_bytes(&mut self, s: &[u8]) {
        self.probe_text(s);
        let (text, exact) = crate::line_endings::ends_in_layout(s);
        self.leaf_text(&text, Write::of(exact.as_deref()));
    }

    /// Whether the grammar lets `site` hold a line break.
    fn admits_break(&self, site: crate::types::SiteId) -> bool {
        let (Some(options), Some(table)) = (self.options, self.table) else {
            return false;
        };
        (options.allowed)(site)
            .iter()
            .any(|&kind| kind == table.indent || kind == table.dedent || table.gap_of(kind).is_some_and(|gap| gap.has(LayoutKinds::NEWLINE)))
    }

    /// Ends the render: a seam payload still held has nothing after it, so
    /// it is dropped, as a payload held before the first text is. A seam
    /// lies between two things; a node rendered on its own carries no edge
    /// whitespace. The grammar root is the exception: its edges are the
    /// render's own flanks, so a seam its after edge marked is written here,
    /// as its before edge is written at the start. A payload a whitespace
    /// token contributed is written out too: the token is part of the node.
    /// So is the break a line-terminated trivia entry left, except at a
    /// document's end: the break holds for the text after the entry, and a
    /// fragment's output may be followed by more, while a document's is not.
    /// The root render calls this once, after the last `write_str`.
    pub fn finish(&mut self) -> std::fmt::Result {
        self.write_deferred(false);
        if let Some(placed) = self.copies.as_mut() {
            placed.end = self.inner.written().unwrap_or(usize::MAX);
        }
        let held_terminated = self.line_end_held == Some(crate::render::LineHold::Terminated) && self.held_breaks();
        if self.seam_token.is_some() || self.seam_is_root || (held_terminated && !self.document) {
            self.flush_seam();
        }
        self.clear_payload();
        self.tail = None;
        debug_assert_eq!(self.depth.at_end().depth(), 0, "a render must dedent every indent it opens");
        self.inner.finish();
        Ok(())
    }
}

impl<O: Output + ?Sized> crate::render::RenderSink for SpacingWriter<'_, O> {
    fn join_arm(&mut self, arm: crate::render::JoinArm) {
        self.join_pending = self.join_pending.or(arm);
    }

    fn joins_next(&mut self) {
        self.joins_next = crate::render::TokenEnds::ALL;
    }

    fn text_bytes(&mut self, s: &[u8]) -> crate::render::RenderResult {
        if self.swallow_cr {
            return crate::render::RenderSink::layout_text_bytes(self, s);
        }
        self.probe_text(s);
        self.leaf_text(s, Write::Exact);
        Ok(())
    }

    fn layout_text_bytes(&mut self, s: &[u8]) -> crate::render::RenderResult {
        self.layout_bytes(if self.swallow_cr { crate::line_endings::without_swallowed_cr(s) } else { s });
        Ok(())
    }

    fn error_text_bytes(&mut self, s: &[u8], facts: &crate::byte_facts::ByteFacts) -> crate::render::RenderResult {
        if let Some(placed) = self.copies.as_mut() {
            placed.uncopied |= !s.is_empty();
        }
        if !self.splits(facts.spelling(), s) {
            return crate::render::RenderSink::text_bytes(self, s);
        }
        self.probe_text(s);
        let (mut out, mut exact) = (Vec::with_capacity(s.len()), Vec::new());
        crate::line_endings::layout_spelled_lf(s, 0, &facts.breaks(crate::types::Span::whole(s)), &mut out, &mut exact);
        self.leaf_text(&out, Write::Spans(&exact, 0));
        Ok(())
    }

    fn swallow_cr(&mut self, on: bool) -> bool {
        std::mem::replace(&mut self.swallow_cr, on)
    }

    fn verbatim(&mut self, before: Option<&[u8]>, text: &[u8], after: Option<&[u8]>) -> crate::render::RenderResult {
        self.probe_kind = None;
        let lands = self.seam.is_some() && (self.line_end_held.is_some() || !Glued::of(before).refuses(self.holds_entry(), self.held_breaks()));
        if !lands {
            self.clear_payload();
        }
        let opens_run = self.deferring.is_some() && self.glued_open.is_none();
        let before = if !opens_run && (lands || self.at_line_start()) { &b""[..] } else { before.unwrap_or_default() };
        let s = [before, text].concat();
        if !s.is_empty() {
            self.tight = true;
            if opens_run {
                self.glued_open = Some(true);
                self.open_before = before.len();
            }
        }
        if self.swallow_cr {
            self.layout_bytes(&s);
        } else {
            crate::render::RenderSink::text_bytes(self, &s)?;
        }
        if !s.is_empty() {
            self.joins_next = crate::render::TokenEnds::ALL;
        }
        self.glued = (!s.is_empty()).then_some(Glued::of(after));
        self.tail = after.filter(|run| !run.is_empty()).map(|run| Cow::Owned(crate::line_endings::to_internal(run).into_owned()));
        Ok(())
    }

    fn standalone_depth(&self, kind: crate::types::KindId) -> bool {
        self.frames.is_empty() && kind != crate::types::KindId::BLANK && self.moves_depth(kind)
    }

    fn enter_kind(&mut self, kind: crate::types::KindId) {
        let Some(probe) = self.probe else { return };
        let step = if self.probe_paused == 0 { probe.step(kind) } else { ProbeStep::Pause };
        let pauses = matches!(step, ProbeStep::Pause);
        if let ProbeStep::Hit(found) = step {
            self.probe_hit = self.probe_hit.or(Some(found));
        }
        self.probe_frames.push(pauses);
        if pauses {
            self.probe_paused += 1;
        }
    }

    fn exit_kind(&mut self) {
        if self.probe_frames.pop() == Some(true) {
            self.probe_paused -= 1;
        }
    }

    fn leaf_kind(&mut self, kind: crate::types::KindId) {
        if self.probe.is_some() {
            self.probe_kind = Some(kind);
        }
        if let Some((leading, trailing)) = self.table.and_then(|table| table.leaf_edges_of(kind)) {
            self.leaf_edges(leading, trailing);
            self.leaf_open = true;
        }
    }

    /// The next text is a leaf whose pattern takes layout of the kinds in
    /// `leading` before it and `trailing` after it. The held seam keeps only
    /// the kinds the leading edge takes; none left, it writes nothing. A seam
    /// a whitespace token wrote is required text and stays, and so does one
    /// that holds a line end.
    fn leaf_edges(&mut self, leading: LayoutKinds, trailing: LayoutKinds) {
        self.leaf_leading = Some(leading);
        if self.seam_token.is_none() && !self.seam_is_root && self.line_end_held.is_none() && self.seam.is_some() {
            let kept = self.seam_set.and(leading);
            if kept.is_empty() {
                self.clear_payload();
            } else if !kept.has(self.seam_pick) {
                self.seam_set = kept;
                self.seam_pick = kept.narrowest();
                self.seam = Some(self.seam_pick.rank());
            } else {
                self.seam_set = kept;
            }
        }
        self.leaf_trailing = Some(trailing);
        self.leaf_lexed = leading.0 & !LayoutKinds::TIGHT.0 == 0;
    }

    /// A site's arm: 0 is no arm — nothing is written and nothing changes —
    /// a depth move plus its line break for the depth arms, otherwise the
    /// arm's text as a seam. A writer with no table attached treats every
    /// other kind as unknown and writes nothing.
    fn site(&mut self, kind: crate::types::KindId) {
        self.site_with(kind, SeamStrength::Declared);
    }

    fn site_at(&mut self, site: crate::types::SiteId) {
        self.option_site(site, false);
    }

    fn edge(&mut self, kind: crate::types::KindId, side: crate::options::Side, stamped: Option<crate::options::EdgeArm>) {
        if let Some(seam) = self.edge_seam(kind, side, stamped) {
            self.seam_arm(seam);
        }
    }

    fn root_edge(&mut self, kind: crate::types::KindId, side: crate::options::Side, stamped: Option<crate::options::EdgeArm>, flank: bool) {
        let Some(seam) = self.edge_seam(kind, side, stamped) else {
            return;
        };
        if self.frames.len() <= 1 {
            let flank = self.flanks[usize::from(side == crate::options::Side::After)].filter(|_| stamped.is_some());
            self.render_flank(side, seam.arm, seam.strength, flank);
        } else if !flank {
            self.seam_arm(seam);
        }
    }

    fn site_with(&mut self, kind: crate::types::KindId, strength: SeamStrength) {
        self.site_mark(kind, strength, false);
    }

    fn unsited_edge(&mut self, kind: crate::types::KindId, side: crate::options::Side, stamped: Option<crate::options::EdgeArm>) {
        let Some(crate::options::EdgeArm { arm, strength: Some(strength) }) = stamped else {
            return;
        };
        if self.options.is_some_and(|options| options.edge_arm(kind, side, None, None).is_some()) {
            return;
        }
        self.seam_arm(crate::slot::SeamArm { arm, strength });
    }

    fn separator_at(&mut self, site: crate::types::SiteId) {
        debug_assert!(self.options.is_some(), "a render that writes option sites must attach the resolved options");
        if let Some(options) = self.options {
            // `Named` weighs what `Declared` does and differs only in being
            // asked for, which only a layout reads.
            let strength = if O::LAYS_OUT && options.is_named(site) { SeamStrength::Named } else { SeamStrength::Declared };
            self.site_with(options.site_arm(site).arm, strength);
        }
    }

    fn list_open(&mut self, trailing_if_broken: bool) -> bool {
        if O::LAYS_OUT {
            self.inner.list_open();
        }
        let follows = O::LAYS_OUT || trailing_if_broken || !self.open_lists.is_empty();
        if follows {
            let broken = (!O::LAYS_OUT && trailing_if_broken).then_some(false);
            let gap_levels = self.levels();
            self.open_lists.push(OpenList { gap_levels, broken });
        }
        follows
    }

    fn list_gap(&mut self, place: crate::output::ListPlace, site: Option<crate::types::SiteId>) {
        let levels = self.levels();
        if let Some(list) = self.open_lists.last_mut() {
            list.gap_levels = levels;
        }
        if O::LAYS_OUT {
            let admits_break = site.is_some_and(|site| self.admits_break(site));
            self.inner.list_gap(place, admits_break);
        } else {
            self.own_gap = self.open_lists.last().is_some_and(|list| list.broken.is_some());
        }
    }

    fn list_close(&mut self) {
        if O::LAYS_OUT {
            self.inner.list_close();
        }
        self.open_lists.pop();
        self.own_gap = false;
    }

    /// The separator belongs right after the last item, ahead of the gap held
    /// there, so it is written without resolving that gap. A line comment's
    /// held line end resolves first, or the token would fall inside it.
    fn trailing_if_broken(&mut self, token: &str, tail: Option<crate::types::SiteId>) -> crate::render::RenderResult {
        if !O::LAYS_OUT && self.open_lists.last().and_then(|list| list.broken) != Some(true) {
            return Ok(());
        }
        self.write_deferred(false);
        if self.line_end_held.is_some() {
            self.flush_seam();
        }
        if O::LAYS_OUT {
            let admits_break = tail.is_some_and(|site| {
                self.admits_break(site) && !self.options.is_some_and(|options| options.site_arm(site).strength.is_explicit())
            });
            self.inner.trailing_if_broken(token, admits_break);
        } else {
            self.emit(token.as_bytes());
            self.note_written(token.as_bytes());
        }
        Ok(())
    }

    fn flank_at(&mut self, site: crate::types::SiteId) {
        self.option_site(site, true);
    }

    fn seam(&mut self, kinds: LayoutKinds) {
        let replaced = self.merge_seam(kinds);
        if replaced {
            self.seam_template = true;
        }
        if kinds.is_single() && kinds != LayoutKinds::TIGHT && self.seam.is_some() {
            self.seam_token.get_or_insert(SeamToken::Whitespace);
        }
    }

    fn lexeme_seam(&mut self, kinds: LayoutKinds) {
        crate::render::RenderSink::seam(self, kinds);
        if self.seam_token.is_some() {
            self.seam_token = Some(SeamToken::Lexeme);
        }
    }

    fn trivia_seam(&mut self, gap: LayoutKinds) {
        if gap.rank() >= LayoutKinds::BLANKLINE.rank() && self.seam.is_some_and(|current| current > gap.rank()) {
            return;
        }
        self.merge_payload(Payload { set: gap, pick: gap }, SeamStrength::Trivia, false);
        self.seam_token = self.seam.is_some().then_some(SeamToken::Whitespace);
    }

    fn trivia_join(&mut self, gap: LayoutKinds) {
        if self.glued.is_some_and(|glued| glued.refuses(false, gap.breaks())) {
            return;
        }
        let payload = Payload { set: gap, pick: gap };
        if self.merge_payload(payload, SeamStrength::Trivia, false) {
            self.seam_is_join = true;
        }
        self.seam_token = self.seam.is_some().then_some(SeamToken::Whitespace);
    }

    fn kind_of(&self, coord: crate::slot::NodeIdOrCoordinate<'_>) -> Option<crate::types::KindId> {
        match self.sources {
            Some(sources) => coord.kind_in(sources),
            None => match coord {
                crate::slot::NodeIdOrCoordinate::Coordinate(coord) => coord.kind,
                crate::slot::NodeIdOrCoordinate::NodeId { .. } => None,
            },
        }
    }

    fn stamp_of(&self, coord: crate::slot::NodeIdOrCoordinate<'_>) -> Option<crate::types::KindId> {
        match (coord, self.sources) {
            (crate::slot::NodeIdOrCoordinate::Coordinate(coord), _) => coord.kind,
            (at, Some(sources)) => sources.stamp_of(at),
            (_, None) => None,
        }
    }

    fn frames(&self, coord: crate::slot::NodeIdOrCoordinate<'_>) -> Result<crate::trivia::Frames, crate::render::RenderError> {
        let Some(sources) = self.sources else { return Ok(crate::trivia::Frames::default()) };
        let mut frames = sources.frames(coord);
        if let Some(options) = self.options {
            let ctx = crate::prepare::RenderContext::new(options, sources);
            for frame in frames.iter_mut() {
                frame.prepare(&ctx)?;
            }
        }
        Ok(frames)
    }

    #[cfg(feature = "arena")]
    fn render_record_entry(&mut self, record: crate::trivia::RecordRef) -> crate::render::RenderResult {
        let unreachable = || crate::render::RenderError::Record(crate::render::NO_ARENA);
        let (sources, options) = (self.sources.ok_or_else(unreachable)?, self.options.ok_or_else(unreachable)?);
        let from = self.deferring.as_ref().filter(|_| self.copies.is_some()).map(Vec::len);
        let written = sources.render_record_entry(record, options, self);
        if let (Some(from), Some(buffer)) = (from, &self.deferring) {
            let start = from + buffer[from..].iter().take_while(|&&byte| is_blank(byte)).count();
            if start < buffer.len() {
                self.deferring_entries.push(WrittenNode { node: crate::types::NodeId::record(record.at.0), out: start..buffer.len() });
            }
        }
        written
    }

    fn render_through_template(&mut self, at: crate::slot::NodeIdOrCoordinate<'_>) -> crate::render::RenderResult {
        let (Some(sources), Some(options)) = (self.sources, self.options) else { return Err(at.unknown().into()) };
        sources.render_through_template(at, options, sources, self)
    }

    fn is_built(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        self.sources.is_some_and(|sources| sources.is_built(at))
    }

    fn end_lines_after(&mut self, coord: crate::slot::NodeIdOrCoordinate<'_>) {
        let sources = self.sources;
        let stamp = crate::render::RenderSink::stamp_of(self, coord);
        let (mut first, mut error) = (true, false);
        if let Some(sources) = sources {
            sources.for_each_edge_level(coord, crate::options::Side::After, &mut |level| {
                let kind = match (first, stamp) {
                    (true, Some(stamp)) => stamp,
                    _ => level.grammar,
                };
                (first, error) = (false, level.grammar == crate::types::KindId::ERROR);
                crate::render::RenderSink::end_line_after(self, kind);
            });
            if let Some(kind) = sources.spelled_end_kind(coord) {
                crate::render::RenderSink::end_line_after(self, kind);
            }
            if error && coord.span(sources).zip(sources.byte_facts(coord)).is_some_and(|(span, facts)| facts.owes_break(span)) {
                crate::render::RenderSink::hold_line_end(self, crate::render::LineHold::Terminated);
            }
        }
        if first {
            if let Some(stamp) = stamp {
                crate::render::RenderSink::end_line_after(self, stamp);
            }
        }
    }

    fn boundary(&mut self, coord: crate::slot::NodeIdOrCoordinate<'_>, side: crate::options::Side) {
        let (Some(sources), Some(options)) = (self.sources, self.options) else {
            return;
        };
        let levels = self.levels_along(sources, coord, side);
        match side {
            crate::options::Side::Before => {
                for pair in levels.windows(2) {
                    self.boundary_marks(options, pair[0], pair[1], side);
                }
            }
            crate::options::Side::After => {
                if levels.last().is_some_and(|token| crate::render::RenderSink::kind_has(self, token.grammar, crate::options::KindFlags::JOINS_NEXT)) {
                    crate::render::RenderSink::joins_next(self);
                }
                self.token_seams(options, &levels);
                for pair in levels.windows(2).rev() {
                    self.boundary_marks(options, pair[0], pair[1], side);
                }
            }
        }
        self.edge_levels = levels;
    }

    fn slice(&mut self, coord: crate::slot::NodeIdOrCoordinate<'_>) -> crate::render::RenderResult {
        let sources = self.sources.ok_or_else(|| coord.unknown())?;
        let (source, span) = coord.located(sources)?;
        let (text, exact) = self.copied(coord, (source, span), sources);
        let kind = crate::render::RenderSink::kind_of(self, coord);
        self.open_leaf(kind);
        self.probe_slice(coord);
        let copy = match (&text, &exact) {
            (std::borrow::Cow::Borrowed(as_is), None) if !as_is.is_empty() => Some((as_is.as_ptr() as usize, as_is.as_ptr() as usize, as_is.len())),
            _ => None,
        };
        self.write_copy(copy, span.range().len(), |w| w.close_leaf(kind, &text, Write::of(exact.as_deref())));
        self.moved_depth(coord, sources, !text.is_empty());
        Ok(())
    }


    fn unit_text(&mut self, kind: crate::types::KindId, text: &[u8]) -> crate::render::RenderResult {
        self.open_leaf(Some(kind));
        if crate::render::RenderSink::kind_has(self, kind, crate::options::KindFlags::LAYOUT_BREAKS) {
            let (text, exact) = crate::line_endings::ends_in_layout(text);
            self.close_leaf(Some(kind), &text, Write::of(exact.as_deref()));
        } else {
            self.close_leaf(Some(kind), text, Write::Exact);
        }
        Ok(())
    }

    fn unit_seam(&mut self, kind: crate::types::KindId) {
        if let Some(seam) = self.options.and_then(|options| options.token_seam(kind)) {
            self.merge_seam(seam);
        }
    }

    fn open_frame(&mut self, origin: Option<crate::slot::NodeIdOrCoordinate<'_>>) {
        self.frames.push(Frame { origin: origin.map(crate::slot::NodeIdOrCoordinate::key), kind: origin.and_then(crate::slot::NodeIdOrCoordinate::own_kind), excess: self.excess, start: None, live: true, named: None, around: self.over, fills: None, runs: self.run_ends.len() });
        self.item_frame_opened();
    }

    fn close_frame(&mut self) {
        self.item_frame_closed();
        if let Some(frame) = self.frames.pop() {
            self.excess = frame.excess;
            let run = self.run_held().filter(|&run| run >= frame.runs);
            let end = self.last_own.and_then(|(end, _, frames)| (frames > self.frames.len()).then_some(end)).or(run.and(frame.start));
            if let (Some(node), true, Some(start), Some(end)) = (frame.named, frame.live, frame.start.filter(|&start| start != usize::MAX), end) {
                self.place_node(node, start..end, run);
            } else if frame.named.is_some() && frame.live && self.deferring.is_none() {
                self.leave_unplaced();
            }
        }
    }

    fn name_frame(&mut self, node: crate::types::NodeId) {
        if let Some(frame) = self.frames.last_mut().filter(|_| self.copies.is_some()) {
            frame.named = Some(node);
            frame.start = None;
            self.frame_marks = true;
        }
    }

    fn within_side(&mut self, begins: bool) {
        if self.copies.is_some() {
            self.sides = if begins { self.sides + 1 } else { self.sides.saturating_sub(1) };
        }
        if let Some(item) = self.items.last_mut().filter(|item| item.frames == 0) {
            item.in_side = begins;
        }
    }

    fn in_frame_of(&self, coord: crate::slot::NodeIdOrCoordinate<'_>) -> bool {
        let Some(frame) = self.frames.last() else { return false };
        let same_node = match (frame.origin, coord.key()) {
            (Some(Ok(one)), Ok(other)) => self.sources.map_or(one == other, |sources| sources.same_node(one, other)),
            (Some(Err(one)), Err(other)) => one == other,
            _ => false,
        };
        same_node && (frame.kind.is_none() || frame.kind != coord.own_kind())
    }

    fn layout_depth(&mut self, delta: i32) {
        self.excess += delta;
    }

    fn indent(&mut self) {
        let written = self.last.is_some() || self.deferring.is_some();
        self.depth.levels(self.sources).open(written);
    }

    fn dedent(&mut self, seam: LayoutKinds) {
        let levels = self.depth.levels(self.sources);
        if let depth::Closed::Level { armed } = levels.close() {
            let holds_trivia = self.seam.is_some() && self.seam_strength == SeamStrength::Trivia;
            if armed && !holds_trivia {
                self.clear_payload();
                return;
            }
        } else if levels.armed() {
            return;
        }
        if !seam.is_empty() {
            self.merge_seam(seam);
        }
    }

    fn ends_line(&self) -> bool {
        self.at_line_start()
    }

    fn pending_break(&self) -> bool {
        self.held_breaks()
    }

    fn at_body_start(&mut self) -> bool {
        self.depth.levels(self.sources).armed()
    }

    fn kind_has(&self, kind: crate::types::KindId, flag: crate::options::KindFlags) -> bool {
        self.options.is_some_and(|options| options.kind_has(kind, flag))
    }

    fn hold_line_end(&mut self, hold: crate::render::LineHold) {
        if !self.held_breaks() {
            self.merge_seam_with(LayoutKinds::NEWLINE, SeamStrength::Trivia);
        }
        self.line_end_held = self.line_end_held.max(Some(hold));
    }

    fn drop_held_breaks(&mut self) {
        if !self.held_breaks() || self.line_end_held.is_some() || self.seam_is_flank || self.at_line_start() || self.at_body_start() {
            return;
        }
        let set = self.seam_set.without_breaks();
        let set = if set.is_empty() { LayoutKinds::TIGHT } else { set };
        self.set_payload(Payload { set, pick: set.narrowest() });
    }

    fn take_blank_seam(&mut self) -> Option<crate::render::HeldSeam> {
        let blank = self.seam.is_some() && self.seam_strength == SeamStrength::Trivia && self.seam_pick.rank() >= LayoutKinds::BLANKLINE.rank();
        if !blank {
            return None;
        }
        let held = crate::render::RenderSink::take_seam(self);
        if self.line_end_held.is_some() {
            self.merge_seam_with(LayoutKinds::NEWLINE, SeamStrength::Trivia);
        }
        held
    }

    fn take_seam(&mut self) -> Option<crate::render::HeldSeam> {
        self.seam.take()?;
        let payload = self.take_payload();
        Some(crate::render::HeldSeam {
            kinds: payload.set,
            pick: payload.pick,
            strength: std::mem::replace(&mut self.seam_strength, SeamStrength::Fallback),
            explicit: self.seam_explicit,
            token: self.seam_token.take(),
            flank: std::mem::replace(&mut self.seam_is_flank, false),
            root: std::mem::replace(&mut self.seam_is_root, false),
        })
    }

    fn restore_seam(&mut self, held: crate::render::HeldSeam) {
        let held_breaks = held.pick.breaks();
        if crate::render::RenderSink::pending_break(self) && held_breaks {
            let rank = held.pick.rank();
            if self.seam.is_some_and(|current| rank > current) {
                self.set_payload(Payload { set: held.kinds, pick: held.pick });
                self.seam_is_flank = held.flank;
                self.seam_token = held.token.or(self.seam_token);
            }
            self.seam_explicit |= held.explicit;
            self.seam_strength = self.seam_strength.or_heavier(held.strength);
            self.seam_is_root |= held.root;
            return;
        }
        let was = (self.seam, self.seam_strength);
        self.merge_payload(Payload { set: held.kinds, pick: held.pick }, held.strength, held.flank);
        self.seam_explicit |= held.explicit && self.seam.is_some();
        if held.token.is_some() && (self.seam, self.seam_strength) != was {
            self.seam_token = held.token;
        }
        self.seam_is_root |= held.root && self.seam.is_some();
    }

    fn defer_trailing(
        &mut self,
        render: &mut dyn FnMut(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult,
    ) -> crate::render::RenderResult {
        if self.deferring.is_some() {
            return render(self);
        }
        let held = self.hold_context();
        self.deferring = Some(Vec::new());
        self.glued_open = None;
        self.open_before = 0;
        let result = render(self);
        let run = self.deferring.take().unwrap_or_default();
        let exact = std::mem::take(&mut self.deferring_exact);
        let entries = std::mem::take(&mut self.deferring_entries);
        let copies = std::mem::take(&mut self.deferring_copies);
        let end = self.seam.map(|_| (self.seam_strength, self.held_payload(), self.holds_entry() && !self.held_breaks()));
        let line_end = self.line_end_held.filter(|_| end.is_some());
        let glued = (self.glued_open.take() == Some(true), std::mem::take(&mut self.glued));
        let tail = self.tail.take();
        let open_before = std::mem::take(&mut self.open_before);
        self.restore_context(held);
        result?;
        if !run.is_empty() {
            let place = self.copies.is_some().then_some(self.run_ends.len());
            self.run_ends.extend(place.map(|_| None));
            self.deferred.push(DeferredRun { text: run, end, line_end, glued, open_before, tail, exact, entries, copies, place });
        }
        Ok(())
    }

    fn seat_trailing(&mut self) -> crate::render::RenderResult {
        self.write_deferred(true);
        Ok(())
    }

    fn splice(&mut self, base: crate::layout::BaseSlice<'_>, body: &mut dyn FnMut(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult) -> crate::render::RenderResult {
        if let Some(frame) = self.frames.last_mut().filter(|frame| frame.named.is_some() && frame.named == base.at.key().ok()) {
            frame.start = None;
            self.frame_marks = true;
        }
        let Some(sources) = self.sources.filter(|sources| !sources.reads_templates()) else { return body(self) };
        let slice = self.base_slice(base, sources)?;
        let anew = base.rows.whole || splice::adds_to_line(base.rows, slice.1, slice.2) && {
            let opened = self.depth.levels(self.sources).armed();
            self.adds_lines(sources, opened, (base.at, slice.1, slice.2), body)?
        };
        if anew {
            return body(self);
        }
        self.item_spliced();
        let followed = self.node_begin();
        let written = splice::Splice::write(self, sources, slice, base.rows, body);
        self.node_end(followed);
        written
    }

    fn splice_slot(&mut self, base: crate::layout::BaseSlice<'_>, slot: &str, item: crate::types::ItemIndex, body: &mut dyn FnMut(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult) -> crate::render::RenderResult {
        let followed = self.item_begin(base.at, slot, item);
        let written = body(self);
        self.item_end(followed);
        written
    }
}

#[cfg(test)]
mod word_matcher_tests {
    use super::*;
    use crate::render::RenderSink;

    fn spaced(parts: &[&str]) -> String {
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident());
        for p in parts {
            w.text(p).unwrap();
        }
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn word_word_seam_inserts() {
        assert_eq!(spaced(&["pub", "fn"]), "pub fn");
    }

    #[test]
    fn a_bad_sequence_at_a_join_s_edge_is_read_as_a_replacement_character() {
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident());
        for part in [&b"a\xff"[..], b"b", b"c", b"\xe2\x82", b"d"] {
            w.text(part).unwrap();
        }
        w.finish().unwrap();
        assert_eq!(String::from_utf8_lossy(&out), "a\u{FFFD}b c\u{FFFD}d");
    }

    #[test]
    fn word_punct_seam_does_not_insert() {
        assert_eq!(spaced(&["pub", "("]), "pub(");
        assert_eq!(spaced(&[")", "foo"]), ")foo");
    }

    #[test]
    fn existing_space_is_inert() {
        assert_eq!(spaced(&["fn ", "main"]), "fn main");
    }

    #[test]
    fn newline_seam_does_not_insert() {
        assert_eq!(spaced(&["x = 1\n", "y"]), "x = 1\ny");
    }

    #[test]
    fn empty_write_keeps_context() {
        assert_eq!(spaced(&["pub", "", "fn"]), "pub fn");
    }

    #[test]
    fn digits_and_underscore_are_word() {
        assert_eq!(spaced(&["x1", "y2"]), "x1 y2");
        assert_eq!(spaced(&["_a", "_b"]), "_a _b");
    }

    // A small join-pair set matching rust's `..=`/`=>` token transitions —
    // enough to exercise seam behavior without depending on the real emitted
    // per-grammar table.
    pub(super) fn with_range_arrow_pairs() -> WordMatcher {
        WordMatcher::new(default_ascii_table(), char::is_alphanumeric)
            .with_join_pairs(&[(b'.', b'='), (b'=', b'>')])
    }

    // Every write armed on both sides, so only the pair table decides.
    fn spaced_with(word: &WordMatcher, parts: &[&str]) -> String {
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, word);
        for p in parts {
            w.join_arm(crate::render::JoinArm::BOTH);
            w.text(p).unwrap();
        }
        String::from_utf8(out).unwrap()
    }

    fn joined(word: &WordMatcher, left: (crate::render::JoinArm, &str), right: (crate::render::JoinArm, &str)) -> String {
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, word);
        w.join_arm(left.0);
        w.text(left.1).unwrap();
        w.join_arm(right.0);
        w.text(right.1).unwrap();
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn a_join_pair_spaces_only_where_the_left_write_joins_next_and_the_right_joins_previous() {
        use crate::render::JoinArm;
        let word = with_range_arrow_pairs();
        assert_eq!(joined(&word, (JoinArm::NEXT, ".."), (JoinArm::PREVIOUS, "=>")), ".. =>");
        assert_eq!(joined(&word, (JoinArm::NONE, ".."), (JoinArm::PREVIOUS, "=>")), "..=>");
        assert_eq!(joined(&word, (JoinArm::NEXT, ".."), (JoinArm::NONE, "=>")), "..=>");
        assert_eq!(joined(&word, (JoinArm::PREVIOUS, ".."), (JoinArm::NEXT, "=>")), "..=>");
    }

    #[test]
    fn a_place_arms_a_write_that_ends_in_punctuation_and_a_token_that_ends_in_a_word_character_says_it_joins() {
        use crate::render::JoinArm;
        let word = WordMatcher::new(default_ascii_table(), char::is_alphanumeric).with_join_pairs(&[(b'1', b'.')]);
        let before_a_dot = |text: &str, joins: bool| {
            let mut out = Vec::new();
            let mut w = SpacingWriter::new(&mut out, &word);
            w.join_arm(JoinArm::NEXT);
            w.text(text).unwrap();
            if joins {
                w.joins_next();
            }
            w.join_arm(JoinArm::PREVIOUS);
            w.text(".").unwrap();
            String::from_utf8(out).unwrap()
        };
        assert_eq!(before_a_dot("a1", false), "a1.");
        assert_eq!(before_a_dot("1", true), "1 .");
    }

    #[test]
    fn a_trailing_run_written_later_leaves_both_marks_of_the_join_before_it() {
        use crate::render::JoinArm;
        let word = WordMatcher::new(default_ascii_table(), char::is_alphanumeric).with_join_pairs(&[(b'1', b'.'), (b'+', b'+')]);
        let written = |token: &str, next: &str, arm_first: bool| {
            let mut out = Vec::new();
            let mut w = SpacingWriter::new(&mut out, &word);
            w.text(token).unwrap();
            w.joins_next();
            if arm_first {
                w.join_arm(JoinArm::PREVIOUS);
            }
            w.defer_trailing(&mut |w| w.text("/*c*/")).unwrap();
            if !arm_first {
                w.join_arm(JoinArm::PREVIOUS);
            }
            w.text(next).unwrap();
            w.seat_trailing().unwrap();
            w.finish().unwrap();
            String::from_utf8(out).unwrap()
        };
        for arm_first in [false, true] {
            assert_eq!(written("1", ".", arm_first), "1 . /*c*/");
            assert_eq!(written("+", "+", arm_first), "+ + /*c*/");
        }
    }

    #[test]
    fn an_arm_that_names_its_tokens_ends_joins_next_only_after_them() {
        use crate::render::JoinArm;
        let word = with_range_arrow_pairs().with_join_pairs(&[(b'.', b'='), (b'&', b'&')]);
        let dots = JoinArm::NEXT.ending(".");
        assert_eq!(joined(&word, (dots, ".."), (JoinArm::PREVIOUS, "=>")), ".. =>");
        assert_eq!(joined(&word, (dots, "&"), (JoinArm::PREVIOUS, "&")), "&&");
        assert_eq!(joined(&word, (JoinArm::NEXT, "&"), (JoinArm::PREVIOUS, "&")), "& &");
        assert_eq!(joined(&word, (dots.or(JoinArm::NEXT.ending("&")), "&"), (JoinArm::PREVIOUS, "&")), "& &");
        assert_eq!(joined(&word, (JoinArm::BOTH.ending("&"), ".."), (JoinArm::PREVIOUS, "=>")), "..=>");
    }

    #[test]
    fn the_token_after_an_error_its_source_does_not_place_is_spaced_where_the_two_would_join() {
        use crate::render::{JoinArm, Render};
        let word = with_range_arrow_pairs();
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, &word);
        crate::trivia::TriviaText::of(crate::types::KindId::ERROR, "..").render(&mut w).unwrap();
        w.join_arm(JoinArm::PREVIOUS);
        w.text("=>").unwrap();
        assert_eq!(String::from_utf8_lossy(&out), ".. =>");
    }

    #[test]
    fn arms_before_one_write_combine_the_write_takes_them_and_an_empty_write_leaves_them() {
        use crate::render::JoinArm;
        let word = with_range_arrow_pairs();
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, &word);
        w.join_arm(JoinArm::NEXT);
        w.text("").unwrap();
        w.text("..").unwrap();
        w.join_arm(JoinArm::PREVIOUS);
        w.join_arm(JoinArm::NONE);
        w.text("=>").unwrap();
        w.text("..").unwrap();
        w.text("=>").unwrap();
        assert_eq!(String::from_utf8_lossy(&out), ".. =>..=>");
    }

    #[test]
    fn literal_merge_seam_inserts() {
        let word = with_range_arrow_pairs();
        // `d..` (bare range-to-end pattern) immediately followed by `=>`
        // would re-lex as `..=` + a dangling `>` without this insert — the
        // `.`→`=` transition exists inside the `..=` token.
        assert_eq!(spaced_with(&word, &["..", "=>"]), ".. =>");
    }

    #[test]
    fn non_merge_symbol_seam_does_not_insert() {
        let word = with_range_arrow_pairs();
        // Differing punctuation whose transition occurs in NO token stays
        // tight: `>` then `.` (method call on a generic result) cannot
        // extend any munch.
        assert_eq!(spaced_with(&word, &[">", "."]), ">.");
    }

    #[test]
    fn identical_symbol_seam_outside_the_pairs_does_not_insert() {
        let word = with_range_arrow_pairs();
        // Closing nested generics (`Vec<Vec<T>>`) stays tight: `>>` begins
        // nothing that can follow a `>`, so `>|>` is never a derived pair.
        assert_eq!(spaced_with(&word, &[">", ">"]), ">>");
    }

    #[test]
    fn identical_symbol_pair_inserts() {
        // `-|-` is a pair when `--` can begin what follows a unary `-`:
        // `- -x` and `- --x` must not re-lex as a decrement.
        let word = WordMatcher::new(default_ascii_table(), char::is_alphanumeric)
            .with_join_pairs(&[(b'-', b'-')]);
        assert_eq!(spaced_with(&word, &["-", "-", "x"]), "- -x");
        assert_eq!(spaced_with(&word, &["-", "--", "x"]), "- --x");
        assert_eq!(spaced_with(&word, &["-", "x"]), "-x");
        assert_eq!(spaced_with(&word, &["+", "+"]), "++");
    }

    #[test]
    fn symbol_word_seam_does_not_insert() {
        let word = with_range_arrow_pairs();
        assert_eq!(spaced_with(&word, &["=>", "a"]), "=>a");
        assert_eq!(spaced_with(&word, &["pub", "("]), "pub(");
    }

    #[test]
    fn default_matcher_has_no_join_pairs() {
        // WordMatcher::default_ident() carries an empty pair set —
        // grammars opt in via with_join_pairs at emit time.
        assert_eq!(spaced_with(WordMatcher::default_ident(), &["..", "=>"]), "..=>");
    }
}

#[cfg(test)]
mod sink_tests {
    use crate::types::KindId;
    use super::*;
    use crate::render::{RenderSink, WhitespaceTable};

    const TIGHT: KindId = KindId(1);
    const SPACE: KindId = KindId(2);
    const NEWLINE: KindId = KindId(3);
    const BLANK: KindId = KindId(4);
    const INDENT: KindId = KindId(5);
    const DEDENT: KindId = KindId(6);
    /// A leaf whose pattern takes no layout on either side.
    const LEXED: KindId = KindId(7);
    fn text_of(kind: KindId) -> &'static str {
        match kind {
            TIGHT => "",
            SPACE => " ",
            NEWLINE => "\n",
            BLANK => "\n\n",
            INDENT | DEDENT => "\n",
            _ => "",
        }
    }
    const TABLE: WhitespaceTable = WhitespaceTable {
        text_of,
        indent: INDENT,
        dedent: DEDENT, leaf_edges: &[0, 0, 0, 0, 0, 0, 0, 0x0101], gaps: &[(1, KindId(1)), (2, KindId(2)), (8, KindId(3)), (16, KindId(4))]
    };

    fn run(f: impl FnOnce(&mut SpacingWriter<'_>)) -> String {
        let mut s = Vec::new();
        let mut w = SpacingWriter::new(&mut s, WordMatcher::default_ident())
            .with_table(&TABLE)
            .with_indent("  ");
        f(&mut w);
        w.finish().unwrap();
        String::from_utf8(s).unwrap()
    }

    #[test]
    fn a_word_hazard_gets_a_space_and_a_leaf_taking_no_space_suppresses_it() {
        assert_eq!(
            run(|w| {
                w.text("let").unwrap();
                w.text("x").unwrap();
            }),
            "let x"
        );
        assert_eq!(
            run(|w| {
                w.text("let").unwrap();
                w.leaf_edges(crate::layout_kinds::LayoutKinds::TIGHT, crate::layout_kinds::LayoutKinds::ALL);
                w.text("x").unwrap();
            }),
            "letx"
        );
    }

    #[test]
    fn seams_coalesce_to_the_widest_and_drop_at_the_edges() {
        assert_eq!(
            run(|w| {
                w.site(NEWLINE);
                w.text("a").unwrap();
                w.site(SPACE);
                w.site(BLANK);
                w.text("b").unwrap();
                w.site(NEWLINE);
            }),
            "a\n\nb"
        );
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.seam(crate::layout_kinds::LayoutKinds::SPACE);
                w.text("b").unwrap();
            }),
            "a\nb"
        );
    }

    #[test]
    fn a_trivia_seam_replaces_the_gap_default_whatever_its_width() {
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.trivia_seam(crate::layout_kinds::LayoutKinds::SPACE);
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("b").unwrap();
            }),
            "a b"
        );
        assert_eq!(
            run(|w| {
                w.text("{").unwrap();
                w.indent();
                w.trivia_seam(crate::layout_kinds::LayoutKinds::BLANKLINE);
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("}").unwrap();
            }),
            "{\n\n}"
        );
    }


    #[test]
    fn a_token_seam_coalesces_but_survives_the_end() {
        assert_eq!(
            run(|w| {
                w.text("pass").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.site(NEWLINE);
            }),
            "pass\n"
        );
        assert_eq!(
            run(|w| {
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("a").unwrap();
            }),
            "\na"
        );
    }

    #[test]
    fn a_tight_site_between_a_same_char_pair_still_gets_the_space() {
        let word = WordMatcher::new(default_ascii_table(), char::is_alphanumeric)
            .with_join_pairs(&[(b'-', b'-')]);
        let mut s = Vec::new();
        let mut w = SpacingWriter::new(&mut s, &word).with_table(&TABLE);
        w.join_arm(crate::render::JoinArm::BOTH);
        w.text("-").unwrap();
        w.site(TIGHT);
        w.join_arm(crate::render::JoinArm::BOTH);
        w.text("-").unwrap();
        w.site(TIGHT);
        w.text("x").unwrap();
        w.finish().unwrap();
        assert_eq!(String::from_utf8_lossy(&s), "- -x");
    }

    #[test]
    fn a_tight_site_holds_a_seam_that_still_gets_the_lexical_space() {
        assert_eq!(
            run(|w| {
                w.text("let").unwrap();
                w.site(TIGHT);
                w.text("x").unwrap();
            }),
            "let x"
        );
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.site(KindId(0));
                w.text("b").unwrap();
            }),
            "a b"
        );
    }

    #[test]
    fn two_opens_at_one_position_open_one_depth_and_their_closes_return_to_it() {
        assert_eq!(
            run(|w| {
                w.text("{").unwrap();
                w.indent();
                w.indent();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("a").unwrap();
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("}").unwrap();
            }),
            "{\n  a\n}"
        );
    }

    #[test]
    fn opens_at_two_positions_open_two_depths_and_close_both() {
        assert_eq!(
            run(|w| {
                w.text("a:").unwrap();
                w.indent();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("b:").unwrap();
                w.indent();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("c").unwrap();
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("d").unwrap();
            }),
            "a:\n  b:\n    c\nd"
        );
    }

    #[test]
    fn a_depth_site_indents_and_a_dedent_before_any_text_leaves_a_body_bare() {
        assert_eq!(
            run(|w| {
                w.text("{").unwrap();
                w.site(INDENT);
                w.text("a").unwrap();
                w.site(DEDENT);
                w.text("}").unwrap();
            }),
            "{\n  a\n}"
        );
        assert_eq!(
            run(|w| {
                w.text("{").unwrap();
                w.site(INDENT);
                w.site(DEDENT);
                w.text("}").unwrap();
            }),
            "{}"
        );
        assert_eq!(
            run(|w| {
                w.text("{").unwrap();
                w.indent();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("a").unwrap();
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("}").unwrap();
            }),
            "{\n  a\n}"
        );
    }

    #[test]
    fn nested_indentation_stacks_and_a_dedented_indent_leaves_the_body_bare() {
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.indent();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("b").unwrap();
                w.indent();
                w.seam(crate::layout_kinds::LayoutKinds::BLANKLINE);
                w.text("c").unwrap();
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("d").unwrap();
            }),
            "a\n  b\n\n    c\nd"
        );
    }

    #[test]
    fn ends_line_reports_the_last_byte() {
        let mut s = Vec::new();
        let mut w = SpacingWriter::new(&mut s, WordMatcher::default_ident()).with_table(&TABLE);
        assert!(w.ends_line());
        w.text("a").unwrap();
        assert!(!w.ends_line());
        w.text("\n").unwrap();
        assert!(w.ends_line());
    }

    #[test]
    fn a_cancelled_indent_drops_the_dedent_seam_that_follows_it() {
        assert_eq!(
            run(|w| {
                w.text("{").unwrap();
                w.indent();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("}").unwrap();
            }),
            "{}"
        );
        assert_eq!(
            run(|w| {
                w.text("{").unwrap();
                w.indent();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("a").unwrap();
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("}").unwrap();
            }),
            "{\n  a\n}"
        );
    }

    #[test]
    fn a_leaf_trailing_edge_ends_with_the_next_text() {
        use crate::layout_kinds::LayoutKinds as K;
        assert_eq!(
            run(|w| {
                w.text("let s = ").unwrap();
                w.leaf_edges(K::TIGHT, K::TIGHT);
                w.text("a").unwrap();
                w.text(";").unwrap();
                w.seam(K::NEWLINE);
                w.seam(K::SEPARATING);
                w.text("b").unwrap();
            }),
            "let s = a;\nb"
        );
    }

    /// What an indented `a` that ends in a line break, then `gap`, then `b`
    /// write.
    fn after_a_line_break(gap: impl Fn(&mut dyn crate::render::RenderSink)) -> String {
        run(|w| {
            w.text("{").unwrap();
            w.indent();
            w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
            w.text("a\n").unwrap();
            gap(w);
            w.text("b").unwrap();
            w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
            w.text("}").unwrap();
        })
    }

    #[test]
    fn a_tight_gap_takes_no_indentation() {
        use crate::layout_kinds::LayoutKinds as K;
        assert_eq!(after_a_line_break(|_| {}), "{\n  a\n  b\n}");
        assert_eq!(after_a_line_break(|w| w.seam(K::TIGHT)), "{\n  a\nb\n}");
        assert_eq!(
            after_a_line_break(|w| {
                w.seam(K::TIGHT);
                w.seam(K::NEWLINE);
            }),
            "{\n  a\n  b\n}",
            "a line break asked for in the same gap wins"
        );
    }

    #[test]
    fn text_that_takes_no_layout_before_it_is_never_indented() {
        use crate::layout_kinds::LayoutKinds as K;
        assert_eq!(after_a_line_break(|w| w.leaf_edges(K::ALL, K::ALL)), "{\n  a\n  b\n}");
        assert_eq!(after_a_line_break(|w| w.leaf_edges(K::TIGHT, K::ALL)), "{\n  a\nb\n}");
        assert_eq!(
            after_a_line_break(|w| {
                w.text("c").unwrap();
                w.seam(K::NEWLINE);
                w.leaf_edges(K::TIGHT, K::ALL);
            }),
            "{\n  a\n  c\nb\n}",
            "nor after a line break its template requires"
        );
    }

    /// A way a comment's line end reaches the writer, by its name.
    type Way<'w> = (&'w str, &'w dyn Fn(&mut SpacingWriter<'_>));

    #[test]
    fn what_follows_a_comment_that_ended_its_line_is_indented_across_a_tight_gap() {
        use crate::layout_kinds::LayoutKinds as K;
        use crate::render::RenderSink;
        let block = |comment: &dyn Fn(&mut SpacingWriter<'_>)| {
            run(|w| {
                w.text("{").unwrap();
                w.indent();
                w.seam(K::NEWLINE);
                w.text("a").unwrap();
                comment(w);
                w.seam(K::TIGHT);
                w.text("b").unwrap();
                w.dedent(K::NEWLINE);
                w.text("}").unwrap();
            })
        };
        let held = crate::render::LineHold::Terminated;
        let ways: [Way<'_>; 5] = [
            ("its line end alone", &|w| {
                w.text(" /// c\n").unwrap();
                w.hold_line_end(held);
            }),
            ("a line break its edge asked for", &|w| {
                w.text(" /// c\n").unwrap();
                w.seam(K::NEWLINE);
                w.hold_line_end(held);
            }),
            ("a gap set aside and put back", &|w| {
                w.text(" /// c\n").unwrap();
                w.trivia_seam(K::NEWLINE);
                let gap = w.take_seam().unwrap();
                w.restore_seam(gap);
            }),
            ("a trailing run's line end", &|w| {
                w.defer_trailing(&mut |w| {
                    w.text("/// c\n")?;
                    w.hold_line_end(held);
                    Ok(())
                })
                .unwrap();
                w.seat_trailing().unwrap();
            }),
            ("a trailing run's gap", &|w| {
                w.defer_trailing(&mut |w| {
                    w.text("/// c\n")?;
                    w.trivia_seam(K::NEWLINE);
                    Ok(())
                })
                .unwrap();
                w.seat_trailing().unwrap();
            }),
        ];
        let written = ways.map(|(way, comment)| (way, block(comment)));
        assert_eq!(written, ways.map(|(way, _)| (way, "{\n  a /// c\n  b\n}".to_owned())));
    }

    #[test]
    fn text_that_takes_no_layout_before_it_still_leaves_the_line_a_comment_ended() {
        use crate::layout_kinds::LayoutKinds as K;
        let after = |comment: &str| {
            run(|w| {
                w.text(comment).unwrap();
                w.hold_line_end(crate::render::LineHold::Terminated);
                w.leaf_edges(K::TIGHT, K::ALL);
                w.text("b").unwrap();
            })
        };
        assert_eq!(after("// c"), "// c\nb");
        assert_eq!(after("/// c\n"), "/// c\nb");
    }

    #[test]
    fn a_line_break_a_joined_text_ends_in_starts_an_indented_line_only_when_its_gap_asks() {
        use crate::layout_kinds::LayoutKinds as K;
        let after_an_escape = |gap: Option<K>| {
            run(|w| {
                w.text("{").unwrap();
                w.indent();
                w.seam(K::NEWLINE);
                w.text("\"\\").unwrap();
                w.seam(K::TIGHT);
                w.text("\n").unwrap();
                if let Some(gap) = gap {
                    w.seam(gap);
                }
                w.text("b").unwrap();
                w.dedent(K::NEWLINE);
                w.text("}").unwrap();
            })
        };
        assert_eq!(after_an_escape(None), "{\n  \"\\\nb\n}");
        assert_eq!(after_an_escape(Some(K::TIGHT)), "{\n  \"\\\nb\n}");
        assert_eq!(after_an_escape(Some(K::SPACE)), "{\n  \"\\\n b\n}");
        assert_eq!(after_an_escape(Some(K::NEWLINE)), "{\n  \"\\\n  b\n}");
        assert_eq!(after_an_escape(Some(K::BLANKLINE)), "{\n  \"\\\n\n  b\n}");
    }

    #[test]
    fn a_level_opened_before_any_text_indents_nothing() {
        use crate::layout_kinds::LayoutKinds as K;
        let list = |w: &mut SpacingWriter<'_>| {
            w.indent();
            w.merge_seam(K::NEWLINE);
            w.text("a").unwrap();
            w.seam(K::NEWLINE);
            w.text("{").unwrap();
            w.indent();
            w.seam(K::NEWLINE);
            w.text("b").unwrap();
            w.dedent(K::NEWLINE);
            w.text("}").unwrap();
            w.dedent(K::NEWLINE);
        };
        assert_eq!(run(list), "a\n{\n  b\n}", "alone, with no break after it");
        assert_eq!(
            run(|w| {
                list(w);
                w.text("z").unwrap();
            }),
            "a\n{\n  b\n}\nz",
            "the text after it starts a line"
        );
        assert_eq!(
            run(|w| {
                w.text("[").unwrap();
                list(w);
                w.text("]").unwrap();
            }),
            "[\n  a\n  {\n    b\n  }\n]",
            "after text it counts"
        );
        assert_eq!(
            run(|w| {
                w.indent();
                list(w);
                w.dedent(K::NEWLINE);
                w.text("z").unwrap();
            }),
            "a\n{\n  b\n}\nz",
            "two that open at the same place"
        );
    }

    #[test]
    fn a_line_break_the_text_before_it_refuses_starts_no_indented_line() {
        use crate::layout_kinds::LayoutKinds as K;
        let after = |trailing: K| {
            run(|w| {
                w.text("(").unwrap();
                w.indent();
                w.leaf_edges(K::TIGHT, trailing);
                w.text("a\n").unwrap();
                w.seam(K(K::NEWLINE.0 | K::BLANKLINE.0));
                w.text("b").unwrap();
                w.dedent(K::NONE);
            })
        };
        assert_eq!(after(K::ALL), "(a\n  b");
        assert_eq!(after(K::TIGHT), "(a\nb");
    }

    #[test]
    fn a_joined_text_that_opens_with_a_line_break_leaves_no_indentation_to_pay() {
        use crate::layout_kinds::LayoutKinds as K;
        let opened = |first: &str| {
            run(|w| {
                w.text("(").unwrap();
                w.indent();
                w.seam(K::NEWLINE);
                w.leaf_edges(K::TIGHT, K::ALL);
                w.text(first).unwrap();
                w.text(")").unwrap();
                w.dedent(K::NONE);
            })
        };
        assert_eq!(opened("\n"), "(\n\n)");
        assert_eq!(opened("\na"), "(\n\na)");
    }

    #[test]
    fn an_empty_leaf_ends_with_its_own_text() {
        assert_eq!(
            run(|w| {
                w.text("//").unwrap();
                w.leaf_kind(LEXED);
                w.text("").unwrap();
                w.text("fn").unwrap();
                w.text("f").unwrap();
            }),
            "//fn f"
        );
    }

    #[test]
    fn the_edges_a_list_gives_its_next_item_hold_until_the_items_first_text() {
        use crate::layout_kinds::LayoutKinds as K;
        let items = |items: &[&str]| {
            run(|w| {
                w.text("{").unwrap();
                w.indent();
                w.seam(K::NEWLINE);
                w.text("\"").unwrap();
                for item in items {
                    w.leaf_edges(K::TIGHT, K::ALL);
                    w.text("").unwrap();
                    w.text(item).unwrap();
                }
                w.leaf_edges(K::ALL, K::ALL);
                w.text("").unwrap();
                w.seam(K::TIGHT);
                w.text("\"").unwrap();
                w.dedent(K::NEWLINE);
                w.text("}").unwrap();
            })
        };
        assert_eq!(items(&["a\n", "b"]), "{\n  \"a\nb\"\n}");
        assert_eq!(items(&["a", "\n", "b"]), "{\n  \"a\nb\"\n}");
        assert_eq!(items(&["a", "\n"]), "{\n  \"a\n\"\n}");
        assert_eq!(items(&["let", "x"]), "{\n  \"letx\"\n}");
    }

    #[test]
    fn a_trailing_edge_narrows_a_held_set_to_what_it_takes() {
        use crate::layout_kinds::LayoutKinds as K;
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.leaf_edges(K::ALL, K(K::SPACE.0 | K::TIGHT.0));
                w.text("b").unwrap();
                w.seam(K::SEPARATING);
                w.text("c").unwrap();
            }),
            "a b c"
        );
        assert_eq!(
            run(|w| {
                w.leaf_edges(K::TIGHT, K::TIGHT);
                w.text("b").unwrap();
                w.seam(K::SEPARATING);
                w.text("c").unwrap();
            }),
            "bc"
        );
    }

    #[test]
    fn a_plain_space_seam_never_precedes_a_line_break() {
        assert_eq!(
            run(|w| {
                w.text("{}").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::SEPARATING);
                w.text("\n// tail\n").unwrap();
            }),
            "{}\n// tail\n"
        );
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("\nb").unwrap();
            }),
            "a\n\nb"
        );
    }

    #[test]
    fn literal_whitespace_is_never_coalesced() {
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::SPACE);
                w.text("  b").unwrap();
            }),
            "a   b"
        );
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.text(" ").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::SPACE);
                w.text("b").unwrap();
            }),
            "a  b"
        );
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::SPACE);
                w.text("x").unwrap();
                w.text("(").unwrap();
            }),
            "a x("
        );
    }

    #[test]
    fn a_bare_dedent_never_drops_a_following_seam() {
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text("b").unwrap();
            }),
            "a\nb"
        );
    }

    #[test]
    fn a_tight_join_keeps_two_words_glued() {
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::TIGHT);
                w.text("b").unwrap();
            }),
            "ab"
        );
    }

    #[test]
    fn a_tight_join_survives_an_empty_write() {
        assert_eq!(
            run(|w| {
                w.text("a").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::TIGHT);
                w.text("").unwrap();
                w.text("b").unwrap();
            }),
            "ab"
        );
    }

    #[test]
    fn a_seam_after_a_glued_run_is_computed_against_its_true_last_char() {
        assert_eq!(
            run(|w| {
                w.text("(").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::TIGHT);
                w.text("d").unwrap();
                w.text("if").unwrap();
            }),
            "(d if"
        );
    }

    #[test]
    fn a_token_s_text_keeps_its_breaks_and_one_that_ends_in_layout_gives_up_its_last_ones() {
        assert_eq!(run(|w| w.text("a\r\nb\rc\r\n").unwrap()), "a\r\nb\rc\r\n");
        assert_eq!(run(|w| crate::render::RenderSink::layout_text_bytes(w, b"a\r\nb\rc\r\n\r").unwrap()), "a\r\nb\rc\n\n");
        let indented = |body: &'static str| {
            run(move |w| {
                w.text("if a:").unwrap();
                w.indent();
                w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
                w.text(body).unwrap();
                w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
            })
        };
        assert_eq!(indented("x\r\ny"), indented("x\ny").replace("x\ny", "x\r\ny"));
        assert_eq!(indented("x\ry"), indented("x\ny").replace("x\ny", "x\ry"));
    }

    #[test]
    fn only_a_line_terminated_kinds_text_drops_a_carriage_return_that_ends_it() {
        assert_eq!(run(|w| w.text("x\r").unwrap()), "x\r");
        assert_eq!(
            run(|w| {
                let outer = w.swallow_cr(true);
                w.text("# note\r").unwrap();
                w.swallow_cr(outer);
            }),
            "# note"
        );
    }


    #[test]
    fn a_dedent_below_zero_saturates() {
        let mut s = Vec::new();
        let mut w = SpacingWriter::new(&mut s, WordMatcher::default_ident()).with_indent("  ");
        w.dedent(crate::layout_kinds::LayoutKinds::NEWLINE);
        w.text("x").unwrap();
        w.indent();
        w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
        w.text("y").unwrap();
        assert_eq!(String::from_utf8_lossy(&s), "x\n  y");
    }

    struct Moves {
        source: std::sync::Arc<str>,
        moved: i32,
        asked: std::cell::Cell<u32>,
    }

    impl crate::render::SourceTable for Moves {
        fn source_of(&self, at: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
            let _ = at;
            Some(self.source.as_bytes())
        }

        fn depth_move(&self, coord: crate::slot::NodeIdOrCoordinate<'_>) -> i32 {
            let _ = coord;
            self.asked.set(self.asked.get() + 1);
            self.moved
        }
    }

    const HEAD: crate::types::Span = crate::types::Span { start: 0, end: 3 };
    const EMPTY: crate::types::Span = crate::types::Span { start: 3, end: 3 };

    const ROOT: crate::types::NodeIndex = crate::types::NodeIndex::ROOT;
    const CHILD: crate::types::NodeIndex = crate::types::NodeIndex(1);

    /// What `f` writes, with slices of `a {\nb` whose nodes move the depth
    /// by `moved`, and how many moves the render found.
    fn moving(moved: i32, f: impl FnOnce(&mut SpacingWriter<'_>, &dyn Fn(crate::types::NodeIndex, crate::types::Span) -> crate::slot::NodeCoordinate)) -> (String, u32) {
        let sources = Moves { source: std::sync::Arc::from("a {\nb"), moved, asked: std::cell::Cell::new(0) };
        let mut s = Vec::new();
        let mut w = SpacingWriter::new(&mut s, WordMatcher::default_ident()).with_table(&TABLE).with_indent("  ").with_sources(&sources);
        f(&mut w, &|index, span| crate::slot::NodeCoordinate::new(crate::types::TreeId(1), index, index + 1, span));
        w.finish().unwrap();
        (String::from_utf8(s).unwrap(), sources.asked.get())
    }

    const JOINING: crate::types::KindId = crate::types::KindId(1);
    const CLOSED: crate::types::KindId = crate::types::KindId(2);
    static SLICE_FLAGS: [crate::options::KindFlags; 3] = [crate::options::KindFlags::NONE, crate::options::KindFlags::JOINS_NEXT, crate::options::KindFlags::NONE];

    /// What a slice of `..` of `kind` and a `=>` armed with `arm` write, with
    /// or without the kind flag table.
    fn after_a_slice(kind: Option<crate::types::KindId>, arm: crate::render::JoinArm, flagged: bool) -> String {
        let word = super::word_matcher_tests::with_range_arrow_pairs();
        let sources = Moves { source: std::sync::Arc::from("a.."), moved: 0, asked: std::cell::Cell::new(0) };
        let options = crate::options::ResolvedOptions { kind_flags: &SLICE_FLAGS, ..Default::default() };
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, &word).with_table(&TABLE).with_sources(&sources);
        if flagged {
            w = w.with_options(&options);
        }
        let mut coord = crate::slot::NodeCoordinate::new(crate::types::TreeId(1), CHILD, CHILD + 1, crate::types::Span { start: 1, end: 3 });
        coord.kind = kind;
        w.slice((&coord).into()).unwrap();
        w.join_arm(arm);
        w.text("=>").unwrap();
        w.finish().unwrap();
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn a_slice_s_last_token_joins_what_follows_where_its_kind_says_so_or_its_kind_is_unknown() {
        use crate::render::JoinArm;
        assert_eq!(after_a_slice(Some(JOINING), JoinArm::PREVIOUS, true), ".. =>");
        assert_eq!(after_a_slice(Some(CLOSED), JoinArm::PREVIOUS, true), "..=>");
        assert_eq!(after_a_slice(Some(JOINING), JoinArm::NONE, true), "..=>");
        assert_eq!(after_a_slice(None, JoinArm::PREVIOUS, true), ".. =>");
        assert_eq!(after_a_slice(Some(crate::types::KindId::ERROR), JoinArm::PREVIOUS, true), ".. =>");
        assert_eq!(after_a_slice(Some(CLOSED), JoinArm::PREVIOUS, false), ".. =>");
    }

    /// One source whose nodes end in a node of kind `last`.
    struct EndsIn {
        source: std::sync::Arc<str>,
        last: crate::types::KindId,
    }

    impl crate::render::SourceTable for EndsIn {
        fn source_of(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
            Some(self.source.as_bytes())
        }

        fn for_each_edge_level(&self, _: crate::slot::NodeIdOrCoordinate<'_>, side: crate::options::Side, f: &mut dyn FnMut(crate::render::EdgeLevel)) {
            let level = |kind| crate::render::EdgeLevel { stamp: kind, grammar: kind, display: kind, field: None };
            f(level(CLOSED));
            if side == crate::options::Side::After {
                f(level(self.last));
            }
        }
    }

    #[test]
    fn a_slice_of_a_compound_joins_what_follows_where_its_last_token_s_kind_says_so() {
        let ending_in = |last| {
            let word = super::word_matcher_tests::with_range_arrow_pairs();
            let sources = EndsIn { source: std::sync::Arc::from("a.."), last };
            let options = crate::options::ResolvedOptions { kind_flags: &SLICE_FLAGS, ..Default::default() };
            let mut out = Vec::new();
            let mut w = SpacingWriter::new(&mut out, &word).with_table(&TABLE).with_sources(&sources).with_options(&options);
            let mut coord = crate::slot::NodeCoordinate::new(crate::types::TreeId(1), CHILD, CHILD + 1, crate::types::Span { start: 1, end: 3 });
            coord.kind = Some(CLOSED);
            crate::slot::NodeIdOrCoordinate::from(&coord).write_between_edges(&mut w, false).unwrap();
            w.join_arm(crate::render::JoinArm::PREVIOUS);
            w.text("=>").unwrap();
            w.finish().unwrap();
            String::from_utf8(out).unwrap()
        };
        assert_eq!(ending_in(JOINING), ".. =>");
        assert_eq!(ending_in(CLOSED), "..=>");
    }

    #[test]
    fn a_frame_is_that_of_its_node_read_as_another_kind_and_not_that_of_the_node_itself_below_it() {
        use crate::render::RenderSink;
        let read_as = |index: u32, kind: Option<KindId>| crate::slot::NodeCoordinate {
            kind,
            ..crate::slot::NodeCoordinate::new(crate::types::TreeId(1), crate::types::NodeIndex(index), crate::types::NodeIndex(index + 1), crate::types::Span { start: 0, end: 1 })
        };
        let mut seen = Vec::new();
        run(|w| {
            w.open_frame(Some((&read_as(3, Some(CLOSED))).into()));
            for below in [read_as(3, Some(JOINING)), read_as(3, None), read_as(3, Some(CLOSED)), read_as(4, Some(JOINING))] {
                seen.push(w.in_frame_of((&below).into()));
            }
            w.close_frame();
        });
        assert_eq!(seen, [true, true, false, false], "an envelope's content, a node of no known kind, a copy of the node, another node");
    }

    #[test]
    fn a_root_slice_s_depth_move_is_found_only_when_something_reads_the_depth() {
        assert_eq!(moving(1, |w, at| w.slice((&at(ROOT, HEAD)).into()).unwrap()), ("a {".to_owned(), 0));
        let followed = moving(1, |w, at| {
            w.slice((&at(ROOT, HEAD)).into()).unwrap();
            w.text("\n").unwrap();
            w.text("b").unwrap();
            w.dedent(crate::layout_kinds::LayoutKinds::NONE);
        });
        assert_eq!(followed, ("a {\n  b".to_owned(), 1));
    }

    #[test]
    fn any_other_slice_moves_the_depth_at_once_since_it_may_close_what_a_template_opened() {
        let closed = moving(-1, |w, at| {
            w.indent();
            w.slice((&at(CHILD, HEAD)).into()).unwrap();
        });
        assert_eq!(closed, ("a {".to_owned(), 1));
    }

    #[test]
    fn a_held_move_is_made_before_a_later_indent_after_the_text_between_disarms_it() {
        let merged = moving(1, |w, at| {
            w.slice((&at(ROOT, HEAD)).into()).unwrap();
            w.indent();
            w.text("\n").unwrap();
            w.text("b").unwrap();
            w.dedent(crate::layout_kinds::LayoutKinds::NONE);
            w.dedent(crate::layout_kinds::LayoutKinds::NONE);
        });
        assert_eq!(merged, ("a {\n  b".to_owned(), 1), "an indent right after the move merges into the level it opened");
        let stacked = moving(1, |w, at| {
            w.slice((&at(ROOT, HEAD)).into()).unwrap();
            w.text("\n").unwrap();
            w.indent();
            w.text("b").unwrap();
            w.dedent(crate::layout_kinds::LayoutKinds::NONE);
            w.dedent(crate::layout_kinds::LayoutKinds::NONE);
        });
        assert_eq!(stacked, ("a {\n    b".to_owned(), 1), "text after the move disarms its level, so the indent opens another");
    }

    #[test]
    fn an_empty_slice_moves_at_once_so_its_dedent_clears_the_payload_its_armed_level_holds() {
        let out = moving(-1, |w, at| {
            w.text("x").unwrap();
            w.indent();
            w.seam(crate::layout_kinds::LayoutKinds::NEWLINE);
            w.slice((&at(ROOT, EMPTY)).into()).unwrap();
            w.text("y").unwrap();
        });
        assert_eq!(out, ("x y".to_owned(), 1));
    }

    #[test]
    fn an_error_its_source_does_not_place_takes_the_seams_beside_it() {
        use crate::render::Render;
        let error = |before: Option<&str>, after: Option<&str>| crate::trivia::TriviaText {
            before: before.map(str::to_owned),
            after: after.map(str::to_owned),
            ..crate::trivia::TriviaText::of(KindId::ERROR, "$")
        };
        let between_seams = |entry: crate::trivia::TriviaText| {
            run(|w| {
                w.text("2,").unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::SPACE);
                entry.render(w).unwrap();
                w.seam(crate::layout_kinds::LayoutKinds::SPACE);
                w.text("3").unwrap();
            })
        };
        assert_eq!(between_seams(error(None, None)), "2, $ 3");
        assert_eq!(between_seams(error(Some(""), Some(""))), "2,$3", "an adjacency the source spells still replaces the seams");
    }

    #[test]
    fn a_gap_the_grammar_does_not_admit_is_written_as_the_widest_in_line_gap_it_does() {
        const NO_SPACE: WhitespaceTable = WhitespaceTable { text_of, indent: INDENT, dedent: DEDENT, leaf_edges: &[], gaps: &[(1, TIGHT), (8, NEWLINE), (16, BLANK)] };
        let written = |table: &WhitespaceTable, f: &dyn Fn(&mut SpacingWriter<'_>)| {
            let mut s = Vec::new();
            let mut w = SpacingWriter::new(&mut s, WordMatcher::default_ident()).with_table(table);
            f(&mut w);
            w.finish().unwrap();
            String::from_utf8(s).unwrap()
        };
        let joined = |w: &mut SpacingWriter<'_>| {
            w.text(")").unwrap();
            w.trivia_join(LayoutKinds::SPACE);
            w.text("a)").unwrap();
        };
        let deferred = |w: &mut SpacingWriter<'_>| {
            w.text(")").unwrap();
            w.defer_trailing(&mut |w| w.text("a)")).unwrap();
            w.seat_trailing().unwrap();
        };
        let broken = |w: &mut SpacingWriter<'_>| {
            w.text(")").unwrap();
            w.trivia_join(LayoutKinds::NEWLINE);
            w.text("a)").unwrap();
        };
        assert_eq!((written(&TABLE, &joined), written(&TABLE, &deferred)), (") a)".to_owned(), ") a)".to_owned()));
        assert_eq!((written(&NO_SPACE, &joined), written(&NO_SPACE, &deferred)), (")a)".to_owned(), ")a)".to_owned()));
        assert_eq!(written(&NO_SPACE, &broken), ")\na)", "a join that asks for a line break keeps it");
        assert_eq!(NO_SPACE.admitted_gaps(), LayoutKinds::from_bits(LayoutKinds::TIGHT.0 | LayoutKinds::NEWLINE.0 | LayoutKinds::BLANKLINE.0));
        assert_eq!((NO_SPACE.admit(LayoutKinds::SPACE), NO_SPACE.admit(LayoutKinds::TAB), TABLE.admit(LayoutKinds::TAB)), (LayoutKinds::TIGHT, LayoutKinds::TIGHT, LayoutKinds::SPACE));
    }

    #[test]
    fn the_run_after_a_verbatim_text_enters_with_its_breaks_spelled_lf() {
        let out = run(|w| {
            w.verbatim(None, b"// c", Some(b"\r\n  ")).unwrap();
            w.text("x").unwrap();
        });
        assert_eq!(out, "// c\n  x");
    }

    /// What `f` writes with the newline `newline`, through the output a root
    /// render takes for it and `width` (`render::write_either`), reading
    /// slices from `sources`.
    fn written_in(newline: &str, width: Option<u32>, sources: Option<&dyn crate::render::SourceTable>, f: &mut dyn FnMut(&mut dyn RenderSink)) -> String {
        let options = crate::options::ResolvedOptions { newline: newline.to_owned(), ..crate::options::ResolvedOptions::default() };
        written_as(width, sources, &options, f)
    }

    /// `written_in` under `options`, their newline and kind flags.
    fn written_as(width: Option<u32>, sources: Option<&dyn crate::render::SourceTable>, options: &crate::options::ResolvedOptions, f: &mut dyn FnMut(&mut dyn RenderSink)) -> String {
        fn write<O: Output>(out: &mut O, options: &crate::options::ResolvedOptions, sources: Option<&dyn crate::render::SourceTable>, f: &mut dyn FnMut(&mut dyn RenderSink)) {
            let mut w = SpacingWriter::new(out, WordMatcher::default_ident()).with_table(&TABLE).with_indent("  ").with_options(options);
            if let Some(sources) = sources {
                w = w.with_sources(sources);
            }
            f(&mut w);
            w.finish().unwrap();
        }
        let newline = options.newline.as_str();
        let mut out = Vec::new();
        match width {
            None if newline == "\n" => write(&mut out, options, sources, f),
            None => write(&mut crate::output::Spelled { out: &mut out, newline: newline.as_bytes() }, options, sources, f),
            Some(width) => write(&mut crate::break_output::BreakOutput::new(&mut out, width, "  ").with_newline(newline), options, sources, f),
        }
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn a_token_s_bytes_reach_the_output_as_they_are_and_layout_takes_its_newline() {
        let writes = |w: &mut dyn RenderSink| {
            w.text_bytes(b"f()").unwrap();
            w.seam(LayoutKinds::NEWLINE);
            w.text_bytes(b"'a\nb\r\nc'").unwrap();
            w.layout_text_bytes(b"\\\r\n").unwrap();
            w.text_bytes(b"g").unwrap();
        };
        for width in [None, Some(80)] {
            assert_eq!(written_in("\r\n", width, None, &mut |w| writes(w)), "f()\r\n'a\nb\r\nc'\\\r\ng", "{width:?}");
            assert_eq!(written_in("\n", width, None, &mut |w| writes(w)), "f()\n'a\nb\r\nc'\\\ng", "{width:?}");
        }
    }

    #[test]
    fn the_line_breaks_that_end_an_entry_s_text_take_the_newline_and_any_other_keeps_its_bytes() {
        let framed = |w: &mut dyn RenderSink| {
            let outer = w.swallow_cr(true);
            w.text_bytes(b"# a\rb\r\nc\r").unwrap();
            w.swallow_cr(outer);
            w.seam(LayoutKinds::NEWLINE);
            w.text_bytes(b"x").unwrap();
        };
        let flanked = |w: &mut dyn RenderSink| {
            w.text_bytes(b"x").unwrap();
            let outer = w.swallow_cr(true);
            w.verbatim(Some(b" "), b"// d\r", None).unwrap();
            w.swallow_cr(outer);
            w.text_bytes(b"y").unwrap();
        };
        for width in [None, Some(80)] {
            for newline in ["\n", "\r\n"] {
                let spelled = |lf: &str| lf.replace('\n', newline);
                assert_eq!(written_in(newline, width, None, &mut |w| framed(w)), format!("# a\rb\r\nc{newline}x"), "a carriage return ending the text is dropped for the line end its frame holds: {newline:?} {width:?}");
                assert_eq!(written_in(newline, width, None, &mut |w| flanked(w)), spelled("x // d\ny"), "a caller-flanked text holds no line end, so its break stays: {newline:?} {width:?}");
            }
        }
    }

    #[test]
    fn a_deferred_run_keeps_the_ranges_of_a_token_s_bytes_its_output_spells_otherwise() {
        for (newline, width, expected) in [("\n", None, "f() /* a\nb */\ng()"), ("\r\n", None, "f() /* a\nb */\r\ng()"), ("\r\n", Some(80), "f() /* a\nb */\r\ng()")] {
            let out = written_in(newline, width, None, &mut |w| {
                w.text_bytes(b"f()").unwrap();
                w.defer_trailing(&mut |w| w.text_bytes(b"/* a\nb */")).unwrap();
                w.seam(LayoutKinds::NEWLINE);
                w.text_bytes(b"g()").unwrap();
            });
            assert_eq!(out, expected, "{newline:?} {width:?}");
        }
    }

    /// One node over the whole of `source`, and the facts of its bytes.
    struct Tokens {
        source: &'static str,
        facts: crate::byte_facts::ByteFacts,
    }

    impl crate::render::SourceTable for Tokens {
        fn source_of(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
            Some(self.source.as_bytes())
        }

        fn byte_facts(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&crate::byte_facts::ByteFacts> {
            Some(&self.facts)
        }
    }

    /// A slice of the whole of `source`, which spells its line breaks
    /// outside tokens `breaks` and holds within a token those whose last
    /// byte lies at `inside`, written with `newline` and `width`
    /// (`written_in`), and the scans to respell it took.
    fn sliced(source: &'static str, breaks: crate::line_endings::BreakSpelling, inside: &[u32], newline: &str, width: Option<u32>) -> (String, usize) {
        let scans = || crate::line_endings::SCANS.with(std::cell::Cell::get);
        let tokens = Tokens { source, facts: crate::byte_facts::ByteFacts::holding(breaks, inside) };
        let coord = crate::slot::NodeCoordinate::new(crate::types::TreeId(1), crate::types::NodeIndex::ROOT, crate::types::NodeIndex(1), crate::types::Span { start: 0, end: crate::types::narrow(source.len()) });
        let before = scans();
        let out = written_in(newline, width, Some(&tokens), &mut |w| w.slice((&coord).into()).unwrap());
        (out, scans() - before)
    }

    #[test]
    fn a_slice_whose_breaks_outside_tokens_agree_with_the_newline_goes_out_whole_and_any_other_splits_along_its_tokens() {
        use crate::line_endings::BreakSpelling::{Crlf, Lf, Other};
        let (crlf, lf, other) = ("x\r\n'1\r\n2\n3\r4'\r\ny", "x\n'1\r\n2\n3\r4'\ny", "x\ry\n'1\r\n2'");
        for width in [None, Some(80)] {
            assert_eq!(sliced(crlf, Crlf, &[6, 8, 10], "\r\n", width), (crlf.to_owned(), 0), "{width:?}");
            assert_eq!(sliced(crlf, Crlf, &[6, 8, 10], "\n", width), ("x\n'1\r\n2\n3\r4'\ny".to_owned(), 1), "{width:?}");
            assert_eq!(sliced(lf, Lf, &[5, 7, 9], "\n", width), (lf.to_owned(), 0), "{width:?}");
            assert_eq!(sliced(lf, Lf, &[5, 7, 9], "\r\n", width), ("x\r\n'1\r\n2\n3\r4'\r\ny".to_owned(), 1), "{width:?}");
            assert_eq!(sliced(other, Other, &[7], "\n", width), ("x\ny\n'1\r\n2'".to_owned(), 1), "{width:?}");
            assert_eq!(sliced(other, Other, &[7], "\r\n", width), ("x\r\ny\r\n'1\r\n2'".to_owned(), 1), "{width:?}");
            assert_eq!(sliced("'1\r2'", Lf, &[2], "\r\n", width), ("'1\r2'".to_owned(), 0), "{width:?}: no break the source spells outside a token");
            assert_eq!(sliced("ab", Crlf, &[], "\n", width), ("ab".to_owned(), 0), "{width:?}");
        }
    }

    /// A node of `source`, which spells its line breaks `\r\n`: its own kind,
    /// the kind of the last node with bytes under it, and the facts of the
    /// source's bytes.
    struct Beside {
        source: &'static str,
        kind: KindId,
        last: Option<KindId>,
        facts: crate::byte_facts::ByteFacts,
    }

    impl crate::render::SourceTable for Beside {
        fn source_of(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
            Some(self.source.as_bytes())
        }

        fn kind_of(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
            Some(self.kind)
        }

        fn spelled_end_kind(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<KindId> {
            self.last
        }

        fn byte_facts(&self, _: crate::slot::NodeIdOrCoordinate<'_>) -> Option<&crate::byte_facts::ByteFacts> {
            Some(&self.facts)
        }
    }

    const TOKEN: KindId = KindId(0);
    const COMMENT: KindId = KindId(1);
    const LINE_BREAK: KindId = KindId(2);
    /// A node whose first token has no bytes: the line break at its start
    /// lies between its tokens.
    const BLOCK: KindId = KindId(3);

    /// `beside_in` of `ab\r\nc`.
    fn beside(kind: KindId, last: Option<KindId>, span: (u32, u32), newline: &str) -> String {
        beside_in("ab\r\nc", kind, last, span, newline)
    }

    /// A slice of the bytes `start..end` of `source` (`Beside`), a node of
    /// `kind` that ends in one of `last`, written with `newline`. The `\r` at
    /// 2 is a byte of the token before the break, and the `\n` one of the
    /// token after it, but where that starts with layout.
    fn beside_in(source: &'static str, kind: KindId, last: Option<KindId>, (start, end): (u32, u32), newline: &str) -> String {
        use crate::options::KindFlags;
        const FLAGS: &[KindFlags] = &[KindFlags::NONE, KindFlags::SWALLOWS_CR, KindFlags::LAYOUT_BREAKS, KindFlags::NONE];
        let options = crate::options::ResolvedOptions { newline: newline.to_owned(), kind_flags: FLAGS, ..crate::options::ResolvedOptions::default() };
        let coord = crate::slot::NodeCoordinate::new(crate::types::TreeId(1), crate::types::NodeIndex::ROOT, crate::types::NodeIndex(1), crate::types::Span { start, end });
        let kept: &[u32] = if [LINE_BREAK, BLOCK].contains(&kind) { &[2] } else { &[2, 3] };
        let facts = crate::byte_facts::ByteFacts::holding(crate::line_endings::BreakSpelling::Crlf, kept);
        written_as(None, Some(&Beside { source, kind, last, facts }), &options, &mut |w| w.slice((&coord).into()).unwrap())
    }

    /// What `f` writes of `sources` with a writer that records copies, how
    /// many bytes those hold, and whether it says that bytes of a source are
    /// in none of them (`Placed::uncopied`).
    fn recorded(sources: &dyn crate::render::SourceTable, f: impl FnOnce(&mut dyn RenderSink)) -> (String, usize, bool) {
        let (out, placed) = placed_in("\n", sources, f);
        (out, placed.copies.iter().map(|copy| copy.len).sum(), placed.uncopied)
    }

    /// What `f` writes of `sources` with a writer that records copies, for an
    /// output that spells its line breaks `newline`, and what that writer
    /// leaves beside it.
    fn placed_in(newline: &str, sources: &dyn crate::render::SourceTable, f: impl FnOnce(&mut dyn RenderSink)) -> (String, Placed) {
        use crate::options::KindFlags;
        const FLAGS: &[KindFlags] = &[KindFlags::NONE, KindFlags::SWALLOWS_CR, KindFlags::LAYOUT_BREAKS, KindFlags::NONE];
        let options = crate::options::ResolvedOptions { newline: newline.to_owned(), kind_flags: FLAGS, ..crate::options::ResolvedOptions::default() };
        let mut out = Vec::new();
        let mut spelled = crate::output::Spelled { out: &mut out, newline: newline.as_bytes() };
        let mut w = SpacingWriter::new(&mut spelled, WordMatcher::default_ident()).with_table(&TABLE).with_indent("  ").with_sources(sources).with_options(&options).with_copies();
        f(&mut w);
        w.finish().unwrap();
        let placed = w.take_copies().expect("what it copied");
        (String::from_utf8(out).unwrap(), placed)
    }

    /// The node over the bytes `start..end` of the one source there is.
    fn over(start: u32, end: u32) -> crate::slot::NodeCoordinate {
        crate::slot::NodeCoordinate::new(crate::types::TreeId(1), crate::types::NodeIndex::ROOT, crate::types::NodeIndex(1), crate::types::Span { start, end })
    }

    #[test]
    fn a_writer_says_whether_bytes_of_a_source_are_in_none_of_its_copies() {
        use crate::line_endings::BreakSpelling::{Crlf, Lf};
        let tokens = |source, breaks| Tokens { source, facts: crate::byte_facts::ByteFacts::holding(breaks, &[]) };
        let lines = tokens("a {\nb", Lf);
        let sliced = |w: &mut dyn RenderSink, start, end| w.slice((&over(start, end)).into()).unwrap();
        let indented = |end: u32| {
            recorded(&lines, |w| {
                w.text("x").unwrap();
                w.indent();
                w.seam(LayoutKinds::NEWLINE);
                sliced(w, 0, end);
                w.dedent(LayoutKinds::NONE);
            })
        };
        assert_eq!(recorded(&lines, |w| sliced(w, 0, 5)), ("a {\nb".to_owned(), 5, false), "as they stand there");
        assert_eq!(recorded(&lines, |w| sliced(w, 2, 2)), (String::new(), 0, false), "none");
        assert_eq!(recorded(&lines, |w| w.text("a").unwrap()), ("a".to_owned(), 0, false), "a text of no source");
        assert_eq!(indented(3), ("x\n  a {".to_owned(), 3, false), "on one line that moved");
        assert_eq!(indented(5), ("x\n  a {\n  b".to_owned(), 0, true), "on lines that moved");
        assert_eq!(recorded(&lines, |w| w.defer_trailing(&mut |w| w.slice((&over(0, 1)).into())).unwrap()), ("a".to_owned(), 1, false), "held back in a trailing run");
        assert_eq!(recorded(&tokens("a\r\nb", Crlf), |w| sliced(w, 0, 4)), ("a\nb".to_owned(), 0, true), "with its line breaks spelled anew");
        let comment = Beside { source: "ab\r\nc", kind: COMMENT, last: None, facts: crate::byte_facts::ByteFacts::holding(Lf, &[2, 3]) };
        assert_eq!(recorded(&comment, |w| sliced(w, 0, 3)), ("ab".to_owned(), 2, true), "less the carriage return it ends in");
        assert_eq!(recorded(&lines, |w| w.error_text_bytes(b"@", &lines.facts).unwrap()), ("@".to_owned(), 0, true), "an `ERROR`'s, as text");
    }

    #[test]
    fn a_trailing_run_s_copies_lie_where_it_lands() {
        use crate::line_endings::BreakSpelling::{Crlf, Lf};
        let run = |newline: &str, source: &'static str, breaks: crate::line_endings::BreakSpelling| {
            let tokens = Tokens { source, facts: crate::byte_facts::ByteFacts::holding(breaks, &[]) };
            let from = source.as_ptr() as usize;
            let (out, placed) = placed_in(newline, &tokens, |w| {
                w.text("x").unwrap();
                w.defer_trailing(&mut |w| {
                    w.slice((&over(2, 7)).into())?;
                    w.text("y")?;
                    w.slice((&over(8, 9)).into())
                })
                .unwrap();
                w.seam(LayoutKinds::NEWLINE);
                w.text("z").unwrap();
            });
            (out, placed.copies.iter().map(|copy| (copy.from - from, copy.out, copy.len)).collect::<Vec<_>>(), placed.uncopied)
        };
        assert_eq!(run("\n", "a /*b*/ ;", Lf), ("x /*b*/y;\nz".to_owned(), vec![(2, 2, 5), (8, 8, 1)], false));
        assert_eq!(run("\r\n", "a /*b*/ ;", Crlf), ("x /*b*/y;\r\nz".to_owned(), vec![(2, 2, 5), (8, 8, 1)], false), "one of no line break, whatever the output spells");
        assert_eq!(run("\r\n", "a /\n*b/ ;", Crlf), ("x /\n*b/y;\r\nz".to_owned(), Vec::new(), true), "one that holds a line break the output may spell otherwise");
    }

    #[test]
    fn a_writer_says_whether_a_record_it_wrote_has_no_place() {
        let tokens = Tokens { source: "a", facts: crate::byte_facts::ByteFacts::holding(crate::line_endings::BreakSpelling::Lf, &[]) };
        let named = |w: &mut dyn RenderSink, text: &str| {
            w.open_frame(None);
            w.name_frame(crate::types::NodeId::record(8));
            w.text(text).unwrap();
            w.close_frame();
        };
        let written = |f: &dyn Fn(&mut dyn RenderSink)| {
            let (_, placed) = placed_in("\n", &tokens, |w| f(w));
            (placed.frames.len(), placed.unplaced)
        };
        assert_eq!(written(&|w| named(w, "b")), (1, false));
        assert_eq!(written(&|w| named(w, "")), (0, false), "all there is, of no bytes");
        assert_eq!(
            written(&|w| {
                named(w, "b");
                named(w, "");
            }),
            (1, true),
            "one of two"
        );
    }

    #[test]
    fn a_writer_says_whether_bytes_of_a_base_slice_are_in_none_of_its_copies() {
        use crate::layout::{BaseSlice, ReplacedPart, ReplacedRow, ReplacedRows};
        use crate::types::{ItemIndex, Span};
        let tokens = Tokens { source: "a\n bb c", facts: crate::byte_facts::ByteFacts::holding(crate::line_endings::BreakSpelling::Lf, &[]) };
        let replaced = |indented: bool| {
            recorded(&tokens, |w| {
                if indented {
                    w.text("y").unwrap();
                    w.indent();
                    w.seam(LayoutKinds::NEWLINE);
                }
                let (at, rows) = (over(0, 7), ReplacedRows { slots: vec![ReplacedRow { slot: "items".into(), item: ItemIndex(1), part: ReplacedPart::All, span: Span { start: 3, end: 5 } }], ..ReplacedRows::default() });
                let base = BaseSlice { at: (&at).into(), span: at.span, rows: &rows, flanks: crate::layout_kinds::Flanks::default() };
                w.splice(base, &mut |w| {
                    w.splice_slot(base, "items", ItemIndex(0), &mut |w| w.slice((&over(0, 1)).into()))?;
                    w.splice_slot(base, "items", ItemIndex(1), &mut |w| w.text_bytes(b"x"))?;
                    w.splice_slot(base, "items", ItemIndex(2), &mut |w| w.slice((&over(6, 7)).into()))
                })
                .unwrap();
                if indented {
                    w.dedent(LayoutKinds::NONE);
                }
            })
        };
        assert_eq!(replaced(false), ("a\n x c".to_owned(), 5, false), "around a value written anew");
        assert_eq!(replaced(true), ("y\n  a\n   x c".to_owned(), 3, false), "on lines that moved, where no value lies on two");
    }

    #[test]
    fn a_changed_node_lies_where_it_was_written_when_its_former_bytes_are_copied_after_it() {
        use crate::layout::{BaseSlice, ReplacedPart, ReplacedRow, ReplacedRows};
        use crate::slot::NodeIdOrCoordinate;
        use crate::types::{ItemIndex, NodeIndex, Span, TreeId};
        let tokens = Tokens { source: "<C>", facts: crate::byte_facts::ByteFacts::holding(crate::line_endings::BreakSpelling::Lf, &[]) };
        let node = |index: u32, start, end| crate::slot::NodeCoordinate::new(TreeId(1), NodeIndex(index), NodeIndex(index + 1), Span { start, end });
        let row = |slot: &'static str, item, part, start, end| ReplacedRow { slot: slot.into(), item: ItemIndex(item), part, span: Span { start, end } };
        let (list, item) = (node(1, 0, 3), node(2, 1, 2));
        let twice = ReplacedRows { slots: vec![row("items", 1, ReplacedPart::Added, 1, 2), row("items", 2, ReplacedPart::Kept, 2, 2)], ..ReplacedRows::default() };
        let renamed = ReplacedRows { slots: vec![row("name", 0, ReplacedPart::All, 1, 2)], ..ReplacedRows::default() };
        let named = crate::types::NodeId::record(8);
        let of_list = BaseSlice { at: (&list).into(), span: list.span, rows: &twice, flanks: crate::layout_kinds::Flanks::default() };
        let of_item = BaseSlice { at: NodeIdOrCoordinate::NodeId { id: named, bytes: None, edges: None, changed: crate::slot::ChangedEdges::default(), facet: None }, span: item.span, rows: &renamed, flanks: crate::layout_kinds::Flanks::default() };
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE).with_sources(&tokens).with_copies();
        w.splice(of_list, &mut |w| {
            w.text_bytes(b"<")?;
            w.splice_slot(of_list, "items", ItemIndex(0), &mut |w| {
                w.splice_sides(of_item);
                w.open_frame(Some(of_item.at));
                w.name_frame(named);
                w.splice(of_item, &mut |w| w.splice_slot(of_item, "name", ItemIndex(0), &mut |w| w.text_bytes(b"X")))?;
                w.close_frame();
                Ok(())
            })?;
            w.text_bytes(b",")?;
            w.splice_slot(of_list, "items", ItemIndex(1), &mut |w| w.slice((&node(2, 1, 2)).into()))?;
            w.text_bytes(b">")
        })
        .unwrap();
        w.finish().unwrap();
        let placed = w.take_copies().expect("what it copied");
        assert_eq!(String::from_utf8(out).unwrap(), "<X,C>");
        assert_eq!(placed.copies.len(), 2, "the second of them the item's former bytes with the list's last");
        assert_eq!(placed.frames, [WrittenNode { node: named, out: 1..2 }]);
    }

    #[test]
    fn a_slice_drops_the_carriage_return_that_ends_it_only_where_its_kind_swallows_it() {
        for newline in ["\n", "\r\n"] {
            for (kind, last, expected) in [(COMMENT, None, "ab"), (TOKEN, Some(COMMENT), "ab"), (TOKEN, None, "ab\r"), (TOKEN, Some(TOKEN), "ab\r")] {
                assert_eq!(beside(kind, last, (0, 3), newline), expected, "{newline:?}: {kind:?}, ending in {last:?}");
            }
        }
    }

    #[test]
    fn a_slice_of_a_text_of_its_own_drops_the_carriage_return_both_end_in_where_its_kind_swallows_it() {
        for newline in ["\n", "\r\n"] {
            for (kind, last, span, expected) in [(COMMENT, None, (0, 3), "ab"), (COMMENT, None, (2, 3), ""), (COMMENT, None, (0, 2), "ab"), (TOKEN, Some(COMMENT), (0, 3), "ab\r"), (TOKEN, None, (0, 3), "ab\r")] {
                assert_eq!(beside_in("ab\r", kind, last, span, newline), expected, "{newline:?}: {kind:?} over {span:?}, ending in {last:?}");
            }
        }
    }

    #[test]
    fn a_line_break_whose_carriage_return_the_token_before_it_took_is_written_whole_and_a_token_that_starts_there_keeps_its_bytes() {
        for newline in ["\n", "\r\n"] {
            assert_eq!(beside(LINE_BREAK, None, (3, 4), newline), newline);
            assert_eq!(beside(BLOCK, None, (3, 5), newline), format!("{newline}c"), "{newline:?}: a block behind the comment beside its opener");
            assert_eq!(beside(TOKEN, None, (3, 5), newline), "\nc", "{newline:?}: a string's content after its escape");
            assert_eq!(beside(LINE_BREAK, None, (3, 3), newline), "", "{newline:?}: a node with no bytes writes none");
        }
    }

    #[test]
    fn a_list_s_separator_that_is_a_line_break_takes_the_newline() {
        use crate::view::{Leading, ListView, SeparatorSpacing, Trailing};
        struct Token(&'static str);
        impl crate::render::Render for Token {
            fn render(&self, w: &mut dyn RenderSink) -> crate::render::RenderResult {
                w.text(self.0)
            }
        }
        let items = ["'a\nb'", "c"].map(|text| crate::SlotValue::<Token>::Node(Token(text)));
        let bare = SeparatorSpacing { stamped: None, site: None };
        let list = ListView {
            items: &items,
            template: "{}",
            before: bare,
            token: "\n",
            after: bare,
            leading: Leading::Written,
            trailing: Trailing::Always,
            head: None,
            tail: None,
            units: None,
            join: crate::render::JoinArm::NONE,
        };
        for width in [None, Some(80)] {
            for newline in ["\n", "\r\n"] {
                let written = written_in(newline, width, None, &mut |w| crate::render::Render::render(&list, w).unwrap());
                assert_eq!(written, format!("{newline}'a\nb'{newline}c{newline}"), "{width:?}");
            }
        }
    }

    #[test]
    fn a_token_s_own_text_keeps_the_line_breaks_inside_it_however_it_is_written() {
        for text in ["\\\r\n\"", "\\\\\r\"\"\"", "\\\\\n\"\"\""] {
            let verbatim = run(|w| w.verbatim(None, text.as_bytes(), None).unwrap());
            let written = run(|w| crate::render::RenderSink::text_bytes(w, text.as_bytes()).unwrap());
            assert_eq!((verbatim.as_str(), written.as_str()), (text, text), "{text:?}");
        }
    }
}

#[cfg(test)]
mod strength_tests {
    use crate::types::KindId;
    use super::*;
    use crate::render::{RenderSink, WhitespaceTable};

    fn text_of(kind: KindId) -> &'static str {
        match kind {
            KindId(1) => "",
            KindId(2) => " ",
            KindId(3) => "\n",
            KindId(4) => "\n\n",
            _ => "",
        }
    }
    const TABLE: WhitespaceTable = WhitespaceTable { text_of, indent: KindId(0), dedent: KindId(0) , leaf_edges: &[], gaps: &[(1, KindId(1)), (2, KindId(2)), (8, KindId(3)), (16, KindId(4))]};

    fn render(f: impl FnOnce(&mut SpacingWriter<'_>)) -> String {
        let mut out = Vec::new();
        let word = WordMatcher::default_ident();
        let mut w = SpacingWriter::new(&mut out, word).with_table(&TABLE);
        f(&mut w);
        w.finish().unwrap();
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn a_held_line_end_is_widened_by_a_wider_break() {
        // A statement whose line end is held meets the blank line declared
        // after it: the blank line satisfies the break and is kept.
        let out = render(|w| {
            w.text("a").unwrap();
            w.hold_line_end(crate::render::LineHold::Break);
            w.site_with(KindId(4), SeamStrength::Declared);
            w.text("b").unwrap();
        });
        assert_eq!(out, "a\n\nb");
    }

    #[test]
    fn a_held_line_end_is_never_replaced_by_a_mark_without_a_break() {
        let out = render(|w| {
            w.text("a").unwrap();
            w.hold_line_end(crate::render::LineHold::Break);
            w.site_with(KindId(2), SeamStrength::Declared);
            w.text("b").unwrap();
        });
        assert_eq!(out, "a\nb");
    }

    #[test]
    fn a_line_break_the_text_before_a_seam_ends_with_counts_toward_it() {
        let out = render(|w| {
            w.text("#!\n").unwrap();
            w.site_with(KindId(4), SeamStrength::Trivia);
            w.text("fn").unwrap();
        });
        assert_eq!(out, "#!\n\nfn");
        let out = render(|w| {
            w.text("#!\n").unwrap();
            w.site_with(KindId(3), SeamStrength::Declared);
            w.text("fn").unwrap();
        });
        assert_eq!(out, "#!\nfn");
    }

    /// The gap `kind` asks for after a text that ended its line, reached each
    /// way a gap can reach the writer, and the text after it.
    fn after_a_text_that_ends_its_line(kind: KindId) -> [String; 5] {
        let gap = TABLE.gap_of(kind).unwrap();
        [
            render(|w| {
                w.text("/// c\n").unwrap();
                w.trivia_seam(gap);
                w.text("b").unwrap();
            }),
            render(|w| {
                w.text("/// c\n").unwrap();
                w.trivia_seam(gap);
                if let Some(held) = w.take_seam() {
                    w.restore_seam(held);
                }
                w.text("b").unwrap();
            }),
            render(|w| {
                w.text("/// c\n").unwrap();
                w.site_with(kind, SeamStrength::Declared);
                w.hold_line_end(crate::render::LineHold::Terminated);
                w.text("b").unwrap();
            }),
            render(|w| {
                w.defer_trailing(&mut |w| {
                    w.text("/// c\n")?;
                    w.trivia_seam(gap);
                    Ok(())
                })
                .unwrap();
                w.seat_trailing().unwrap();
                w.text("b").unwrap();
            }),
            render(|w| {
                w.text("/// c\n").unwrap();
                w.render_flank(crate::options::Side::After, kind, SeamStrength::Declared, None);
            }) + "b",
        ]
    }

    #[test]
    fn a_line_break_the_text_before_a_gap_ends_with_counts_once_however_the_gap_is_held() {
        assert_eq!(after_a_text_that_ends_its_line(KindId(3)), ["/// c\nb"; 5], "a line break");
        assert_eq!(after_a_text_that_ends_its_line(KindId(4)), ["/// c\n\nb"; 5], "a blank line");
        let two = render(|w| {
            w.text("/// c\n").unwrap();
            w.trivia_seam(LayoutKinds::DOUBLE_BLANKLINE);
            let held = w.take_blank_seam().unwrap();
            w.restore_seam(held);
            w.text("b").unwrap();
        });
        assert_eq!(two, "/// c\n\n\nb", "two blank lines");
    }

    #[test]
    fn a_line_break_a_trailing_run_ends_with_leaves_a_wider_gap_standing() {
        use crate::render::LineHold;
        type Run<'w> = &'w dyn Fn(&mut dyn RenderSink) -> crate::render::RenderResult;
        let runs: [(&str, Run<'_>); 4] = [
            ("// c", &|w| {
                w.text("// c")?;
                w.hold_line_end(LineHold::Terminated);
                Ok(())
            }),
            ("/// c", &|w| {
                w.text("/// c\n")?;
                w.hold_line_end(LineHold::Terminated);
                Ok(())
            }),
            ("a;", &|w| {
                w.text("a;")?;
                w.hold_line_end(LineHold::Break);
                Ok(())
            }),
            ("// c", &|w| {
                w.text("// c")?;
                w.hold_line_end(LineHold::Terminated);
                w.trivia_seam(LayoutKinds::NEWLINE);
                Ok(())
            }),
        ];
        let gaps = [
            (LayoutKinds::NONE, "\n"),
            (LayoutKinds::SPACE, "\n"),
            (LayoutKinds::NEWLINE, "\n"),
            (LayoutKinds::BLANKLINE, "\n\n"),
        ];
        for (text, run) in runs {
            for (gap, written) in gaps {
                let seated = render(|w| {
                    w.text("a").unwrap();
                    w.seam(gap);
                    w.defer_trailing(&mut |w| run(w)).unwrap();
                    w.seat_trailing().unwrap();
                    w.text("b").unwrap();
                });
                assert_eq!(seated, format!("a {text}{written}b"), "{text} before {gap:?}");
            }
        }
    }

    #[test]
    fn every_line_break_the_text_before_a_gap_ends_with_counts_toward_it() {
        let after = |texts: &[&str], gap: LayoutKinds| {
            render(|w| {
                for text in texts {
                    w.text(text).unwrap();
                }
                w.seam(gap);
                w.text("b").unwrap();
            })
        };
        for texts in [&["a\n\n"][..], &["a\n", "\n"][..]] {
            assert_eq!(after(texts, LayoutKinds::NEWLINE), "a\n\nb", "{texts:?}");
            assert_eq!(after(texts, LayoutKinds::BLANKLINE), "a\n\nb", "{texts:?}");
            assert_eq!(after(texts, LayoutKinds::DOUBLE_BLANKLINE), "a\n\n\nb", "{texts:?}");
        }
        assert_eq!(after(&["a\n"], LayoutKinds::BLANKLINE), "a\n\nb");
        assert_eq!(after(&["a\n\n", "c\n"], LayoutKinds::BLANKLINE), "a\n\nc\n\nb");
    }

    #[test]
    fn a_line_break_the_text_after_a_deferred_run_opens_with_counts_once_toward_its_gap() {
        let deferred = |gap: LayoutKinds| {
            render(|w| {
                w.defer_trailing(&mut |w| {
                    w.text("// c")?;
                    w.hold_line_end(crate::render::LineHold::Terminated);
                    w.trivia_seam(gap);
                    Ok(())
                })
                .unwrap();
                w.text("\nb").unwrap();
            })
        };
        assert_eq!(deferred(LayoutKinds::NEWLINE), "// c\nb");
        assert_eq!(deferred(LayoutKinds::BLANKLINE), "// c\n\nb");
        assert_eq!(deferred(LayoutKinds::DOUBLE_BLANKLINE), "// c\n\n\nb");
    }

    #[test]
    fn where_a_deferred_run_ends_is_kept_only_while_the_writer_records_copies() {
        let run = |w: &mut SpacingWriter<'_>| w.defer_trailing(&mut |w| w.text("(c)")).unwrap();
        let ends = |records: bool, lost: bool| {
            let mut s = Vec::new();
            let mut w = SpacingWriter::new(&mut s, WordMatcher::default_ident()).with_table(&TABLE);
            if records {
                w = w.with_copies();
            }
            for _ in 0..3 {
                w.text("a").unwrap();
                run(&mut w);
                if lost {
                    w.copies = None;
                    run(&mut w);
                }
                w.seat_trailing().unwrap();
            }
            let ends = (w.run_ends.len(), w.run_ends.iter().all(Option::is_some));
            w.finish().unwrap();
            (ends, String::from_utf8(s).unwrap())
        };
        let text = "a (c)a (c)a (c)";
        assert_eq!(ends(true, false), ((3, true), text.to_owned()));
        assert_eq!(ends(false, false), ((0, true), text.to_owned()));
        let ((kept, _), written) = ends(true, true);
        assert_eq!((kept, written.as_str()), (1, "a (c) (c)a (c) (c)a (c) (c)"), "only the run deferred before the copies were lost");
    }

    #[test]
    fn a_blank_line_taken_past_a_token_leaves_the_line_end_a_comment_needs() {
        let list = |comment: &str, hold: Option<crate::render::LineHold>, item_follows: bool| {
            render(|w| {
                w.text(comment).unwrap();
                if let Some(hold) = hold {
                    w.hold_line_end(hold);
                }
                w.trivia_seam(LayoutKinds::BLANKLINE);
                let blank = w.take_blank_seam().unwrap();
                w.text(if item_follows { "," } else { "]" }).unwrap();
                if item_follows {
                    w.restore_seam(blank);
                    w.text("b").unwrap();
                }
            })
        };
        assert_eq!(list("// c", Some(crate::render::LineHold::Terminated), true), "// c\n,\n\nb");
        assert_eq!(list("// c", Some(crate::render::LineHold::Terminated), false), "// c\n]");
        assert_eq!(list("/* c */", None, true), "/* c */,\n\nb");
        assert_eq!(list("/* c */", None, false), "/* c */]");
        assert_eq!(list("/// c\n", None, true), "/// c\n,\n\nb");
    }

    #[test]
    fn a_held_line_end_keeps_the_strength_of_the_break_it_holds() {
        // The declared blank line a line-terminated entry holds is a
        // preference: the source's own single break replaces it, and the line
        // end it floors is still satisfied.
        let out = render(|w| {
            w.text("a").unwrap();
            w.site_with(KindId(4), SeamStrength::Declared);
            w.hold_line_end(crate::render::LineHold::Break);
            w.site_with(KindId(3), SeamStrength::Trivia);
            w.text("b").unwrap();
        });
        assert_eq!(out, "a\nb");
    }

    #[test]
    fn only_a_terminated_line_end_outlasts_the_render() {
        let terminated = render(|w| {
            w.text("// c").unwrap();
            w.hold_line_end(crate::render::LineHold::Terminated);
        });
        assert_eq!(terminated, "// c\n");
        let excluded = render(|w| {
            w.text("a").unwrap();
            w.hold_line_end(crate::render::LineHold::Break);
        });
        assert_eq!(excluded, "a");
    }

    #[test]
    fn a_documents_end_writes_no_held_line_end() {
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE).with_document(true);
        w.text("// c").unwrap();
        w.hold_line_end(crate::render::LineHold::Terminated);
        w.finish().unwrap();
        assert_eq!(String::from_utf8_lossy(&out), "// c");
    }

    #[test]
    fn a_trailing_entry_after_a_documents_last_line_comment_starts_a_new_line() {
        let end = |gap: KindId, more: bool| {
            let mut out = Vec::new();
            let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE).with_document(true);
            w.text("// c").unwrap();
            w.hold_line_end(crate::render::LineHold::Terminated);
            w.render_flank(crate::options::Side::After, gap, SeamStrength::Declared, None);
            if more {
                w.defer_trailing(&mut |w| w.text("/* d */")).unwrap();
            }
            w.finish().unwrap();
            String::from_utf8(out).unwrap()
        };
        assert_eq!((end(KindId(1), false), end(KindId(1), true)), ("// c".to_owned(), "// c\n/* d */".to_owned()));
        assert_eq!((end(KindId(4), false), end(KindId(4), true)), ("// c\n\n".to_owned(), "// c\n/* d */\n\n".to_owned()));
    }

    #[test]
    fn a_documents_end_keeps_the_break_its_last_token_spells() {
        let end = |lexeme: bool, gap: KindId| {
            let mut out = Vec::new();
            let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE).with_document(true);
            w.text("#!x").unwrap();
            if lexeme {
                w.lexeme_seam(LayoutKinds::NEWLINE);
            } else {
                w.seam(LayoutKinds::NEWLINE);
            }
            w.render_flank(crate::options::Side::After, gap, SeamStrength::Declared, None);
            w.finish().unwrap();
            String::from_utf8(out).unwrap()
        };
        assert_eq!(end(true, KindId(1)), "#!x\n");
        assert_eq!(end(true, KindId(2)), "#!x\n");
        assert_eq!(end(true, KindId(4)), "#!x\n\n");
        assert_eq!(end(false, KindId(1)), "#!x");
        assert_eq!(end(false, KindId(4)), "#!x\n\n");
    }

    #[test]
    fn a_documents_leading_line_comment_keeps_its_break_before_the_root() {
        let mut out = Vec::new();
        let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE).with_document(true);
        w.text("// c").unwrap();
        w.hold_line_end(crate::render::LineHold::Terminated);
        w.render_flank(crate::options::Side::Before, KindId(1), SeamStrength::Declared, None);
        w.text("fn").unwrap();
        w.finish().unwrap();
        assert_eq!(String::from_utf8_lossy(&out), "// c\nfn");
    }

    #[test]
    fn a_declared_space_holds_against_a_cascaded_tight() {
        // `= (x) =>`: the operator's declared space meets the parameter list's
        // cascaded tight edge; the declared mark wins whatever its width.
        let out = render(|w| {
            w.text("=").unwrap();
            w.site_with(KindId(2), SeamStrength::Declared);
            w.site_with(KindId(1), SeamStrength::Cascade);
            w.text("(").unwrap();
        });
        assert_eq!(out, "= (");
    }

    #[test]
    fn a_cascaded_tight_pulls_in_a_fallback_space() {
        // `f(x)`: the call's fallback space meets the argument list's cascaded
        // tight edge; cascade outranks fallback.
        let out = render(|w| {
            w.text("f").unwrap();
            w.site_with(KindId(2), SeamStrength::Fallback);
            w.site_with(KindId(1), SeamStrength::Cascade);
            w.text("(").unwrap();
        });
        assert_eq!(out, "f(");
    }

    #[test]
    fn within_one_strength_the_wider_mark_still_wins() {
        let out = render(|w| {
            w.text("a").unwrap();
            w.site_with(KindId(1), SeamStrength::Declared);
            w.site_with(KindId(3), SeamStrength::Declared);
            w.text("b").unwrap();
        });
        assert_eq!(out, "a\nb");
        let tight = render(|w| {
            w.text("x").unwrap();
            w.site_with(KindId(2), SeamStrength::Declared);
            w.site_with(KindId(1), SeamStrength::Declared);
            w.text(";").unwrap();
        });
        assert_eq!(tight, "x;");
    }

    #[test]
    fn an_equal_strength_flank_replaces_a_held_face() {
        // `{ a }`: the brace's declared tight face meets the list's declared
        // space flank; the flank wins though it is narrower.
        let out = render(|w| {
            w.text("{").unwrap();
            w.site_with(KindId(1), SeamStrength::Declared);
            w.site_mark(KindId(2), SeamStrength::Declared, true);
            w.text("a").unwrap();
        });
        assert_eq!(out, "{ a");
    }

    #[test]
    fn an_equal_strength_face_does_not_replace_a_held_flank() {
        let out = render(|w| {
            w.text("a").unwrap();
            w.site_mark(KindId(2), SeamStrength::Declared, true);
            w.site_with(KindId(1), SeamStrength::Declared);
            w.text("}").unwrap();
        });
        assert_eq!(out, "a }");
    }

    #[test]
    fn strength_still_decides_before_the_flank_tie_break() {
        // `use a::{b}`: a cascaded flank space loses to the brace's declared
        // tight face in either order, and a declared flank beats a cascaded face.
        let held_face = render(|w| {
            w.text("{").unwrap();
            w.site_with(KindId(1), SeamStrength::Declared);
            w.site_mark(KindId(2), SeamStrength::Cascade, true);
            w.text("b").unwrap();
        });
        assert_eq!(held_face, "{b");
        let held_flank = render(|w| {
            w.text("b").unwrap();
            w.site_mark(KindId(2), SeamStrength::Cascade, true);
            w.site_with(KindId(1), SeamStrength::Declared);
            w.text("}").unwrap();
        });
        assert_eq!(held_flank, "b}");
        let declared_flank = render(|w| {
            w.text("{").unwrap();
            w.site_with(KindId(1), SeamStrength::Cascade);
            w.site_mark(KindId(2), SeamStrength::Declared, true);
            w.text("b").unwrap();
        });
        assert_eq!(declared_flank, "{ b");
    }

    #[test]
    fn a_held_flank_survives_a_take_and_restore() {
        let out = render(|w| {
            w.text("a").unwrap();
            w.site_mark(KindId(2), SeamStrength::Declared, true);
            let held = w.take_seam().unwrap();
            assert!(held.flank);
            w.restore_seam(held);
            w.site_with(KindId(1), SeamStrength::Declared);
            w.text("}").unwrap();
        });
        assert_eq!(out, "a }");
    }
}

#[cfg(test)]
mod placed_tests {
    use super::{Copied, Pieces};

    fn placed(copies: &[(usize, usize, usize)]) -> Pieces {
        Pieces::of(copies.iter().map(|&(from, out, len)| Copied { from, out, len }).collect()).0
    }

    fn moved(placed: &Pieces, from: usize, len: usize) -> Option<std::ops::Range<usize>> {
        placed.piece(from, len).map(|copy| copy.out + (from - copy.from)).map(|out| out..out + len)
    }

    #[test]
    fn bytes_one_copy_holds_move_by_its_displacement() {
        let placed = placed(&[(1000, 0, 10), (1020, 14, 6), (5000, 30, 4)]);
        assert_eq!(moved(&placed, 1000, 10), Some(0..10));
        assert_eq!(moved(&placed, 1003, 4), Some(3..7));
        assert_eq!(moved(&placed, 1022, 4), Some(16..20));
        assert_eq!(moved(&placed, 5001, 2), Some(31..33), "bytes of another source");
    }

    #[test]
    fn bytes_no_copy_holds_whole_do_not_move_as_one() {
        let placed = placed(&[(1000, 0, 10), (1010, 10, 6)]);
        assert_eq!(moved(&placed, 1008, 4), None, "they span two copies");
        assert_eq!(moved(&placed, 1016, 1), None, "past the last copy");
        assert_eq!(moved(&placed, 990, 5), None, "before the first copy");
        assert_eq!((moved(&placed, 1000, 0), moved(&placed, 1016, 0)), (Some(0..0), Some(16..16)), "no bytes, at a copy's start and past one's end");
    }

    #[test]
    fn bytes_written_to_two_places_move_with_neither() {
        let placed = placed(&[(1000, 0, 10), (1004, 40, 3), (2000, 50, 8), (2000, 70, 8), (3000, 90, 5)]);
        assert_eq!(moved(&placed, 1005, 2), None);
        assert_eq!(moved(&placed, 1008, 2), None, "the copy that shares bytes is left out whole");
        assert_eq!(moved(&placed, 2001, 3), None, "a node that stands twice");
        assert_eq!(moved(&placed, 3001, 3), Some(91..94), "a copy that shares none stays");
        assert_eq!(placed.0.len(), 1);
    }

    #[test]
    fn the_copies_that_share_a_byte_with_any_other_are_told_from_those_that_share_none() {
        let mut state = 7_usize;
        let mut below = |most: usize| {
            state = state.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
            (state >> 33) % most
        };
        for _ in 0..2_000 {
            let copies: Vec<Copied> = (0..below(9)).map(|n| Copied { from: below(40), out: 100 * n, len: below(12) }).collect();
            let mut apart: Vec<usize> = copies.iter().filter(|one| copies.iter().all(|other| one.out == other.out || one.from + one.len <= other.from || other.from + other.len <= one.from)).map(|copy| copy.out).collect();
            let (pieces, shared) = Pieces::of(copies.clone());
            let mut alone: Vec<usize> = pieces.0.iter().map(|copy| copy.out).collect();
            alone.sort_unstable();
            apart.sort_unstable();
            assert_eq!((alone, pieces.0.len() + shared.len()), (apart, copies.len()), "{copies:?}");
        }
    }

    #[test]
    fn many_copies_inside_a_long_one_are_told_in_one_pass() {
        let inside = 50_000;
        let copies: Vec<Copied> = std::iter::once(Copied { from: 0, out: 0, len: 2 * inside }).chain((0..inside).map(|n| Copied { from: 2 * n, out: 2 * inside + n, len: 1 })).collect();
        let (pieces, shared) = Pieces::of(copies);
        assert_eq!((pieces.0.len(), shared.len()), (0, inside + 1));
    }

    #[test]
    fn copies_that_share_bytes_are_told_by_their_place_and_cut_to_a_part_of_it() {
        let copies = [(2000, 70, 8), (3000, 90, 5), (2000, 50, 8), (2006, 20, 4)].map(|(from, out, len)| Copied { from, out, len });
        let (_, shared) = Pieces::of(copies.to_vec());
        assert_eq!(shared.iter().map(|copy| copy.out).collect::<Vec<_>>(), [20, 50, 70]);
        assert_eq!(shared[1].within(&(52..55)), Copied { from: 2002, out: 52, len: 3 });
        assert_eq!(shared[1].within(&(40..100)), shared[1]);
    }
}
