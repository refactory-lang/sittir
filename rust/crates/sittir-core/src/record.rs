//! What a record's cell must hold for each slot type: the check behind the
//! layout codegen stamps on a node's slots (`#[slot(word = …, …)]`).
//! Codegen is the one source of every word, width, form and bit; the derive
//! asserts, per slot, that the slot's type is stored as the forms stamped
//! for it in a cell of the stamped width, and computes nothing else.
//!
//! A derived interior node accepts a two-word text cell for each capture and
//! for the verbatim text a spelling outside its interior reads as:
//!
#![cfg_attr(not(feature = "napi-bindings"), doc = "```")]
#![cfg_attr(feature = "napi-bindings", doc = "```ignore")]
//! # const KIND: sittir_core::types::KindId = sittir_core::types::KindId(1);
//! #[derive(sittir_core::Node)]
//! #[node(kind = KIND, interior = "(?<value>.*)", words = 6, built_words = 4)]
//! struct Example {
//!     #[wire(key = "$_layout")]
//!     #[layout]
//!     layout: Option<Box<sittir_core::layout::NodeLayout<sittir_core::trivia::TriviaText>>>,
//!     #[wire(key = "$verbatim")]
//!     #[slot(word = 4, width = 2, forms = 4, built = 3)]
//!     verbatim: Option<String>,
//!     #[wire(key = "_value")]
//!     #[slot(capture = "value", word = 2, width = 2, forms = 4, built = 2)]
//!     value: String,
//! }
//! ```
//!
//! The same derive refuses the field one word short of its form:
//!
#![cfg_attr(not(feature = "napi-bindings"), doc = "```compile_fail")]
#![cfg_attr(feature = "napi-bindings", doc = "```ignore")]
//! # const KIND: sittir_core::types::KindId = sittir_core::types::KindId(1);
//! #[derive(sittir_core::Node)]
//! #[node(kind = KIND, interior = "(?<value>.*)", words = 6, built_words = 4)]
//! struct Example {
//!     #[wire(key = "$_layout")]
//!     #[layout]
//!     layout: Option<Box<sittir_core::layout::NodeLayout<sittir_core::trivia::TriviaText>>>,
//!     #[wire(key = "$verbatim")]
//!     #[slot(word = 4, width = 2, forms = 4, built = 3)]
//!     verbatim: Option<String>,
//!     #[wire(key = "_value")]
//!     #[slot(capture = "value", word = 2, width = 1, forms = 4, built = 2)]
//!     value: String,
//! }
//! ```
//!
//! A slot cannot occupy either word of the record's header:
//!
#![cfg_attr(not(feature = "napi-bindings"), doc = "```compile_fail")]
#![cfg_attr(feature = "napi-bindings", doc = "```ignore")]
//! # const KIND: sittir_core::types::KindId = sittir_core::types::KindId(1);
//! #[derive(sittir_core::Node)]
//! #[node(kind = KIND, interior = "(?<value>.*)", words = 6, built_words = 4)]
//! struct Example {
//!     #[wire(key = "$_layout")]
//!     #[layout]
//!     layout: Option<Box<sittir_core::layout::NodeLayout<sittir_core::trivia::TriviaText>>>,
//!     #[wire(key = "$verbatim")]
//!     #[slot(word = 4, width = 2, forms = 4, built = 3)]
//!     verbatim: Option<String>,
//!     #[wire(key = "_value")]
//!     #[slot(capture = "value", word = 1, width = 2, forms = 4, built = 2)]
//!     value: String,
//! }
//! ```

use crate::{NonEmptyVec, SlotValue};

/// The kind id and side-record address preceding every record's slots.
pub const HEADER_WORDS: u32 = 2;

/// The bits a parsed record's header gives its kind: a whole `KindId`, with
/// no flags above it.
pub const PARSED_KIND_BITS: u32 = 16;

/// What a value of a node type is stored as in its holder's parsed record,
/// one bit for each way a value of it is held.
pub mod stored {
    /// A node with a record of its own.
    pub const RECORD: u8 = 1;
    /// A leaf, which has no record: its holder names it by its row and span.
    pub const LEAF: u8 = 2;
    /// A unit: a kind and the row it was read at.
    pub const UNIT: u8 = 4;
    /// A captured interior string: its span.
    pub const TEXT: u8 = 8;
    /// A choice's blank arm, which a read takes for an optional slot with no
    /// child.
    pub const BLANK: u8 = 16;
}

/// The forms a parsed cell holds, as a slot's `forms` stamp spells them. A
/// cell is one word, its low two bits naming its form
/// (`arena::cell::parsed_tag`), but in a slot that can hold captured text,
/// whose cell keeps its start in a second word (`parsed_width`).
pub mod form {
    /// A parsed node: a leaf, which names its row, or a child with a
    /// record, the built cell naming it.
    pub const NODE: u8 = 1;
    /// A unit: the built cell of its kind, the blank arm's included, or the
    /// row of a unit that is or holds `MISSING`.
    pub const UNIT: u8 = 2;
    /// A captured string: its length, then its start.
    pub const TEXT: u8 = 4;
    /// Not a form: the slot admits a choice's blank arm, which a read takes
    /// for no child, so it never holds absent.
    pub const BLANK: u8 = 16;
    /// The bits that name forms, `BLANK` left out.
    pub const ALL: u8 = NODE | UNIT | TEXT;
}

/// The forms a slot holds whose values are stored as `stored`.
#[must_use]
pub const fn forms_of(stored: u8) -> u8 {
    let mut forms = 0;
    if stored & (stored::RECORD | stored::LEAF) != 0 {
        forms |= form::NODE;
    }
    if stored & stored::UNIT != 0 {
        forms |= form::UNIT;
    }
    if stored & stored::TEXT != 0 {
        forms |= form::TEXT;
    }
    if stored & stored::BLANK != 0 {
        forms |= form::UNIT | form::BLANK;
    }
    forms
}

/// The words a cell of `forms` takes: two in a slot that can hold captured
/// text, one in every other.
#[must_use]
pub const fn parsed_width(forms: u8) -> u32 {
    if forms & form::TEXT != 0 { 2 } else { 1 }
}

/// What a node type's values are stored as (`stored`). The derive writes
/// every node type's.
pub trait Stored {
    const STORED: u8;
}

impl<T: Stored + ?Sized> Stored for Box<T> {
    const STORED: u8 = T::STORED;
}

/// An `ERROR` node is trivia of its tree, never a parsed record's value.
impl Stored for crate::verbatim::VerbatimNode {
    const STORED: u8 = 0;
}

/// The cell a field type needs in a record.
pub trait RecordCell {
    /// What a value, or a list's item, is stored as (`stored`).
    const STORED: u8;
    /// Whether the type is a list, held as one word naming its run.
    const LIST: bool = false;
    /// Whether the type is a keyword's presence, held as one bit and no cell.
    const PRESENCE: bool = false;
    /// Whether the type is how many times a keyword occurs, held as one
    /// word and no cell.
    const COUNT: bool = false;
}

impl RecordCell for bool {
    const STORED: u8 = 0;
    const PRESENCE: bool = true;
}

impl RecordCell for u32 {
    const STORED: u8 = 0;
    const COUNT: bool = true;
}

/// A captured interior string.
impl RecordCell for String {
    const STORED: u8 = stored::TEXT;
}

impl<T: Stored, const ADJACENT: bool> RecordCell for SlotValue<T, ADJACENT> {
    const STORED: u8 = T::STORED;
}

/// Absent is the cell no present form writes.
impl<T: RecordCell> RecordCell for Option<T> {
    const STORED: u8 = T::STORED;
    const LIST: bool = T::LIST;
    const PRESENCE: bool = T::PRESENCE;
}

impl<T: RecordCell> RecordCell for Vec<T> {
    const STORED: u8 = T::STORED;
    const LIST: bool = true;
}

impl<T: RecordCell> RecordCell for NonEmptyVec<T> {
    const STORED: u8 = T::STORED;
    const LIST: bool = true;
}

/// Whether `T` is held in a cell of `forms` and `width` words, or for a
/// list in one word naming a run of `run`-word item cells.
#[must_use]
pub const fn fits_cell<T: RecordCell>(forms: u8, width: u32, run: u32) -> bool {
    if T::PRESENCE || T::COUNT || forms != forms_of(T::STORED) {
        return false;
    }
    if T::LIST { width == 1 && run == parsed_width(forms) } else { run == 0 && width == parsed_width(forms) }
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
        const STORED: u8 = stored::RECORD;
    }

    struct Leaf;
    impl Stored for Leaf {
        const STORED: u8 = stored::LEAF;
    }

    struct Choice;
    impl Stored for Choice {
        const STORED: u8 = stored::RECORD | stored::LEAF | stored::UNIT | stored::BLANK;
    }

    #[test]
    fn a_child_with_a_record_or_a_leaf_takes_a_one_word_node_cell() {
        assert!(fits_cell::<SlotValue<Branch>>(form::NODE, 1, 0));
        assert!(fits_cell::<Option<SlotValue<Box<Leaf>>>>(form::NODE, 1, 0));
        assert!(!fits_cell::<SlotValue<Branch>>(form::NODE, 3, 0));
        assert!(!fits_cell::<SlotValue<Branch>>(form::UNIT, 1, 0));
    }

    #[test]
    fn a_slot_of_more_than_one_form_takes_one_word_unless_it_can_hold_text() {
        let forms = forms_of(Choice::STORED);
        assert_eq!(forms, form::NODE | form::UNIT | form::BLANK);
        assert!(fits_cell::<SlotValue<Choice>>(forms, 1, 0));
        assert!(!fits_cell::<SlotValue<Choice>>(forms, 4, 0));
        assert_eq!(parsed_width(form::NODE | form::TEXT), 2);
    }

    #[test]
    fn text_takes_two_words() {
        assert!(fits_cell::<String>(form::TEXT, 2, 0));
        assert!(fits_cell::<Option<String>>(form::TEXT, 2, 0));
        assert!(!fits_cell::<String>(form::TEXT, 1, 0));
    }

    #[test]
    fn a_list_takes_one_word_and_a_run_as_wide_as_its_item() {
        assert!(fits_cell::<Vec<SlotValue<Branch>>>(form::NODE, 1, 1));
        assert!(fits_cell::<NonEmptyVec<Option<SlotValue<Leaf>>>>(form::NODE, 1, 1));
        assert!(!fits_cell::<Vec<SlotValue<Branch>>>(form::NODE, 1, 3));
        assert!(!fits_cell::<Vec<SlotValue<Branch>>>(form::NODE, 2, 1));
    }

    #[test]
    fn a_presence_is_a_bit_never_a_cell() {
        assert!(fits_bit::<bool>());
        assert!(!fits_cell::<bool>(form::NODE, 1, 0));
        assert!(!fits_bit::<SlotValue<Branch>>());
    }
}
