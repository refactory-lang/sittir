//! Arena storage for records: chunks of `u32` words, and a string table of
//! UTF-8 bytes in chunks. Every chunk is native memory, zeroed when it is
//! allocated, at one length for its life, and never moved, so JavaScript
//! reads a chunk in place through an external array buffer (`memory`).
//!
//! [`cell`] encodes and decodes one slot's cell and [`side`] a record's side
//! record. The record writer (`write_record`) writes a native node's
//! records, children before parents. A built record's trivia is outside the arena, in the
//! engine's store of written sides (`trivia_store`), and what a render's
//! prepare fills is in its overlay (`Prepared`). An engine's built records
//! are in its `ArenaChunks`, which JavaScript's builders write.
//!
//! An arena only appends records: no record is freed or moved, so an address
//! names one record for as long as the arena lives, and nothing in a
//! written record changes.

mod admit;
mod borrowed;
mod built;
pub mod count;
#[cfg(test)]
mod built_image;
mod built_write;
pub mod cell;
pub mod hydrate;
pub mod memory;
mod parsed;
mod prep;
mod prepared;
pub mod run_nodes;
mod view;
pub mod side;
pub mod site;
pub mod source;
pub mod text_ref;
mod small;
mod write;

use crate::heap::HeapBytes;
use std::collections::HashMap;
use std::fmt;
use std::sync::Arc;

use crate::types::KindId;

pub use admit::{admit, BodySlot, CellShape, EdgePart, RecordCells, RecordShape};
pub use borrowed::{ArenaRead, BorrowedArena};
pub(crate) use borrowed::{header_side_mask, header_word, record_words, rewrite_layout, set_side_of, side_of};
pub use built::{render_entry_at, render_record_entry, RecordRoot};
pub(crate) use built::{named_root, render_named_at};
pub use built_write::{BuiltWriter, ParsedWriter};
pub use cell::{flag, header_of, kind_field, parsed_tag, with_kind, Cell, CellWord, ListCell, LINK_WORDS};
pub use hydrate::{hydrate_error, hydrate_whole, hydrate_wrapped, parsed_side, row_of as hydrated_row, Draft, HydrateError, HydrateInto, HydrateNode, HydrateSlot, Hydrated, Hydration, Placed};
pub use memory::{ChunkMem, ChunkUnit};
pub use parsed::{aligned_kids, runs_agree, AlignedKids, BackerParity, RecordGrammar};
pub use prep::{own_seat, prepare_root, record_snapshot_edge, seat_through, view_kind_in, CellAt, LayoutAt, PrepareRecord, RecordAt, RecordPrep, SettingAt, SettingOf, SlotAt};
pub use prepared::{PrepPlace, Prepared, PreparedNode, PreparedSlot};
pub use view::{built_leaf_place, checked_record, linked_leaf_place, held_changed, leaf_place, place_of, record_of, row_of, source_root, ParsedRow, RecordCtx, RecordItems, RecordLayout, RecordSlot, RecordView, VerbatimRecord};
pub use write::{LayoutField, Link, Linked, RecordSink, WriteCell, captured_cell, coordinate_cell, leaf_cell, write_list, write_record, write_slot};
pub use run_nodes::{NodeSite, RunNodes, RunTable};
pub use text_ref::TextRef;
pub use side::{read_entry_starts, read_source, replaced_list_of_read, read_spans, replaced_list, Replaced, Row, RowFields, SideRecord, SideSlot, Sides};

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

impl HasRecord for crate::verbatim::VerbatimNode {
    type Record<'a> = VerbatimRecord<'a>;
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

/// The bits of a packed address or string offset below its chunk.
pub const CHUNK_SHIFT: u32 = 14;
pub use crate::record::PARSED_KIND_BITS;
/// The words a shared chunk holds at most, and the bound on a word's index
/// within a packed address.
pub const CHUNK_WORDS: u32 = 1 << CHUNK_SHIFT;
/// The chunks an arena holds at most: the bound a packed address leaves.
pub const MAX_CHUNKS: u32 = 1 << (32 - CHUNK_SHIFT);
/// The words of an arena's first chunk; each later shared chunk doubles it,
/// up to `CHUNK_WORDS`.
const FIRST_CHUNK_WORDS: u32 = 1 << 10;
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

impl HeapBytes for Address {
    fn heap_bytes(&self) -> usize {
        0
    }
}

/// A string in the arena's table: its chunk, its first byte and its length.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct StringRef {
    pub chunk: u32,
    pub byte: u32,
    pub len: u32,
}

impl HeapBytes for StringRef {
    fn heap_bytes(&self) -> usize {
        let Self { chunk: _, byte: _, len: _ } = self;
        0
    }
}

impl StringRef {
    /// The chunk and first byte packed into one word, as a cell holds them:
    /// `chunk << CHUNK_SHIFT | byte`. `None` when either is past what the
    /// packing holds.
    #[must_use]
    pub fn offset(self) -> Option<u32> {
        (self.chunk < MAX_CHUNKS && self.byte < CHUNK_WORDS).then_some(self.chunk << CHUNK_SHIFT | self.byte)
    }

    /// The string a cell's offset and length words name.
    #[must_use]
    pub fn from_offset(offset: u32, len: u32) -> StringRef {
        StringRef { chunk: offset >> CHUNK_SHIFT, byte: offset & (CHUNK_WORDS - 1), len }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ArenaError {
    /// The arena holds `MAX_CHUNKS` chunks already, or a chunk was asked
    /// for at more elements than one holds.
    Full,
    /// Words `[word, word + len)` of `chunk` are not all written.
    OutOfBounds { chunk: u32, word: u32, len: u32 },
    /// Bytes `[byte, byte + len)` of string chunk `chunk` are not all written,
    /// or do not hold UTF-8 on character boundaries.
    BadString(StringRef),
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
    /// A render over arenas lent read-only met the node at `index`, of kind
    /// `kind`, whose record only a write could give it.
    ReadOnly { index: crate::types::NodeIndex, kind: crate::types::KindId },
    /// A list slot holding a leaf at `item`, past the leaf items a list slot
    /// names (`NodeId::SITE_ITEMS`).
    LeafItemPastNames { item: u32 },
    /// The parent of the row starting at word `word` of the run of the record
    /// at `holder`, asked of a row named on its own: a row's parent is known
    /// only from the node a walk reached it through.
    RowParentUnknown { holder: Address, word: u32 },
    /// An inner side written to a node of the kind `kind` names that is not
    /// empty (`engine::refuses_inner`).
    NotEmpty { kind: &'static str },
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
            ArenaError::BadString(at) => {
                write!(f, "bytes {}..{} of string chunk {} are not a string the arena wrote", at.byte, u64::from(at.byte) + u64::from(at.len), at.chunk)
            }
            ArenaError::Malformed { what, word } => write!(f, "{what} {word} is not one a record writer writes"),
            ArenaError::UnknownSlot(key) => write!(f, "the layout names slot `{key}`, which has no stamped cell in its record"),
            ArenaError::Unwritable(what) => write!(f, "a record writer does not write {what}"),
            ArenaError::UnknownKind { kind, name, owner } => f.write_str(&crate::boundary::unknown_kind_named(*kind, *name, owner)),
            ArenaError::Released(at) => write!(f, "the node at {} was released: the chunk its record was in is freed", at.0),
            ArenaError::MissingField(key) => write!(f, "Missing field `{key}`"),
            ArenaError::EmptyList { owner, key } => write!(f, "{} on {owner}.{key}", crate::non_empty::EmptyList),
            ArenaError::ReadOnly { index, kind } => write!(f, "a render over arenas lent read-only met node {} of kind {}, which has no record to read", index.0, kind.0),
            ArenaError::LeafItemPastNames { item } => write!(
                f,
                "a list slot holds a leaf at item {item}, past the {} leaf items a list slot holds in arena storage, whose node names give an item {} bits; object storage holds the list",
                crate::types::NodeId::SITE_ITEMS,
                crate::types::NodeId::ITEM_BITS
            ),
            ArenaError::RowParentUnknown { holder, word } => write!(f, "the row at word {word} of the run of record {} was named on its own, so no walk reached it through its parent", holder.0),
            ArenaError::NotEmpty { kind } => f.write_str(&crate::engine::not_empty(kind)),
        }
    }
}

impl std::error::Error for ArenaError {}

/// A chunk of an arena native code writes, and the elements written of it.
#[derive(Debug)]
struct Chunk<T: ChunkUnit> {
    mem: Arc<ChunkMem<T>>,
    written: u32,
}

impl<T: ChunkUnit> HeapBytes for Chunk<T> {
    fn heap_bytes(&self) -> usize {
        let Self { mem, written: _ } = self;
        crate::heap::ARC_COUNTS + std::mem::size_of::<ChunkMem<T>>() + mem.byte_len()
    }
}

impl<T: ChunkUnit> Chunk<T> {
    fn with_limit(limit: u32) -> Self {
        Self { mem: ChunkMem::zeroed(limit as usize), written: 0 }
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

/// One arena native code writes: word chunks for records and runs, and the
/// string table.
#[derive(Debug)]
pub struct Arena {
    chunks: Vec<Chunk<u32>>,
    /// The shared chunk records are appended to; an oversize run's chunk is
    /// never it.
    open: u32,
    strings: Vec<Chunk<u8>>,
    /// The shared string chunk strings are appended to, once one is.
    open_strings: Option<u32>,
    interned: crate::heap::CountedMap<Box<str>, StringRef, std::collections::hash_map::RandomState>,
    /// The bytes of every text `interned` keys: a key is never removed.
    interned_text: usize,
    kind_bits: u32,
}

impl HeapBytes for Arena {
    fn heap_bytes(&self) -> usize {
        let Self { chunks, open: _, strings, open_strings: _, interned, interned_text, kind_bits: _ } = self;
        chunks.heap_bytes() + strings.heap_bytes() + interned.allocation() + interned_text
    }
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
        Self::with_kind_bits(PARSED_KIND_BITS)
    }

    /// An arena whose kind fields take `kind_bits` bits, its first word
    /// reserved as `new`'s is.
    #[must_use]
    pub fn with_kind_bits(kind_bits: u32) -> Self {
        let mut first = Chunk::with_limit(FIRST_CHUNK_WORDS);
        first.extend(1);
        Self { chunks: vec![first], open: 0, strings: Vec::new(), open_strings: None, interned: crate::heap::CountedMap::default(), interned_text: 0, kind_bits }
    }

    /// The bits the kind fields this arena writes take.
    #[must_use]
    pub fn kind_bits(&self) -> u32 {
        self.kind_bits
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

    /// `text` in the string table, written once however often it is stored.
    pub fn intern(&mut self, text: &str) -> Result<StringRef, ArenaError> {
        if let Some(&at) = self.interned.get(text) {
            return Ok(at);
        }
        let len = u32::try_from(text.len()).map_err(|_| ArenaError::Full)?;
        if len > MOST_CHUNK_UNITS {
            return Err(ArenaError::Full);
        }
        let chunk = if len > STRING_CHUNK_BYTES {
            let chunk = next_chunk(&self.strings)?;
            self.strings.push(Chunk::with_limit(len));
            chunk
        } else {
            match self.open_strings {
                Some(open) if self.strings[open as usize].room() >= len => open,
                open => {
                    let limit = next_limit(open.map(|open| self.strings[open as usize].limit()), FIRST_STRING_BYTES, STRING_CHUNK_BYTES, len);
                    let chunk = next_chunk(&self.strings)?;
                    self.strings.push(Chunk::with_limit(limit));
                    self.open_strings = Some(chunk);
                    chunk
                }
            }
        };
        let bytes = &mut self.strings[chunk as usize];
        let byte = bytes.extend(len);
        bytes.written_mut()[byte as usize..].copy_from_slice(text.as_bytes());
        let at = StringRef { chunk, byte, len };
        self.interned.insert(text.into(), at);
        self.interned_text += text.len();
        Ok(at)
    }

    /// The string at `at`.
    pub fn text(&self, at: StringRef) -> Result<&str, ArenaError> {
        ArenaRead::text(self, at)
    }
}

/// Where a parsed tree's records are written: an arena that reserves the
/// words of one entry and lends them to be written in place.
pub trait RecordSpace: ArenaRead {
    /// The bits a record's header keeps its kind in.
    fn kind_bits(&self) -> u32;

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
    fn kind_bits(&self) -> u32 {
        Arena::kind_bits(self)
    }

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

    fn string_chunk(&self, n: u32) -> Option<&[u8]> {
        self.strings.get(n as usize).map(Chunk::written)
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
    /// `parsed` for a chunk a read took for its records.
    Words { mem: Arc<ChunkMem<u32>>, counts: count::CountTable, parsed: bool },
    /// `parsed` for a chunk a read took for its sources.
    Bytes {
        mem: Arc<ChunkMem<u8>>,
        cells: Arc<ChunkMem<u8>>,
        #[cfg_attr(not(feature = "napi-bindings"), allow(dead_code, reason = "only the addon answers a read's sources chunk"))]
        parsed: bool,
    },
    /// The engine's `TextRefs`, which every read and build writes into: its
    /// words, and its meta, a string chunk's: its count and the words
    /// written; `strings` the string chunks its `TextRefs`' entries lie in,
    /// each of which it holds one count of.
    TextRefs { refs: NewChunk<u32>, strings: Vec<u32> },
}

impl ArenaChunk {
    fn byte_len(&self) -> usize {
        match self {
            ArenaChunk::Words { mem, counts, .. } => mem.byte_len() + counts.byte_len(),
            ArenaChunk::Bytes { mem, cells, .. } => mem.byte_len() + cells.byte_len(),
            ArenaChunk::TextRefs { refs, .. } => refs.mem.byte_len() + refs.meta.byte_len(),
        }
    }
}

/// The most chunks a built arena holds: a built cell keeps 16 bits for its
/// chunk.
pub const MAX_BUILT_CHUNKS: u32 = 1 << 16;

/// A chunk a built arena made: its number, its memory and its meta
/// (`count`).
#[derive(Debug, Clone)]
pub struct NewChunk<T: ChunkUnit> {
    pub chunk: u32,
    pub mem: Arc<ChunkMem<T>>,
    pub meta: Arc<ChunkMem<u8>>,
    /// The word chunk this one sealed, with its meta now sized for the
    /// entries it holds, when it still lives.
    pub sealed: Option<(u32, Arc<ChunkMem<u8>>)>,
}

/// The record shape of a kind, the grammar's (`EngineGrammar::shape`).
pub type ShapeOf = fn(KindId) -> Option<RecordShape>;

/// What navigation reads of a grammar: each record's shape, its kind bits,
/// and whether a kind is named.
pub type ReadShape = (ShapeOf, u32, fn(KindId) -> bool);

/// The chunks of an engine's built arena: native memory JavaScript's
/// builders ask for one chunk at a time and write records and leaf entries
/// into through external array buffers, with each chunk's counts beside it
/// (`count`). Word and string chunks take their numbers from one count, so a
/// built cell's chunk tells its form; chunk 0 is none, since a cell in it is
/// a unit. A freed chunk's number comes back only once every number has been
/// handed out. The latest chunk of each form up to `CHUNK_WORDS` units is
/// open, and builders append to it; a chunk is freed once it is sealed and
/// holds nothing live. Native code reads every element of a chunk, so an
/// element no builder wrote reads as zero, and every word is untrusted.
#[derive(Debug)]
pub struct ArenaChunks {
    chunks: Vec<Option<ArenaChunk>>,
    kind_bits: u32,
    shape: ShapeOf,
    released: bool,
    open: [Option<u32>; 2],
    free: std::collections::VecDeque<u32>,
    freed: Vec<u32>,
    overflow: HashMap<u32, u32, crate::heap::IndexState>,
    /// The string chunk open for reads' sources, and its bytes used.
    sources: Option<(u32, u32)>,
    /// The words chunk open for reads' records, and its words used.
    reads: Option<(u32, u32)>,
    /// The `TextRef` chunk open for every read and build.
    text_refs: Option<u32>,
    /// The bytes the chunks take, their counts included: what `put` adds,
    /// less what sealing a words chunk saves (`alloc_words`) and what
    /// `drop_chunk` takes off (`allocated_bytes`).
    bytes: usize,
    /// Whether JavaScript opens every chunk builders write in
    /// (`open_builder_chunks_in_javascript`).
    javascript_opens_builder_chunks: bool,
}

impl ArenaChunks {
    /// An arena whose kind fields take `kind_bits` bits and whose records'
    /// shapes are `shape`'s: the grammar's stamps.
    #[must_use]
    pub fn new(kind_bits: u32, shape: ShapeOf) -> Self {
        Self { chunks: vec![None], kind_bits, shape, released: false, open: [None; 2], free: std::collections::VecDeque::new(), freed: Vec::new(), overflow: HashMap::default(), sources: None, reads: None, text_refs: None, bytes: 0, javascript_opens_builder_chunks: false }
    }

    /// A new words chunk of `len` words, zeroed: its number, its memory and
    /// its meta (`count`).
    ///
    /// # Errors
    ///
    /// `ARENA_RELEASED` once released, and `ArenaError::Full` for an empty
    /// chunk, one past `MOST_CHUNK_UNITS` words, or a chunk past every
    /// number a built cell names.
    pub fn alloc_words(&mut self, len: u32) -> Result<NewChunk<u32>, ArenaError> {
        let chunk = self.number(len)?;
        let mem = ChunkMem::zeroed(len as usize);
        let counts = count::CountTable::new(len);
        let meta = Arc::clone(counts.meta());
        self.put(chunk, ArenaChunk::Words { mem: Arc::clone(&mem), counts, parsed: false });
        let sealed = self.opened(0, chunk, len <= CHUNK_WORDS).and_then(|sealed| {
            let Some(Some(ArenaChunk::Words { counts, .. })) = self.chunks.get_mut(sealed as usize) else { return None };
            let unsealed = counts.byte_len();
            let meta = counts.seal()?;
            self.bytes -= unsealed - counts.byte_len();
            Some((sealed, meta))
        });
        Ok(NewChunk { chunk, mem, meta, sealed })
    }

    /// A new words chunk of `len` words for a read's records, zeroed: its
    /// number. The chunk the builders write stays open.
    ///
    /// # Errors
    ///
    /// As `alloc_words`.
    pub fn alloc_parsed_words(&mut self, len: u32) -> Result<u32, ArenaError> {
        let chunk = self.number(len)?;
        self.put(chunk, ArenaChunk::Words { mem: ChunkMem::zeroed(len as usize), counts: count::CountTable::new(len), parsed: true });
        Ok(chunk)
    }

    /// Takes chunk `chunk` into the arena, counting its bytes.
    fn put(&mut self, chunk: u32, built: ArenaChunk) {
        self.bytes += built.byte_len();
        self.chunks[chunk as usize] = Some(built);
    }

    /// Lets go of chunk `chunk`, no longer counting its bytes.
    fn drop_chunk(&mut self, chunk: u32) {
        if let Some(built) = self.chunks.get_mut(chunk as usize).and_then(Option::take) {
            self.bytes -= built.byte_len();
        }
    }

    /// The memory of the words chunk `chunk`.
    pub(crate) fn words_mem(&self, chunk: u32) -> Option<&ChunkMem<u32>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Words { mem, .. })) => Some(mem),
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

    /// The words chunk `chunk` a read wrote: its memory and its meta, its
    /// counts included, shared with the buffers JavaScript reads and counts
    /// its records through; none for any other chunk.
    #[cfg(feature = "napi-bindings")]
    pub(crate) fn parsed_mem(&self, chunk: u32) -> Option<NewChunk<u32>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Words { mem, counts, parsed: true })) => Some(NewChunk { chunk, mem: Arc::clone(mem), meta: Arc::clone(counts.meta()), sealed: None }),
            _ => None,
        }
    }

    /// The string chunk `chunk` a read wrote its sources into: its memory
    /// and its meta, shared as `parsed_mem` shares a words chunk; none for any
    /// other chunk.
    #[cfg(feature = "napi-bindings")]
    pub(crate) fn parsed_string_mem(&self, chunk: u32) -> Option<NewChunk<u8>> {
        matches!(self.chunks.get(chunk as usize), Some(Some(ArenaChunk::Bytes { parsed: true, .. }))).then(|| self.strings_chunk(chunk)).flatten()
    }

    /// The `TextRef` chunk `chunk`: its memory and its meta, shared as
    /// `parsed_mem` shares a words chunk; none for any other chunk.
    #[cfg(feature = "napi-bindings")]
    pub(crate) fn text_refs_mem(&self, chunk: u32) -> Option<NewChunk<u32>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::TextRefs { refs, .. })) => Some(refs.clone()),
            _ => None,
        }
    }

    /// A new string chunk of `len` bytes, zeroed, as `strings_chunk` answers
    /// it.
    fn alloc_bytes(&mut self, len: u32) -> Result<NewChunk<u8>, ArenaError> {
        let chunk = self.number(len)?;
        self.put(chunk, ArenaChunk::Bytes { mem: ChunkMem::zeroed(len as usize), cells: ChunkMem::zeroed(count::CELLS_META_BYTES), parsed: false });
        self.opened(1, chunk, len <= STRING_CHUNK_BYTES);
        self.strings_chunk(chunk).ok_or(ArenaError::OutOfBounds { chunk, word: 0, len })
    }

    /// The string chunk `chunk`: its number, its memory and its meta, its
    /// cell count and the bytes builders wrote into it.
    fn strings_chunk(&self, chunk: u32) -> Option<NewChunk<u8>> {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::Bytes { mem, cells, .. })) => Some(NewChunk { chunk, mem: Arc::clone(mem), meta: Arc::clone(cells), sealed: None }),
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
        self.open[1].and_then(|chunk| self.strings_chunk(chunk)).filter(|open| open.mem.len() - count::strings_written(&open.meta) as usize >= least as usize)
    }

    /// Writes `text` into the open `TextRef` chunk, or a new one when it has
    /// no room, and answers its address; the chunk holds one count of the
    /// string chunk `text`'s entry lies in from its first `TextRef` there. The
    /// chunk's own count is its holders' to take (`hold_text_refs`).
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for an entry no string chunk holds, and
    /// what a new chunk's number refuses.
    pub(crate) fn write_text_ref(&mut self, text: &TextRef) -> Result<Address, ArenaError> {
        let entry = text.entry();
        if self.strings_of(entry.chunk()).is_none() {
            return Err(ArenaError::OutOfBounds { chunk: entry.chunk(), word: entry.word(), len: 1 });
        }
        let words = text.words();
        let chunk = match self.text_refs.filter(|&open| self.text_refs_room(open) >= words) {
            Some(open) => open,
            None => self.alloc_text_refs()?,
        };
        let Some(Some(ArenaChunk::TextRefs { refs, strings })) = self.chunks.get_mut(chunk as usize) else {
            return Err(ArenaError::OutOfBounds { chunk, word: 0, len: words });
        };
        // SAFETY: the arena's mutable borrow is held, so no other slice of
        // the chunk or its meta is live, and a native call runs no JavaScript.
        let (out, meta) = unsafe { (refs.mem.slice_mut(), refs.meta.slice_mut()) };
        let word = count::read_u32(meta, count::STRINGS_WRITTEN);
        text.write(&mut out[word as usize..(word + words) as usize]);
        count::write_u32(meta, count::STRINGS_WRITTEN, word + words);
        let first = !strings.contains(&entry.chunk());
        if first {
            strings.push(entry.chunk());
            self.hold_text(entry)?;
        }
        Address::new(chunk, word).ok_or(ArenaError::Full)
    }

    fn text_refs_room(&self, chunk: u32) -> u32 {
        match self.chunks.get(chunk as usize) {
            Some(Some(ArenaChunk::TextRefs { refs, .. })) => {
                // SAFETY: as `count::strings_written`.
                let written = count::read_u32(unsafe { refs.meta.slice() }, count::STRINGS_WRITTEN);
                u32::try_from(refs.mem.len()).map_or(0, |len| len.saturating_sub(written))
            }
            _ => 0,
        }
    }

    fn alloc_text_refs(&mut self) -> Result<u32, ArenaError> {
        let chunk = self.number(CHUNK_WORDS)?;
        let refs = NewChunk { chunk, mem: ChunkMem::zeroed(CHUNK_WORDS as usize), meta: ChunkMem::zeroed(count::CELLS_META_BYTES), sealed: None };
        self.put(chunk, ArenaChunk::TextRefs { refs, strings: Vec::new() });
        self.text_refs = Some(chunk);
        Ok(chunk)
    }

    /// One more holder counts the `TextRef` chunk `chunk`.
    ///
    /// # Errors
    ///
    /// `ArenaError::OutOfBounds` for a chunk that holds no `TextRefs`.
    pub(crate) fn hold_text_refs(&mut self, chunk: u32) -> Result<(), ArenaError> {
        let Some(Some(ArenaChunk::TextRefs { refs, .. })) = self.chunks.get(chunk as usize) else {
            return Err(ArenaError::OutOfBounds { chunk, word: 0, len: 1 });
        };
        // SAFETY: as `write_text_ref`.
        let meta = unsafe { refs.meta.slice_mut() };
        count::write_u32(meta, 0, count::read_u32(meta, 0) + 1);
        Ok(())
    }

    /// Marks this arena as one whose builder chunks JavaScript opens, as the
    /// addon's engine's is: JavaScript views only the chunks it asked for
    /// (`arenaWords`, `arenaBytes`), so an entry in a chunk native opened is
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
        match u32::try_from(self.chunks.len()).ok().filter(|&n| n < MAX_BUILT_CHUNKS) {
            Some(chunk) => {
                self.chunks.push(None);
                Ok(chunk)
            }
            None => self.free.pop_front().ok_or(ArenaError::Full),
        }
    }

    fn opened(&mut self, form: usize, chunk: u32, shared: bool) -> Option<u32> {
        if !shared {
            return None;
        }
        let sealed = self.open[form].replace(chunk)?;
        self.seal_check(sealed);
        Some(sealed)
    }

    /// The numbers of the chunks freed since the last call, whose buffers
    /// are to be detached.
    pub fn take_freed(&mut self) -> Vec<u32> {
        std::mem::take(&mut self.freed)
    }

    /// Lets go of every chunk, and answers the bytes they took: a record of
    /// the arena renders no more. A buffer over a chunk keeps its memory
    /// until it is collected.
    pub fn release_all(&mut self) -> usize {
        self.released = true;
        self.chunks.clear();
        self.overflow.clear();
        std::mem::take(&mut self.bytes)
    }

    /// The bytes every chunk takes, its counts included.
    #[must_use]
    pub fn allocated_bytes(&self) -> usize {
        self.bytes
    }

    /// The entries builders wrote into the word chunks that are not yet
    /// released. A read's entries are not counted.
    #[must_use]
    pub fn live_entries(&self) -> usize {
        self.chunks
            .iter()
            .flatten()
            .map(|chunk| match chunk {
                ArenaChunk::Words { counts, parsed: false, .. } => counts.live() as usize,
                ArenaChunk::Words { parsed: true, .. } | ArenaChunk::Bytes { .. } | ArenaChunk::TextRefs { .. } => 0,
            })
            .sum()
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
                ArenaChunk::TextRefs { refs, .. } => refs.meta.byte_len(),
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
    fn chunk(&self, n: u32) -> Option<&[u32]> {
        match self.chunks.get(n as usize)? {
            // SAFETY: the store's shared borrow is held for the slice's life;
            // native code writes a built chunk only through the store's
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
            Some(ArenaChunk::TextRefs { refs, .. }) => {
                // SAFETY: as `chunk`.
                let (words, meta) = unsafe { (refs.mem.slice(), refs.meta.slice()) };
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

    fn parsed_chunk(&self, n: u32) -> bool {
        matches!(self.chunks.get(n as usize), Some(Some(ArenaChunk::Words { parsed: true, .. })))
    }

    fn read_entry(&self, at: Address) -> bool {
        match self.chunks.get(at.chunk() as usize) {
            Some(Some(ArenaChunk::Words { counts, parsed: true, .. })) => counts.peek(at.word()).is_ok_and(|byte| byte != 0),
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

    #[test]
    fn borrowed_words_and_utf8_use_the_callers_storage() {
        let first = [0, 7, 11];
        let second = [13, 17];
        let text = "λ🦀".as_bytes();
        let chunks = [first.as_slice(), second.as_slice()];
        let strings = [text];
        let arena = BorrowedArena::new(&chunks, &strings).expect("addressable chunks");
        let at = Address::new(0, 1).expect("address");
        let read = arena.words(at, 2).expect("written words");
        assert_eq!(read, &[7, 11]);
        assert!(std::ptr::eq(read.as_ptr(), first[1..].as_ptr()));
        assert_eq!(arena.word(Address::new(1, 1).expect("address")).expect("word"), 17);
        let value = arena.text(StringRef { chunk: 0, byte: 0, len: 6 }).expect("utf8");
        assert_eq!(value, "λ🦀");
        assert!(std::ptr::eq(value.as_ptr(), text.as_ptr()));
    }

    #[test]
    fn borrowed_storage_checks_written_bounds_and_utf8_on_every_read() {
        let words = [0, 3];
        let invalid_utf8 = [0xff];
        let chunks = [words.as_slice()];
        let strings = [invalid_utf8.as_slice(), "λ".as_bytes()];
        let arena = BorrowedArena::new(&chunks, &strings).expect("addressable chunks");
        assert!(arena.words(Address::new(0, 1).expect("address"), 2).is_err());
        assert!(arena.words(Address::new(1, 0).expect("address"), 1).is_err());
        assert!(arena.words(Address::new(0, 1).expect("address"), u32::MAX).is_err());
        for at in [
            StringRef { chunk: 0, byte: 0, len: 1 },
            StringRef { chunk: 1, byte: 0, len: 1 },
            StringRef { chunk: 1, byte: 1, len: 1 },
            StringRef { chunk: 1, byte: u32::MAX, len: 2 },
            StringRef { chunk: 2, byte: 0, len: 0 },
        ] {
            assert!(arena.text(at).is_err(), "{at:?}");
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

    #[test]
    fn a_string_is_stored_once_and_read_back() {
        let mut arena = Arena::new();
        let first = arena.intern("héllo").expect("room");
        let again = arena.intern("héllo").expect("room");
        assert_eq!(first, again);
        assert_eq!(arena.text(first), Ok("héllo"));
        let other = arena.intern("").expect("room");
        assert_eq!(arena.text(other), Ok(""));
    }

    #[test]
    fn a_string_longer_than_a_string_chunk_gets_its_own() {
        let mut arena = Arena::new();
        let long = "x".repeat(STRING_CHUNK_BYTES as usize + 3);
        let at = arena.intern(&long).expect("room");
        assert_eq!(arena.text(at), Ok(long.as_str()));
        let short = arena.intern("y").expect("room");
        assert_eq!(arena.text(short), Ok("y"));
        assert_ne!(short.chunk, at.chunk, "nothing shares an oversize string's chunk");
    }

    #[test]
    fn every_string_packs_into_a_cell_offset() {
        let mut arena = Arena::new();
        let long = "z".repeat(STRING_CHUNK_BYTES as usize * 3);
        for text in ["a", long.as_str(), "b"] {
            let at = arena.intern(text).expect("room");
            let offset = at.offset().expect("a packed offset");
            assert_eq!(StringRef::from_offset(offset, at.len), at);
        }
    }

    #[test]
    fn a_string_reference_past_the_table_is_refused() {
        let arena = Arena::new();
        assert!(arena.text(StringRef { chunk: 4, byte: 0, len: 1 }).is_err());
        assert!(arena.text(StringRef { chunk: 0, byte: u32::MAX, len: 2 }).is_err());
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
            let mut arena = ArenaChunks::new(9, |_| None);
            let entries: Vec<Address> = sources.iter().map(|text| arena.write_source(&super::super::source::Source { text, breaks_lf: true }).expect("a source")).collect();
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
            let texts: Vec<&str> = at.iter().map(|&at| arena.resolve_text(at).expect("resolved")).collect();
            assert_eq!(texts, ["fn", "é", "日本", "🎉", source]);
            assert_eq!(arena.entry_text(arena.text_ref_at(at[0]).expect("a TextRef").entry()), Ok(source));
        }

        #[test]
        fn an_empty_source_and_a_zero_width_span_resolve_to_nothing() {
            let (arena, at) = read(&["", "abc"], &[(0, u32::MAX, 0), (0, 0, 0), (1, 2, 0)]);
            assert_eq!(at.iter().map(|&at| arena.resolve_text(at)).collect::<Vec<_>>(), [Ok(""), Ok(""), Ok("")]);
        }

        #[test]
        fn an_extended_slice_resolves_a_70000_byte_block_comment() {
            let comment = format!("/*{}*/", "x".repeat(69_996));
            let source = format!("fn f() {{}}\n{comment}\n");
            let (arena, at) = read(&[&source], &[(0, 10, 70_000)]);
            assert_eq!(arena.text_ref_at(at[0]).map(|text| text.words()), Ok(4), "a slice past 65,533 bytes takes the extended form");
            assert_eq!(arena.resolve_text(at[0]), Ok(comment.as_str()));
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
                "texts": at.iter().map(|&at| arena.resolve_text(at).ok()).collect::<Vec<_>>(),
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
            assert_eq!(at.iter().map(|&at| arena.resolve_text(at).expect("a TextRef starts there")).collect::<Vec<_>>(), ["f", "fn", "fn f() {}"]);
        }

        #[test]
        fn an_address_past_the_written_words_is_refused() {
            let (arena, at) = read(&["fn f() {}"], &[(0, 3, 1), (0, 0, 2)]);
            assert!(matches!(arena.text_ref_at(Address(at[1].0 + 3)), Err(ArenaError::OutOfBounds { .. })), "past the written words");
            assert!(matches!(arena.text_ref_at(Address::new(0, 1).expect("an address")), Err(ArenaError::OutOfBounds { .. })), "a unit's chunk holds no TextRefs");
        }
    }
}
