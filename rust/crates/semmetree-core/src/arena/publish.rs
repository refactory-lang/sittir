//! Publication: a print's output kept as a text of the pool, and the records
//! and leaves a tree kept unchanged moved onto it. A print that says where
//! its text landed (`spacing::Placed`) copied each unchanged subtree's
//! bytes as they are, so each record and leaf under it names the same bytes
//! in the output, displaced as its subtree's root is. JavaScript writes the
//! records an edit changed or built, from the places the print recorded.
//! The root of each unchanged subtree moves with the print, so that a changed
//! record and all it holds directly stand in one text. What lies inside the
//! subtree moves after the print, a bounded part at a time
//! (`ArenaChunks::move_on`), or when an edit or a copy goes into it
//! (`ArenaChunks::finish_moves`): each record and leaf reads the same bytes
//! where it is and where it moves to. A later print points what still waits
//! at its own output. An `ERROR` is written only beside a node that names the
//! text the `ERROR` is of, so the two move at once.


use super::cell::{record_cells, ListCell, Lists};
use super::count::Held;
use super::side::{span_place, RowFields};
use super::standing::{standing_through, value_reach, Standing};
use super::{Address, ArenaChunks, ArenaError, ArenaRead, Cell, CellWord, ReadShape, TextRef};
use crate::byte_facts::ByteFacts;
use crate::line_endings::BreakSpelling;
use crate::spacing::{Copied, Pieces, Placed};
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

    /// Whether the bytes are where they were.
    fn stays(&self) -> bool {
        self.within_text() && self.out == self.stood.offset
    }

    /// Whether the bytes moved in the text they were in, as when a print
    /// spells the text it was copied from.
    fn within_text(&self) -> bool {
        self.to == self.stood.entry
    }

    /// The move of what still stands where this one moves from, once `next`
    /// moved on what is where it moved to: of the bytes both took.
    fn then(&self, next: &Self) -> Self {
        let from = self.out.max(next.stood.offset);
        let end = (self.out + self.stood.len).min(next.stood.offset + next.stood.len);
        let stood = Stood { entry: self.stood.entry, offset: from - self.out + self.stood.offset, len: end.saturating_sub(from) };
        Self { stood, to: next.to, out: from - next.stood.offset + next.out }
    }
}

/// What a published tree has to move: the root of a subtree, or the
/// `TextRef` of a leaf.
#[derive(Debug, Clone, Copy)]
enum Kept {
    Record(Address),
    Leaf(Address),
}

/// A subtree or leaf that moves, the bytes it names, how they moved, and the
/// entries its side holds outside those, each as its own bytes moved, which
/// move at once with it.
#[derive(Debug)]
struct Root {
    kept: Kept,
    bytes: Stood,
    displaced: Displaced,
    beside: Vec<(Kept, Displaced)>,
}

/// A slice to write anew: where its words lie, a leaf's in a `TextRef` chunk
/// or a span in a side record, and what they say once moved.
type Slice = (Address, TextRef);

/// The output a print that was kept left (`ArenaChunks::keep_output`), by its
/// pool entry, and what the print copied into it: the pieces no source byte
/// of which went to two places, and those that share some.
#[derive(Debug)]
pub(super) struct Output {
    entry: Address,
    pieces: Pieces,
    shared: Vec<Copied>,
}

impl Output {
    pub(super) fn of(entry: Address, copies: Vec<Copied>) -> Self {
        let (pieces, shared) = Pieces::of(copies);
        Self { entry, pieces, shared }
    }

    pub(super) fn is_at(&self, entry: Address) -> bool {
        self.entry == entry
    }

    /// The pieces that share source bytes with others of the output, and
    /// with none within the bytes `out` of it.
    fn within(&self, out: &std::ops::Range<usize>) -> Pieces {
        let from = self.shared.partition_point(|copy| copy.out + copy.len <= out.start);
        Pieces::of(self.shared[from..].iter().take_while(|copy| copy.out < out.end).map(|copy| copy.within(out)).collect()).0
    }
}

/// Where the bytes a record holds lie in an output: in the one place they
/// went to, or else in the one of its own bytes there, `out`.
struct Places<'a> {
    output: &'a Output,
    out: Option<std::ops::Range<usize>>,
    own: Option<Pieces>,
}

impl<'a> Places<'a> {
    fn of(output: &'a Output, out: Option<std::ops::Range<usize>>) -> Self {
        Self { output, out, own: None }
    }

    fn piece(&mut self, from: usize, len: usize) -> Option<Copied> {
        if let Some(alone) = self.output.pieces.piece(from, len) {
            return Some(*alone);
        }
        let out = self.out.as_ref()?;
        self.own.get_or_insert_with(|| self.output.within(out)).piece(from, len).copied()
    }
}

/// What a published tree is to move onto its output, by address
/// (`ArenaChunks::move_to_output`).
#[derive(Debug, Clone, Copy, Default)]
pub struct Unchanged<'a> {
    /// For each changed record, where its bytes start and end in the output,
    /// how many of `records`, of `leaves` and of `beside` are its, which
    /// come in the order of these, and how many of its leaves, the first
    /// ones, its sides hold.
    pub holders: &'a [[u32; 6]],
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
/// once, the subtrees whose inside moves later, the slices written at once,
/// the insides that are to wait (`Moves::roots`), `Moves::texts`, for each
/// leaf the print
/// wrote anew its `TextRef` and the word its cell is to hold, and the changed
/// records that can't stand in the output, by their places among
/// `Unchanged::holders`.
#[derive(Debug, Default)]
struct Staged {
    now: Part,
    later: Part,
    slices: Vec<Slice>,
    waiting: Vec<(Address, Displaced)>,
    texts: Vec<Address>,
    written: Vec<(Address, CellWord)>,
    refused: Vec<u32>,
}

/// A cell a print wrote its leaf of anew (`ArenaChunks::written_cells`).
type WrittenCell = (Address, u32, Address, crate::slot::ChangedEdges, TextRef);

/// The moves a published tree waits for: its root `owner`, one hold of each
/// text it moves to, how the inside of each subtree not begun moves, whose
/// root has moved, by their addresses, the lowest, which is the next, last,
/// none in the place of one that was taken out, those begun, the one gone on
/// with last, the slices not written yet of what was visited, and `texts`,
/// the last print's output and the text most that waited then stood on. No
/// subtree that waits lies in another. At the next print what stands on one
/// of `texts` waits only where most of what waits does, so that prints with
/// no turn between them keep no more texts than one does, but for those of
/// parts that came from elsewhere. An edit finishes those it goes into
/// (`ArenaChunks::finish_moves`), one that is released is taken out, and the
/// rest go with the tree.
#[derive(Debug)]
pub(super) struct Moves {
    owner: Address,
    held: Vec<Address>,
    roots: Vec<(Address, Option<Displaced>)>,
    begun: Vec<Begun>,
    slices: Vec<Slice>,
    texts: Vec<Address>,
}

/// The subtree at `at` some of whose cells were visited, and what is left of
/// it.
#[derive(Debug)]
struct Begun {
    at: Address,
    displaced: Displaced,
    left: Vec<Step>,
}

/// What a visit of a subtree goes on with.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Step {
    /// What this cell names.
    Cell(CellWord),
    /// The items of `list` from `from` to `to`.
    Items { list: ListCell, from: u32, to: u32 },
}

/// The first `count` of `held`, which keeps the rest.
fn first_of<'a>(held: &mut &'a [Address], count: u32) -> Result<&'a [Address], ArenaError> {
    held.split_off(..count as usize).ok_or(ArenaError::Malformed { what: "count of what a changed record holds", word: count })
}

/// Records of a published tree, and those that hold them, up to its root
/// (`ArenaChunks::finish_moves`).
#[derive(Debug, Clone, Copy, Default)]
pub struct Parts<'a> {
    pub records: &'a [Address],
    pub holders: &'a [Address],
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
        let entry = self.pool_entry(out)?;
        self.hold_text(entry)?;
        self.keep_facts(entry, facts);
        self.output = Some(Output::of(entry, placed.copies));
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

    /// Whether the last print that was kept (`keep_output`) copied some bytes
    /// of a source to two places, as those of a node that stands twice: only
    /// the bytes of its holder there tell which place is whose.
    #[must_use]
    pub fn output_copies_twice(&self) -> bool {
        self.output.as_ref().is_some_and(|output| !output.shared.is_empty())
    }

    /// Lets go of what the last print copied (`keep_output`).
    pub fn forget_output(&mut self) {
        self.output = None;
    }

    /// Has what `unchanged` names, of the tree whose root is at `owner`,
    /// move onto the output at `to`, the last one kept (`keep_output`): every
    /// span and leaf slice of a subtree that lies in the bytes its root
    /// names, by the displacement of the copy that holds the root's bytes.
    /// The root of a subtree moves now, with the leaves and what the sides of
    /// changed records hold, and what lies inside it later (`move_on`,
    /// `finish_moves`): from where it stands, also when it still waited to
    /// move to an earlier output. What waited for one inside such a subtree
    /// moves there first. What a built record holds that the print did not
    /// copy in one piece moves onto a text of its own
    /// (`set_apart`), since no edit asks for its place in its holder's text;
    /// `shape` is the grammar's. Each
    /// of `written` is a leaf the print wrote anew, by the record or the run
    /// that holds the cell that names it, how many words past its first that
    /// cell is, which can be more than an address counts, and the bytes of
    /// the output that are its own: the cell gets a `TextRef` of those bytes
    /// in place of the one it named. Answers which of the changed records, by
    /// their places among `holders`, hold something the print copied in more
    /// than one piece, in no piece or in two places of theirs: with any,
    /// nothing changed, and what the print copied is kept for another try
    /// without them. None, and nothing changed, when `to` is not that output,
    /// and for a cell that names no leaf or bytes past the output. A slice
    /// that is not written now, though it was read before, waits with the
    /// subtrees.
    ///
    /// # Errors
    ///
    /// What reading the records refuses, and what the arena refuses a new
    /// `TextRef` or text, each before anything changes.
    pub fn move_to_output(&mut self, shape: ReadShape, owner: Address, to: Address, unchanged: Unchanged<'_>, written: &[[u32; 4]]) -> Result<Option<Vec<u32>>, ArenaError> {
        let Some(output) = self.output.take_if(|output| output.is_at(to)) else { return Ok(None) };
        self.finish_others(owner, &unchanged)?;
        let mut staged = Staged::default();
        let cells = self.stage(shape, &output, owner, unchanged, written, &mut staged);
        let Staged { now, later, slices, waiting, texts, written, refused } = staged;
        let held = now.held.into_iter().chain(later.held);
        let Ok(Some(cells)) = cells else {
            self.release_batch(held.chain(written.into_iter().map(|(new, _)| new)).map(|at| (Held::Text(at), false)))?;
            self.output = (!refused.is_empty()).then_some(output);
            return cells.map(|_| (!refused.is_empty()).then_some(refused));
        };
        for ((holder, at, ..), (_, word)) in cells.iter().zip(&written) {
            if let Ok(words) = self.words_mut(*holder, at + 1) {
                words[*at as usize] = word.0;
            }
        }
        let before = self.moves.iter().position(|moves| moves.owner == owner).and_then(|at| self.moves.remove(at));
        let mut moves = before.unwrap_or(Moves { owner, held: Vec::new(), roots: Vec::new(), begun: Vec::new(), slices: Vec::new(), texts: Vec::new() });
        moves.texts = texts;
        moves.roots.clear();
        moves.wait(waiting);
        moves.slices.extend(slices);
        moves.held.extend(held);
        let moved = self.rewrite(&mut moves.slices);
        let released = moves.unneeded().into_iter().map(|at| (Held::Text(at), false));
        let released = self.release_batch(released);
        let settled = self.settle_moves(moves);
        let released = released.and(self.release_batch(cells.into_iter().map(|(_, _, old, ..)| (Held::Text(old), false))));
        debug_assert!(moved.is_ok() && settled.is_ok() && released.is_ok(), "what was checked before was refused: {moved:?} {settled:?} {released:?}");
        Ok(Some(refused))
    }

    /// Finishes the moves of the tree at `owner` that `move_to_output` can't
    /// have go on to its output: those begun, and those of the subtrees that
    /// are none of the roots `unchanged` names, but lie in one of them.
    fn finish_others(&mut self, owner: Address, unchanged: &Unchanged<'_>) -> Result<(), ArenaError> {
        let Some(moves) = self.moves_of(owner) else { return Ok(()) };
        let mut goes_on = vec![false; moves.roots.len()];
        for place in unchanged.records.iter().chain(unchanged.built_records).filter_map(|&at| moves.place_of(at)) {
            goes_on[place] = true;
        }
        let others = moves.roots.iter().zip(goes_on).filter(|((_, displaced), goes_on)| displaced.is_some() && !goes_on).map(|((at, _), _)| *at);
        let others: Vec<Address> = moves.begun.iter().map(|begun| begun.at).chain(others).collect();
        if others.is_empty() && moves.slices.is_empty() {
            return Ok(());
        }
        self.finish_moves(owner, Some(Parts { holders: &others, ..Parts::default() })).map(|_| ())
    }

    /// Makes ready into `staged` what `move_to_output` is to change, and
    /// answers the cells of the leaves the print wrote anew; none when the
    /// tree can't stand in the output, with the changed records that can't in
    /// `Staged::refused`. What it made is in `staged` whatever it answers.
    fn stage(&mut self, shape: ReadShape, output: &Output, owner: Address, unchanged: Unchanged<'_>, written: &[[u32; 4]], staged: &mut Staged) -> Result<Option<Vec<WrittenCell>>, ArenaError> {
        let to = output.entry;
        let Some(cells) = self.written_cells(to, written)? else { return Ok(None) };
        let mut stood = Vec::new();
        let Unchanged { mut records, mut leaves, mut beside, .. } = unchanged;
        for (&[start, end, subtrees, slices, entries, beside_it], n) in unchanged.holders.iter().zip(0..) {
            let mut places = Places::of(output, Some(start as usize..end as usize));
            let [subtrees, slices, entries] = [first_of(&mut records, subtrees)?, first_of(&mut leaves, slices)?, first_of(&mut beside, entries)?];
            let leaves = slices.iter().zip(0..).map(|(&at, leaf)| (Kept::Leaf(at), false, leaf >= beside_it));
            for (kept, part, within) in leaves.chain(entries.iter().map(|&at| (Kept::Record(at), false, false))).chain(subtrees.iter().map(|&at| (Kept::Record(at), true, true))) {
                stood.clear();
                let part = if part { &mut staged.later } else { &mut staged.now };
                let stands = self.stood(kept, &mut stood)? && self.displace(&stood, &mut places, &mut part.roots)?;
                let there = |&(_, bytes): &(Kept, Stood)| part.roots.last().is_some_and(|root| Self::lies_in(&root.displaced, bytes, &(start..end)));
                if !(stands && (!within || stood.first().is_none_or(there))) {
                    staged.refused.push(n);
                    break;
                }
            }
        }
        if !staged.refused.is_empty() {
            return Ok(None);
        }
        let mut places = Places::of(output, None);
        for (kept, part) in (unchanged.built_leaves.iter().map(|&at| (Kept::Leaf(at), false))).chain(unchanged.built_records.iter().map(|&at| (Kept::Record(at), true))) {
            stood.clear();
            let part = if part { &mut staged.later } else { &mut staged.now };
            if self.stood(kept, &mut stood)? && !self.displace(&stood, &mut places, &mut part.roots)? {
                self.set_apart(shape, &stood, part)?;
            }
        }
        for part in [&mut staged.now, &mut staged.later] {
            if !part.roots.is_empty() {
                self.hold_text(to)?;
                part.held.push(to);
            }
        }
        for root in &staged.now.roots {
            self.gather_root(root, &mut staged.slices)?;
        }
        self.stage_insides(owner, to, staged)?;
        for (holder, at, _, changed, text) in &cells {
            self.words_mut(*holder, at + 1)?;
            let new = self.write_text_ref(text)?;
            let word = CellWord::of(new, *changed);
            staged.written.push((new, *word.as_ref().unwrap_or(&CellWord(0))));
            word.map_err(|_| ArenaError::Malformed { what: "leaf TextRef address", word: new.0 })?;
        }
        Ok(Some(cells))
    }

    /// Makes ready into `staged` the roots of the subtrees whose inside moves
    /// later, which move at once (`gather_head`), and how each inside does.
    /// One that waited for an earlier output moves from where it stands
    /// straight to this one, at `to` (`Displaced::then`). An inside moves at
    /// once too where it moves within the text it is on, since nothing would
    /// tell what has moved from what has not; where it stands on one of the
    /// last print's texts and most that waits does not (`Moves::texts`); and in
    /// an empty subtree, whose place in its holder's text nothing but that
    /// text tells.
    fn stage_insides(&self, owner: Address, to: Address, staged: &mut Staged) -> Result<(), ArenaError> {
        let Staged { later, slices, waiting, texts, .. } = staged;
        let before = self.moves_of(owner);
        let mut stand: Vec<(Address, u64)> = Vec::new();
        for root in &later.roots {
            let (at, displaced) = (root.kept.at(), &root.displaced);
            let waited = before.and_then(|moves| moves.roots[moves.place_of(at)?].1);
            if waited.is_none() && (displaced.within_text() || root.bytes.len == 0) {
                if !displaced.stays() {
                    self.gather_root(root, slices)?;
                }
                continue;
            }
            if !displaced.stays() {
                self.gather_head(at, displaced, slices)?;
                self.gather_beside(root, slices)?;
            }
            let inside = waited.map_or(*displaced, |waited| waited.then(displaced));
            if inside.stays() {
                continue;
            }
            if inside.within_text() {
                self.gather_inside(at, &inside, slices)?;
                continue;
            }
            let (entry, bytes) = (inside.stood.entry, u64::from(root.bytes.len));
            match stand.iter_mut().find(|(stood, _)| *stood == entry) {
                Some((_, count)) => *count += bytes,
                None => stand.push((entry, bytes)),
            }
            waiting.push((at, inside));
        }
        let most = stand.into_iter().max_by_key(|&(_, bytes)| bytes).map(|(entry, _)| entry);
        let before = before.map_or(&[][..], |moves| &moves.texts);
        let left = |entry: Address| Some(entry) != most && before.contains(&entry);
        for (at, inside) in waiting.extract_if(.., |(_, inside)| left(inside.stood.entry)) {
            self.gather_inside(at, &inside, slices)?;
        }
        texts.extend(most);
        texts.push(to);
        Ok(())
    }

    /// Adds to `slices` all that moves of what the record at `at` holds, as
    /// `under` says (`gather_held`).
    fn gather_inside(&self, at: Address, under: &Displaced, slices: &mut Vec<Slice>) -> Result<(), ArenaError> {
        let mut left = Vec::new();
        self.gather_held(at, under, true, slices, &mut left)?;
        self.gather_left(left, under, slices)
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
    /// it (`Root::beside`). One that names no slice of a
    /// text adds nothing. False for a changed record, whose bytes are a base
    /// slice.
    fn stood(&self, kept: Kept, stood: &mut Vec<(Kept, Stood)>) -> Result<bool, ArenaError> {
        let root = match kept {
            Kept::Leaf(at) => {
                stood.extend(Stood::of(&self.text_ref_at(at)?).map(|bytes| (kept, bytes)));
                return Ok(true);
            }
            Kept::Record(at) => at,
        };
        let Some((_, text, changed)) = span_place(self, super::side_of(self, root)?)? else { return Ok(true) };
        let Some(bytes) = Stood::of(&text).filter(|_| !changed) else { return Ok(!changed) };
        stood.push((kept, bytes));
        let (_, _, Some(rows)) = RowFields::of_record(self, root)? else { return Ok(true) };
        let outside = |text: &TextRef| Stood::of(text).is_some_and(|other| other.entry == bytes.entry && !bytes.holds(&other));
        for row in rows.cells().filter(|row| row.0 != 0) {
            for held in RowFields::row_cells(self, row)? {
                let kept = match Cell::decode(held, self)? {
                    Cell::Child { at, .. } if span_place(self, super::side_of(self, at)?)?.is_some_and(|(_, text, _)| outside(&text)) => Kept::Record(at),
                    Cell::Leaf { text, .. } | Cell::NamedLeaf { text, .. } | Cell::Text { text } if outside(&self.text_ref_at(text)?) => Kept::Leaf(text),
                    _ => continue,
                };
                if !self.stood(kept, stood)? {
                    return Ok(false);
                }
            }
        }
        Ok(true)
    }

    /// Adds to `roots` the first of `stood`, with the others beside it, as the
    /// print moved the bytes of each to one of `places`; false, and none
    /// added, when it copied one in no one piece. The text one names can be
    /// the output itself, since a print that spells the text it was copied
    /// from shares its pool entry: what it swapped still moved.
    fn displace(&self, stood: &[(Kept, Stood)], places: &mut Places<'_>, roots: &mut Vec<Root>) -> Result<bool, ArenaError> {
        let Some((&(kept, bytes), others)) = stood.split_first() else { return Ok(true) };
        let Some(displaced) = self.displaced(places, bytes)? else { return Ok(false) };
        let mut beside = Vec::new();
        for &(kept, bytes) in others {
            let Some(displaced) = self.displaced(places, bytes)? else { return Ok(false) };
            beside.push((kept, displaced));
        }
        roots.push(Root { kept, bytes, displaced, beside });
        Ok(true)
    }

    /// Whether the bytes `stood` names lie within `out` of the output, as
    /// `displaced` moves them. A print takes the blanks a run of source bytes
    /// starts or ends with for layout, so a record that starts or ends with
    /// blanks of a token of its own gets a place without them.
    fn lies_in(displaced: &Displaced, stood: Stood, out: &std::ops::Range<u32>) -> bool {
        let start = displaced.out + (stood.offset - displaced.stood.offset);
        out.start <= start && start + stood.len <= out.end
    }

    /// The piece the print copied the bytes `stood` in to one of `places`,
    /// and where to in the output; none for bytes it copied in no one piece.
    fn displaced(&self, places: &mut Places<'_>, stood: Stood) -> Result<Option<Displaced>, ArenaError> {
        let text = self.entry_text(stood.entry)?.as_ptr() as usize;
        let Some(piece) = places.piece(text + stood.offset as usize, stood.len as usize) else { return Ok(None) };
        let word = |at: usize| u32::try_from(at).map_err(|_| ArenaError::Full);
        let from = piece.from.checked_sub(text).ok_or(ArenaError::Malformed { what: "copied piece", word: stood.offset })?;
        Ok(Some(Displaced { stood: Stood { entry: stood.entry, offset: word(from)?, len: word(piece.len)? }, to: places.output.entry, out: word(piece.out)? }))
    }

    /// Adds to `part` each of `stood`, bytes of one text, to move onto a
    /// text of their own: all from the first of them to the last, with what
    /// stands beside the first, where a later edit of it looks for its sides
    /// (`standing`), and with the facts of those bytes.
    fn set_apart(&mut self, shape: ReadShape, stood: &[(Kept, Stood)], part: &mut Part) -> Result<(), ArenaError> {
        let Some((&(kept, bytes), others)) = stood.split_first() else { return Ok(()) };
        let entry = bytes.entry;
        let beside = if let Kept::Record(at) = kept { Some(self.settled_standing(shape, at, None, false)?) } else { None };
        let sides = beside.iter().flat_map(|found| std::iter::once(found.written).chain(found.parts.iter().filter(|stands| stands.site.is_none()).map(|stands| stands.span)));
        let spans: Vec<Span> = stood.iter().map(|(_, bytes)| Span { start: bytes.offset, end: bytes.offset + bytes.len }).chain(sides).collect();
        let start = spans.iter().map(|span| span.start).min().unwrap_or(0);
        let end = spans.iter().map(|span| span.end).max().unwrap_or(start);
        let text = self.entry_text(entry)?.get(start as usize..end as usize).ok_or(ArenaError::OutOfBounds { chunk: entry.chunk(), word: start, len: end - start })?.to_vec();
        let facts = self.facts.get(&entry.0).map(|facts| ByteFacts::of_copies(facts.spelling(), std::iter::once((facts, Span { start, end }, 0))));
        let to = self.pool_entry(&text)?;
        self.hold_text(to)?;
        part.held.push(to);
        if let Some(facts) = facts {
            self.keep_facts(to, facts);
        }
        let displaced = Displaced { stood: Stood { entry, offset: start, len: end - start }, to, out: 0 };
        part.roots.push(Root { kept, bytes, displaced, beside: others.iter().map(|&(kept, _)| (kept, displaced)).collect() });
        Ok(())
    }

    /// Whether a published tree waits for its moves.
    #[must_use]
    pub fn moves_wait(&self) -> bool {
        !self.moves.is_empty()
    }

    /// Moves on what published trees kept unchanged, each in turn, visiting
    /// at most `budget` cells, which it takes off `budget`.
    ///
    /// # Errors
    ///
    /// What reading a record or writing a `TextRef` refuses; what was moved
    /// stands, what was not waits, and `budget` is what was left of it then.
    pub fn move_on(&mut self, budget: &mut usize) -> Result<(), ArenaError> {
        while *budget > 0 {
            let Some(mut moves) = self.moves.pop_front() else { break };
            let moved = self.advance(&mut moves, budget);
            self.settle_moves(moves)?;
            moved?;
        }
        Ok(())
    }

    /// Finishes the moves the tree whose root is at `owner` waits for, or
    /// with `parts`, records of it and those that hold them, other than its
    /// root, those of what the first hold and of the subtrees they lie in,
    /// and no other, begun or not. With holders alone, those of the subtrees
    /// at them: what an edit that goes through them reads. Answers whether the
    /// tree waits for none any more.
    ///
    /// # Errors
    ///
    /// As `move_on`.
    pub fn finish_moves(&mut self, owner: Address, parts: Option<Parts<'_>>) -> Result<bool, ArenaError> {
        let Some(at) = self.moves.iter().position(|moves| moves.owner == owner) else { return Ok(true) };
        let concerned = parts.filter(|parts| !parts.records.contains(&owner)).map(|parts| self.concerned(&self.moves[at], parts)).transpose()?;
        let Some(mut moves) = self.moves.remove(at) else { return Ok(true) };
        let left = concerned.map(|concerned| moves.set_aside(&concerned));
        let mut moved = Ok(());
        while moved.is_ok() && !moves.ended() {
            moved = self.advance(&mut moves, &mut { FINISHED_AT_ONCE });
        }
        if let Some(left) = left {
            moves.take_back(left);
        }
        let ended = moves.ended();
        self.settle_moves(moves)?;
        moved.map(|()| ended)
    }

    /// Which of the subtrees `moves` waits with concern `parts`, by their
    /// addresses: those that are one of its records, hold one or are met by a
    /// walk of one, which ends at a record on a text nothing moves to: that one
    /// is one of them, or lies in one.
    fn concerned(&self, moves: &Moves, parts: Parts<'_>) -> Result<Vec<Address>, ArenaError> {
        let mut met: Vec<Address> = parts.holders.iter().copied().filter(|&at| moves.waits(at)).collect();
        let mut left = parts.records.to_vec();
        while let Some(at) = left.pop() {
            if moves.waits(at) {
                met.push(at);
                continue;
            }
            let bytes = span_place(self, super::side_of(self, at)?)?.filter(|(_, _, changed)| !changed).and_then(|(_, text, _)| Stood::of(&text));
            if bytes.is_some_and(|bytes| !moves.held.contains(&bytes.entry)) {
                continue;
            }
            let mut hold = |cell: CellWord| {
                if let Cell::Child { at, .. } = Cell::decode(cell, self)? {
                    left.push(at);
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
        Ok(met)
    }

    fn moves_of(&self, owner: Address) -> Option<&Moves> {
        self.moves.iter().find(|moves| moves.owner == owner)
    }

    /// Finishes the moves of the subtree at `at`, if it waits for any.
    fn finish_inside(&mut self, at: Address) -> Result<(), ArenaError> {
        let Some(owner) = self.moves.iter().find(|moves| moves.waits(at)).map(|moves| moves.owner) else { return Ok(()) };
        self.finish_moves(owner, Some(Parts { holders: &[at], ..Parts::default() })).map(|_| ())
    }

    /// `standing` for the record at `at`, which its namer knew to be `own`, once the moves of each subtree it
    /// reads the inside of are finished: the record's own, and those of the
    /// ones it holds that tell where a value beside them stands.
    ///
    /// # Errors
    ///
    /// What `standing` and `finish_moves` refuse.
    pub fn settled_standing(&mut self, shape: ReadShape, at: Address, own: Option<super::TextPlace>, values: bool) -> Result<Standing, ArenaError> {
        self.settled(at, |arena, entered| standing_through(arena, shape, (at, super::Holder::alone(own.into())), values, entered))
    }

    /// `value_reach` for the record at `at`, which its namer knew to be
    /// `own`, as `settled_standing` answers
    /// `standing`.
    ///
    /// # Errors
    ///
    /// What `value_reach` and `finish_moves` refuse.
    pub fn settled_reach(&mut self, shape: ReadShape, at: Address, own: Option<super::TextPlace>) -> Result<Span, ArenaError> {
        self.settled(at, |arena, entered| value_reach(arena, shape, (at, super::Holder::alone(own.into())), entered))
    }

    /// What `read` answers for the record at `at` once no subtree whose inside
    /// it reads waits, those it adds to the list it is given.
    fn settled<T>(&mut self, at: Address, read: impl Fn(&Self, &mut Vec<Address>) -> Result<T, ArenaError>) -> Result<T, ArenaError> {
        loop {
            let mut entered = Vec::new();
            let found = read(self, &mut entered);
            let waiting: Vec<Address> = std::iter::once(at).chain(entered).filter(|&at| self.moves.iter().any(|moves| moves.waits(at))).collect();
            if waiting.is_empty() {
                return found;
            }
            waiting.into_iter().try_for_each(|at| self.finish_inside(at))?;
        }
    }

    /// Takes the subtree at `at`, which is released, out of what waits.
    pub(super) fn forget_subtree(&mut self, at: Address) {
        for moves in &mut self.moves {
            if let Some(place) = moves.place_of(at) {
                moves.roots[place].1 = None;
                moves.pass_taken();
            }
            moves.begun.retain(|begun| begun.at != at);
        }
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
    /// those to visit, or begins the next subtree, adding to the slices what
    /// moves; false when none is left. What is refused is left to be visited
    /// again.
    fn visit(&self, moves: &mut Moves) -> Result<bool, ArenaError> {
        let Moves { roots, begun, slices, .. } = moves;
        let from = slices.len();
        if let Some(Begun { displaced, left, .. }) = begun.last_mut() {
            if let Some(step) = left.pop() {
                let count = left.len();
                let gathered = self.gather_step(step, displaced, slices, left);
                if gathered.is_err() {
                    slices.truncate(from);
                    left.truncate(count);
                    left.push(step);
                }
                return gathered.map(|()| true);
            }
        }
        let mut left = begun.pop().map_or_else(Vec::new, |begun| begun.left);
        let Some((at, Some(displaced))) = roots.pop() else { return Ok(!begun.is_empty()) };
        let gathered = self.gather_held(at, &displaced, true, slices, &mut left);
        if gathered.is_err() {
            slices.truncate(from);
            roots.push((at, Some(displaced)));
        } else {
            begun.push(Begun { at, displaced, left });
            moves.pass_taken();
        }
        gathered.map(|_| true)
    }

    /// Adds to `slices` all that moves of `root` and of what is beside it.
    fn gather_root(&self, root: &Root, slices: &mut Vec<Slice>) -> Result<(), ArenaError> {
        self.gather_whole(root.kept, &root.displaced, true, slices)?;
        self.gather_beside(root, slices)
    }

    /// Adds to `slices` all that moves of what is beside `root`.
    fn gather_beside(&self, root: &Root, slices: &mut Vec<Slice>) -> Result<(), ArenaError> {
        root.beside.iter().try_for_each(|(kept, displaced)| self.gather_whole(*kept, displaced, true, slices))
    }

    /// Adds to `slices` all that moves of `kept`, whose bytes moved as
    /// `under` says (`gather`).
    fn gather_whole(&self, kept: Kept, under: &Displaced, root: bool, slices: &mut Vec<Slice>) -> Result<(), ArenaError> {
        let mut left = Vec::new();
        self.gather(kept, under, root, slices, &mut left)?;
        self.gather_left(left, under, slices)
    }

    /// Adds to `slices` all that moves of what `left` goes on with.
    fn gather_left(&self, mut left: Vec<Step>, under: &Displaced, slices: &mut Vec<Slice>) -> Result<(), ArenaError> {
        while let Some(step) = left.pop() {
            self.gather_step(step, under, slices, &mut left)?;
        }
        Ok(())
    }

    /// Adds to `slices` what of the subtree at `at`, whose bytes moved as
    /// `under` says, moves at once with its root: the root's span, and where
    /// its sides hold entries of the text it named, those and what moves with
    /// them (`gather`). What else the subtree holds is left as it stands.
    fn gather_head(&self, at: Address, under: &Displaced, slices: &mut Vec<Slice>) -> Result<(), ArenaError> {
        let (_, _, rows) = RowFields::of_record(self, at)?;
        if rows.is_some_and(|rows| rows.cells().any(|row| row.0 != 0)) {
            return self.gather(Kept::Record(at), under, true, slices, &mut Vec::new());
        }
        let span = span_place(self, super::side_of(self, at)?)?;
        slices.extend(span.filter(|&(_, _, changed)| !changed).and_then(|(place, text, _)| Some((place, under.moved(&text)?))));
        Ok(())
    }

    /// `gather_cell` for the cell `step` is; for the items of a list, the
    /// next of them are added to `left`, before the rest of the list.
    fn gather_step(&self, step: Step, under: &Displaced, slices: &mut Vec<Slice>, left: &mut Vec<Step>) -> Result<(), ArenaError> {
        let (list, from, end) = match step {
            Step::Cell(cell) => return self.gather_cell(cell, under, slices, left),
            Step::Items { list, from, to } => (list, from, to),
        };
        let to = end.min(from.saturating_add(ITEMS_AT_ONCE));
        if to < end {
            left.push(Step::Items { list, from: to, to: end });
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
    /// with it, whole, and then the leaves it holds too, of a list those with
    /// such an entry beside them, and of a list of a `root` the subtrees with
    /// one too, whole. Where one of the entries lies outside the
    /// bytes that moved, the record stays, and what it holds with it. The
    /// entries of a `root` outside its own bytes move by themselves
    /// (`stood`).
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
        if !self.gather_held(at, under, root, slices, left)? {
            slices.truncate(from);
        }
        Ok(())
    }

    /// `gather` for what the record at `at` holds, whose own span is written
    /// or was. False, and nothing added, where the record stays.
    fn gather_held(&self, at: Address, under: &Displaced, root: bool, slices: &mut Vec<Slice>, left: &mut Vec<Step>) -> Result<bool, ArenaError> {
        let (alone, count) = (slices.len(), left.len());
        let mut beside = Vec::new();
        if let (_, _, Some(rows)) = RowFields::of_record(self, at)? {
            let outer = [rows.leading, rows.trailing, rows.inner].into_iter().flatten().map(|row| (None, row));
            for (site, row) in outer.chain(rows.sites.iter().map(|&(key, row)| (Some(key), row))).filter(|(_, row)| row.0 != 0) {
                let before = slices.len();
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
                            slices.truncate(alone);
                            left.truncate(count);
                            return Ok(false);
                        }
                        Some(_) => {}
                        None => left.push(Step::Cell(held)),
                    }
                }
                if let Some(key) = site.filter(|_| slices.len() > before) {
                    let (word, item, _) = RowFields::site_of(key);
                    beside.push((word, item));
                }
            }
        }
        let with_sides = slices.len() > alone;
        let Some(shape) = self.record_layout(at, self.header_kind(at)?)? else { return Ok(true) };
        record_cells(self, at, shape, Lists::Runs, |shape, _, word| {
            if shape.run {
                return self.gather_items(word, beside.iter().filter(|(slot, _)| *slot == shape.word).map(|&(_, item)| item), under, root, slices, left);
            }
            if with_sides && !matches!(Cell::decode(word, self)?, Cell::Child { .. }) {
                return self.gather_cell(word, under, slices, left);
            }
            left.push(Step::Cell(word));
            Ok(())
        })?;
        Ok(true)
    }

    /// `gather_cell` for the items `now`, which come in order, of the list the
    /// cell `list` names, `whole` or not, and the items between them added to
    /// `left`.
    fn gather_items(&self, list: CellWord, now: impl Iterator<Item = u32>, under: &Displaced, whole: bool, slices: &mut Vec<Slice>, left: &mut Vec<Step>) -> Result<(), ArenaError> {
        let list = ListCell::of_word(list, self)?;
        let mut from = 0;
        for item in now {
            let Some(cell) = list.cell(self, item)?.filter(|_| from <= item) else { continue };
            if from < item {
                left.push(Step::Items { list, from, to: item });
            }
            let inside = left.len();
            self.gather_cell(cell, under, slices, left)?;
            if whole {
                self.gather_left(left.split_off(inside), under, slices)?;
            }
            from = item + 1;
        }
        if from < list.len {
            left.push(Step::Items { list, from, to: list.len });
        }
        Ok(())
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

impl Moves {
    /// Whether nothing is left to visit or to write.
    fn ended(&self) -> bool {
        self.roots.is_empty() && self.slices.is_empty() && self.begun.iter().all(|begun| begun.left.is_empty())
    }

    /// Adds `roots` to the subtrees not begun.
    fn wait(&mut self, roots: impl IntoIterator<Item = (Address, Displaced)>) {
        self.roots.retain(|(_, displaced)| displaced.is_some());
        self.roots.extend(roots.into_iter().map(|(at, displaced)| (at, Some(displaced))));
        self.roots.sort_unstable_by_key(|&(at, _)| std::cmp::Reverse(at));
    }

    /// Takes out and answers the holds of texts nothing moves to any more, and
    /// all but one of any other text.
    fn unneeded(&mut self) -> Vec<Address> {
        self.held.sort_unstable();
        let mut last = None;
        let Self { held, roots, begun, slices, .. } = self;
        let moves_to = |to: Address| roots.iter().filter_map(|(_, displaced)| displaced.as_ref()).chain(begun.iter().map(|begun| &begun.displaced)).any(|displaced| displaced.to == to) || slices.iter().any(|(_, text)| text.entry() == to);
        let (needed, unneeded) = std::mem::take(held).into_iter().partition(|&at| last.replace(at) != Some(at) && moves_to(at));
        *held = needed;
        unneeded
    }

    /// Drops the places of those taken out after the last subtree not begun.
    fn pass_taken(&mut self) {
        while let Some((_, None)) = self.roots.last() {
            self.roots.pop();
        }
    }

    /// Where the subtree at `at` lies among those not begun, or lay before it
    /// was taken out.
    fn place_of(&self, at: Address) -> Option<usize> {
        self.roots.binary_search_by_key(&std::cmp::Reverse(at), |&(at, _)| std::cmp::Reverse(at)).ok()
    }

    /// Whether the subtree at `at` is not begun, or begun and not ended.
    fn waits(&self, at: Address) -> bool {
        self.place_of(at).is_some_and(|place| self.roots[place].1.is_some()) || self.begun.iter().any(|begun| begun.at == at)
    }

    /// Takes out and answers all but the subtrees at the addresses
    /// `concerned` and the slices to write.
    fn set_aside(&mut self, concerned: &[Address]) -> Self {
        let mut roots = Vec::new();
        for &at in concerned {
            let place = self.place_of(at);
            roots.extend(place.and_then(|place| self.roots[place].1.take()).map(|displaced| (at, Some(displaced))));
        }
        roots.sort_unstable_by_key(|&(at, _)| std::cmp::Reverse(at));
        self.pass_taken();
        let (begun, left) = std::mem::take(&mut self.begun).into_iter().partition(|begun| concerned.contains(&begun.at));
        self.begun = begun;
        Self { owner: self.owner, held: Vec::new(), roots: std::mem::replace(&mut self.roots, roots), begun: left, slices: Vec::new(), texts: Vec::new() }
    }

    /// Adds what `set_aside` answered to what is left.
    fn take_back(&mut self, left: Self) {
        let unfinished = std::mem::replace(&mut self.roots, left.roots);
        if !unfinished.is_empty() {
            self.wait(unfinished.into_iter().filter_map(|(at, displaced)| Some((at, displaced?))));
        }
        self.begun.retain(|begun| !begun.left.is_empty());
        self.begun.splice(..0, left.begun);
    }
}

#[cfg(test)]
mod tests {
    use super::super::cell::header;
    use super::super::count::tests::{Builder, PAIR};
    use super::super::count::OWNED;
    use super::super::read_copies::{cell, copied_to, copy_all, inside_lies_in, live, move_whole, node, parse, parse_with, parsed, parts, printed_copy, shape_of, slices, texts, Entry, Under::{Child, Comment, Item, Leaf}, LAST, NODE, TEXT};
    use super::super::side::read_source;
    use super::super::standing::standing;
    use super::*;
    use crate::trivia_table::TriviaSide;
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
        assert_eq!(move_whole(&mut arena, copy, to, &[copy]), Ok(Some(Vec::new())));
        let mut turns = 0;
        while arena.moves_wait() {
            let mut budget = 1;
            assert_eq!((arena.move_on(&mut budget), budget), (Ok(()), 0));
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
        assert_eq!(move_whole(&mut arena, copy, to, &[copy]), Ok(Some(Vec::new())));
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
            assert_eq!((arena.text_holds(source), arena.text_holds(to)), (Ok(read_holds + copy_holds - 3), Ok(5)), "{attempt}: the caller's, the moves', the root's and two slices'");
            assert_eq!(texts(&arena, copy), read, "{attempt}");
        }
        let mut budget = 100;
        assert!(arena.move_on(&mut budget).is_err());
        assert!(budget > 0, "what is left of the turn goes to other work");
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
        assert_eq!(move_whole(arena, copies[0], to, &copies), Ok(Some(Vec::new())));
        ([source, to], copies)
    }

    fn entry_of(arena: &ArenaChunks, at: Address) -> Address {
        super::super::side::record_bytes(arena, super::super::Holder::NONE, at).expect("its bytes").entry
    }

    /// The records the cells of `left` name.
    fn named_by(arena: &ArenaChunks, mut left: Vec<Step>) -> Vec<Address> {
        let mut named = Vec::new();
        while let Some(step) = left.pop() {
            match step {
                Step::Items { list, from, to } => left.extend(list.cells(arena).expect("its items").take(to as usize).skip(from as usize).map(Step::Cell)),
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
            let ([source, _], copies) = two_waiting(&mut arena);
            let read = [0, 1].map(|n| texts(&arena, copies[n]));
            arena.move_on(&mut 1).expect("moved");
            let inside: Vec<Address> = named_by(&arena, arena.moves[0].begun[0].left.clone()).into_iter().filter(|&at| entry_of(&arena, at) == source).collect();
            assert_ne!(inside, []);
            arena.move_on(&mut { turns }).expect("moved");
            let left = arena.moves[0].begun[0].left.clone();
            assert_ne!(left, []);
            assert_eq!((arena.finish_moves(copies[0], Some(parts(&[copies[1]], &[]))), inside_lies_in(&arena, copies[1], source)), (Ok(false), false));
            assert_eq!((arena.moves[0].begun.len(), &arena.moves[0].begun[0].left, arena.moves[0].roots.len()), (1, &left, 0));
            assert_eq!(arena.finish_moves(copies[0], Some(parts(&[inside[turns % inside.len()]], &copies[..1]))), Ok(true));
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
            let ([source, _], copies) = two_waiting(&mut arena);
            arena.words_mut(list, 2).expect("the list")[1] = cell(copies[1]).0;
            arena.hold(copies[1]).expect("held by the list");
            arena.move_on(&mut { begun }).expect("moved");
            let on_output = |arena: &ArenaChunks| arena.moves.iter().map(|moves| moves.roots.iter().filter(|(_, root)| root.is_some()).count() + moves.begun.iter().filter(|begun| !begun.left.is_empty()).count()).sum::<usize>();
            assert_eq!((arena.finish_moves(copies[0], Some(parts(&[empty], &[]))), on_output(&arena)), (Ok(false), 2), "{begun}");
            assert_eq!((arena.finish_moves(copies[0], Some(parts(&[part], &[]))), on_output(&arena)), (Ok(false), 1), "{begun}");
            assert!(!inside_lies_in(&arena, copies[1], source));
            assert_eq!(arena.finish_moves(copies[0], Some(parts(&[empty, copies[1], copies[0]], &[]))), Ok(true), "several at once, one of them moved already");
        }
    }

    #[test]
    fn a_subtree_taken_out_leaves_the_others_to_be_found_and_moved_and_one_that_failed_waits_again() {
        let mut arena = Builder::new().arena;
        let tree = parsed(&mut arena);
        let source = read_source(&arena, tree.side).expect("its source");
        let copies = copy_all(&mut arena, &[tree.records[LAST]; 6]).expect("copied");
        let places: Vec<(usize, usize, usize)> = (0..6).map(|n| (36, n * 10, 8)).collect();
        let placed = copied_to(&arena, source, &places);
        let to = arena.keep_output(&[b'x'; 64], placed, BreakSpelling::Lf).expect("room").expect("kept");
        let holders: Vec<[u32; 6]> = (0..6).map(|n| [n * 10, n * 10 + 10, 1, 0, 0, 0]).collect();
        let records: Vec<Address> = [3, 0, 5, 1, 4, 2].map(|n: usize| copies[n]).to_vec();
        let owner = copies[5];
        assert_eq!(arena.move_to_output(shape_of(&arena), owner, to, Unchanged { holders: &holders, records: &records, ..Unchanged::default() }, &[]), Ok(Some(Vec::new())));
        let on = |arena: &ArenaChunks| copies.iter().map(|&at| !inside_lies_in(arena, at, source)).collect::<Vec<_>>();
        assert_eq!((arena.finish_moves(owner, Some(parts(&[copies[2]], &[]))), on(&arena)), (Ok(false), vec![false, false, true, false, false, false]));
        assert_eq!((arena.finish_moves(owner, Some(parts(&[copies[0], copies[2]], &[copies[1]]))), on(&arena)), (Ok(false), vec![true, true, true, false, false, false]));
        assert_eq!(arena.moves[0].roots.len(), 3, "those after the last that waits are dropped");
        let kept = std::mem::replace(&mut arena.moves[0].roots[1].1.as_mut().expect("the second").to, Address::new(4_000, 0).expect("an address"));
        assert!(arena.finish_moves(owner, Some(parts(&[copies[4]], &[]))).is_err());
        arena.moves[0].slices.iter_mut().for_each(|(_, text)| if let TextRef::Slice { entry, .. } = text { *entry = to });
        arena.moves[0].begun.iter_mut().for_each(|begun| begun.displaced.to = kept);
        assert_eq!((arena.finish_moves(owner, None), on(&arena)), (Ok(true), vec![true; 6]));
    }

    /// Keeps the output of a print that wrote `out` and copied `pieces` of the
    /// text at `from`, and has `records` move onto it.
    fn print_onto(arena: &mut ArenaChunks, owner: Address, from: Address, out: &str, pieces: &[(usize, usize, usize)], records: &[Address]) -> Address {
        let placed = copied_to(arena, from, pieces);
        let to = arena.keep_output(out.as_bytes(), placed, BreakSpelling::Lf).expect("room").expect("kept");
        assert_eq!(move_whole(arena, owner, to, records), Ok(Some(Vec::new())));
        to
    }

    /// Has the root of the tree at `at` name `text`, as a changed record names
    /// its bytes of an output.
    fn move_root(arena: &mut ArenaChunks, at: Address, text: TextRef) {
        let (place, ..) = span_place(arena, super::super::side_of(arena, at).expect("its side")).expect("read").expect("its span");
        arena.rewrite(&mut vec![(place, text)]).expect("written");
    }

    #[test]
    fn what_waits_for_an_output_moves_from_where_it_stands_to_the_next_and_ends_as_when_it_moved_to_each() {
        let printed = |turns: Option<usize>| {
            let mut arena = Builder::new().arena;
            let ([source, first], copies) = two_waiting(&mut arena);
            let read = [0, 1].map(|n| texts(&arena, copies[n]));
            match turns {
                Some(turns) => arena.move_on(&mut { turns }).expect("moved"),
                None => arena.finish_moves(copies[0], None).map(|_| ()).expect("moved"),
            }
            let next = print_onto(&mut arena, copies[0], first, &format!("{}--xx{}", &TEXT[36..44], &TEXT[..30]), &[(34, 0, 8), (2, 12, 30)], &copies);
            arena.release(Held::Text(first), false).expect("the caller's hold");
            assert_eq!(copies.iter().map(|&at| entry_of(&arena, at)).collect::<Vec<_>>(), [next, next], "{turns:?}");
            if turns == Some(0) {
                assert!(copies.iter().all(|&at| inside_lies_in(&arena, at, source)), "none of it moved to the first");
                assert!(arena.text_holds(first).is_err(), "nothing names the first any more");
            }
            assert_eq!([0, 1].map(|n| texts(&arena, copies[n])), read, "{turns:?}: while they wait");
            assert_eq!(arena.finish_moves(copies[0], None), Ok(true));
            assert!(arena.text_holds(first).is_err(), "{turns:?}");
            assert_eq!([0, 1].map(|n| texts(&arena, copies[n])), read, "{turns:?}");
            let stand = copies.iter().flat_map(|&at| slices(&arena, at)).map(|(entry, bytes)| (entry == next, bytes)).collect::<Vec<_>>();
            (stand, arena.text_holds(source), arena.text_holds(next))
        };
        let at_once = printed(None);
        for turns in 0..12 {
            assert_eq!(printed(Some(turns)), at_once, "{turns}");
        }
    }

    #[test]
    fn what_waits_inside_a_subtree_that_the_next_print_kept_whole_moves_with_it() {
        for turns in 0..12 {
            let mut arena = Builder::new().arena;
            let tree = parsed(&mut arena);
            let source = read_source(&arena, tree.side).expect("its source");
            let copy = copy_all(&mut arena, &[tree.records[0]]).expect("copied")[0];
            let (read, holds) = (texts(&arena, copy), arena.text_holds(source));
            let mut held = Vec::new();
            record_cells(&arena, copy, arena.record_layout(copy, arena.header_kind(copy).expect("a kind")).expect("a layout").expect("a shape"), Lists::Items, |_, _, word| {
                held.extend(match Cell::decode(word, &arena)? {
                    Cell::Child { at, .. } => Some(at),
                    _ => None,
                });
                Ok(())
            })
            .expect("its cells");
            assert_eq!(held.len(), 2);
            let first = print_onto(&mut arena, copy, source, &format!("xx{TEXT}"), &[(0, 2, 44)], &held);
            move_root(&mut arena, copy, TextRef::Slice { kind: KindId::BLANK, entry: first, offset: 2, len: 44 });
            arena.move_on(&mut { turns }).expect("moved");
            let next = print_onto(&mut arena, copy, first, &format!("--yy{TEXT}"), &[(2, 4, 44)], &[copy]);
            assert_eq!(texts(&arena, copy), read, "{turns}: while it waits");
            assert_eq!(arena.finish_moves(copy, None), Ok(true));
            assert_eq!(texts(&arena, copy), read, "{turns}");
            assert!(!inside_lies_in(&arena, copy, source) && !inside_lies_in(&arena, copy, first) && entry_of(&arena, copy) == next, "{turns}: {:?}", slices(&arena, copy));
            assert_eq!(arena.text_holds(first), Ok(1), "{turns}: the caller's");
            tree.release(&mut arena);
            assert!(arena.text_holds(source).is_err(), "{turns}: of {holds:?}");
        }
    }

    #[test]
    fn what_waits_stays_when_the_next_print_spells_the_text_it_stands_on_and_moves_at_once_in_it() {
        const SAME: &str = "abababab";
        for (at, out) in [(0, 0), (0, 4), (4, 0)] {
            let mut arena = Builder::new().arena;
            let inner = |from: u32| node(from..from + 4, vec![Child(node(from + 2..from + 4, vec![Leaf(from + 3..from + 4)]))]);
            let tree = parse(&mut arena, SAME, &node(0..8, vec![Item(inner(0)), Item(inner(4))]));
            let source = read_source(&arena, tree.side).expect("its source");
            let copy = copy_all(&mut arena, &[tree.records[if at == 0 { 1 } else { 3 }]]).expect("copied")[0];
            let (stood, holds) = (slices(&arena, copy), arena.text_holds(source));
            let first = print_onto(&mut arena, copy, source, &format!("xx{SAME}"), &[(at, at + 2, 4)], &[copy]);
            assert!(arena.moves_wait() && inside_lies_in(&arena, copy, source));
            assert_eq!(print_onto(&mut arena, copy, first, SAME, &[(at + 2, out, 4)], &[copy]), source, "one entry for one text");
            let there = |at: u32| u32::try_from(out).expect("a word") + at - stood[0].1.start;
            let moved: Vec<_> = stood.iter().map(|(entry, bytes)| (*entry, there(bytes.start)..there(bytes.end))).collect();
            assert_eq!((slices(&arena, copy), arena.moves_wait()), (moved, false), "{at} to {out}");
            arena.release(Held::Text(source), false).expect("the second output's hold");
            assert_eq!((arena.text_holds(source), arena.text_holds(first)), (holds, Ok(1)));
        }
    }

    #[test]
    fn a_subtree_that_is_released_waits_no_more_and_the_others_do() {
        for turns in 0..6 {
            let mut arena = Builder::new().arena;
            let ([source, to], copies) = two_waiting(&mut arena);
            let read = texts(&arena, copies[0]);
            arena.move_on(&mut { turns }).expect("moved");
            arena.release(Held::Record(copies[1]), false).expect("released");
            assert!(arena.moves[0].roots.iter().all(|&(at, displaced)| at != copies[1] || displaced.is_none()) && arena.moves[0].begun.iter().all(|begun| begun.at != copies[1]), "{turns}");
            assert_eq!(arena.finish_moves(copies[0], None), Ok(true));
            assert_eq!((texts(&arena, copies[0]), inside_lies_in(&arena, copies[0], source)), (read, false), "{turns}");
            arena.release(Held::Record(copies[0]), false).expect("released");
            arena.release(Held::Text(to), false).expect("the caller's hold");
            assert!(arena.text_holds(to).is_err(), "{turns}");
        }
    }

    #[test]
    fn what_tells_where_a_record_stands_finishes_the_subtrees_with_comments_at_its_edges_alone() {
        let sides: &[(usize, TriviaSide, &[Entry])] = &[(3, TriviaSide::Leading, &[Entry::Record(2)]), (7, TriviaSide::Trailing, &[Entry::Record(8)])];
        for commented in [true, false] {
            let mut arena = Builder::new().arena;
            let under = vec![
                Item(node(4..8, vec![Comment(node(0..3, vec![])), Item(node(4..7, vec![]))])),
                Item(node(10..14, vec![Item(node(10..14, vec![]))])),
                Item(node(20..24, vec![Item(node(21..24, vec![])), Comment(node(26..28, vec![]))])),
            ];
            let tree = parse_with(&mut arena, TEXT, &node(4..24, under), if commented { sides } else { &[] });
            let source = read_source(&arena, tree.side).expect("its source");
            let copy = copy_all(&mut arena, &[tree.records[0]]).expect("copied")[0];
            let list = ListCell::of_word(CellWord(arena.words(copy, 4).expect("the record")[3]), &arena).expect("a list");
            let held: Vec<Address> = list.cells(&arena).expect("its items").map(CellWord::address).collect();
            let to = print_onto(&mut arena, copy, source, &format!("xx{TEXT}"), &[(0, 2, 44)], &held);
            move_root(&mut arena, copy, TextRef::Slice { kind: KindId::BLANK, entry: to, offset: 6, len: 20 });
            let stood = arena.settled_standing(shape_of(&arena), copy, None, false);
            let written = if commented { Span { start: 2, end: 30 } } else { Span { start: 6, end: 26 } };
            assert_eq!(stood.as_ref().map(|found| found.written), Ok(written));
            assert_eq!(held.iter().map(|&at| inside_lies_in(&arena, at, source)).collect::<Vec<_>>(), [!commented, true, !commented], "{commented}");
            assert_eq!(arena.finish_moves(copy, None), Ok(true));
            assert_eq!(standing(&arena, shape_of(&arena), copy, false), stood);
        }
    }

    #[test]
    fn what_waits_stands_on_one_earlier_output_however_many_prints_follow() {
        const COUNT: usize = 12;
        let each = |n: usize| u32::try_from(n * 4).expect("a word");
        let inner = |n: usize| Item(node(each(n)..each(n) + 4, vec![Child(node(each(n) + 1..each(n) + 3, vec![]))]));
        let text = "(00a(01b(02c(03d(04e(05f(06g(07h(08i(09j(10k(11l";
        let mut arena = Builder::new().arena;
        let tree = parse(&mut arena, text, &node(0..each(COUNT), (0..COUNT).map(inner).collect()));
        let source = read_source(&arena, tree.side).expect("its source");
        let copies = copy_all(&mut arena, &(0..COUNT).map(|n| tree.records[1 + 2 * n]).collect::<Vec<_>>()).expect("copied");
        let read: Vec<_> = copies.iter().map(|&at| texts(&arena, at)).collect();
        let shifted = |n: usize| if n == 0 { 0 } else { n % 7 + 1 };
        let mut from = source;
        for n in 1..40 {
            arena.finish_moves(copies[0], Some(parts(&[copies[n % COUNT]], &[]))).expect("moved");
            let pieces: Vec<_> = (0..COUNT).map(|at| (shifted(n - 1) + 4 * at, shifted(n) + 4 * at, 4)).collect();
            let holders: Vec<[u32; 6]> = vec![[0, u32::MAX, u32::try_from(COUNT).expect("a count"), 0, 0, 0]];
            let placed = copied_to(&arena, from, &pieces);
            let to = arena.keep_output(format!("{}{text}{n}", "-".repeat(shifted(n))).as_bytes(), placed, BreakSpelling::Lf).expect("room").expect("kept");
            assert_eq!(arena.move_to_output(shape_of(&arena), copies[0], to, Unchanged { holders: &holders, records: &copies, ..Unchanged::default() }, &[]), Ok(Some(Vec::new())));
            if from != source {
                arena.release(Held::Text(from), false).expect("the caller's hold");
            }
            from = to;
            let mut stand: Vec<Address> = copies.iter().flat_map(|&at| slices(&arena, at)).map(|(entry, _)| entry).filter(|&entry| entry != to && entry != source).collect();
            stand.sort_unstable();
            stand.dedup();
            assert!(stand.len() <= 1, "print {n}: {stand:?}");
            assert_eq!(copies.iter().map(|&at| texts(&arena, at)).collect::<Vec<_>>(), read, "print {n}");
        }
        assert!(!copies.iter().any(|&at| inside_lies_in(&arena, at, source)), "each was gone into");
        assert_eq!(arena.finish_moves(copies[0], None), Ok(true));
        assert_eq!(copies.iter().map(|&at| texts(&arena, at)).collect::<Vec<_>>(), read);
        assert!(copies.iter().flat_map(|&at| slices(&arena, at)).all(|(entry, _)| entry == from));
    }
}
