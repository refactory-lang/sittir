//! A built arena image a test writes, in the form JavaScript's builders
//! write one: word, `TextRef` and string chunks numbered from 1, records and
//! link records in word chunks, `TextRef`s in `TextRef` chunks, pool
//! entries in string chunks.

use super::cell::{flag, with_kind, CellWord, ListCell, LINK_WORDS};
use super::{Address, ArenaRead, ChunkKind, TextRef, CHUNK_WORDS};
use crate::slot::ChangedEdges;
use crate::types::{KindId, Span};

enum ImageChunk {
    Words(Vec<u32>),
    TextRefs(Vec<u32>),
    Bytes(Vec<u8>),
}

/// A built arena whose chunks a test appends to.
pub(crate) struct BuiltImage {
    chunks: Vec<Option<ImageChunk>>,
    kind_bits: u32,
}

impl BuiltImage {
    pub(crate) fn new(kind_bits: u32) -> Self {
        Self { chunks: vec![None], kind_bits }
    }

    fn header(&self, kind: KindId, high: u32) -> u32 {
        with_kind(kind, self.kind_bits).expect("a kind the width holds") | high << self.kind_bits
    }

    pub(crate) fn address(chunk: usize, offset: usize) -> Address {
        Address::new(u32::try_from(chunk).expect("a chunk number"), u32::try_from(offset).expect("an offset")).expect("an address")
    }

    /// A new word chunk holding no words yet, which `record_in` writes to by
    /// its number whatever chunks are opened after it.
    pub(crate) fn open_chunk(&mut self) -> usize {
        self.chunks.push(Some(ImageChunk::Words(Vec::new())));
        self.chunks.len() - 1
    }

    /// `words` at the end of the last word chunk, or in a chunk of their own
    /// when the last chunk is a string chunk or has no room.
    pub(crate) fn words(&mut self, words: &[u32]) -> Address {
        let fits = matches!(self.chunks.last(), Some(Some(ImageChunk::Words(last))) if last.len() + words.len() <= CHUNK_WORDS as usize);
        let chunk = if fits { self.chunks.len() - 1 } else { self.open_chunk() };
        self.words_in(chunk, words)
    }

    /// `words` at the end of word chunk `chunk`.
    fn words_in(&mut self, chunk: usize, words: &[u32]) -> Address {
        let Some(Some(ImageChunk::Words(held))) = self.chunks.get_mut(chunk) else { panic!("chunk {chunk} is no word chunk") };
        let at = Self::address(chunk, held.len());
        held.extend_from_slice(words);
        at
    }

    /// The pool entry of `text`: its length word, then its bytes padded to
    /// a word.
    pub(crate) fn entry(&mut self, text: &str) -> Address {
        let mut bytes = u32::try_from(text.len()).expect("a text length").to_le_bytes().to_vec();
        bytes.extend_from_slice(text.as_bytes());
        bytes.resize(bytes.len().next_multiple_of(4), 0);
        let n = self.chunks.len() - 1;
        if let Some(Some(ImageChunk::Bytes(last))) = self.chunks.last_mut() {
            let at = Self::address(n, last.len());
            last.extend_from_slice(&bytes);
            return at;
        }
        self.chunks.push(Some(ImageChunk::Bytes(bytes)));
        Self::address(self.chunks.len() - 1, 0)
    }

    /// `text` at the end of the last `TextRef` chunk, or in a chunk of its
    /// own when the last chunk holds no `TextRef`s.
    pub(crate) fn text_ref(&mut self, text: &TextRef) -> Address {
        let mut words = vec![0; text.words() as usize];
        text.write(&mut words);
        let n = self.chunks.len() - 1;
        if let Some(Some(ImageChunk::TextRefs(last))) = self.chunks.last_mut() {
            let at = Self::address(n, last.len());
            last.extend_from_slice(&words);
            return at;
        }
        self.chunks.push(Some(ImageChunk::TextRefs(words)));
        Self::address(self.chunks.len() - 1, 0)
    }

    /// A record of `kind` `words` long, its cells at their built words.
    pub(crate) fn record(&mut self, kind: KindId, words: u32, cells: &[(u32, u32)]) -> Address {
        let image = self.record_words(kind, words, cells);
        self.words(&image)
    }

    /// A record as `record` writes it, at the end of word chunk `chunk`.
    pub(crate) fn record_in(&mut self, chunk: usize, kind: KindId, words: u32, cells: &[(u32, u32)]) -> Address {
        let image = self.record_words(kind, words, cells);
        self.words_in(chunk, &image)
    }

    fn record_words(&self, kind: KindId, words: u32, cells: &[(u32, u32)]) -> Vec<u32> {
        let mut image = vec![0; words as usize];
        image[0] = self.header(kind, 0);
        for &(word, cell) in cells {
            image[word as usize] = cell;
        }
        image
    }

    /// The link record of the node `name` names, a node a read left with
    /// no record of its own: its holder, then its packed site there, 0 for
    /// its holder's own node, and its byte span.
    pub(crate) fn link(&mut self, kind: KindId, name: crate::types::NodeId, span: Span) -> Address {
        let words: [u32; LINK_WORDS as usize] = [self.header(kind, flag::LINK), name.address(), name.packed_site(), span.start, span.end];
        self.words(&words)
    }

    /// The list cell of a run holding `items`, in a chunk of its own when it
    /// does not fit the last one.
    pub(crate) fn run(&mut self, items: &[u32]) -> u32 {
        let mut run = vec![u32::try_from(items.len()).expect("a list length")];
        run.extend_from_slice(items);
        let at = if run.len() > CHUNK_WORDS as usize {
            self.chunks.push(Some(ImageChunk::Words(run)));
            Self::address(self.chunks.len() - 1, 0)
        } else {
            self.words(&run)
        };
        ListCell::word(at).expect("a run a list cell holds").0
    }
}

/// The built cell naming `at`, with the edges `changed`.
pub(crate) fn built_cell(at: Address, changed: ChangedEdges) -> u32 {
    CellWord::of(at, changed).expect("an address a built cell holds").0
}

/// The built cell of a unit of `kind`.
pub(crate) fn unit_cell(kind: KindId) -> u32 {
    CellWord::unit(kind).expect("a kind a unit cell holds").0
}

impl ArenaRead for BuiltImage {
    fn chunk(&self, n: u32) -> Option<&[u32]> {
        match self.chunks.get(n as usize)? {
            Some(ImageChunk::Words(words)) => Some(words),
            _ => None,
        }
    }

    fn string_chunk(&self, n: u32) -> Option<&[u8]> {
        match self.chunks.get(n as usize)? {
            Some(ImageChunk::Bytes(bytes)) => Some(bytes),
            _ => None,
        }
    }

    fn text_ref_chunk(&self, n: u32) -> Option<&[u32]> {
        match self.chunks.get(n as usize)? {
            Some(ImageChunk::TextRefs(words)) => Some(words),
            _ => None,
        }
    }

    fn chunk_kind(&self, n: u32) -> Option<ChunkKind> {
        match self.chunks.get(n as usize)? {
            _ if n == 0 => Some(ChunkKind::Units),
            Some(ImageChunk::Words(_)) => Some(ChunkKind::Words),
            Some(ImageChunk::TextRefs(_)) => Some(ChunkKind::TextRefs),
            Some(ImageChunk::Bytes(_)) => Some(ChunkKind::Strings),
            None => None,
        }
    }
}
