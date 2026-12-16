//! A read owns one contiguous spelling. Parsed coordinates stay in the
//! input's byte space even after the owner publishes a default render.
//! Keep the displaced input between the common ends for those coordinates.
//! A request for the original contiguous view consumes the output in place.

use std::sync::{Arc, Mutex, OnceLock};

use super::{Address, ArenaChunk, ArenaChunks, ArenaRead};

#[derive(Debug)]
pub(super) struct Backing {
    input: OnceLock<Vec<u8>>,
    output: Mutex<Vec<u8>>,
    prefix: usize,
    suffix: usize,
    input_len: usize,
    output_len: usize,
    capacity: usize,
}

const HEAD: usize = super::source::HEAD_BYTES as usize;
/// A read's string meta ends with three byte counts for JavaScript:
/// common prefix, common suffix and length of the published spelling.
pub(super) const READ_META_BYTES: usize = super::count::CELLS_META_BYTES + 12;

impl Backing {
    fn publish(input: &[u8], output: &[u8]) -> Option<Self> {
        let input_len = input.len();
        let output_len = output.len();
        let length = u32::try_from(output_len).ok()?;
        let prefix = common(input, output, false);
        if prefix == input_len && prefix == output_len {
            return None;
        }
        let suffix = common(&input[prefix..], &output[prefix..], true);
        let displaced = &input[prefix..input_len - suffix];
        // Scattered writes must never turn the undo bytes into a second file.
        if displaced.len() > input_len / 8 {
            return None;
        }
        let mut bytes =
            Vec::with_capacity(HEAD + (output_len + displaced.len()).next_multiple_of(4));
        bytes.extend_from_slice(&length.to_le_bytes());
        bytes.extend_from_slice(output);
        bytes.extend_from_slice(displaced);
        let capacity = bytes.capacity();
        Some(Self {
            input: OnceLock::new(),
            output: Mutex::new(bytes),
            prefix,
            suffix,
            input_len,
            output_len,
            capacity,
        })
    }

    pub(super) fn byte_len(&self) -> usize {
        self.capacity + std::mem::size_of::<Self>()
    }

    pub(super) fn input(&self) -> &[u8] {
        self.input.get_or_init(|| {
            let mut bytes = std::mem::take(
                &mut *self
                    .output
                    .lock()
                    .unwrap_or_else(std::sync::PoisonError::into_inner),
            );
            let start = HEAD + self.prefix;
            let end = HEAD + self.output_len;
            let removed = self.input_len - self.prefix - self.suffix;
            // Move the displaced input before the suffix, then close the gap.
            bytes[end - self.suffix..].rotate_right(removed);
            bytes.copy_within(end - self.suffix.., start);
            bytes.truncate(HEAD + self.input_len);
            bytes.resize(HEAD + self.input_len.next_multiple_of(4), 0);
            bytes[..HEAD].copy_from_slice(&crate::types::narrow(self.input_len).to_le_bytes());
            bytes
        })
    }
}

fn common(a: &[u8], b: &[u8], reverse: bool) -> usize {
    let n = a.len().min(b.len());
    let (a, b) = if reverse {
        (&a[a.len() - n..], &b[b.len() - n..])
    } else {
        (&a[..n], &b[..n])
    };
    if reverse {
        let same = a
            .rchunks_exact(64)
            .zip(b.rchunks_exact(64))
            .take_while(|(x, y)| x == y)
            .count()
            * 64;
        same + a[..n - same]
            .iter()
            .zip(&b[..n - same])
            .rev()
            .take_while(|(x, y)| x == y)
            .count()
    } else {
        let same = a
            .as_chunks::<64>()
            .0
            .iter()
            .zip(b.as_chunks::<64>().0)
            .take_while(|(x, y)| x == y)
            .count()
            * 64;
        same + a[same..]
            .iter()
            .zip(&b[same..])
            .take_while(|(x, y)| x == y)
            .count()
    }
}

impl ArenaChunks {
    /// Only the owner of the entire read can replace its private byte
    /// allocation. Pool entries, other roots and borrowed records never move.
    #[cfg_attr(
        not(feature = "napi-bindings"),
        allow(dead_code, reason = "the addon publishes after spelling line endings")
    )]
    pub(crate) fn publish_render(&mut self, root: Address, output: &[u8]) {
        if !self.read_record(root) {
            return;
        }
        let Ok(side) =
            super::side_of(self, root).and_then(|at| super::side::SideFacts::read(self, at))
        else {
            return;
        };
        let (None, Some(read), Some(text)) = (side.parent, side.read, side.at) else {
            return;
        };
        let Ok(Some((_, list))) = super::replaced_list_of_read(self, read) else {
            return;
        };
        if list.0 == 0 || super::read_source(self, read) != Ok(text.entry()) {
            return;
        }
        self.publish_entry(text.entry(), output);
    }

    fn publish_entry(&mut self, entry: Address, output: &[u8]) {
        let Ok(input) = self.entry_text(entry) else {
            return;
        };
        let next = Backing::publish(input, output);
        let Some(Some(current)) = self.chunks.get_mut(entry.chunk() as usize) else {
            return;
        };
        let (ArenaChunk::Bytes {
            cells,
            parsed: true,
            ..
        }
        | ArenaChunk::Published { cells, .. }) = current
        else {
            return;
        };
        if cells.len() != READ_META_BYTES || entry.word() != 0 {
            return;
        }
        let bounds = next.as_ref().map_or([0; 3], |value| {
            [value.prefix, value.suffix, value.output_len]
        });
        // SAFETY: the arena is exclusively borrowed, no JavaScript runs,
        // and the count words and all published byte ranges are untouched.
        let meta = unsafe { cells.slice_mut() };
        for (word, count) in meta[super::count::CELLS_META_BYTES..]
            .as_chunks_mut::<4>()
            .0
            .iter_mut()
            .zip(bounds)
        {
            word.copy_from_slice(&crate::types::narrow(count).to_le_bytes());
        }
        let Some(next) = next else {
            // A subsequent edit can discard a very large insertion. Its
            // capacity must not follow the shorter original indefinitely.
            let ArenaChunk::Published { backing, .. } = current else {
                return;
            };
            let Some(bytes) = backing.input.get_mut() else {
                return;
            };
            bytes.shrink_to_fit();
            self.bytes -= backing.capacity - bytes.capacity();
            backing.capacity = bytes.capacity();
            return;
        };
        let next = ArenaChunk::Published {
            backing: Box::new(next),
            cells: Arc::clone(cells),
        };
        self.bytes = self.bytes - current.byte_len() + next.byte_len();
        *current = next;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::{count::Held, TextRef};
    use crate::types::KindId;

    #[test]
    fn clearing_a_large_edit_releases_its_capacity_and_bounds_displaced_bytes() {
        let mut chunks = ArenaChunks::new(|_| None);
        let input = "fn f() {}";
        let at = chunks.read_source(input).unwrap();
        let baseline = chunks.allocated_bytes();
        chunks.publish_entry(at, b"entirely different");
        assert_eq!(chunks.allocated_bytes(), baseline);
        let inserted = format!("{}{}", " ".repeat(1 << 20), input);
        chunks.publish_entry(at, inserted.as_bytes());
        assert!(chunks.allocated_bytes() >= inserted.len());
        chunks.publish_entry(at, input.as_bytes());
        assert!(chunks.allocated_bytes() < baseline + 256);
        assert_eq!(chunks.entry_text(at).unwrap(), input.as_bytes());
        chunks.release(Held::Text(at), false).unwrap();
        assert_eq!(chunks.allocated_bytes(), 0);
    }

    #[test]
    fn shifted_spans_and_restoration_cover_partial_words_and_utf8_boundaries() {
        let input = "αβγδ🦀".repeat(60);
        for at in (0..=input.len()).filter(|&n| input.is_char_boundary(n)) {
            let end = input.len().min(at + 8);
            let mut out = input.as_bytes().to_vec();
            out.splice(at..end, [1, 2, 3]);
            let backing = Backing::publish(input.as_bytes(), &out).unwrap();
            assert_eq!(backing.prefix, at);
            assert_eq!(backing.suffix, input.len() - end);
            assert_eq!(&backing.input()[HEAD..HEAD + input.len()], input.as_bytes());
        }
    }

    #[test]
    fn a_publication_is_reversible_without_a_second_source_or_a_changed_address() {
        let mut chunks = ArenaChunks::new(|_| None);
        let input = "fn a() { x(λ); }\r\n";
        let at = chunks.read_source(input).unwrap();
        let other = chunks.read_source(input).unwrap();
        let pooled = chunks.intern(input).unwrap();
        let before = chunks.allocated_bytes();
        let leaf = TextRef::Slice {
            kind: KindId(1),
            entry: at,
            offset: 11,
            len: 2,
        };
        for out in [
            input.replace('x', "/* 🦀 */ x"),
            input.replace('λ', "y"),
            input.replace('x', ""),
        ] {
            chunks.publish_entry(at, out.as_bytes());
            let Some(ArenaChunk::Published { backing, .. }) = &chunks.chunks[at.chunk() as usize]
            else {
                panic!("no publication")
            };
            let bytes = backing.output.lock().unwrap();
            assert_eq!(&bytes[HEAD..HEAD + out.len()], out.as_bytes());
            assert!(backing.input.get().is_none());
            drop(bytes);
            assert_eq!(chunks.text_of(leaf).unwrap(), "λ".as_bytes());
            assert_eq!(chunks.entry_text(at).unwrap(), input.as_bytes());
            assert!(backing.output.lock().unwrap().is_empty());
            assert_eq!(chunks.entry_text(other).unwrap(), input.as_bytes());
            chunks.publish_entry(pooled, out.as_bytes());
            assert_eq!(chunks.entry_text(pooled).unwrap(), input.as_bytes());
        }
        assert!(chunks.allocated_bytes() > before);
        for at in [at, other, pooled] {
            chunks.release(Held::Text(at), false).unwrap();
        }
        assert_eq!(chunks.allocated_bytes(), 0);
    }
}
