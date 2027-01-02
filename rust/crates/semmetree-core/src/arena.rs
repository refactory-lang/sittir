//! Arena storage for records: chunks of `u32` words, and a string table of
//! UTF-8 bytes in chunks. Every chunk is native memory, zeroed when it is
//! allocated, at one length for its life, and never moved, so JavaScript
//! reads a chunk in place through an external array buffer (`memory`).
//!
//! [`cell`] encodes and decodes one slot's cell and [`side`] a record's side
//! record. The record writer (`write_record`) writes a native node's
//! records, children before parents. A built record's trivia is outside the arena, in the
//! engine's store of sides (`trivia_store`), and what a render's
//! prepare fills is in its overlay (`Prepared`). An engine's built records
//! are in its `ArenaChunks`, which JavaScript's builders write.
//!
//! An arena only appends records: no record is freed or moved, so an address
//! names one record for as long as the arena lives, and nothing in a
//! written record changes.

mod admit;
mod batch_routes;
mod borrowed;
mod built;
pub mod count;
#[cfg(test)]
mod built_image;
mod built_write;
#[cfg_attr(not(feature = "napi-bindings"), allow(dead_code, reason = "only the addon copies what builders placed"))]
mod copy;
#[cfg(test)]
mod growth;
pub mod cell;
pub mod hydrate;
pub mod memory;
mod parsed;
mod prep;
mod prepared;
mod publish;
pub mod replacement;
#[cfg(test)]
mod read_copies;
pub mod run_nodes;
mod view;
pub mod side;
#[cfg(test)]
mod side_next;
pub mod site;
pub mod source;
pub mod standing;
pub mod text_ref;
mod small;
mod write;

use std::collections::HashMap;
use std::fmt;

use crate::types::KindId;

pub(crate) use batch_routes::RouteWriter;
pub use admit::{admit, BodySlot, CellShape, EdgePart, RecordCells, RecordShape};
pub use borrowed::{ArenaRead, BorrowedArena};
pub(crate) use borrowed::{header_side_mask, header_side_words, kind_of, record_words, rewrite_layout, set_side_of, side_of};
pub use built::{render_entry_at, render_record_entry, RecordRoot};
pub(crate) use built::{named_root, render_named_at};
pub use built_write::{BuiltWriter, ParsedWriter};
#[cfg(feature = "napi-bindings")]
pub(crate) use copy::Tail;
pub use cell::{flag, header, header_of, kind_field, text_span, Cell, CellWord, ListCell};
pub use hydrate::{hydrate_error, hydrate_whole, hydrate_wrapped, parsed_side, span_of as hydrated_span, Draft, HydrateError, HydrateInto, HydrateNode, HydrateSlot, Hydrated, Hydration, HydrationRoom, Placed};
pub use memory::{BufferId, Calls, CallsAt, ChunkMem, ChunkUnit, Mem, MemAt, Pinned, SpareMem};
pub use parsed::{aligned_kids, runs_agree, AlignedKids, BackerParity, RecordGrammar};
pub use prep::{own_seat, prepare_root, seat_through, view_kind_in, CellAt, LayoutAt, PrepareRecord, RecordAt, RecordPrep, SettingAt, SettingOf, SlotAt};
pub use publish::{Parts, Unchanged};
pub use prepared::{PrepPlace, Prepared, PreparedNode, PreparedSlot};
pub use view::{built_leaf_place, checked_record, held_changed, leaf_place, opaque_text, place_of, record_of, source_root, ParsedNode, RecordCtx, RecordItems, RecordLayout, RecordSlot, RecordView, VerbatimRecord};
pub use write::{LayoutField, Link, Linked, RecordSink, WriteCell, captured_cell, coordinate_cell, leaf_cell, opaque_token, write_list, write_record, write_slot};
pub use run_nodes::{slot_into, slots_into, NamedBytes, NodeSite, RunNodes, RunTable, SlotHit, SlotNode, SIDES_KEPT};
#[cfg(any(test, feature = "read-counts"))]
pub use run_nodes::slot_values_into;
pub use text_ref::TextRef;
pub(crate) use side::reads_in_one_text;
pub use side::{leaf_bytes, read_positions, read_source, record_bytes, read_spans, stands_as_read, Bytes, Holder, Known, TextPlace, RowFields, SideRecord, SideSlot};

/// A native node type's view over its records: a struct's is its
/// `…Record<'a>`, a choice's an enum over its variants' views, chosen by the
/// cell's kind. A cell's accessor names a child's view through the child's
/// native type, `<T as HasRecord>::Record<'a>`.
pub trait HasRecord {
    type Record<'a>
    where
        Self: 'a;
}

/// A boxed node's view is its node's.
impl<N: HasRecord + ?Sized> HasRecord for Box<N> {
    type Record<'a>
        = N::Record<'a>
    where
        Self: 'a;
}

impl<T> HasRecord for crate::verbatim::VerbatimNode<T> {
    type Record<'a>
        = VerbatimRecord<'a, T>
    where
        Self: 'a;
}

/// The entry of `entries` for the slot at `word`, by each entry's own word,
/// added from `new` when none is.
fn entry_by_word<S>(entries: &mut Vec<S>, word: u32, word_of: impl Fn(&S) -> u32, new: impl FnOnce() -> S) -> &mut S {
    let at = entries.iter().position(|entry| word_of(entry) == word).unwrap_or_else(|| {
        entries.push(new());
        entries.len() - 1
    });
    &mut entries[at]
}

/// The version of the words that native code and JavaScript both write in an
/// arena's chunks: records, runs, side records, `TextRef`s, backing entries
/// and what a chunk's metadata counts. It rises with each change of what one
/// of them means, here and in `record-cell.ts`, whose engine starts on no
/// other version.
pub const CODEC_VERSION: u32 = 18;

/// The bits of a packed address or string offset below its chunk.
pub const CHUNK_SHIFT: u32 = 14;
/// The words a shared chunk holds at most, and the bound on a word's index
/// within a packed address.
pub const CHUNK_WORDS: u32 = 1 << CHUNK_SHIFT;
/// The chunks an arena holds at most: the bound a packed address leaves.
pub const MAX_CHUNKS: u32 = 1 << (32 - CHUNK_SHIFT);
/// The words of an arena's first chunk; each later shared chunk doubles it,
/// up to `CHUNK_WORDS`.
pub const FIRST_CHUNK_WORDS: u32 = 1 << 10;
/// The words at and past which a built run takes a chunk sized to it, so a
/// superseded run frees its chunk whatever else lives on. A read's runs stay
/// in its read chunks.
pub const LONG_RUN_WORDS: u32 = 1 << 8;
/// The bytes a shared string chunk holds at most; a longer string gets its
/// own.
pub const STRING_CHUNK_BYTES: u32 = 1 << CHUNK_SHIFT;
/// The bytes of an arena's first string chunk; each later shared one
/// doubles it, up to `STRING_CHUNK_BYTES`.
const FIRST_STRING_BYTES: u32 = 1 << 10;
/// The elements one chunk holds at most, a part's own chunk included.
const MOST_CHUNK_UNITS: u32 = 1 << 28;

/// A record's or run's place in an arena: its chunk and its first word,
/// packed as `chunk << CHUNK_SHIFT | word`. Address 0 is no record.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Address(pub u32);

impl Address {
    pub const NONE: Address = Address(0);

    /// This address, which names a record: every address but 0.
    ///
    /// # Errors
    ///
    /// `ArenaError::Malformed` for address 0.
    pub fn record(self) -> Result<Address, ArenaError> {
        if self == Address::NONE {
            return Err(ArenaError::Malformed { what: "record address", word: 0 });
        }
        Ok(self)
    }

    #[must_use]
    pub fn new(chunk: u32, word: u32) -> Option<Address> {
        (chunk < MAX_CHUNKS && word < CHUNK_WORDS).then_some(Address(chunk << CHUNK_SHIFT | word))
    }

    #[must_use]
    pub fn chunk(self) -> u32 {
        self.0 >> CHUNK_SHIFT
    }

    #[must_use]
    pub fn word(self) -> u32 {
        self.0 & (CHUNK_WORDS - 1)
    }

    /// The address `n` words past this one, in the same chunk.
    #[must_use]
    pub fn offset(self, n: u32) -> Option<Address> {
        Address::new(self.chunk(), self.word().checked_add(n)?)
    }
}

/// What a chunk number names while it is handed out: each hand-out of a
/// number, a fresh one or one that came back, takes the arena's next, so an
/// address in a chunk whose number came back names a new allocation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct AllocationIdentity(pub u32);

/// A read as the one who holds it names it: the address of its own side
/// record, its directory, and the allocation identity of the chunk that
/// holds it. A name never gives it; the caller supplies it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct ReadIdentity {
    pub at: Address,
    pub allocation: AllocationIdentity,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ArenaError {
    /// The arena holds `MAX_CHUNKS` chunks already, or a chunk was asked
    /// for at more elements than one holds.
    Full,
    /// Words `[word, word + len)` of `chunk` are not all written.
    OutOfBounds { chunk: u32, word: u32, len: u32 },
    /// A word no writer writes there: `what` names the field, `word` holds it.
    Malformed { what: &'static str, word: u32 },
    /// A node's layout names a list slot, by its wire key, that has no
    /// stamped cell in the node's record.
    UnknownSlot(Box<str>),
    /// A value no record holds: `what` names it.
    Unwritable(&'static str),
    /// A record of kind `kind` read where a value of the choice `owner` is
    /// read, which decodes no node of that kind; `name` is the grammar's name
    /// for the kind, where the reader knows it.
    UnknownKind { kind: crate::types::KindId, name: Option<&'static str>, owner: &'static str },
    /// A read at `at`, whose chunk was freed once every entry in it was
    /// released.
    Released(Address),
    /// A required slot, by its wire key, that holds nothing.
    MissingField(&'static str),
    /// A `repeat1` slot of `owner`, by its wire key, whose list holds no
    /// item.
    EmptyList { owner: &'static str, key: &'static str },
    /// A list slot holding a leaf at `item`, past the leaf items a list slot
    /// names (`NodeId::SITE_ITEMS`).
    LeafItemPastNames { item: u32 },
}

/// A record entry whose arena, or the store that holds its sides, is gone.
pub const ARENA_RELEASED: ArenaError = ArenaError::Unwritable("the arena that built a side's record was released");

impl fmt::Display for ArenaError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ArenaError::Full => write!(f, "the arena has no chunk number left to give, or a chunk past {MOST_CHUNK_UNITS} elements was asked for"),
            ArenaError::OutOfBounds { chunk, word, len } => {
                write!(f, "words {word}..{} of chunk {chunk} are past what the arena wrote", u64::from(*word) + u64::from(*len))
            }
            ArenaError::Malformed { what, word } => write!(f, "{what} {word} is not one a record writer writes"),
            ArenaError::UnknownSlot(key) => write!(f, "the layout names slot `{key}`, which has no stamped cell in its record"),
            ArenaError::Unwritable(what) => write!(f, "a record writer does not write {what}"),
            ArenaError::UnknownKind { kind, name, owner } => f.write_str(&crate::boundary::unknown_kind_named(*kind, *name, owner)),
            ArenaError::Released(at) => write!(f, "the node at {} was released: the chunk its record was in is freed", at.0),
            ArenaError::MissingField(key) => write!(f, "Missing field `{key}`"),
            ArenaError::EmptyList { owner, key } => write!(f, "{} on {owner}.{key}", crate::non_empty::EmptyList),
            ArenaError::LeafItemPastNames { item } => write!(
                f,
                "a list slot holds a leaf at item {item}, past the {} leaf items a list slot holds in arena storage, whose node names give an item {} bits; object storage holds the list",
                crate::types::NodeId::SITE_ITEMS,
                crate::types::NodeId::ITEM_BITS
            ),
        }
    }
}

impl std::error::Error for ArenaError {}

/// A chunk of an arena native code writes, and the elements written of it.
#[derive(Debug)]
struct Chunk<T: ChunkUnit> {
    mem: Mem<T>,
    written: u32,
}

impl<T: ChunkUnit> Chunk<T> {
    fn with_limit(limit: u32) -> Self {
        Self { mem: Mem::zeroed(limit as usize), written: 0 }
    }

    #[allow(clippy::cast_possible_truncation, reason = "a chunk holds at most MOST_CHUNK_UNITS elements")]
    fn limit(&self) -> u32 {
        self.mem.len() as u32
    }

    fn room(&self) -> u32 {
        self.limit() - self.written
    }

    fn written(&self) -> &[T] {
        // SAFETY: the arena's shared borrow is held for the slice's life,
        // and a native call runs no JavaScript.
        unsafe { &self.mem.slice()[..self.written as usize] }
    }

    fn written_mut(&mut self) -> &mut [T] {
        // SAFETY: the arena's mutable borrow is held for the slice's life,
        // and a native call runs no JavaScript.
        unsafe { &mut self.mem.slice_mut()[..self.written as usize] }
    }

    /// `n` more elements written, zeroed, and where they start.
    fn extend(&mut self, n: u32) -> u32 {
        let start = self.written;
        self.written += n;
        self.written_mut()[start as usize..].fill(T::default());
        start
    }
}

/// The index of the next chunk of `chunks`, while it stays below `MAX_CHUNKS`.
fn next_chunk<T>(chunks: &[T]) -> Result<u32, ArenaError> {
    u32::try_from(chunks.len()).ok().filter(|&n| n < MAX_CHUNKS).ok_or(ArenaError::Full)
}

fn word_range(at: Address, len: u32, written: usize) -> Result<std::ops::Range<usize>, ArenaError> {
    let word = at.word();
    let end = word.checked_add(len).filter(|&end| end as usize <= written).ok_or(ArenaError::OutOfBounds { chunk: at.chunk(), word, len })?;
    Ok(word as usize..end as usize)
}

/// The limit of the shared chunk after one of `last` elements: double it,
/// from `first` up to `cap`, and never less than `least`.
fn next_limit(last: Option<u32>, first: u32, cap: u32, least: u32) -> u32 {
    last.map_or(first, |last| last.saturating_mul(2)).clamp(first, cap).max(least)
}

/// Where an arena's word chunks stood: how many it held, the shared chunk
/// records were appended to, and the words written of it. A later write
/// lands past it, in that chunk or in a chunk made after it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ArenaMark {
    chunks: u32,
    open: u32,
    written: u32,
}

impl ArenaMark {
    /// Whether `at` was written after the mark.
    #[must_use]
    pub fn precedes(self, at: Address) -> bool {
        at.chunk() >= self.chunks || (at.chunk() == self.open && at.word() >= self.written)
    }
}

/// One arena native code writes: word chunks for records and runs.
#[derive(Debug)]
pub struct Arena {
    chunks: Vec<Chunk<u32>>,
    /// The shared chunk records are appended to; an oversize run's chunk is
    /// never it.
    open: u32,
}

impl Default for Arena {
    fn default() -> Self {
        Self::new()
    }
}

impl Arena {
    /// An arena whose first word is reserved, so no record is at `Address::NONE`.
    #[must_use]
    pub fn new() -> Self {
        let mut first = Chunk::with_limit(FIRST_CHUNK_WORDS);
        first.extend(1);
        Self { chunks: vec![first], open: 0 }
    }

    /// `words` zeroed words, contiguous in one chunk, and their address.
    pub fn alloc(&mut self, words: u32) -> Result<Address, ArenaError> {
        if words > MOST_CHUNK_UNITS {
            return Err(ArenaError::Full);
        }
        if words > CHUNK_WORDS {
            let chunk = next_chunk(&self.chunks)?;
            let mut own = Chunk::with_limit(words);
            own.extend(words);
            self.chunks.push(own);
            return Ok(Address(chunk << CHUNK_SHIFT));
        }
        if self.chunks[self.open as usize].room() < words {
            let limit = next_limit(Some(self.chunks[self.open as usize].limit()), FIRST_CHUNK_WORDS, CHUNK_WORDS, words);
            let chunk = next_chunk(&self.chunks)?;
            self.chunks.push(Chunk::with_limit(limit));
            self.open = chunk;
        }
        let word = self.chunks[self.open as usize].extend(words);
        Ok(Address(self.open << CHUNK_SHIFT | word))
    }

    /// Where the word chunks stand now.
    #[must_use]
    pub fn mark(&self) -> ArenaMark {
        ArenaMark { chunks: u32::try_from(self.chunks.len()).unwrap_or(MAX_CHUNKS), open: self.open, written: self.chunks[self.open as usize].written }
    }

    /// Drops every word written after `mark` and every chunk made after it;
    /// the next write takes the words again, zeroed.
    pub fn rewind(&mut self, mark: ArenaMark) {
        self.chunks.truncate(mark.chunks as usize);
        self.open = mark.open;
        self.chunks[mark.open as usize].written = mark.written;
    }

    /// `words` written at a fresh address.
    pub fn push(&mut self, words: &[u32]) -> Result<Address, ArenaError> {
        let len = u32::try_from(words.len()).map_err(|_| ArenaError::Full)?;
        let at = self.alloc(len)?;
        self.words_mut(at, len)?.copy_from_slice(words);
        Ok(at)
    }

    fn range(&self, at: Address, len: u32) -> Result<(usize, std::ops::Range<usize>), ArenaError> {
        let chunk = at.chunk() as usize;
        let words = self.chunks.get(chunk).ok_or(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len })?;
        Ok((chunk, word_range(at, len, words.written as usize)?))
    }

    /// The `len` words at `at`, all of them written.
    pub fn words(&self, at: Address, len: u32) -> Result<&[u32], ArenaError> {
        ArenaRead::words(self, at, len)
    }

    pub fn words_mut(&mut self, at: Address, len: u32) -> Result<&mut [u32], ArenaError> {
        let (chunk, range) = self.range(at, len)?;
        Ok(&mut self.chunks[chunk].written_mut()[range])
    }

    pub fn word(&self, at: Address) -> Result<u32, ArenaError> {
        ArenaRead::word(self, at)
    }

    /// Chunk `n`'s written words.
    #[must_use]
    pub fn chunk(&self, n: u32) -> Option<&[u32]> {
        self.chunks.get(n as usize).map(Chunk::written)
    }
}

/// Where a parsed tree's records are written: an arena that reserves the
/// words of one entry and lends them to be written in place.
pub trait RecordSpace: ArenaRead {
    /// `words` words of one entry, zeroed, at a fresh address.
    ///
    /// # Errors
    ///
    /// What the arena refuses a new chunk for.
    fn alloc(&mut self, words: u32) -> Result<Address, ArenaError>;

    /// The `len` words at `at`, to write.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for words the arena does not hold.
    fn words_mut(&mut self, at: Address, len: u32) -> Result<&mut [u32], ArenaError>;

    /// `words` as one entry at a fresh address.
    ///
    /// # Errors
    ///
    /// As `alloc`.
    fn push(&mut self, words: &[u32]) -> Result<Address, ArenaError> {
        let len = u32::try_from(words.len()).map_err(|_| ArenaError::Full)?;
        let at = self.alloc(len)?;
        self.words_mut(at, len)?.copy_from_slice(words);
        Ok(at)
    }
}

impl RecordSpace for Arena {
    fn alloc(&mut self, words: u32) -> Result<Address, ArenaError> {
        Arena::alloc(self, words)
    }

    fn words_mut(&mut self, at: Address, len: u32) -> Result<&mut [u32], ArenaError> {
        Arena::words_mut(self, at, len)
    }

    fn push(&mut self, words: &[u32]) -> Result<Address, ArenaError> {
        Arena::push(self, words)
    }
}

impl ArenaRead for Arena {
    fn chunk(&self, n: u32) -> Option<&[u32]> {
        self.chunk(n)
    }

    fn string_chunk(&self, _: u32) -> Option<&[u8]> {
        None
    }
}

/// What a chunk of a built arena holds, by its number: chunk 0 holds no
/// memory, and an address in it names a unit.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ChunkKind {
    Units,
    Words,
    TextRefs,
    Strings,
}

/// One chunk of an engine's built arena: words, with the counts of the
/// entries placed in them; `TextRefs`, with one count of the chunk; or UTF-8
/// bytes, with the count of the cells that name an entry in them.
#[derive(Debug)]
enum ArenaChunk {
    Words { mem: Mem<u32>, counts: count::CountTable },
    Bytes { mem: Mem<u8>, cells: Mem<u8> },
    /// `TextRefs`, which reads and builds write into: its words, and its
    /// meta, a string chunk's: its count and the words written. It holds one
    /// count of each string chunk its `TextRefs`' entries lie in, which its
    /// free finds by walking them (`seal_check`).
    TextRefs { mem: Mem<u32>, meta: Mem<u8> },
}

impl ArenaChunk {
    fn byte_len(&self) -> usize {
        match self {
            ArenaChunk::Words { mem, counts, .. } => mem.byte_len() + counts.byte_len(),
            ArenaChunk::Bytes { mem, cells, .. } => mem.byte_len() + cells.byte_len(),
            ArenaChunk::TextRefs { mem, meta } => mem.byte_len() + meta.byte_len(),
        }
    }

    /// Has the next use of its memory ask where the buffers over it stand
    /// (`Mem::forget`).
    fn forget(&self) {
        match self {
            ArenaChunk::Words { mem, counts } => {
                mem.forget();
                counts.meta().forget();
            }
            ArenaChunk::Bytes { mem, cells } => {
                mem.forget();
                cells.forget();
            }
            ArenaChunk::TextRefs { mem, meta } => {
                mem.forget();
                meta.forget();
            }
        }
    }

    /// Names its memory by its number, `chunk` (`Mem::belongs_to`).
    fn belongs_to(&mut self, chunk: u32) {
        match self {
            ArenaChunk::Words { mem, counts } => {
                mem.belongs_to(chunk);
                counts.meta_mut().belongs_to(chunk);
            }
            ArenaChunk::Bytes { mem, cells } => {
                mem.belongs_to(chunk);
                cells.belongs_to(chunk);
            }
            ArenaChunk::TextRefs { mem, meta } => {
                mem.belongs_to(chunk);
                meta.belongs_to(chunk);
            }
        }
    }
}

/// The most chunks a built arena holds: a built cell keeps 16 bits for its
/// chunk.
pub const MAX_BUILT_CHUNKS: u32 = 1 << 16;

/// A chunk a built arena made: its number, its memory and its meta
/// (`count`).
#[derive(Debug, Clone, Copy)]
pub struct NewChunk<T: ChunkUnit> {
    pub chunk: u32,
    pub mem: MemAt<T>,
    pub meta: MemAt<u8>,
    /// The word chunk this one sealed, with its meta now sized for the
    /// entries it holds, when it still lives.
    pub sealed: Option<(u32, MemAt<u8>)>,
}

/// The record shape of a kind, the grammar's (`EngineGrammar::shape`).
pub type ShapeOf = fn(KindId) -> Option<RecordShape>;

/// What navigation reads of a grammar: each record's shape and whether a
/// kind is named.
pub type ReadShape = (ShapeOf, fn(KindId) -> bool);

/// The chunks of an engine's built arena: native memory JavaScript's
/// builders ask for one chunk at a time and write records and leaf entries
/// into through external array buffers, with each chunk's counts beside it
/// (`count`). Word and string chunks take their numbers from one count, so a
/// built cell's chunk tells its form; chunk 0 is none, since a cell in it is
/// a unit. A freed chunk's number comes back only once every number has been
/// handed out, and neither it nor the chunk's memory before JavaScript was
/// told of the chunk (`told`). The latest chunk of each form up to `CHUNK_WORDS` units is
/// open, and builders append to it; a chunk is freed once it is sealed and
/// holds nothing live. Native code reads every element of a chunk, so an
/// element no builder wrote reads as zero, and every word is untrusted.
#[derive(Debug)]
pub struct ArenaChunks {
    chunks: Vec<Option<ArenaChunk>>,
    shape: ShapeOf,
    released: bool,
    open: [Option<u32>; 3],
    free: std::collections::VecDeque<u32>,
    /// The chunks let go of that JavaScript was not yet told of, the one
    /// freed first at the front, each with its memory: neither its memory
    /// nor its number is handed out again before JavaScript was told
    /// (`told`). Empty in an arena no JavaScript reads.
    untold: std::collections::VecDeque<(u32, ArenaChunk)>,
    /// How many freed chunks JavaScript was told of (`told`).
    told: u64,
    /// Whether the chunk JavaScript asks for is still to be kept or undone
    /// (`defer_open`), and then the form it opened in and the open chunk it
    /// replaced there, once it opened one.
    deferring: bool,
    replaced: Option<(usize, Option<u32>)>,
    /// How many of the numbers given back a test has read
    /// (`count::tests::freed_numbers`).
    #[cfg(test)]
    freed_read: usize,
    overflow: HashMap<u32, u32, crate::heap::IndexState>,
    /// The string chunk open for reads' sources, and its bytes used.
    sources: Option<(u32, u32)>,
    /// The words chunk open for reads' records, and its words used.
    reads: Option<(u32, u32)>,
    /// The `TextRef` chunk native writers append to, open until a new one
    /// replaces it (`seal_check`).
    text_refs: Option<u32>,
    /// The pool's entries, each found by a hash of its text (`pool_hasher`)
    /// and compared against its own bytes, so the table holds addresses
    /// alone (`intern`).
    pool: hashbrown::HashTable<Address>,
    /// What the writer asks of the bytes of each source in the pool, by its
    /// entry (`byte_facts`): none for one whose facts are plain, as most
    /// are, nor for a builder's text. It goes with the entry's last hold.
    facts: HashMap<u32, crate::byte_facts::ByteFacts, crate::heap::IndexState>,
    /// The hash the pool finds an entry by: keyed per arena, since the text
    /// is any caller's.
    pool_hasher: std::hash::RandomState,
    /// The bytes the chunks take, their counts included: what `put` adds,
    /// less what sealing a words chunk saves (`alloc_words`) and what
    /// `drop_chunk` takes off (`allocated_bytes`).
    bytes: usize,
    /// Whether JavaScript opens every chunk builders write in
    /// (`open_builder_chunks_in_javascript`).
    javascript_opens_builder_chunks: bool,
    /// The allocation identity each chunk number took when it was last
    /// handed out, by number.
    allocations: Vec<AllocationIdentity>,
    /// The allocation identity the next number handed out takes.
    next_allocation: u32,
    /// The copy in progress (`copy_built`).
    copying: copy::Copying,
    /// The memory of freed chunks the next ones take before new memory.
    spare: Spares,
    /// How often the spare memory was settled (`settle_spares`).
    calls: Box<Calls>,
    /// The output the last print that was kept left (`keep_output`), and
    /// what that print copied into it.
    output: Option<publish::Output>,
    /// What published trees have still to move onto their output
    /// (`move_on`), each tree at most once.
    moves: std::collections::VecDeque<publish::Moves>,
}

/// The spare memory of an arena, by what it holds.
#[derive(Debug, Default)]
pub struct Spares {
    pub words: SpareMem<u32>,
    pub bytes: SpareMem<u8>,
}

impl ArenaChunks {
    /// An arena whose records' shapes are `shape`'s: the grammar's stamps.
    #[must_use]
    pub fn new(shape: ShapeOf) -> Self {
        Self { chunks: vec![None], shape, released: false, open: [None; 3], free: std::collections::VecDeque::new(), untold: std::collections::VecDeque::new(), told: 0, deferring: false, replaced: None,
            #[cfg(test)]
            freed_read: 0, overflow: HashMap::default(), sources: None, reads: None, text_refs: None, pool: hashbrown::HashTable::new(), facts: HashMap::default(), pool_hasher: std::hash::RandomState::new(), bytes: 0, javascript_opens_builder_chunks: false, allocations: vec![AllocationIdentity(0)], next_allocation: 1, copying: copy::Copying::default(), spare: Spares::default(), calls: Box::default(), output: None, moves: std::collections::VecDeque::new() }
    }

    /// A new shared words chunk of `len` words, zeroed, which builders
    /// append to: it replaces the open one, which it seals. Its number, its
    /// memory and its meta (`count`).
    ///
    /// # Errors
    ///
    /// `ARENA_RELEASED` once released, and `ArenaError::Full` for an empty
    /// chunk, one past `CHUNK_WORDS` words, or a chunk past every number a
    /// built cell names.
    pub fn alloc_words(&mut self, len: u32) -> Result<NewChunk<u32>, ArenaError> {
        let (made, replaced) = self.open_words(len)?;
        let sealed = replaced.and_then(|chunk| {
            let meta = self.sized_meta(chunk)?;
            let at = meta.at();
            self.seal(chunk, meta);
            Some((chunk, at))
        });
        Ok(NewChunk { sealed, ..made })
    }

    /// As `alloc_words`, with the chunk it replaces as the open one left
    /// unsealed and answered beside it, when it still lives: for a caller
    /// that tells someone of the seal, and seals only once it has
    /// (`sized_meta`, then `seal` or `unseal`).
    ///
    /// # Errors
    ///
    /// As `alloc_words`.
    pub fn open_words(&mut self, len: u32) -> Result<(NewChunk<u32>, Option<u32>), ArenaError> {
        if len > CHUNK_WORDS {
            return Err(ArenaError::Full);
        }
        self.new_words(len, true)
    }

    /// The meta the sealed words chunk `chunk` takes, sized for the entries
    /// it holds (`CountTable::sized_meta`); none for a chunk whose meta
    /// would be no smaller, or one that is no words chunk. The chunk counts
    /// in its own meta until `seal`.
    pub fn sized_meta(&mut self, chunk: u32) -> Option<Mem<u8>> {
        let Some(Some(ArenaChunk::Words { counts, .. })) = self.chunks.get(chunk as usize) else { return None };
        counts.sized_meta(&mut self.spare.bytes)
    }

    /// Seals the words chunk `chunk`: it counts in `meta` (`sized_meta`)
    /// from here on, and the meta it had is spare. For a chunk that is no
    /// words chunk `meta` is spare.
    pub fn seal(&mut self, chunk: u32, mut meta: Mem<u8>) {
        meta.belongs_to(chunk);
        let before = match self.chunks.get_mut(chunk as usize) {
            Some(Some(ArenaChunk::Words { counts, .. })) => {
                let now = meta.byte_len();
                let before = counts.take_meta(meta);
                self.bytes -= before.byte_len() - now;
                before
            }
            _ => meta,
        };
        self.spare.bytes.put(before);
    }

    /// Lets go of `meta` (`sized_meta`), which no chunk took.
    pub fn unseal(&mut self, meta: Mem<u8>) {
        self.spare.bytes.put(meta);
    }

    /// A new words chunk of `len` words, zeroed, that one entry takes whole:
    /// a long run (`LONG_RUN_WORDS`), or an entry past a shared chunk's
    /// words. The open chunk stays open, and nothing is sealed.
    ///
    /// # Errors
    ///
    /// `ARENA_RELEASED` once released, and `ArenaError::Full` for an empty
    /// chunk, one past `MOST_CHUNK_UNITS` words, or a chunk past every
    /// number a built cell names.
    pub fn alloc_own_words(&mut self, len: u32) -> Result<NewChunk<u32>, ArenaError> {
        Ok(self.new_words(len, false)?.0)
    }

    /// A new words chunk, and the chunk it replaced as the open one when
    /// that one still lives, which is not sealed yet.
    fn new_words(&mut self, len: u32, shared: bool) -> Result<(NewChunk<u32>, Option<u32>), ArenaError> {
        let chunk = self.number(len)?;
        let mem = self.spare.words.zeroed(len as usize);
        let counts = count::CountTable::new(len, &mut self.spare.bytes);
        let (at, meta) = (mem.at(), counts.meta().at());
        self.put(chunk, ArenaChunk::Words { mem, counts });
        let replaced = self.opened(0, chunk, shared).filter(|&replaced| matches!(self.chunks.get(replaced as usize), Some(Some(ArenaChunk::Words { .. }))));
        Ok((NewChunk { chunk, mem: at, meta, sealed: None }, replaced))
    }

    /// A new words chunk of `len` words for a read's records, zeroed: its
    /// number. The chunk the builders write stays open.
    ///
    /// # Errors
    ///
    /// As `alloc_words`.
    pub fn alloc_parsed_words(&mut self, len: u32) -> Result<u32, ArenaError> {
        let chunk = self.number(len)?;
        let built = ArenaChunk::Words { mem: self.spare.words.zeroed(len as usize), counts: count::CountTable::new(len, &mut self.spare.bytes) };
        self.put(chunk, built);
        Ok(chunk)
    }

    /// Takes chunk `chunk` into the arena, counting its bytes.
    fn put(&mut self, chunk: u32, mut built: ArenaChunk) {
        built.belongs_to(chunk);
        self.bytes += built.byte_len();
        self.chunks[chunk as usize] = Some(built);
    }

    /// Lets go of chunk `chunk`, no longer counting its bytes. In an arena
    /// JavaScript reads, its memory and its number wait until JavaScript
    /// was told of it (`told`); in any other they are the next chunk's to
    /// take.
    fn drop_chunk(&mut self, chunk: u32) {
        if let Some(built) = self.chunks.get_mut(chunk as usize).and_then(Option::take) {
            self.bytes -= built.byte_len();
            if self.javascript_opens_builder_chunks {
                self.untold.push_back((chunk, built));
            } else {
                self.give_back(chunk, built);
            }
        }
    }

    /// Gives the memory `built` took to the spare memory and its number
    /// `chunk` to those handed out again.
    fn give_back(&mut self, chunk: u32, built: ArenaChunk) {
        match built {
            ArenaChunk::Words { mem, counts } => {
                self.spare.words.put(mem);
                self.spare.bytes.put(counts.into_meta());
            }
            ArenaChunk::Bytes { mem, cells } => {
                self.spare.bytes.put(mem);
                self.spare.bytes.put(cells);
            }
            ArenaChunk::TextRefs { mem, meta } => {
                self.spare.words.put(mem);
                self.spare.bytes.put(meta);
            }
        }
        self.free.push_back(chunk);
    }

    /// Takes JavaScript's word that it was told of `told` freed chunks in
    /// all: the memory and the number of each are handed out again from
    /// here on. A count past those freed tells of them all.
    pub fn told(&mut self, told: u64) {
        while self.told < told {
            let Some((chunk, built)) = self.untold.pop_front() else { return };
            self.give_back(chunk, built);
            self.told += 1;
        }
    }

    /// The freed chunks JavaScript was not yet told of, by number, the one
    /// freed first first.
    #[must_use]
    pub fn untold(&self) -> Vec<u32> {
        self.untold.iter().map(|&(chunk, _)| chunk).collect()
    }

    /// Whether a freed chunk waits for JavaScript to be told of it.
    #[must_use]
    pub fn untold_waits(&self) -> bool {
        !self.untold.is_empty()
    }

    /// Leaves the open chunk the next chunk replaces as it is, until
    /// `keep_open` or `undo_open`: for a caller that may still fail to tell
    /// JavaScript of the new chunk.
    pub fn defer_open(&mut self) {
        self.deferring = true;
        self.replaced = None;
    }

    /// The chunk the one opened since `defer_open` replaced as the open
    /// one, when it holds nothing live and so is freed by `keep_open`.
    #[must_use]
    pub fn replaced_dead(&mut self) -> Option<u32> {
        let (_, replaced) = self.replaced?;
        replaced.filter(|&replaced| self.holds_nothing(replaced))
    }

    /// Keeps the chunk opened since `defer_open`: the one it replaced is
    /// sealed, and freed when it holds nothing live (`seal_check`).
    pub fn keep_open(&mut self) {
        self.deferring = false;
        if let Some((_, Some(replaced))) = self.replaced.take() {
            self.seal_check(replaced);
        }
    }

    /// Undoes the opening of chunk `made` since `defer_open`, of which
    /// JavaScript was not told: the chunk it replaced is the open one again,
    /// and `made`'s memory and number are the next chunk's to take. `None`
    /// for an asking that made no chunk.
    pub fn undo_open(&mut self, made: Option<u32>) {
        self.deferring = false;
        let replaced = self.replaced.take();
        let Some(made) = made else { return };
        if let Some((form, replaced)) = replaced {
            self.open[form] = replaced;
        }
        if let Some(built) = self.chunks.get_mut(made as usize).and_then(Option::take) {
            self.bytes -= built.byte_len();
            self.give_back(made, built);
        }
    }

    /// The open chunk builders append to in form `form`: words (0), strings
    /// (1) or `TextRef`s (2).
    #[must_use]
    pub fn open_chunk(&self, form: usize) -> Option<u32> {
        self.open[form]
    }

    /// The memory of the words chunk `chunk`.
    pub(crate) fn words_mem(&self, chunk: u32) -> Option<MemAt<u32>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Words { mem, .. })) => Some(mem.at()),
            _ => None,
        }
    }

    /// The `len` words at `at`, to write in place.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for words no words chunk holds.
    pub fn words_mut(&mut self, at: Address, len: u32) -> Result<&mut [u32], ArenaError> {
        let out = ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len };
        let mem = self.words_mem(at.chunk()).ok_or(out.clone())?;
        let (start, end) = (at.word() as usize, at.word() as usize + len as usize);
        if end > mem.len() {
            return Err(out);
        }
        // SAFETY: `&mut self` is the one mutable borrow of the chunks, so no
        // other slice of the chunk is live, and a native call runs no
        // JavaScript.
        Ok(unsafe { &mut mem.slice_mut()[start..end] })
    }

    /// The words chunk `chunk`: its memory and its meta, its counts
    /// included, shared with the buffers JavaScript reads and counts its
    /// records through; none for any other chunk.
    #[cfg(feature = "napi-bindings")]
    pub(crate) fn shared_words(&self, chunk: u32) -> Option<NewChunk<u32>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Words { mem, counts })) => Some(NewChunk { chunk, mem: mem.at(), meta: counts.meta().at(), sealed: None }),
            _ => None,
        }
    }


    /// The words of word chunk `chunk` an entry starts at, in order: one for
    /// each entry placed in it, its count live or not. Empty for any other
    /// chunk.
    #[must_use]
    pub fn entry_starts(&self, chunk: u32) -> Vec<u32> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Words { mem, counts, .. })) => counts.starts(0..crate::types::narrow(mem.len())),
            _ => Vec::new(),
        }
    }

    /// The `TextRef` chunk `chunk`: its memory and its meta, shared as
    /// `shared_words` shares a words chunk; none for any other chunk.
    pub(crate) fn text_refs_mem(&self, chunk: u32) -> Option<NewChunk<u32>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::TextRefs { mem, meta })) => Some(NewChunk { chunk, mem: mem.at(), meta: meta.at(), sealed: None }),
            _ => None,
        }
    }

    /// A new string chunk of `len` bytes, zeroed, as `strings_chunk` answers
    /// it.
    fn alloc_bytes(&mut self, len: u32) -> Result<NewChunk<u8>, ArenaError> {
        let chunk = self.number(len)?;
        let built = count::strings_chunk(len, &mut self.spare.bytes);
        self.put(chunk, built);
        self.opened(1, chunk, len <= STRING_CHUNK_BYTES);
        self.strings_chunk(chunk).ok_or(ArenaError::OutOfBounds { chunk, word: 0, len })
    }

    /// The string chunk `chunk`: its number, its memory and its meta, its
    /// cell count and the bytes builders wrote into it.
    pub(crate) fn strings_chunk(&self, chunk: u32) -> Option<NewChunk<u8>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Bytes { mem, cells, .. })) => Some(NewChunk { chunk, mem: mem.at(), meta: cells.at(), sealed: None }),
            _ => None,
        }
    }

    /// The string chunk builders append text to with at least `least` bytes
    /// past those written into it: the open one while it has the room, else
    /// a new one, double the last up to `STRING_CHUNK_BYTES`; and for text
    /// past that, a chunk of its own, which leaves the open one open.
    ///
    /// # Errors
    ///
    /// As `alloc_words`.
    pub fn open_strings(&mut self, least: u32) -> Result<NewChunk<u8>, ArenaError> {
        if let Some(open) = self.open_strings_with_room(least) {
            return Ok(open);
        }
        if least > STRING_CHUNK_BYTES {
            return self.alloc_bytes(least);
        }
        let last = self.open[1].and_then(|chunk| self.strings_chunk(chunk)).and_then(|open| u32::try_from(open.mem.len()).ok());
        self.alloc_bytes(next_limit(last, FIRST_STRING_BYTES, STRING_CHUNK_BYTES, least))
    }

    /// The open string chunk when it has `least` bytes past those written
    /// into it and `least` is no more than a shared chunk takes; none when
    /// `open_strings` would open a chunk.
    pub(crate) fn open_strings_with_room(&self, least: u32) -> Option<NewChunk<u8>> {
        if least > STRING_CHUNK_BYTES {
            return None;
        }
        self.open[1].and_then(|chunk| self.strings_chunk(chunk)).filter(|open| open.mem.len().saturating_sub(count::strings_written(open.meta) as usize) >= least as usize)
    }

    /// Writes `text` into the open `TextRef` chunk, or a new one when it has
    /// no room, for the one holder that is to name it, and answers its
    /// address: placed live, holding its entry once (`hold_text`).
    ///
    /// # Errors
    ///
    /// What holding the entry refuses, an entry no live one starts at among
    /// them, and what a new chunk's number refuses, each with the entry left
    /// as it was.
    pub(crate) fn write_text_ref(&mut self, text: &TextRef) -> Result<Address, ArenaError> {
        self.hold_text(text.entry())?;
        self.put_text_ref(text).or_else(|refused| self.release(count::Held::Text(text.entry()), false).and(Err(refused)))
    }

    /// Writes `text` over the `TextRef` whose words start at `at`, a leaf's
    /// in a `TextRef` chunk or a span in a side record, which takes as many
    /// words, and answers the one that stood there. No hold moves.
    ///
    /// # Errors
    ///
    /// What reading the `TextRef` there refuses, and `ArenaError::Malformed`
    /// for one of another length.
    pub(super) fn rewrite_text_ref(&mut self, at: Address, text: &TextRef) -> Result<TextRef, ArenaError> {
        let words = text.words();
        let Some(Some(ArenaChunk::TextRefs { mem, .. })) = self.chunks.get(at.chunk() as usize) else {
            let out = self.words_mut(at, words)?;
            let old = TextRef::read(out)?;
            if old.words() != words {
                return Err(ArenaError::Malformed { what: "rewritten span", word: at.0 });
            }
            text.write(out);
            return Ok(old);
        };
        let mem = mem.at();
        let old = self.text_ref_at(at)?;
        if old.words() != words {
            return Err(ArenaError::Malformed { what: "rewritten TextRef", word: at.0 });
        }
        // SAFETY: the arena's mutable borrow is held, so no other slice of
        // the chunk is live, and a native call runs no JavaScript.
        let out = unsafe { mem.slice_mut() };
        let start = at.word() as usize;
        text.write(out.get_mut(start..start + words as usize).ok_or(ArenaError::OutOfBounds { chunk: at.chunk(), word: at.word(), len: words })?);
        Ok(old)
    }

    /// Writes `text` into the open `TextRef` chunk, or a new one when it has
    /// no room, and answers its address: placed live, its entry's hold its
    /// caller's to take. Each chunk is reached once.
    ///
    /// # Errors
    ///
    /// What a new chunk's number refuses, and what `count::put_text_ref_in`
    /// refuses.
    pub(super) fn put_text_ref(&mut self, text: &TextRef) -> Result<Address, ArenaError> {
        if let Some(open) = self.text_refs {
            if let Some(Some(ArenaChunk::TextRefs { mem, meta })) = self.chunks.get(open as usize) {
                // SAFETY: the arena's mutable borrow is held, so no other
                // slice of the chunk or its meta is live, and a native call
                // runs no JavaScript.
                let (out, meta) = unsafe { (mem.slice_mut(), meta.slice_mut()) };
                if let Some(put) = count::put_text_ref_in(open, out, meta, text) {
                    return put;
                }
            }
        }
        let refs = self.alloc_text_refs(text.words())?;
        // SAFETY: as above.
        let (out, meta) = unsafe { (refs.mem.slice_mut(), refs.meta.slice_mut()) };
        count::put_text_ref_in(refs.chunk, out, meta, text).unwrap_or(Err(ArenaError::Full))
    }

    fn text_refs_room(&self, chunk: u32) -> u32 {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::TextRefs { mem, meta })) => {
                // SAFETY: as `count::strings_written`.
                let written = count::read_u32(unsafe { meta.slice() }, count::STRINGS_WRITTEN);
                u32::try_from(mem.len()).map_or(0, |len| len.saturating_sub(written))
            }
            _ => 0,
        }
    }

    /// The words of the `TextRef` chunk `chunk`; none for a chunk that is
    /// no `TextRef` chunk, or no longer lives.
    fn text_refs_len(&self, chunk: Option<u32>) -> Option<u32> {
        match self.chunks.get(chunk? as usize) {
            Some(Some(ArenaChunk::TextRefs { mem, .. })) => u32::try_from(mem.len()).ok(),
            _ => None,
        }
    }

    /// A new `TextRef` chunk, zeroed, after one of `last` words: double it,
    /// from `FIRST_CHUNK_WORDS` up to `CHUNK_WORDS`, and at least `least`
    /// (`next_limit`). Its number, its memory and its meta.
    fn new_text_refs(&mut self, last: Option<u32>, least: u32) -> Result<NewChunk<u32>, ArenaError> {
        let len = next_limit(last, FIRST_CHUNK_WORDS, CHUNK_WORDS, least);
        let chunk = self.number(len)?;
        let (mem, meta) = (self.spare.words.zeroed(len as usize), self.spare.bytes.zeroed(count::text_refs_meta_bytes(len)));
        let refs = NewChunk { chunk, mem: mem.at(), meta: meta.at(), sealed: None };
        self.put(chunk, ArenaChunk::TextRefs { mem, meta });
        Ok(refs)
    }

    /// The `TextRef` chunk JavaScript appends to with at least `least` words
    /// past those written into it: the open one while it has the room, else
    /// a new one, which seals the one it replaces (`seal_check`). Its meta
    /// holds its live `TextRef`s, the words written, where the next
    /// `TextRef` goes, and its start bitmap, as native's own `TextRef`
    /// chunk's does.
    ///
    /// # Errors
    ///
    /// `ArenaError::Full` for `least` past a chunk's words, and what a new
    /// chunk's number refuses.
    pub fn open_text_refs(&mut self, least: u32) -> Result<NewChunk<u32>, ArenaError> {
        if least > CHUNK_WORDS {
            return Err(ArenaError::Full);
        }
        if let Some(open) = self.open[2].filter(|&open| self.text_refs_room(open) >= least).and_then(|open| self.text_refs_mem(open)) {
            return Ok(open);
        }
        let refs = self.new_text_refs(self.text_refs_len(self.open[2]), least)?;
        self.opened(2, refs.chunk, true);
        Ok(refs)
    }

    fn alloc_text_refs(&mut self, least: u32) -> Result<NewChunk<u32>, ArenaError> {
        let refs = self.new_text_refs(self.text_refs_len(self.text_refs), least)?;
        if let Some(sealed) = self.text_refs.replace(refs.chunk) {
            self.seal_check(sealed);
        }
        Ok(refs)
    }

    /// Marks this arena as one whose builder chunks JavaScript opens, as the
    /// addon's engine's is: JavaScript views only the chunks it asked for
    /// (`arenaWords`, `arenaBytes`, `arenaTextRefs`), so an entry in a chunk native opened is
    /// one it cannot read, and the native writer (`BuiltWriter`) refuses to
    /// open one. An arena Rust alone writes opens its own.
    pub fn open_builder_chunks_in_javascript(&mut self) {
        self.javascript_opens_builder_chunks = true;
    }

    /// Refuses a builder chunk the native writer would open, on an arena
    /// whose builder chunks JavaScript opens.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` on such an arena.
    pub(crate) fn refuse_native_open(&self) -> Result<(), ArenaError> {
        if self.javascript_opens_builder_chunks {
            return Err(ArenaError::Unwritable("a native write opens no builder chunk on an arena whose builder chunks JavaScript opens"));
        }
        Ok(())
    }

    fn number(&mut self, len: u32) -> Result<u32, ArenaError> {
        if self.released {
            return Err(ARENA_RELEASED);
        }
        if len == 0 || len > MOST_CHUNK_UNITS {
            return Err(ArenaError::Full);
        }
        let allocation = AllocationIdentity(self.next_allocation);
        let next = self.next_allocation.checked_add(1).ok_or(ArenaError::Full)?;
        let chunk = if let Some(chunk) = u32::try_from(self.chunks.len()).ok().filter(|&n| n < MAX_BUILT_CHUNKS) {
            self.chunks.push(None);
            self.allocations.push(allocation);
            chunk
        } else {
            let chunk = self.free.pop_front().ok_or(ArenaError::Full)?;
            self.allocations[chunk as usize] = allocation;
            chunk
        };
        self.next_allocation = next;
        Ok(chunk)
    }

    /// The allocation identity of live chunk `chunk`; `None` for a chunk
    /// freed or never handed out.
    #[must_use]
    pub fn allocation(&self, chunk: u32) -> Option<AllocationIdentity> {
        self.chunks.get(chunk as usize).and_then(Option::as_ref).and(self.allocations.get(chunk as usize).copied())
    }

    /// The read whose own side record is at `read`, as its holder names it
    /// now; `None` when the chunk that holds it is not live.
    #[must_use]
    pub fn read_identity(&self, read: Address) -> Option<ReadIdentity> {
        self.allocation(read.chunk()).map(|allocation| ReadIdentity { at: read, allocation })
    }

    /// Refuses a read that is no longer the one its holder named: the chunk
    /// that holds its directory was freed or handed out again, or the
    /// directory was released while the chunk stays live.
    ///
    /// # Errors
    ///
    /// `ArenaError::Released` naming the directory.
    pub fn live_read(&self, read: ReadIdentity) -> Result<(), ArenaError> {
        if self.allocation(read.at.chunk()) == Some(read.allocation) && ArenaRead::entry_at(self, read.at) {
            return Ok(());
        }
        Err(ArenaError::Released(read.at))
    }

    /// Whether the live read `read` wrote the record at `record`: it lies
    /// in the read's spans.
    ///
    /// # Errors
    ///
    /// What `live_read` refuses, and what reading the read's spans refuses.
    pub fn read_wrote(&self, read: ReadIdentity, record: Address) -> Result<bool, ArenaError> {
        self.live_read(read)?;
        side::read_holds(self, read.at, record)
    }

    fn opened(&mut self, form: usize, chunk: u32, shared: bool) -> Option<u32> {
        if !shared {
            return None;
        }
        let sealed = self.open[form].replace(chunk);
        if self.deferring {
            self.replaced = Some((form, sealed));
            return sealed;
        }
        let sealed = sealed?;
        self.seal_check(sealed);
        Some(sealed)
    }

    /// Begins a native call that enters the arena (`Calls::begin`): each
    /// chunk the last one used is found anew.
    #[must_use]
    pub fn begin_call(&self) -> bool {
        self.calls.begin(|chunk| {
            if let Some(Some(chunk)) = self.chunks.get(chunk as usize) {
                chunk.forget();
            }
        })
    }

    /// The arena's calls, for memory of chunk `chunk` a buffer is pinned
    /// over (`Mem::pin`).
    #[must_use]
    pub fn calls(&self, chunk: u32) -> CallsAt {
        CallsAt::of(&self.calls, chunk)
    }

    /// Settles the spare memory: past the bytes kept waiting
    /// (`SPARE_BYTES`), what waited longest is given up. Answers the buffers
    /// over it, which are to be detached and let go of.
    pub fn settle_spares(&mut self) -> Vec<BufferId> {
        let mut given = Vec::new();
        self.spare.words.give_up(memory::SPARE_BYTES, usize::MAX, &mut given);
        self.spare.bytes.give_up(memory::SPARE_BYTES, usize::MAX, &mut given);
        given
    }

    /// Gives up spare memory whatever its size, what waited longest first
    /// and at most `most` buffers: a turn of the engine's cleanup, in which
    /// no chunk is about to take it. Answers the buffers over it, which are
    /// to be detached and let go of.
    pub fn drain_spares(&mut self, most: usize) -> Vec<BufferId> {
        let mut given = Vec::new();
        self.spare.words.give_up(0, most, &mut given);
        self.spare.bytes.give_up(0, most, &mut given);
        given
    }

    /// Whether spare memory waits for a chunk or a cleanup turn.
    #[must_use]
    pub fn spares_wait(&self) -> bool {
        self.spare.words.waits() || self.spare.bytes.waits()
    }

    /// The memory of chunk `chunk` that holds words, a words chunk's or a
    /// `TextRef` chunk's, for a buffer to be made over it.
    pub fn words_part(&mut self, chunk: u32) -> Option<&mut Mem<u32>> {
        match self.chunks.get_mut(chunk as usize) {
            Some(Some(ArenaChunk::Words { mem, .. } | ArenaChunk::TextRefs { mem, .. })) => Some(mem),
            _ => None,
        }
    }

    /// The bytes of the string chunk `chunk`, for a buffer to be made over
    /// them.
    pub fn bytes_part(&mut self, chunk: u32) -> Option<&mut Mem<u8>> {
        match self.chunks.get_mut(chunk as usize) {
            Some(Some(ArenaChunk::Bytes { mem, .. })) => Some(mem),
            _ => None,
        }
    }

    /// The meta of chunk `chunk`, for a buffer to be made over it.
    pub fn meta_part(&mut self, chunk: u32) -> Option<&mut Mem<u8>> {
        match self.chunks.get_mut(chunk as usize) {
            Some(Some(ArenaChunk::Words { counts, .. })) => Some(counts.meta_mut()),
            Some(Some(ArenaChunk::Bytes { cells: meta, .. } | ArenaChunk::TextRefs { meta, .. })) => Some(meta),
            _ => None,
        }
    }

    /// Lets go of every chunk, and answers the bytes they took: a record of
    /// the arena renders no more. A buffer over a chunk keeps its memory
    /// until it is collected.
    pub fn release_all(&mut self) -> usize {
        self.released = true;
        self.chunks.clear();
        self.overflow.clear();
        self.facts.clear();
        self.spare = Spares::default();
        self.moves.clear();
        self.untold.clear();
        std::mem::take(&mut self.bytes)
    }

    /// The bytes every chunk takes, its counts included.
    #[must_use]
    pub fn allocated_bytes(&self) -> usize {
        self.bytes
    }

    /// The bytes the arena keeps: its chunks', those of the freed chunks
    /// JavaScript was not yet told of, and the spare memory's.
    #[must_use]
    pub fn kept_bytes(&self) -> usize {
        self.bytes + self.untold.iter().map(|(_, built)| built.byte_len()).sum::<usize>() + self.spare.words.bytes() + self.spare.bytes.bytes()
    }

    /// The entries not yet released in the word chunks `chunks` names, each
    /// by its number and the allocation identity it was handed out under,
    /// each chunk counted once. A pair that names no live words chunk, or
    /// one handed out again since, counts nothing.
    #[must_use]
    pub fn live_entries(&self, chunks: &[(u32, AllocationIdentity)]) -> usize {
        let mut counted = std::collections::HashSet::new();
        chunks
            .iter()
            .filter(|&&(chunk, allocation)| self.allocation(chunk) == Some(allocation) && counted.insert(chunk))
            .map(|&(chunk, _)| match self.chunks.get(chunk as usize) {
                Some(Some(ArenaChunk::Words { counts, .. })) => counts.live() as usize,
                _ => 0,
            })
            .sum()
    }

    /// Every live words chunk, by its number and its allocation identity.
    #[must_use]
    pub fn word_chunks(&self) -> Vec<(u32, AllocationIdentity)> {
        (0u32..).zip(&self.chunks).filter(|(_, chunk)| matches!(chunk, Some(ArenaChunk::Words { .. }))).filter_map(|(n, _)| Some((n, self.allocation(n)?))).collect()
    }

    /// The bytes the chunks' counts take: their meta, the counts included.
    #[must_use]
    pub fn count_bytes(&self) -> usize {
        self.chunks
            .iter()
            .flatten()
            .map(|chunk| match chunk {
                ArenaChunk::Words { counts, .. } => counts.byte_len(),
                ArenaChunk::Bytes { cells, .. } => cells.byte_len(),
                ArenaChunk::TextRefs { meta, .. } => meta.byte_len(),
            })
            .sum()
    }

    /// The chunks, for one call to read.
    ///
    /// # Errors
    ///
    /// `ARENA_RELEASED` once released.
    pub fn readable(&self) -> Result<&Self, ArenaError> {
        if self.released { Err(ARENA_RELEASED) } else { Ok(self) }
    }
}

impl ArenaRead for ArenaChunks {
    fn byte_facts(&self, entry: Address) -> &crate::byte_facts::ByteFacts {
        self.facts.get(&entry.0).unwrap_or(&crate::byte_facts::PLAIN)
    }

    fn chunk(&self, n: u32) -> Option<&[u32]> {
        match self.chunks.get(n as usize)? {
            // SAFETY: the arena's shared borrow is held for the slice's life;
            // native code writes a built chunk only through the arena's
            // mutable borrow (`BuiltWriter`), and a native call runs no
            // JavaScript.
            Some(ArenaChunk::Words { mem, .. }) => Some(unsafe { mem.slice() }),
            _ => None,
        }
    }

    fn string_chunk(&self, n: u32) -> Option<&[u8]> {
        match self.chunks.get(n as usize)? {
            // SAFETY: as `chunk`.
            Some(ArenaChunk::Bytes { mem, .. }) => Some(unsafe { mem.slice() }),
            _ => None,
        }
    }

    fn text_ref_chunk(&self, n: u32) -> Option<&[u32]> {
        match self.chunks.get(n as usize)? {
            Some(ArenaChunk::TextRefs { mem, meta }) => {
                // SAFETY: as `chunk`.
                let (words, meta) = unsafe { (mem.slice(), meta.slice()) };
                words.get(..count::read_u32(meta, count::STRINGS_WRITTEN) as usize)
            }
            _ => None,
        }
    }

    fn chunk_kind(&self, n: u32) -> Option<ChunkKind> {
        match self.chunks.get(n as usize)? {
            _ if n == 0 => Some(ChunkKind::Units),
            Some(ArenaChunk::Words { .. }) => Some(ChunkKind::Words),
            Some(ArenaChunk::TextRefs { .. }) => Some(ChunkKind::TextRefs),
            Some(ArenaChunk::Bytes { .. }) => Some(ChunkKind::Strings),
            None => None,
        }
    }

    fn released(&self, at: Address) -> bool {
        match self.chunks.get(at.chunk() as usize) {
            Some(Some(ArenaChunk::Words { counts, .. })) => counts.peek(at.word()).is_ok_and(|byte| byte == 0),
            _ => false,
        }
    }

    fn entry_at(&self, at: Address) -> bool {
        match self.chunks.get(at.chunk() as usize) {
            Some(Some(ArenaChunk::Words { counts, .. })) => counts.peek(at.word()).is_ok_and(|byte| byte != 0),
            _ => false,
        }
    }

    fn freed(&self, n: u32) -> bool {
        n != 0 && matches!(self.chunks.get(n as usize), Some(None))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A pool entry's bytes: `claimed`, its length word, then `text`.
    fn pool_entry(text: &[u8], claimed: u32) -> Vec<u8> {
        let mut bytes = claimed.to_le_bytes().to_vec();
        bytes.extend_from_slice(text);
        bytes
    }

    #[test]
    fn borrowed_words_and_utf8_use_the_callers_storage() {
        let first = [0, 7, 11];
        let second = [13, 17];
        let text = pool_entry("λ🦀".as_bytes(), 6);
        let chunks = [first.as_slice(), second.as_slice()];
        let strings = [text.as_slice()];
        let arena = BorrowedArena::new(&chunks, &strings).expect("addressable chunks");
        let at = Address::new(0, 1).expect("address");
        let read = arena.words(at, 2).expect("written words");
        assert_eq!(read, &[7, 11]);
        assert!(std::ptr::eq(read.as_ptr(), first[1..].as_ptr()));
        assert_eq!(arena.word(Address::new(1, 1).expect("address")).expect("word"), 17);
        let value = arena.entry_text(Address::new(0, 0).expect("address")).expect("utf8");
        assert_eq!(value, "λ🦀".as_bytes());
        assert!(std::ptr::eq(value.as_ptr(), text[4..].as_ptr()));
    }

    #[test]
    fn borrowed_storage_checks_written_bounds_on_every_read_and_lends_any_bytes() {
        let words = [0, 3];
        let entries = [pool_entry(&[0xff], 1), pool_entry("λ".as_bytes(), 2), pool_entry(b"a", 9)];
        let chunks = [words.as_slice()];
        let strings = entries.each_ref().map(Vec::as_slice);
        let arena = BorrowedArena::new(&chunks, &strings).expect("addressable chunks");
        assert!(arena.words(Address::new(0, 1).expect("address"), 2).is_err());
        assert!(arena.words(Address::new(1, 0).expect("address"), 1).is_err());
        assert!(arena.words(Address::new(0, 1).expect("address"), u32::MAX).is_err());
        assert_eq!(arena.entry_text(Address::new(0, 0).expect("address")), Ok(&[0xff][..]));
        assert_eq!(arena.entry_text(Address::new(1, 0).expect("address")), Ok("λ".as_bytes()));
        for (chunk, byte) in [(1, 1), (1, 8), (2, 0), (3, 0)] {
            let at = Address::new(chunk, byte).expect("address");
            assert!(arena.entry_text(at).is_err(), "{at:?}");
        }
        let too_many = vec![&[][..]; MAX_CHUNKS as usize + 1];
        assert!(BorrowedArena::new(&too_many, &[]).is_err());
        assert!(BorrowedArena::new(&[], &too_many.iter().map(|_| &[][..]).collect::<Vec<&[u8]>>()).is_err());
    }

    #[test]
    fn the_first_record_never_takes_the_reserved_address() {
        let mut arena = Arena::new();
        let at = arena.alloc(3).expect("room");
        assert_ne!(at, Address::NONE);
        assert_eq!(Address::NONE.0, 0);
    }

    #[test]
    fn an_address_packs_its_chunk_and_word() {
        let at = Address::new(3, 17).expect("in range");
        assert_eq!((at.chunk(), at.word()), (3, 17));
        assert!(Address::new(MAX_CHUNKS, 0).is_none());
        assert!(Address::new(0, CHUNK_WORDS).is_none());
        assert_eq!(at.offset(2), Address::new(3, 19));
        assert!(Address::new(3, CHUNK_WORDS - 1).expect("in range").offset(1).is_none());
    }

    #[test]
    fn no_address_is_handed_out_twice() {
        let mut arena = Arena::new();
        let mut seen = std::collections::HashSet::new();
        for words in [1, 3, 700, 2, CHUNK_WORDS + 1, 5, CHUNK_WORDS / 2, 4] {
            for _ in 0..40 {
                let at = arena.alloc(words).expect("room");
                assert!(seen.insert(at), "{at:?} handed out again");
            }
        }
    }

    #[test]
    fn a_record_is_read_back_as_written() {
        let mut arena = Arena::new();
        let at = arena.push(&[7, 8, 9]).expect("room");
        assert_eq!(arena.words(at, 3).expect("its words"), &[7, 8, 9]);
        assert_eq!(arena.word(at.offset(2).expect("in range")), Ok(9));
    }

    #[test]
    fn no_record_straddles_a_chunk_and_a_chunk_never_moves() {
        let mut arena = Arena::new();
        let first = arena.alloc(4).expect("room");
        let before = arena.chunk(first.chunk()).expect("its chunk").as_ptr();
        let mut last = first;
        for _ in 0..2_000 {
            last = arena.alloc(5).expect("room");
            let written = u32::try_from(arena.chunk(last.chunk()).expect("its chunk").len()).expect("a chunk's length");
            assert!(last.word() + 5 <= written);
        }
        assert!(last.chunk() > first.chunk(), "the arena grew past its first chunk");
        assert_eq!(arena.chunk(first.chunk()).expect("its chunk").as_ptr(), before);
    }

    #[test]
    fn no_shared_chunk_writes_past_a_packed_word() {
        let mut arena = Arena::new();
        for _ in 0..3 {
            let at = arena.alloc(CHUNK_WORDS / 2).expect("room");
            assert!(at.word() + CHUNK_WORDS / 2 <= CHUNK_WORDS);
        }
    }

    #[test]
    fn a_read_past_what_was_written_is_refused() {
        let mut arena = Arena::new();
        let at = arena.alloc(2).expect("room");
        assert!(arena.words(at, 3).is_err());
        assert!(arena.word(Address::new(9, 0).expect("in range")).is_err());
        assert!(arena.words(Address::new(at.chunk(), CHUNK_WORDS - 1).expect("in range"), 4).is_err());
        assert!(arena.words(at, u32::MAX).is_err());
    }

    #[test]
    fn a_run_longer_than_a_chunk_gets_a_chunk_of_its_own() {
        let mut arena = Arena::new();
        let small = arena.alloc(3).expect("room");
        let long = CHUNK_WORDS + 7;
        let at = arena.alloc(long).expect("its own chunk");
        assert_eq!(at.word(), 0);
        assert_ne!(at.chunk(), small.chunk());
        assert_eq!(arena.chunk(at.chunk()).expect("its chunk").len(), long as usize);
        arena.words_mut(at, long).expect("its words")[long as usize - 1] = 5;
        assert_eq!(arena.words(at, long).expect("its words")[long as usize - 1], 5);
        let after = arena.alloc(2).expect("room");
        assert_ne!(after.chunk(), at.chunk(), "nothing shares an oversize run's chunk");
    }

    fn pool() -> ArenaChunks {
        ArenaChunks::new(|_| None)
    }

    #[test]
    fn a_pool_entry_is_its_length_then_its_bytes() {
        let mut chunks = pool();
        let at = chunks.intern("héllo").expect("room");
        let bytes = ArenaRead::string_chunk(&chunks, at.chunk()).expect("a string chunk");
        let start = at.word() as usize;
        assert_eq!(bytes[start..start + 4], 6u32.to_le_bytes(), "its length in bytes");
        assert_eq!(&bytes[start + 4..start + 10], "héllo".as_bytes());
        assert_eq!(chunks.entry_text(at), Ok("héllo".as_bytes()));
        let empty = chunks.intern("").expect("room");
        assert_eq!(chunks.entry_text(empty), Ok("".as_bytes()));
        assert!(empty.word().is_multiple_of(4) && at.word().is_multiple_of(4), "an entry starts on a word");
    }

    #[test]
    fn one_text_is_one_entry() {
        let mut chunks = pool();
        let first = chunks.intern("fn f() {}").expect("room");
        assert_eq!(chunks.intern("fn f() {}"), Ok(first));
        assert_ne!(chunks.intern("fn g() {}"), Ok(first));
    }

    #[test]
    fn a_text_longer_than_a_string_chunk_gets_a_chunk_of_its_own() {
        let mut chunks = pool();
        let long = "x".repeat(STRING_CHUNK_BYTES as usize + 3);
        let at = chunks.intern(&long).expect("room");
        assert_eq!(chunks.entry_text(at), Ok(long.as_bytes()));
        let short = chunks.intern("y").expect("room");
        assert_eq!(chunks.entry_text(short), Ok("y".as_bytes()));
        assert_ne!(short.chunk(), at.chunk(), "nothing shares an oversize text's chunk");
    }

    #[test]
    fn a_built_text_ref_is_written_for_each_cell_over_one_entry_for_each_text() {
        let mut chunks = pool();
        let name = chunks.built_text_ref(KindId(16), "name").expect("room");
        let again = chunks.built_text_ref(KindId(16), "name").expect("room");
        assert_ne!(again, name, "a TextRef for each cell that names it");
        let other = chunks.built_text_ref(KindId(17), "name").expect("room");
        let entry = chunks.intern("name").expect("room");
        for (at, kind) in [(name, KindId(16)), (again, KindId(16)), (other, KindId(17))] {
            assert_eq!(chunks.text_ref_at(at), Ok(TextRef::Whole { kind, entry }), "one entry");
        }
        assert_eq!(chunks.text_holds(entry), Ok(4), "held by each TextRef and by intern's caller");
        assert_eq!(chunks.resolve_text(name), Ok("name".as_bytes()));
    }

    #[test]
    fn an_entry_address_past_its_chunk_is_refused() {
        let mut chunks = pool();
        let at = chunks.intern("ab").expect("room");
        assert!(chunks.entry_text(Address::new(at.chunk() + 1, 0).expect("an address")).is_err(), "no chunk");
        assert!(chunks.entry_text(Address::new(at.chunk(), 2).expect("an address")).is_err(), "inside a word");
    }

    #[test]
    fn a_read_s_word_and_text_ref_chunks_start_at_the_first_chunk_s_words_and_each_next_one_doubles() {
        let mut arena = ArenaChunks::new(|_| None);
        let entry = arena.intern("x").expect("a source");
        let mut writer = ParsedWriter::new(&mut arena);
        let read = writer.open_read(entry).expect("its side record");
        let text = TextRef::Slice { kind: crate::types::KindId(1), entry, offset: 0, len: 1 };
        for _ in 0..CHUNK_WORDS {
            writer.text_ref(&text).expect("a TextRef");
            RecordSpace::alloc(&mut writer, 2).expect("a record's words");
        }
        writer.chunks_mut().hold(read).expect("a holder of the read");
        writer.finish(entry, None).expect("the read's end");
        let sizes = |words: bool| -> Vec<usize> {
            arena.chunks.iter().flatten().filter_map(|chunk| match chunk {
                ArenaChunk::Words { mem, .. } if words => Some(mem.len()),
                ArenaChunk::TextRefs { mem, .. } if !words => Some(mem.len()),
                _ => None,
            }).collect()
        };
        let doubling = |sizes: Vec<usize>| sizes.iter().zip(sizes.iter().skip(1)).all(|(&one, &next)| next == (2 * one).min(CHUNK_WORDS as usize));
        for (what, sizes) in [("word", sizes(true)), ("TextRef", sizes(false))] {
            assert_eq!(sizes.first(), Some(&(FIRST_CHUNK_WORDS as usize)), "the first {what} chunk: {sizes:?}");
            assert!(sizes.len() > 5 && doubling(sizes.clone()), "each next {what} chunk doubles the last, up to a shared chunk's words: {sizes:?}");
        }
    }

    mod resolving {
        use super::super::{Address, ArenaChunks, ArenaError, ArenaRead, ParsedWriter, TextRef};
        use crate::types::KindId;

        const KIND: KindId = KindId(1);

        /// An arena holding a read of each of `sources`, its own side record
        /// held, whose `TextRefs` are `refs`, each `(source, offset, length)` a
        /// slice of that source and `(source, u32::MAX, _)` the whole of it:
        /// the arena, and the address of each `TextRef`.
        fn read(sources: &[&str], refs: &[(usize, u32, u32)]) -> (ArenaChunks, Vec<Address>) {
            let mut arena = ArenaChunks::new(|_| None);
            let entries: Vec<Address> = sources.iter().map(|text| arena.intern(text).expect("a source")).collect();
            let mut written = Vec::new();
            for (n, &entry) in entries.iter().enumerate() {
                let mut writer = ParsedWriter::new(&mut arena);
                let read = writer.open_read(entry).expect("its side record");
                for &(source, offset, len) in refs.iter().filter(|(source, ..)| *source == n) {
                    let text = if offset == u32::MAX { TextRef::Whole { kind: KIND, entry: entries[source] } } else { TextRef::Slice { kind: KIND, entry: entries[source], offset, len } };
                    written.push(writer.text_ref(&text).expect("a TextRef"));
                }
                writer.chunks_mut().hold(read).expect("a holder of the read");
                writer.finish(entry, None).expect("the read's end");
            }
            (arena, written)
        }

        #[test]
        fn a_text_ref_resolves_to_its_bytes_of_its_entry_ascii_non_ascii_and_astral() {
            let source = "fn é() { \"日本🎉\" }";
            let (arena, at) = read(&[source], &[(0, 0, 2), (0, 3, 2), (0, 11, 6), (0, 17, 4), (0, u32::MAX, 0)]);
            let texts: Vec<&[u8]> = at.iter().map(|&at| arena.resolve_text(at).expect("resolved")).collect();
            assert_eq!(texts, ["fn", "é", "日本", "🎉", source].map(str::as_bytes));
            assert_eq!(arena.entry_text(arena.text_ref_at(at[0]).expect("a TextRef").entry()), Ok(source.as_bytes()));
        }

        #[test]
        fn an_empty_source_and_a_zero_width_span_resolve_to_nothing() {
            let (arena, at) = read(&["", "abc"], &[(0, u32::MAX, 0), (0, 0, 0), (1, 2, 0)]);
            assert_eq!(at.iter().map(|&at| arena.resolve_text(at)).collect::<Vec<_>>(), [Ok("".as_bytes()), Ok("".as_bytes()), Ok("".as_bytes())]);
        }

        #[test]
        fn an_extended_slice_resolves_a_70000_byte_block_comment() {
            let comment = format!("/*{}*/", "x".repeat(69_996));
            let source = format!("fn f() {{}}\n{comment}\n");
            let (arena, at) = read(&[&source], &[(0, 10, 70_000)]);
            assert_eq!(arena.text_ref_at(at[0]).map(|text| text.words()), Ok(4), "a slice past 65,533 bytes takes the extended form");
            assert_eq!(arena.resolve_text(at[0]), Ok(comment.as_bytes()));
        }

        #[test]
        fn an_offset_past_its_entry_and_a_span_splitting_a_character_are_refused() {
            let (arena, at) = read(&["fn é() {}"], &[(0, 8, 4), (0, 4, 1), (0, u32::MAX - 1, 2)]);
            for at in at {
                assert!(matches!(arena.resolve_text(at), Err(ArenaError::Malformed { what: "TextRef slice", .. })), "{at:?}");
            }
        }

        /// `text-resolution.json`, the fixture the TypeScript resolver is
        /// pinned to: the reads its sources and `TextRefs` make, the address of
        /// each source's entry and each `TextRef`, and the `TextRef` chunk's
        /// written words, each `TextRef`'s text, or null for one refused.
        #[test]
        fn the_shared_resolution_fixture_is_written_and_resolved_as_it_holds() {
            let fixture: serde_json::Value = serde_json::from_str(include_str!("arena/text-resolution.json")).expect("the fixture parses");
            let number = |value: &serde_json::Value| u32::try_from(value.as_u64().expect("a number")).expect("a u32");
            let sources: Vec<&str> = fixture["sources"].as_array().expect("sources").iter().map(|text| text.as_str().expect("a text")).collect();
            let refs = fixture["refs"].as_array().expect("refs");
            let spec: Vec<(usize, u32, u32)> = refs.iter().map(|text| (number(&text["source"]) as usize, text.get("offset").map_or(u32::MAX, number), text.get("length").map_or(0, number))).collect();
            let (arena, at) = read(&sources, &spec);
            let chunk = at[0].chunk();
            let words = arena.text_ref_chunk(chunk).expect("the TextRef chunk");
            let actual = serde_json::json!({
                "entries": at.iter().map(|&at| arena.text_ref_at(at).expect("a TextRef").entry().0).collect::<Vec<_>>(),
                "at": at.iter().map(|at| at.0).collect::<Vec<_>>(),
                "words": words,
                "texts": at.iter().map(|&at| arena.resolve_text(at).ok().map(crate::utf8::string)).collect::<Vec<_>>(),
            });
            let expected = serde_json::json!({
                "entries": refs.iter().map(|text| text["entry"].clone()).collect::<Vec<_>>(),
                "at": refs.iter().map(|text| text["at"].clone()).collect::<Vec<_>>(),
                "words": fixture["words"].clone(),
                "texts": refs.iter().map(|text| text["text"].clone()).collect::<Vec<_>>(),
            });
            assert_eq!(actual, expected, "{actual}");
        }

        #[test]
        #[cfg(feature = "read-debug-checks")]
        fn an_interior_address_is_refused_under_read_debug_checks() {
            let (arena, at) = read(&["fn f() {}"], &[(0, 3, 1), (0, 0, 2), (0, u32::MAX, 0)]);
            for interior in [Address(at[0].0 + 1), Address(at[0].0 + 2), Address(at[1].0 + 2), Address(at[2].0 + 1)] {
                assert!(matches!(arena.text_ref_at(interior), Err(ArenaError::Malformed { what: "TextRef address", .. })), "{interior:?}");
            }
            assert!(matches!(arena.resolve_text(Address(at[1].0 + 1)), Err(ArenaError::Malformed { what: "TextRef address", .. })));
            assert_eq!(at.iter().map(|&at| arena.resolve_text(at).expect("a TextRef starts there")).collect::<Vec<_>>(), [b"f".as_slice(), b"fn", b"fn f() {}"]);
        }

        #[test]
        fn an_address_past_the_written_words_is_refused() {
            let (arena, at) = read(&["fn f() {}"], &[(0, 3, 1), (0, 0, 2)]);
            assert!(matches!(arena.text_ref_at(Address(at[1].0 + 3)), Err(ArenaError::OutOfBounds { .. })), "past the written words");
            assert!(matches!(arena.text_ref_at(Address::new(0, 1).expect("an address")), Err(ArenaError::OutOfBounds { .. })), "a unit's chunk holds no TextRefs");
        }
    }
}
