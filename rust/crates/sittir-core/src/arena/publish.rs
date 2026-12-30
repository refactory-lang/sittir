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

use super::cell::{record_cells, ListCell, Lists};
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
/// text it moves to, the subtrees not begun, the next one last, those begun,
/// the one gone on with last, and the slices not written yet of what was
/// visited. No edit reaches the tree while they wait: it finishes them first
/// (`ArenaChunks::finish_moves`), and they go with the tree.
#[derive(Debug)]
pub(super) struct Moves {
    owner: Address,
    held: Vec<Address>,
    roots: Vec<Root>,
    begun: Vec<Begun>,
    slices: Vec<Slice>,
}

/// A subtree some of whose cells were visited, and what is left of it.
#[derive(Debug)]
struct Begun {
    root: Root,
    left: Vec<Step>,
}

/// What a visit of a subtree goes on with.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Step {
    /// What this cell names.
    Cell(CellWord),
    /// The items from `from` on of the list whose run starts at `run`.
    Items { run: Address, from: u32 },
}

/// How many cells `finish_moves` visits before it writes the slices of them.
const FINISHED_AT_ONCE: usize = 1 << 14;
/// How many items of a list one visit adds to those to visit.
const ITEMS_AT_ONCE: u32 = 64;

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
    /// names no leaf or bytes past the output. What that print copied is
    /// kept then, for another try with less, and let go of otherwise. A slice
    /// that is not written now, though it was read before, waits with the
    /// subtrees.
    ///
    /// # Errors
    ///
    /// What reading the records refuses, and what the arena refuses a new
    /// `TextRef` or text, each before anything changes.
    pub fn move_to_output(&mut self, owner: Address, to: Address, unchanged: Unchanged<'_>, written: &[[u32; 4]]) -> Result<bool, ArenaError> {
        let Some((_, placed)) = self.placed.take_if(|(entry, _)| *entry == to) else { return Ok(false) };
        let mut staged = Staged::default();
        let cells = self.stage(to, &placed, unchanged, written, &mut staged);
        let Staged { now, slices, later, written } = staged;
        let held = now.held.into_iter().chain(later.held);
        let Ok(Some(cells)) = cells else {
            self.release_batch(held.chain(written.into_iter().map(|(new, _)| new)).map(|at| (Held::Text(at), false)))?;
            self.placed = cells.is_ok().then_some((to, placed));
            return cells.map(|_| false);
        };
        for ((holder, at, ..), (_, word)) in cells.iter().zip(&written) {
            if let Ok(words) = self.words_mut(*holder, at + 1) {
                words[*at as usize] = word.0;
            }
        }
        let mut moves = Moves { owner, held: held.collect(), roots: later.roots, begun: Vec::new(), slices };
        moves.roots.reverse();
        let moved = self.rewrite(&mut moves.slices);
        let settled = self.settle_moves(moves);
        let released = self.release_batch(cells.into_iter().map(|(_, _, old, ..)| (Held::Text(old), false)));
        debug_assert!(moved.is_ok() && settled.is_ok() && released.is_ok(), "what was checked before was refused: {moved:?} {settled:?} {released:?}");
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
    /// with `parts`, the addresses of records of it, those of what lies in
    /// those records and of the subtrees they lie in, and no other, begun or
    /// not. Answers whether the tree waits for none any more.
    ///
    /// # Errors
    ///
    /// As `move_on`.
    pub fn finish_moves(&mut self, owner: Address, parts: Option<&[Address]>) -> Result<bool, ArenaError> {
        let Some(at) = self.moves.iter().position(|moves| moves.owner == owner) else { return Ok(true) };
        let concerned = parts.filter(|parts| !parts.contains(&owner)).map(|parts| self.concerned(&self.moves[at], parts)).transpose()?;
        let Some(mut moves) = self.moves.remove(at) else { return Ok(true) };
        let left = concerned.map(|concerned| moves.set_aside(&concerned));
        let mut moved = Ok(());
        while moved.is_ok() && !moves.ended() {
            moved = self.advance(&mut moves, &mut { FINISHED_AT_ONCE });
        }
        if let Some((mut roots, mut begun)) = left {
            roots.append(&mut moves.roots);
            begun.append(&mut moves.begun);
            (moves.roots, moves.begun) = (roots, begun);
        }
        let ended = moves.ended();
        self.settle_moves(moves)?;
        moved.map(|()| ended)
    }

    /// Which of the subtrees and leaves `moves` waits with concern the
    /// records at `parts`, in the order of their addresses: those that are
    /// one of them, those whose bytes hold one's own, where they stood or,
    /// once begun, where they moved to, and those a walk of one meets. A
    /// record on a text nothing moves to that lies in one of them holds
    /// none.
    fn concerned(&self, moves: &Moves, parts: &[Address]) -> Result<Vec<Address>, ArenaError> {
        let begun = || moves.begun.iter().map(|begun| &begun.root);
        let mut waiting: Vec<Address> = moves.roots.iter().chain(begun()).map(|root| root.kept.at()).collect();
        waiting.sort_unstable();
        let (mut met, mut left) = (Vec::new(), Vec::new());
        for &part in parts {
            if waiting.binary_search(&part).is_ok() {
                met.push(part);
                continue;
            }
            if let Some(bytes) = span_place(self, super::side_of(self, part)?)?.filter(|(_, _, changed)| !changed).and_then(|(_, text, _)| Stood::of(&text)) {
                let known = met.len();
                met.extend(moves.roots.iter().chain(begun()).filter(|root| root.bytes.holds(&bytes)).chain(begun().filter(|root| root.moved().holds(&bytes))).map(|root| root.kept.at()));
                if met.len() > known && !moves.held.contains(&bytes.entry) {
                    continue;
                }
            }
            left.push(part);
        }
        while let Some(at) = left.pop() {
            if waiting.binary_search(&at).is_ok() {
                met.push(at);
                continue;
            }
            let mut hold = |cell: CellWord| {
                match Cell::decode(cell, self)? {
                    Cell::Child { at, .. } => left.push(at),
                    Cell::Leaf { text, .. } | Cell::NamedLeaf { text, .. } | Cell::Text { text } if waiting.binary_search(&text).is_ok() => met.push(text),
                    _ => {}
                }
                Ok(())
            };
            if let (_, _, Some(rows)) = RowFields::of_record(self, at)? {
                for row in rows.cells().filter(|row| row.0 != 0) {
                    RowFields::row_cells(self, row)?.try_for_each(&mut hold)?;
                }
            }
            if let Some(shape) = self.record_layout(at, self.header_kind(at)?)? {
                record_cells(self, at, shape, Lists::Items, |_, _, cell| hold(cell))?;
            }
        }
        met.sort_unstable();
        Ok(met)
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
        let mut visited = Ok(true);
        while *budget > 0 && visited == Ok(true) {
            let from = moves.slices.len();
            visited = self.visit(moves);
            *budget = budget.saturating_sub((moves.slices.len() - from).max(1));
        }
        let moved = self.rewrite(&mut moves.slices);
        visited.and(moved)
    }

    /// Visits the next cell of `moves` or adds the next items of a list to
    /// those to visit, or visits the root of the next subtree with what
    /// stands beside it, adding to the slices what moves; false when none is
    /// left. What is refused is left to be visited again.
    fn visit(&self, moves: &mut Moves) -> Result<bool, ArenaError> {
        let Moves { roots, begun, slices, .. } = moves;
        let from = slices.len();
        if let Some(Begun { root, left }) = begun.last_mut() {
            if let Some(step) = left.pop() {
                let count = left.len();
                let gathered = self.gather_step(step, &root.displaced, slices, left);
                if gathered.is_err() {
                    slices.truncate(from);
                    left.truncate(count);
                    left.push(step);
                }
                return gathered.map(|()| true);
            }
        }
        let mut left = begun.pop().map_or_else(Vec::new, |begun| begun.left);
        let Some((root, before)) = roots.split_last() else { return Ok(!begun.is_empty()) };
        let mut beside = before.iter().rev().take_while(|root| root.beside);
        let count = beside.clone().count();
        let gathered = self.gather(root.kept, &root.displaced, true, slices, &mut left).and_then(|()| beside.try_for_each(|root| self.gather_whole(root.kept, &root.displaced, true, slices)));
        if gathered.is_err() {
            slices.truncate(from);
        } else {
            begun.push(Begun { root: *root, left });
            roots.truncate(before.len() - count);
        }
        gathered.map(|()| true)
    }

    /// Adds to `slices` all that moves of `kept`, whose bytes moved as
    /// `under` says (`gather`).
    fn gather_whole(&self, kept: Kept, under: &Displaced, root: bool, slices: &mut Vec<Slice>) -> Result<(), ArenaError> {
        let mut left = Vec::new();
        self.gather(kept, under, root, slices, &mut left)?;
        while let Some(step) = left.pop() {
            self.gather_step(step, under, slices, &mut left)?;
        }
        Ok(())
    }

    /// `gather_cell` for the cell `step` is; for the items of a list, the
    /// next of them are added to `left`, before the rest of the list.
    fn gather_step(&self, step: Step, under: &Displaced, slices: &mut Vec<Slice>, left: &mut Vec<Step>) -> Result<(), ArenaError> {
        let (run, from) = match step {
            Step::Cell(cell) => return self.gather_cell(cell, under, slices, left),
            Step::Items { run, from } => (run, from),
        };
        let list = ListCell::of_run(run, self)?;
        let to = list.len.min(from.saturating_add(ITEMS_AT_ONCE));
        if to < list.len {
            left.push(Step::Items { run, from: to });
        }
        left.extend(list.cells(self)?.skip(from as usize).take((to - from) as usize).map(Step::Cell));
        Ok(())
    }

    /// `gather` for what the cell `cell` names; nothing for a unit and an
    /// absent one.
    fn gather_cell(&self, cell: CellWord, under: &Displaced, slices: &mut Vec<Slice>, left: &mut Vec<Step>) -> Result<(), ArenaError> {
        match Cell::decode(cell, self)? {
            Cell::Child { at, .. } => self.gather(Kept::Record(at), under, false, slices, left),
            Cell::Leaf { text, .. } | Cell::NamedLeaf { text, .. } | Cell::Text { text } => self.gather(Kept::Leaf(text), under, false, slices, left),
            Cell::Absent | Cell::Unit { .. } => Ok(()),
        }
    }

    /// Adds to `slices` the slice `kept` names where it lies in the bytes
    /// `under` moved, and to `left` the cells and the lists under a record.
    /// One that names other bytes adds nothing: it stays.
    ///
    /// An `ERROR` is written only beside a node that names the text the
    /// `ERROR` is of. So what the record's sides hold of that text is added
    /// with it, whole, and the leaves the record holds then too, and where
    /// one of them lies outside the bytes that moved, the record stays, and
    /// what it holds with it. The entries of a `root` outside its own bytes
    /// move by themselves (`stood`).
    fn gather(&self, kept: Kept, under: &Displaced, root: bool, slices: &mut Vec<Slice>, left: &mut Vec<Step>) -> Result<(), ArenaError> {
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
        let (alone, count) = (slices.len(), left.len());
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
                            left.truncate(count);
                            return Ok(());
                        }
                        Some(_) => {}
                        None => left.push(Step::Cell(held)),
                    }
                }
            }
        }
        let with_sides = slices.len() > alone;
        let Some(shape) = self.record_layout(at, self.header_kind(at)?)? else { return Ok(()) };
        record_cells(self, at, shape, if with_sides { Lists::Items } else { Lists::Runs }, |shape, _, word| {
            if with_sides && !matches!(Cell::decode(word, self)?, Cell::Child { .. }) {
                return self.gather_cell(word, under, slices, left);
            }
            if with_sides || !shape.run {
                left.push(Step::Cell(word));
            } else if word.0 != 0 {
                left.push(Step::Items { run: word.address(), from: 0 });
            }
            Ok(())
        })
    }

    /// Writes `slices` and takes them out as it does. Each gives its hold of
    /// the text it named for one of the text it names, taken before it is
    /// written.
    ///
    /// # Errors
    ///
    /// What holding a text or writing a slice refuses; that slice and those
    /// after it are still in `slices`, and stand as they stood.
    fn rewrite(&mut self, slices: &mut Vec<Slice>) -> Result<(), ArenaError> {
        let mut done = 0;
        let mut written = Ok(());
        while written.is_ok() && done < slices.len() {
            let to = slices[done].1.entry();
            let onto = slices[done..].iter().take_while(|(_, text)| text.entry() == to).count();
            let holds = |count: usize| u32::try_from(count).map_err(|_| ArenaError::Full);
            if let Err(refused) = holds(onto).and_then(|holds| self.hold_text_more(to, holds)) {
                written = Err(refused);
                break;
            }
            let end = done + onto;
            let mut gone: Option<(Address, u32)> = None;
            while done < end {
                let (at, text) = &slices[done];
                let from = match self.rewrite_text_ref(*at, text) {
                    Ok(old) => old.entry(),
                    Err(refused) => {
                        written = Err(refused);
                        break;
                    }
                };
                done += 1;
                match &mut gone {
                    Some((entry, holds)) if *entry == from => *holds += 1,
                    _ => {
                        let given = gone.replace((from, 1)).map_or(Ok(()), |(entry, holds)| self.give_back_text(entry, holds));
                        written = written.and(given);
                    }
                }
            }
            let given = gone.map_or(Ok(()), |(entry, holds)| self.give_back_text(entry, holds));
            let unwritten = holds(end - done).and_then(|holds| if holds == 0 { Ok(()) } else { self.give_back_text(to, holds) });
            written = written.and(given).and(unwritten);
        }
        slices.drain(..done);
        written
    }
}

impl Kept {
    fn at(self) -> Address {
        match self {
            Kept::Record(at) | Kept::Leaf(at) => at,
        }
    }
}

impl Root {
    /// The bytes it names once it moved.
    fn moved(&self) -> Stood {
        let Displaced { stood, to, out } = self.displaced;
        Stood { entry: to, offset: self.bytes.offset - stood.offset + out, len: self.bytes.len }
    }
}

impl Moves {
    /// Whether nothing is left to visit or to write.
    fn ended(&self) -> bool {
        self.roots.is_empty() && self.slices.is_empty() && self.begun.iter().all(|begun| begun.left.is_empty())
    }

    /// Takes out and answers the subtrees not begun and those begun that are
    /// not at one of the addresses `concerned`, which are in order, nor move
    /// at once with one that is.
    fn set_aside(&mut self, concerned: &[Address]) -> (Vec<Root>, Vec<Begun>) {
        let concerns = |root: &Root| concerned.binary_search(&root.kept.at()).is_ok();
        let (mut now, mut later) = (Vec::new(), Vec::new());
        let mut roots = std::mem::take(&mut self.roots);
        while let Some(root) = roots.pop() {
            let beside = roots.iter().rev().take_while(|root| root.beside).count();
            let group = roots.split_off(roots.len() - beside);
            let into = if concerns(&root) || group.iter().any(concerns) { &mut now } else { &mut later };
            into.push(root);
            into.extend(group.into_iter().rev());
        }
        now.reverse();
        later.reverse();
        self.roots = now;
        let (now, later_begun) = std::mem::take(&mut self.begun).into_iter().partition(|begun| concerns(&begun.root));
        self.begun = now;
        (later, later_begun)
    }
}

#[cfg(test)]
mod tests {
    use super::super::cell::header;
    use super::super::count::tests::{Builder, PAIR};
    use super::super::count::OWNED;
    use super::super::read_copies::{cell, copied_to, copy_all, live, node, parse, parsed, printed_copy, texts, whole, Under::Leaf, LAST, NODE, TEXT};
    use super::super::side::read_source;
    use super::*;
    use crate::types::KindId;

    #[test]
    fn a_turn_adds_a_bounded_part_of_a_wide_list_to_what_it_visits() {
        let mut arena = Builder::new().arena;
        let items = 5_000;
        let tree = parse(&mut arena, TEXT, &node(0..44, (0..items).map(|_| Leaf(1..2)).collect()));
        let source = read_source(&arena, tree.side).expect("its source");
        let holds = arena.text_holds(source);
        let copy = copy_all(&mut arena, &[tree.records[0]]).expect("copied")[0];
        let read = texts(&arena, copy);
        let placed = copied_to(&arena, source, &[(0, 2, 44)]);
        let to = arena.keep_output(format!("xx{TEXT}").as_bytes(), placed, BreakSpelling::Lf).expect("room").expect("kept");
        assert_eq!(arena.move_to_output(copy, to, whole(&[copy]), &[]), Ok(true));
        let mut turns = 0;
        while arena.moves_wait() {
            assert_eq!(arena.move_on(1), Ok(0));
            let left = arena.moves.iter().flat_map(|moves| &moves.begun).map(|begun| begun.left.len()).sum::<usize>();
            assert!(left <= ITEMS_AT_ONCE as usize + 2, "{left} to visit after turn {turns}");
            turns += 1;
        }
        assert!(turns > items, "{turns} turns");
        assert_eq!((texts(&arena, copy), arena.text_holds(source)), (read, holds));
    }

    #[test]
    fn a_slice_that_is_refused_waits_with_those_after_it_and_the_others_have_moved() {
        let mut arena = Builder::new().arena;
        let tree = parsed(&mut arena);
        let source = read_source(&arena, tree.side).expect("its source");
        let read_holds = arena.text_holds(source).expect("its holds");
        let (copy, to) = printed_copy(&mut arena, &tree);
        let (read, copy_holds) = (texts(&arena, copy), arena.text_holds(source).expect("its holds") - read_holds);
        assert_eq!(arena.move_to_output(copy, to, whole(&[copy]), &[]), Ok(true));
        let mut moves = arena.moves.pop_front().expect("its moves");
        while arena.visit(&mut moves).expect("visited") {}
        let gathered = moves.slices.len();
        let nowhere = Address::new(4_000, 0).expect("an address");
        moves.slices.insert(2, (nowhere, TextRef::Slice { kind: KindId(1), entry: to, offset: 0, len: 1 }));
        arena.moves.push_back(moves);
        for attempt in ["first", "again"] {
            assert!(arena.finish_moves(copy, None).is_err(), "{attempt}");
            let left: Vec<Address> = arena.moves[0].slices.iter().map(|(at, _)| *at).collect();
            assert_eq!((left.len(), left[0]), (gathered - 1, nowhere), "{attempt}");
            assert_eq!((arena.text_holds(source), arena.text_holds(to)), (Ok(read_holds + copy_holds - 2), Ok(4)), "{attempt}: the caller's, the moves' and two slices'");
            assert_eq!(texts(&arena, copy), read, "{attempt}");
        }
        assert!(arena.move_on(100).is_err());
        arena.moves[0].slices.remove(0);
        assert_eq!(arena.finish_moves(copy, None), Ok(true));
        assert_eq!((texts(&arena, copy), arena.text_holds(source), arena.text_holds(to)), (read, Ok(read_holds), Ok(copy_holds + 1)));
        arena.release(Held::Record(copy), false).expect("released");
        arena.release(Held::Text(to), false).expect("the caller's hold");
        tree.release(&mut arena);
        assert_eq!(live(&arena), (0, 0, 0));
    }

    /// Two copies of nodes of a tree, the first one's root the moves' owner,
    /// that wait to move from the first text answered onto the second.
    fn two_waiting(arena: &mut ArenaChunks) -> ([Address; 2], Vec<Address>) {
        let tree = parsed(arena);
        let source = read_source(arena, tree.side).expect("its source");
        let copies = copy_all(arena, &[tree.records[NODE], tree.records[LAST]]).expect("copied");
        let placed = copied_to(arena, source, &[(0, 2, 30), (36, 34, 8)]);
        let to = arena.keep_output(format!("xx{}yy{}", &TEXT[..30], &TEXT[36..44]).as_bytes(), placed, BreakSpelling::Lf).expect("room").expect("kept");
        assert_eq!(arena.move_to_output(copies[0], to, whole(&copies), &[]), Ok(true));
        ([source, to], copies)
    }

    fn entry_of(arena: &ArenaChunks, at: Address) -> Address {
        super::super::side::record_bytes(arena, at).expect("its bytes").entry
    }

    /// The records the cells of `left` name.
    fn named_by(arena: &ArenaChunks, mut left: Vec<Step>) -> Vec<Address> {
        let mut named = Vec::new();
        while let Some(step) = left.pop() {
            match step {
                Step::Items { run, from } => left.extend(ListCell::of_run(run, arena).expect("a list").cells(arena).expect("its items").skip(from as usize).map(Step::Cell)),
                Step::Cell(cell) => {
                    if let Ok(Cell::Child { at, .. }) = Cell::decode(cell, arena) {
                        named.push(at);
                    }
                }
            }
        }
        named
    }

    #[test]
    fn a_part_leaves_a_subtree_that_was_begun_elsewhere_to_wait() {
        for turns in 1..5 {
            let mut arena = Builder::new().arena;
            let ([source, to], copies) = two_waiting(&mut arena);
            let read = [0, 1].map(|n| texts(&arena, copies[n]));
            arena.move_on(1).expect("moved");
            let inside: Vec<Address> = named_by(&arena, arena.moves[0].begun[0].left.clone()).into_iter().filter(|&at| entry_of(&arena, at) == source).collect();
            assert_ne!(inside, []);
            arena.move_on(turns).expect("moved");
            let left = arena.moves[0].begun[0].left.clone();
            assert_ne!(left, []);
            assert_eq!((arena.finish_moves(copies[0], Some(&[copies[1]])), entry_of(&arena, copies[1])), (Ok(false), to));
            assert_eq!((arena.moves[0].begun.len(), &arena.moves[0].begun[0].left, arena.moves[0].roots.len()), (1, &left, 0));
            assert_eq!(arena.finish_moves(copies[0], Some(&[inside[turns % inside.len()]])), Ok(true));
            assert_eq!(([0, 1].map(|n| texts(&arena, copies[n])), arena.moves_wait()), (read, false));
        }
    }

    #[test]
    fn a_built_part_finishes_the_moves_of_what_it_holds_alone() {
        for begun in [0, 1, 4] {
            let mut built = Builder::new();
            let empty = built.place(&[header(PAIR, 0), 0, 0, 0], OWNED | 1);
            let list = built.place(&[1, 0], 1);
            let part = built.place(&[header(PAIR, 0), 0, 0, ListCell::word(list).expect("a list").0], OWNED | 1);
            let mut arena = built.arena;
            let ([_, to], copies) = two_waiting(&mut arena);
            arena.words_mut(list, 2).expect("the list")[1] = cell(copies[1]).0;
            arena.hold(copies[1]).expect("held by the list");
            arena.move_on(begun).expect("moved");
            let on_output = |arena: &ArenaChunks| arena.moves.iter().map(|moves| moves.roots.len() + moves.begun.iter().filter(|begun| !begun.left.is_empty()).count()).sum::<usize>();
            assert_eq!((arena.finish_moves(copies[0], Some(&[empty])), on_output(&arena)), (Ok(false), 2), "{begun}");
            assert_eq!((arena.finish_moves(copies[0], Some(&[part])), on_output(&arena)), (Ok(false), 1), "{begun}");
            assert_eq!(entry_of(&arena, copies[1]), to);
            assert_eq!(arena.finish_moves(copies[0], Some(&[empty, copies[1], copies[0]])), Ok(true), "several at once, one of them moved already");
        }
    }
}
