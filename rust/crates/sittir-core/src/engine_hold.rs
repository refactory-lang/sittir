//! The one owner of an engine and the check at its boundary: a native call
//! enters the engine once, and while it runs no other call does.
//!
//! The owner is a value JavaScript holds, on the one thread that made it. A
//! call that finds another running, or the engine disposed, is refused by
//! name. Neither a lock nor a count of owners is kept, and leaving clears the
//! check on every way out, a panic too.

use std::cell::{Cell, UnsafeCell};
use std::fmt;
use std::ops::{Deref, DerefMut};

/// An engine and whether a call may enter it.
pub struct EngineHold<E> {
    engine: UnsafeCell<E>,
    state: Cell<State>,
}

#[derive(Clone, Copy)]
enum State {
    Free,
    Running(&'static str),
    Disposed,
}

/// The refusal of the call `call` at an engine's boundary.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refused {
    /// The call `running` was on the engine.
    InUse { call: &'static str, running: &'static str },
    /// The engine was disposed.
    Disposed { call: &'static str },
}

impl fmt::Display for Refused {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InUse { call, running } => write!(f, "the engine is in use by {running}, so {call} is refused"),
            Self::Disposed { call } => write!(f, "the engine is disposed, so {call} is refused"),
        }
    }
}

impl std::error::Error for Refused {}

impl<E> EngineHold<E> {
    pub const fn new(engine: E) -> Self {
        Self { engine: UnsafeCell::new(engine), state: Cell::new(State::Free) }
    }

    /// Enters the engine for the call `call`, which alone reaches it until
    /// the answer is dropped.
    ///
    /// # Errors
    ///
    /// `Refused` while another call runs on it and once it is disposed.
    pub fn enter(&self, call: &'static str) -> Result<Entered<'_, E>, Refused> {
        match self.state.get() {
            State::Free => {
                self.state.set(State::Running(call));
                Ok(Entered { hold: self })
            }
            State::Running(running) => Err(Refused::InUse { call, running }),
            State::Disposed => Err(Refused::Disposed { call }),
        }
    }

    /// Enters the engine to read it in a call that already entered `first`,
    /// which may be this same engine: a render takes the engine it renders
    /// through and the one that owns the record.
    ///
    /// # Errors
    ///
    /// `Refused` while another call runs on it and once it is disposed.
    pub fn enter_beside<'a>(&'a self, first: &'a Entered<'a, E>, call: &'static str) -> Result<Beside<'a, E>, Refused> {
        if std::ptr::eq(self, first.hold) { Ok(Beside::First(first)) } else { self.enter(call).map(Beside::Other) }
    }
}

/// An engine one call entered. Dropping it ends the call's hold.
pub struct Entered<'a, E> {
    hold: &'a EngineHold<E>,
}

impl<E> Deref for Entered<'_, E> {
    type Target = E;

    fn deref(&self) -> &E {
        // SAFETY: `enter` makes one `Entered` at a time, and this one is
        // borrowed for as long as the answer is.
        unsafe { &*self.hold.engine.get() }
    }
}

impl<E> DerefMut for Entered<'_, E> {
    fn deref_mut(&mut self) -> &mut E {
        // SAFETY: as in `deref`, and it is borrowed exclusively.
        unsafe { &mut *self.hold.engine.get() }
    }
}

impl<E> Entered<'_, E> {
    /// Ends the call with the engine disposed: no call enters it again.
    pub fn dispose(self) {
        let hold = self.hold;
        std::mem::forget(self);
        hold.state.set(State::Disposed);
    }
}

impl<E> Drop for Entered<'_, E> {
    fn drop(&mut self) {
        self.hold.state.set(State::Free);
    }
}

/// The second engine a call reads: the first again, or another it entered.
pub enum Beside<'a, E> {
    First(&'a Entered<'a, E>),
    Other(Entered<'a, E>),
}

impl<E> Deref for Beside<'_, E> {
    type Target = E;

    fn deref(&self) -> &E {
        match self {
            Self::First(first) => first,
            Self::Other(other) => other,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_second_call_is_refused_by_name_until_the_first_one_ends() {
        let hold = EngineHold::new(1);
        let mut first = hold.enter("parse").expect("free");
        *first += 1;
        let refused = hold.enter("render").err().expect("in use");
        assert_eq!(refused, Refused::InUse { call: "render", running: "parse" });
        assert_eq!(refused.to_string(), "the engine is in use by parse, so render is refused");
        drop(first);
        assert_eq!(*hold.enter("render").expect("free again"), 2);
    }

    #[test]
    fn a_call_that_panics_or_fails_leaves_the_engine_free() {
        let hold = EngineHold::new(());
        let panicked = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _entered = hold.enter("parse").expect("free");
            panic!("a call");
        }));
        assert!(panicked.is_err());
        let failed = (|| -> Result<(), Refused> {
            let _entered = hold.enter("render")?;
            hold.enter("dispose").map(drop)
        })();
        assert_eq!(failed, Err(Refused::InUse { call: "dispose", running: "render" }));
        assert!(hold.enter("render").is_ok());
    }

    #[test]
    fn a_call_over_two_engines_enters_each_once_and_one_given_twice_once() {
        let (one, other) = (EngineHold::new("one"), EngineHold::new("other"));
        let first = one.enter("arenaRender").expect("free");
        assert_eq!(*one.enter_beside(&first, "arenaRender").expect("the same engine"), "one");
        {
            let beside = other.enter_beside(&first, "arenaRender").expect("free");
            assert_eq!(*beside, "other");
            assert!(other.enter("parse").is_err(), "the other is held too");
        }
        assert!(other.enter("parse").is_ok(), "and is free with the call still in the first");
        assert!(one.enter("parse").is_err());
    }

    #[test]
    fn a_disposed_engine_refuses_every_call_by_name_and_one_whose_dispose_failed_does_not() {
        let hold = EngineHold::new(());
        drop(hold.enter("dispose").expect("free"));
        hold.enter("dispose").expect("a dispose that failed left it free").dispose();
        let refused = hold.enter("parse").err().expect("disposed");
        assert_eq!(refused, Refused::Disposed { call: "parse" });
        assert_eq!(refused.to_string(), "the engine is disposed, so parse is refused");
        let other = EngineHold::new(());
        let first = other.enter("arenaRender").expect("free");
        assert_eq!(hold.enter_beside(&first, "arenaRender").err(), Some(Refused::Disposed { call: "arenaRender" }));
    }
}
