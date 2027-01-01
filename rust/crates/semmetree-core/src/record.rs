//! What a record's cell must hold for each slot type: the check behind the
//! layout codegen stamps on a node's slots (`#[slot(word = …, …)]`).
//! Codegen is the one source of every word and bit, and of the cells that
//! name a list's run (`run`); the derive asserts, per slot, that the slot's
//! type is held in its stamped one-word cell, a list in one naming the run
//! of its items' one-word cells, and computes nothing else.
//!
//! A derived interior node accepts a one-word text cell for each capture. The
//! text a spelling outside its interior reads as has no cell:
//!
#![cfg_attr(not(feature = "napi-bindings"), doc = "```")]
#![cfg_attr(feature = "napi-bindings", doc = "```ignore")]
//! # const KIND: semmetree_core::types::KindId = semmetree_core::types::KindId(1);
//! #[derive(semmetree_core::Node)]
//! #[node(kind = KIND, interior = "(?<value>.*)", words = 3)]
//! struct Example {
//!     #[wire(key = "$_layout")]
//!     #[layout]
//!     layout: Option<Box<semmetree_core::layout::NodeLayout<semmetree_core::trivia::TriviaText>>>,
//!     #[wire(key = "$verbatim")]
//!     #[verbatim]
//!     verbatim: Option<String>,
//!     #[wire(key = "_value")]
//!     #[slot(number = 0, capture = "value", word = 2)]
//!     value: String,
//! }
//! ```
//!
//! The same derive refuses a capture stamped as a list's run, which a
//! string is not:
//!
#![cfg_attr(not(feature = "napi-bindings"), doc = "```compile_fail")]
#![cfg_attr(feature = "napi-bindings", doc = "```ignore")]
//! # const KIND: semmetree_core::types::KindId = semmetree_core::types::KindId(1);
//! #[derive(semmetree_core::Node)]
//! #[node(kind = KIND, interior = "(?<value>.*)", words = 3)]
//! struct Example {
//!     #[wire(key = "$_layout")]
//!     #[layout]
//!     layout: Option<Box<semmetree_core::layout::NodeLayout<semmetree_core::trivia::TriviaText>>>,
//!     #[wire(key = "$verbatim")]
//!     #[verbatim]
//!     verbatim: Option<String>,
//!     #[wire(key = "_value")]
//!     #[slot(number = 0, capture = "value", word = 2, run)]
//!     value: String,
//! }
//! ```
//!
//! A slot cannot occupy either word of the record's header:
//!
#![cfg_attr(not(feature = "napi-bindings"), doc = "```compile_fail")]
#![cfg_attr(feature = "napi-bindings", doc = "```ignore")]
//! # const KIND: semmetree_core::types::KindId = semmetree_core::types::KindId(1);
//! #[derive(semmetree_core::Node)]
//! #[node(kind = KIND, interior = "(?<value>.*)", words = 3)]
//! struct Example {
//!     #[wire(key = "$_layout")]
//!     #[layout]
//!     layout: Option<Box<semmetree_core::layout::NodeLayout<semmetree_core::trivia::TriviaText>>>,
//!     #[wire(key = "$verbatim")]
//!     #[verbatim]
//!     verbatim: Option<String>,
//!     #[wire(key = "_value")]
//!     #[slot(number = 0, capture = "value", word = 1)]
//!     value: String,
//! }
//! ```

use crate::{NonEmptyVec, SlotValue};

/// The kind id and side-record address preceding every record's slots.
pub const HEADER_WORDS: u32 = 2;

/// How a node type's values are stored in a holder's record, as far as a
/// read needs: whether one can be a choice's blank arm, which a read takes
/// for an optional slot with no child. The derive writes every node type's.
pub trait Stored {
    const BLANK: bool;
}

impl<T: Stored + ?Sized> Stored for Box<T> {
    const BLANK: bool = T::BLANK;
}

/// An `ERROR` node is trivia of its tree, never a parsed record's value.
impl<T> Stored for crate::verbatim::VerbatimNode<T> {
    const BLANK: bool = false;
}

/// The cell a field type needs in a record.
pub trait RecordCell {
    /// Whether the type is a list, held as one word naming its run.
    const LIST: bool = false;
    /// Whether the type is a keyword's presence, held as one bit and no cell.
    const PRESENCE: bool = false;
    /// Whether the type is how many times a keyword occurs, held as one
    /// word and no cell.
    const COUNT: bool = false;
}

impl RecordCell for bool {
    const PRESENCE: bool = true;
}

impl RecordCell for u32 {
    const COUNT: bool = true;
}

/// A captured interior string.
impl RecordCell for String {}

impl<T: Stored, const ADJACENT: bool> RecordCell for SlotValue<T, ADJACENT> {}

/// Absent is the cell no present form writes.
impl<T: RecordCell> RecordCell for Option<T> {
    const LIST: bool = T::LIST;
    const PRESENCE: bool = T::PRESENCE;
}

impl<T: RecordCell> RecordCell for Vec<T> {
    const LIST: bool = true;
}

impl<T: RecordCell> RecordCell for NonEmptyVec<T> {
    const LIST: bool = true;
}

/// Whether `T` is held in a one-word cell, a list in one naming the run of
/// its items' one-word cells, which `run` stamps.
#[must_use]
pub const fn fits_cell<T: RecordCell>(run: bool) -> bool {
    !T::PRESENCE && !T::COUNT && T::LIST == run
}

/// Whether `T` is a presence, which a stamped bit holds.
#[must_use]
pub const fn fits_bit<T: RecordCell>() -> bool {
    T::PRESENCE
}

/// Whether `T` is a count, which a stamped word holds whole.
#[must_use]
pub const fn fits_count<T: RecordCell>() -> bool {
    T::COUNT
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{NonEmptyVec, SlotValue};

    struct Branch;
    impl Stored for Branch {
        const BLANK: bool = false;
    }

    #[test]
    fn a_slot_takes_a_one_word_cell() {
        assert!(fits_cell::<SlotValue<Branch>>(false));
        assert!(fits_cell::<Option<SlotValue<Box<Branch>>>>(false));
        assert!(fits_cell::<String>(false));
        assert!(fits_cell::<Option<String>>(false));
        assert!(!fits_cell::<SlotValue<Branch>>(true));
    }

    #[test]
    fn a_list_takes_a_cell_naming_its_run() {
        assert!(fits_cell::<Vec<SlotValue<Branch>>>(true));
        assert!(fits_cell::<NonEmptyVec<Option<SlotValue<Branch>>>>(true));
        assert!(!fits_cell::<Vec<SlotValue<Branch>>>(false));
    }

    #[test]
    fn a_presence_is_a_bit_never_a_cell() {
        assert!(fits_bit::<bool>());
        assert!(!fits_cell::<bool>(false));
        assert!(!fits_bit::<SlotValue<Branch>>());
    }

    #[test]
    fn a_count_is_a_word_never_a_cell() {
        assert!(fits_count::<u32>());
        assert!(!fits_cell::<u32>(false));
    }
}
