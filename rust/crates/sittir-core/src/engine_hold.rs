//! The one owner of an engine and the check at its boundary: a native call
//! enters the engine once, and while it runs no other call does.
//!
//! The owner is a value JavaScript holds, on the one thread that made it. A
//! call that finds another running is refused by name. Neither a lock nor a
//! count of owners is kept, and leaving clears the check on every way out, a
//! panic too.

use std::cell::{Cell, UnsafeCell};
use std::fmt;
use std::ops::{Deref, DerefMut};

/// An engine and which call runs on it.
pub struct EngineHold<E> {
    engine: UnsafeCell<E>,
    running: Cell<Option<&'static str>>,
}

/// The refusal of a call made while another ran on the same engine.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct InUse {
    pub call: &'static str,
    pub running: &'static str,
}

impl fmt::Display for InUse {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "the engine is in use by {}, so {} is refused", self.running, self.call)
    }
}

impl std::error::Error for InUse {}

impl<E> EngineHold<E> {
    pub const fn new(engine: E) -> Self {
        Self { engine: UnsafeCell::new(engine), running: Cell::new(None) }
    }

    /// Enters the engine for the call `call`, which alone reaches it until
    /// the answer is dropped.
    ///
    /// # Errors
    ///
    /// `InUse` while another call runs on it.
    pub fn enter(&self, call: &'static str) -> Result<Entered<'_, E>, InUse> {
        if let Some(running) = self.running.get() {
            return Err(InUse { call, running });
        }
        self.running.set(Some(call));
        Ok(Entered { hold: self })
    }

    /// Enters the engine to read it in a call that already entered `first`,
    /// which may be this same engine: a render takes the engine it renders
    /// through and the one that owns the record.
    ///
    /// # Errors
    ///
    /// `InUse` while another call runs on it.
    pub fn enter_beside<'a>(&'a self, first: &'a Entered<'a, E>, call: &'static str) -> Result<Beside<'a, E>, InUse> {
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

impl<E> Drop for Entered<'_, E> {
    fn drop(&mut self) {
        self.hold.running.set(None);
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
        assert_eq!(refused, InUse { call: "render", running: "parse" });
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
        let failed = (|| -> Result<(), InUse> {
            let _entered = hold.enter("render")?;
            hold.enter("dispose").map(drop)
        })();
        assert_eq!(failed, Err(InUse { call: "dispose", running: "render" }));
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
}
