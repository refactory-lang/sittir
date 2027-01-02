use super::{word_range, Address, ArenaError, MAX_CHUNKS};
use crate::record::HEADER_WORDS;
use crate::types::KindId;

/// Whether a `TextRef` starts at `word` of a `TextRef` chunk's written
/// `words`, walking them from the first.
fn starts_a_text_ref(words: &[u32], word: usize) -> bool {
    let mut at = 0;
    while at < word {
        let Some(&head) = words.get(at) else { return false };
        at += super::TextRef::words_of(head) as usize;
    }
    at == word
}

/// Bounds-checked reads shared by native-owned and call-borrowed arena storage.
pub trait ArenaRead {
    /// The written words in chunk `n`.
    fn chunk(&self, n: u32) -> Option<&[u32]>;

    /// The written UTF-8 bytes in string chunk `n`.
    fn string_chunk(&self, n: u32) -> Option<&[u8]>;

    /// The written words of the `TextRef` chunk `n`; none for any other
    /// chunk.
    fn text_ref_chunk(&self, n: u32) -> Option<&[u32]> {
        let _ = n;
        None
    }

    /// The written words of the `TextRef` chunk `at` lies in, and the word
    /// of them a `TextRef` starts at.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for an address in no `TextRef` chunk or past
    /// its written words. Under `read-debug-checks`, `ArenaError::Malformed`
    /// for an address inside a `TextRef`, by walking the chunk from its
    /// first `TextRef`.
    fn text_ref_start(&self, at: Address) -> Result<(&[u32], usize), ArenaError> {
        let out = || ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: 1 };
        let words = self.text_ref_chunk(at.chunk()).ok_or_else(out)?;
        let word = at.word() as usize;
        if word >= words.len() {
            return Err(out());
        }
        if crate::read::DEBUG_READ_CHECKS && !starts_a_text_ref(words, word) {
            return Err(ArenaError::Malformed { what: "TextRef address", word: at.0 });
        }
        Ok((words, word))
    }

    /// The `TextRef` that starts at `at`.
    ///
    /// # Errors
    ///
    /// What `text_ref_start` refuses, `ArenaError::OutOfBounds` for a
    /// `TextRef` past the chunk's written words, and what `TextRef::read`
    /// refuses.
    fn text_ref_at(&self, at: Address) -> Result<super::TextRef, ArenaError> {
        let (words, word) = self.text_ref_start(at)?;
        let len = super::TextRef::words_of(words[word]);
        super::TextRef::read(words.get(word..word + len as usize).ok_or(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len })?)
    }

    /// The kind of the `TextRef` that starts at `at`, read from its head.
    ///
    /// # Errors
    ///
    /// What `text_ref_start` refuses.
    fn text_ref_kind(&self, at: Address) -> Result<KindId, ArenaError> {
        let (words, word) = self.text_ref_start(at)?;
        Ok(super::TextRef::kind_of(words[word]))
    }

    /// The bytes of the pool entry at `entry`, read through its head
    /// (`source::text`).
    ///
    /// # Errors
    ///
    /// What reading the entry refuses (`source::text`).
    fn entry_text(&self, entry: Address) -> Result<&[u8], ArenaError> {
        super::source::text(self, entry)
    }

    /// What the writer asks of the bytes of the pool entry at `entry`, and
    /// of any slice of them, held as long as the entry is: plain for one
    /// without any, and in an arena that keeps none (`ArenaChunks` does).
    fn byte_facts(&self, entry: Address) -> &crate::byte_facts::ByteFacts {
        let _ = entry;
        &crate::byte_facts::PLAIN
    }

    /// The bytes the `TextRef` at `at` names (`text_of`).
    ///
    /// # Errors
    ///
    /// What `text_ref_at` and `text_of` refuse.
    fn resolve_text(&self, at: Address) -> Result<&[u8], ArenaError> {
        self.text_of(self.text_ref_at(at)?)
    }

    /// The bytes `text` names: its entry's whole bytes, or those of its
    /// slice. No replacement applies.
    ///
    /// # Errors
    ///
    /// What `entry_text` refuses, and `ArenaError::Malformed` for a slice
    /// past its entry's end, or starting or ending inside a character's
    /// bytes.
    fn text_of(&self, text: super::TextRef) -> Result<&[u8], ArenaError> {
        let whole = self.entry_text(text.entry())?;
        match text {
            super::TextRef::Whole { .. } => Ok(whole),
            super::TextRef::Slice { offset, len, .. } => offset
                .checked_add(len)
                .and_then(|end| crate::utf8::span(whole, offset as usize..end as usize))
                .ok_or(ArenaError::Malformed { what: "TextRef slice", word: offset }),
        }
    }

    /// What chunk `n` holds; none for a number no chunk has. An arena that
    /// stamps no chunk's kind tells words, `TextRef`s and strings apart by
    /// which reader answers the chunk.
    fn chunk_kind(&self, n: u32) -> Option<super::ChunkKind> {
        if n == 0 {
            Some(super::ChunkKind::Units)
        } else if self.chunk(n).is_some() {
            Some(super::ChunkKind::Words)
        } else if self.text_ref_chunk(n).is_some() {
            Some(super::ChunkKind::TextRefs)
        } else {
            self.string_chunk(n).map(|_| super::ChunkKind::Strings)
        }
    }

    /// Whether the entry at `at` holds no count: released, though its chunk
    /// lives. An arena that counts no entry releases none.
    fn released(&self, at: Address) -> bool {
        let _ = at;
        false
    }

    /// Whether an entry not yet released starts at `at` in a words chunk. An
    /// arena that counts no entry answers false.
    fn entry_at(&self, at: Address) -> bool {
        let _ = at;
        false
    }

    /// Whether chunk `n` was freed: every entry in it was released. An
    /// arena that frees no chunk answers false.
    fn freed(&self, n: u32) -> bool {
        let _ = n;
        false
    }

    /// The `len` written words at `at`, within one chunk.
    fn words(&self, at: Address, len: u32) -> Result<&[u32], ArenaError> {
        let words = self.chunk(at.chunk()).ok_or_else(|| {
            if self.freed(at.chunk()) { ArenaError::Released(at) } else { ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len } }
        })?;
        Ok(&words[word_range(at, len, words.len())?])
    }

    /// The written word at `at`.
    fn word(&self, at: Address) -> Result<u32, ArenaError> {
        self.words(at, 1).map(|words| words[0])
    }

    /// The kind the header of the record at `at` names, its kind field
    /// `bits` bits: the grammar's. Refuses address 0, which names no record,
    /// a header past the written words, and a header with flags, a link
    /// record's, which names a node of another tree.
    fn header_kind(&self, at: Address) -> Result<KindId, ArenaError> {
        kind_in(self.words(at.record()?, HEADER_WORDS)?)
    }
}

/// The address of the side record of the record at `at`: its header's
/// second word.
///
/// # Errors
///
/// `ArenaError::Malformed` for address 0, which names no record, and what
/// reading a header past the written words refuses.
pub(crate) fn side_of(arena: &dyn ArenaRead, at: Address) -> Result<Address, ArenaError> {
    Ok(side_in(arena.words(at.record()?, HEADER_WORDS)?))
}

/// The header word of the record at `at`, the address of its side record
/// (`side_of`), and that side record's mask when it lies in the record's
/// chunk, all from one lookup of the chunk.
///
/// # Errors
///
/// As `side_of`.
pub(crate) fn header_side_mask(arena: &dyn ArenaRead, at: Address) -> Result<(u32, Address, Option<u32>), ArenaError> {
    let (header, side, written) = header_side_words(arena, at)?;
    Ok((header, side, written.and_then(|words| words.first().copied())))
}

/// `header_side_mask`, with the chunk's written words from the side record
/// on in place of its mask alone.
///
/// # Errors
///
/// As `side_of`.
pub(crate) fn header_side_words(arena: &dyn ArenaRead, at: Address) -> Result<(u32, Address, Option<&[u32]>), ArenaError> {
    let at = at.record()?;
    let words = arena.chunk(at.chunk()).ok_or_else(|| if arena.freed(at.chunk()) { ArenaError::Released(at) } else { ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: HEADER_WORDS } })?;
    let header = &words[word_range(at, HEADER_WORDS, words.len())?];
    let side = side_in(header);
    let written = if side != Address::NONE && side.chunk() == at.chunk() { words.get(side.word() as usize..) } else { None };
    Ok((header_word(header), side, written))
}

/// Names `side` as the side record of the record at `at`, written through
/// `space`: its header's second word (`side_of`).
///
/// # Errors
///
/// As `side_of`.
pub(crate) fn set_side_of(space: &mut dyn super::RecordSpace, at: Address, side: Address) -> Result<(), ArenaError> {
    space.words_mut(at.record()?, HEADER_WORDS)?[1] = side.0;
    Ok(())
}

/// The `len` words of the record at `at`, `len` at least its header's,
/// with the kind its header names (`header_kind`) and the address of its
/// side record (`side_of`), from one read of its words.
///
/// # Errors
///
/// What `header_kind` refuses, and what reading `len` words past the
/// written words refuses.
pub(crate) fn record_words(arena: &dyn ArenaRead, at: Address, len: u32) -> Result<(KindId, Address, &[u32]), ArenaError> {
    let words = arena.words(at.record()?, len.max(HEADER_WORDS))?;
    Ok((kind_in(words)?, side_in(words), words))
}

/// The kind the record header `header` names (`kind_of`).
fn kind_in(header: &[u32]) -> Result<KindId, ArenaError> {
    kind_of(header_word(header))
}

/// The kind the header word `word` names; refuses a header with flags.
pub(crate) fn kind_of(word: u32) -> Result<KindId, ArenaError> {
    match super::cell::header_of(word) {
        (kind, 0) => Ok(kind),
        _ => Err(ArenaError::Malformed { what: "record kind", word }),
    }
}

/// The header word of the record header `header`: its kind, flags and
/// layout codes.
pub(crate) fn header_word(header: &[u32]) -> u32 {
    header[0]
}

/// The address of the side record the record header `header` names.
pub(super) fn side_in(header: &[u32]) -> Address {
    Address(header[1])
}

/// Rewrites, through `change`, the layout a record's header word keeps
/// (`HeaderLayout`), `header` that word as `words_mut(at, 1)` lends it, its
/// kind field `bits` bits; the kind and flags stay.
///
/// # Errors
///
/// `ArenaError::Malformed` for no header word, and what reading or writing
/// its layout refuses.
pub(crate) fn rewrite_layout<R>(header: &mut [u32], change: impl FnOnce(&mut super::cell::HeaderLayout) -> R) -> Result<R, ArenaError> {
    let word = header.first_mut().ok_or(ArenaError::Malformed { what: "record header", word: 0 })?;
    let mut layout = super::cell::HeaderLayout::of(*word)?;
    let changed = change(&mut layout);
    *word = layout.onto(*word)?;
    Ok(changed)
}

/// Record and string chunks borrowed for one synchronous call. The owner must
/// exclude concurrent writes while these slices are borrowed. Word and
/// string chunks share one numbering, so each table holds an empty slice at
/// the other's numbers: an empty slice is no chunk.
#[derive(Debug, Clone, Copy)]
pub struct BorrowedArena<'a> {
    chunks: &'a [&'a [u32]],
    strings: &'a [&'a [u8]],
}

impl<'a> BorrowedArena<'a> {
    /// Borrow addressable chunk tables without copying their payloads.
    pub fn new(chunks: &'a [&'a [u32]], strings: &'a [&'a [u8]]) -> Result<Self, ArenaError> {
        if chunks.len() > MAX_CHUNKS as usize || strings.len() > MAX_CHUNKS as usize {
            return Err(ArenaError::Full);
        }
        Ok(Self { chunks, strings })
    }
}

impl ArenaRead for BorrowedArena<'_> {
    fn chunk(&self, n: u32) -> Option<&[u32]> {
        self.chunks.get(n as usize).copied().filter(|chunk| !chunk.is_empty())
    }

    fn string_chunk(&self, n: u32) -> Option<&[u8]> {
        self.strings.get(n as usize).copied().filter(|chunk| !chunk.is_empty())
    }
}

#[cfg(test)]
mod tests {
    use super::{side_of, BorrowedArena};
    use crate::arena::{Address, ArenaError};

    #[test]
    fn a_records_side_record_is_its_second_header_word() {
        let record = [7, 41, 0];
        let chunks: [&[u32]; 2] = [&[], &record];
        let arena = BorrowedArena::new(&chunks, &[]).expect("addressable chunks");
        assert_eq!(side_of(&arena, Address::new(1, 0).expect("an address")).expect("a header"), Address(41));
    }

    #[test]
    fn address_0_and_a_header_past_the_written_words_name_no_side_record() {
        let short = [7];
        let chunks: [&[u32]; 2] = [&[], &short];
        let arena = BorrowedArena::new(&chunks, &[]).expect("addressable chunks");
        assert!(matches!(side_of(&arena, Address::NONE), Err(ArenaError::Malformed { what: "record address", .. })));
        assert!(matches!(side_of(&arena, Address::new(1, 0).expect("an address")), Err(ArenaError::OutOfBounds { .. })));
    }
}
