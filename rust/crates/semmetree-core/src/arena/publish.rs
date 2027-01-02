//! A print's output kept as a text of the pool, with the facts of its bytes.

use super::{Address, ArenaChunks, ArenaError, ArenaRead};
use crate::byte_facts::ByteFacts;
use crate::line_endings::BreakSpelling;
use crate::spacing::{Copied, Placed};
use crate::types::Span;

/// The output a print left in the pool (`ArenaChunks::keep_output`): its
/// entry, one hold of which is the caller's, and whether the print copied
/// some bytes of a source to two places, as those of a node that stands
/// twice: only the bytes of its holder there tell which place is whose.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct KeptOutput {
    pub entry: Address,
    pub copied_twice: bool,
}

impl ArenaChunks {
    /// Keeps `out`, the output of a print that left `placed`, as a text of
    /// the pool with one hold for the caller and the facts of its bytes,
    /// those of each source's bytes it copied. None, and nothing kept, for a
    /// print that wrote a line break inside a token of its own, whose facts
    /// no source says.
    ///
    /// # Errors
    ///
    /// What the pool refuses a text.
    pub fn keep_output(&mut self, out: &[u8], mut placed: Placed, spelling: BreakSpelling) -> Result<Option<KeptOutput>, ArenaError> {
        if placed.token_breaks {
            return Ok(None);
        }
        placed.copies.sort_unstable_by_key(|copy| (copy.from, copy.len));
        let facts = self.output_facts(&placed, spelling);
        let entry = self.pool_entry(out)?;
        self.hold_text(entry)?;
        self.keep_facts(entry, facts);
        Ok(Some(KeptOutput { entry, copied_twice: share_bytes(&placed.copies) }))
    }

    /// The facts of an output's bytes: those each source keeps of the bytes
    /// `placed` copied from it, which come in the order of their addresses,
    /// where they lie in the output.
    fn output_facts(&self, placed: &Placed, spelling: BreakSpelling) -> ByteFacts {
        let parts = self.facts.iter().filter_map(|(&entry, facts)| Some((self.entry_text(Address(entry)).ok()?, facts))).flat_map(|(text, facts)| {
            let from = text.as_ptr() as usize;
            let first = placed.copies.partition_point(|copy| copy.from < from);
            placed.copies[first..].iter().take_while(move |copy| copy.from + copy.len <= from + text.len()).filter_map(move |copy| {
                let start = u32::try_from(copy.from - from).ok()?;
                Some((facts, Span { start, end: start + u32::try_from(copy.len).ok()? }, u32::try_from(copy.out).ok()?))
            })
        });
        ByteFacts::of_copies(spelling, parts)
    }
}

/// Whether two of `copies`, which come in the order of their source
/// addresses, hold one source byte.
fn share_bytes(copies: &[Copied]) -> bool {
    let mut reached = 0;
    copies.iter().any(|copy| {
        let shares = copy.from < reached;
        reached = reached.max(copy.from + copy.len);
        shares
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn copies_share_bytes_where_one_starts_before_an_earlier_one_ends() {
        let copies = |from: &[(usize, usize)]| from.iter().map(|&(from, len)| Copied { from, out: 0, len }).collect::<Vec<_>>();
        assert!(!share_bytes(&copies(&[(0, 4), (4, 2), (8, 1)])));
        assert!(share_bytes(&copies(&[(0, 4), (0, 4)])));
        assert!(share_bytes(&copies(&[(0, 9), (1, 2), (5, 2)])));
    }
}
