//! The native writer of a built arena: entries placed as JavaScript's
//! builders place them, in the chunks the store holds, each with its count.
//! The native record sink writes native nodes through it.

use std::sync::Arc;

use super::cell::{flag, header, CellWord, ListCell, LINK_WORDS};
use super::count::OWNED;
use super::memory::{ChunkMem, ChunkUnit};
use super::{Address, ArenaError, ArenaChunks, CHUNK_WORDS, FIRST_CHUNK_WORDS, LONG_RUN_WORDS};
use crate::types::{KindId, Span};

/// The chunk entries of one form are appended to.
struct Open<T: ChunkUnit> {
    chunk: u32,
    mem: Arc<ChunkMem<T>>,
    used: u32,
}

impl<T: ChunkUnit> Open<T> {
    fn fits(&self, len: u32) -> bool {
        self.used.checked_add(len).is_some_and(|end| end as usize <= self.mem.len())
    }
}

/// Writes a read's records into the chunk a built arena keeps open for its
/// reads: each entry reserved with a count of one and lent to be written in
/// place, a record the open chunk has no room for opening the next, and a
/// record past a chunk's words taking a chunk of its own. The builders' own
/// open chunk is left as it is.
pub struct ParsedWriter<'a> {
    chunks: &'a mut ArenaChunks,
    spans: Vec<std::ops::Range<Address>>,
    open: Option<usize>,
    naming: u32,
    read: Option<Address>,
    /// The records the walk wrote and no run names: what lay inside a unit.
    unwritten: Vec<Address>,
    /// The read's entry starts, which its end writes (`keep_starts`).
    starts: Option<Vec<u32>>,
    /// The `TextRef` chunks the read wrote into, each of which it counts once.
    text_refs: Vec<u32>,
    /// The pool entry of the read's source, its `TextRef`s' entry.
    source: Option<Address>,
}

/// Where a read's writer took the words of a record.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Taken {
    Open,
    Opened,
    Own,
}

impl<'a> ParsedWriter<'a> {
    /// A writer appending to the chunk `chunks` has open for reads.
    pub fn new(chunks: &'a mut ArenaChunks) -> Self {
        Self { chunks, spans: Vec::new(), open: None, naming: 0, read: None, unwritten: Vec::new(), starts: None, text_refs: Vec::new(), source: None }
    }

    /// The addresses the writer's records lie in, one range for each run of
    /// chunks it wrote in turn.
    #[must_use]
    pub fn spans(&self) -> Vec<std::ops::Range<Address>> {
        self.spans.clone()
    }

    /// One more side record the writer wrote names the read's own side
    /// record.
    pub fn names_read(&mut self) {
        self.naming += 1;
    }

    /// Writes the read's own side record, naming the source's entry
    /// `source`, before any record of the read (`SideRecord::of_read`), and
    /// answers its address. It takes the count `ArenaChunks::intern` took of
    /// the entry.
    ///
    /// # Errors
    ///
    /// What the arena refuses the side record's words for.
    pub fn open_read(&mut self, source: Address, breaks_lf: bool) -> Result<Address, ArenaError> {
        let read = super::SideRecord::of_read(source, breaks_lf).write_in(self)?;
        self.read = Some(read);
        self.source = Some(source);
        Ok(read)
    }

    /// The chunks this writer writes into.
    pub fn chunks_mut(&mut self) -> &mut ArenaChunks {
        self.chunks
    }

    /// Writes `text` into the engine's open `TextRef` chunk for the read
    /// (`ArenaChunks::write_text_ref`), and answers its address. The read
    /// counts each chunk it writes into once, from its first `TextRef` there,
    /// and its end lists them (`finish`).
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for a writer with no read open
    /// (`open_read`), and what writing the `TextRef` refuses.
    pub fn text_ref(&mut self, text: &super::TextRef) -> Result<Address, ArenaError> {
        if self.read.is_none() {
            return Err(ArenaError::Unwritable("a TextRef no read counts"));
        }
        let at = self.chunks.write_text_ref(text)?;
        if self.text_refs.last() != Some(&at.chunk()) {
            self.chunks.hold_text(at)?;
            self.text_refs.push(at.chunk());
        }
        Ok(at)
    }

    /// The read's `TextRef` of `kind` naming the bytes `span` of its source
    /// (`slice`), written into a `TextRef` chunk (`text_ref`).
    ///
    /// # Errors
    ///
    /// What `slice` and `text_ref` refuse.
    pub fn read_text_ref(&mut self, kind: KindId, span: Span) -> Result<Address, ArenaError> {
        self.text_ref(&self.slice(kind, span)?)
    }

    /// The slice of kind `kind` of the read's source's entry that spans
    /// `span`.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for a writer with no read open and a span
    /// that ends before it starts.
    /// The layout of a record of `kind`, none for a kind with no record
    /// shape.
    pub(super) fn shape(&self, kind: KindId) -> Option<super::RecordShape> {
        (self.chunks.shape)(kind)
    }

    pub fn slice(&self, kind: KindId, span: Span) -> Result<super::TextRef, ArenaError> {
        let entry = self.source.ok_or(ArenaError::Unwritable("a TextRef no read counts"))?;
        let len = span.end.checked_sub(span.start).ok_or(ArenaError::Unwritable("a span that ends before it starts"))?;
        Ok(super::TextRef::Slice { kind, entry, offset: span.start, len })
    }

    /// The read's entry starts, which its end writes beside its spans.
    pub fn keep_starts(&mut self, starts: Option<Vec<u32>>) {
        self.starts = starts;
    }

    /// Ends the read of the source's entry `source` whose root's record is
    /// `root`: it writes the side record of the read's spans, starts and
    /// `TextRef` chunks, which the read's own side record names
    /// (`SideRecord::fill_spans_and_starts`), the root's one count becomes
    /// its handle's, and each side record that names the read's own side
    /// record holds a count of it in place of the writer's, so the read's
    /// source, spans, starts, `TextRefs` and replaced ranges live as long as
    /// one of its records does. A read whose end is refused before any count
    /// leaves the writer is given back as `abandon` gives back a refused one,
    /// and a writer that opened no read gives back the count
    /// `ArenaChunks::intern` took of `source`, as `abandon` does.
    ///
    /// # Errors
    ///
    /// What writing the side record, filling the read's side record's word
    /// and handing the root to its handle refuse, each once the read is
    /// given back, and what giving it back refuses; then what reaching the
    /// read's side record's and the unwritten records' counts refuses, which
    /// only a count table the writer did not leave as it wrote can.
    pub fn finish(mut self, source: Address, root: Option<Address>) -> Result<(), ArenaError> {
        if let Err(refusal) = self.end(root) {
            return self.abandon(source).and(Err(refusal));
        }
        if let Some(read) = self.read {
            self.chunks.hold_more(read, self.naming)?;
            self.chunks.release(super::count::Held::Side(read), false)?;
        } else {
            self.chunks.release(super::count::Held::Text(source), false)?;
        }
        for record in self.unwritten {
            self.chunks.release(super::count::Held::Record(record), false)?;
        }
        Ok(())
    }

    /// What `finish` does that may be refused while every count the read
    /// took is still the writer's: the side record of the read's spans,
    /// starts and `TextRef` chunks, written and named by the read's own side
    /// record, then the root's one count handed to its handle, which is
    /// refused before it changes the count.
    fn end(&mut self, root: Option<Address>) -> Result<(), ArenaError> {
        if let Some(read) = self.read {
            let mut ends = super::SideRecord { spans: self.spans(), starts: self.starts.take(), text_refs: std::mem::take(&mut self.text_refs), ..super::SideRecord::default() };
            let written = ends.write_in(self).and_then(|written| super::SideRecord::fill_spans_and_starts(self, read, written));
            self.text_refs = std::mem::take(&mut ends.text_refs);
            written?;
        }
        root.map_or(Ok(()), |root| self.chunks.hand_to_handle(root))
    }

    /// Gives back what a refused read placed: each entry it wrote, which no
    /// holder names yet, its count of each `TextRef` chunk it wrote into, and
    /// the count `write_source` took of the source's entry `source`, which a
    /// read that opened its side record had handed it. Entries an earlier
    /// read placed in the same chunk stay; a chunk left with nothing live is
    /// freed.
    ///
    /// # Errors
    ///
    /// What reaching an entry's, a chunk's or the source's count refuses.
    pub fn abandon(self, source: Address) -> Result<(), ArenaError> {
        for span in self.spans {
            self.chunks.retire_placed(span)?;
        }
        for chunk in self.text_refs {
            self.chunks.release(super::count::Held::Text(Address::new(chunk, 0).ok_or(ArenaError::Full)?), false)?;
        }
        self.chunks.release(super::count::Held::Text(source), false)
    }

    /// The record at `at` is named by no run, and is released once the
    /// read's counts are in (`ParsedWriter::finish`).
    pub(crate) fn leaves_unwritten(&mut self, at: Address) {
        self.unwritten.push(at);
    }

    /// The record of `words` words at `at` among the writer's spans, as
    /// `taken`: in the chunk open for reads, the open span goes on; in a
    /// chunk opened for reads, it goes on when that chunk is the next
    /// number after the one it left, whose rest no read writes again; in a
    /// chunk of its own, it is a span of its own, the open chunk staying
    /// open. A span ends where its last chunk's addresses do at most.
    fn note(&mut self, at: Address, words: u32, taken: Taken) {
        let end = Address(at.0 + words.min(CHUNK_WORDS - at.word()));
        let goes_on = self.open.filter(|&open| match taken {
            Taken::Open => self.spans[open].end == at,
            Taken::Opened => Address(self.spans[open].end.0 - 1).chunk() + 1 == at.chunk(),
            Taken::Own => false,
        });
        if let Some(open) = goes_on {
            self.spans[open].end = end;
        } else {
            if taken != Taken::Own {
                self.open = Some(self.spans.len());
            }
            self.spans.push(at..end);
        }
    }
}

impl super::ArenaRead for ParsedWriter<'_> {
    fn chunk(&self, n: u32) -> Option<&[u32]> {
        super::ArenaRead::chunk(&*self.chunks, n)
    }

    fn string_chunk(&self, n: u32) -> Option<&[u8]> {
        super::ArenaRead::string_chunk(&*self.chunks, n)
    }

    fn chunk_kind(&self, n: u32) -> Option<super::ChunkKind> {
        super::ArenaRead::chunk_kind(&*self.chunks, n)
    }

    fn text_ref_chunk(&self, n: u32) -> Option<&[u32]> {
        super::ArenaRead::text_ref_chunk(&*self.chunks, n)
    }
}

impl super::RecordSpace for ParsedWriter<'_> {

    fn alloc(&mut self, words: u32) -> Result<Address, ArenaError> {
        let open = self.chunks.reads.and_then(|(chunk, used)| Some((chunk, used, u32::try_from(self.chunks.words_mem(chunk)?.len()).ok()?)));
        let (at, taken) = match open {
            _ if words > CHUNK_WORDS => (Address::new(self.chunks.alloc_parsed_words(words)?, 0), Taken::Own),
            Some((chunk, used, len)) if used + words <= len => {
                self.chunks.reads = Some((chunk, used + words));
                (Address::new(chunk, used), Taken::Open)
            }
            _ => {
                let chunk = self.chunks.alloc_parsed_words(super::next_limit(open.map(|(.., len)| len), super::FIRST_CHUNK_WORDS, CHUNK_WORDS, words))?;
                self.chunks.reads = Some((chunk, words));
                (Address::new(chunk, 0), Taken::Opened)
            }
        };
        let at = at.ok_or(ArenaError::Full)?;
        self.note(at, words, taken);
        self.chunks.place(at, 1)?;
        Ok(at)
    }

    fn words_mut(&mut self, at: Address, len: u32) -> Result<&mut [u32], ArenaError> {
        self.chunks.words_mut(at, len)
    }
}

/// Writes entries into a built arena's chunks: records, runs, side records
/// and link records into word chunks, leaf entries into string chunks.
pub struct BuiltWriter<'a> {
    chunks: &'a mut ArenaChunks,
    words: Option<Open<u32>>,
}

impl BuiltWriter<'_> {
    /// The chunks this writer writes into.
    pub fn chunks_mut(&mut self) -> &mut ArenaChunks {
        self.chunks
    }
}

impl super::ArenaRead for BuiltWriter<'_> {
    fn chunk(&self, n: u32) -> Option<&[u32]> {
        super::ArenaRead::chunk(&*self.chunks, n)
    }

    fn string_chunk(&self, n: u32) -> Option<&[u8]> {
        super::ArenaRead::string_chunk(&*self.chunks, n)
    }

    fn chunk_kind(&self, n: u32) -> Option<super::ChunkKind> {
        super::ArenaRead::chunk_kind(&*self.chunks, n)
    }

    fn text_ref_chunk(&self, n: u32) -> Option<&[u32]> {
        super::ArenaRead::text_ref_chunk(&*self.chunks, n)
    }

    fn released(&self, at: Address) -> bool {
        super::ArenaRead::released(&*self.chunks, at)
    }

    fn parsed_chunk(&self, n: u32) -> bool {
        super::ArenaRead::parsed_chunk(&*self.chunks, n)
    }

    fn read_entry(&self, at: Address) -> bool {
        super::ArenaRead::read_entry(&*self.chunks, at)
    }

    fn freed(&self, n: u32) -> bool {
        super::ArenaRead::freed(&*self.chunks, n)
    }
}

impl<'a> BuiltWriter<'a> {
    /// A writer appending records to fresh word chunks of `chunks`, and leaf
    /// entries to its open string chunk, past what any builder wrote there.
    pub fn new(chunks: &'a mut ArenaChunks) -> Self {
        Self { chunks, words: None }
    }

    /// `words` placed at a fresh address holding `count`.
    ///
    /// # Errors
    ///
    /// What the store refuses a new chunk for.
    pub fn place(&mut self, words: &[u32], count: u8) -> Result<Address, ArenaError> {
        self.place_in(words, count, false)
    }

    /// `words` placed at a fresh address holding `count`: in the open chunk
    /// while it has the room, else in a new one, double the last from
    /// `FIRST_CHUNK_WORDS` up to `CHUNK_WORDS` (`next_limit`); and, `own` or
    /// past a shared chunk's words, at the start of a chunk sized to them,
    /// which leaves the open one open.
    fn place_in(&mut self, words: &[u32], count: u8, own: bool) -> Result<Address, ArenaError> {
        let len = u32::try_from(words.len()).map_err(|_| ArenaError::Full)?;
        let at = if own || len > CHUNK_WORDS {
            self.chunks.refuse_native_open()?;
            let made = self.chunks.alloc_own_words(len)?;
            // SAFETY: the writer holds the store's mutable borrow, so no
            // slice of the chunk is live, and a native call runs no
            // JavaScript.
            unsafe { made.mem.slice_mut() }.copy_from_slice(words);
            Address::new(made.chunk, 0)
        } else {
            if !self.words.as_ref().is_some_and(|open| open.fits(len)) {
                self.chunks.refuse_native_open()?;
                let last = self.words.as_ref().and_then(|open| u32::try_from(open.mem.len()).ok());
                let made = self.chunks.alloc_words(super::next_limit(last, FIRST_CHUNK_WORDS, CHUNK_WORDS, len))?;
                self.words = Some(Open { chunk: made.chunk, mem: made.mem, used: 0 });
            }
            let open = self.words.as_mut().ok_or(ArenaError::Full)?;
            let word = open.used;
            open.used += len;
            // SAFETY: as above.
            let chunk = unsafe { open.mem.slice_mut() };
            chunk[word as usize..open.used as usize].copy_from_slice(words);
            Address::new(open.chunk, word)
        }
        .ok_or(ArenaError::Full)?;
        self.chunks.place(at, count)?;
        Ok(at)
    }

    /// A record's words placed at a fresh address: held by its holder's
    /// cell, or, `owned`, by the handle its writer answers.
    ///
    /// # Errors
    ///
    /// As `place`.
    pub fn record(&mut self, words: &[u32], owned: bool) -> Result<Address, ArenaError> {
        self.place(words, if owned { OWNED | 1 } else { 1 })
    }

    /// The list cell of the run `[len, cells]`, held by the cell naming it;
    /// 0 for no items. A run of `LONG_RUN_WORDS` words or more takes a chunk
    /// of its own, which it frees when it is released.
    ///
    /// # Errors
    ///
    /// As `place`.
    pub fn run(&mut self, cells: &[u32]) -> Result<CellWord, ArenaError> {
        if cells.is_empty() {
            return Ok(CellWord(0));
        }
        let mut words = Vec::with_capacity(cells.len() + 1);
        words.push(u32::try_from(cells.len()).map_err(|_| ArenaError::Full)?);
        words.extend_from_slice(cells);
        let own = words.len() >= LONG_RUN_WORDS as usize;
        ListCell::word(self.place_in(&words, 1, own)?)
    }

    /// Holds the record at `at` once more, for a cell that names it, when a
    /// read left it: a built record names it as it names a built child.
    /// False, holding nothing, for any other address.
    ///
    /// # Errors
    ///
    /// What reaching the record's count refuses.
    pub fn hold_read(&mut self, at: Address) -> Result<bool, ArenaError> {
        if !super::ArenaRead::read_entry(&*self.chunks, at) {
            return Ok(false);
        }
        self.chunks.hold(at)?;
        Ok(true)
    }

    /// The link record naming the node of `kind` that `name` names, a node
    /// a read left with no record of its own, held by the cell naming it and
    /// holding its holder's record once more: its holder, then its packed
    /// site there, 0 for its holder's own node, and its byte span.
    ///
    /// # Errors
    ///
    /// `ArenaError::Unwritable` for a holder no read left, whose count a
    /// link's release would drop without the link having taken it, and,
    /// under `read-debug-checks`, for a kind or span the holder's cell at
    /// the site does not give; else as `place`.
    pub fn link(&mut self, kind: KindId, name: crate::types::NodeId, span: Span) -> Result<Address, ArenaError> {
        let words = [header(kind, flag::LINK), name.address(), name.packed_site(), span.start, span.end];
        debug_assert_eq!(words.len(), LINK_WORDS as usize);
        let holder = Address(name.address());
        if !super::ArenaRead::read_entry(&*self.chunks, holder) {
            return Err(ArenaError::Unwritable("a link to a node no read left"));
        }
        if crate::read::DEBUG_READ_CHECKS && name.site().is_some() && super::cell::held_node(&*self.chunks, name)? != (kind, span) {
            return Err(ArenaError::Unwritable("a link whose kind or span is not its holder's cell's"));
        }
        self.chunks.hold(holder)?;
        self.place(&words, 1)
    }

    /// The whole `TextRef` of `kind` naming the pool entry of `text`
    /// (`ArenaChunks::built_text_ref`), held by the one cell naming it.
    ///
    /// # Errors
    ///
    /// What `ArenaChunks::built_text_ref` refuses.
    pub fn text_ref(&mut self, kind: KindId, text: &str) -> Result<Address, ArenaError> {
        self.chunks.built_text_ref(kind, text)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::cell::Cell;
    use crate::arena::count::{strings_written, STRINGS_WRITTEN};
    use crate::arena::source::HEAD_BYTES;
    use crate::arena::{ArenaRead, FIRST_STRING_BYTES, STRING_CHUNK_BYTES};
    use crate::slot::ChangedEdges;

    const NAME: KindId = KindId(16);

    fn store() -> ArenaChunks {
        ArenaChunks::new(|_| None)
    }

    fn written(chunks: &ArenaChunks, chunk: u32) -> u32 {
        strings_written(chunks.strings_of(chunk).expect("a string chunk").1)
    }

    fn length(chunks: &ArenaChunks, chunk: u32) -> usize {
        chunks.strings_of(chunk).expect("a string chunk").0.len()
    }

    fn write_as_javascript(chunks: &ArenaChunks, chunk: u32, text: &str) -> Address {
        let byte = written(chunks, chunk);
        let len = u32::try_from(text.len()).expect("a short text");
        let size = (HEAD_BYTES + len).next_multiple_of(4);
        let (mem, meta) = chunks.strings_of(chunk).expect("a string chunk");
        // SAFETY: the test holds the only references to the chunk.
        let (mem, meta) = unsafe { (mem.slice_mut(), meta.slice_mut()) };
        let start = byte as usize;
        mem[start..start + 4].copy_from_slice(&len.to_le_bytes());
        mem[start + 4..start + 4 + text.len()].copy_from_slice(text.as_bytes());
        meta[STRINGS_WRITTEN..STRINGS_WRITTEN + 4].copy_from_slice(&(byte + size).to_ne_bytes());
        Address::new(chunk, byte).expect("an address")
    }

    fn text_at(chunks: &ArenaChunks, at: Address) -> (KindId, String) {
        let cell = CellWord::of(at, ChangedEdges::default()).expect("a cell word");
        match Cell::decode(cell, chunks).expect("a leaf's TextRef") {
            Cell::Leaf { kind, text, .. } => (kind, crate::utf8::string(chunks.resolve_text(text).expect("its text"))),
            other => panic!("not a leaf: {other:?}"),
        }
    }

    #[test]
    fn the_open_string_chunk_is_answered_while_its_written_bytes_leave_room() {
        let mut chunks = store();
        let first = chunks.open_strings(8).expect("a chunk").chunk;
        assert_eq!(length(&chunks, first), FIRST_STRING_BYTES as usize);
        write_as_javascript(&chunks, first, "abcd");
        assert_eq!(chunks.open_strings(8).expect("the open chunk").chunk, first);
        write_as_javascript(&chunks, first, &"x".repeat(FIRST_STRING_BYTES as usize - 16));
        assert_eq!(written(&chunks, first), FIRST_STRING_BYTES - 4);
        let next = chunks.open_strings(8).expect("the next chunk").chunk;
        assert_ne!(next, first);
        assert_eq!(length(&chunks, next), 2 * FIRST_STRING_BYTES as usize);
        let own = chunks.open_strings(STRING_CHUNK_BYTES + 4).expect("a chunk of its own").chunk;
        assert_eq!(length(&chunks, own), (STRING_CHUNK_BYTES + 4) as usize);
        assert_eq!(chunks.open_strings(8).expect("the open chunk").chunk, next, "a chunk of its own leaves the open one open");
    }

    #[test]
    fn a_native_built_leaf_takes_no_room_in_the_string_chunk_javascript_appends_to() {
        let mut chunks = store();
        let open = chunks.open_strings(8).expect("a chunk").chunk;
        let javascript = write_as_javascript(&chunks, open, "js");
        let native = BuiltWriter::new(&mut chunks).text_ref(NAME, "native").expect("written");
        assert_eq!(text_at(&chunks, native), (NAME, "native".to_owned()));
        assert_ne!(chunks.text_ref_at(native).expect("its TextRef").entry().chunk(), open);
        let after = write_as_javascript(&chunks, open, "after");
        assert_eq!(after, Address::new(open, 8).expect("an address"), "JavaScript appends right past its own entry");
        assert_eq!(chunks.entry_text(javascript), Ok("js".as_bytes()));
        assert_eq!(chunks.entry_text(after), Ok("after".as_bytes()));
    }

    #[test]
    fn on_an_arena_whose_builder_chunks_javascript_opens_the_native_writer_writes_its_leaves_and_refuses_to_open_a_words_chunk() {
        let mut chunks = store();
        chunks.open_builder_chunks_in_javascript();
        let refusal = Err(ArenaError::Unwritable("a native write opens no builder chunk on an arena whose builder chunks JavaScript opens"));
        assert_eq!(BuiltWriter::new(&mut chunks).place(&[1, 2], 1), refusal, "the writer has no words chunk open");
        let native = BuiltWriter::new(&mut chunks).text_ref(NAME, "native").expect("written in chunks of the pool's own");
        assert_eq!(text_at(&chunks, native), (NAME, "native".to_owned()));
    }

    #[test]
    fn on_an_arena_rust_alone_writes_the_native_writer_opens_the_chunks_it_writes_in() {
        let mut chunks = store();
        let leaf = BuiltWriter::new(&mut chunks).text_ref(NAME, "native").expect("written in a chunk it opened");
        assert_eq!(text_at(&chunks, leaf), (NAME, "native".to_owned()));
        let record = BuiltWriter::new(&mut chunks).place(&[1, 2], 1).expect("placed in a chunk it opened");
        assert_ne!(record.chunk(), leaf.chunk());
    }

    fn past(at: Address, words: u32) -> Address {
        Address(at.0 + words)
    }

    fn words_len(chunks: &ArenaChunks, chunk: u32) -> usize {
        chunks.words_mem(chunk).expect("a words chunk").len()
    }

    #[test]
    fn the_writer_s_shared_chunks_start_at_the_first_chunk_s_words_and_each_next_one_doubles() {
        let mut chunks = store();
        let mut writer = BuiltWriter::new(&mut chunks);
        let placed: Vec<Address> = (0..10_000).map(|_| writer.place(&[1, 2, 3], 1).expect("a record")).collect();
        let mut opened: Vec<u32> = Vec::new();
        for at in placed {
            if opened.last() != Some(&at.chunk()) {
                opened.push(at.chunk());
            }
        }
        let lens: Vec<usize> = opened.iter().map(|&chunk| words_len(&chunks, chunk)).collect();
        let doubling: Vec<usize> = (0..5).map(|n| (FIRST_CHUNK_WORDS << n).min(CHUNK_WORDS) as usize).collect();
        assert_eq!(lens, doubling);
    }

    #[test]
    fn a_run_of_long_run_words_or_more_takes_a_chunk_sized_to_it_and_leaves_the_open_one_open() {
        let mut chunks = store();
        let mut writer = BuiltWriter::new(&mut chunks);
        writer.place(&vec![0; CHUNK_WORDS as usize / 2], 1).expect("a record filling a chunk");
        let record = writer.place(&[1, 2], 1).expect("a record opening a full-size chunk");
        let short = writer.run(&vec![0; LONG_RUN_WORDS as usize - 2]).expect("a short run");
        let long = writer.run(&vec![0; LONG_RUN_WORDS as usize - 1]).expect("a long run");
        let after = writer.place(&[3, 4], 1).expect("a record after the runs");
        let short = ListCell::of_word(short, &chunks).expect("the short run").run;
        let long = ListCell::of_word(long, &chunks).expect("the long run").run;
        assert_eq!(short, past(record, 3), "a short run follows the record in the open chunk");
        assert_eq!((long.word(), words_len(&chunks, long.chunk())), (1, LONG_RUN_WORDS as usize), "a long run starts a chunk sized to it");
        assert_eq!(after, past(short, LONG_RUN_WORDS - 2), "the open chunk stays open past the long run");
    }

    #[test]
    fn a_read_s_records_in_its_chunk_and_the_next_number_are_one_span() {
        use crate::arena::RecordSpace;
        let mut chunks = store();
        let earlier = ParsedWriter::new(&mut chunks).alloc(4).expect("an earlier read's record");
        let mut read = ParsedWriter::new(&mut chunks);
        let first = read.alloc(6).expect("a record");
        let filling = read.alloc(crate::arena::FIRST_CHUNK_WORDS - 10).expect("a record filling the chunk");
        let next = read.alloc(6).expect("a record in the next number");
        assert_eq!((first, filling.chunk(), next.chunk()), (past(earlier, 4), first.chunk(), first.chunk() + 1));
        assert_eq!(read.spans(), vec![first..past(next, 6)], "from the read's first record, past the earlier read's, to its last word");
    }

    #[test]
    fn a_chunk_numbered_between_two_of_a_read_s_chunks_parts_its_spans() {
        use crate::arena::RecordSpace;
        let mut chunks = store();
        let earlier = ParsedWriter::new(&mut chunks).alloc(4).expect("an earlier read's record");
        let built = chunks.alloc_words(16).expect("a builder's chunk").chunk;
        let mut read = ParsedWriter::new(&mut chunks);
        let first = read.alloc(6).expect("a record in the open chunk");
        let second = read.alloc(CHUNK_WORDS).expect("a record taking a new chunk");
        assert_eq!((first.chunk(), second.chunk()), (earlier.chunk(), built + 1));
        assert_eq!(read.spans(), vec![first..past(first, 6), second..past(second, CHUNK_WORDS)]);
        let inside = Address::new(built, 0).expect("an address");
        assert!(!read.spans().iter().any(|span| span.contains(&inside)), "no span holds the builder's chunk");
    }

    #[test]
    fn a_record_wider_than_a_chunk_is_a_span_of_its_own_and_the_read_writes_on_where_it_was() {
        use crate::arena::RecordSpace;
        let mut chunks = store();
        let mut read = ParsedWriter::new(&mut chunks);
        let first = read.alloc(6).expect("a record");
        let wide = read.alloc(CHUNK_WORDS + 1).expect("a record of its own chunk");
        let after = read.alloc(6).expect("a record after it");
        assert_eq!((wide.word(), after), (0, past(first, 6)));
        let spans = read.spans();
        assert_eq!(spans, vec![first..past(after, 6), wide..past(wide, CHUNK_WORDS)], "the wide record's span ends where its chunk's addresses do");
        let next = ParsedWriter::new(&mut chunks).alloc(6).expect("the next read's record");
        assert!(!spans.iter().any(|span| span.contains(&next)), "the next read writes on past the read's spans");
    }

    #[test]
    fn a_read_on_a_reused_lower_number_starts_a_span_there() {
        use crate::arena::RecordSpace;
        let mut chunks = store();
        let freed = chunks.alloc_words(16).expect("a builder's chunk").chunk;
        let mut read = ParsedWriter::new(&mut chunks);
        let first = read.alloc(CHUNK_WORDS).expect("a full chunk");
        let lower = Address::new(freed, 0).expect("an address");
        read.note(lower, 6, Taken::Opened);
        assert_eq!(read.spans(), vec![first..past(first, CHUNK_WORDS), lower..past(lower, 6)], "a chunk numbered below the last is not the next number");
    }
}
