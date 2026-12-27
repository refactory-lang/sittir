//! The counts of a built arena's entries. Every allocation in a word chunk
//! is an entry with a count: a record, a run, a side record or a read's
//! list of replaced ranges. The counts are kept beside the chunk, never in
//! its words, in native memory JavaScript's builders write when they place
//! an entry and native code decrements when it releases one.
//!
//! A word chunk's meta holds its live entries, its placed entries, a bitmap
//! with a bit set at each entry's first word, a rank directory, one `u16`
//! per 64 words, of the entries placed before that block, and the chunk's
//! counts, one byte per entry. An entry takes at least `ENTRY_MIN_WORDS`
//! words, so a chunk of `w` words holds at most `w / ENTRY_MIN_WORDS`
//! entries, and its meta is made at that size and never grows. An entry's
//! ordinal is its block's rank and the bits below it in the block; its count
//! is that ordinal's byte of the counts. A count byte keeps
//! `OWNED`, set while the handle a builder returned holds one of the counts,
//! and the count in its other bits, which saturates at `SATURATED` into the
//! arena's overflow map.
//!
//! A string chunk's meta holds its live entries, the bytes written into it
//! and its count slots, one `u16` for each 8 bytes. A pool entry takes at
//! least `ENTRY_MIN_BYTES`, so at most one starts in each 8 bytes, at the
//! first or the second word of the slot its byte over 8 names; a chunk one
//! entry takes whole has one slot. A slot is 0 where no live entry starts;
//! else it keeps `SECOND_WORD`, set for an entry that starts at its second
//! word, and the entry's holds plus one in its other bits, which saturate at
//! `SLOT_SATURATED` into the arena's overflow map, as a count byte's count
//! does. An entry is placed live and held by none, each `TextRef`, span and
//! caller naming it holds it once, and the last hold given back retires it.
//! A `TextRef` chunk's meta holds its live `TextRef`s, the words written into
//! it, and a bitmap with a bit set at each live `TextRef`'s first word: a
//! `TextRef` has the one holder that names it, a cell or a side, and no
//! count of its own.
//!
//! Every word of the meta and the counts is untrusted: a count that would go
//! below zero, or an address no entry starts at, refuses by name.

use std::sync::Arc;

use super::cell::{cells_in, header_of, record_cells, CellWord, ListCell, Lists, RELEASED};
use super::memory::ChunkMem;
use super::side::{RowFields, RunEntry, SideFacts, SideRecord};
use super::{Address, ArenaError, ArenaRead, ArenaChunk, ArenaChunks, NewChunk, RecordShape, ARENA_RELEASED};
use crate::types::KindId;

/// The flag of a count the handle a builder returned holds.
pub const OWNED: u8 = 0x80;
/// The count a count byte saturates at: the rest is in the overflow map.
pub const SATURATED: u8 = 0x7f;
/// The flag of a pool entry's slot whose entry starts at the slot's second
/// word.
pub(super) const SECOND_WORD: u16 = 0x8000;
/// The holds plus one a pool entry's slot saturates at, in the bits below
/// `SECOND_WORD`: the rest are in the overflow map.
pub(super) const SLOT_SATURATED: u16 = 0x7fff;
/// The fewest words an entry of a word chunk takes: a record's header, or a
/// run's length and one item.
pub const ENTRY_MIN_WORDS: u32 = 2;
/// The fewest bytes a pool entry takes: its head and its text padded to a
/// word, and to two words for the empty text.
pub(super) const ENTRY_MIN_BYTES: u32 = 8;
/// The byte of a string or `TextRef` chunk's meta the bytes or words
/// builders wrote into it are at: the one write position every builder
/// appends at, native or JavaScript.
pub(super) const STRINGS_WRITTEN: usize = 4;
const META_HEAD: usize = 8;
const LIVE: usize = 0;
const PLACED: usize = 4;
/// The byte of a string chunk's meta its count slots' number is at.
const ENTRY_SLOTS: usize = 8;
/// The byte of a string chunk's meta its count slots start at.
const ENTRY_COUNTS: usize = 12;
/// The byte of a `TextRef` chunk's meta its start bitmap starts at.
const TEXT_REF_STARTS: usize = 8;

/// The byte of a word chunk of `words` words' meta its counts start at,
/// past its head, two bitmap words and a rank per 64 words, padded to a word.
#[must_use]
pub fn counts_at(words: u32) -> usize {
    let blocks = words.div_ceil(64) as usize;
    META_HEAD + blocks * 8 + (blocks * 2).next_multiple_of(4)
}

/// The bytes a word chunk of `words` words keeps its meta in while it is
/// open: its head, bitmap and ranks, and a count for each entry it can hold.
/// A chunk past `CHUNK_WORDS` holds one run, so it has one count.
#[must_use]
pub fn meta_len(words: u32) -> usize {
    counts_at(words) + if words > super::CHUNK_WORDS { 1 } else { words.div_ceil(ENTRY_MIN_WORDS) as usize }
}

fn malformed(what: &'static str, word: u32) -> ArenaError {
    ArenaError::Malformed { what, word }
}

/// The native-endian `u32` at byte `at` of `bytes`: one load, inlined or not.
#[inline]
pub(super) fn read_u32(bytes: &[u8], at: usize) -> u32 {
    u32::from_ne_bytes(*bytes[at..].first_chunk().expect("a word inside the bytes"))
}

/// Writes `value` native-endian at byte `at` of `bytes`: one store, inlined
/// or not.
#[inline]
pub(super) fn write_u32(bytes: &mut [u8], at: usize, value: u32) {
    *bytes[at..].first_chunk_mut().expect("a word inside the bytes") = value.to_ne_bytes();
}

/// The native-endian `u16` at byte `at` of `bytes`, as `read_u32` reads a
/// `u32`.
#[inline]
fn read_u16(bytes: &[u8], at: usize) -> u16 {
    u16::from_ne_bytes(*bytes[at..].first_chunk().expect("a half-word inside the bytes"))
}

/// Writes `value` native-endian at byte `at` of `bytes`, as `write_u32`
/// writes a `u32`.
#[inline]
fn write_u16(bytes: &mut [u8], at: usize, value: u16) {
    *bytes[at..].first_chunk_mut().expect("a half-word inside the bytes") = value.to_ne_bytes();
}

/// The bytes builders wrote into the string chunk whose meta is `cells`.
pub(super) fn strings_written(cells: &ChunkMem<u8>) -> u32 {
    // SAFETY: the meta is read through the arena's borrow, inside one native
    // call, and no slice of it that writes is live.
    read_u32(unsafe { cells.slice() }, STRINGS_WRITTEN)
}

/// A string chunk of `bytes` bytes, for parsed sources (`parsed`) or the
/// builders' texts, zeroed but for its meta's count slots' number: a slot for each 8 bytes
/// of a chunk builders share, padded to a word, and one for a chunk past
/// `STRING_CHUNK_BYTES`, which one entry takes whole.
pub(super) fn strings_chunk(bytes: u32, parsed: bool) -> ArenaChunk {
    let slots = if bytes > super::STRING_CHUNK_BYTES { 1 } else { bytes.div_ceil(ENTRY_MIN_BYTES) };
    let cells = ChunkMem::zeroed(ENTRY_COUNTS + (slots as usize * 2).next_multiple_of(4));
    // SAFETY: the meta was just made, and no other slice of it is live.
    write_u32(unsafe { cells.slice_mut() }, ENTRY_SLOTS, slots);
    ArenaChunk::Bytes { mem: ChunkMem::zeroed(bytes as usize), cells, parsed }
}

/// The byte of `meta`, a string chunk's, the count slot of an entry
/// starting at byte `byte` is at, and the flag that entry's slot keeps
/// (`SECOND_WORD` for a start at the slot's second word); none for a byte no
/// entry can start at.
fn slot_at(meta: &[u8], byte: u32) -> Option<(usize, u16)> {
    let word = if byte.is_multiple_of(ENTRY_MIN_BYTES) { 0 } else { SECOND_WORD };
    (byte.is_multiple_of(4) && byte / ENTRY_MIN_BYTES < read_u32(meta, ENTRY_SLOTS)).then(|| (ENTRY_COUNTS + (byte / ENTRY_MIN_BYTES) as usize * 2, word))
}

/// The meta of the string chunk of `chunks` that `at` lies in, the byte of
/// it the slot of the live pool entry starting at `at` is at, and the slot.
///
/// # Errors
///
/// `ArenaError::OutOfBounds` for an address in no string chunk, and
/// `ArenaError::Malformed` for one no live entry starts at.
fn entry_slot(chunks: &mut [Option<ArenaChunk>], at: Address) -> Result<(&mut [u8], usize, u16), ArenaError> {
    let Some(Some(ArenaChunk::Bytes { cells, .. })) = chunks.get(at.chunk() as usize) else {
        return Err(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: 1 });
    };
    // SAFETY: the meta is reached through the arena's mutable borrow, inside
    // one native call, and no other slice of it is live.
    let meta = unsafe { cells.slice_mut() };
    let Some((at_slot, word)) = slot_at(meta, at.word()) else {
        return Err(malformed("live pool entry", at.0));
    };
    let slot = read_u16(meta, at_slot);
    if slot & SLOT_SATURATED == 0 || slot & SECOND_WORD != word {
        return Err(malformed("live pool entry", at.0));
    }
    Ok((meta, at_slot, slot))
}

/// The bytes of the meta of a `TextRef` chunk of `words` words: its head,
/// then a start bit for each word.
pub(super) fn text_refs_meta_bytes(words: u32) -> usize {
    TEXT_REF_STARTS + words.div_ceil(32) as usize * 4
}

/// Writes `text` at the written mark of the `TextRef` chunk `chunk`, whose
/// words are `out` and meta `meta`, and places it there, live: its address;
/// none when the chunk has no room for it.
///
/// # Errors
///
/// `ArenaError::Full` for a mark past an address's, and
/// `ArenaError::Malformed` for a mark a `TextRef` is live at.
pub(super) fn put_text_ref_in(chunk: u32, out: &mut [u32], meta: &mut [u8], text: &super::TextRef) -> Option<Result<Address, ArenaError>> {
    let word = read_u32(meta, STRINGS_WRITTEN);
    let end = word.checked_add(text.words()).filter(|&end| end as usize <= out.len())?;
    Some(Address::new(chunk, word).ok_or(ArenaError::Full).and_then(|at| {
        if start_bit(meta, TEXT_REF_STARTS, word) {
            return Err(malformed("TextRef start", at.0));
        }
        text.write(&mut out[word as usize..end as usize]);
        write_u32(meta, STRINGS_WRITTEN, end);
        set_start_bit(meta, TEXT_REF_STARTS, word, true);
        write_u32(meta, LIVE, read_u32(meta, LIVE) + 1);
        Ok(at)
    }))
}

/// Whether bit `bit` of the bitmap at byte `from` of `meta` is set.
fn start_bit(meta: &[u8], from: usize, bit: u32) -> bool {
    read_u32(meta, from + (bit / 32) as usize * 4) >> (bit % 32) & 1 == 1
}

/// Sets bit `bit` of the bitmap at byte `from` of `meta` to `set`.
fn set_start_bit(meta: &mut [u8], from: usize, bit: u32, set: bool) {
    let at = from + (bit / 32) as usize * 4;
    let word = read_u32(meta, at);
    write_u32(meta, at, if set { word | 1 << (bit % 32) } else { word & !(1 << (bit % 32)) });
}

/// One fewer live entry or `TextRef` in the chunk whose meta is `meta`: the
/// live ones it had.
fn one_fewer_live(meta: &mut [u8], chunk: u32) -> Result<u32, ArenaError> {
    let live = read_u32(meta, LIVE);
    if live == 0 {
        return Err(malformed("released live count", chunk));
    }
    write_u32(meta, LIVE, live - 1);
    Ok(live)
}

#[cfg(test)]
impl ArenaChunks {
    /// The live entries or `TextRef`s of the string or `TextRef` chunk
    /// `chunk`; none for a chunk that holds neither.
    pub(crate) fn text_live(&self, chunk: u32) -> Option<u32> {
        match self.chunks.get(chunk as usize) {
            // SAFETY: as `strings_written`.
            Some(Some(ArenaChunk::Bytes { cells: meta, .. } | ArenaChunk::TextRefs { refs: NewChunk { meta, .. } })) => Some(read_u32(unsafe { meta.slice() }, LIVE)),
            _ => None,
        }
    }

    /// The bytes of the `TextRef` chunk native writers append to, its meta
    /// included; none while none is open.
    pub(crate) fn open_text_refs_bytes(&self) -> usize {
        match self.text_refs.and_then(|chunk| self.chunks.get(chunk as usize)) {
            Some(Some(ArenaChunk::TextRefs { refs })) => refs.mem.byte_len() + refs.meta.byte_len(),
            _ => 0,
        }
    }

    /// The live `TextRef`s of every `TextRef` chunk.
    pub(crate) fn live_text_refs(&self) -> u32 {
        self.chunks
            .iter()
            .map(|chunk| match chunk {
                // SAFETY: as `strings_written`.
                Some(ArenaChunk::TextRefs { refs }) => read_u32(unsafe { refs.meta.slice() }, LIVE),
                _ => 0,
            })
            .sum()
    }

    /// The memory and the meta of the string chunk `chunk`.
    pub(super) fn strings_of(&self, chunk: u32) -> Option<(&ChunkMem<u8>, &ChunkMem<u8>)> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Bytes { mem, cells, .. })) => Some((&**mem, &**cells)),
            _ => None,
        }
    }

    /// The holds of the live pool entry at `at`, those past its slot's
    /// included.
    pub(crate) fn text_holds(&mut self, at: Address) -> Result<u32, ArenaError> {
        let (_, _, slot) = entry_slot(&mut self.chunks, at)?;
        Ok(u32::from(slot & SLOT_SATURATED) - 1 + self.overflow.get(&at.0).copied().unwrap_or(0))
    }
}

/// A word chunk's meta, its counts included.
#[derive(Debug)]
pub(super) struct CountTable {
    meta: Arc<ChunkMem<u8>>,
    blocks: usize,
    counts: usize,
    ranked: usize,
}

impl CountTable {
    pub(super) fn new(words: u32) -> Self {
        Self { meta: ChunkMem::zeroed(meta_len(words)), blocks: words.div_ceil(64) as usize, counts: counts_at(words), ranked: 0 }
    }

    pub(super) fn meta(&self) -> &Arc<ChunkMem<u8>> {
        &self.meta
    }

    pub(super) fn byte_len(&self) -> usize {
        self.meta.byte_len()
    }

    fn bytes(&mut self) -> &mut [u8] {
        // SAFETY: the table is reached only through its arena's mutable
        // borrow, inside one native call, and no other slice of the meta is
        // live.
        unsafe { self.meta.slice_mut() }
    }

    fn read(&self) -> &[u8] {
        // SAFETY: the table is reached through its arena's borrow, inside one
        // native call, and no mutable slice of the meta is live.
        unsafe { self.meta.slice() }
    }

    /// Moves the meta into one sized for the entries placed, now that no
    /// more are: its head, bitmap and ranks, then a count per entry. Answers
    /// the new meta when it is smaller.
    pub(super) fn seal(&mut self) -> Option<Arc<ChunkMem<u8>>> {
        let exact = self.counts + read_u32(self.read(), PLACED) as usize;
        if exact >= self.meta.len() {
            return None;
        }
        let meta = ChunkMem::zeroed(exact);
        // SAFETY: the new meta is not shared yet, and the old one is read
        // through the arena's borrow, inside one native call.
        unsafe { meta.slice_mut() }.copy_from_slice(&self.read()[..exact]);
        self.meta = Arc::clone(&meta);
        Some(meta)
    }

    pub(super) fn live(&self) -> u32 {
        read_u32(self.read(), LIVE)
    }

    /// How many of the chunk's blocks are ranked. For a chunk JavaScript
    /// opens, its builders keep the number, and set it here before native
    /// code places an entry there.
    pub(super) fn ranked(&self) -> u32 {
        crate::types::narrow(self.ranked)
    }

    pub(super) fn set_ranked(&mut self, ranked: u32) {
        self.ranked = ranked as usize;
    }

    fn set_live(&mut self, live: u32) {
        write_u32(self.bytes(), LIVE, live);
    }

    /// Places an entry starting at `word`, past every entry placed before
    /// it in the chunk, holding `count`: as a builder places one.
    fn place(&mut self, word: u32, count: u8) -> Result<(), ArenaError> {
        let block = (word / 64) as usize;
        if block >= self.blocks {
            return Err(malformed("entry address", word));
        }
        let blocks = self.blocks;
        let ranked = self.ranked;
        let counts = self.counts;
        let bytes = self.bytes();
        let ordinal = read_u32(bytes, PLACED);
        let rank = u16::try_from(ordinal).map_err(|_| malformed("entry ordinal", ordinal))?;
        if counts + ordinal as usize >= bytes.len() {
            return Err(malformed("entry ordinal", ordinal));
        }
        write_u32(bytes, PLACED, ordinal + 1);
        write_u32(bytes, LIVE, read_u32(bytes, LIVE) + 1);
        for at in (ranked..=block).map(|block| META_HEAD + blocks * 8 + block * 2) {
            write_u16(bytes, at, rank);
        }
        let at = META_HEAD + block * 8 + if word % 64 >= 32 { 4 } else { 0 };
        write_u32(bytes, at, read_u32(bytes, at) | 1 << (word % 32));
        bytes[counts + ordinal as usize] = count;
        self.ranked = self.ranked.max(block + 1);
        Ok(())
    }

    /// The ordinal of the entry starting at `word`.
    fn ordinal(&self, word: u32) -> Result<u32, ArenaError> {
        let block = (word / 64) as usize;
        if block >= self.blocks {
            return Err(malformed("entry address", word));
        }
        let blocks = self.blocks;
        let bytes = self.read();
        let bits = u64::from(read_u32(bytes, META_HEAD + block * 8)) | u64::from(read_u32(bytes, META_HEAD + block * 8 + 4)) << 32;
        let bit = word % 64;
        if bits >> bit & 1 == 0 {
            return Err(malformed("entry start", word));
        }
        let rank_at = META_HEAD + blocks * 8 + block * 2;
        let rank = u32::from(read_u16(bytes, rank_at));
        let ordinal = rank + (bits & ((1 << bit) - 1)).count_ones();
        if ordinal >= read_u32(bytes, PLACED) {
            return Err(malformed("entry ordinal", ordinal));
        }
        Ok(ordinal)
    }

    /// The words in `words` an entry starts at, in order.
    pub(super) fn starts(&self, words: std::ops::Range<u32>) -> Vec<u32> {
        let bytes = self.read();
        words
            .filter(|&word| {
                let block = (word / 64) as usize;
                block < self.blocks && read_u32(bytes, META_HEAD + block * 8 + if word % 64 >= 32 { 4 } else { 0 }) >> (word % 32) & 1 == 1
            })
            .collect()
    }

    /// The count byte of the entry starting at `word`, read.
    pub(super) fn peek(&self, word: u32) -> Result<u8, ArenaError> {
        let ordinal = self.ordinal(word)?;
        self.read().get(self.counts + ordinal as usize).copied().ok_or(malformed("entry ordinal", ordinal))
    }

    /// The count byte of the entry starting at `word`.
    fn count(&mut self, word: u32) -> Result<&mut u8, ArenaError> {
        let ordinal = self.ordinal(word)?;
        let at = self.counts + ordinal as usize;
        self.bytes().get_mut(at).ok_or(malformed("entry ordinal", ordinal))
    }
}

/// The layout of a parsed record of a kind with no shape, an `ERROR` or an
/// extra no reader reads, which hydration writes itself: a header and a side
/// record, its children in its residual run.
const SHAPELESS_RECORD: RecordShape = RecordShape { words: crate::record::HEADER_WORDS, cells: &[], ..RecordShape::BARE };

/// The tags `Held::of` reads.
pub mod held {
    pub const RECORD: u32 = 0;
    pub const RUN: u32 = 1;
    pub const SIDE: u32 = 2;
    pub const TEXT: u32 = 3;
    pub const REPLACED: u32 = 4;
    pub const TABLE: u32 = 5;
    /// Set beside a tag in a batch release: its caller already dropped the
    /// entry's count to zero (`ArenaChunks::release_batch`).
    pub const DROPPED: u32 = 1 << 8;
}

/// The buffers a release walks with, kept across the records it releases
/// and the entries of a batch: the entries whose count reached zero, a
/// record's cells, a run's items, and the holds it gives back to each pool
/// entry, which it gives back at its end (`ArenaChunks::give_back_texts`).
#[derive(Default)]
struct Releasing {
    stack: Vec<Held>,
    cells: Vec<(bool, CellWord)>,
    items: Vec<CellWord>,
    named: Vec<Address>,
    residual: Vec<Address>,
    texts: Vec<(Address, u32)>,
}

impl Releasing {
    /// Tallies one hold of the pool entry at `at` given back: one more for
    /// the entry the last tallied hold was of, else a row of its own.
    fn give_back(&mut self, at: Address) {
        match self.texts.last_mut() {
            Some((last, holds)) if *last == at => *holds += 1,
            _ => self.texts.push((at, 1)),
        }
    }
}

/// What a released count held, by what it is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Held {
    /// A record, which a cell names.
    Record(Address),
    /// A list's run, which a list cell names.
    Run(Address),
    /// A side record, which a record's second word names.
    Side(Address),
    /// A `TextRef`, which the one holder naming it gives up, or one hold of
    /// a pool entry, which a `TextRef`, a span or a caller names. With
    /// `held::DROPPED`, what JavaScript gave back in place: a `TextRef` it
    /// freed, the last live one of its chunk, or an entry whose last hold it
    /// gave back (`text_given_back`).
    Text(Address),
    /// A read's list of replaced ranges, which its side record names: its
    /// entries are no cells, and each holds its row.
    Replaced(Address),
    /// A result's replacement table (`replacement`), which the side record of
    /// each changed record of the result names: it holds its rows. Or the
    /// rows a table gave up, their count set to 0, which name nothing.
    Table(Address),
}

impl Held {
    /// What `tag` (`held`) names at `at`.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for any other tag.
    pub fn of(tag: u32, at: Address) -> Result<Held, ArenaError> {
        match tag {
            held::RECORD => Ok(Held::Record(at)),
            held::RUN => Ok(Held::Run(at)),
            held::SIDE => Ok(Held::Side(at)),
            held::TEXT => Ok(Held::Text(at)),
            held::REPLACED => Ok(Held::Replaced(at)),
            held::TABLE => Ok(Held::Table(at)),
            _ => Err(malformed("held entry tag", tag)),
        }
    }

    fn at(self) -> Address {
        match self {
            Held::Record(at) | Held::Run(at) | Held::Side(at) | Held::Text(at) | Held::Replaced(at) | Held::Table(at) => at,
        }
    }
}

impl ArenaChunks {
    pub(super) fn table(&mut self, chunk: u32) -> Result<&mut CountTable, ArenaError> {
        match self.chunks.get_mut(chunk as usize) {
            Some(Some(ArenaChunk::Words { counts, .. })) => Ok(counts),
            _ => Err(ArenaError::OutOfBounds { chunk, word: 0, len: 1 }),
        }
    }

    /// Places an entry starting at `at` holding `count`, as a builder places
    /// one: past every entry placed before it in its chunk.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for a chunk that holds no records, and
    /// `ArenaError::Malformed` for an address past the chunk.
    pub(super) fn place(&mut self, at: Address, count: u8) -> Result<(), ArenaError> {
        self.table(at.chunk())?.place(at.word(), count)
    }

    /// Places the pool entry its writer wrote at `at`: live, and held by
    /// none until a holder takes a hold of it (`hold_text`).
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for an address in no string chunk, and
    /// `ArenaError::Malformed` for one no entry can start at or one an entry
    /// is live at.
    pub(super) fn place_entry(&mut self, at: Address) -> Result<(), ArenaError> {
        let Some(Some(ArenaChunk::Bytes { cells, .. })) = self.chunks.get(at.chunk() as usize) else {
            return Err(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: 1 });
        };
        // SAFETY: the meta is reached through the arena's mutable borrow,
        // inside one native call, and no other slice of it is live.
        let meta = unsafe { cells.slice_mut() };
        let Some((at_slot, word)) = slot_at(meta, at.word()).filter(|&(at_slot, _)| read_u16(meta, at_slot) == 0) else {
            return Err(malformed("pool entry start", at.0));
        };
        write_u16(meta, at_slot, word | 1);
        write_u32(meta, LIVE, read_u32(meta, LIVE) + 1);
        Ok(())
    }

    /// One more hold of the live pool entry at `at`, for a `TextRef`, a span
    /// or a caller that names it.
    ///
    /// # Errors
    ///
    /// What `entry_slot` refuses, and `ArenaError::Full` past `u32::MAX`
    /// holds beyond the full slot.
    pub(crate) fn hold_text(&mut self, at: Address) -> Result<(), ArenaError> {
        self.hold_text_more(at, 1)
    }

    /// `more` holds more of the live pool entry at `at`, as `hold_text`
    /// takes one: past its slot's saturation, in the overflow.
    ///
    /// # Errors
    ///
    /// As `hold_text`.
    pub(super) fn hold_text_more(&mut self, at: Address, more: u32) -> Result<(), ArenaError> {
        let (meta, at_slot, slot) = entry_slot(&mut self.chunks, at)?;
        let into_slot = more.min(u32::from(SLOT_SATURATED - (slot & SLOT_SATURATED)));
        write_u16(meta, at_slot, slot + u16::try_from(into_slot).map_err(|_| malformed("pool entry holds", into_slot))?);
        if more > into_slot {
            let past = self.overflow.entry(at.0).or_insert(0);
            *past = past.checked_add(more - into_slot).ok_or(ArenaError::Full)?;
        }
        Ok(())
    }

    /// Gives back `holds` holds of the live pool entry at `at`: those past
    /// its full slot from the overflow first, then its slot's. The last
    /// retires it: its slot cleared, its pool key gone, and a sealed chunk
    /// left with no live entry freed (`seal_check`).
    ///
    /// # Errors
    ///
    /// What `entry_slot` refuses, and `ArenaError::Malformed` for more holds
    /// than the entry has.
    fn give_back_text(&mut self, at: Address, holds: u32) -> Result<(), ArenaError> {
        let (meta, at_slot, slot) = entry_slot(&mut self.chunks, at)?;
        let mut from_slot = holds;
        if slot & SLOT_SATURATED == SLOT_SATURATED {
            if let Some(past) = self.overflow.get_mut(&at.0) {
                let taken = from_slot.min(*past);
                *past -= taken;
                from_slot -= taken;
                if *past == 0 {
                    self.overflow.remove(&at.0);
                }
            }
        }
        let left = (u32::from(slot & SLOT_SATURATED) - 1).checked_sub(from_slot).ok_or(malformed("unheld pool entry", at.0))?;
        if left > 0 || from_slot == 0 {
            write_u16(meta, at_slot, (slot & SECOND_WORD) | u16::try_from(left + 1).map_err(|_| malformed("pool entry holds", left))?);
            return Ok(());
        }
        write_u16(meta, at_slot, 0);
        let live = one_fewer_live(meta, at.chunk())?;
        self.forget_entry(at);
        if live == 1 {
            self.seal_check(at.chunk());
        }
        Ok(())
    }

    /// The meta of the `TextRef` chunk `at` lies in and the live `TextRef`
    /// at `at`, the chunk reached once.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for an address in no `TextRef` chunk,
    /// `ArenaError::Malformed` for one no live `TextRef` starts at, and what
    /// reading it refuses.
    fn text_ref_in(&mut self, at: Address) -> Result<(&mut [u8], super::TextRef), ArenaError> {
        let out_of_bounds = ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: 1 };
        let refs = match self.chunks.get(at.chunk() as usize) {
            Some(Some(ArenaChunk::TextRefs { refs })) if (at.word() as usize) < refs.mem.len() => refs,
            _ => return Err(out_of_bounds),
        };
        // SAFETY: as `entry_slot`; the words, which lie apart from the meta,
        // are only read.
        let (words, meta) = unsafe { (refs.mem.slice(), refs.meta.slice_mut()) };
        if !start_bit(meta, TEXT_REF_STARTS, at.word()) {
            return Err(malformed("live TextRef", at.0));
        }
        let written = words.get(..read_u32(meta, STRINGS_WRITTEN) as usize).ok_or(out_of_bounds)?;
        let text = super::TextRef::read(written.get(at.word() as usize..).unwrap_or_default())?;
        Ok((meta, text))
    }

    /// The live `TextRef` at `at`.
    ///
    /// # Errors
    ///
    /// What `text_ref_in` refuses.
    pub(crate) fn live_text_ref(&mut self, at: Address) -> Result<super::TextRef, ArenaError> {
        self.text_ref_in(at).map(|(_, text)| text)
    }

    /// Frees the live `TextRef` at `at`, which no holder names any more: its
    /// start cleared and a sealed chunk left with none live freed. Answers
    /// the `TextRef`, whose entry's hold its caller gives back.
    ///
    /// # Errors
    ///
    /// What `text_ref_in` refuses, and `ArenaError::Malformed` for a chunk
    /// whose live count is already 0.
    fn free_text_ref(&mut self, at: Address) -> Result<super::TextRef, ArenaError> {
        let (meta, text) = self.text_ref_in(at)?;
        set_start_bit(meta, TEXT_REF_STARTS, at.word(), false);
        if one_fewer_live(meta, at.chunk())? == 1 {
            self.seal_check(at.chunk());
        }
        Ok(text)
    }

    /// A new `TextRef` over what the live `TextRef` at `at` names, of `kind`,
    /// or of its own kind with none, for the one holder that is to name it
    /// (`write_text_ref`).
    ///
    /// # Errors
    ///
    /// What `live_text_ref` and `write_text_ref` refuse.
    pub(crate) fn copy_text_ref(&mut self, at: Address, kind: Option<KindId>) -> Result<Address, ArenaError> {
        let text = self.live_text_ref(at)?;
        self.write_text_ref(&kind.map_or(text, |kind| text.with_kind(kind)))
    }

    /// Finishes at `at` what JavaScript gave back in place: a `TextRef` it
    /// freed, the last live one of its chunk, or a pool entry whose last hold
    /// it gave back, whose pool key goes. A sealed chunk left with none live
    /// is freed.
    fn text_given_back(&mut self, at: Address) -> Result<(), ArenaError> {
        match self.chunks.get(at.chunk() as usize) {
            Some(Some(ArenaChunk::Bytes { .. })) => self.forget_entry(at),
            Some(Some(ArenaChunk::TextRefs { .. })) => {}
            _ => return Err(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: 1 }),
        }
        self.seal_check(at.chunk());
        Ok(())
    }

    /// `more` counts more of the entry at `at`, a word chunk's whose count
    /// byte saturated or a pool entry whose slot did: the counts JavaScript
    /// took past it.
    ///
    /// # Errors
    ///
    /// What reaching its count refuses, and `ArenaError::Malformed` for a
    /// count that has not saturated.
    pub fn bump(&mut self, at: Address, more: u32) -> Result<(), ArenaError> {
        if let Some(Some(ArenaChunk::Bytes { .. })) = self.chunks.get(at.chunk() as usize) {
            let (_, _, slot) = entry_slot(&mut self.chunks, at)?;
            if slot & SLOT_SATURATED != SLOT_SATURATED {
                return Err(malformed("unsaturated count", u32::from(slot)));
            }
        } else {
            let byte = *self.table(at.chunk())?.count(at.word())?;
            if byte & SATURATED != SATURATED {
                return Err(malformed("unsaturated count", u32::from(byte)));
            }
        }
        *self.overflow.entry(at.0).or_insert(0) += more;
        Ok(())
    }

    /// The count byte of the entry at `at`, for debug checks on access.
    ///
    /// # Errors
    ///
    /// What reaching its count refuses.
    pub fn count_of(&mut self, at: Address) -> Result<u8, ArenaError> {
        self.table(at.chunk())?.count(at.word()).map(|byte| *byte)
    }

    /// Gives the one count of the record at `at` to the handle that names
    /// it (`OWNED`): what a parse does with its root's.
    ///
    /// # Errors
    ///
    /// What reaching its count refuses, and `ArenaError::Malformed` for a
    /// record held other than once.
    pub(crate) fn hand_to_handle(&mut self, at: Address) -> Result<(), ArenaError> {
        let byte = self.table(at.chunk())?.count(at.word())?;
        if *byte != 1 {
            return Err(malformed("record held other than once", u32::from(*byte)));
        }
        *byte |= OWNED;
        Ok(())
    }

    /// Holds the record at `at` once more for a holder that takes the handle
    /// naming it: moves the count that handle holds (`OWNED`), a builder's
    /// or a parse's root's, else takes one more (`hold`).
    ///
    /// # Errors
    ///
    /// As `hold`.
    pub fn adopt(&mut self, at: Address) -> Result<(), ArenaError> {
        let byte = self.table(at.chunk())?.count(at.word())?;
        if *byte & OWNED != 0 {
            *byte &= !OWNED;
            return Ok(());
        }
        self.hold(at)
    }

    /// Takes one more count of the record at `at` for a holder that only
    /// names it, leaving any count the handle naming it holds with that
    /// handle.
    ///
    /// # Errors
    ///
    /// What reaching its count refuses, and `ArenaError::Malformed` for a
    /// record whose count is gone.
    pub fn hold(&mut self, at: Address) -> Result<(), ArenaError> {
        self.hold_more(at, 1)
    }

    /// Takes `more` counts more of the record at `at`, as `hold` takes one:
    /// past the count byte's saturation, in the overflow.
    ///
    /// # Errors
    ///
    /// As `hold`.
    pub(crate) fn hold_more(&mut self, at: Address, more: u32) -> Result<(), ArenaError> {
        let byte = self.table(at.chunk())?.count(at.word())?;
        let count = u32::from(*byte & SATURATED);
        if count == 0 {
            return Err(malformed("released record", at.0));
        }
        let room = u32::from(SATURATED) - count;
        let into_byte = more.min(room);
        *byte += u8::try_from(into_byte).map_err(|_| malformed("count", at.0))?;
        if more > into_byte {
            *self.overflow.entry(at.0).or_insert(0) += more - into_byte;
        }
        Ok(())
    }

    /// Releases a count of `held`: with `owned`, the count the handle that
    /// names it holds, a builder's or a parse's root's, a no-op when it
    /// holds none or its chunk was freed. An entry whose count reaches zero
    /// releases what it holds, on an explicit stack: a record each entry its
    /// cells name, the `TextRef`s its cells name and its side record; a
    /// parsed record, as its kind's shape lays out its cells, also its
    /// lists' runs and each record its side record's run names that no cell
    /// of it names; a side record of rows each run it names and the side
    /// record under it; any other side record the source it names and its
    /// span's entry. A freed `TextRef` gives
    /// back its entry's hold, every hold of one entry at once as the release
    /// ends (`give_back_texts`). A sealed chunk left with no live entry is
    /// freed, a chunk of parsed records as a built one.
    ///
    /// # Errors
    ///
    /// `ARENA_RELEASED` once released; `ArenaError::Malformed` for a count
    /// below zero, an address no entry starts at, and a record whose kind
    /// has no shape; and what reading the entries refuses.
    pub fn release(&mut self, held: Held, owned: bool) -> Result<(), ArenaError> {
        self.releasing(|arena, walk| arena.release_one(held, owned, false, walk))
    }

    /// Releases each entry of `batch` as `release` releases it without a
    /// handle's count, over one set of buffers: an entry whose count its
    /// caller already dropped to zero (`true`) has what it holds released
    /// without its count dropped again. Every entry is released, and the
    /// first refusal is answered.
    ///
    /// # Errors
    ///
    /// What `release` refuses, for the first entry refused.
    pub fn release_batch(&mut self, batch: impl IntoIterator<Item = (Held, bool)>) -> Result<(), ArenaError> {
        self.releasing(|arena, walk| {
            let mut refused = Ok(());
            for (held, dropped) in batch {
                let released = arena.release_one(held, false, dropped, walk);
                walk.stack.clear();
                if refused.is_ok() {
                    refused = released;
                }
            }
            refused
        })
    }

    /// Runs `walk` over the buffers of one release, then gives back the holds
    /// it tallied for each pool entry (`give_back_texts`), and answers the
    /// first refusal.
    ///
    /// # Errors
    ///
    /// `ARENA_RELEASED` once released, then what `walk` and
    /// `give_back_texts` refuse.
    fn releasing(&mut self, walk: impl FnOnce(&mut Self, &mut Releasing) -> Result<(), ArenaError>) -> Result<(), ArenaError> {
        if self.released {
            return Err(ARENA_RELEASED);
        }
        let mut buffers = Releasing::default();
        let released = walk(self, &mut buffers);
        let given = self.give_back_texts(&mut buffers);
        released.and(given)
    }

    /// Gives back the holds a release tallied for each pool entry
    /// (`Releasing::give_back`), a row's at once: an entry whose last hold
    /// is among them retires here, before the release returns. Every row is
    /// given back, and the first refusal is answered.
    fn give_back_texts(&mut self, walk: &mut Releasing) -> Result<(), ArenaError> {
        let mut refused = Ok(());
        for (at, holds) in walk.texts.drain(..) {
            let given = self.give_back_text(at, holds);
            if refused.is_ok() {
                refused = given;
            }
        }
        refused
    }

    fn release_one(&mut self, held: Held, owned: bool, dropped: bool, walk: &mut Releasing) -> Result<(), ArenaError> {
        if let Held::Text(at) = held {
            return if dropped { self.text_given_back(at) } else { self.drop_cell(at, walk) };
        }
        if owned {
            if self.freed(held.at().chunk()) {
                return Ok(());
            }
            let byte = self.table(held.at().chunk())?.count(held.at().word())?;
            if *byte & OWNED == 0 {
                return Ok(());
            }
            *byte &= !OWNED;
        }
        if dropped {
            self.dies(held, walk)?;
        } else {
            self.drop_count(held, walk)?;
        }
        self.release_dead(walk)
    }

    fn drop_count(&mut self, held: Held, walk: &mut Releasing) -> Result<(), ArenaError> {
        if self.drop_one(held.at())? {
            self.dies(held, walk)?;
        }
        Ok(())
    }

    /// Puts `held`, whose count reached zero, on the release stack. A
    /// record's header takes the released bit first, so its views refuse it
    /// even when releasing what it holds fails before the stack empties.
    fn dies(&mut self, held: Held, walk: &mut Releasing) -> Result<(), ArenaError> {
        if let Held::Record(at) = held {
            self.words_mut(at, 1)?[0] |= RELEASED;
        }
        walk.stack.push(held);
        Ok(())
    }

    /// Drops one count of the entry at `at`: true when it was the last.
    fn drop_one(&mut self, at: Address) -> Result<bool, ArenaError> {
        let byte = self.table(at.chunk())?.count(at.word())?;
        let count = *byte & SATURATED;
        if count == 0 {
            return Err(malformed("released count", at.0));
        }
        if count == SATURATED {
            if let Some(more) = self.overflow.get_mut(&at.0) {
                *more -= 1;
                if *more == 0 {
                    self.overflow.remove(&at.0);
                }
                return Ok(false);
            }
        }
        let byte = self.table(at.chunk())?.count(at.word())?;
        *byte -= 1;
        Ok(*byte & SATURATED == 0)
    }

    /// Drops the count of the entry at `at` its one holder holds, without
    /// releasing what it names, which that holder releases or moves itself:
    /// a side record of rows written over.
    pub(super) fn retire(&mut self, at: Address) -> Result<(), ArenaError> {
        if self.drop_one(at)? {
            self.dead(at)?;
        }
        Ok(())
    }

    /// Rolls back each live entry that starts in `span` with every count it
    /// holds: what a parsed tree placed before it was refused, which entries of
    /// the same span alone name, a placed extra by its row as well as by its
    /// placement. A chunk left with nothing live is freed.
    ///
    /// # Errors
    ///
    /// What reaching an entry's count refuses, and `ArenaError::Malformed`
    /// for a chunk whose live count is below the entries rolled back.
    pub(super) fn retire_placed(&mut self, span: std::ops::Range<Address>) -> Result<(), ArenaError> {
        let Some(last) = span.end.0.checked_sub(1).map(Address) else { return Ok(()) };
        for chunk in span.start.chunk()..=last.chunk() {
            let from = if chunk == span.start.chunk() { span.start.word() } else { 0 };
            let to = if chunk == last.chunk() { last.word() + 1 } else { super::CHUNK_WORDS };
            let table = self.table(chunk)?;
            let (mut retired, mut saturated) = (0, Vec::new());
            for word in table.starts(from..to) {
                let byte = table.count(word)?;
                match *byte & SATURATED {
                    0 => continue,
                    SATURATED => saturated.push(Address::new(chunk, word).ok_or(malformed("entry address", word))?.0),
                    _ => {}
                }
                *byte = 0;
                retired += 1;
            }
            let live = table.live().checked_sub(retired).ok_or(malformed("released live count", chunk))?;
            table.set_live(live);
            for at in saturated {
                self.overflow.remove(&at);
            }
            if live == 0 {
                self.seal_check(chunk);
            }
        }
        Ok(())
    }

    /// Frees each `TextRef` written in `span`, which no holder names yet and
    /// whose entry's hold its writer had not taken: what a parsed tree wrote
    /// before it was refused. A sealed chunk left with none live is freed.
    ///
    /// # Errors
    ///
    /// What `free_text_ref` refuses for a `TextRef` in `span`.
    pub(super) fn retire_placed_text_refs(&mut self, span: std::ops::Range<Address>) -> Result<(), ArenaError> {
        let mut at = span.start;
        while at < span.end {
            at = Address(at.0 + self.free_text_ref(at)?.words());
        }
        Ok(())
    }

    fn drop_cell(&mut self, at: Address, walk: &mut Releasing) -> Result<(), ArenaError> {
        if at.chunk() == 0 {
            return Ok(());
        }
        match self.chunks.get_mut(at.chunk() as usize) {
            Some(Some(ArenaChunk::Words { .. })) => self.drop_count(Held::Record(at), walk),
            Some(Some(ArenaChunk::TextRefs { .. })) => self.free_text_ref(at).map(|text| walk.give_back(text.entry())),
            Some(Some(ArenaChunk::Bytes { .. })) => {
                walk.give_back(at);
                Ok(())
            }
            _ => Err(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: 1 }),
        }
    }

    /// Gives back the count each item of the run at `at` holds, the run
    /// itself kept: a run about to be written over.
    ///
    /// # Errors
    ///
    /// As `release`.
    pub fn release_items(&mut self, at: Address) -> Result<(), ArenaError> {
        self.releasing(|arena, walk| arena.drop_items(at, walk).and_then(|()| arena.release_dead(walk)))
    }

    /// Gives back the count each entry at `held` holds, as a run's items
    /// give theirs back (`drop_items`): entries no run holds, a list's cells
    /// and a side's entries a write refused before it placed them.
    ///
    /// # Errors
    ///
    /// As `release`.
    pub(crate) fn release_cells(&mut self, held: impl IntoIterator<Item = Address>) -> Result<(), ArenaError> {
        self.releasing(|arena, walk| held.into_iter().try_for_each(|at| arena.drop_cell(at, walk)).and_then(|()| arena.release_dead(walk)))
    }

    /// Gives back what `words`, the words of a record of `kind`, hold, as
    /// a released record gives back its side record and cells
    /// (`release_record`): words no entry holds, a record's a write refused
    /// before it placed the record.
    ///
    /// # Errors
    ///
    /// As `release`.
    pub(crate) fn release_cells_of(&mut self, kind: KindId, words: &[u32]) -> Result<(), ArenaError> {
        self.releasing(|arena, walk| {
            let shape: RecordShape = (arena.shape)(kind).ok_or(malformed("released record kind", u32::from(kind.0)))?;
            let mut cells = Vec::with_capacity(shape.cells.len());
            cells_in(arena, words, shape, Lists::Runs, |cell, _, word| {
                cells.push((cell.run, word));
                Ok(())
            })?;
            arena.drop_record_cells(super::borrowed::side_in(words), &cells, walk).and_then(|()| arena.release_dead(walk))
        })
    }

    /// Releases what each entry on the release stack, whose count reached
    /// zero, holds, until none is left.
    fn release_dead(&mut self, walk: &mut Releasing) -> Result<(), ArenaError> {
        while let Some(dead) = walk.stack.pop() {
            self.release_held(dead, walk)?;
        }
        Ok(())
    }

    fn drop_items(&mut self, at: Address, walk: &mut Releasing) -> Result<(), ArenaError> {
        let mut items = std::mem::take(&mut walk.items);
        items.clear();
        items.extend(ListCell::of_run(at, self)?.cells(self)?);
        let dropped = self.drop_cells(items.iter().copied(), walk);
        walk.items = items;
        dropped
    }

    fn drop_cells(&mut self, cells: impl IntoIterator<Item = CellWord>, walk: &mut Releasing) -> Result<(), ArenaError> {
        cells.into_iter().try_for_each(|cell| self.drop_cell(cell.address(), walk))
    }

    fn release_held(&mut self, held: Held, walk: &mut Releasing) -> Result<(), ArenaError> {
        match held {
            Held::Record(at) => {
                let header = self.word(at)?;
                match header_of(header) {
                    (kind, 0) => self.release_record(at, kind, walk)?,
                    (_, flags) => return Err(malformed("record flags", flags)),
                }
            }
            Held::Run(at) => self.drop_items(at, walk)?,
            Held::Side(at) => {
                if let Some(rows) = RowFields::read(self, at)? {
                    for cell in rows.cells().filter(|cell| cell.0 != 0) {
                        self.drop_count(Held::Run(cell.address()), walk)?;
                    }
                    if let Some(next) = rows.next {
                        self.drop_count(Held::Side(next), walk)?;
                    }
                } else {
                    let (side, _) = SideRecord::read_facts(self, at)?;
                    if let Some(read) = side.read {
                        self.drop_count(Held::Side(read), walk)?;
                    }
                    if let Some(source) = side.source {
                        self.drop_cell(Address(source), walk)?;
                    }
                    if let Some(written) = side.spans_and_positions.filter(|&at| at != Address::NONE) {
                        self.drop_count(Held::Side(written), walk)?;
                    }
                    if let Some(span) = side.at {
                        walk.give_back(span.entry());
                    }
                    if let Some(table) = side.table {
                        self.drop_count(Held::Table(table), walk)?;
                    }
                    if let Some(list) = side.replaced.filter(|list| list.0 != 0) {
                        self.drop_count(Held::Replaced(list.address()), walk)?;
                    }
                }
            }
            Held::Replaced(at) => {
                for entry in super::side::Replaced::read(self, ListCell::word(at)?)? {
                    if entry.row.0 != 0 {
                        self.drop_count(Held::Run(entry.row.address()), walk)?;
                    }
                }
            }
            Held::Table(at) => {
                if let Some(rows) = super::replacement::rows_at(self, at)? {
                    self.retire(rows)?;
                }
            }
            Held::Text(at) => return Err(malformed("text entry on the release stack", at.0)),
        }
        self.dead(held.at())
    }

    /// One fewer live entry in the chunk `at` lies in, an entry whose count
    /// reached zero; a sealed chunk left with none is freed.
    fn dead(&mut self, at: Address) -> Result<(), ArenaError> {
        let table = self.table(at.chunk())?;
        let live = table.live();
        if live == 0 {
            return Err(malformed("released live count", at.chunk()));
        }
        table.set_live(live - 1);
        if live == 1 {
            self.seal_check(at.chunk());
        }
        Ok(())
    }

    /// Releases what the record at `at` of `kind` holds, a built one or a
    /// parsed one, as its kind's shape lays out its cells: its side record,
    /// each list's run (`Held::Run`) and what each other cell names; a parsed
    /// record of a kind with no shape, an `ERROR` or an extra no reader
    /// reads, is a header and a side record (`SHAPELESS_RECORD`). A parsed
    /// record also gives back what its residual run alone names
    /// (`drop_residual`).
    fn release_record(&mut self, at: Address, kind: KindId, walk: &mut Releasing) -> Result<(), ArenaError> {
        let parsed = self.parsed_chunk(at.chunk());
        let shape = match (self.shape)(kind) {
            Some(shape) => shape,
            None if parsed => SHAPELESS_RECORD,
            None => return Err(malformed("released record kind", u32::from(kind.0))),
        };
        let mut cells = std::mem::take(&mut walk.cells);
        cells.clear();
        record_cells(self, at, shape, Lists::Runs, |cell, _, word| {
            cells.push((cell.run, word));
            Ok(())
        })?;
        let side = super::borrowed::side_of(self, at)?;
        let dropped = if parsed { self.drop_residual(at, shape, side, walk) } else { Ok(()) }.and_then(|()| self.drop_record_cells(side, &cells, walk));
        walk.cells = cells;
        dropped
    }

    /// Drops a record's count of its side record `side` and of what each of
    /// its `cells` names, a list cell its run, each cell with whether its
    /// slot is a list.
    fn drop_record_cells(&mut self, side: Address, cells: &[(bool, CellWord)], walk: &mut Releasing) -> Result<(), ArenaError> {
        if side != Address::NONE {
            self.drop_count(Held::Side(side), walk)?;
        }
        for &(list, word) in cells {
            match (list, word) {
                (true, CellWord(0)) => {}
                (true, run) => self.drop_count(Held::Run(run.address()), walk)?,
                (false, cell) => self.drop_cell(cell.address(), walk)?,
            }
        }
        Ok(())
    }

    /// Drops the count of each record the residual run of the parsed record
    /// at `at`, of shape `shape`, names that no cell or list item of it
    /// names: an `ERROR`'s children, an extra no reader reads, and a placed
    /// extra's placement count, which its row's count stands beside. The
    /// one walk of a released record's items and run besides its cells.
    fn drop_residual(&mut self, at: Address, shape: RecordShape, side: Address, walk: &mut Releasing) -> Result<(), ArenaError> {
        let Some(run) = SideFacts::read(self, side)?.run else { return Ok(()) };
        let (mut named, mut residual) = (std::mem::take(&mut walk.named), std::mem::take(&mut walk.residual));
        named.clear();
        residual.clear();
        let found = record_cells(self, at, shape, Lists::Items, |_, _, word| {
            named.push(word.address());
            Ok(())
        })
        .and_then(|()| {
            named.sort_unstable();
            run.in_place(self)?.try_for_each(|entry| {
                if let RunEntry::Record { at, .. } = entry? {
                    if named.binary_search(&at).is_err() {
                        residual.push(at);
                    }
                }
                Ok(())
            })
        });
        let dropped = found.and_then(|()| residual.iter().try_for_each(|&child| self.drop_count(Held::Record(child), walk)));
        (walk.named, walk.residual) = (named, residual);
        dropped
    }

    /// Frees chunk `chunk` when it is sealed and holds nothing live: a shared
    /// chunk builders append to (`open`), or the `TextRef` chunk native
    /// writers append to, is open until a new one replaces it.
    pub(super) fn seal_check(&mut self, chunk: u32) {
        if self.open.contains(&Some(chunk)) || self.text_refs == Some(chunk) {
            return;
        }
        let dead = match self.chunks.get_mut(chunk as usize) {
            Some(Some(ArenaChunk::Words { counts, .. })) => counts.live() == 0,
            // SAFETY: as `CountTable::bytes`.
            Some(Some(ArenaChunk::Bytes { cells: meta, .. } | ArenaChunk::TextRefs { refs: NewChunk { meta, .. } })) => read_u32(unsafe { meta.slice() }, LIVE) == 0,
            _ => false,
        };
        if !dead {
            return;
        }
        self.drop_chunk(chunk);
        if self.sources.is_some_and(|(open, _)| open == chunk) {
            self.sources = None;
        }
        if self.reads.is_some_and(|(open, _)| open == chunk) {
            self.reads = None;
        }
        self.overflow.retain(|&at, _| Address(at).chunk() != chunk);
        self.free.push_back(chunk);
        self.freed.push(chunk);
    }
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;
    use crate::arena::cell::header;
    use crate::arena::{CellShape, ChunkMem};

    pub(in crate::arena) const PAIR: KindId = KindId(5);
    pub(in crate::arena) const LEAF: KindId = KindId(6);

    fn shape(kind: KindId) -> Option<RecordShape> {
        const CELLS: &[CellShape] = &[
            CellShape { word: 2, run: false, key: "_child", ..CellShape::BARE },
            CellShape { word: 3, run: true, key: "_items", ..CellShape::BARE },
        ];
        match kind {
            PAIR => Some(RecordShape { words: 4, cells: CELLS, order: &[crate::arena::BodySlot::Cell(0), crate::arena::BodySlot::Cell(1)], ..RecordShape::BARE }),
            LEAF => Some(RecordShape { words: 2, cells: &[], ..RecordShape::BARE }),
            _ => None,
        }
    }

    /// A built arena JavaScript's builders would write: entries placed in
    /// order in one open words chunk, each with its count.
    pub(in crate::arena) struct Builder {
        pub arena: ArenaChunks,
        pub chunk: u32,
        pub mem: Arc<ChunkMem<u32>>,
        pub used: u32,
        pub ranked: usize,
    }

    impl Builder {
        pub fn new() -> Self {
            let mut arena = ArenaChunks::new(shape);
            let made = arena.alloc_words(1024).expect("a chunk");
            Self { arena, chunk: made.chunk, mem: made.mem, used: 0, ranked: 0 }
        }

        pub fn place(&mut self, words: &[u32], count: u8) -> Address {
            let word = self.used;
            self.used += u32::try_from(words.len()).expect("a length");
            // SAFETY: no other slice of the chunk is live in a test.
            let chunk = unsafe { self.mem.slice_mut() };
            chunk[word as usize..self.used as usize].copy_from_slice(words);
            let table = self.arena.table(self.chunk).expect("a words chunk");
            let blocks = table.blocks;
            let bytes = table.bytes();
            let ordinal = read_u32(bytes, PLACED);
            write_u32(bytes, PLACED, ordinal + 1);
            let live = read_u32(bytes, LIVE);
            write_u32(bytes, LIVE, live + 1);
            let block = (word / 64) as usize;
            while self.ranked <= block {
                let at = META_HEAD + blocks * 8 + self.ranked * 2;
                bytes[at..at + 2].copy_from_slice(&u16::try_from(ordinal).expect("an ordinal").to_ne_bytes());
                self.ranked += 1;
            }
            let at = META_HEAD + block * 8 + if word % 64 >= 32 { 4 } else { 0 };
            let bits = read_u32(bytes, at) | 1 << (word % 32);
            write_u32(bytes, at, bits);
            let entry = Address::new(self.chunk, word).expect("an address");
            *self.arena.table(self.chunk).expect("a words chunk").count(word).expect("its count") = count;
            entry
        }

        pub fn leaf(&mut self) -> Address {
            self.place(&[header(LEAF, 0), 0], OWNED | 1)
        }

        pub fn pair(&mut self, child: Address, list: Address) -> Address {
            for held in [child, list] {
                if held != Address::NONE && self.arena.chunk(held.chunk()).is_some() && list != held {
                    self.arena.adopt(held).expect("held");
                }
            }
            let list = if list == Address::NONE { 0 } else { list.0 << 2 };
            self.place(&[header(PAIR, 0), 0, child.0 << 2, list], OWNED | 1)
        }

        pub fn run(&mut self, items: &[Address]) -> Address {
            for &item in items {
                self.arena.adopt(item).expect("held");
            }
            let mut words = vec![u32::try_from(items.len()).expect("a length")];
            words.extend(items.iter().map(|item| item.0 << 2));
            self.place(&words, 1)
        }

        pub fn release(&mut self, at: Address, owned: bool) -> Result<(), ArenaError> {
            self.arena.release(Held::Record(at), owned)
        }
    }

    /// Seals the `TextRef` chunk native writers append to as filling it
    /// does: `TextRef`s over one text until a new chunk takes the next, each
    /// freed again, so the sealed chunk frees with its last live `TextRef`.
    pub(in crate::arena) fn seal_text_refs(arena: &mut ArenaChunks) {
        let first = arena.built_text_ref(LEAF, "sealed").expect("a TextRef");
        let mut written = vec![first];
        while written.last().is_some_and(|at| at.chunk() == first.chunk()) {
            written.push(arena.built_text_ref(LEAF, "sealed").expect("a TextRef"));
        }
        arena.release_cells(written).expect("each freed");
    }

    #[test]
    fn a_released_record_s_header_holds_the_released_bit_and_keeps_its_kind() {
        use crate::arena::cell::{kind_field, RELEASED};
        let mut built = Builder::new();
        let (only, shared) = (built.leaf(), built.leaf());
        let first = built.pair(only, Address::NONE);
        let second = built.pair(shared, Address::NONE);
        built.release(first, true).expect("released");
        let header = |at: Address| built.arena.word(at).expect("a header in a live chunk");
        let released = [first, only, second, shared].map(|at| header(at) & RELEASED != 0);
        assert_eq!(released, [true, true, false, false], "the root and the leaf only it held, not what another root holds");
        let kinds = [first, only].map(|at| kind_field(header(at)));
        assert_eq!(kinds, [PAIR, LEAF]);
    }

    #[test]
    fn a_record_whose_count_reached_zero_holds_the_released_bit_though_releasing_what_it_holds_failed() {
        use crate::arena::cell::RELEASED;
        let mut built = Builder::new();
        let only = built.leaf();
        let first = built.pair(only, Address::NONE);
        let nothing = Address::new(built.chunk, only.word() + 1).expect("an address");
        // SAFETY: no other slice of the chunk is live in a test.
        let chunk = unsafe { built.mem.slice_mut() };
        chunk[first.word() as usize + 3] = nothing.0 << 2;
        assert!(built.release(first, true).is_err(), "the list cell names a word no entry starts at");
        let header = |at: Address| built.arena.word(at).expect("a header in a live chunk");
        let released = [first, only].map(|at| header(at) & RELEASED != 0);
        assert_eq!(released, [true, true], "the root, and the leaf it dropped to zero before the walk failed");
    }

    #[test]
    fn releasing_a_root_releases_what_only_it_held_and_keeps_what_another_holds() {
        let mut built = Builder::new();
        let (only, shared) = (built.leaf(), built.leaf());
        let first = built.pair(only, Address::NONE);
        let list = built.run(&[shared]);
        let second = built.pair(shared, list);
        built.release(first, true).expect("released");
        assert!(built.arena.released(first) && built.arena.released(only), "the root and the leaf only it held");
        assert!(!built.arena.released(shared), "the second root still holds the shared leaf, through its cell and its list");
        built.release(second, true).expect("released");
        assert!([second, list, shared].into_iter().all(|at| built.arena.released(at)));
    }

    #[test]
    fn releasing_a_root_drops_its_count_of_a_read_s_record_and_the_read_s_own_count_frees_it() {
        use crate::arena::{ParsedWriter, RecordSpace};
        let mut built = Builder::new();
        let read = ParsedWriter::new(&mut built.arena).push(&[header(LEAF, 0), 0]).expect("a parsed record");
        let root = built.pair(read, Address::NONE);
        built.release(root, true).expect("released");
        assert!(built.arena.released(root) && !built.arena.released(read), "the read still holds its record");
        built.release(read, false).expect("the read's count");
        assert!(built.arena.take_freed().contains(&read.chunk()), "the read's chunk, left with nothing live, is freed");
    }

    #[test]
    fn a_later_read_writes_on_in_the_chunk_the_read_before_it_left_open() {
        use crate::arena::{ParsedWriter, RecordSpace, CHUNK_WORDS};
        let mut arena = ArenaChunks::new(shape);
        let first = ParsedWriter::new(&mut arena).alloc(6).expect("a record");
        let second = ParsedWriter::new(&mut arena).alloc(6).expect("a record");
        assert_eq!((second.chunk(), second.word()), (first.chunk(), first.word() + 6), "the second read's record follows the first's");
        let whole = ParsedWriter::new(&mut arena).alloc(CHUNK_WORDS).expect("a record");
        assert_ne!(whole.chunk(), first.chunk(), "a record the open chunk has no room for takes the next");
        assert!(arena.parsed_chunk(first.chunk()) && arena.parsed_chunk(whole.chunk()));
    }

    #[test]
    fn a_released_read_s_record_releases_the_records_its_cells_name() {
        use crate::arena::{ParsedWriter, RecordSpace};
        let mut built = Builder::new();
        let mut reads = ParsedWriter::new(&mut built.arena);
        let child = reads.push(&[header(LEAF, 0), 0]).expect("a parsed record");
        let parsed = reads.push(&[header(PAIR, 0), 0, child.0 << 2, 0]).expect("a parsed record");
        built.release(parsed, false).expect("released");
        assert!(built.arena.take_freed().contains(&parsed.chunk()), "the record, the child its cell names, and with them the chunk");
    }

    #[test]
    fn a_parsed_run_two_records_name_outlives_either_with_its_items_and_no_hold_of_the_parsed_record() {
        use crate::arena::{ParsedWriter, RecordSpace};
        for parsed_first in [true, false] {
            let mut built = Builder::new();
            let mut reads = ParsedWriter::new(&mut built.arena);
            let item = reads.push(&[header(LEAF, 0), 0]).expect("a parsed record");
            let run = reads.push(&[1, item.0 << 2]).expect("a parsed run");
            let parsed = reads.push(&[header(PAIR, 0), 0, 0, run.0 << 2]).expect("a parsed record");
            built.arena.hold(run).expect("the changed record's list cell holds the run");
            let changed = built.place(&[header(PAIR, 0), 0, 0, run.0 << 2], OWNED | 1);
            assert_eq!((built.arena.count_of(parsed), built.arena.count_of(run)), (Ok(1), Ok(2)), "the parsed record held once, by its own holder; the run once by each record naming it");
            let order = if parsed_first { [(parsed, false), (changed, true)] } else { [(changed, true), (parsed, false)] };
            built.release(order[0].0, order[0].1).expect("released");
            assert!(built.arena.released(order[0].0), "{parsed_first}: the first holder goes");
            assert_eq!((built.arena.count_of(run), built.arena.count_of(item)), (Ok(1), Ok(1)), "{parsed_first}: the run and its item outlive it");
            built.release(order[1].0, order[1].1).expect("released");
            assert!(built.arena.take_freed().contains(&run.chunk()), "{parsed_first}: the run's last holder releases its item with it, and the parsed records' chunk frees");
        }
    }

    #[test]
    fn a_released_record_drops_what_its_sides_name_as_a_cell_naming_it_does() {
        use crate::arena::side::RowFields;
        let mut built = Builder::new();
        let side = built.leaf();
        built.arena.adopt(side).expect("the side holds it");
        let text = crate::arena::BuiltWriter::new(&mut built.arena).text_ref(LEAF, "// a").expect("a leaf's TextRef");
        let read = crate::arena::RecordSpace::push(&mut crate::arena::ParsedWriter::new(&mut built.arena), &[header(LEAF, 0), 0]).expect("a parsed record");
        built.arena.adopt(read).expect("the side holds it");
        let row = built.place(&[3, side.0 << 2, text.0 << 2, read.0 << 2], 1);
        let rows = RowFields { leading: Some(ListCell::word(row).expect("a cell")), ..RowFields::default() };
        let rows = built.place(&rows.words().expect("its words"), 1);
        let root = built.place(&[header(LEAF, 0), rows.0], OWNED | 1);
        built.release(root, true).expect("released");
        assert!(built.arena.released(root) && built.arena.released(side), "a record a side names");
        assert_eq!(built.arena.text_live(text.chunk()), Some(0), "a leaf a side names frees its TextRef, the last live one of its chunk");
        assert_eq!(built.arena.count_of(read), Ok(1), "a read's record a side names gives back the side's count");
    }

    #[test]
    fn a_released_record_drops_its_side_record_of_rows_what_its_rows_name_and_the_side_record_under_it() {
        use crate::arena::side::{mask, RowFields};
        let mut built = Builder::new();
        let (comment, site_comment) = (built.leaf(), built.leaf());
        let (row, site_row) = (built.run(&[comment]), built.run(&[site_comment]));
        let under = built.place(&[mask::SEPARATOR_KIND, 7], 1);
        let rows = RowFields { next: Some(under), leading: Some(ListCell::word(row).expect("a cell")), inner: Some(CellWord(0)), sites: vec![(RowFields::site_key(2, 0, 1), ListCell::word(site_row).expect("a cell"))], ..RowFields::default() };
        let rows = built.place(&rows.words().expect("its words"), 1);
        let root = built.place(&[header(LEAF, 0), rows.0], OWNED | 1);
        built.release(root, true).expect("released");
        for (at, what) in [(root, "the record"), (rows, "its side record of rows"), (under, "the side record under it"), (row, "its leading row"), (comment, "what its leading row names"), (site_row, "a site's row"), (site_comment, "what a site's row names")] {
            assert!(built.arena.released(at), "{what}");
        }
    }

    #[test]
    fn a_released_read_side_record_drops_its_list_of_replaced_ranges_and_each_entry_s_row() {
        use crate::arena::side::{Replaced, SideRecord};
        use crate::trivia_table::TriviaSide;
        let mut built = Builder::new();
        let (comment, other) = (built.leaf(), built.leaf());
        let (row, other_row) = (built.run(&[comment]), built.run(&[other]));
        let entries = [
            Replaced { node: crate::types::NodeId::record(4), side: TriviaSide::Leading, offset: 3, row: ListCell::word(row).expect("a cell") },
            Replaced { node: crate::types::NodeId::leaf(4, 2, 1), side: TriviaSide::Trailing, offset: 9, row: ListCell::word(other_row).expect("a cell") },
        ];
        let words: Vec<u32> = std::iter::once(2).chain(entries.iter().flat_map(|entry| entry.words())).collect();
        let list = built.place(&words, 1);
        let read = SideRecord { spans: vec![Address(4)..Address(9)], replaced: Some(ListCell::word(list).expect("a cell")), ..SideRecord::default() };
        let read = read.write(&mut |words| Ok(built.place(words, 1))).expect("written");
        built.arena.release(Held::Side(read), false).expect("released");
        for (at, what) in [(read, "the read's side record"), (list, "its list"), (row, "an entry's row"), (comment, "what that row names"), (other_row, "another entry's row"), (other, "what that row names")] {
            assert!(built.arena.released(at), "{what}");
        }
    }

    #[test]
    fn a_handle_that_holds_no_count_releases_nothing_and_a_count_below_zero_refuses() {
        let mut built = Builder::new();
        let leaf = built.leaf();
        let root = built.pair(leaf, Address::NONE);
        built.release(leaf, true).expect("a moved handle holds no count");
        assert!(!built.arena.released(leaf));
        built.release(root, true).expect("released");
        assert_eq!(built.release(leaf, false), Err(malformed("released count", leaf.0)));
    }

    #[test]
    fn a_saturated_count_spends_its_overflow_first() {
        let mut built = Builder::new();
        let leaf = built.leaf();
        built.arena.adopt(leaf).expect("moved");
        *built.arena.table(built.chunk).expect("a table").count(leaf.word()).expect("its count") = SATURATED;
        built.arena.bump(leaf, 2).expect("bumped");
        built.release(leaf, false).expect("the overflow");
        built.release(leaf, false).expect("the overflow's second");
        assert_eq!(built.arena.count_of(leaf), Ok(SATURATED));
        built.release(leaf, false).expect("the byte");
        assert_eq!(built.arena.count_of(leaf), Ok(SATURATED - 1));
    }

    #[test]
    fn a_word_chunk_lists_the_start_of_every_entry_placed_in_it_live_or_released() {
        let mut built = Builder::new();
        let leaf = built.leaf();
        let other = built.leaf();
        let run = built.run(&[other]);
        built.release(leaf, true).expect("released");
        assert_eq!(built.arena.entry_starts(built.chunk), vec![leaf.word(), other.word(), run.word()]);
        assert!(built.arena.entry_starts(0).is_empty(), "chunk 0 is no word chunk");
    }

    #[test]
    fn a_sealed_chunk_left_with_nothing_live_is_freed_and_its_number_comes_back_last() {
        let mut built = Builder::new();
        let leaf = built.leaf();
        let first = built.chunk;
        built.arena.alloc_words(1024).expect("a second chunk seals the first");
        assert!(built.arena.take_freed().is_empty(), "the first still holds the leaf");
        built.release(leaf, true).expect("released");
        assert_eq!(built.arena.take_freed(), vec![first]);
        assert!(built.arena.chunk(first).is_none());
        assert_eq!(built.arena.free.front(), Some(&first));
    }

    #[test]
    fn the_bytes_the_chunks_take_are_kept_as_reads_and_builds_take_seal_and_free_them() {
        use crate::arena::{ParsedWriter, RecordSpace, CHUNK_WORDS, STRING_CHUNK_BYTES};
        fn kept(arena: &ArenaChunks, after: &str) {
            assert_eq!(arena.allocated_bytes(), arena.chunks.iter().flatten().map(ArenaChunk::byte_len).sum::<usize>(), "after {after}");
        }
        let mut built = Builder::new();
        let first = built.chunk;
        let leaf = built.leaf();
        kept(&built.arena, "a build's chunk");
        ParsedWriter::new(&mut built.arena).alloc(6).expect("a parsed record");
        kept(&built.arena, "a read's record");
        ParsedWriter::new(&mut built.arena).alloc(CHUNK_WORDS + 1).expect("a read's record wider than a chunk");
        kept(&built.arena, "a read's record wider than a chunk");
        built.arena.intern("fn f() {}\n").expect("a read's source");
        kept(&built.arena, "a read's source");
        built.arena.intern(&"x".repeat(STRING_CHUNK_BYTES as usize)).expect("a source wider than a chunk");
        kept(&built.arena, "a source wider than a chunk");
        let unsealed = built.arena.chunks[first as usize].as_ref().map(ArenaChunk::byte_len);
        built.arena.alloc_words(1024).expect("a second chunk seals the first");
        assert!(built.arena.chunks[first as usize].as_ref().map(ArenaChunk::byte_len) < unsealed, "the seal sizes the first chunk's meta for its one entry");
        kept(&built.arena, "a seal");
        built.release(leaf, true).expect("released");
        assert_eq!(built.arena.take_freed(), vec![first]);
        kept(&built.arena, "a chunk freed");
        built.arena.open_strings(8).expect("a builder's string chunk");
        kept(&built.arena, "a builder's string chunk");
        let total = built.arena.allocated_bytes();
        assert_eq!(built.arena.release_all(), total);
        assert_eq!(built.arena.allocated_bytes(), 0);
    }

    fn slice(entry: Address, offset: u32) -> crate::arena::text_ref::TextRef {
        crate::arena::text_ref::TextRef::Slice { kind: LEAF, entry, offset, len: 1 }
    }

    /// A parsed tree of `text` whose root's list names `refs` one-byte `TextRef`s
    /// of its source, the root's one count its handle's: its source's entry,
    /// its root and its `TextRef`s.
    fn parsed_with_text_refs(arena: &mut ArenaChunks, text: &str, refs: u32) -> (Address, Address, Vec<Address>) {
        parsed_with_facts(arena, text, refs, crate::byte_facts::PLAIN.clone())
    }

    /// `parsed_with_text_refs`, `facts` those of the source's bytes.
    fn parsed_with_facts(arena: &mut ArenaChunks, text: &str, refs: u32, facts: crate::byte_facts::ByteFacts) -> (Address, Address, Vec<Address>) {
        use crate::arena::{ParsedWriter, RecordSpace, SideRecord};
        let source = arena.intern(text).expect("a source");
        let mut writer = ParsedWriter::new(arena);
        let read = writer.open_read(source).expect("its side record");
        writer.keep_facts(facts);
        let len = u32::try_from(text.len()).expect("a length");
        let written: Vec<Address> = (0..refs).map(|n| writer.text_ref(&slice(source, n % len)).expect("a TextRef")).collect();
        let items: Vec<u32> = std::iter::once(refs).chain(written.iter().map(|at| at.0 << 2)).collect();
        let list = writer.push(&items).expect("the root's list");
        let side = SideRecord { read: Some(read), ..SideRecord::default() }.write_in(&mut writer).expect("the root's side record");
        writer.names_read();
        let root = writer.push(&[header(PAIR, 0), side.0, 0, list.0 << 2]).expect("the root's record");
        writer.finish(source, Some(root)).expect("the tree's end");
        (source, root, written)
    }

    #[test]
    fn one_spelling_placed_twice_in_one_kind_and_once_in_another_is_three_text_refs_over_one_entry() {
        use crate::arena::{BuiltWriter, MAX_BUILT_CHUNKS};
        for order in [[0, 1, 2], [2, 1, 0]] {
            let mut arena = ArenaChunks::new(shape);
            let mut writer = BuiltWriter::new(&mut arena);
            let placed = [(LEAF, "name"), (LEAF, "name"), (PAIR, "name")].map(|(kind, text)| writer.text_ref(kind, text).expect("a TextRef"));
            let entry = arena.live_text_ref(placed[0]).expect("live").entry();
            assert!(placed.iter().all(|&at| arena.live_text_ref(at).map(|text| text.entry()) == Ok(entry)), "one entry");
            assert_eq!(placed.iter().collect::<std::collections::HashSet<_>>().len(), 3, "three TextRefs");
            assert_eq!(arena.text_holds(entry), Ok(3), "three holds");
            let (texts, strings) = (placed[0].chunk(), entry.chunk());
            seal_text_refs(&mut arena);
            for n in order {
                assert!(!arena.freed(strings), "{order:?}: the entry lives while a TextRef names it");
                arena.release(Held::Text(placed[n]), false).expect("its cell's release");
            }
            assert!(arena.freed(texts) && arena.freed(strings), "{order:?}: the last release frees the TextRef chunk, and the entry retires with its chunk");
            arena.chunks.resize_with(MAX_BUILT_CHUNKS as usize, || None);
            let again: Vec<u32> = (0..2).map(|_| arena.alloc_words(16).expect("a chunk").chunk).collect();
            assert!(again.contains(&texts) && again.contains(&strings), "{order:?}: each freed number given out again: {again:?}");
        }
    }

    #[test]
    fn the_facts_of_a_source_s_bytes_stay_until_its_entry_s_last_hold_goes_and_a_refused_read_leaves_none() {
        use crate::arena::ParsedWriter;
        let facts = crate::byte_facts::ByteFacts::holding(crate::line_endings::BreakSpelling::Lf, &[2]);
        for order in [[0, 1], [1, 0]] {
            let mut arena = ArenaChunks::new(shape);
            let (plain, beside, _) = parsed_with_text_refs(&mut arena, "beta", 1);
            assert!(arena.byte_facts(plain).is_plain() && arena.facts.is_empty(), "a source with plain facts takes no room");
            let trees = [0, 1].map(|_| parsed_with_facts(&mut arena, "al\npha", 1, facts.clone()));
            let source = trees[0].0;
            assert_eq!((trees[1].0, arena.byte_facts(source), arena.facts.len()), (source, &facts, 1), "one text, one entry, its facts kept once");
            arena.release(Held::Record(trees[order[0]].1), true).expect("one tree's release");
            assert_eq!(arena.byte_facts(source), &facts, "{order:?}: the other tree still holds the entry");
            arena.release(Held::Record(trees[order[1]].1), true).expect("the other tree's release");
            assert!(arena.facts.is_empty(), "{order:?}: they went with the entry");
            arena.release(Held::Record(beside), true).expect("the release of a tree with plain facts");
        }
        let mut arena = ArenaChunks::new(shape);
        let source = arena.intern("al\npha").expect("a source");
        let mut writer = ParsedWriter::new(&mut arena);
        writer.open_read(source).expect("its side record");
        writer.keep_facts(facts);
        writer.abandon(source).expect("abandoned");
        assert!(arena.facts.is_empty(), "a refused read");
    }

    #[test]
    fn two_reads_share_one_text_ref_chunk() {
        use crate::arena::ChunkKind;
        let mut arena = ArenaChunks::new(shape);
        let (source, read, one) = parsed_with_text_refs(&mut arena, "alpha", 2);
        let (beta, _, two) = parsed_with_text_refs(&mut arena, "beta", 1);
        assert_eq!((one[1].chunk(), two[0].chunk()), (one[0].chunk(), one[0].chunk()), "the second read writes on in the chunk the first left open");
        assert_eq!(two[0].word(), one[1].word() + 3, "a slice takes three words");
        assert_eq!(arena.text_ref_at(two[0]), Ok(slice(beta, 0)));
        assert_eq!(arena.text_ref_at(one[1]), Ok(slice(source, 1)));
        let kinds = [0, one[0].chunk(), source.chunk(), read.chunk()].map(|n| arena.chunk_kind(n));
        assert_eq!(kinds, [Some(ChunkKind::Units), Some(ChunkKind::TextRefs), Some(ChunkKind::Strings), Some(ChunkKind::Words)]);
    }

    #[test]
    fn a_full_text_ref_chunk_gives_way_to_a_new_one() {
        let mut arena = ArenaChunks::new(shape);
        let fill = crate::arena::FIRST_CHUNK_WORDS / 3 + 1;
        let (_, root, written) = parsed_with_text_refs(&mut arena, "alpha", fill);
        let (first, last) = (written[0].chunk(), written[written.len() - 1].chunk());
        assert_ne!(first, last, "the slice past the first chunk's room takes the next");
        assert_eq!(written[written.len() - 1].word(), 0);
        arena.release(Held::Record(root), true).expect("the root's release");
        let freed = arena.take_freed();
        assert!(freed.contains(&first) && arena.text_live(last) == Some(0), "every TextRef freed with the record naming it: the full chunk frees, the open one is left with none live: {freed:?}");
    }

    #[test]
    fn a_freed_text_ref_gives_back_its_entry_s_hold_and_the_last_hold_retires_the_entry() {
        use crate::arena::text_ref::{TextRef, MOST_SLICE_BYTES};
        use crate::arena::{ParsedWriter, RecordSpace, SideRecord};
        let mut arena = ArenaChunks::new(shape);
        let long = "a".repeat(MOST_SLICE_BYTES as usize + 8);
        let source = arena.intern(&long).expect("a source");
        let short = arena.intern("alpha").expect("another text, its count its caller's");
        let mut writer = ParsedWriter::new(&mut arena);
        let read = writer.open_read(source).expect("its side record");
        let refs = [
            TextRef::Whole { kind: LEAF, entry: short },
            TextRef::Slice { kind: LEAF, entry: short, offset: 1, len: 2 },
            TextRef::Slice { kind: LEAF, entry: short, offset: 5, len: 0 },
            TextRef::Slice { kind: LEAF, entry: source, offset: 3, len: MOST_SLICE_BYTES + 1 },
            TextRef::Whole { kind: LEAF, entry: source },
        ];
        let written: Vec<Address> = refs.iter().map(|text| writer.text_ref(text).expect("a TextRef")).collect();
        let items: Vec<u32> = std::iter::once(5).chain(written.iter().map(|at| at.0 << 2)).collect();
        let list = writer.push(&items).expect("the root's list");
        let side = SideRecord { read: Some(read), ..SideRecord::default() }.write_in(&mut writer).expect("the root's side record");
        writer.names_read();
        let root = writer.push(&[header(PAIR, 0), side.0, 0, list.0 << 2]).expect("the root's record");
        writer.finish(source, Some(root)).expect("the tree's end");
        assert!(written.iter().all(|at| at.chunk() == written[0].chunk()), "one TextRef chunk");
        assert_eq!(arena.text_ref_at(written[3]), Ok(refs[3]), "an extended slice");
        assert_eq!((arena.text_holds(short), arena.text_holds(source)), (Ok(4), Ok(3)), "a hold for each TextRef, the caller's, and the source side record's");
        arena.release(Held::Record(root), true).expect("the root's release");
        assert_eq!((arena.text_live(written[0].chunk()), arena.freed(source.chunk())), (Some(0), true), "every TextRef freed, and the long text's entry retired with its last hold");
        assert_eq!(arena.text_holds(short), Ok(1), "the short text's entry held by its caller alone, though three TextRefs named it");
        arena.release(Held::Text(short), false).expect("the short text's caller's hold");
        assert!(arena.freed(short.chunk()));
        assert_ne!(arena.intern("alpha"), Ok(short), "the pool forgot the entry with its last hold");
    }

    #[test]
    fn the_text_ref_chunk_native_writers_append_to_stays_open_with_none_live_until_a_new_one_replaces_it() {
        let mut arena = ArenaChunks::new(shape);
        let (source, root, written) = parsed_with_text_refs(&mut arena, "alpha", 1);
        arena.release(Held::Record(root), true).expect("the root's release");
        assert_eq!((arena.text_live(written[0].chunk()), arena.freed(source.chunk())), (Some(0), true), "open with none live, and the source's entry retired");
        let (_, again, more) = parsed_with_text_refs(&mut arena, "beta", 1);
        assert_eq!(more[0].chunk(), written[0].chunk(), "the next tree writes on in it");
        arena.release(Held::Record(again), true).expect("the next root's release");
        seal_text_refs(&mut arena);
        assert!(arena.freed(written[0].chunk()), "sealed with none live, it frees");
    }

    #[test]
    fn a_sealed_text_ref_chunk_frees_with_its_last_live_text_ref_and_then_its_entry_s_chunk() {
        let mut arena = ArenaChunks::new(shape);
        let (source, root, written) = parsed_with_text_refs(&mut arena, "alpha", 1);
        seal_text_refs(&mut arena);
        assert!(!arena.freed(written[0].chunk()) && !arena.freed(source.chunk()));
        arena.release(Held::Record(root), true).expect("the root's release");
        assert!(arena.freed(written[0].chunk()), "the root's cell freed the chunk's one live TextRef");
        assert!(arena.freed(source.chunk()), "neither the source side record nor a TextRef holds the source's entry");
    }

    #[test]
    fn a_stale_text_ref_address_is_refused_once_a_new_chunk_takes_its_freed_chunk_s_number() {
        use crate::arena::MAX_BUILT_CHUNKS;
        let mut arena = ArenaChunks::new(shape);
        let (_, root, written) = parsed_with_text_refs(&mut arena, "alpha", 1);
        seal_text_refs(&mut arena);
        let stale = written[0];
        arena.release(Held::Record(root), true).expect("the root's release");
        let freed = arena.take_freed();
        assert!(freed.contains(&stale.chunk()), "{freed:?}");
        arena.chunks.resize_with(MAX_BUILT_CHUNKS as usize, || None);
        let mut taken = Vec::new();
        while !taken.contains(&stale.chunk()) {
            taken.push(arena.alloc_words(16).expect("a chunk").chunk);
            assert!(taken.len() <= freed.len(), "once no number is fresh, a new chunk takes a freed one: {taken:?}, freed {freed:?}");
        }
        assert!(arena.text_ref_at(stale).is_err(), "the words chunk now numbered as the freed TextRef chunk holds no TextRef");
        assert!(arena.resolve_text(stale).is_err());
    }

    #[test]
    fn a_released_tree_s_source_goes_while_another_tree_s_text_ref_keeps_the_chunk_they_share() {
        use crate::arena::STRING_CHUNK_BYTES;
        let mut arena = ArenaChunks::new(shape);
        let long = "a".repeat(STRING_CHUNK_BYTES as usize + 4);
        let (source, first, written) = parsed_with_text_refs(&mut arena, &long, 1);
        let (_, second, other) = parsed_with_text_refs(&mut arena, "beta", 1);
        assert_eq!(other[0].chunk(), written[0].chunk(), "the second tree's TextRef in the chunk the first's lies in");
        seal_text_refs(&mut arena);
        arena.release(Held::Record(first), true).expect("the first tree's release");
        assert!(arena.freed(source.chunk()), "the first tree's source retired with the last TextRef naming it");
        assert!(!arena.freed(written[0].chunk()) && arena.live_text_ref(written[0]).is_err(), "its TextRef freed, its chunk kept by the second tree's");
        arena.release(Held::Record(second), true).expect("the second tree's release");
        assert!(arena.freed(written[0].chunk()));
    }

    #[test]
    fn a_built_cell_holding_a_parsed_root_keeps_its_text_refs_after_the_root_s_release() {
        use crate::arena::BuiltWriter;
        let mut arena = ArenaChunks::new(shape);
        let (source, root, written) = parsed_with_text_refs(&mut arena, "alpha", 1);
        seal_text_refs(&mut arena);
        assert!(BuiltWriter::new(&mut arena).hold_read(root).expect("a held read"), "a built cell holds the root");
        arena.release(Held::Record(root), true).expect("the root's handle");
        assert!(!arena.freed(written[0].chunk()) && arena.live_text_ref(written[0]).is_ok(), "the built cell retains the root, whose TextRef lives with it");
        arena.release(Held::Record(root), false).expect("the built cell's release");
        assert!(arena.freed(written[0].chunk()) && arena.freed(source.chunk()), "the root's release frees its TextRef, the last of its chunk, and retires its source's entry");
    }

    #[test]
    fn an_abandoned_tree_frees_its_text_refs_and_gives_back_its_source() {
        use crate::arena::ParsedWriter;
        let mut arena = ArenaChunks::new(shape);
        let source = arena.intern("alpha").expect("a source");
        let mut writer = ParsedWriter::new(&mut arena);
        writer.open_read(source).expect("its side record");
        let written = writer.text_ref(&slice(source, 0)).expect("a TextRef");
        writer.abandon(source).expect("abandoned");
        assert_eq!((arena.text_live(written.chunk()), arena.freed(source.chunk())), (Some(0), true), "its TextRef freed in the chunk native writers append to, which stays open, and its source given back");
    }

    #[test]
    fn a_writer_finished_with_no_read_open_gives_back_its_source() {
        use crate::arena::ParsedWriter;
        let mut arena = ArenaChunks::new(shape);
        let source = arena.intern("alpha").expect("a source");
        ParsedWriter::new(&mut arena).finish(source, None).expect("an end with no read");
        assert!(arena.freed(source.chunk()), "the count intern took is given back");
    }

    #[test]
    fn a_read_whose_end_finds_no_chunk_gives_back_what_it_placed() {
        use crate::arena::{ParsedWriter, RecordSpace, CHUNK_WORDS, MAX_BUILT_CHUNKS};
        let mut arena = ArenaChunks::new(shape);
        let source = arena.intern("alpha").expect("a source");
        let mut writer = ParsedWriter::new(&mut arena);
        let read = writer.open_read(source).expect("its side record");
        let written = writer.text_ref(&slice(source, 0)).expect("a TextRef");
        let comment = writer.push(&[header(LEAF, 0), 0]).expect("a placed comment's record");
        writer.push(&[1, comment.0 << 2]).expect("the row that names it");
        writer.chunks_mut().hold(comment).expect("the row's count, as placing it in a side takes one");
        let (_, used) = writer.chunks_mut().reads.expect("the read's open records chunk");
        writer.alloc(CHUNK_WORDS - used).expect("the rest of the read's records chunk");
        writer.chunks_mut().chunks.resize_with(MAX_BUILT_CHUNKS as usize, || None);
        assert_eq!(writer.finish(source, None), Err(ArenaError::Full), "no chunk number is left for the read's end");
        assert_eq!((arena.freed(read.chunk()), arena.text_live(written.chunk()), arena.freed(source.chunk())), (true, Some(0), true), "the parsed records, the placed comment with both its counts, its TextRef and its source are given back");
    }

    #[test]
    fn a_chunk_number_past_the_limit_is_refused() {
        use crate::arena::{ParsedWriter, MAX_BUILT_CHUNKS};
        let mut arena = ArenaChunks::new(shape);
        let source = arena.intern("alpha").expect("a source");
        let mut writer = ParsedWriter::new(&mut arena);
        assert_eq!(writer.text_ref(&slice(source, 0)), Err(ArenaError::Unwritable("a TextRef outside a parsed tree")), "no source is open");
        writer.open_read(source).expect("its side record");
        writer.chunks_mut().chunks.resize_with(MAX_BUILT_CHUNKS as usize, || None);
        assert_eq!(writer.text_ref(&slice(source, 0)), Err(ArenaError::Full), "no chunk number is left for a TextRef chunk");
    }

    #[test]
    fn an_entry_s_holds_past_its_slot_go_into_the_overflow_and_come_back_from_it_first() {
        use crate::arena::STRING_CHUNK_BYTES;
        for text in ["alpha".to_owned(), "x".repeat(STRING_CHUNK_BYTES as usize)] {
            for holds in [32_765_u32, 32_766, 32_767] {
                let mut arena = ArenaChunks::new(shape);
                let entry = arena.intern(&text).expect("an entry its caller holds once");
                for _ in 1..holds {
                    arena.hold_text(entry).expect("one hold more");
                }
                let past = arena.overflow.get(&entry.0).copied().unwrap_or(0);
                assert_eq!((arena.text_holds(entry), past), (Ok(holds), holds.saturating_sub(32_766)), "{holds} holds of a text of {} bytes, those past the slot's 32,766 in the overflow", text.len());
                for _ in 1..holds {
                    arena.give_back_text(entry, 1).expect("one hold given back");
                }
                assert_eq!((arena.text_holds(entry), arena.overflow.get(&entry.0).copied()), (Ok(1), None), "the overflow given back before the slot");
                arena.give_back_text(entry, 1).expect("the last hold");
                assert!(arena.freed(entry.chunk()), "the entry retired with its last hold, and its chunk freed with it");
            }
        }
    }

    #[test]
    fn an_entry_at_either_word_of_its_slot_is_held_given_back_and_retired() {
        let mut arena = ArenaChunks::new(shape);
        let first = arena.intern("abcde").expect("an entry of 12 bytes its caller holds once");
        let second = arena.intern("fgh").expect("an entry its caller holds once");
        assert_eq!((first.word() % 8, second.word() % 8, second.word() / 8), (0, 4, first.word() / 8 + 1), "the first at its slot's first word, the second at the next slot's second word");
        for entry in [first, second] {
            arena.hold_text(entry).expect("a second hold");
        }
        assert_eq!((arena.text_holds(first), arena.text_holds(second)), (Ok(2), Ok(2)));
        for off in [Address(first.0 + 4), Address(second.0 - 4)] {
            assert_eq!(arena.hold_text(off), Err(malformed("live pool entry", off.0)), "the other word of a slot an entry starts in names no entry");
        }
        arena.give_back_text(first, 2).expect("both holds of the first");
        assert_eq!((arena.text_holds(first), arena.text_holds(second), arena.freed(first.chunk())), (Err(malformed("live pool entry", first.0)), Ok(2), false), "the first retired with its last hold; the second lives, and so does their chunk");
        arena.give_back_text(second, 2).expect("both holds of the second");
        assert!(arena.freed(second.chunk()), "the second retired with its last hold, and their chunk with none live freed");
    }

    #[test]
    fn a_hold_bumped_past_a_full_slot_goes_into_the_overflow_and_one_short_of_it_is_refused() {
        let mut arena = ArenaChunks::new(shape);
        let entry = arena.intern("alpha").expect("an entry its caller holds once");
        arena.hold_text_more(entry, 32_764).expect("one short of a full slot");
        assert_eq!(arena.bump(entry, 1), Err(malformed("unsaturated count", 32_766)), "a slot with room takes its holds itself: 32,765 holds, the slot their number plus one");
        arena.hold_text(entry).expect("the slot full");
        arena.bump(entry, 2).expect("two holds past the full slot, as JavaScript crosses them");
        assert_eq!((arena.text_holds(entry), arena.overflow.get(&entry.0).copied()), (Ok(32_768), Some(2)));
    }

    #[test]
    fn a_release_gives_one_entry_back_every_hold_its_text_refs_took_and_retires_it_before_it_returns() {
        use crate::arena::text_ref::TextRef;
        let mut arena = ArenaChunks::new(shape);
        let entry = arena.intern("alpha").expect("an entry its caller holds once");
        let refs: Vec<Address> = (0..32_767).map(|_| arena.write_text_ref(&TextRef::Whole { kind: LEAF, entry }).expect("a TextRef that holds it once")).collect();
        assert_eq!(arena.text_holds(entry), Ok(32_768), "a hold for each TextRef and its caller's, two past the full slot");
        arena.release(Held::Text(entry), false).expect("its caller's hold, from the overflow");
        arena.release_cells(refs).expect("every TextRef freed in one release");
        assert!(arena.freed(entry.chunk()), "the entry retired with the release that gave back its last hold, and its chunk freed, before the release returned");
    }
}
