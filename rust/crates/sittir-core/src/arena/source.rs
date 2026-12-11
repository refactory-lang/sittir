//! The string pool: each text native code holds, a read's source or a
//! built leaf's, is one entry in a built arena's string chunks, interned by
//! its text: its length in bytes, a word, then its UTF-8 bytes padded to a
//! word, with no kind. An entry names no record and no read: a read's own
//! side record names its source's entry (`SideRecord::of_read`). Small
//! entries share the string chunk the arena keeps open for them; an entry
//! too long for one takes a chunk of its own. The pool forgets an entry when
//! its chunk frees, and a built `TextRef` when its chunk or its entry's does.

use super::{Address, ArenaError, ArenaRead, ArenaChunk, ArenaChunks, ChunkMem, TextRef, STRING_CHUNK_BYTES};
use crate::types::KindId;
use std::hash::BuildHasher;

/// The bytes of an entry's head, its text's length, before its text.
pub const HEAD_BYTES: u32 = 4;

fn malformed(what: &'static str, at: Address) -> ArenaError {
    ArenaError::Malformed { what, word: at.0 }
}

fn padded(len: u32) -> u32 {
    len.next_multiple_of(4)
}

/// The bytes of the pool entry at `at` in `arena`, as written. No read
/// checks them as UTF-8: a builder chunk JavaScript writes may hold any
/// bytes, and whatever decodes the text replaces a bad sequence with U+FFFD.
///
/// # Errors
///
/// `ArenaError::Malformed` for an address in no string chunk or inside a
/// word, or an entry past its chunk's bytes.
pub fn text<A: ArenaRead + ?Sized>(arena: &A, at: Address) -> Result<&[u8], ArenaError> {
    let chunk = arena.string_chunk(at.chunk()).ok_or(malformed("pool chunk", at))?;
    let byte = at.word() as usize;
    if !byte.is_multiple_of(HEAD_BYTES as usize) {
        return Err(malformed("pool entry", at));
    }
    let head: [u8; 4] = chunk.get(byte..byte + HEAD_BYTES as usize).and_then(|head| head.try_into().ok()).ok_or(malformed("pool entry", at))?;
    let start = byte + HEAD_BYTES as usize;
    chunk.get(start..start + u32::from_le_bytes(head) as usize).ok_or(malformed("pool entry", at))
}

impl ArenaChunks {
    fn bytes_mem(&self, chunk: u32) -> Option<&ChunkMem<u8>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Bytes { mem, .. })) => Some(mem),
            _ => None,
        }
    }

    /// The pool entry of `text`, written once however often it is asked
    /// for, with one count for its caller.
    ///
    /// # Errors
    ///
    /// `ArenaError::Full` for a text past what a chunk holds, and what the
    /// arena refuses a new chunk for.
    pub fn intern(&mut self, text: &str) -> Result<Address, ArenaError> {
        let at = self.pool_entry(text)?;
        self.hold_text(at)?;
        Ok(at)
    }

    /// The whole `TextRef` of `kind` naming the pool entry of `text`, written
    /// once for each kind and entry, with one count of its chunk for the
    /// cell that names it.
    ///
    /// # Errors
    ///
    /// What `intern` refuses, and what writing the `TextRef` refuses.
    pub fn built_text_ref(&mut self, kind: KindId, text: &str) -> Result<Address, ArenaError> {
        let entry = self.pool_entry(text)?;
        let at = if let Some(&at) = self.built_text_refs.get(&(kind, entry)) {
            at
        } else {
            let at = self.write_text_ref(&TextRef::Whole { kind, entry })?;
            self.built_text_refs.insert((kind, entry), at);
            at
        };
        self.hold_text(at)?;
        Ok(at)
    }

    /// The pool entry of `text`, written when the pool holds none, with no
    /// count taken.
    fn pool_entry(&mut self, text: &str) -> Result<Address, ArenaError> {
        let hash = self.pool_hasher.hash_one(text.as_bytes());
        if let Some(&at) = self.pool.find(hash, |&at| self.entry_text(at).is_ok_and(|entry| entry == text.as_bytes())) {
            return Ok(at);
        }
        let len = u32::try_from(text.len()).map_err(|_| ArenaError::Full)?;
        let size = HEAD_BYTES.checked_add(padded(len)).ok_or(ArenaError::Full)?;
        let (chunk, byte) = match self.sources {
            _ if size > STRING_CHUNK_BYTES => (self.alloc_parsed_bytes(size)?, 0),
            Some((chunk, used)) if used + size <= STRING_CHUNK_BYTES => {
                self.sources = Some((chunk, used + size));
                (chunk, used)
            }
            _ => {
                let chunk = self.alloc_parsed_bytes(STRING_CHUNK_BYTES)?;
                self.sources = Some((chunk, size));
                (chunk, 0)
            }
        };
        let at = Address::new(chunk, byte).ok_or(ArenaError::Full)?;
        let mem = self.bytes_mem(chunk).ok_or(ArenaError::Full)?;
        // SAFETY: the arena's mutable borrow is held, so no other slice of
        // the chunk is live, and a native call runs no JavaScript.
        let out = unsafe { &mut mem.slice_mut()[byte as usize..(byte + size) as usize] };
        out[..HEAD_BYTES as usize].copy_from_slice(&len.to_le_bytes());
        out[HEAD_BYTES as usize..(HEAD_BYTES + len) as usize].copy_from_slice(text.as_bytes());
        let mut pool = std::mem::take(&mut self.pool);
        pool.insert_unique(hash, at, |&at| self.pool_hash(at));
        self.pool = pool;
        Ok(at)
    }

    /// The hash the pool finds the entry at `at` by: its text's.
    fn pool_hash(&self, at: Address) -> u64 {
        self.pool_hasher.hash_one(self.entry_text(at).unwrap_or_default())
    }

    /// Forgets each pool entry and built `TextRef` that chunk `chunk`, now
    /// freed, held, and each built `TextRef` naming an entry there.
    pub(super) fn forget_pool(&mut self, chunk: u32) {
        self.pool.retain(|at| at.chunk() != chunk);
        self.built_text_refs.retain(|&(_, entry), at| at.chunk() != chunk && entry.chunk() != chunk);
    }

    fn alloc_parsed_bytes(&mut self, len: u32) -> Result<u32, ArenaError> {
        let chunk = self.number(len)?;
        self.put(chunk, ArenaChunk::Bytes { mem: ChunkMem::zeroed(len as usize), cells: ChunkMem::zeroed(super::count::CELLS_META_BYTES), parsed: true });
        Ok(chunk)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn chunks() -> ArenaChunks {
        ArenaChunks::new(|_| None)
    }

    #[test]
    fn texts_read_back_as_written_and_small_ones_share_a_chunk() {
        let mut arena = chunks();
        let (plain, found) = ("fn f() {}\n", "a\r\n\tb é");
        let (first, second) = (arena.intern(plain).expect("room"), arena.intern(found).expect("room"));
        assert_eq!(first.chunk(), second.chunk(), "two small texts share a chunk");
        assert_ne!(first, second);
        assert_eq!((text(&arena, first), text(&arena, second)), (Ok(plain.as_bytes()), Ok(found.as_bytes())));
    }

    #[test]
    fn a_text_too_long_for_a_shared_chunk_takes_its_own() {
        let mut arena = chunks();
        let long = "y".repeat(STRING_CHUNK_BYTES as usize);
        let (first, own, after) = (arena.intern("x").expect("room"), arena.intern(&long).expect("room"), arena.intern("z").expect("room"));
        assert_ne!(own.chunk(), first.chunk());
        assert_eq!(own.word(), 0);
        assert_eq!(after.chunk(), first.chunk(), "the shared chunk stays open past a long text");
        assert_eq!(text(&arena, own).map(<[u8]>::len), Ok(long.len()));
    }

    #[test]
    fn a_text_is_written_again_after_the_last_count_of_its_chunk_is_released() {
        let mut arena = chunks();
        let first = arena.intern("fn f() {}\n").expect("room");
        arena.release(crate::arena::count::Held::Text(first), false).expect("the text's one count");
        let second = arena.intern("fn f() {}\n").expect("a chunk to write in");
        assert_ne!(second.chunk(), first.chunk(), "the freed chunk's entry is forgotten");
        assert_eq!(text(&arena, second), Ok("fn f() {}\n".as_bytes()));
    }
}
