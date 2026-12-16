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
//! arena's overflow map. A string chunk's meta is one `u32`: the cells that
//! name an entry in it.
//!
//! Every word of the meta and the counts is untrusted: a count that would go
//! below zero, or an address no entry starts at, refuses by name.

use std::sync::Arc;

use super::cell::{cells_in, header_of, parsed_cell_walk, record_cells, Cell, CellWord, ListCell, Lists, ParsedCell, RELEASED};
use super::memory::ChunkMem;
use super::side::{RowFields, RunEntry, SideFacts, SideRecord};
use super::{Address, ArenaError, ArenaRead, ArenaChunk, ArenaChunks, NewChunk, RecordShape, ARENA_RELEASED};
use crate::types::KindId;

/// The flag of a count the handle a builder returned holds.
pub const OWNED: u8 = 0x80;
/// The count a count byte saturates at: the rest is in the overflow map.
pub const SATURATED: u8 = 0x7f;
/// The fewest words an entry of a word chunk takes: a record's header, or a
/// run's length and one item.
pub const ENTRY_MIN_WORDS: u32 = 2;
/// The bytes of a string or `TextRef` chunk's meta: its cell count, then
/// the bytes or words written into it (`STRINGS_WRITTEN`).
pub const CELLS_META_BYTES: usize = 8;
/// The byte of a string chunk's meta the bytes builders wrote into it start
/// at: the one write position every builder appends at, native or JavaScript.
pub(super) const STRINGS_WRITTEN: usize = 4;
const META_HEAD: usize = 8;
const LIVE: usize = 0;
const PLACED: usize = 4;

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

pub(super) fn read_u32(bytes: &[u8], at: usize) -> u32 {
    let mut word = [0; 4];
    word.copy_from_slice(&bytes[at..at + 4]);
    u32::from_ne_bytes(word)
}

pub(super) fn write_u32(bytes: &mut [u8], at: usize, value: u32) {
    bytes[at..at + 4].copy_from_slice(&value.to_ne_bytes());
}

/// The bytes builders wrote into the string chunk whose meta is `cells`.
pub(super) fn strings_written(cells: &ChunkMem<u8>) -> u32 {
    // SAFETY: the meta is read through the arena's borrow, inside one native
    // call, and no slice of it that writes is live.
    read_u32(unsafe { cells.slice() }, STRINGS_WRITTEN)
}

#[cfg(test)]
impl ArenaChunks {
    /// The count of the string or `TextRef` chunk `chunk`; none for a chunk
    /// that holds neither.
    pub(crate) fn text_count(&self, chunk: u32) -> Option<u32> {
        // SAFETY: as `strings_written`.
        self.text_meta(chunk).map(|cells| read_u32(unsafe { cells.slice() }, 0))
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
            bytes[at..at + 2].copy_from_slice(&rank.to_ne_bytes());
        }
        let at = META_HEAD + block * 8 + if word % 64 >= 32 { 4 } else { 0 };
        write_u32(bytes, at, read_u32(bytes, at) | 1 << (word % 32));
        self.ranked = self.ranked.max(block + 1);
        *self.count(word)? = count;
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
        let rank = u32::from(u16::from_ne_bytes([bytes[rank_at], bytes[rank_at + 1]]));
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

/// The tags `Held::of` reads.
pub mod held {
    pub const RECORD: u32 = 0;
    pub const RUN: u32 = 1;
    pub const SIDE: u32 = 2;
    pub const TEXT: u32 = 3;
    pub const REPLACED: u32 = 4;
    /// Set beside a tag in a batch release: its caller already dropped the
    /// entry's count to zero (`ArenaChunks::release_batch`).
    pub const DROPPED: u32 = 1 << 8;
}

/// The buffers a release walks with, kept across the records it releases
/// and the entries of a batch: the entries whose count reached zero, a
/// record's cells, and a run's items.
#[derive(Default)]
struct Releasing {
    stack: Vec<Held>,
    survivors: Vec<Address>,
    cells: Vec<(bool, CellWord)>,
    items: Vec<CellWord>,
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
    /// A `TextRef`, which a cell names, or a pool entry, which a `TextRef`
    /// names: one count of its chunk.
    Text(Address),
    /// A read's list of replaced ranges, which its side record names: its
    /// entries are no cells, and each holds its row.
    Replaced(Address),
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
            _ => Err(malformed("held entry tag", tag)),
        }
    }

    fn at(self) -> Address {
        match self {
            Held::Record(at) | Held::Run(at) | Held::Side(at) | Held::Text(at) | Held::Replaced(at) => at,
        }
    }
}

impl ArenaChunks {
    fn table(&mut self, chunk: u32) -> Result<&mut CountTable, ArenaError> {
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

    /// One more count of the string or `TextRef` chunk `at` lies in, the
    /// count `drop_chunk_count` drops: a cell naming a `TextRef` there, a
    /// `TextRef` chunk naming an entry there, or an entry's caller.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for a chunk that holds neither.
    pub(crate) fn hold_text(&mut self, at: Address) -> Result<(), ArenaError> {
        let cells = self.text_meta(at.chunk()).ok_or(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: 1 })?;
        // SAFETY: the meta is reached through the arena's mutable borrow,
        // inside one native call, and no other slice of it is live.
        let bytes = unsafe { cells.slice_mut() };
        write_u32(bytes, 0, read_u32(bytes, 0) + 1);
        Ok(())
    }

    /// The meta of the string or `TextRef` chunk `chunk`, its count first.
    fn text_meta(&self, chunk: u32) -> Option<&ChunkMem<u8>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Bytes { cells, .. } | ArenaChunk::Published { cells, .. } | ArenaChunk::TextRefs { refs: NewChunk { meta: cells, .. } })) => Some(cells),
            _ => None,
        }
    }

    /// The memory and the meta of the string chunk `chunk`.
    #[cfg(test)]
    pub(super) fn strings_of(&self, chunk: u32) -> Option<(&ChunkMem<u8>, &ChunkMem<u8>)> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Bytes { mem, cells, .. })) => Some((&**mem, &**cells)),
            _ => None,
        }
    }

    /// `more` counts more of the entry at `at`, whose count byte saturated.
    ///
    /// # Errors
    ///
    /// What reaching its count refuses, and `ArenaError::Malformed` for a
    /// count that has not saturated.
    pub fn bump(&mut self, at: Address, more: u32) -> Result<(), ArenaError> {
        let byte = *self.table(at.chunk())?.count(at.word())?;
        if byte & SATURATED != SATURATED {
            return Err(malformed("unsaturated count", u32::from(byte)));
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
    /// cells name, the cells' string chunks and its side record; a parsed
    /// record, as its kind's shape lays out its cells, also its lists' runs
    /// and each record its side record's run names that no cell of it
    /// names; a side record of rows each run it names and the side record
    /// under it; any other side record the source it names and the record
    /// its sides name. A sealed chunk left with no live entry is freed, a
    /// chunk a read wrote as a built one.
    ///
    /// # Errors
    ///
    /// `ARENA_RELEASED` once released; `ArenaError::Malformed` for a count
    /// below zero, an address no entry starts at, and a record whose kind
    /// has no shape; and what reading the entries refuses.
    pub fn release(&mut self, held: Held, owned: bool) -> Result<(), ArenaError> {
        if self.released {
            return Err(ARENA_RELEASED);
        }
        self.release_one(held, owned, false, &mut Releasing::default())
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
        if self.released {
            return Err(ARENA_RELEASED);
        }
        let mut walk = Releasing::default();
        let mut refused = Ok(());
        for (held, dropped) in batch {
            let released = self.release_one(held, false, dropped, &mut walk);
            walk.stack.clear();
            walk.survivors.clear();
            if refused.is_ok() {
                refused = released;
            }
        }
        refused
    }

    fn release_one(&mut self, held: Held, owned: bool, dropped: bool, walk: &mut Releasing) -> Result<(), ArenaError> {
        if let Held::Text(at) = held {
            return self.drop_cell(at, walk);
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

    /// Drops the count of the entry at `at` its one holder holds, an entry
    /// whose items its holder releases: a parsed record's list run.
    fn retire(&mut self, at: Address) -> Result<(), ArenaError> {
        if self.drop_one(at)? {
            self.dead(at)?;
        }
        Ok(())
    }

    /// Retires each entry that starts in `span`, each holding the one count
    /// it was placed with and named by no holder: what a read placed before
    /// it was refused. A chunk left with nothing live is freed.
    ///
    /// # Errors
    ///
    /// What reaching an entry's count refuses.
    pub(super) fn retire_placed(&mut self, span: std::ops::Range<Address>) -> Result<(), ArenaError> {
        let Some(last) = span.end.0.checked_sub(1).map(Address) else { return Ok(()) };
        for chunk in span.start.chunk()..=last.chunk() {
            let from = if chunk == span.start.chunk() { span.start.word() } else { 0 };
            let to = if chunk == last.chunk() { last.word() + 1 } else { super::CHUNK_WORDS };
            for word in self.table(chunk)?.starts(from..to) {
                self.retire(Address::new(chunk, word).ok_or(malformed("entry address", word))?)?;
            }
        }
        Ok(())
    }

    fn drop_cell(&mut self, at: Address, walk: &mut Releasing) -> Result<(), ArenaError> {
        if at.chunk() == 0 {
            return Ok(());
        }
        match self.chunks.get_mut(at.chunk() as usize) {
            Some(Some(ArenaChunk::Words { .. })) => self.drop_count(Held::Record(at), walk),
            Some(Some(ArenaChunk::Bytes { .. } | ArenaChunk::Published { .. } | ArenaChunk::TextRefs { .. })) => self.drop_chunk_count(at.chunk()),
            _ => Err(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: 1 }),
        }
    }

    /// Drops one count of the string or `TextRef` chunk `chunk`, whose meta
    /// keeps one count for the chunk. A chunk left with none is freed
    /// (`seal_check`).
    fn drop_chunk_count(&mut self, chunk: u32) -> Result<(), ArenaError> {
        let cells = self.text_meta(chunk).ok_or(ArenaError::OutOfBounds { chunk, word: 0, len: 1 })?;
        // SAFETY: as `CountTable::bytes`.
        let bytes = unsafe { cells.slice_mut() };
        let count = read_u32(bytes, 0);
        if count == 0 {
            return Err(malformed("released chunk count", chunk));
        }
        write_u32(bytes, 0, count - 1);
        if count > 1 {
            return Ok(());
        }
        self.seal_check(chunk)
    }

    /// The string chunks the `TextRef`s written into chunk `chunk` name,
    /// each once, walked from its first `TextRef` to its written mark.
    fn named_strings(&self, chunk: u32) -> Result<Vec<u32>, ArenaError> {
        let words = ArenaRead::text_ref_chunk(self, chunk).ok_or(ArenaError::OutOfBounds { chunk, word: 0, len: 1 })?;
        let mut named = Vec::new();
        let mut at = 0;
        while let Some(rest) = words.get(at..).filter(|rest| !rest.is_empty()) {
            let text = super::TextRef::read(rest)?;
            let strings = text.entry().chunk();
            if !named.contains(&strings) {
                named.push(strings);
            }
            at += text.words() as usize;
        }
        Ok(named)
    }

    /// Gives back the count each item of the run at `at` holds, the run
    /// itself kept: a run about to be written over.
    ///
    /// # Errors
    ///
    /// As `release`.
    pub fn release_items(&mut self, at: Address) -> Result<(), ArenaError> {
        if self.released {
            return Err(ARENA_RELEASED);
        }
        let mut walk = Releasing::default();
        self.drop_items(at, &mut walk)?;
        self.release_dead(&mut walk)
    }

    /// Gives back the count each entry at `held` holds, as a run's items
    /// give theirs back (`drop_items`): entries no run holds, a list's cells
    /// and a side's entries a write refused before it placed them.
    ///
    /// # Errors
    ///
    /// As `release`.
    pub(crate) fn release_cells(&mut self, held: impl IntoIterator<Item = Address>) -> Result<(), ArenaError> {
        if self.released {
            return Err(ARENA_RELEASED);
        }
        let mut walk = Releasing::default();
        held.into_iter().try_for_each(|at| self.drop_cell(at, &mut walk))?;
        self.release_dead(&mut walk)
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
        if self.released {
            return Err(ARENA_RELEASED);
        }
        let shape: RecordShape = (self.shape)(kind).ok_or(malformed("released record kind", u32::from(kind.0)))?;
        let mut cells = Vec::with_capacity(shape.cells.len());
        cells_in(self, words, shape, Lists::Runs, |cell, _, word| {
            cells.push((cell.run, word));
            Ok(())
        })?;
        let mut walk = Releasing::default();
        self.drop_record_cells(super::borrowed::side_in(words), &cells, &mut walk)?;
        self.release_dead(&mut walk)
    }

    /// Releases what each entry on the release stack, whose count reached
    /// zero, holds, until none is left.
    fn release_dead(&mut self, walk: &mut Releasing) -> Result<(), ArenaError> {
        loop {
            while let Some(dead) = walk.stack.pop() {
                self.release_held(dead, walk)?;
            }
            let Some(at) = walk.survivors.pop() else { return Ok(()) };
            self.detach_capture(at, walk)?;
        }
    }

    /// A comment placed explicitly keeps its record identity. Once its parent
    /// and the read's own trivia rows have dropped their counts, a surviving
    /// capture can keep just its spelling at the same address.
    fn detach_capture(&mut self, at: Address, walk: &mut Releasing) -> Result<(), ArenaError> {
        use crate::record::HEADER_WORDS;
        if !self.read_entry(at) {
            return Ok(());
        }
        let side = super::side_of(self, at)?;
        let facts = SideFacts::read(self, side)?;
        if !facts.node.is_some_and(|node| node.extra) || !facts.parent.is_some_and(|parent| self.released(parent) || self.freed(parent.chunk())) {
            return Ok(());
        }
        let kind = self.header_kind(at)?;
        let Some((text, changed)) = super::write::side_capture(self, kind, at)? else { return Ok(()) };
        if let Some(run) = facts.run {
            for entry in run.in_place(self)? {
                if matches!(entry?, RunEntry::Record { .. }) {
                    return Ok(());
                }
            }
        }
        let held = self.placed_text_ref(text.kind(), text)?;
        let replaced = CellWord::of(held, changed).and_then(|cell| {
            self.words_mut(at, HEADER_WORDS + 1)?.copy_from_slice(&[super::header(kind, 0), 0, cell.0]);
            Ok(())
        });
        replaced.inspect_err(|_| {
            let _first_refusal_answered = self.drop_chunk_count(held.chunk());
        })?;
        self.drop_count(Held::Side(side), walk)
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
                    (kind, 0) if self.read_record(at) => self.release_parsed(at, kind, walk)?,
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
                    if let Some(written) = side.spans_and_starts.filter(|&at| at != Address::NONE) {
                        self.drop_count(Held::Side(written), walk)?;
                    }
                    for &chunk in &side.text_refs {
                        self.drop_chunk_count(chunk)?;
                    }
                    if let Some(sides) = side.sides {
                        self.drop_cell(Address(sides.tree.0), walk)?;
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
            self.seal_check(at.chunk())?;
        }
        Ok(())
    }

    fn release_record(&mut self, at: Address, kind: KindId, walk: &mut Releasing) -> Result<(), ArenaError> {
        let shape: RecordShape = (self.shape)(kind).ok_or(malformed("released record kind", u32::from(kind.0)))?;
        let mut cells = std::mem::take(&mut walk.cells);
        cells.clear();
        record_cells(self, at, shape, Lists::Runs, |cell, _, word| {
            cells.push((cell.run, word));
            Ok(())
        })?;
        let side = super::borrowed::side_of(self, at)?;
        let dropped = self.drop_record_cells(side, &cells, walk);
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

    fn release_parsed(&mut self, at: Address, kind: KindId, walk: &mut Releasing) -> Result<(), ArenaError> {
        let (mut named, mut runs) = (Vec::new(), Vec::new());
        if let Some(shape) = (self.shape)(kind) {
            parsed_cell_walk(self, at, shape, |walked| {
                match walked {
                    ParsedCell::Run(run) => runs.push(run),
                    ParsedCell::Cell(_, _, Cell::Child { at, .. }) => named.push(at),
                    ParsedCell::Cell(..) => {}
                }
                Ok(())
            })?;
        }
        named.sort_unstable();
        let side = super::borrowed::side_of(self, at)?;
        let run = SideFacts::read(self, side)?.run;
        let unnamed: Vec<Address> = match run {
            Some(run) => run.in_place(self)?.filter_map(|entry| match entry {
                Ok(RunEntry::Record { at, .. }) if named.binary_search(&at).is_ok() => None,
                Ok(RunEntry::Record { at, .. }) => Some(Ok(at)),
                Ok(RunEntry::Row { .. }) => None,
                Err(refused) => Some(Err(refused)),
            }).collect::<Result<_, _>>()?,
            None => Vec::new(),
        };
        for run in runs {
            self.retire(run)?;
        }
        for child in named.into_iter().chain(unnamed) {
            if self.drop_one(child)? {
                self.dies(Held::Record(child), walk)?;
            } else {
                walk.survivors.push(child);
            }
        }
        if side != Address::NONE {
            self.drop_count(Held::Side(side), walk)?;
        }
        Ok(())
    }

    /// Frees chunk `chunk` when it is sealed and holds nothing live.
    pub(super) fn seal_check(&mut self, chunk: u32) -> Result<(), ArenaError> {
        if self.open.contains(&Some(chunk)) {
            return Ok(());
        }
        let (dead, text_refs) = match self.chunks.get_mut(chunk as usize) {
            Some(Some(ArenaChunk::Words { counts, .. })) => (counts.live() == 0, false),
            Some(Some(ArenaChunk::Bytes { cells, .. } | ArenaChunk::Published { cells, .. })) => {
                // SAFETY: as `CountTable::bytes`.
                (read_u32(unsafe { cells.slice() }, 0) == 0, false)
            }
            Some(Some(ArenaChunk::TextRefs { refs })) => {
                // SAFETY: as `CountTable::bytes`.
                (read_u32(unsafe { refs.meta.slice() }, 0) == 0, true)
            }
            _ => (false, false),
        };
        if !dead {
            return Ok(());
        }
        let named = if text_refs { self.named_strings(chunk)? } else { Vec::new() };
        self.drop_chunk(chunk);
        if self.sources.is_some_and(|(open, _)| open == chunk) {
            self.sources = None;
        }
        if self.reads.is_some_and(|(open, _)| open == chunk) {
            self.reads = None;
        }
        if self.text_refs.as_ref().is_some_and(|(open, _)| *open == chunk) {
            self.text_refs = None;
        }
        self.forget_pool(chunk);
        self.overflow.retain(|&at, _| Address(at).chunk() != chunk);
        self.free.push_back(chunk);
        self.freed.push(chunk);
        named.into_iter().try_for_each(|strings| self.drop_chunk_count(strings))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::cell::header;
    use crate::arena::{CellShape, ChunkMem};

    const PAIR: KindId = KindId(5);
    const LEAF: KindId = KindId(6);

    fn shape(kind: KindId) -> Option<RecordShape> {
        const CELLS: &[CellShape] = &[
            CellShape { word: 2, run: false, key: "_child", ..CellShape::BARE },
            CellShape { word: 3, run: true, key: "_items", ..CellShape::BARE },
        ];
        match kind {
            PAIR => Some(RecordShape { words: 4, cells: CELLS, ..RecordShape::BARE }),
            LEAF => Some(RecordShape { words: 2, cells: &[], ..RecordShape::BARE }),
            _ => None,
        }
    }

    /// A built arena JavaScript's builders would write: entries placed in
    /// order in one open words chunk, each with its count.
    struct Builder {
        arena: ArenaChunks,
        chunk: u32,
        mem: Arc<ChunkMem<u32>>,
        used: u32,
        ranked: usize,
    }

    impl Builder {
        fn new() -> Self {
            let mut arena = ArenaChunks::new(shape);
            let made = arena.alloc_words(1024).expect("a chunk");
            Self { arena, chunk: made.chunk, mem: made.mem, used: 0, ranked: 0 }
        }

        fn place(&mut self, words: &[u32], count: u8) -> Address {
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

        fn leaf(&mut self) -> Address {
            self.place(&[header(LEAF, 0), 0], OWNED | 1)
        }

        fn pair(&mut self, child: Address, list: Address) -> Address {
            for held in [child, list] {
                if held != Address::NONE && self.arena.chunk(held.chunk()).is_some() && list != held {
                    self.arena.adopt(held).expect("held");
                }
            }
            let list = if list == Address::NONE { 0 } else { list.0 << 2 };
            self.place(&[header(PAIR, 0), 0, child.0 << 2, list], OWNED | 1)
        }

        fn run(&mut self, items: &[Address]) -> Address {
            for &item in items {
                self.arena.adopt(item).expect("held");
            }
            let mut words = vec![u32::try_from(items.len()).expect("a length")];
            words.extend(items.iter().map(|item| item.0 << 2));
            self.place(&words, 1)
        }

        fn release(&mut self, at: Address, owned: bool) -> Result<(), ArenaError> {
            self.arena.release(Held::Record(at), owned)
        }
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
        let read = ParsedWriter::new(&mut built.arena).push(&[header(LEAF, 0), 0]).expect("a read's record");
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
        let child = reads.push(&[header(LEAF, 0), 0]).expect("a read's record");
        let parsed = reads.push(&[header(PAIR, 0), 0, child.0 << 2, 0]).expect("a read's record");
        built.release(parsed, false).expect("released");
        assert!(built.arena.take_freed().contains(&parsed.chunk()), "the record, the child its cell names, and with them the chunk");
    }

    #[test]
    fn a_released_record_drops_what_its_sides_name_as_a_cell_naming_it_does() {
        use crate::arena::side::RowFields;
        let mut built = Builder::new();
        let side = built.leaf();
        built.arena.adopt(side).expect("the side holds it");
        let text = crate::arena::BuiltWriter::new(&mut built.arena).text_ref(LEAF, "// a").expect("a leaf's TextRef");
        let read = crate::arena::RecordSpace::push(&mut crate::arena::ParsedWriter::new(&mut built.arena), &[header(LEAF, 0), 0]).expect("a read's record");
        built.arena.adopt(read).expect("the side holds it");
        let row = built.place(&[3, side.0 << 2, text.0 << 2, read.0 << 2], 1);
        let rows = RowFields { leading: Some(ListCell::word(row).expect("a cell")), ..RowFields::default() };
        let rows = built.place(&rows.words().expect("its words"), 1);
        let root = built.place(&[header(LEAF, 0), rows.0], OWNED | 1);
        built.release(root, true).expect("released");
        assert!(built.arena.released(root) && built.arena.released(side), "a record a side names");
        assert_eq!(built.arena.text_count(text.chunk()), None, "a leaf a side names gives back its count of its TextRef chunk, which frees");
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
        ParsedWriter::new(&mut built.arena).alloc(6).expect("a read's record");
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

    /// A read of `text` that writes `refs` one-byte `TextRefs` of its source
    /// and leaves its own side record one holder's count: its source's
    /// entry, its own side record and its `TextRefs`.
    fn read_with_text_refs(arena: &mut ArenaChunks, text: &str, refs: u32) -> (Address, Address, Vec<Address>) {
        use crate::arena::ParsedWriter;
        let source = arena.read_source(text).expect("a source");
        let mut writer = ParsedWriter::new(arena);
        let read = writer.open_read(source, true).expect("its side record");
        let len = u32::try_from(text.len()).expect("a length");
        let written = (0..refs).map(|n| writer.text_ref(&slice(source, n % len)).expect("a TextRef")).collect();
        writer.chunks_mut().hold(read).expect("a holder of the read");
        writer.finish(source, None).expect("the read's end");
        (source, read, written)
    }

    #[test]
    fn only_text_refs_of_the_same_read_share_a_chunk() {
        use crate::arena::ChunkKind;
        let mut arena = ArenaChunks::new(shape);
        let (source, read, one) = read_with_text_refs(&mut arena, "alpha", 2);
        let (beta, _, two) = read_with_text_refs(&mut arena, "beta", 1);
        assert_eq!(one[1].chunk(), one[0].chunk());
        assert_eq!(one[1].word(), one[0].word() + 3, "a slice takes three words");
        assert_eq!(arena.text_refs_len(Some(one[0].chunk())), Some(8), "a tiny private read does not reserve a builder chunk");
        assert_ne!(one[0].chunk(), two[0].chunk());
        assert_ne!(source.chunk(), beta.chunk());
        assert_eq!(two[0].word(), 0);
        assert_eq!(arena.text_ref_at(two[0]), Ok(slice(beta, 0)));
        assert_eq!(arena.text_ref_at(one[1]), Ok(slice(source, 1)));
        let kinds = [0, one[0].chunk(), source.chunk(), read.chunk()].map(|n| arena.chunk_kind(n));
        assert_eq!(kinds, [Some(ChunkKind::Units), Some(ChunkKind::TextRefs), Some(ChunkKind::Strings), Some(ChunkKind::Words)]);
    }

    #[test]
    fn a_full_text_ref_chunk_gives_way_to_a_new_one() {
        let mut arena = ArenaChunks::new(shape);
        let fill = crate::arena::FIRST_CHUNK_WORDS / 3 + 1;
        let source = "a".repeat(crate::arena::FIRST_CHUNK_WORDS as usize * 2);
        let (_, read, written) = read_with_text_refs(&mut arena, &source, fill);
        let (first, last) = (written[0].chunk(), written[written.len() - 1].chunk());
        assert_ne!(first, last, "the slice past the first chunk's room takes the next");
        assert_eq!(written[written.len() - 1].word(), 0);
        arena.release(Held::Side(read), false).expect("the read's release");
        let freed = arena.take_freed();
        assert!(freed.contains(&first) && freed.contains(&last), "the read counted both: {freed:?}");
    }

    #[test]
    fn a_whole_spelling_kept_beside_a_read_does_not_keep_its_source_alive() {
        let mut arena = ArenaChunks::new(shape);
        let long = "v".repeat(crate::arena::STRING_CHUNK_BYTES as usize * 4);
        for _ in 0..3 {
            let (source, read, placed) = read_with_text_refs(&mut arena, &long, 2);
            let survivor = arena.built_text_ref(LEAF, "v").expect("an independent spelling");
            arena.release(Held::Side(read), false).expect("the read's release");
            assert!(arena.freed(source.chunk()), "the old source must be gone before releasing the survivor");
            assert!(arena.freed(placed[0].chunk()));
            assert_eq!(arena.resolve_text(survivor), Ok(b"v".as_slice()));
            arena.release(Held::Text(survivor), false).expect("the last placement");
            assert!(arena.freed(survivor.chunk()));
        }
    }

    #[test]
    fn a_freed_text_ref_chunk_drops_one_count_of_each_string_chunk_its_text_refs_name() {
        use crate::arena::text_ref::{TextRef, MOST_SLICE_BYTES};
        use crate::arena::ParsedWriter;
        let mut arena = ArenaChunks::new(shape);
        let long = "a".repeat(MOST_SLICE_BYTES as usize + 8);
        let source = arena.intern(&long).expect("a source");
        let short = arena.intern("alpha").expect("another text, its count its caller's");
        let mut writer = ParsedWriter::new(&mut arena);
        let read = writer.open_read(source, true).expect("its side record");
        let refs = [
            TextRef::Whole { kind: LEAF, entry: short },
            TextRef::Slice { kind: LEAF, entry: short, offset: 1, len: 2 },
            TextRef::Slice { kind: LEAF, entry: short, offset: 5, len: 0 },
            TextRef::Slice { kind: LEAF, entry: source, offset: 3, len: MOST_SLICE_BYTES + 1 },
            TextRef::Whole { kind: LEAF, entry: source },
        ];
        let written: Vec<Address> = refs.iter().map(|text| writer.text_ref(text).expect("a TextRef")).collect();
        writer.chunks_mut().hold(read).expect("a holder of the read");
        writer.finish(source, None).expect("the read's end");
        assert!(written.iter().all(|at| at.chunk() == written[0].chunk()), "one TextRef chunk");
        assert_eq!(arena.text_ref_at(written[3]), Ok(refs[3]), "an extended slice");
        arena.release(Held::Side(read), false).expect("the read's release");
        assert!(arena.freed(written[0].chunk()) && arena.freed(source.chunk()), "the walk drops the long text's one count");
        assert!(!arena.freed(short.chunk()), "and one count of the short text's chunk, though three TextRefs name it");
        arena.release(Held::Text(short), false).expect("the short text's caller's count");
        assert!(arena.freed(short.chunk()));
        assert_ne!(arena.intern("alpha"), Ok(short), "the pool dropped the entry with its chunk");
    }

    #[test]
    fn an_extra_keeps_its_address_and_releases_its_read_when_its_parent_dies() {
        use crate::arena::side::NodeFacts;
        use crate::arena::{set_side_of, ParsedWriter, RecordSpace, TextRef};
        use crate::slot::ChangedEdges;
        use crate::types::Span;
        const COMMENT: KindId = KindId(10);
        const CONTENT: &[CellShape] = &[CellShape { word: 2, key: "_content", ..CellShape::BARE }];
        let mut arena = ArenaChunks::new(|kind| match kind {
            COMMENT => Some(RecordShape { words: 3, cells: CONTENT, ..RecordShape::BARE }),
            _ => shape(kind),
        });
        let source = arena.read_source("/*λ*/").expect("input");
        let mut writer = ParsedWriter::new(&mut arena);
        let read = writer.open_read(source, true).expect("read");
        let root = writer.push(&[header(LEAF, 0), 0]).expect("root");
        let text = writer.read_text_ref(LEAF, Span { start: 2, end: 4 }).expect("content");
        let cell = CellWord::of(text, ChangedEdges::default()).expect("cell");
        let side = SideRecord {
            read: Some(read),
            parent: Some(root),
            node: Some(NodeFacts { kind: COMMENT, field: None, alias: None, named: true, extra: true, missing: false, holds_error: false, abuts_next: false }),
            ..SideRecord::default()
        }.write_in(&mut writer).expect("comment side");
        writer.names_read();
        let comment = writer.push(&[header(COMMENT, 0), side.0, cell.0]).expect("comment");
        let parent = SideRecord { read: Some(read), run: vec![RunEntry::Record { at: comment }], ..SideRecord::default() }
            .write_in(&mut writer).expect("parent side");
        writer.names_read();
        set_side_of(&mut writer, root, parent).expect("attach extra");
        writer.finish(source, Some(root)).expect("finish");
        arena.hold(comment).expect("external holder");
        assert!(arena.read_entry(comment));
        arena.release(Held::Record(root), true).expect("release parent");
        assert!(arena.freed(source.chunk()) && arena.freed(text.chunk()));
        assert!(!arena.read_record(comment) && !arena.released(comment));
        let (held, _) = crate::arena::write::capture_text(&arena, COMMENT, comment).expect("cell").expect("spelling");
        assert!(matches!(held, TextRef::Whole { kind: LEAF, .. }));
        assert_eq!(arena.text_of(held), Ok("λ".as_bytes()));
        arena.release(Held::Record(comment), false).expect("release comment");
        assert!(arena.freed(held.entry().chunk()));
    }

    #[test]
    fn a_text_ref_chunk_frees_when_its_last_holder_is_released_and_then_its_entries_chunks() {
        let mut arena = ArenaChunks::new(shape);
        let (source, read, written) = read_with_text_refs(&mut arena, "alpha", 1);
        assert!(!arena.freed(written[0].chunk()) && !arena.freed(source.chunk()));
        arena.release(Held::Side(read), false).expect("the read's release");
        assert!(arena.freed(written[0].chunk()), "no read or build counts the TextRef chunk");
        assert!(arena.freed(source.chunk()), "neither the read nor the TextRef chunk holds the source's chunk");
    }

    #[test]
    fn a_stale_text_ref_address_is_refused_once_a_new_chunk_takes_its_freed_chunk_s_number() {
        use crate::arena::MAX_BUILT_CHUNKS;
        let mut arena = ArenaChunks::new(shape);
        let (_, read, written) = read_with_text_refs(&mut arena, "alpha", 1);
        let stale = written[0];
        arena.release(Held::Side(read), false).expect("the read's release");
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
    fn two_reads_of_equal_bytes_retire_their_backing_independently() {
        use crate::arena::STRING_CHUNK_BYTES;
        let mut arena = ArenaChunks::new(shape);
        let long = "a".repeat(STRING_CHUNK_BYTES as usize + 4);
        let (source, first, written) = read_with_text_refs(&mut arena, &long, 1);
        let (other, second, next) = read_with_text_refs(&mut arena, &long, 1);
        assert_ne!(source, other);
        arena.release(Held::Side(first), false).expect("the first read's release");
        assert!(arena.freed(written[0].chunk()) && arena.freed(source.chunk()));
        assert!(arena.text_ref_at(written[0]).is_err());
        assert_eq!(arena.resolve_text(next[0]), Ok(b"a".as_slice()));
        arena.release(Held::Side(second), false).expect("the second read's release");
        assert!(arena.freed(next[0].chunk()) && arena.freed(other.chunk()));
    }

    #[test]
    fn a_built_cell_holding_a_read_s_root_keeps_its_text_ref_chunk_after_the_root_s_release() {
        use crate::arena::{BuiltWriter, ParsedWriter, RecordSpace, SideRecord};
        let mut arena = ArenaChunks::new(shape);
        let source = arena.intern("alpha").expect("a source");
        let mut writer = ParsedWriter::new(&mut arena);
        let read = writer.open_read(source, true).expect("its side record");
        let written = writer.text_ref(&slice(source, 0)).expect("a TextRef");
        let side = SideRecord { read: Some(read), ..SideRecord::default() }.write_in(&mut writer).expect("the root's side record");
        writer.names_read();
        let root = writer.push(&[header(LEAF, 0), side.0]).expect("the root's record");
        writer.finish(source, Some(root)).expect("the read's end");
        assert!(BuiltWriter::new(&mut arena).hold_read(root).expect("a held read"), "a built cell holds the root");
        arena.release(Held::Record(root), true).expect("the root's handle");
        assert!(!arena.freed(written.chunk()), "the built cell retains the root, whose side record counts its read");
        arena.release(Held::Record(root), false).expect("the built cell's release");
        assert!(arena.freed(written.chunk()) && arena.freed(source.chunk()), "the read was the only one counting the chunk");
    }

    #[test]
    fn an_abandoned_read_gives_back_its_text_ref_chunk_counts() {
        use crate::arena::ParsedWriter;
        let mut arena = ArenaChunks::new(shape);
        let source = arena.intern("alpha").expect("a source");
        let mut writer = ParsedWriter::new(&mut arena);
        writer.open_read(source, true).expect("its side record");
        let written = writer.text_ref(&slice(source, 0)).expect("a TextRef");
        writer.abandon(source).expect("abandoned");
        assert!(arena.freed(written.chunk()) && arena.freed(source.chunk()));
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
        let read = writer.open_read(source, true).expect("its side record");
        let written = writer.text_ref(&slice(source, 0)).expect("a TextRef");
        let (_, used) = writer.chunks_mut().reads.expect("the read's open records chunk");
        writer.alloc(CHUNK_WORDS - used).expect("the rest of the read's records chunk");
        writer.chunks_mut().chunks.resize_with(MAX_BUILT_CHUNKS as usize, || None);
        assert_eq!(writer.finish(source, None), Err(ArenaError::Full), "no chunk number is left for the read's end");
        assert!(arena.freed(read.chunk()) && arena.freed(written.chunk()) && arena.freed(source.chunk()), "the read's records, its TextRef chunk and its source are given back");
    }

    #[test]
    fn a_chunk_number_past_the_limit_is_refused() {
        use crate::arena::{ParsedWriter, MAX_BUILT_CHUNKS};
        let mut arena = ArenaChunks::new(shape);
        let source = arena.intern("alpha").expect("a source");
        let mut writer = ParsedWriter::new(&mut arena);
        assert_eq!(writer.text_ref(&slice(source, 0)), Err(ArenaError::Unwritable("a TextRef no read counts")), "no read is open");
        writer.open_read(source, true).expect("its side record");
        writer.chunks_mut().chunks.resize_with(MAX_BUILT_CHUNKS as usize, || None);
        assert_eq!(writer.text_ref(&slice(source, 0)), Err(ArenaError::Full), "no chunk number is left for a TextRef chunk");
    }
}
