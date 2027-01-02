//! A changed node written over its base slice (`RenderSink::splice`): the
//! bytes it had are copied, and its template writes only what fills the
//! ranges its edits replaced.

use super::depth::Levels;
use super::{is_blank, Copied, Fills, Run, SpacingWriter};
use crate::layout::{BaseSlice, ReplacedPart, ReplacedRows};
use crate::layout_kinds::LayoutKinds;
use crate::options::{EdgeArm, KindFlags, Side};
use crate::output::{ListPlace, Output};
use crate::render::{HeldSeam, JoinArm, LineHold, RenderError, RenderResult, RenderSink, SourceTable, TokenEnds};
use crate::slot::{NodeIdOrCoordinate, NodeIdOrOwnedCoordinate, SeamArm};
use crate::spacing::SeamStrength;
use crate::types::{ItemIndex, KindId, NodeId, SiteId, Span};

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

/// Whether what the template of a node over `span` writes first fills a range
/// of `rows` that starts where the node does, or where it does without the
/// items that stood first.
fn starts_replaced(rows: &ReplacedRows, span: Span) -> bool {
    let mut left_out = rows.slots.iter().map(|row| (row.part, row.left_out()));
    match left_out.next() {
        Some((ReplacedPart::Kept, gone)) => gone.start == span.start && left_out.next().is_some_and(|(_, next)| next.start == gone.end),
        Some((_, first)) => first.start == span.start,
        None => false,
    }
}

/// Where the items stand that are being written and are none of the slice.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Added {
    /// Before the first that is kept: what the template writes between them
    /// and that one goes with them.
    First,
    /// After one that is kept, or that stood at another place of the slice:
    /// what the template writes between that one and them goes with them.
    After,
    /// After a new one that took the place of one, which they fill with it:
    /// the gap after the place stays as it is.
    With,
}

/// What the template places between two tokens, held while it is dropped
/// beside an item that others are added next to: it is the one side of the
/// gap between them that the bytes of the item don't tell
/// (`Splice::place_gap`).
enum Gap {
    Seam(SeamArm),
    Unsited(KindId, Side, Option<EdgeArm>),
    Kinds(LayoutKinds),
    Boundary(NodeIdOrOwnedCoordinate, Side),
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
                ReplacedPart::OtherKind | ReplacedPart::Moved if parts.leading.is_some() => &mut parts.node,
                ReplacedPart::All | ReplacedPart::OtherKind | ReplacedPart::Moved => &mut parts.all,
                ReplacedPart::Node => &mut parts.node,
                ReplacedPart::Leading => &mut parts.leading,
                ReplacedPart::Trailing => &mut parts.trailing,
                ReplacedPart::Kept | ReplacedPart::Added => break,
            };
            *held = Some(row.span);
            parts.moved |= row.part == ReplacedPart::Moved;
            self.next += 1;
        }
        parts
    }

    /// Whether the next of `rows`, the node's, is the one of `part` for item
    /// `item` of `slot`.
    fn is_next(&self, rows: &ReplacedRows, slot: &str, item: ItemIndex, part: ReplacedPart) -> bool {
        rows.slots.get(self.next).is_some_and(|row| row.part == part && row.item == item && row.slot == slot)
    }

    /// The range of the row `is_next` tells of, which is passed.
    fn take(&mut self, rows: &ReplacedRows, slot: &str, item: ItemIndex, part: ReplacedPart) -> Option<Span> {
        let found = self.is_next(rows, slot, item, part).then(|| rows.slots[self.next].span);
        self.next += usize::from(found.is_some());
        found
    }
}

/// The ranges of one slot's value.
#[derive(Clone, Copy, Default, PartialEq, Eq)]
struct Parts {
    all: Option<Span>,
    node: Option<Span>,
    leading: Option<Span>,
    trailing: Option<Span>,
    /// Whether the value stood at another place of the slice
    /// (`ReplacedPart::Moved`).
    moved: bool,
}

/// Where an item of a list comes from.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Came {
    /// It stands where it stood in the slice.
    Stood,
    /// It is none of the slice, and took the place of one that was.
    New,
    /// It stood at another place of the slice, or is new and took no place.
    Moved,
}

impl Parts {
    /// Where the list item comes from whose ranges these are.
    fn came(self) -> Came {
        match self {
            Self { moved: true, .. } => Came::Moved,
            Self { all: Some(_), .. } | Self { node: Some(_), .. } => Came::New,
            _ => Came::Stood,
        }
    }
}

/// Two items of a list that come one after the other and didn't in the slice.
/// The blank line in the gap the slice has between them belongs to the item
/// that stood before it there, so it isn't copied.
#[derive(Clone, Copy)]
struct Parted {
    /// Where the first ends in the slice, when it is the one that stood
    /// there: the blank line after it is its own, and stays after it.
    after: Option<u32>,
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
    /// The ranges past its trailing side that are left out
    /// (`ReplacedRows::beside`).
    after: Vec<Span>,
}

impl Value {
    fn of(parts: Parts) -> Self {
        Self { parts, frames: 0, framed: false, in_side: false, joins: false, whole: false, after: Vec::new() }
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
    /// The items being written that are none of the slice, by where they
    /// stand.
    added: Option<Added>,
    /// Whether such items follow one the template stands in: they, and not
    /// it, end the slice.
    goes_on: bool,
    /// What the template placed since the last token of an item that added
    /// ones follow (`Side::After`), or before the first of one that they
    /// stand before; none where no added one is next to it.
    gap: Option<(Side, Vec<Gap>)>,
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
    /// The last characters after which the last token passed joins what
    /// follows it (`JoinArm::next`, `RenderSink::joins_next`).
    joins_next: TokenEnds,
    leaf_edges: Option<(LayoutKinds, LayoutKinds)>,
    /// Whether a token was written into the range being filled.
    wrote: bool,
    /// Where the range filled last starts, when it was filled on lines of its
    /// own and no token has passed since.
    breaks_after: Option<u32>,
    /// What the item passed last and the next are, when they come one after
    /// the other here alone.
    parted: Option<Parted>,
    /// Where the blank line after the item passed last goes, while the list
    /// writes the separator after it (`RenderSink::blank_after_item`).
    blank: Option<Blank>,
    /// While the template is only asked about its lists (`indents_added`):
    /// whether a level is open in the node at one that items are added to.
    asked: Option<bool>,
    /// Which of the writer's copies (`Placed::copies`) hold the bytes of the
    /// slice copied so far, in their order, and how many bytes each starts
    /// with that are none of them, those of another node copied before them;
    /// while a render asks for where nodes land, and none once some were
    /// written otherwise than they stand in the source.
    copied: Option<Vec<(usize, usize)>>,
    /// The changed nodes the slice went on through, each with its bytes in
    /// the source and where what its template wrote itself lies.
    joined: Vec<(NodeId, Span, Fills)>,
}

/// Where a changed node over `span` of `source` lies in the output, `copied`
/// the copies of the source's bytes around what was filled, in their order,
/// and `fills` what its template wrote: from the first of both to the end of
/// the last. An entry beside the first or the last value it holds lies in it,
/// as in no read node: a copy of its bytes holds all that it does. None where
/// that tells no place: with nothing written, and where it would start or end
/// in a blank that can be the node's own or lie between two values, or
/// started or ended in one that is gone.
fn place_of(copied: &[Copied], source: &[u8], span: Span, fills: Fills) -> Option<std::ops::Range<usize>> {
    let Fills { own: filled, sides, unknown: false, .. } = fills else { return None };
    let own = own_place(copied, source, span, filled)?;
    Some(sides.map_or(own.clone(), |sides| own.start.min(sides.start)..own.end.max(sides.end)))
}

/// `place_of` but for the entries beside what the node holds, `filled` the
/// rest of what its template wrote.
fn own_place(copied: &[Copied], source: &[u8], span: Span, filled: Option<std::ops::Range<usize>>) -> Option<std::ops::Range<usize>> {
    let from = source.as_ptr() as usize;
    let std::ops::Range { start, end } = span.range();
    let blank = |at: usize| source.get(at).is_some_and(|&byte| is_blank(byte));
    let held = &copied[copied.partition_point(|copy| copy.from + copy.len <= from + start)..copied.partition_point(|copy| copy.from < from + end)];
    let (Some(first), Some(last)) = (held.first(), held.last()) else {
        return filled.filter(|_| start < end && !blank(start) && !blank(end - 1));
    };
    let (at, to) = (start.max(first.from - from), end.min(last.from + last.len - from));
    let own = first.out + from + at - first.from..last.out + from + to - last.from;
    let (before, after) = (filled.as_ref().is_some_and(|filled| filled.start < own.start), filled.as_ref().is_some_and(|filled| filled.end > own.end));
    let starts = at == start || !blank(start) && (before || !blank(at));
    let ends = to == end || !blank(end - 1) && (after || !blank(to - 1));
    let (one, other) = filled.map_or((own.start, own.end), |filled| (own.start.min(filled.start), own.end.max(filled.end)));
    (starts && ends && one < other).then_some(one..other)
}

/// Where the blank line after an item goes.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Blank {
    /// Nowhere: the item has none, and those in the gap go.
    Gone,
    /// Where the item ends: no separator has passed.
    Here,
    /// After the separator, where the last line break of the gap there starts.
    After(u32),
}

/// The blank space of `text` from byte `at` on: where it ends, and where its
/// last line break starts when it holds a blank line.
fn gap_at(text: &[u8], at: usize) -> (usize, Option<usize>) {
    let rest = text.get(at..).unwrap_or_default();
    let gap = &rest[..rest.iter().take_while(|&&byte| is_blank(byte)).count()];
    let mut breaks = gap.iter().enumerate().rev().filter(|&(_, &byte)| byte == b'\n').map(|(at, _)| at);
    let last = breaks.next().filter(|_| breaks.next().is_some());
    (at + gap.len(), last.map(|last| crate::line_endings::break_start(text, at + last)))
}

impl<'s, 'a, O: Output + ?Sized> Splice<'s, 'a, O> {
    /// Writes the node with the ranges `rows` replaced over its base slice,
    /// the bytes `span` of `source`, which `at` names; `body` is its
    /// template.
    pub(super) fn write(w: &'s mut SpacingWriter<'a, O>, sources: &'a dyn SourceTable, (at, source, span): (NodeIdOrOwnedCoordinate, &'a [u8], Span), rows: &ReplacedRows, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        let mut splice = Splice::over(w, sources, (at, source, span), starts_replaced(rows, span));
        body(&mut splice)?;
        splice.leave(rows)?;
        splice.place_joined();
        Ok(())
    }

    /// Records where each changed node the slice went on through lies
    /// (`place_of`).
    fn place_joined(&mut self) {
        let Some(placed) = self.w.copies.as_mut().filter(|_| !self.joined.is_empty()) else { return };
        let Some(copied) = &self.copied else {
            placed.unplaced = true;
            return;
        };
        let copied: Vec<_> = copied.iter().map(|&(copy, before)| placed.copies[copy].after(before)).collect();
        for (node, span, fills) in self.joined.drain(..) {
            let run = fills.run;
            match place_of(&copied, self.source, span, fills) {
                Some(out) => self.w.place_node(node, out, run),
                None => self.w.leave_unplaced(),
            }
        }
    }

    /// Has the writer write bytes of the slice, as `write` does, and notes
    /// which copy holds them (`copied`).
    fn copy(&mut self, write: impl FnOnce(&mut SpacingWriter<'a, O>)) {
        let held = self.w.copies.as_ref().and_then(|placed| Some((placed.copies.len(), placed.copies.last()?.len)));
        let before = self.w.last_own;
        write(self.w);
        let Some(placed) = &self.w.copies else { return };
        let first = held.map_or(0, |(copies, last)| copies - usize::from(placed.copies[copies - 1].len > last));
        if first == placed.copies.len() {
            self.copied.take_if(|_| self.w.last_own != before);
        } else if let Some(copied) = &mut self.copied {
            if copied.last().is_none_or(|&(copy, _)| copy != first) {
                copied.push((first, held.filter(|&(copies, _)| first < copies).map_or(0, |(_, last)| last)));
            }
            copied.extend((first + 1..placed.copies.len()).map(|copy| (copy, 0)));
        }
    }

    /// The sink for the template of the node `at` names, over the bytes
    /// `span` of `source`, whose first value fills a range that starts where
    /// it does with `through` (`Phase::Start`).
    fn over(w: &'s mut SpacingWriter<'a, O>, sources: &'a dyn SourceTable, (at, source, span): (NodeIdOrOwnedCoordinate, &'a [u8], Span), through: bool) -> Self {
        Splice {
            opened_at: w.levels(),
            indent: w.fill_indent.clone(),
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
            added: None,
            goes_on: false,
            gap: None,
            trailing: 0,
            line_end: LineEnd::default(),
            levels: Levels::default(),
            lines: vec![(span.start, None)],
            arm: JoinArm::NONE,
            joins: None,
            leading: None,
            joins_next: TokenEnds::ANY,
            leaf_edges: None,
            wrote: false,
            breaks_after: None,
            parted: None,
            blank: None,
            asked: None,
            copied: Some(Vec::new()),
            joined: Vec::new(),
        }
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
                let separator = self.separator_end(text);
                self.pass(self.arm.next);
                if let Some(at) = separator {
                    self.leave_blank_lines(at);
                }
            }
            return None;
        }
        if !text.is_empty() {
            self.enter_unframed();
            self.wrote = true;
        }
        self.live()
    }

    /// Where `text`, which passes next, ends, when it is the separator after
    /// an item whose blank line goes behind it, or goes.
    fn separator_end(&self, text: &[u8]) -> Option<usize> {
        let run = self.run.as_ref().filter(|_| matches!(self.blank, Some(Blank::Gone | Blank::Here)))?;
        let (from, _) = gap_at(&self.source[..run.end], run.at);
        self.source[from..run.end].starts_with(text).then_some(from + text.len())
    }

    /// Leaves out the blank lines after the separator, which ends at byte
    /// `at`: the one after the item before it goes there, or none.
    fn leave_blank_lines(&mut self, at: usize) {
        let end = self.run.as_ref().and_then(|run| gap_at(&self.source[..run.end], at).1);
        if let Some(end) = end {
            self.leave_out(Span { start: crate::types::narrow(at), end: crate::types::narrow(end) });
        }
        self.blank = self.blank.filter(|&blank| blank == Blank::Here).map(|_| Blank::After(crate::types::narrow(end.unwrap_or(at))));
    }

    /// The blank line that belongs to the item that ends at byte `after` of
    /// the slice, before or after the `separator` that follows it
    /// (`list_slots::sets_apart`).
    fn blank_after(&self, after: u32, separator: &str) -> Option<LayoutKinds> {
        let from = after as usize;
        let text = &self.source[..self.span.end as usize];
        let ends_line = text.get(..from)?.ends_with(b"\n");
        let (gap, _) = gap_at(text, from);
        let token = (!separator.is_empty() && text[gap..].starts_with(separator.as_bytes())).then_some(gap..gap + separator.len());
        let to = token.as_ref().map_or(gap, |token| gap_at(text, token.end).0);
        let token = token.map(|token| (Span { start: crate::types::narrow(token.start), end: crate::types::narrow(token.end) }, false));
        crate::list_slots::sets_apart(self.source, after - u32::from(ends_line), crate::types::narrow(to), token)
    }

    /// Whether what is copied next follows a range that was filled, with no
    /// token between.
    fn follows_fill(&self) -> bool {
        self.joins.is_none() && self.run.as_ref().is_some_and(|run| run.filled.is_some())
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
        if whole {
            self.break_from_line();
        }
    }

    /// What fills the range goes on a line of its own where the template
    /// opened a level.
    fn break_from_line(&mut self) {
        if let Phase::Fill { breaks, .. } = &mut self.phase {
            *breaks = self.levels.armed();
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
            self.pass(TokenEnds::ANY);
            return None;
        }
        self.enter_unframed();
        self.wrote = true;
        self.live()
    }

    /// A token, or a value with no replaced range, passes: its bytes are
    /// copied with what is written next.
    fn pass(&mut self, joins_next: TokenEnds) {
        self.leave_start();
        self.pass_gap();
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
        let opens_a_line = self.source[span.start as usize..span.end as usize].iter().take_while(|&&byte| is_blank(byte)).any(|&byte| matches!(byte, b'\n' | b'\r'));
        let copies = run.at < run.edge(span.start);
        if copies {
            let follows = matches!(part, ReplacedPart::Trailing | ReplacedPart::Added) && self.added != Some(Added::First);
            self.enter_copy();
            self.copy(|w| w.copy_run(&mut run, span.start, !follows));
            self.w.join_pending = JoinArm::NONE;
            self.w.leaf_leading = None;
            if run.gap.as_ref().is_none_or(|&(_, alone)| !alone) {
                self.w.joins_next = if part == ReplacedPart::Leading { TokenEnds::ANY } else { self.joins_next };
            }
        }
        if matches!(self.added, Some(Added::After | Added::With)) {
            if let Some((gap, _)) = run.gap.take() {
                self.w.copying = if let std::borrow::Cow::Borrowed(gap) = gap { self.w.gap_copy(gap) } else { None };
                self.w.write_chunk(&gap, super::Write::Exact);
                self.w.copying = None;
            }
            self.place_gap();
        }
        if copies {
            self.end_line(span.start);
            if let Some((gap, _)) = &run.gap {
                self.w.widen_line_end(gap);
            }
            on_own_line &= run.gap.take_if(|(gap, _)| on_own_line && !gap.contains(&b'\n')).is_some();
            self.w.meet_run_gap(&mut run, opens_a_line);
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
            sides = if self.ends_at(after.at(), at) { None } else { self.sides_end(after.at()) };
        }
        if let Some(hold) = hold.max(sides).max(self.error_end(at)) {
            self.w.hold_line_end(hold);
        }
    }

    /// Whether nothing but blank space stands between the node `node`, of the
    /// slice, and byte `at`: no trailing side of it was copied.
    fn ends_at(&self, node: NodeIdOrCoordinate<'_>, at: u32) -> bool {
        let between = node.span(self.sources).and_then(|span| self.source.get(span.end as usize..at as usize));
        between.is_some_and(|bytes| bytes.iter().all(|&byte| is_blank(byte)))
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
        let mut w = self.w.aside(self.sources, &mut written);
        frames.iter().rev().try_for_each(|frame| frame.frame_trailing(&mut w)).ok()?;
        w.line_end_held
    }

    /// The template goes on to fill `span` with `part` of a value, on whose
    /// line `line` lies.
    fn fill(&mut self, span: Span, line: u32, part: ReplacedPart) {
        self.phase = Phase::Fill { span, line, part, reached: false, breaks: false };
        self.wrote = false;
        self.gap.take_if(|(side, _)| *side == Side::Before);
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
        let before = self.added.take() == Some(Added::First);
        run.fill(if before { ReplacedPart::Leading } else { part }, span.end);
        let ends = run.at >= run.end && !self.goes_on;
        self.run = Some(run);
        self.breaks_after = (breaks && !ends).then_some(line);
        self.phase = Phase::Copy;
        self.hold_after();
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
            self.w.tail = Some(std::borrow::Cow::Owned(gap.into_owned()));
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
        self.drops() && self.value.is_none() && self.trailing == 0 && !self.goes_on && self.node.span.end == self.span.end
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
        self.copy(|w| w.close_run(run));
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
        let joined = self.w.join_frame(at);
        let at = NodeIdOrOwnedCoordinate::from(at);
        if self.gap.as_ref().is_some_and(|&(side, _)| side == Side::Before) && !self.continues_at(span) {
            self.gap = None;
        }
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
        if let Some(joined) = joined {
            let fills = self.w.leave_joined();
            self.joined.push((joined, span, fills));
        }
        self.leave_start();
        self.lines.pop();
        self.trailing -= trailing;
        self.node = node;
        self.value = value;
        Ok(())
    }

    /// The template comes to item `item` of `slot`: the first that is kept, up
    /// to which the bytes of the items that stood before it are left out, or
    /// one put before that. Of a value whose leading side a token of the node
    /// divides, the stretches before that token are left out too.
    fn enter_item(&mut self, rows: &ReplacedRows, slot: &str, item: ItemIndex) {
        while let Some(gone) = self.node.take(rows, slot, item, ReplacedPart::Kept) {
            self.keep_from(gone);
        }
        if let Some(at) = self.node.take(rows, slot, item, ReplacedPart::Added) {
            self.add(at, Added::First);
        }
    }

    /// The template has written the item before item `next` of `slot`, and
    /// goes on with what stands between them: that belongs to `next` where it
    /// is kept, and to the items added there otherwise, save a blank line,
    /// which belongs to the item before it (`Parted`): `came` tells where
    /// that one comes from.
    fn leave_item(&mut self, rows: &ReplacedRows, slot: &str, next: ItemIndex, came: Came) {
        if self.added == Some(Added::First) {
            return;
        }
        let parted = |after: u32| (came != Came::New).then_some(Parted { after: (came == Came::Stood).then_some(after) });
        if let Some(gone) = self.node.take(rows, slot, next, ReplacedPart::Kept) {
            self.keep_from(gone);
            self.parted = parted(gone.start);
        } else if let Some(after) = self.node.take(rows, slot, next, ReplacedPart::Added) {
            self.add(after, if came == Came::New { Added::With } else { Added::After });
            self.parted = parted(after.end);
        } else if came == Came::Moved {
            self.parted = parted(0);
        }
    }

    /// The template goes on to write items that are none of the slice, which
    /// `at` places (`ReplacedPart::Added`).
    fn add(&mut self, at: Span, added: Added) {
        self.leave_unfilled_start();
        self.fill(Span { start: at.end, end: at.end }, at.start, ReplacedPart::Added);
        self.added = Some(added);
    }

    /// The slice is copied from the end of `gone` on. What stood there is left
    /// out: the items added fill it, or nothing does.
    fn keep_from(&mut self, gone: Span) {
        self.leave_unfilled_start();
        match &mut self.phase {
            Phase::Fill { span, .. } if self.added.is_some() => {
                span.end = gone.end;
                let before = self.added == Some(Added::First);
                self.filled();
                if before {
                    self.gap = Some((Side::Before, Vec::new()));
                }
            }
            _ => self.leave_out(gone),
        }
    }

    /// The slice is copied up to `gone`, whose bytes nothing fills.
    fn leave_out(&mut self, gone: Span) {
        self.fill(gone, gone.start, ReplacedPart::Trailing);
        self.filled();
    }

    /// A token passes: the gap before it is placed, and one after it is to be
    /// held where added items follow the one it is in.
    fn pass_gap(&mut self) {
        match &mut self.gap {
            Some((Side::Before, _)) => self.place_gap(),
            Some((Side::After, held)) => held.clear(),
            None => {}
        }
        self.hold_after();
    }

    /// Holds what the template places from here on, where added items follow
    /// the one it stands in.
    fn hold_after(&mut self) {
        if self.goes_on && self.gap.is_none() {
            self.gap = Some((Side::After, Vec::new()));
        }
    }

    /// Has the writer place what the template placed beside the item next to
    /// which others are added. A comment before the item that comes next
    /// stands between it and them, and takes its own.
    fn place_gap(&mut self) {
        let Some((_, gap)) = self.gap.take() else { return };
        let starts_later = |gap: &Gap| matches!(gap, Gap::Boundary(coord, Side::Before) if coord.at().span(self.sources).is_some_and(|span| !self.continues_at(span)));
        if gap.iter().any(starts_later) {
            return;
        }
        for gap in gap {
            match gap {
                Gap::Seam(seam) => self.w.seam_arm(seam),
                Gap::Unsited(kind, side, stamped) => self.w.unsited_edge(kind, side, stamped),
                Gap::Kinds(kinds) => self.w.seam(kinds),
                Gap::Boundary(coord, side) => self.w.boundary(coord.at(), side),
            }
        }
    }

    /// Whether the bytes that are copied next start where `span` does.
    fn continues_at(&self, span: Span) -> bool {
        self.run.as_ref().is_some_and(|run| run.at == run.edge(span.start))
    }

    /// Holds `gap`, when one beside the item being passed is asked for.
    fn hold_gap(&mut self, gap: impl FnOnce() -> Gap) {
        if let Some((_, held)) = &mut self.gap {
            held.push(gap());
        }
    }

    /// Takes on what `seam`, placed while the template is dropped, does to
    /// its levels, and holds it where it is a gap.
    fn pass_seam(&mut self, seam: SeamArm) {
        if self.w.moves_depth(seam.arm) {
            self.depth_mark(seam.arm);
        } else {
            self.hold_gap(|| Gap::Seam(seam));
        }
    }

    /// `leave_start` for a range that is filled first and doesn't start where
    /// the slice does.
    fn leave_unfilled_start(&mut self) {
        if matches!(self.phase, Phase::Start { through: false }) {
            self.leave_start();
        }
    }

    /// Writes the value of a slot, `body`, whose ranges are `parts`.
    fn splice_value(&mut self, parts: Parts, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        let replaced = parts != Parts::default();
        if replaced {
            self.leave_unfilled_start();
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
        if let Some(value) = self.value.take() {
            if !value.framed {
                self.skip([parts.node, parts.trailing].into_iter().flatten().map(|span| span.end).max());
            }
            value.after.into_iter().for_each(|gone| self.leave_out(gone));
        }
        if replaced {
            self.leave_start();
        }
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

    /// `pass_seam` for the arm the options give `site`.
    fn pass_site(&mut self, site: SiteId) {
        if let Some(options) = self.w.options {
            self.pass_seam(options.site_arm(site));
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

impl<'a, O: Output + ?Sized> SpacingWriter<'a, O> {
    /// A writer into `out`, under this one's options, that tells how what is
    /// written comes out and leaves this one as it is.
    fn aside<'o>(&self, sources: &'a dyn SourceTable, out: &'o mut Vec<u8>) -> SpacingWriter<'o, Vec<u8>>
    where
        'a: 'o,
    {
        let mut w = SpacingWriter::new(out, self.word).with_sources(sources).with_indent(self.indent);
        if let Some(table) = self.table {
            w = w.with_table(table);
        }
        if let Some(options) = self.options {
            w = w.with_options(options);
        }
        w
    }

    /// Whether `body`, the template of a node laid out anew, breaks a line
    /// between two tokens of the node, with a blank before it on its line.
    fn breaks_lines(&self, sources: &'a dyn SourceTable, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> Result<bool, RenderError> {
        let mut written = Vec::new();
        let mut w = self.aside(sources, &mut written);
        w.last = Some(' ');
        w.indent();
        body(&mut w)?;
        Ok(w.line_depth > 0)
    }

    /// Whether `body`, the template of the changed node `at` names, over the
    /// bytes `span` of `source`, sets a list of the node that items are added
    /// to on lines of their own, at a level it opens or, with `opened`, at the
    /// one the node starts at. Such a node is laid out anew where it stood on
    /// one line (`adds_to_line`).
    pub(super) fn adds_lines(&self, sources: &'a dyn SourceTable, opened: bool, at: (NodeIdOrCoordinate<'_>, &'a [u8], Span), body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> Result<bool, RenderError> {
        Ok((opened || self.indents_added(sources, at, body)?) && self.breaks_lines(sources, body)?)
    }

    /// Whether `body` opens a level in the node before a list that items are
    /// added to.
    fn indents_added(&self, sources: &'a dyn SourceTable, (at, source, span): (NodeIdOrCoordinate<'_>, &'a [u8], Span), body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> Result<bool, RenderError> {
        let mut written = Vec::new();
        let mut w = self.aside(sources, &mut written);
        let mut splice = Splice { phase: Phase::Copy, unplaced: None, goes_on: true, asked: Some(false), ..Splice::over(&mut w, sources, (at.into(), source, span), false) };
        body(&mut splice)?;
        Ok(splice.asked == Some(true))
    }
}

/// Whether `rows` add items to a list whose slot `is_of` names.
fn adds_items(rows: &ReplacedRows, is_of: impl Fn(&str) -> bool) -> bool {
    rows.slots.iter().any(|row| row.part == ReplacedPart::Added && is_of(&row.slot))
}

/// Whether `rows` add items to a list of a node that stood on one line, over
/// the bytes `span` of `source`.
pub(super) fn adds_to_line(rows: &ReplacedRows, source: &[u8], span: Span) -> bool {
    adds_items(rows, |_| true) && !source[span.start as usize..span.end as usize].iter().any(|byte| matches!(byte, b'\n' | b'\r'))
}

/// While what the template writes is dropped, only what decides how the
/// ranges after it are filled is kept of it: its levels, its join arms and
/// its leaf edges. The rest goes to the writer.
impl<O: Output + ?Sized> RenderSink for Splice<'_, '_, O> {
    fn splice(&mut self, base: BaseSlice<'_>, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        let mut adds_lines = false;
        if let Phase::Fill { part: ReplacedPart::Node, reached: false, breaks: on_own_line, .. } = self.phase {
            if !base.rows.whole && self.value.as_ref().is_some_and(|value| value.joins) {
                adds_lines = adds_to_line(base.rows, self.source, base.span) && self.w.adds_lines(self.sources, self.levels.armed(), (base.at, self.source, base.span), body)?;
                if !adds_lines {
                    self.w.item_spliced();
                    self.w.item_live(false);
                    return self.join(base, body);
                }
                self.break_from_line();
            } else if on_own_line && !self.w.breaks_lines(self.sources, body)? {
                self.stay_on_line();
            }
            self.start_through(base.at);
        }
        match self.live() {
            Some(w) if adds_lines => body(w),
            Some(w) => w.splice(base, body),
            None => body(self),
        }
    }

    fn splice_slot(&mut self, base: BaseSlice<'_>, slot: &str, item: ItemIndex, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        let followed = self.asked.is_none() && self.w.item_begin(base.at, slot, item);
        let written = self.slot_value(base, slot, item, body);
        self.w.item_end(followed);
        written
    }
    fn splice_sides(&mut self, base: BaseSlice<'_>) {
        let Some(value) = self.value.as_mut().filter(|value| value.frames == 0 && !value.in_side && value.parts == Parts::default()) else { return };
        value.joins = true;
        value.whole = base.rows.whole;
        value.parts = Parts { node: Some(base.span), leading: base.rows.leading, trailing: base.rows.trailing, ..Parts::default() };
        let (before, after) = base.rows.beside.split_at(base.rows.beside.partition_point(|gone| gone.end <= base.span.start));
        value.after = after.to_vec();
        if !self.is_first(base.span) {
            self.leave_start();
        }
        for &gone in before {
            self.leave_out(gone);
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
        self.w.within_side(begins);
    }

    fn name_frame(&mut self, node: crate::types::NodeId) {
        self.w.name_frame(node);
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
        self.w.item_live(!self.drops() || self.added.is_some());
    }

    fn close_frame(&mut self) {
        self.w.item_live(!self.drops() || self.added.is_some());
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
    fn render_record_entry(&mut self, record: crate::trivia::RecordRef) -> RenderResult {
        if let Some(options) = self.w.options.filter(|_| self.drops()) {
            self.leave_start();
            let value = self.value.replace(Value::of(Parts::default()));
            let written = self.sources.render_record_entry(record, options, self);
            self.value = value;
            return written;
        }
        self.wrote = true;
        match self.live() {
            Some(w) => w.render_record_entry(record),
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

    fn joins_next(&mut self) {
        match self.phase {
            Phase::End | Phase::Fill { reached: true, .. } => self.w.joins_next(),
            _ => self.joins_next = TokenEnds::ALL,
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
            None => self.pass_seam(SeamArm { arm: kind, strength }),
        }
    }

    fn site_at(&mut self, site: SiteId) {
        match self.live() {
            Some(w) => w.site_at(site),
            None => self.pass_site(site),
        }
    }

    fn separator_at(&mut self, site: SiteId) {
        match self.live() {
            Some(w) => w.separator_at(site),
            None => self.pass_site(site),
        }
    }

    fn flank_at(&mut self, site: SiteId) {
        match self.live() {
            Some(w) => w.flank_at(site),
            None => self.pass_site(site),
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
        match self.live() {
            Some(w) => w.unsited_edge(kind, side, stamped),
            None => self.hold_gap(|| Gap::Unsited(kind, side, stamped)),
        }
    }

    /// A token whose text is a line break has no bytes past the slice's end:
    /// it is held as the gap it stands for, which a render that ends there
    /// drops, as `boundary` holds one the slice ends with.
    fn seam(&mut self, kinds: LayoutKinds) {
        if self.is_past() {
            self.w.merge_seam(kinds);
        } else if let Some(w) = self.live() {
            w.break_replaced_gap(kinds);
            w.seam(kinds);
        } else {
            self.hold_gap(|| Gap::Kinds(kinds));
        }
    }

    fn lexeme_seam(&mut self, kinds: LayoutKinds) {
        if self.is_past() {
            self.seam(kinds);
        } else if let Some(w) = self.live() {
            w.break_replaced_gap(kinds);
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
        match self.live() {
            Some(w) => w.boundary(coord, side),
            None => self.hold_gap(|| Gap::Boundary(coord.into(), side)),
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

    /// While the template is dropped, the blank line is one that what filled
    /// the range before ends with.
    fn take_blank_seam(&mut self) -> Option<HeldSeam> {
        self.parted = None;
        if let Some(w) = self.live() {
            return w.take_blank_seam();
        }
        if self.follows_fill() { self.w.take_blank_seam() } else { None }
    }

    /// Where the item before a gap of the slice is another than stood there,
    /// or brings a blank line of its own, the blank lines in the gap go. One
    /// that came there has the blank line its kind's edge asks for too.
    fn blank_after_item(&mut self, separator: &str, opens: bool) -> Option<HeldSeam> {
        self.blank = None;
        let parted = self.parted.take();
        let own = parted.and_then(|parted| self.blank_after(parted.after?, separator));
        if let Some(w) = self.live() {
            if let Some(own) = own {
                w.trivia_seam(own);
            }
            return w.blank_after_item(separator, opens);
        }
        if !self.follows_fill() {
            return None;
        }
        if let Some(own) = own {
            self.w.trivia_seam(own);
        } else if parted.is_some_and(|parted| parted.after.is_none()) {
            self.w.own_blank();
        }
        let blank = self.w.blank_after_item(separator, opens);
        if parted.is_some() || blank.is_some() {
            if let Some(run) = &mut self.run {
                run.at = gap_at(&self.source[..run.end], run.at).1.unwrap_or(run.at);
            }
            let passes = !opens && !separator.is_empty();
            self.blank = blank.is_some().then_some(Blank::Here).or(passes.then_some(Blank::Gone));
        }
        blank
    }

    fn restore_seam(&mut self, seam: HeldSeam) {
        match self.blank.take() {
            Some(Blank::After(at)) => {
                let line = gap_at(&self.source[..self.span.end as usize], at as usize).0;
                self.fill(Span { start: at, end: at }, crate::types::narrow(line), ReplacedPart::Trailing);
                self.reach();
                self.w.restore_seam(seam);
                self.filled();
            }
            Some(Blank::Here) => {
                let run = self.run();
                self.indent_fill(&run, crate::types::narrow(gap_at(&self.source[..run.end], run.at).0), 0);
                self.run = Some(run);
                self.w.restore_seam(seam);
            }
            Some(Blank::Gone) | None => {
                if let Some(w) = self.live() {
                    w.restore_seam(seam);
                }
            }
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
                None => {
                    if let Some(seam) = self.w.edge_seam(kind, side, stamped) {
                        self.pass_seam(seam);
                    }
                }
            },
        }
    }
}

impl<O: Output + ?Sized> Splice<'_, '_, O> {
    /// `RenderSink::splice_slot`, past what follows the value for a render
    /// that asks where values land.
    fn slot_value(&mut self, base: BaseSlice<'_>, slot: &str, item: ItemIndex, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        if let Some(asked) = &mut self.asked {
            *asked |= self.levels.depth() > 0 && adds_items(base.rows, |of| of == slot);
            return Ok(());
        }
        if self.value.is_some() || !(self.drops() || self.added.is_some() || (self.is_past() && self.run.is_some())) {
            return body(self);
        }
        let next = ItemIndex(item.0 + 1);
        self.parted = None;
        self.enter_item(base.rows, slot, item);
        let came = if let Some(added) = self.added {
            body(self)?;
            if added == Added::With { Came::New } else { Came::Moved }
        } else {
            let parts = self.node.parts(base.rows, slot, item);
            let goes_on = self.goes_on;
            self.goes_on |= self.node.is_next(base.rows, slot, next, ReplacedPart::Added);
            self.splice_value(parts, body)?;
            self.goes_on = goes_on;
            parts.came()
        };
        self.leave_item(base.rows, slot, next, came);
        Ok(())
    }
}

#[cfg(test)]
mod place_tests {
    use super::{place_of, Fills};
    use crate::spacing::Copied;
    use crate::types::Span;

    const LIST: &[u8] = b"f(aa, bb, cc) x";
    const LINES: &[u8] = b"a:\n  b\n  c\nd";

    /// Where the node over `start..end` of `source` lies, when the pieces
    /// `from, out, len` of it were copied and its template wrote `filled`.
    fn of(source: &[u8], pieces: &[(usize, usize, usize)], (start, end): (u32, u32), filled: Option<std::ops::Range<usize>>) -> Option<std::ops::Range<usize>> {
        let at = source.as_ptr() as usize;
        let copied: Vec<_> = pieces.iter().map(|&(from, out, len)| Copied { from: at + from, out, len }).collect();
        place_of(&copied, source, Span { start, end }, Fills { own: filled, ..Fills::default() })
    }

    #[test]
    fn a_node_lies_from_the_first_of_its_bytes_copied_to_the_end_of_the_last() {
        assert_eq!(of(LIST, &[(0, 0, 15)], (2, 12), None), Some(2..12), "in one piece");
        assert_eq!(of(LIST, &[(0, 0, 4), (8, 4, 7)], (2, 12), None), Some(2..8), "a value left out between");
        assert_eq!(of(LIST, &[(0, 0, 2), (6, 2, 9)], (2, 12), None), Some(2..8), "its first value gone");
        assert_eq!(of(LIST, &[(0, 0, 8), (12, 8, 3)], (2, 12), None), Some(2..8), "its last value gone");
    }

    #[test]
    fn a_node_lies_around_what_was_filled_in_it() {
        assert_eq!(of(LIST, &[(0, 0, 2), (4, 5, 11)], (2, 12), Some(2..5)), Some(2..13), "its first value replaced");
        assert_eq!(of(LIST, &[(0, 0, 10), (12, 13, 3)], (2, 12), Some(10..13)), Some(2..13), "its last value replaced, after a blank");
        assert_eq!(of(LIST, &[(0, 0, 12), (12, 16, 3)], (2, 12), Some(12..16)), Some(2..16), "one put after the last");
        assert_eq!(of(LIST, &[(0, 0, 2), (12, 5, 3)], (2, 12), Some(2..5)), Some(2..5), "all of it replaced");
    }

    #[test]
    fn a_node_that_would_start_or_end_in_a_blank_that_may_not_be_its_own_has_no_place() {
        assert_eq!(of(LIST, &[(0, 0, 2), (5, 2, 10)], (2, 12), None), None);
        assert_eq!(of(LIST, &[(0, 0, 10), (12, 10, 3)], (2, 12), None), None);
        assert_eq!(of(LIST, &[(0, 0, 10), (12, 13, 3)], (2, 12), Some(4..6)), None, "what was filled lies before it");
    }

    #[test]
    fn a_node_that_starts_or_ends_in_a_blank_keeps_it_or_has_no_place() {
        assert_eq!(of(LINES, &[(0, 0, 5), (6, 7, 6)], (2, 10), Some(5..7)), Some(2..11), "its first item replaced");
        assert_eq!(of(LINES, &[(0, 0, 9), (10, 12, 2)], (2, 11), Some(9..12)), Some(2..13), "its last item, before the line break that ends it");
        assert_eq!(of(LINES, &[(0, 0, 2), (6, 7, 6)], (2, 10), Some(5..7)), None);
        assert_eq!(of(LINES, &[(0, 0, 9), (11, 12, 1)], (2, 11), Some(9..12)), None);
        assert_eq!(of(LINES, &[(0, 0, 2), (11, 6, 1)], (2, 11), Some(3..6)), None);
    }

    #[test]
    fn a_node_lies_around_the_entries_beside_what_it_holds() {
        let at = LIST.as_ptr() as usize;
        let place = |copied: &[(usize, usize, usize)], own, sides| {
            let copied: Vec<_> = copied.iter().map(|&(from, out, len)| Copied { from: at + from, out, len }).collect();
            place_of(&copied, LIST, Span { start: 2, end: 12 }, Fills { own, sides, ..Fills::default() })
        };
        assert_eq!(place(&[(0, 0, 2), (2, 8, 13)], None, Some(2..7)), Some(2..18), "one before its first value");
        assert_eq!(place(&[(0, 0, 12), (12, 18, 3)], None, Some(13..18)), Some(2..18), "one after its last");
        assert_eq!(place(&[(0, 0, 6), (6, 12, 9)], None, Some(6..11)), Some(2..18), "one between two");
        assert_eq!(place(&[(0, 0, 2), (4, 11, 11)], Some(8..11), Some(2..7)), Some(2..19), "one before a first value replaced");
        assert_eq!(place(&[(0, 0, 2), (5, 8, 10)], None, Some(2..7)), None, "one before a blank that may not be its own");
    }

    #[test]
    fn a_node_nothing_was_written_of_has_no_place() {
        assert_eq!(of(LIST, &[(0, 0, 2), (12, 2, 3)], (2, 12), None), None);
        assert_eq!(of(LIST, &[], (2, 12), None), None);
    }
}
