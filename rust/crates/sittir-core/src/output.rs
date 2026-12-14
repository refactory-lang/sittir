//! Where the writer's resolved writes go: the text of a leaf or a fixed
//! token, a resolved gap, a line's indentation, and the lists a gap belongs to.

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
/// `Vec<u8>` takes them as they come.
pub trait Output {
    /// Whether this output arranges lists, so the writer must report them.
    const LAYS_OUT: bool;
    fn text(&mut self, s: &[u8]);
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
}

impl Output for Vec<u8> {
    const LAYS_OUT: bool = false;

    fn text(&mut self, s: &[u8]) {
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
