//! What the writer asks of the bytes of a source themselves, whichever node
//! a slice of them is of and whether the tree they were parsed as still
//! stands: which line breaks lie inside a token, which lines begin inside
//! one, how the breaks outside them are spelled, and which `ERROR` ends in
//! a token that goes on to the end of its line. They are read token by token
//! as the source is parsed (`Tokens`) and kept with the source.
//!
//! A token is a node with no children, an extra, whole, or the text between
//! two nodes that no node covers, as a comment a scanner passed over. The
//! nodes an `ERROR` holds are tokens as anywhere else, but the rest of its
//! text is none's; one with no node in it is a token, whole.

use crate::heap::HeapBytes;
use crate::line_endings::{before_last_breaks, breaks, is_break, BreakSpelling};
use crate::nodes::Kid;
use crate::options::{KindFlags, ResolvedOptions};
use crate::render::WhitespaceTable;
use crate::tree_sitter;
use crate::types::{narrow, NodeIndex, Span};

/// The facts of one source's bytes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ByteFacts {
    /// The breaks that end or lie inside a token, in source order, but for a
    /// token's last ones where they are layout and layout follows them.
    inside: Vec<TokenBreak>,
    spelling: BreakSpelling,
    /// Where each `ERROR` ends that owes the line break after it
    /// (`ByteFacts::owes_break`), in source order.
    owes: Vec<u32>,
}

/// A line break a token's text holds, by its last byte's offset.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct TokenBreak {
    at: u32,
    /// Whether it is a byte of the token and not layout: any but those that
    /// end a text that ends in layout (`Kid::ends_in_layout`).
    kept: bool,
    /// Whether the line after it begins inside a token: what that line
    /// starts with is text and no indentation.
    line: bool,
}

/// The facts of a source with no break inside a token and each break a `\n`.
pub static PLAIN: ByteFacts = ByteFacts { inside: Vec::new(), spelling: BreakSpelling::Lf, owes: Vec::new() };

impl HeapBytes for ByteFacts {
    fn heap_bytes(&self) -> usize {
        let Self { inside, spelling: _, owes } = self;
        inside.capacity() * std::mem::size_of::<TokenBreak>() + owes.heap_bytes()
    }
}

impl ByteFacts {
    /// The facts of `source`, parsed as `tree`, by the grammar whose
    /// whitespace table is `table` and whose options are `options`.
    #[must_use]
    pub fn of(tree: &tree_sitter::Tree, source: &[u8], table: &'static WhitespaceTable, options: &ResolvedOptions) -> Self {
        let mut tokens = Tokens::new(source, table, Some(options));
        tokens.under(&mut tree.walk());
        tokens.errors(&mut tree.walk());
        tokens.facts()
    }

    /// The facts of a source whose breaks outside tokens are spelled
    /// `spelling`, with a token's break at each offset of `kept`.
    #[cfg(test)]
    pub(crate) fn holding(spelling: BreakSpelling, kept: &[u32]) -> Self {
        ByteFacts { inside: kept.iter().map(|&at| TokenBreak { at, kept: true, line: false }).collect(), spelling, owes: Vec::new() }
    }

    /// The facts of an output whose breaks outside tokens are spelled
    /// `spelling`: for each of `parts`, a source's facts, bytes of that
    /// source and where the output holds a copy of them, what the source
    /// says of those bytes.
    #[cfg(feature = "arena")]
    pub(crate) fn of_copies<'f>(spelling: BreakSpelling, parts: impl Iterator<Item = (&'f ByteFacts, Span, u32)>) -> Self {
        let (mut inside, mut owes) = (Vec::new(), Vec::new());
        for (facts, span, out) in parts {
            inside.extend(facts.within(span).iter().map(|found| TokenBreak { at: found.at - span.start + out, ..*found }));
            owes.extend(facts.owes.iter().filter(|&&end| span.start < end && end <= span.end).map(|&end| end - span.start + out));
        }
        inside.sort_unstable_by_key(|found| found.at);
        inside.dedup_by_key(|found| found.at);
        owes.sort_unstable();
        owes.dedup();
        ByteFacts { inside, spelling, owes }
    }

    /// Whether they say no more than `PLAIN` does.
    #[must_use]
    pub fn is_plain(&self) -> bool {
        *self == PLAIN
    }

    /// How the breaks outside tokens are spelled.
    #[must_use]
    pub fn spelling(&self) -> BreakSpelling {
        self.spelling
    }

    /// The offsets of the lines inside `span` that begin inside a token,
    /// sorted: anything that moves the text there leaves them where they
    /// are. A line that begins where `span` does is not inside it.
    #[must_use]
    pub fn lines(&self, span: Span) -> Vec<u32> {
        self.within(span).iter().filter(|found| found.line && found.at + 1 < span.end).map(|found| found.at + 1).collect()
    }

    /// The breaks inside `span` that are bytes of a token, each by its last
    /// byte's offset, sorted: a slice keeps them as they are where it
    /// respells the rest.
    #[must_use]
    pub fn breaks(&self, span: Span) -> Vec<u32> {
        self.within(span).iter().filter(|found| found.kept).map(|found| found.at).collect()
    }

    /// Whether the text at `span` owes the line break after it: it ends in
    /// an `ERROR`, in a token whose text ends only at a line break, as a
    /// line comment's does. What is written after it starts a new line. Any
    /// other text says so by the kind it ends in
    /// (`options::KindFlags::LINE_TERMINATED`).
    #[must_use]
    pub fn owes_break(&self, span: Span) -> bool {
        self.owes.binary_search(&span.end).is_ok()
    }

    /// The facts of the bytes at `span` as a text of their own.
    #[must_use]
    pub fn of_part(&self, span: Span) -> Self {
        let inside = self.within(span).iter().map(|found| TokenBreak { at: found.at - span.start, ..*found }).collect();
        Self { inside, spelling: self.spelling, owes: if self.owes_break(span) { vec![span.end - span.start] } else { Vec::new() } }
    }

    /// The facts of a text of its own (`of_part`) as the numbers they cross
    /// to JavaScript as, beside that text; none for plain ones. The first is
    /// how its breaks outside tokens are spelled, with `OWES` where what is
    /// written after the text starts a new line. Two follow for each break
    /// inside a token: its offset, and what it is.
    #[must_use]
    pub fn numbers(&self) -> Option<Vec<u32>> {
        if self.is_plain() {
            return None;
        }
        let spelling = match self.spelling {
            BreakSpelling::Lf => 0,
            BreakSpelling::Crlf => 1,
            BreakSpelling::Other => 2,
        };
        let mut numbers = vec![spelling | if self.owes.is_empty() { 0 } else { Self::OWES }];
        numbers.extend(self.inside.iter().flat_map(|found| [found.at, u32::from(found.kept) | u32::from(found.line) << 1]));
        Some(numbers)
    }

    /// The facts of `text` that `numbers` gave, without a break where `text`
    /// has none.
    #[must_use]
    pub fn of_numbers(numbers: &[u32], text: &[u8]) -> Self {
        let Some((&first, breaks)) = numbers.split_first() else { return PLAIN.clone() };
        let spelling = match first & !Self::OWES {
            0 => BreakSpelling::Lf,
            1 => BreakSpelling::Crlf,
            _ => BreakSpelling::Other,
        };
        let mut inside: Vec<_> = breaks
            .as_chunks()
            .0
            .iter()
            .map(|&[at, what]| TokenBreak { at, kept: what & 1 != 0, line: what & 2 != 0 })
            .filter(|found| matches!(text.get(found.at as usize), Some(b'\n' | b'\r')))
            .collect();
        inside.sort_unstable_by_key(|found| found.at);
        Self { inside, spelling, owes: if first & Self::OWES == 0 { Vec::new() } else { vec![narrow(text.len())] } }
    }

    const OWES: u32 = 1 << 2;

    fn within(&self, span: Span) -> &[TokenBreak] {
        let from = self.inside.partition_point(|found| found.at < span.start);
        let to = self.inside.partition_point(|found| found.at < span.end);
        &self.inside[from..to.max(from)]
    }
}

/// A source's tokens met in source order, each once, and the facts found in
/// them. A token that ends before the next line break is passed with one
/// comparison.
pub struct Tokens<'s> {
    source: &'s [u8],
    table: &'static WhitespaceTable,
    options: Option<&'s ResolvedOptions>,
    /// Where what was met so far ends.
    passed: u32,
    /// The first byte of a line break at or after `passed`, or the source's
    /// end.
    next: u32,
    /// Whether the text of the token that ends at `passed` goes on after the
    /// break it ends in (`Kid::breaks_inside_text`), which only what follows
    /// it there says.
    goes_on: bool,
    inside: Vec<TokenBreak>,
    owes: Vec<u32>,
}

impl<'s> Tokens<'s> {
    #[must_use]
    pub fn new(source: &'s [u8], table: &'static WhitespaceTable, options: Option<&'s ResolvedOptions>) -> Self {
        let mut tokens = Self { source, table, options, passed: 0, next: 0, goes_on: false, inside: Vec::new(), owes: Vec::new() };
        tokens.pass(0);
        tokens
    }

    /// Meets `kid`, whose holder is no `ERROR`; `node` is the node itself,
    /// asked only of an `ERROR`, whose tokens it meets with it. One that was
    /// met before, with the extra or the `ERROR` that holds it, is passed
    /// over.
    #[inline]
    pub fn meet(&mut self, kid: &Kid, node: &tree_sitter::Node<'_>) {
        if kid.start < self.passed {
            return;
        }
        if kid.error() {
            self.error(node);
        }
        if kid.error() && kid.count > 1 && self.next < kid.end {
            self.under(&mut node.walk());
        } else {
            self.step(kid, false);
        }
    }

    /// The facts of the text of the extra at `span`, the token met last, as
    /// a text of its own.
    #[must_use]
    pub fn of_extra(&self, span: Span) -> ByteFacts {
        let from = self.inside.partition_point(|found| found.at < span.start);
        let inside: Vec<_> = self.inside[from..].iter().map(|found| TokenBreak { at: found.at - span.start, ..*found }).collect();
        let text = self.source.get(span.range()).unwrap_or_default();
        let kept = inside.iter().filter(|found| found.kept).map(|found| found.at as usize);
        let spelling = if text.contains(&b'\r') { BreakSpelling::outside(text, kept) } else { BreakSpelling::Lf };
        ByteFacts { inside, spelling, owes: Vec::new() }
    }

    /// The facts, every token met.
    #[must_use]
    pub fn facts(mut self) -> ByteFacts {
        self.leave(narrow(self.source.len()), false);
        self.inside.shrink_to_fit();
        self.owes.shrink_to_fit();
        let kept = self.inside.iter().filter(|found| found.kept).map(|found| found.at as usize);
        let spelling = if self.source.contains(&b'\r') { BreakSpelling::outside(self.source, kept) } else { BreakSpelling::Lf };
        ByteFacts { inside: self.inside, spelling, owes: self.owes }
    }

    /// Notes where the `ERROR` `error` ends when it owes the line break
    /// after it (`ByteFacts::owes_break`), by the last node with bytes at
    /// each level under it.
    fn error(&mut self, error: &tree_sitter::Node<'_>) {
        let Some(options) = self.options else { return };
        let mut cursor = error.walk();
        while cursor.goto_last_child() {
            while Span::of(&cursor.node()).range().is_empty() && cursor.goto_previous_sibling() {}
            if options.kind_has(crate::read::grammar_id(&cursor.node()), KindFlags::LINE_TERMINATED) {
                let span = Span::of(&cursor.node());
                if !span.ends_line(self.source) {
                    self.owes.push(span.end);
                }
                return;
            }
        }
    }

    /// Notes what each `ERROR` of the tree `cursor` walks owes, going under
    /// no `ERROR` and only under a node that holds one: `under` passes one
    /// by that no line break lies in.
    fn errors(&mut self, cursor: &mut tree_sitter::TreeCursor<'_>) {
        if cursor.node().is_error() {
            return self.error(&cursor.node());
        }
        if cursor.node().has_error() {
            let _ = crate::read::each_under::<std::convert::Infallible>(cursor, |cursor| {
                let node = cursor.node();
                if node.is_error() {
                    self.error(&node);
                }
                Ok(node.has_error() && !node.is_error())
            });
        }
    }

    /// Meets the node `cursor` stands on and each token under it, asking a
    /// node that ends before the next break for that end alone. The cursor
    /// ends where it started.
    fn under(&mut self, cursor: &mut tree_sitter::TreeCursor<'_>) {
        let mut holders: Vec<(u32, bool)> = Vec::new();
        loop {
            let node = cursor.node();
            let end = Span::of(&node).end;
            if end <= self.next && !self.goes_on {
                self.passed = end;
            } else {
                let kid = Kid::of(&node, NodeIndex::ROOT, None);
                self.step(&kid, holders.last().is_some_and(|&(_, error)| error));
                if self.passed < end {
                    if self.next < end && cursor.goto_first_child() {
                        holders.push((end, kid.error()));
                        continue;
                    }
                    self.leave(end, true);
                }
            }
            while !holders.is_empty() && !cursor.goto_next_sibling() {
                cursor.goto_parent();
                if let Some((end, error)) = holders.pop() {
                    self.leave(end, error);
                }
            }
            if holders.is_empty() {
                return;
            }
        }
    }

    /// Passes the text before `kid`, whose holder is an `ERROR` where
    /// `in_error`, and `kid` itself where it is a token.
    #[inline]
    fn step(&mut self, kid: &Kid, in_error: bool) {
        if self.goes_on {
            self.goes_on = false;
            if kid.start == self.passed {
                self.line_begins();
            }
        }
        if self.next < kid.start {
            self.between(kid.start, in_error);
        }
        self.passed = kid.start;
        if kid.count > 1 && (kid.error() || !kid.extra) {
            return;
        }
        if self.next < kid.end {
            self.token(kid);
        }
        self.passed = kid.end;
    }

    /// Passes what is left of a holder that ends at `end`, an `ERROR` where
    /// `error`.
    fn leave(&mut self, end: u32, error: bool) {
        if self.next < end {
            self.between(end, error);
        }
        self.passed = self.passed.max(end);
    }

    /// Passes the text from `passed` to `to`, which no node covers and some
    /// break lies in: a token where it is more than whitespace, but for an
    /// `ERROR`'s.
    fn between(&mut self, to: u32, in_error: bool) {
        let text = self.source.get(Span { start: self.passed, end: to }.range()).unwrap_or_default();
        if !in_error && !text.iter().all(u8::is_ascii_whitespace) {
            let start = self.passed + narrow(text.len() - crate::utf8::trim_start(text).len());
            let span = Span { start, end: start + narrow(crate::utf8::trim(text).len()) };
            self.breaks_in(span, span.end);
        }
        self.pass(to);
    }

    /// The breaks of the token `kid`, some break in it.
    fn token(&mut self, kid: &Kid) {
        let span = kid.span();
        if !kid.is_line_break(self.source, self.table) {
            let text = self.source.get(span.range()).unwrap_or_default();
            let layout = |kind| self.options.is_some_and(|options| options.kind_has(kind, KindFlags::LAYOUT_BREAKS));
            let kept = if kid.ends_in_layout(&layout) { span.start + narrow(before_last_breaks(text).len()) } else { span.end };
            self.breaks_in(span, kept);
            self.goes_on = kid.breaks_inside_text(self.source, self.table);
        }
        self.pass(span.end);
    }

    /// Notes each break of the token at `span`, those from `kept` on its
    /// layout.
    fn breaks_in(&mut self, span: Span, kept: u32) {
        let Some(text) = self.source.get(span.range()) else { return };
        for (at, len) in breaks(text) {
            let at = span.start + narrow(at + len - 1);
            let found = TokenBreak { at, kept: at < kept, line: self.source[at as usize] == b'\n' && at + 1 < span.end };
            if found.kept || found.line {
                self.inside.push(found);
            }
        }
    }

    /// The line after the break that ends at `passed` begins inside a token.
    fn line_begins(&mut self) {
        let at = self.passed - 1;
        match self.inside.last_mut() {
            Some(last) if last.at == at => last.line = true,
            _ => self.inside.push(TokenBreak { at, kept: false, line: true }),
        }
    }

    /// Moves `next` past `to`.
    fn pass(&mut self, to: u32) {
        let rest = self.source.get(to as usize..).unwrap_or_default();
        self.next = to + narrow(rest.iter().position(|&byte| is_break(byte)).unwrap_or(rest.len()));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_facts_of_a_text_cross_as_numbers_and_come_back_the_same() {
        let text = b"a \"p\r\nq\"\r\n// c";
        let inside = vec![TokenBreak { at: 5, kept: true, line: true }, TokenBreak { at: 9, kept: false, line: false }];
        for spelling in [BreakSpelling::Lf, BreakSpelling::Crlf, BreakSpelling::Other] {
            for owes in [Vec::new(), vec![narrow(text.len())]] {
                for inside in [Vec::new(), inside.clone()] {
                    let facts = ByteFacts { inside, spelling, owes: owes.clone() };
                    let numbers = facts.numbers();
                    assert_eq!(numbers.is_none(), facts.is_plain(), "only plain facts cross as none: {facts:?}");
                    assert_eq!(ByteFacts::of_numbers(&numbers.unwrap_or_default(), text), facts);
                }
            }
        }
    }

    #[test]
    fn numbers_that_name_no_line_break_of_the_text_are_left_out() {
        let facts = ByteFacts::of_numbers(&[ByteFacts::OWES, 3, 1, 1, 3, 99, 1, 0], b"a\nbcd");
        assert_eq!(facts, ByteFacts { inside: vec![TokenBreak { at: 1, kept: true, line: true }], spelling: BreakSpelling::Lf, owes: vec![5] });
        assert!(facts.owes_break(Span { start: 0, end: 5 }));
    }
}
