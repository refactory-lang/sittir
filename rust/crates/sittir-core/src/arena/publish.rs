//! Publication: a print's output kept as a text of the pool, and the records
//! and leaves a tree kept unchanged moved onto it. A print that says where
//! its text landed (`spacing::Placed`) copied each unchanged subtree's
//! bytes as they are, so each record and leaf under it names the same bytes
//! in the output, displaced as its subtree's root is. JavaScript writes the
//! records an edit changed or built, from the places the print recorded.
//! The unchanged subtrees move after the print, a bounded part of them at a
//! time (`ArenaChunks::move_on`): each reads the same bytes where it is and
//! where it moves to. An `ERROR` is written only beside a node that names the
//! text the `ERROR` is of, so the two move at once.

use super::cell::{record_cells, Lists};
use super::count::Held;
use super::side::{span_place, RowFields};
use super::{Address, ArenaChunks, ArenaError, ArenaRead, Cell, CellWord, TextRef};
use crate::byte_facts::ByteFacts;
use crate::line_endings::BreakSpelling;
use crate::spacing::Placed;
use crate::types::Span;

/// `len` bytes from `offset` of the text at `entry`, those a record or a leaf
/// names.
#[derive(Debug, Clone, Copy)]
struct Stood {
    entry: Address,
    offset: u32,
    len: u32,
}

/// Where the bytes `stood`, all that one copy of a print took, moved to:
/// they start at `out` of the text at `to`.
#[derive(Debug, Clone, Copy)]
struct Displaced {
    stood: Stood,
    to: Address,
    out: u32,
}

impl Stood {
    /// The bytes `text` names, when it is a slice.
    fn of(text: &TextRef) -> Option<Self> {
        match *text {
            TextRef::Slice { entry, offset, len, .. } => Some(Self { entry, offset, len }),
            TextRef::Whole { .. } => None,
        }
    }

    fn holds(&self, other: &Self) -> bool {
        other.entry == self.entry && other.offset >= self.offset && other.offset + other.len <= self.offset + self.len
    }
}

impl Displaced {
    /// `text` where it moved to, when it lies in the bytes that moved.
    fn moved(&self, text: &TextRef) -> Option<TextRef> {
        let Stood { offset, len, .. } = Stood::of(text).filter(|text| self.stood.holds(text))?;
        Some(TextRef::Slice { kind: text.kind(), entry: self.to, offset: offset - self.stood.offset + self.out, len })
    }
}

/// What a published tree has to move: the root of a subtree, or the
/// `TextRef` of a leaf.
#[derive(Debug, Clone, Copy)]
enum Kept {
    Record(Address),
    Leaf(Address),
}

/// A subtree or leaf that moves, the bytes it names, how they moved, and
/// whether it moves at once with the one before it, whose side holds it.
#[derive(Debug, Clone, Copy)]
struct Root {
    kept: Kept,
    bytes: Stood,
    displaced: Displaced,
    beside: bool,
}

/// A slice to write anew: where its words lie, a leaf's in a `TextRef` chunk
/// or a span in a side record, and what they say once moved.
type Slice = (Address, TextRef);

/// What a published tree is to move onto its output, by address
/// (`ArenaChunks::move_to_output`).
#[derive(Debug, Clone, Copy, Default)]
pub struct Unchanged<'a> {
    /// The roots of the subtrees changed records hold.
    pub records: &'a [Address],
    /// The `TextRef`s of the leaves they hold, in their slots and in their
    /// sides.
    pub leaves: &'a [Address],
    /// The records their sides hold.
    pub beside: &'a [Address],
    /// The roots of the subtrees built records hold.
    pub built_records: &'a [Address],
    /// The `TextRef`s of the leaves they hold.
    pub built_leaves: &'a [Address],
}

/// Subtrees and leaves that move, and one hold of each text they move to.
#[derive(Debug, Default)]
struct Part {
    roots: Vec<Root>,
    held: Vec<Address>,
}

/// What `move_to_output` made ready before it changes anything: what moves at
/// once and the slices of it, what moves later, and for each leaf the print
/// wrote anew its `TextRef` and the word its cell is to hold.
#[derive(Debug, Default)]
struct Staged {
    now: Part,
    slices: Vec<Slice>,
    later: Part,
    written: Vec<(Address, CellWord)>,
}

/// A cell a print wrote its leaf of anew (`ArenaChunks::written_cells`).
type WrittenCell = (Address, u32, Address, crate::slot::ChangedEdges, TextRef);

/// The moves a published tree waits for: its root `owner`, one hold of each
/// text it moves to, the subtrees not begun, the next one last, and the cells
/// not visited of the one begun, whose bytes moved as `under` says. No edit
/// reaches the tree while they wait: it finishes them first
/// (`ArenaChunks::finish_moves`), and they go with the tree.
#[derive(Debug)]
pub(super) struct Moves {
    owner: Address,
    held: Vec<Address>,
    roots: Vec<Root>,
    cells: Vec<CellWord>,
    under: Option<Displaced>,
}

/// How many cells `finish_moves` visits before it writes the slices of them.
const FINISHED_AT_ONCE: usize = 1 << 14;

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

    /// Has what `unchanged` names, of the tree whose root is at `owner`,
    /// move onto the output at `to`, the last one kept (`keep_output`): every
    /// span and leaf slice of a subtree that lies in the bytes its root
    /// names, by the displacement of the copy that holds the root's bytes.
    /// The subtrees move later (`move_on`, `finish_moves`), the leaves and
    /// what the sides of changed records hold now. What a built record holds
    /// that the print did not copy in one piece moves onto a text of its own
    /// (`apart`), since no edit asks for its place in its holder's text. Each
    /// of `written` is a leaf the print wrote anew, by the record or the run
    /// that holds the cell that names it, how many words past its first that
    /// cell is, which can be more than an address counts, and the bytes of
    /// the output that are its own: the cell gets a `TextRef` of those bytes
    /// in place of the one it named. False, and nothing changed, when `to` is
    /// not that output, when the print copied what a changed record holds in
    /// more than one piece, in no piece or in two places, and for a cell that
    /// names no leaf or bytes past the output. Lets go of what that print
    /// copied either way.
    ///
    /// # Errors
    ///
    /// What reading the records refuses, and what the arena refuses a new
    /// `TextRef` or text, each before anything changes.
    pub fn move_to_output(&mut self, owner: Address, to: Address, unchanged: Unchanged<'_>, written: &[[u32; 4]]) -> Result<bool, ArenaError> {
        let Some((_, placed)) = self.placed.take().filter(|(entry, _)| *entry == to) else { return Ok(false) };
        let mut staged = Staged::default();
        let cells = self.stage(to, &placed, unchanged, written, &mut staged);
        let Staged { now, slices, later, written } = staged;
        let Ok(Some(cells)) = cells else {
            self.release_batch(now.held.into_iter().chain(later.held).chain(written.into_iter().map(|(new, _)| new)).map(|at| (Held::Text(at), false)))?;
            return cells.map(|_| false);
        };
        for ((holder, at, ..), (_, word)) in cells.iter().zip(&written) {
            if let Ok(words) = self.words_mut(*holder, at + 1) {
                words[*at as usize] = word.0;
            }
        }
        let moved = self.rewrite(&slices);
        if !later.roots.is_empty() {
            let Part { mut roots, held } = later;
            roots.reverse();
            self.moves.push_back(Moves { owner, held, roots, cells: Vec::new(), under: None });
        }
        let released = self.release_batch(cells.into_iter().map(|(_, _, old, ..)| old).chain(now.held).map(|at| (Held::Text(at), false)));
        debug_assert!(moved.is_ok() && released.is_ok(), "what was checked before was refused: {moved:?} {released:?}");
        Ok(true)
    }

    /// Makes ready into `staged` what `move_to_output` is to change, and
    /// answers the cells of the leaves the print wrote anew; none when the
    /// tree can't stand in the output. What it made is in `staged` whatever
    /// it answers.
    fn stage(&mut self, to: Address, placed: &Placed, unchanged: Unchanged<'_>, written: &[[u32; 4]], staged: &mut Staged) -> Result<Option<Vec<WrittenCell>>, ArenaError> {
        let Some(cells) = self.written_cells(to, written)? else { return Ok(None) };
        let mut stood = Vec::new();
        for (kept, part, built) in (unchanged.leaves.iter().map(|&at| (Kept::Leaf(at), false, false)))
            .chain(unchanged.beside.iter().map(|&at| (Kept::Record(at), false, false)))
            .chain(unchanged.built_leaves.iter().map(|&at| (Kept::Leaf(at), false, true)))
            .chain(unchanged.records.iter().map(|&at| (Kept::Record(at), true, false)))
            .chain(unchanged.built_records.iter().map(|&at| (Kept::Record(at), true, true)))
        {
            stood.clear();
            let part = if part { &mut staged.later } else { &mut staged.now };
            let whole = self.stood(kept, false, &mut stood)?;
            if whole && self.displace(&stood, placed, to, &mut part.roots)? {
                continue;
            }
            if !built {
                return Ok(None);
            }
            if whole {
                self.set_apart(&stood, part)?;
            }
        }
        for part in [&mut staged.now, &mut staged.later] {
            if !part.roots.is_empty() {
                self.hold_text(to)?;
                part.held.push(to);
            }
        }
        for root in &staged.now.roots {
            self.gather_whole(root.kept, &root.displaced, true, &mut staged.slices)?;
        }
        for (holder, at, _, changed, text) in &cells {
            self.words_mut(*holder, at + 1)?;
            let new = self.write_text_ref(text)?;
            let word = CellWord::of(new, *changed);
            staged.written.push((new, *word.as_ref().unwrap_or(&CellWord(0))));
            word.map_err(|_| ArenaError::Malformed { what: "leaf TextRef address", word: new.0 })?;
        }
        Ok(Some(cells))
    }

    /// For each of `written` (`move_to_output`), its holder and how many
    /// words past it its cell is, the `TextRef` the cell names, its changed
    /// edges, and the one of the output at `to` that takes its place. None
    /// for a cell that names no leaf or bytes past the output.
    fn written_cells(&self, to: Address, written: &[[u32; 4]]) -> Result<Option<Vec<WrittenCell>>, ArenaError> {
        let len = u32::try_from(self.entry_text(to)?.len()).map_err(|_| ArenaError::Full)?;
        let mut cells = Vec::with_capacity(written.len());
        for &[holder, at, start, end] in written {
            let holder = Address(holder);
            let cell = self.words(holder, at.checked_add(1).ok_or(ArenaError::Full)?)?[at as usize];
            let (kind, text, changed) = match Cell::decode(CellWord(cell), self)? {
                Cell::Leaf { kind, text, changed } => (kind, text, changed),
                Cell::Text { text } => (crate::types::KindId::BLANK, text, crate::slot::ChangedEdges::default()),
                _ => return Ok(None),
            };
            if start > end || end > len {
                return Ok(None);
            }
            cells.push((holder, at, text, changed, TextRef::Slice { kind, entry: to, offset: start, len: end - start }));
        }
        Ok(Some(cells))
    }

    /// Adds to `stood` the leaf or the root `kept` with the bytes it names,
    /// and after a root each entry its side holds of the same text outside
    /// those bytes, an `ERROR` before or after it, which moves at once with
    /// it as its own bytes do (`Root::beside`). One that names no slice of a
    /// text adds nothing. False for a changed record, whose bytes are a base
    /// slice.
    fn stood(&self, kept: Kept, beside: bool, stood: &mut Vec<(Kept, Stood, bool)>) -> Result<bool, ArenaError> {
        let root = match kept {
            Kept::Leaf(at) => {
                stood.extend(Stood::of(&self.text_ref_at(at)?).map(|bytes| (kept, bytes, beside)));
                return Ok(true);
            }
            Kept::Record(at) => at,
        };
        let Some((_, text, changed)) = span_place(self, super::side_of(self, root)?)? else { return Ok(true) };
        let Some(bytes) = Stood::of(&text).filter(|_| !changed) else { return Ok(!changed) };
        stood.push((kept, bytes, beside));
        let (_, _, Some(rows)) = RowFields::of_record(self, root)? else { return Ok(true) };
        let outside = |text: &TextRef| Stood::of(text).is_some_and(|other| other.entry == bytes.entry && !bytes.holds(&other));
        for row in rows.cells().filter(|row| row.0 != 0) {
            for held in RowFields::row_cells(self, row)? {
                let kept = match Cell::decode(held, self)? {
                    Cell::Child { at, .. } if span_place(self, super::side_of(self, at)?)?.is_some_and(|(_, text, _)| outside(&text)) => Kept::Record(at),
                    Cell::Leaf { text, .. } | Cell::NamedLeaf { text, .. } | Cell::Text { text } if outside(&self.text_ref_at(text)?) => Kept::Leaf(text),
                    _ => continue,
                };
                if !self.stood(kept, true, stood)? {
                    return Ok(false);
                }
            }
        }
        Ok(true)
    }

    /// Adds to `roots` each of `stood` as `placed` moved its bytes to the
    /// output at `to`; false, and none added, when it copied one in no one
    /// piece. The text one names can be the output itself, since a print
    /// that spells the text it was copied from shares its pool entry: what it
    /// swapped still moved.
    fn displace(&self, stood: &[(Kept, Stood, bool)], placed: &Placed, to: Address, roots: &mut Vec<Root>) -> Result<bool, ArenaError> {
        let from = roots.len();
        for &(kept, stood, beside) in stood {
            let Some(displaced) = self.displaced(placed, stood, to)? else {
                roots.truncate(from);
                return Ok(false);
            };
            roots.push(Root { kept, bytes: stood, displaced, beside });
        }
        Ok(true)
    }

    /// The piece `placed` copied the bytes `stood` in, and where to in the
    /// output at `to`; none for bytes it copied in no one piece.
    fn displaced(&self, placed: &Placed, stood: Stood, to: Address) -> Result<Option<Displaced>, ArenaError> {
        let text = self.entry_text(stood.entry)?.as_ptr() as usize;
        let Some(piece) = placed.piece(text + stood.offset as usize, stood.len as usize) else { return Ok(None) };
        let word = |at: usize| u32::try_from(at).map_err(|_| ArenaError::Full);
        let from = piece.from.checked_sub(text).ok_or(ArenaError::Malformed { what: "copied piece", word: stood.offset })?;
        Ok(Some(Displaced { stood: Stood { entry: stood.entry, offset: word(from)?, len: word(piece.len)? }, to, out: word(piece.out)? }))
    }

    /// Adds to `part` each of `stood`, bytes of one text, to move onto a
    /// text of their own: all from the first of them to the last, with the
    /// facts of those bytes.
    fn set_apart(&mut self, stood: &[(Kept, Stood, bool)], part: &mut Part) -> Result<(), ArenaError> {
        let Some(&(_, Stood { entry, .. }, _)) = stood.first() else { return Ok(()) };
        let start = stood.iter().map(|(_, bytes, _)| bytes.offset).min().unwrap_or(0);
        let end = stood.iter().map(|(_, bytes, _)| bytes.offset + bytes.len).max().unwrap_or(start);
        let text = self.entry_text(entry)?.get(start as usize..end as usize).ok_or(ArenaError::OutOfBounds { chunk: entry.chunk(), word: start, len: end - start })?.to_vec();
        let facts = self.facts.get(&entry.0).map(|facts| ByteFacts::of_copies(facts.spelling(), std::iter::once((facts, Span { start, end }, 0))));
        let to = self.pool_entry(&text)?;
        self.hold_text(to)?;
        part.held.push(to);
        if let Some(facts) = facts {
            self.keep_facts(to, facts);
        }
        let displaced = Displaced { stood: Stood { entry, offset: start, len: end - start }, to, out: 0 };
        part.roots.extend(stood.iter().map(|&(kept, bytes, beside)| Root { kept, bytes, displaced, beside }));
        Ok(())
    }

    /// Whether a published tree waits for its moves.
    #[must_use]
    pub fn moves_wait(&self) -> bool {
        !self.moves.is_empty()
    }

    /// Moves on what published trees kept unchanged, each in turn, visiting
    /// at most `budget` cells, and answers how many are left of it.
    ///
    /// # Errors
    ///
    /// What reading a record or writing a `TextRef` refuses; what was moved
    /// stands, and what was not waits.
    pub fn move_on(&mut self, mut budget: usize) -> Result<usize, ArenaError> {
        while budget > 0 {
            let Some(mut moves) = self.moves.pop_front() else { break };
            let moved = self.advance(&mut moves, &mut budget);
            self.settle_moves(moves)?;
            moved?;
        }
        Ok(budget)
    }

    /// Finishes the moves the tree whose root is at `owner` waits for, or
    /// with `part`, the address of a record of it, those of what lies in
    /// that record and of the subtree it lies in. Answers whether the tree
    /// waits for none any more.
    ///
    /// # Errors
    ///
    /// As `move_on`.
    pub fn finish_moves(&mut self, owner: Address, part: Option<Address>) -> Result<bool, ArenaError> {
        let Some(at) = self.moves.iter().position(|moves| moves.owner == owner) else { return Ok(true) };
        let place = part.map_or(Ok(None), |part| span_place(self, super::side_of(self, part)?))?;
        let Some(mut moves) = self.moves.remove(at) else { return Ok(true) };
        let mut left = match place {
            Some((_, _, true)) => std::mem::take(&mut moves.roots),
            Some((_, text, false)) => moves.set_aside(&text),
            None => Vec::new(),
        };
        let mut moved = Ok(());
        while moved.is_ok() && !moves.ended() {
            moved = self.advance(&mut moves, &mut { FINISHED_AT_ONCE });
        }
        left.append(&mut moves.roots);
        moves.roots = left;
        let ended = moves.ended();
        self.settle_moves(moves)?;
        moved.map(|()| ended)
    }

    /// Puts `moves` back behind the others while it has work left, and lets
    /// go of the texts it holds once it has none.
    fn settle_moves(&mut self, moves: Moves) -> Result<(), ArenaError> {
        if moves.ended() {
            return self.release_batch(moves.held.into_iter().map(|at| (Held::Text(at), false)));
        }
        self.moves.push_back(moves);
        Ok(())
    }

    /// Drops the moves of the tree whose root is at `owner`, which goes, and
    /// answers the texts they held once each.
    pub(super) fn forget_moves(&mut self, owner: Address) -> Vec<Address> {
        let at = self.moves.iter().position(|moves| moves.owner == owner);
        at.and_then(|at| self.moves.remove(at)).map_or_else(Vec::new, |moves| moves.held)
    }

    /// Visits at most `budget` cells of `moves`, taking off it how many it
    /// visited, and then writes the slices of them all.
    fn advance(&mut self, moves: &mut Moves, budget: &mut usize) -> Result<(), ArenaError> {
        let mut slices = Vec::new();
        let mut visited = Ok(true);
        while *budget > 0 && visited == Ok(true) {
            visited = self.visit(moves, &mut slices);
            *budget -= 1;
        }
        let moved = self.rewrite(&slices);
        visited.and(moved)
    }

    /// Visits the next cell of `moves`, or the root of the next subtree with
    /// what stands beside it, adding to `slices` what moves; false when none
    /// is left. One that is refused is left to be visited again.
    fn visit(&self, moves: &mut Moves, slices: &mut Vec<Slice>) -> Result<bool, ArenaError> {
        let from = slices.len();
        if let (Some(cell), Some(under)) = (moves.cells.pop(), moves.under) {
            let left = moves.cells.len();
            let gathered = self.gather_cell(cell, &under, slices, &mut moves.cells);
            if gathered.is_err() {
                slices.truncate(from);
                moves.cells.truncate(left);
                moves.cells.push(cell);
            }
            return gathered.map(|()| true);
        }
        let Some((root, before)) = moves.roots.split_last() else { return Ok(false) };
        let mut beside = before.iter().rev().take_while(|root| root.beside);
        let count = beside.clone().count();
        let gathered = self.gather(root.kept, &root.displaced, true, slices, &mut moves.cells).and_then(|()| beside.try_for_each(|root| self.gather_whole(root.kept, &root.displaced, true, slices)));
        if gathered.is_err() {
            slices.truncate(from);
            moves.cells.clear();
        } else {
            moves.under = Some(root.displaced);
            moves.roots.truncate(before.len() - count);
        }
        gathered.map(|()| true)
    }

    /// Adds to `slices` all that moves of `kept`, whose bytes moved as
    /// `under` says (`gather`).
    fn gather_whole(&self, kept: Kept, under: &Displaced, root: bool, slices: &mut Vec<Slice>) -> Result<(), ArenaError> {
        let mut cells = Vec::new();
        self.gather(kept, under, root, slices, &mut cells)?;
        while let Some(cell) = cells.pop() {
            self.gather_cell(cell, under, slices, &mut cells)?;
        }
        Ok(())
    }

    /// `gather` for what the cell `cell` names; nothing for a unit and an
    /// absent one.
    fn gather_cell(&self, cell: CellWord, under: &Displaced, slices: &mut Vec<Slice>, cells: &mut Vec<CellWord>) -> Result<(), ArenaError> {
        match Cell::decode(cell, self)? {
            Cell::Child { at, .. } => self.gather(Kept::Record(at), under, false, slices, cells),
            Cell::Leaf { text, .. } | Cell::NamedLeaf { text, .. } | Cell::Text { text } => self.gather(Kept::Leaf(text), under, false, slices, cells),
            Cell::Absent | Cell::Unit { .. } => Ok(()),
        }
    }

    /// Adds to `slices` the slice `kept` names where it lies in the bytes
    /// `under` moved, and to `cells` the cells under a record. One that names
    /// other bytes adds nothing: it stays.
    ///
    /// An `ERROR` is written only beside a node that names the text the
    /// `ERROR` is of. So what the record's sides hold of that text is added
    /// with it, whole, and the leaves the record holds then too, and where
    /// one of them lies outside the bytes that moved, the record stays, and
    /// what it holds with it. The entries of a `root` outside its own bytes
    /// move by themselves (`stood`).
    fn gather(&self, kept: Kept, under: &Displaced, root: bool, slices: &mut Vec<Slice>, cells: &mut Vec<CellWord>) -> Result<(), ArenaError> {
        let at = match kept {
            Kept::Leaf(at) => {
                slices.extend(under.moved(&self.text_ref_at(at)?).map(|text| (at, text)));
                return Ok(());
            }
            Kept::Record(at) => at,
        };
        let from = slices.len();
        if let Some((place, text, changed)) = span_place(self, super::side_of(self, at)?)? {
            let Some(text) = under.moved(&text).filter(|_| !changed) else { return Ok(()) };
            slices.push((place, text));
        }
        let (alone, left) = (slices.len(), cells.len());
        if let (_, _, Some(rows)) = RowFields::of_record(self, at)? {
            for row in rows.cells().filter(|row| row.0 != 0) {
                for held in RowFields::row_cells(self, row)? {
                    let (kept, text) = match Cell::decode(held, self)? {
                        Cell::Child { at, .. } => (Kept::Record(at), span_place(self, super::side_of(self, at)?)?.map(|(_, text, _)| text)),
                        Cell::Leaf { text, .. } | Cell::NamedLeaf { text, .. } | Cell::Text { text } => (Kept::Leaf(text), Some(self.text_ref_at(text)?)),
                        Cell::Absent | Cell::Unit { .. } => continue,
                    };
                    let same = text.and_then(|text| Stood::of(&text)).filter(|bytes| bytes.entry == under.stood.entry);
                    match same {
                        Some(bytes) if under.stood.holds(&bytes) => self.gather_whole(kept, under, false, slices)?,
                        Some(_) if !root => {
                            slices.truncate(from);
                            cells.truncate(left);
                            return Ok(());
                        }
                        Some(_) => {}
                        None => cells.push(held),
                    }
                }
            }
        }
        let with_sides = slices.len() > alone;
        let Some(shape) = self.record_layout(at, self.header_kind(at)?)? else { return Ok(()) };
        record_cells(self, at, shape, Lists::Items, |_, _, word| {
            if with_sides && !matches!(Cell::decode(word, self)?, Cell::Child { .. }) {
                return self.gather_cell(word, under, slices, cells);
            }
            cells.push(word);
            Ok(())
        })
    }

    /// Writes `slices`. Each gives its hold of the text it named for one of
    /// the text it names, which its caller holds till then.
    fn rewrite(&mut self, slices: &[Slice]) -> Result<(), ArenaError> {
        let mut tallies: Vec<(Address, Address, u32)> = Vec::new();
        let mut written = Ok(());
        for (at, text) in slices {
            match (self.rewrite_text_ref(*at, text), tallies.last_mut()) {
                (Ok(gone), Some((from, to, holds))) if (*from, *to) == (gone.entry(), text.entry()) => *holds += 1,
                (Ok(gone), _) => tallies.push((gone.entry(), text.entry(), 1)),
                (Err(refused), _) => {
                    written = Err(refused);
                    break;
                }
            }
        }
        for (from, to, holds) in tallies {
            let given = self.hold_text_more(to, holds).and_then(|()| self.give_back_text(from, holds));
            written = written.and(given);
        }
        written
    }
}

impl Moves {
    /// Whether nothing is left to visit.
    fn ended(&self) -> bool {
        self.roots.is_empty() && self.cells.is_empty()
    }

    /// Takes out and answers the subtrees that a node over the bytes `text`
    /// neither lies in nor holds. One on a text that nothing moves to has
    /// not moved, and lies in the subtree whose bytes hold its own; any other
    /// holds those whose bytes move into its own, and can hold one that moves
    /// onto a text apart.
    fn set_aside(&mut self, text: &TextRef) -> Vec<Root> {
        let Some(bytes) = Stood::of(text) else { return Vec::new() };
        let has_moved = self.held.contains(&bytes.entry);
        let concerns = |Root { bytes: own, displaced: Displaced { stood, to, out }, .. }: &Root| own.holds(&bytes) || has_moved && (*to != bytes.entry || bytes.holds(&Stood { entry: *to, offset: own.offset - stood.offset + out, len: own.len }));
        let (mut concerned, mut left) = (Vec::new(), Vec::new());
        let mut roots = std::mem::take(&mut self.roots);
        while let Some(root) = roots.pop() {
            let beside = roots.iter().rev().take_while(|root| root.beside).count();
            let group = roots.split_off(roots.len() - beside);
            let into = if concerns(&root) || group.iter().any(&concerns) { &mut concerned } else { &mut left };
            into.push(root);
            into.extend(group.into_iter().rev());
        }
        concerned.reverse();
        left.reverse();
        self.roots = concerned;
        left
    }
}
