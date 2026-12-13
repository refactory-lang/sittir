//! Where the writer's resolved writes go: the text of a leaf or a fixed
//! token, a resolved gap, a line's indentation, and the lists a gap belongs to.

use std::fmt;

/// What is known of a resolved gap: whether its spelling was asked for by the
/// caller or the node.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct GapFacts {
    pub explicit: bool,
}

/// Which gap of a list the next gap is.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ListPlace {
    Head,
    AfterSeparator,
    Tail,
}

/// The receiver of a [`crate::spacing::SpacingWriter`]'s writes. Every
/// `fmt::Write` writes them as they come.
pub trait Output {
    /// Whether this output arranges lists, so the writer must report them.
    const LAYS_OUT: bool;
    fn text(&mut self, s: &str) -> fmt::Result;
    fn gap(&mut self, text: &str, facts: GapFacts) -> fmt::Result;
    fn indent(&mut self, unit: &str, depth: usize) -> fmt::Result;
    fn list_open(&mut self);
    /// The next gap is the open list's `place`, whose site takes a line break
    /// when `admits_break`.
    fn list_gap(&mut self, place: ListPlace, admits_break: bool);
    fn list_close(&mut self);
    fn trailing_if_broken(&mut self, token: &str) -> fmt::Result;
    fn finish(&mut self) -> fmt::Result;
}

impl<W: fmt::Write + ?Sized> Output for W {
    const LAYS_OUT: bool = false;

    fn text(&mut self, s: &str) -> fmt::Result {
        self.write_str(s)
    }

    fn gap(&mut self, text: &str, _: GapFacts) -> fmt::Result {
        self.write_str(text)
    }

    fn indent(&mut self, unit: &str, depth: usize) -> fmt::Result {
        for _ in 0..depth {
            self.write_str(unit)?;
        }
        Ok(())
    }

    fn list_open(&mut self) {}

    fn list_gap(&mut self, _: ListPlace, _: bool) {}

    fn list_close(&mut self) {}

    fn trailing_if_broken(&mut self, _: &str) -> fmt::Result {
        Ok(())
    }

    fn finish(&mut self) -> fmt::Result {
        Ok(())
    }
}
