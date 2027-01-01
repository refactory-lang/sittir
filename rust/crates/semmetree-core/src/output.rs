//! Where the writer's resolved writes go: layout text, the bytes of a token,
//! a resolved gap, a line's indentation, and the lists a gap belongs to.

/// What is known of a resolved gap: whether its spelling was asked for by the
/// caller or the node, and whether it is a comment's line break standing in the
/// open list's own gap.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct GapFacts {
    pub explicit: bool,
    pub between_items: bool,
}

/// Which gap of a list the next gap is.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ListPlace {
    Head,
    AfterSeparator,
    Tail,
}

/// The receiver of a [`crate::spacing::SpacingWriter`]'s writes, as bytes. A
/// `Vec<u8>` takes them as they come, every line break of layout spelled `\n`;
/// a render's own output spells layout's breaks as its newline as it appends
/// them (`Spelled`, `break_output::BreakOutput`), so each offset is final once
/// written.
pub trait Output {
    /// Whether this output arranges lists, so the writer must report them.
    const LAYS_OUT: bool;
    /// Layout text, each line break of it spelled `\n`.
    fn text(&mut self, s: &[u8]);
    /// The bytes of a token or a comment that is not layout, or a slice of a
    /// source whose breaks outside tokens already take the render's newline:
    /// appended as they are.
    fn exact(&mut self, s: &[u8]);
    /// A resolved gap, layout as `text` is.
    fn gap(&mut self, text: &[u8], facts: GapFacts);
    fn indent(&mut self, unit: &str, depth: usize);
    fn list_open(&mut self);
    /// The next gap is the open list's `place`, whose site takes a line break
    /// when `admits_break`.
    fn list_gap(&mut self, place: ListPlace, admits_break: bool);
    fn list_close(&mut self);
    /// The open list asks for its trailing separator, ahead of a tail gap that
    /// takes a line break when `tail_admits_break`.
    fn trailing_if_broken(&mut self, token: &str, tail_admits_break: bool);
    fn finish(&mut self);
    /// The bytes of the render written so far, where what is appended next
    /// stands; none for an output that still arranges what it took.
    fn written(&self) -> Option<usize> {
        None
    }
}

impl Output for Vec<u8> {
    const LAYS_OUT: bool = false;

    fn written(&self) -> Option<usize> {
        Some(self.len())
    }

    fn text(&mut self, s: &[u8]) {
        self.extend_from_slice(s);
    }

    fn exact(&mut self, s: &[u8]) {
        self.extend_from_slice(s);
    }

    fn gap(&mut self, text: &[u8], _: GapFacts) {
        self.extend_from_slice(text);
    }

    fn indent(&mut self, unit: &str, depth: usize) {
        for _ in 0..depth {
            self.extend_from_slice(unit.as_bytes());
        }
    }

    fn list_open(&mut self) {}

    fn list_gap(&mut self, _: ListPlace, _: bool) {}

    fn list_close(&mut self) {}

    fn trailing_if_broken(&mut self, _: &str, _: bool) {}

    fn finish(&mut self) {}
}

/// A render's output under a newline other than `\n`, laying no list out:
/// layout's line breaks spelled `newline` as they are appended
/// (`line_endings::spell_into`), a token's bytes as they come.
pub(crate) struct Spelled<'o> {
    pub(crate) out: &'o mut Vec<u8>,
    pub(crate) newline: &'o [u8],
}

impl Output for Spelled<'_> {
    const LAYS_OUT: bool = false;

    fn written(&self) -> Option<usize> {
        Some(self.out.len())
    }

    fn text(&mut self, s: &[u8]) {
        crate::line_endings::spell_into(self.out, s, self.newline);
    }

    fn exact(&mut self, s: &[u8]) {
        self.out.extend_from_slice(s);
    }

    fn gap(&mut self, text: &[u8], _: GapFacts) {
        crate::line_endings::spell_into(self.out, text, self.newline);
    }

    fn indent(&mut self, unit: &str, depth: usize) {
        self.out.indent(unit, depth);
    }

    fn list_open(&mut self) {}

    fn list_gap(&mut self, _: ListPlace, _: bool) {}

    fn list_close(&mut self) {}

    fn trailing_if_broken(&mut self, _: &str, _: bool) {}

    fn finish(&mut self) {}
}

#[cfg(test)]
mod tests {
    use super::{GapFacts, Output, Spelled};

    #[test]
    fn layout_takes_the_newline_as_it_is_appended_and_a_token_s_bytes_stay() {
        let mut out = Vec::new();
        let mut spelled = Spelled { out: &mut out, newline: b"\r\n" };
        spelled.text(b"a\n");
        assert_eq!(spelled.out.as_slice(), b"a\r\n", "an offset is final once written");
        spelled.exact(b"'1\n2\r\n3\r'");
        spelled.gap(b"\n\n", GapFacts { explicit: false, between_items: false });
        spelled.indent("  ", 2);
        assert_eq!(out, b"a\r\n'1\n2\r\n3\r'\r\n\r\n    ");
    }
}
