//! A `TextRef`: typed text, by its backing pool entry. One head word,
//! `kind:16 | length:16`, for every grammar; then the entry's address and,
//! for a substring, its offset in the entry and, past the length field, its
//! length.

use super::{Address, ArenaError};
use crate::types::KindId;

/// The bits of a head's length field, below its kind.
pub const LENGTH_BITS: u32 = 16;

const _: () = assert!(KindId::BITS + LENGTH_BITS == u32::BITS, "a head is its kind above its length field");

/// The length field of a whole string: its length is its pool entry's.
pub const WHOLE: u16 = 0xFFFF;

/// The length field of a slice too long for it: a fourth word holds the length.
pub const EXTENDED: u16 = 0xFFFE;

/// The longest slice the length field holds.
pub const MOST_SLICE_BYTES: u32 = EXTENDED as u32 - 1;

/// Typed text: a whole pool entry, or `len` bytes of one from `offset`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum TextRef {
    Whole { kind: KindId, entry: Address },
    Slice { kind: KindId, entry: Address, offset: u32, len: u32 },
}

const fn head(kind: KindId, length: u16) -> u32 {
    (kind.0 as u32) << LENGTH_BITS | length as u32
}

const fn length_field(head: u32) -> u16 {
    (head & 0xFFFF) as u16
}

impl TextRef {
    #[must_use]
    pub const fn kind(&self) -> KindId {
        match *self {
            TextRef::Whole { kind, .. } | TextRef::Slice { kind, .. } => kind,
        }
    }

    /// This `TextRef`'s text as a `TextRef` of `kind`: the same entry, and
    /// the same span of it for a slice.
    #[must_use]
    pub const fn with_kind(self, kind: KindId) -> TextRef {
        match self {
            TextRef::Whole { entry, .. } => TextRef::Whole { kind, entry },
            TextRef::Slice { entry, offset, len, .. } => TextRef::Slice { kind, entry, offset, len },
        }
    }

    /// The pool entry this `TextRef` names.
    #[must_use]
    pub const fn entry(&self) -> Address {
        match *self {
            TextRef::Whole { entry, .. } | TextRef::Slice { entry, .. } => entry,
        }
    }

    /// The words this `TextRef` takes: 2, 3, or 4 for an extended slice.
    #[must_use]
    pub const fn words(&self) -> u32 {
        match *self {
            TextRef::Whole { .. } => 2,
            TextRef::Slice { len, .. } if len > MOST_SLICE_BYTES => 4,
            TextRef::Slice { .. } => 3,
        }
    }

    /// The kind of the `TextRef` whose head is `head`.
    #[must_use]
    pub const fn kind_of(head: u32) -> KindId {
        KindId((head >> LENGTH_BITS) as u16)
    }

    /// The words of the `TextRef` whose head is `head`.
    #[must_use]
    pub const fn words_of(head: u32) -> u32 {
        match length_field(head) {
            WHOLE => 2,
            EXTENDED => 4,
            _ => 3,
        }
    }

    /// Writes this `TextRef` into `out`, which holds exactly `self.words()` words.
    ///
    /// # Panics
    ///
    /// When `out` holds any other number of words.
    pub fn write(&self, out: &mut [u32]) {
        match *self {
            TextRef::Whole { kind, entry } => *<&mut [u32; 2]>::try_from(out).expect("a whole TextRef's two words") = [head(kind, WHOLE), entry.0],
            TextRef::Slice { kind, entry, offset, len } if len > MOST_SLICE_BYTES => *<&mut [u32; 4]>::try_from(out).expect("an extended TextRef's four words") = [head(kind, EXTENDED), entry.0, offset, len],
            TextRef::Slice { kind, entry, offset, len } => {
                #[allow(clippy::cast_possible_truncation, reason = "a slice's length is at most MOST_SLICE_BYTES here")]
                let length = len as u16;
                *<&mut [u32; 3]>::try_from(out).expect("a slice TextRef's three words") = [head(kind, length), entry.0, offset];
            }
        }
    }

    /// The `TextRef` `words` hold, its head first.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for words short of the head's form;
    /// `ArenaError::Malformed` for an entry address 0, or an extended slice a
    /// slice would hold.
    pub fn read(words: &[u32]) -> Result<TextRef, ArenaError> {
        let Some(&first) = words.first() else {
            return Err(ArenaError::OutOfBounds { chunk: 0, word: 0, len: 1 });
        };
        let wanted = TextRef::words_of(first);
        let Some(words) = words.get(..wanted as usize) else {
            #[allow(clippy::cast_possible_truncation, reason = "a TextRef read is at most 4 words")]
            return Err(ArenaError::OutOfBounds { chunk: 0, word: words.len() as u32, len: wanted - words.len() as u32 });
        };
        let kind = TextRef::kind_of(first);
        let entry = Address(words[1]).record()?;
        match length_field(first) {
            WHOLE => Ok(TextRef::Whole { kind, entry }),
            EXTENDED if words[3] <= MOST_SLICE_BYTES => Err(ArenaError::Malformed { what: "extended slice length", word: words[3] }),
            EXTENDED => Ok(TextRef::Slice { kind, entry, offset: words[2], len: words[3] }),
            length => Ok(TextRef::Slice { kind, entry, offset: words[2], len: u32::from(length) }),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture() -> serde_json::Value {
        serde_json::from_str(include_str!("text-ref-forms.json")).expect("the fixture parses")
    }

    fn number(value: &serde_json::Value) -> u32 {
        u32::try_from(value.as_u64().expect("a number")).expect("a word")
    }

    fn form(case: &serde_json::Value) -> TextRef {
        let kind = KindId(u16::try_from(number(&case["kind"])).expect("a kind"));
        let entry = Address(number(&case["entry"]));
        match case.get("length") {
            None => TextRef::Whole { kind, entry },
            Some(length) => TextRef::Slice { kind, entry, offset: number(&case["offset"]), len: number(length) },
        }
    }

    #[test]
    fn the_reserved_lengths_are_the_shared_fixtures() {
        let fixture = fixture();
        assert_eq!(u32::from(WHOLE), number(&fixture["whole"]));
        assert_eq!(u32::from(EXTENDED), number(&fixture["extended"]));
    }

    #[test]
    fn every_text_ref_form_is_written_and_read_as_the_shared_fixture_holds_it() {
        for case in fixture()["forms"].as_array().expect("forms") {
            let expected: Vec<u32> = case["words"].as_array().expect("words").iter().map(number).collect();
            let text_ref = form(case);
            assert_eq!(text_ref.words() as usize, expected.len(), "{}", case["name"]);
            assert_eq!(TextRef::words_of(expected[0]) as usize, expected.len(), "{}", case["name"]);
            let mut written = vec![0; expected.len()];
            text_ref.write(&mut written);
            assert_eq!(written, expected, "{}", case["name"]);
            assert_eq!(TextRef::read(&expected), Ok(text_ref), "{}", case["name"]);
            assert_eq!(text_ref.kind(), form(case).kind(), "{}", case["name"]);
        }
    }

    #[test]
    fn a_text_ref_no_writer_writes_is_refused() {
        for case in fixture()["refused"].as_array().expect("refused") {
            let words: Vec<u32> = case["words"].as_array().expect("words").iter().map(number).collect();
            assert!(TextRef::read(&words).is_err(), "{}", case["name"]);
        }
    }
}
