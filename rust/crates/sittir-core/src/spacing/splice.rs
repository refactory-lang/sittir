//! A changed node written over its base slice (`RenderSink::splice`): the
//! bytes it had are copied, and its template writes only what fills the
//! ranges its edits replaced.

use super::depth::Levels;
use super::{is_blank, Run, SpacingWriter};
use crate::layout::{BaseSlice, ReplacedPart, ReplacedRows};
use crate::layout_kinds::LayoutKinds;
use crate::options::{EdgeArm, KindFlags, Side};
use crate::output::{ListPlace, Output};
use crate::render::{HeldSeam, JoinArm, LineHold, RenderError, RenderResult, RenderSink, SourceTable};
use crate::slot::{NodeIdOrCoordinate, NodeIdOrOwnedCoordinate};
use crate::spacing::SeamStrength;
use crate::types::{ItemIndex, KindId, SiteId, Span};

/// What becomes of what the node's template writes.
enum Phase {
    /// Nothing of the base slice is written yet. With `through` the node's
    /// first value fills a range that starts where the slice does, so what
    /// its template writes ahead of it is written. Without, that is dropped,
    /// and placed once it is known what comes first (`Splice::unplaced`).
    Start { through: bool },
    /// It is dropped: the slice's bytes stand in its place.
    Copy,
    /// It fills the range `span`, on whose line `line` lies, as `part` of a
    /// value. The slice is copied up to it with the first write (`reached`),
    /// so a value with the same base slice can go on copying instead. With
    /// `breaks` it goes on a line of its own (`Splice::fill_node`).
    Fill { span: Span, line: u32, part: ReplacedPart, reached: bool, breaks: bool },
    /// The slice is written to its end. A token the template writes after it
    /// has no bytes there, and is dropped. The rest of what it writes stands.
    End,
}

/// Whether the first range that `rows` replaces in a node over `span` starts
/// where the node does.
fn starts_replaced(rows: &ReplacedRows, span: Span) -> bool {
    rows.slots.first().is_some_and(|row| row.span.start == span.start)
}

/// The node of the slice whose template is writing: the one the slice is the
/// base of, or a changed one inside it.
struct Node {
    at: NodeIdOrOwnedCoordinate,
    span: Span,
    /// The first of its rows (`ReplacedRows::slots`) whose value the
    /// template has not come to.
    next: usize,
}

impl Node {
    /// The ranges `rows`, the node's, hold for the value at item `item` of
    /// `slot`, which its template comes to next.
    fn parts(&mut self, rows: &ReplacedRows, slot: &str, item: ItemIndex) -> Parts {
        let mut parts = Parts::default();
        while let Some(row) = rows.slots.get(self.next).filter(|row| row.item == item && row.slot == slot) {
            let held = match row.part {
                ReplacedPart::OtherKind if parts.leading.is_some() => &mut parts.node,
                ReplacedPart::All | ReplacedPart::OtherKind => &mut parts.all,
                ReplacedPart::Node => &mut parts.node,
                ReplacedPart::Leading => &mut parts.leading,
                ReplacedPart::Trailing => &mut parts.trailing,
            };
            *held = Some(row.span);
            self.next += 1;
        }
        parts
    }
}

/// The ranges of one slot's value.
#[derive(Clone, Copy, Default, PartialEq, Eq)]
struct Parts {
    all: Option<Span>,
    node: Option<Span>,
    leading: Option<Span>,
    trailing: Option<Span>,
}

/// The slot's value being written: the frames open in it tell its sides
/// from the value (`RenderSink::open_frame`).
struct Value {
    parts: Parts,
    frames: usize,
    /// Whether it opened a frame: a unit without sides opens none.
    framed: bool,
    /// Whether the entries of one of its outer sides are being written, whose
    /// frames are none of its own.
    in_side: bool,
    /// Whether it is a changed node whose own base slice is a part of the
    /// slice, so its template goes on with it.
    joins: bool,
    /// Whether it is a changed node of the slice that is laid out anew.
    whole: bool,
}

impl Value {
    fn of(parts: Parts) -> Self {
        Self { parts, frames: 0, framed: false, in_side: false, joins: false, whole: false }
    }
}

/// How the bytes that pass last end their line, as the template said it: the
/// node whose own they are, and what it is part of. Where a token passed last
/// it is `closes`, the changed node whose template wrote the token: a token
/// the parser added is in the template alone, and the node's bytes may end in
/// a line comment before it.
#[derive(Default)]
struct LineEnd {
    after: Option<NodeIdOrOwnedCoordinate>,
    hold: Option<LineHold>,
    closes: Option<NodeIdOrOwnedCoordinate>,
}

/// The sink a changed node's template writes to while the node is written
/// over its base slice.
pub(super) struct Splice<'s, 'a, O: Output + ?Sized> {
    w: &'s mut SpacingWriter<'a, O>,
    sources: &'a dyn SourceTable,
    base: NodeIdOrOwnedCoordinate,
    source: &'a [u8],
    span: Span,
    run: Option<Run<'a>>,
    phase: Phase,
    /// The outermost node along the slice's start of which nothing is placed
    /// yet that its template, and those of the nodes along its start, write
    /// there.
    unplaced: Option<NodeIdOrOwnedCoordinate>,
    node: Node,
    value: Option<Value>,
    /// How many of the values the template stands in have a trailing side to
    /// fill after them: the slice doesn't end with a node in one.
    trailing: usize,
    line_end: LineEnd,
    /// The levels the template opened while it was dropped.
    levels: Levels,
    /// The writer's levels when the slice began.
    opened_at: usize,
    /// The indentation of the range this node fills, when it fills one
    /// (`SpacingWriter::fill_indent`).
    indent: Option<(Vec<u8>, usize)>,
    /// Each node of the slice whose template is open, by where it starts and
    /// the levels open at its first token, once that has passed.
    lines: Vec<(u32, Option<usize>)>,
    /// The join arms the template gave since its last token.
    arm: JoinArm,
    /// The join arms of the first token of the bytes that are copied next,
    /// and the layout its kind takes before it.
    joins: Option<JoinArm>,
    leading: Option<LayoutKinds>,
    /// Whether the last token passed joins what follows it.
    joins_next: bool,
    leaf_edges: Option<(LayoutKinds, LayoutKinds)>,
    /// Whether a token was written into the range being filled.
    wrote: bool,
    /// Where the range filled last starts, when it was filled on lines of its
    /// own and no token has passed since.
    breaks_after: Option<u32>,
}

impl<'s, 'a, O: Output + ?Sized> Splice<'s, 'a, O> {
    /// Writes the node with the ranges `rows` replaced over its base slice,
    /// the bytes `span` of `source`, which `at` names; `body` is its
    /// template.
    pub(super) fn write(w: &'s mut SpacingWriter<'a, O>, sources: &'a dyn SourceTable, (at, source, span): (NodeIdOrOwnedCoordinate, &'a [u8], Span), rows: &ReplacedRows, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        let opened_at = w.levels();
        let indent = w.fill_indent.clone();
        let through = starts_replaced(rows, span);
        let mut splice = Splice {
            w,
            sources,
            base: at.clone(),
            source,
            span,
            run: None,
            phase: Phase::Start { through },
            unplaced: (!through).then(|| at.clone()),
            node: Node { at, span, next: 0 },
            value: None,
            trailing: 0,
            line_end: LineEnd::default(),
            levels: Levels::default(),
            opened_at,
            indent,
            lines: vec![(span.start, None)],
            arm: JoinArm::NONE,
            joins: None,
            leading: None,
            joins_next: true,
            leaf_edges: None,
            wrote: false,
            breaks_after: None,
        };
        body(&mut splice)?;
        splice.leave(rows)
    }

    /// The levels open where the template stands, above those open where the
    /// slice began.
    fn depth(&mut self) -> usize {
        (self.w.levels() + self.levels.depth()).saturating_sub(self.opened_at)
    }

    /// The run of the slice's bytes, made when the first of them is written.
    fn run(&mut self) -> Run<'a> {
        match self.run.take() {
            Some(run) => run,
            None => self.w.run_of(self.base.at(), (self.source, self.span), self.sources),
        }
    }

    /// What the template's next write goes to; none while it is dropped.
    fn live(&mut self) -> Option<&mut SpacingWriter<'a, O>> {
        match self.phase {
            Phase::Copy | Phase::Start { through: false } => None,
            Phase::Start { through: true } | Phase::End => Some(self.w),
            Phase::Fill { .. } => {
                self.reach();
                Some(self.w)
            }
        }
    }

    /// What a list is written to that the writer lays out: one that fills a
    /// range. The layout of the slice's own lists is that of its bytes.
    fn filling(&mut self) -> Option<&mut SpacingWriter<'a, O>> {
        if matches!(self.phase, Phase::Fill { .. }) { self.live() } else { None }
    }

    /// Whether what the template writes is dropped.
    fn drops(&self) -> bool {
        matches!(self.phase, Phase::Copy | Phase::Start { .. })
    }

    /// What the template writes the token `text` to; none while it is
    /// dropped, where the token passes with the bytes that are copied, save
    /// one of no text, which leaves all as it is, and none past the slice.
    fn token(&mut self, text: &[u8]) -> Option<&mut SpacingWriter<'a, O>> {
        if self.is_past() {
            return None;
        }
        if self.drops() {
            if !text.is_empty() {
                self.pass(self.arm.next);
            }
            return None;
        }
        if !text.is_empty() {
            self.enter_unframed();
            self.wrote = true;
        }
        self.live()
    }

    /// Whether the slice is written to its end.
    fn is_past(&self) -> bool {
        matches!(self.phase, Phase::End)
    }

    /// The first token of a value that opened no frame is written: its
    /// leading side is filled, and the token fills the range of the value.
    fn enter_unframed(&mut self) {
        let begins = matches!(self.phase, Phase::Fill { part: ReplacedPart::Leading, .. }) && self.value.as_ref().is_some_and(|value| value.frames == 0 && !value.in_side);
        if begins {
            self.filled();
            self.fill_node();
        }
    }

    /// The template goes on to fill the range of the slot's value without its
    /// sides, where a row names one. A node laid out anew where the template
    /// opened a level goes on lines of its own, as the template sets it, also
    /// where the slice has it on one line with the token before it: what it
    /// writes breaks its lines at that level. One that breaks none stays on
    /// that line (`breaks_lines`).
    fn fill_node(&mut self) {
        let Some((node, whole)) = self.value.as_ref().and_then(|value| Some((value.parts.node?, value.whole))) else { return };
        self.fill(node, node.start, ReplacedPart::Node);
        if let Phase::Fill { breaks, .. } = &mut self.phase {
            *breaks = whole && self.levels.armed();
        }
    }

    /// What fills the range goes on with the line the slice has it on.
    fn stay_on_line(&mut self) {
        if let Phase::Fill { breaks, .. } = &mut self.phase {
            *breaks = false;
        }
    }

    /// What a node that isn't one token of the template is written to; none
    /// while it is dropped, where it passes as a token does, and none past the
    /// slice (`token`).
    fn part(&mut self) -> Option<&mut SpacingWriter<'a, O>> {
        if self.is_past() {
            return None;
        }
        if self.drops() {
            self.pass(true);
            return None;
        }
        self.enter_unframed();
        self.wrote = true;
        self.live()
    }

    /// A token, or a value with no replaced range, passes: its bytes are
    /// copied with what is written next.
    fn pass(&mut self, joins_next: bool) {
        self.leave_start();
        self.settle_lines();
        self.levels.arm(false);
        self.breaks_after = None;
        self.line_end = LineEnd::default();
        let arm = std::mem::take(&mut self.arm);
        if self.joins.is_none() {
            self.joins = Some(arm);
            self.leading = self.leaf_edges.map(|(leading, _)| leading);
        }
        self.joins_next = joins_next;
        self.leaf_edges = None;
    }

    /// Readies the writer for the bytes that are copied next: their first
    /// token joins what was written before it, and takes layout before it, as
    /// the template said.
    fn enter_copy(&mut self) {
        self.w.join_arm(self.joins.take().unwrap_or_default());
        self.w.leaf_leading = self.leading.take();
    }

    /// The layout a token of `kind` takes at its two ends.
    fn edges_of(&self, kind: KindId) -> Option<(LayoutKinds, LayoutKinds)> {
        self.w.table.and_then(|table| table.leaf_edges_of(kind))
    }

    /// The first token of each node whose template began since the last one
    /// comes now.
    fn settle_lines(&mut self) {
        let levels = self.depth();
        self.lines.iter_mut().rev().map_while(|(_, first)| first.is_none().then_some(first)).for_each(|first| *first = Some(levels));
    }

    /// The slice's bytes stand for what the template writes from here on,
    /// after what the templates of the nodes along its start place there.
    fn leave_start(&mut self) {
        if let Some(from) = self.unplaced.take() {
            self.w.boundary(from.at(), Side::Before);
        }
        if matches!(self.phase, Phase::Start { .. }) {
            self.phase = Phase::Copy;
        }
    }

    /// The template of the changed node `at` names, which starts where the
    /// slice does, writes itself what belongs there: what the templates of
    /// the nodes above it place ahead of it comes first.
    fn start_through(&mut self, at: NodeIdOrCoordinate<'_>) {
        if let Some(from) = self.unplaced.take() {
            self.w.boundary_above(from.at(), at);
        }
    }

    /// Copies the slice up to the range that is about to be filled, once,
    /// and readies the writer for what fills it.
    fn reach(&mut self) {
        let Phase::Fill { span, line, part, reached, breaks } = &mut self.phase else { return };
        if std::mem::replace(reached, true) {
            return;
        }
        let (span, line, part, mut on_own_line) = (*span, *line, *part, std::mem::take(breaks));
        self.settle_lines();
        let mut run = self.run();
        if run.at < run.edge(span.start) {
            self.enter_copy();
            self.w.copy_run(&mut run, span.start, part != ReplacedPart::Trailing);
            self.w.join_pending = JoinArm::NONE;
            self.w.leaf_leading = None;
            if run.gap.as_ref().is_none_or(|&(_, alone)| !alone) {
                self.w.joins_next = part == ReplacedPart::Leading || self.joins_next;
            }
            if part == ReplacedPart::Trailing {
                self.end_line(span.start);
            }
            on_own_line &= run.gap.take_if(|(gap, _)| on_own_line && !gap.contains(&b'\n')).is_some();
            self.w.meet_run_gap(&mut run);
        } else {
            on_own_line = false;
        }
        self.indent_fill(&run, line, 0);
        if on_own_line {
            self.w.break_line();
            if let Phase::Fill { breaks, .. } = &mut self.phase {
                *breaks = true;
            }
        }
        self.run = Some(run);
        self.w.join_arm(std::mem::take(&mut self.arm));
        if let Some((leading, trailing)) = self.leaf_edges.take() {
            self.w.leaf_edges(leading, trailing);
        }
    }

    /// Sets the indentation of the lines the writer breaks from here on
    /// (`SpacingWriter::indent_fill`): that of the slice's line that holds
    /// `line`, and a unit for each level the template opened since that line
    /// began, less `closed`.
    fn indent_fill(&mut self, run: &Run<'a>, line: u32, closed: usize) {
        let line_start = |at: u32| self.source[..at as usize].iter().rposition(|&byte| byte == b'\n').map_or(0, |at| at + 1);
        let starts = line_start(line);
        let first = self.lines.iter().find(|&&(start, _)| line_start(start) == starts).and_then(|&(_, levels)| levels);
        let toward = first.map_or(0, |levels| self.depth().saturating_sub(levels + closed));
        self.w.indent_fill(run, line, toward);
    }

    /// The writer holds the line end of the bytes copied last, those before
    /// `at`.
    fn end_line(&mut self, at: u32) {
        let LineEnd { after, hold, closes } = std::mem::take(&mut self.line_end);
        if let Some(closes) = closes {
            self.w.end_lines_after(closes.at());
        }
        let mut sides = None;
        if let Some(after) = after {
            self.w.end_lines_after(after.at());
            sides = self.sides_end(after.at());
        }
        if let Some(hold) = hold.max(sides).max(self.error_end(at)) {
            self.w.hold_line_end(hold);
        }
    }

    /// How an `ERROR` that ends the bytes before `at` ends its line: none
    /// where no `ERROR` does (`ByteFacts::owes_break`).
    fn error_end(&self, at: u32) -> Option<LineHold> {
        let facts = self.sources.byte_facts(self.base.at()).filter(|facts| !facts.is_plain())?;
        let text = &self.source[self.span.start as usize..at as usize];
        let blank = text.iter().rev().take_while(|&&byte| is_blank(byte)).count();
        let end = self.span.start + crate::types::narrow(text.len() - blank);
        facts.owes_break(Span { start: self.span.start, end }).then_some(LineHold::Terminated)
    }

    /// How the trailing sides of the node `at`, which are copied with it, end
    /// its line: none for a node without any.
    fn sides_end(&self, at: NodeIdOrCoordinate<'_>) -> Option<LineHold> {
        let frames = self.w.frames(at).ok()?.into_vec();
        let mut written = Vec::new();
        let mut w = self.aside(&mut written);
        frames.iter().rev().try_for_each(|frame| frame.frame_trailing(&mut w)).ok()?;
        w.line_end_held
    }

    /// A writer into `out`, under this one's options, that tells how what is
    /// written comes out and leaves this one as it is.
    fn aside<'o>(&self, out: &'o mut Vec<u8>) -> SpacingWriter<'o, Vec<u8>>
    where
        'a: 'o,
    {
        let mut w = SpacingWriter::new(out, self.w.word).with_sources(self.sources).with_indent(self.w.indent);
        if let Some(table) = self.w.table {
            w = w.with_table(table);
        }
        if let Some(options) = self.w.options {
            w = w.with_options(options);
        }
        w
    }

    /// Whether `body`, the template of a node laid out anew, breaks a line
    /// between two tokens of the node, with a blank before it on its line.
    fn breaks_lines(&self, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> Result<bool, RenderError> {
        let mut written = Vec::new();
        let mut w = self.aside(&mut written);
        w.last = Some(' ');
        w.indent();
        body(&mut w)?;
        Ok(w.line_depth > 0)
    }

    /// The template goes on to fill `span` with `part` of a value, on whose
    /// line `line` lies.
    fn fill(&mut self, span: Span, line: u32, part: ReplacedPart) {
        self.phase = Phase::Fill { span, line, part, reached: false, breaks: false };
        self.wrote = false;
    }

    /// What was written for a value of no frames fills its ranges up to `end`
    /// too.
    fn skip(&mut self, end: Option<u32>) {
        if let Some(end) = end.filter(|_| self.drops()) {
            let mut run = self.run();
            run.fill(ReplacedPart::All, end);
            self.run = Some(run);
        }
    }

    /// The range being filled is filled, when one is.
    fn filled(&mut self) {
        self.reach();
        let Phase::Fill { span, line, part, breaks, .. } = self.phase else { return };
        self.w.write_deferred(true);
        let mut run = self.run();
        if part == ReplacedPart::Leading && !self.wrote {
            self.close_up(&mut run, span.end);
        }
        run.fill(part, span.end);
        let ends = run.at >= run.end;
        self.run = Some(run);
        self.breaks_after = (breaks && !ends).then_some(line);
        self.phase = Phase::Copy;
        if ends {
            self.w.end_leaf();
            self.end();
        }
    }

    /// A leading side that is gone leaves its node one gap, of the two beside
    /// it: the one before it, or, where only that one breaks the line, the
    /// one that stood between it and the node, which `run` comes to at `end`.
    /// A whitespace entry it leaves is that gap instead, and a slice that
    /// starts with the side now starts with the node.
    fn close_up(&mut self, run: &mut Run<'_>, end: u32) {
        self.w.joins_next = self.joins_next;
        if self.w.holds_whitespace() || !run.opened {
            return;
        }
        let (text, _) = run.text(run.edge(end));
        let gap = crate::line_endings::to_internal(&text[text.len() - text.iter().rev().take_while(|&&byte| is_blank(byte)).count()..]);
        if gap.contains(&b'\n') && !self.w.tail.as_ref().is_some_and(|tail| tail.contains(&b'\n')) {
            self.w.tail = Some(gap.into_owned());
        }
    }

    /// The slice is written to its end: the writer takes on the levels its
    /// bytes leave open.
    fn end(&mut self) {
        self.w.fill_indent.clone_from(&self.indent);
        for _ in 0..std::mem::take(&mut self.levels).depth() {
            self.w.indent();
        }
        self.w.depth.levels(Some(self.sources)).arm(false);
        self.phase = Phase::End;
    }

    /// Whether the slice ends where the node whose template is writing does,
    /// with its last bytes not written yet.
    fn ends(&self) -> bool {
        self.drops() && self.value.is_none() && self.trailing == 0 && self.node.span.end == self.span.end
    }

    /// The template of the node is at its end: where a token passed last, the
    /// node says how the bytes end their line (`LineEnd::closes`).
    fn close_line(&mut self) {
        if self.line_end.after.is_none() && self.line_end.hold.is_none() {
            self.line_end.closes = Some(self.node.at.clone());
        }
    }

    /// Copies what is left of the slice, and places after it what the
    /// templates of the nodes along its end place there.
    fn finish(&mut self) {
        self.close_line();
        self.leave_start();
        let run = self.run();
        self.enter_copy();
        self.w.close_run(run);
        self.w.leaf_leading = None;
        self.end();
        self.w.boundary(self.node.at.at(), Side::After);
        self.end_line(self.span.end);
    }

    /// The node's template, with the rows `rows`, is written.
    fn leave(&mut self, rows: &ReplacedRows) -> RenderResult {
        if self.node.next < rows.slots.len() {
            return Err(RenderError::Unfilled);
        }
        if self.ends() {
            self.finish();
        } else if self.drops() {
            self.close_line();
        }
        Ok(())
    }

    /// Whether the node over `span`, which is written next, starts the slice.
    fn is_first(&self, span: Span) -> bool {
        self.run.is_none() && span.start == self.span.start
    }

    /// Goes on with the slice for the changed node `base` names, whose own
    /// lies in it, `body` its template.
    fn join(&mut self, base: BaseSlice<'_>, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        let BaseSlice { at, span, rows, .. } = base;
        let at = NodeIdOrOwnedCoordinate::from(at);
        let node = std::mem::replace(&mut self.node, Node { at, span, next: 0 });
        let value = self.value.take();
        let trailing = usize::from(value.as_ref().is_some_and(|value| value.parts.trailing.is_some()));
        self.trailing += trailing;
        self.lines.push((span.start, None));
        self.phase = if self.is_first(span) {
            let through = starts_replaced(rows, span);
            if through {
                self.start_through(base.at);
            } else {
                let at = self.node.at.clone();
                self.unplaced.get_or_insert(at);
            }
            Phase::Start { through }
        } else {
            Phase::Copy
        };
        body(self)?;
        self.leave(rows)?;
        self.leave_start();
        self.lines.pop();
        self.trailing -= trailing;
        self.node = node;
        self.value = value;
        Ok(())
    }

    /// The levels a whitespace kind's arm opens or closes, taken on while
    /// what the template writes is dropped.
    fn depth_mark(&mut self, arm: KindId) {
        let Some(table) = self.w.table else { return };
        if arm == table.indent {
            self.levels.open(true);
        } else if arm == table.dedent {
            self.close_level();
        }
    }

    /// `depth_mark` for the arm the options give `site`.
    fn depth_at(&mut self, site: SiteId) {
        if let Some(options) = self.w.options {
            self.depth_mark(options.site_arm(site).arm);
        }
    }

    /// `depth_mark` for the seam one side of a kind's edge writes.
    fn depth_at_edge(&mut self, kind: KindId, side: Side, stamped: Option<EdgeArm>) {
        if let Some(seam) = self.w.edge_seam(kind, side, stamped) {
            self.depth_mark(seam.arm);
        }
    }

    /// Closes the innermost level the template opened while it was dropped,
    /// or, with none, the writer's. What stood alone in that level on lines of
    /// its own ends its line.
    fn close_level(&mut self) {
        if let Some(line) = self.breaks_after.take() {
            let run = self.run();
            self.indent_fill(&run, line, 1);
            self.w.break_line();
            self.run = Some(run);
        }
        if self.levels.depth() == 0 {
            self.w.dedent(LayoutKinds::NONE);
        } else {
            let _ = self.levels.close();
        }
    }
}

/// While what the template writes is dropped, only what decides how the
/// ranges after it are filled is kept of it: its levels, its join arms and
/// its leaf edges. The rest goes to the writer.
impl<O: Output + ?Sized> RenderSink for Splice<'_, '_, O> {
    fn splice(&mut self, base: BaseSlice<'_>, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        if let Phase::Fill { part: ReplacedPart::Node, reached: false, breaks: on_own_line, .. } = self.phase {
            if !base.rows.whole && self.value.as_ref().is_some_and(|value| value.joins) {
                return self.join(base, body);
            }
            if on_own_line && !self.breaks_lines(body)? {
                self.stay_on_line();
            }
            self.start_through(base.at);
        }
        match self.live() {
            Some(w) => w.splice(base, body),
            None => body(self),
        }
    }

    fn splice_slot(&mut self, base: BaseSlice<'_>, slot: &str, item: ItemIndex, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        if self.value.is_some() || !(self.drops() || (self.is_past() && self.run.is_some())) {
            return body(self);
        }
        let parts = self.node.parts(base.rows, slot, item);
        let replaced = parts != Parts::default();
        if replaced && matches!(self.phase, Phase::Start { through: false }) {
            self.leave_start();
        }
        if let Some(all) = parts.all {
            self.fill(all, all.start, ReplacedPart::All);
            body(self)?;
            self.filled();
            return Ok(());
        }
        self.value = Some(Value::of(parts));
        if let Some(leading) = parts.leading {
            self.fill(leading, leading.end, ReplacedPart::Leading);
            self.reach();
        }
        body(self)?;
        self.filled();
        if self.value.take().is_some_and(|value| !value.framed) {
            self.skip([parts.node, parts.trailing].into_iter().flatten().map(|span| span.end).max());
        }
        if replaced {
            self.leave_start();
        }
        Ok(())
    }

    fn splice_sides(&mut self, base: BaseSlice<'_>) {
        let Some(value) = self.value.as_mut().filter(|value| value.frames == 0 && !value.in_side && value.parts == Parts::default()) else { return };
        value.joins = true;
        value.whole = base.rows.whole;
        value.parts = Parts { all: None, node: Some(base.span), leading: base.rows.leading, trailing: base.rows.trailing };
        if !self.is_first(base.span) {
            self.leave_start();
        }
        if let Some(leading) = base.rows.leading {
            self.fill(leading, leading.end, ReplacedPart::Leading);
            self.reach();
        }
    }

    fn within_side(&mut self, begins: bool) {
        if let Some(value) = self.value.as_mut().filter(|value| value.frames == 0) {
            value.in_side = begins;
        }
    }

    fn open_frame(&mut self, origin: Option<NodeIdOrCoordinate<'_>>) {
        let opens = self.value.as_mut().filter(|value| !value.in_side).is_some_and(|value| {
            value.frames += 1;
            value.framed = true;
            value.frames == 1
        });
        if opens {
            self.filled();
        }
        self.w.open_frame(origin);
        if opens {
            self.fill_node();
        }
    }

    fn close_frame(&mut self) {
        let closes = self.value.as_mut().filter(|value| !value.in_side).is_some_and(|value| {
            value.frames = value.frames.saturating_sub(1);
            value.frames == 0
        });
        if closes {
            self.filled();
        }
        self.w.close_frame();
        if let Some((parts, trailing)) = self.value.as_ref().filter(|_| closes).and_then(|value| Some((value.parts, value.parts.trailing?))) {
            self.fill(trailing, parts.node.map_or(trailing.start, |node| node.start), ReplacedPart::Trailing);
            self.reach();
        }
    }

    fn text_bytes(&mut self, text: &[u8]) -> RenderResult {
        match self.token(text) {
            Some(w) => w.text_bytes(text),
            None => Ok(()),
        }
    }

    fn layout_text_bytes(&mut self, text: &[u8]) -> RenderResult {
        match self.token(text) {
            Some(w) => w.layout_text_bytes(text),
            None => Ok(()),
        }
    }

    fn error_text_bytes(&mut self, text: &[u8], facts: &crate::byte_facts::ByteFacts) -> RenderResult {
        match self.token(text) {
            Some(w) => w.error_text_bytes(text, facts),
            None => Ok(()),
        }
    }

    fn verbatim(&mut self, before: Option<&[u8]>, text: &[u8], after: Option<&[u8]>) -> RenderResult {
        match self.token(text) {
            Some(w) => w.verbatim(before, text, after),
            None => Ok(()),
        }
    }

    fn unit_text(&mut self, kind: KindId, text: &[u8]) -> RenderResult {
        match self.token(text) {
            Some(w) => w.unit_text(kind, text),
            None => Ok(()),
        }
    }

    fn slice(&mut self, coord: NodeIdOrCoordinate<'_>) -> RenderResult {
        if self.drops() && self.joins.is_none() {
            self.leaf_edges = self.w.kind_of(coord).and_then(|kind| self.edges_of(kind));
        }
        match self.part() {
            Some(w) => w.slice(coord),
            None => Ok(()),
        }
    }

    #[cfg(feature = "arena")]
    fn render_record_entry(&mut self, record: crate::trivia::RecordRef, held: &dyn std::any::Any) -> RenderResult {
        if let Some(options) = self.w.options.filter(|_| self.drops()) {
            self.leave_start();
            let value = self.value.replace(Value::of(Parts::default()));
            let written = self.sources.render_record_entry(record, held, options, self);
            self.value = value;
            return written;
        }
        self.wrote = true;
        match self.live() {
            Some(w) => w.render_record_entry(record, held),
            None => Ok(()),
        }
    }

    fn render_through_template(&mut self, at: NodeIdOrCoordinate<'_>) -> RenderResult {
        match self.part() {
            Some(w) => w.render_through_template(at),
            None => Ok(()),
        }
    }

    fn join_arm(&mut self, arm: JoinArm) {
        match self.phase {
            Phase::End | Phase::Fill { reached: true, .. } => self.w.join_arm(arm),
            _ => self.arm = self.arm.or(arm),
        }
    }

    fn leaf_kind(&mut self, kind: KindId) {
        match self.live() {
            Some(w) => w.leaf_kind(kind),
            None => self.leaf_edges = self.edges_of(kind),
        }
    }

    fn leaf_edges(&mut self, leading: LayoutKinds, trailing: LayoutKinds) {
        match self.phase {
            Phase::End | Phase::Fill { reached: true, .. } => self.w.leaf_edges(leading, trailing),
            _ => self.leaf_edges = Some((leading, trailing)),
        }
    }

    fn unit_seam(&mut self, kind: KindId) {
        if let Some(w) = self.live() {
            w.unit_seam(kind);
        }
    }

    fn standalone_depth(&self, kind: KindId) -> bool {
        self.w.standalone_depth(kind)
    }

    fn enter_kind(&mut self, kind: KindId) {
        self.w.enter_kind(kind);
    }

    fn exit_kind(&mut self) {
        self.w.exit_kind();
    }

    fn site(&mut self, kind: KindId) {
        self.site_with(kind, SeamStrength::Declared);
    }

    fn site_with(&mut self, kind: KindId, strength: SeamStrength) {
        match self.live() {
            Some(w) => w.site_with(kind, strength),
            None => self.depth_mark(kind),
        }
    }

    fn site_at(&mut self, site: SiteId) {
        match self.live() {
            Some(w) => w.site_at(site),
            None => self.depth_at(site),
        }
    }

    fn separator_at(&mut self, site: SiteId) {
        match self.live() {
            Some(w) => w.separator_at(site),
            None => self.depth_at(site),
        }
    }

    fn flank_at(&mut self, site: SiteId) {
        match self.live() {
            Some(w) => w.flank_at(site),
            None => self.depth_at(site),
        }
    }

    fn list_open(&mut self, trailing_if_broken: bool) -> bool {
        self.filling().is_some_and(|w| w.list_open(trailing_if_broken))
    }

    fn list_gap(&mut self, place: ListPlace, site: Option<SiteId>) {
        if let Some(w) = self.live() {
            w.list_gap(place, site);
        }
    }

    fn list_close(&mut self) {
        if let Some(w) = self.live() {
            w.list_close();
        }
    }

    fn trailing_if_broken(&mut self, token: &str, tail: Option<SiteId>) -> RenderResult {
        match self.filling() {
            Some(w) => w.trailing_if_broken(token, tail),
            None => Ok(()),
        }
    }

    fn edge(&mut self, kind: KindId, side: Side, stamped: Option<EdgeArm>) {
        self.edge_as(kind, side, stamped, |w| w.edge(kind, side, stamped));
    }

    fn root_edge(&mut self, kind: KindId, side: Side, stamped: Option<EdgeArm>, flank: bool) {
        self.edge_as(kind, side, stamped, |w| w.root_edge(kind, side, stamped, flank));
    }

    fn unsited_edge(&mut self, kind: KindId, side: Side, stamped: Option<EdgeArm>) {
        if let Some(w) = self.live() {
            w.unsited_edge(kind, side, stamped);
        }
    }

    /// A token whose text is a line break has no bytes past the slice's end:
    /// it is held as the gap it stands for, which a render that ends there
    /// drops, as `boundary` holds one the slice ends with.
    fn seam(&mut self, kinds: LayoutKinds) {
        if self.is_past() {
            self.w.merge_seam(kinds);
        } else if let Some(w) = self.live() {
            w.seam(kinds);
        }
    }

    fn lexeme_seam(&mut self, kinds: LayoutKinds) {
        if self.is_past() {
            self.seam(kinds);
        } else if let Some(w) = self.live() {
            w.lexeme_seam(kinds);
        }
    }

    fn trivia_seam(&mut self, gap: LayoutKinds) {
        if let Some(w) = self.live() {
            w.trivia_seam(gap);
        }
    }

    fn trivia_join(&mut self, gap: LayoutKinds) {
        if let Some(w) = self.live() {
            w.trivia_join(gap);
        }
    }

    fn in_frame_of(&self, coord: NodeIdOrCoordinate<'_>) -> bool {
        self.w.in_frame_of(coord)
    }

    fn layout_depth(&mut self, delta: i32) {
        if let Some(w) = self.live() {
            w.layout_depth(delta);
        }
    }

    fn kind_of(&self, coord: NodeIdOrCoordinate<'_>) -> Option<KindId> {
        self.w.kind_of(coord)
    }

    fn stamp_of(&self, coord: NodeIdOrCoordinate<'_>) -> Option<KindId> {
        self.w.stamp_of(coord)
    }

    fn frames(&self, coord: NodeIdOrCoordinate<'_>) -> Result<crate::trivia::Frames, RenderError> {
        if self.drops() { Ok(crate::trivia::Frames::default()) } else { self.w.frames(coord) }
    }

    fn is_built(&self, at: NodeIdOrCoordinate<'_>) -> bool {
        self.w.is_built(at)
    }

    fn end_lines_after(&mut self, coord: NodeIdOrCoordinate<'_>) {
        match self.live() {
            Some(w) => w.end_lines_after(coord),
            None => self.line_end = LineEnd { after: Some(coord.into()), ..LineEnd::default() },
        }
    }

    fn boundary(&mut self, coord: NodeIdOrCoordinate<'_>, side: Side) {
        if let Some(w) = self.live() {
            w.boundary(coord, side);
        }
    }

    fn indent(&mut self) {
        match self.live() {
            Some(w) => w.indent(),
            None => self.levels.open(true),
        }
    }

    fn dedent(&mut self, seam: LayoutKinds) {
        match self.live() {
            Some(w) => w.dedent(seam),
            None => self.close_level(),
        }
    }

    fn ends_line(&self) -> bool {
        self.w.ends_line()
    }

    fn pending_break(&self) -> bool {
        self.w.pending_break()
    }

    fn at_body_start(&mut self) -> bool {
        self.live().is_some_and(RenderSink::at_body_start)
    }

    fn hold_line_end(&mut self, hold: LineHold) {
        match self.live() {
            Some(w) => w.hold_line_end(hold),
            None => self.line_end.hold = self.line_end.hold.max(Some(hold)),
        }
    }

    fn take_seam(&mut self) -> Option<HeldSeam> {
        self.live()?.take_seam()
    }

    fn take_blank_seam(&mut self) -> Option<HeldSeam> {
        self.live()?.take_blank_seam()
    }

    fn restore_seam(&mut self, seam: HeldSeam) {
        if let Some(w) = self.live() {
            w.restore_seam(seam);
        }
    }

    fn kind_has(&self, kind: KindId, flag: KindFlags) -> bool {
        self.w.kind_has(kind, flag)
    }

    fn swallow_cr(&mut self, on: bool) -> bool {
        self.w.swallow_cr(on)
    }

    fn drop_held_breaks(&mut self) {
        if let Some(w) = self.live() {
            w.drop_held_breaks();
        }
    }

    fn defer_trailing(&mut self, render: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        match self.live() {
            Some(w) => w.defer_trailing(render),
            None => render(self),
        }
    }

    fn seat_trailing(&mut self) -> RenderResult {
        match self.live() {
            Some(w) => w.seat_trailing(),
            None => Ok(()),
        }
    }
}

impl<'a, O: Output + ?Sized> Splice<'_, 'a, O> {
    /// One side of the edge of the kind `kind`, which `write` hands to the
    /// writer: the node's own first edge is written before its base slice, and
    /// its last one after the slice where that ends with it.
    fn edge_as(&mut self, kind: KindId, side: Side, stamped: Option<EdgeArm>, write: impl FnOnce(&mut SpacingWriter<'a, O>)) {
        if side == Side::After && self.ends() {
            self.finish();
        }
        match self.phase {
            Phase::Start { .. } if side == Side::Before && self.value.is_none() => write(self.w),
            _ => match self.live() {
                Some(w) => write(w),
                None => self.depth_at_edge(kind, side, stamped),
            },
        }
    }
}
