//! Publication: a print's output kept as a text of the pool, and the records
//! and leaves a tree kept unchanged moved onto it. A print that says where
//! its text landed (`spacing::Placed`) copied each unchanged subtree's
//! bytes as they are, so each record and leaf under it names the same bytes
//! in the output, displaced as its subtree's root is. JavaScript writes the
//! records an edit changed or built, from the places the print recorded.

use super::cell::{record_cells, Lists};
use super::count::Held;
use super::side::{span_place, RowFields};
use super::{Address, ArenaChunks, ArenaError, ArenaRead, Cell, TextRef};
use crate::byte_facts::ByteFacts;
use crate::line_endings::BreakSpelling;
use crate::spacing::Placed;
use crate::types::Span;

/// A span or a leaf's `TextRef` to write anew: where its words lie, and what
/// they say once moved.
type Move = (Address, TextRef);

impl ArenaChunks {
    /// Keeps `out`, the output of a print that left `placed`, as a text of
    /// the pool with one hold for the caller and the facts of its bytes,
    /// those of each source's bytes it copied, and remembers what the print
    /// copied for `move_to_output`. None, and nothing kept, for a print that
    /// wrote a line break inside a token of its own, whose facts no source
    /// says.
    ///
    /// # Errors
    ///
    /// What the pool refuses a text.
    pub fn keep_output(&mut self, out: &[u8], mut placed: Placed, spelling: BreakSpelling) -> Result<Option<Address>, ArenaError> {
        if placed.token_breaks {
            return Ok(None);
        }
        placed.copies.sort_unstable_by_key(|copy| (copy.from, copy.len));
        let facts = self.output_facts(&placed, spelling);
        placed.sort();
        let entry = self.pool_entry(out)?;
        self.hold_text(entry)?;
        self.keep_facts(entry, facts);
        self.placed = Some((entry, placed));
        Ok(Some(entry))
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

    /// Lets go of what the last print copied (`keep_output`).
    pub fn forget_output(&mut self) {
        self.placed = None;
    }

    /// Moves onto the output at `to`, the last one kept (`keep_output`), each
    /// subtree a record of `records` roots and the leaf of each `TextRef` of
    /// `leaves`: every span and leaf slice under them that lies in the bytes
    /// its root names, by the displacement of the copy that holds the root's
    /// bytes, each giving up its hold of the text it named for one of the
    /// output. Each of `written` is a leaf the print wrote anew, by the
    /// address of the cell that names it and the bytes of the output that
    /// are its own: the cell gets a `TextRef` of those bytes in place of the
    /// one it named. Each of `joined` is a changed record the print wrote
    /// through its holder's slice: the answer holds, for each in turn,
    /// where the first and the last byte of its base slice lie in the
    /// output, which bound its own bytes there (`Placed::ends_moved`). None,
    /// and nothing changed, when `to` is not that output, when the print
    /// copied one of the first in more than one piece, in no piece or in
    /// two places, for a cell that names no leaf or bytes past the output,
    /// and for a joined record an end of which the print did not copy.
    ///
    /// # Errors
    ///
    /// What reading the records refuses, before anything changes, and what
    /// the arena refuses a new `TextRef`.
    pub fn move_to_output(&mut self, to: Address, records: &[Address], leaves: &[Address], written: &[[u32; 3]], joined: &[Address]) -> Result<Option<Vec<[u32; 2]>>, ArenaError> {
        let Some((_, placed)) = self.placed.as_ref().filter(|(entry, _)| *entry == to) else { return Ok(None) };
        let len = u32::try_from(self.entry_text(to)?.len()).map_err(|_| ArenaError::Full)?;
        let mut ends = Vec::with_capacity(joined.len());
        for &record in joined {
            let Some((_, TextRef::Slice { entry, offset, len, .. }, _)) = span_place(self, super::side_of(self, record)?)? else { return Ok(None) };
            let from = self.entry_text(entry)?.as_ptr() as usize + offset as usize;
            let Some(out) = placed.ends_moved(from, len as usize) else { return Ok(None) };
            let (Ok(start), Ok(end)) = (u32::try_from(out.start), u32::try_from(out.end)) else { return Ok(None) };
            ends.push([start, end]);
        }
        let mut named = Vec::with_capacity(written.len());
        for &[cell, start, end] in written {
            let (kind, text, changed) = match Cell::decode(super::CellWord(self.word(Address(cell))?), self)? {
                Cell::Leaf { kind, text, changed } => (kind, text, changed),
                Cell::Text { text } => (crate::types::KindId::BLANK, text, crate::slot::ChangedEdges::default()),
                _ => return Ok(None),
            };
            if start > end || end > len {
                return Ok(None);
            }
            named.push((Address(cell), text, changed, TextRef::Slice { kind, entry: to, offset: start, len: end - start }));
        }
        let mut moves = Vec::new();
        for &root in records {
            if !self.subtree_moves(root, to, placed, &mut moves)? {
                return Ok(None);
            }
        }
        for &leaf in leaves {
            if !self.leaf_moves(leaf, to, placed, &mut moves)? {
                return Ok(None);
            }
        }
        self.hold_text_more(to, u32::try_from(moves.len()).map_err(|_| ArenaError::Full)?)?;
        for (at, text) in moves {
            let gone = self.rewrite_text_ref(at, &text)?;
            self.release(Held::Text(gone.entry()), false)?;
        }
        for (cell, old, changed, text) in named {
            let new = self.write_text_ref(&text)?;
            let word = super::CellWord::of(new, changed).map_err(|_| ArenaError::Malformed { what: "leaf TextRef address", word: new.0 })?;
            self.words_mut(cell, 1)?[0] = word.0;
            self.release(Held::Text(old), false)?;
        }
        Ok(Some(ends))
    }

    /// Where the `len` bytes at `offset` of the text at `entry` lie in the
    /// output `placed` is of, when one copy holds them; a place for no bytes
    /// is the one the byte before it or the one at it moved to.
    fn displaced(&self, placed: &Placed, entry: Address, offset: u32, len: u32) -> Result<Option<u32>, ArenaError> {
        let from = self.entry_text(entry)?.as_ptr() as usize + offset as usize;
        let out = match len {
            0 => placed.moved(from, 1).map(|out| out.start).or_else(|| Some(placed.moved(from.checked_sub(1)?, 1)?.end)),
            _ => placed.moved(from, len as usize).map(|out| out.start),
        };
        Ok(out.and_then(|out| u32::try_from(out).ok()))
    }

    /// Adds to `moves` the leaf whose `TextRef` is at `leaf`, a slice of
    /// another text than the output at `to`, moved as its own bytes are;
    /// false when `placed` holds those bytes in no one copy. Any other leaf
    /// moves nothing.
    fn leaf_moves(&self, leaf: Address, to: Address, placed: &Placed, moves: &mut Vec<Move>) -> Result<bool, ArenaError> {
        let TextRef::Slice { kind, entry, offset, len } = self.text_ref_at(leaf)? else { return Ok(true) };
        if entry == to {
            return Ok(true);
        }
        let Some(out) = self.displaced(placed, entry, offset, len)? else { return Ok(false) };
        moves.push((leaf, TextRef::Slice { kind, entry: to, offset: out, len }));
        Ok(true)
    }

    /// Adds to `moves` each span and leaf slice of the subtree at `root`
    /// that lies in the bytes `root` names, moved as those are; false when
    /// `placed` holds those bytes in no one copy. A root that names bytes
    /// of the output at `to` already, or none, moves nothing. An entry a
    /// record's side holds of the same text outside those bytes, an `ERROR`
    /// before or after the root, moves as its own bytes are, and makes the
    /// answer false when no one copy holds them: it is written only beside
    /// a holder that names the text it is of.
    fn subtree_moves(&self, root: Address, to: Address, placed: &Placed, moves: &mut Vec<Move>) -> Result<bool, ArenaError> {
        let Some((_, TextRef::Slice { entry, offset, len, .. }, _)) = span_place(self, super::side_of(self, root)?)? else { return Ok(true) };
        if entry == to {
            return Ok(true);
        }
        let Some(out) = self.displaced(placed, entry, offset, len)? else { return Ok(false) };
        let within = |text: TextRef| match text {
            TextRef::Slice { kind, entry: of, offset: at, len: many } if of == entry && at >= offset && at + many <= offset + len => Some(TextRef::Slice { kind, entry: to, offset: at - offset + out, len: many }),
            _ => None,
        };
        let mut records = vec![root];
        while let Some(at) = records.pop() {
            if let Some((place, text, changed)) = span_place(self, super::side_of(self, at)?)? {
                if changed {
                    return Ok(false);
                }
                moves.extend(within(text).map(|moved| (place, moved)));
            }
            let mut cells = Vec::new();
            if let Some(shape) = self.record_layout(at, self.header_kind(at)?)? {
                record_cells(self, at, shape, Lists::Items, |_, _, word| {
                    cells.push(word);
                    Ok(())
                })?;
            }
            if let (_, _, Some(rows)) = RowFields::of_record(self, at)? {
                for row in rows.cells().filter(|row| row.0 != 0) {
                    for held in RowFields::row_cells(self, row)? {
                        let outside = |text: TextRef| matches!(text, TextRef::Slice { entry: of, .. } if of == entry) && within(text).is_none();
                        let moved = match Cell::decode(held, self)? {
                            Cell::Child { at, .. } if span_place(self, super::side_of(self, at)?)?.is_some_and(|(_, text, _)| outside(text)) => self.subtree_moves(at, to, placed, moves)?,
                            Cell::Leaf { text, .. } | Cell::NamedLeaf { text, .. } | Cell::Text { text } if outside(self.text_ref_at(text)?) => self.leaf_moves(text, to, placed, moves)?,
                            _ => {
                                cells.push(held);
                                true
                            }
                        };
                        if !moved {
                            return Ok(false);
                        }
                    }
                }
            }
            for cell in cells {
                match Cell::decode(cell, self)? {
                    Cell::Child { at, .. } => records.push(at),
                    Cell::Leaf { text, .. } | Cell::NamedLeaf { text, .. } | Cell::Text { text } => moves.extend(within(self.text_ref_at(text)?).map(|moved| (text, moved))),
                    Cell::Absent | Cell::Unit { .. } => {}
                }
            }
        }
        Ok(true)
    }
}
