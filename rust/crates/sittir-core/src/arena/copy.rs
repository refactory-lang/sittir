//! Copies of a record or a list with every record, run and side record under
//! it, each held once, so no record is its source's and the copy's at once.
//! What a builder placed is placed anew where builders write next; the
//! records of one parsed tree are copied together and take a source side
//! record of their own (`ArenaChunks::copy_parsed`). A copy names every
//! `TextRef` its source does, held once more.
//!
//! JavaScript opens every chunk builders write in. So a copy stops at an
//! entry the open chunk has no room for, keeps what it still owes, and goes
//! on in the chunk JavaScript opens for that entry. An entry is placed and
//! named before what it holds, each of its cells absent until the copy of
//! what the cell names is placed. A copy given up part-way, or refused, is
//! thereby a tree like any other, and what releases it gives back all it
//! took.

use super::cell::{header_of, CellWord, ListCell, RELEASED};
use super::count::held;
use super::side::{RowFields, SideFacts, SideRecord};
use super::{Address, ArenaChunks, ArenaError, ArenaRead, ChunkMem, RunNodes, ARENA_RELEASED, LONG_RUN_WORDS};
use crate::record::HEADER_WORDS;
use crate::slot::ChangedEdges;
use crate::types::narrow;

/// The word of a record's header that names its side record.
const SIDE_WORD: u32 = 1;

/// Where builders write next, which JavaScript keeps: the words chunk they
/// append to, its first free word, and how many of its blocks are ranked
/// (`CountTable`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Tail {
    pub chunk: u32,
    pub word: u32,
    pub ranked: u32,
}

/// The word that names an entry of a copy: one of the batch that asks for
/// it, or a word of the entry that holds it, by that entry's address, since
/// a run past a shared chunk's words has items no address names.
#[derive(Debug, Clone, Copy)]
enum Word {
    Asked(usize),
    Held(Address, u32),
}

/// What an entry of a copy is made from.
#[derive(Debug, Clone, Copy)]
enum Source {
    /// The record this cell names, which a builder placed.
    Record(CellWord),
    /// The run this list cell names.
    Run(CellWord),
    /// A side record that holds no rows.
    Side(Address),
    /// A side record of rows. The word that is to name its copy names the
    /// copy of the side record under it until then.
    Rows(Address),
}

/// What a copy keeps from one entry to the next, and between the calls it
/// takes.
#[derive(Debug, Default)]
pub(super) struct Copying {
    /// The entries it still owes, the next one last, each with the word to
    /// name it in.
    owed: Vec<(Source, Word)>,
    /// The parsed records whose copies it still owes, each by the cell naming
    /// it, with the word to name its copy in.
    parsed: Vec<(CellWord, Word)>,
    /// What something an entry it placed holds was refused for.
    refused: Option<ArenaError>,
    /// The changed records it copied, each with its copy, whose side record
    /// names the replacement table of its source's: the table holds no rows of
    /// the copy, which JavaScript gives a table of its own.
    changed: Vec<(Address, Address)>,
    /// The room for an entry's words.
    words: Vec<u32>,
}

/// What came of copying one entry.
enum Step {
    /// It is placed, and this word names it.
    Placed(u32),
    /// The chunk has no room for its this many words.
    Wants(u32),
}

fn malformed(what: &'static str, word: u32) -> ArenaError {
    ArenaError::Malformed { what, word }
}

impl ArenaChunks {
    /// Copies what each pair of `batch` names, a cell and its form, a
    /// record's (`held::RECORD`) or a run's (`held::RUN`), into the chunk at
    /// `tail`, and puts the cell of the copy in its source's place. `tail`
    /// ends past what the copies took of the chunk, refused or not.
    ///
    /// Answers 0 once every copy is whole. Otherwise it answers the words of
    /// the entry the chunk has no room for, and the same batch goes on with
    /// `resumes` set and the tail of a chunk that has it: for
    /// `LONG_RUN_WORDS` or more a chunk of just that length, which the entry
    /// takes whole. Until its copy is begun a pair's cell is 0. Each other
    /// cell holds a count, also where a copy is refused.
    ///
    /// # Errors
    ///
    /// `ARENA_RELEASED` once released, the batch left as it was;
    /// `ArenaError::Malformed` for a batch of an odd length, an unknown form
    /// and a record whose kind has no shape; `ArenaError::Released` for a
    /// released record; and what reading, holding and placing the entries
    /// refuses.
    pub(crate) fn copy_built(&mut self, batch: &mut [u32], tail: &mut Tail, resumes: bool) -> Result<u32, ArenaError> {
        if self.released {
            return Err(ARENA_RELEASED);
        }
        if !resumes {
            self.ask(batch);
        }
        self.table(tail.chunk)?.set_ranked(tail.ranked);
        let copied = self.copy_owed(batch, tail);
        tail.ranked = self.table(tail.chunk)?.ranked();
        copied
    }

    /// The changed records the last batch of copies copied (`copy_built`),
    /// each with its copy.
    pub(crate) fn copied_changed(&self) -> &[(Address, Address)] {
        &self.copying.changed
    }

    /// Owes a copy of what each pair of `batch` names, the first pair's
    /// next.
    fn ask(&mut self, batch: &mut [u32]) {
        let (pairs, rest) = batch.as_chunks_mut::<2>();
        self.copying.owed.clear();
        self.copying.parsed.clear();
        self.copying.changed.clear();
        self.copying.refused = rest.first().map(|&odd| malformed("copied pair", odd));
        for (n, [cell, form]) in pairs.iter_mut().enumerate().rev() {
            if ![held::RECORD, held::RUN].contains(form) {
                self.copying.refused = Some(malformed("copied form", *form));
            }
            self.begin_cell(cell, *form == held::RUN, Word::Asked(n * 2));
        }
    }

    /// Copies each entry owed until none is, one is refused, or the chunk
    /// has no room for the next: what builders placed first, then every
    /// parsed record.
    fn copy_owed(&mut self, batch: &mut [u32], tail: &mut Tail) -> Result<u32, ArenaError> {
        loop {
            if let Some(refusal) = self.copying.refused.take() {
                return Err(refusal);
            }
            let Some((source, to)) = self.copying.owed.pop() else {
                if self.copying.parsed.is_empty() {
                    return Ok(0);
                }
                self.copy_owed_parsed(batch)?;
                continue;
            };
            let step = match source {
                Source::Record(cell) => self.copy_record(cell, tail)?,
                Source::Run(cell) => self.copy_run(cell, tail)?,
                Source::Side(from) => self.copy_side(from, tail)?,
                Source::Rows(from) => {
                    let under = Address(*self.word_at(to, batch)?);
                    self.copy_rows(from, under, tail)?
                }
            };
            match step {
                Step::Placed(named) => *self.word_at(to, batch)? = named,
                Step::Wants(words) => {
                    self.copying.owed.push((source, to));
                    return Ok(words);
                }
            }
        }
    }

    /// Copies the parsed records that are owed, those of one tree together
    /// (`copy_parsed`), and owes what their sides hold of a builder's or of
    /// another tree's.
    fn copy_owed_parsed(&mut self, batch: &mut [u32]) -> Result<(), ArenaError> {
        let mut owed = Vec::with_capacity(self.copying.parsed.len());
        for (cell, to) in std::mem::take(&mut self.copying.parsed) {
            let at = cell.address();
            if ArenaRead::word(self, at)? & RELEASED != 0 {
                return Err(ArenaError::Released(at));
            }
            owed.push((RunNodes::read_of(self, at)?, cell, to));
        }
        owed.sort_by_key(|&(side, ..)| side);
        for asked in owed.chunk_by(|(one, ..), (next, ..)| one == next) {
            let records: Vec<Address> = asked.iter().map(|(_, cell, _)| cell.address()).collect();
            let copied = self.copy_parsed(asked[0].0, &records)?;
            for (&(_, cell, to), copy) in asked.iter().zip(copied.records) {
                *self.word_at(to, batch)? = CellWord::of(copy, ChangedEdges::default())?.0 | cell.edges();
            }
            for (cell, row, word) in copied.owed {
                self.owe(cell, false, Word::Held(row, word));
            }
        }
        Ok(())
    }

    fn word_at<'a>(&'a mut self, word: Word, batch: &'a mut [u32]) -> Result<&'a mut u32, ArenaError> {
        match word {
            Word::Asked(at) => batch.get_mut(at),
            Word::Held(at, word) => self.words_mut(at, word + 1)?.last_mut(),
        }
        .ok_or(malformed("copied word", 0))
    }

    /// Gives the cell at `word` what the copy holds there at first: a copy
    /// of a `TextRef` (`copy_text_ref`); a unit and an absent slot as they
    /// are. For a record, or a run for a `list`, the cell is absent and its
    /// copy owed to the word `to`; for what is refused it is absent.
    fn begin_cell(&mut self, word: &mut u32, list: bool, to: Word) {
        let cell = CellWord(std::mem::take(word));
        let at = cell.address();
        if self.words_mem(at.chunk()).is_some() {
            return self.owe(cell, list, to);
        }
        if at.chunk() == 0 {
            *word = cell.0;
            return;
        }
        match self.copy_text_ref(at, None).and_then(|copy| CellWord::of(copy, ChangedEdges::default())) {
            Ok(copy) => *word = copy.0 | cell.edges(),
            Err(refusal) => self.copying.refused = Some(refusal),
        }
    }

    /// Owes the word `to` the copy of the record `cell` names, or of the run
    /// for a `list`: a list's run is a builder's in every copy, whose holder
    /// a builder's is too.
    fn owe(&mut self, cell: CellWord, list: bool, to: Word) {
        if list {
            self.copying.owed.push((Source::Run(cell), to));
        } else if self.parsed_chunk(cell.address().chunk()) {
            self.copying.parsed.push((cell, to));
        } else {
            self.copying.owed.push((Source::Record(cell), to));
        }
    }

    /// The cell an entry of `words` words takes at the tail; none where the
    /// chunk has no room for it, or, for `LONG_RUN_WORDS` or more, is not a
    /// new one of just its length.
    fn room(&self, tail: &Tail, words: u32) -> Result<Option<CellWord>, ArenaError> {
        let len = self.words_mem(tail.chunk).map_or(0, ChunkMem::len);
        let end = tail.word.checked_add(words).ok_or(ArenaError::Full)? as usize;
        let fits = if words < LONG_RUN_WORDS { end <= len } else { tail.word == 0 && end == len };
        if !fits {
            return Ok(None);
        }
        let at = Address::new(tail.chunk, tail.word).ok_or(ArenaError::Full)?;
        CellWord::of(at, ChangedEdges::default()).map(Some)
    }

    /// Places the entry of `words` at `at`, the room it has at the tail,
    /// held once, and keeps the words' room.
    fn place_words(&mut self, at: CellWord, words: Vec<u32>, tail: &mut Tail) -> Result<(), ArenaError> {
        let len = narrow(words.len());
        self.place(at.address(), 1)?;
        self.words_mut(at.address(), len)?.copy_from_slice(&words);
        tail.word += len;
        self.copying.words = words;
        Ok(())
    }

    /// The `len` words at `at`, in the room kept for an entry's.
    fn read_words(&mut self, at: Address, len: u32) -> Result<Vec<u32>, ArenaError> {
        let mut words = std::mem::take(&mut self.copying.words);
        words.clear();
        words.extend_from_slice(ArenaRead::words(self, at, len)?);
        Ok(words)
    }

    fn copy_record(&mut self, cell: CellWord, tail: &mut Tail) -> Result<Step, ArenaError> {
        let from = cell.address();
        let header = ArenaRead::word(self, from)?;
        if header & RELEASED != 0 {
            return Err(ArenaError::Released(from));
        }
        let (kind, 0) = header_of(header) else { return Err(malformed("copied record flags", header)) };
        let shape = (self.shape)(kind).ok_or(malformed("copied record kind", u32::from(kind.0)))?;
        let len = shape.words.max(HEADER_WORDS);
        let Some(at) = self.room(tail, len)? else { return Ok(Step::Wants(len)) };
        let mut words = self.read_words(from, len)?;
        for held in shape.cells.iter().rev() {
            self.begin_cell(&mut words[held.word as usize], held.run, Word::Held(at.address(), held.word));
        }
        let side = Address(std::mem::take(&mut words[SIDE_WORD as usize]));
        if SideFacts::names_table(self, side)? {
            self.copying.changed.push((from, at.address()));
        }
        self.owe_side(side, Word::Held(at.address(), SIDE_WORD));
        self.place_words(at, words, tail)?;
        Ok(Step::Placed(at.0 | cell.edges()))
    }

    /// Owes the copy of the side record `side`, if it is one, to the word
    /// `to`: the one under its rows first, which the rows' copy then takes
    /// over from `to`.
    fn owe_side(&mut self, side: Address, to: Word) {
        if side == Address::NONE {
            return;
        }
        let under = match RowFields::read(self, side) {
            Ok(None) => Some(side),
            Ok(Some(rows)) => {
                self.copying.owed.push((Source::Rows(side), to));
                rows.next
            }
            Err(refusal) => {
                self.copying.refused = Some(refusal);
                None
            }
        };
        self.copying.owed.extend(under.map(|under| (Source::Side(under), to)));
    }

    fn copy_run(&mut self, cell: CellWord, tail: &mut Tail) -> Result<Step, ArenaError> {
        let len = ListCell::of_word(cell, self)?.len.checked_add(1).ok_or(ArenaError::Full)?;
        let Some(at) = self.room(tail, len)? else { return Ok(Step::Wants(len)) };
        let mut words = self.read_words(cell.address(), len)?;
        for item in (1..len).rev() {
            self.begin_cell(&mut words[item as usize], false, Word::Held(at.address(), item));
        }
        self.place_words(at, words, tail)?;
        Ok(Step::Placed(at.0))
    }

    /// Copies a side record of no rows, which holds its span's entry once
    /// more. A builder's holds no count.
    fn copy_side(&mut self, from: Address, tail: &mut Tail) -> Result<Step, ArenaError> {
        let side = SideRecord::read(self, from)?;
        let mut words = std::mem::take(&mut self.copying.words);
        words.clear();
        side.write(&mut |written| {
            words.extend_from_slice(written);
            Ok(Address::NONE)
        })?;
        let len = narrow(words.len());
        let Some(at) = self.room(tail, len)? else { return Ok(Step::Wants(len)) };
        if let Some(span) = side.at {
            self.hold_text(span.entry())?;
        }
        if let Some(table) = side.table {
            self.hold(table)?;
        }
        self.place_words(at, words, tail)?;
        Ok(Step::Placed(at.address().0))
    }

    /// Copies a side record of rows over the copy `under` of the side record
    /// under it, whose one count it takes over.
    fn copy_rows(&mut self, from: Address, under: Address, tail: &mut Tail) -> Result<Step, ArenaError> {
        let rows = RowFields::read(self, from)?.ok_or(malformed("copied rows", from.0))?;
        let rows = RowFields { next: Some(under).filter(|&under| under != Address::NONE), ..rows };
        let mut words = rows.words()?;
        let len = narrow(words.len());
        let Some(at) = self.room(tail, len)? else { return Ok(Step::Wants(len)) };
        for word in rows.cell_words() {
            self.begin_cell(&mut words[word as usize], true, Word::Held(at.address(), word));
        }
        self.place_words(at, words, tail)?;
        Ok(Step::Placed(at.address().0))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::cell::{header, HeaderLayout};
    use crate::arena::copy_parsed::tests::{node, parse, parsed_live, Spelling, Under};
    use crate::arena::count::tests::{Builder, LEAF, PAIR};
    use crate::arena::count::{Held, OWNED};
    use crate::arena::{BuiltWriter, ParsedWriter, RecordSpace, CHUNK_WORDS};
    use crate::layout_kinds::LayoutKinds;
    use crate::types::KindId;

    /// The words each shared chunk a copy goes on in holds.
    const ROOMY: u32 = 1024;

    /// A pair of a leaf and a list, with a comment, a setting and the name of
    /// a parsed node beside it. Under it lie each form a cell holds, records
    /// and runs a builder placed, a `TextRef`, two parsed records and a unit,
    /// and a pair with a line apart in its header and rows alone beside it.
    struct Tree {
        root: Address,
        text: Address,
        read: Address,
    }

    fn cell(at: Address, edges: u32) -> u32 {
        at.0 << 2 | edges
    }

    fn row(built: &mut Builder, cells: &[u32]) -> CellWord {
        let words: Vec<u32> = std::iter::once(narrow(cells.len())).chain(cells.iter().copied()).collect();
        ListCell::word(built.place(&words, 1)).expect("a list cell")
    }

    /// A list of `words` words, each item `item`, in a chunk of its own, the
    /// builder's own chunk left open.
    fn row_of(built: &mut Builder, words: u32, item: u32) -> Address {
        let own = built.arena.alloc_own_words(words).expect("a chunk");
        let run = Address::new(own.chunk, 0).expect("its first word");
        let mut list = vec![item; words as usize];
        list[0] = words - 1;
        built.arena.words_mut(run, words).expect("its words").copy_from_slice(&list);
        built.arena.place(run, 1).expect("placed");
        run
    }

    fn tree(built: &mut Builder) -> Tree {
        let text = BuiltWriter::new(&mut built.arena).text_ref(LEAF, "// a").expect("a TextRef");
        let [_, read, other] = parse(&mut built.arena, "read", &node(0..4, vec![Under::Item(node(0..2, Vec::new())), Under::Item(node(2..4, Vec::new()))])).records[..] else { panic!("three records") };
        let unit = CellWord::unit(KindId(9)).expect("a unit").0;
        let (first, inner, comment, item) = (built.place(&[header(LEAF, 0), 0], 1), built.place(&[header(LEAF, 0), 0], 1), built.place(&[header(LEAF, 0), 0], 1), built.place(&[header(LEAF, 0), 0], 1));
        let nested = row(built, &[cell(inner, 0), cell(text, 0)]);
        let alone = RowFields { trailing: Some(row(built, &[unit])), ..RowFields::default() };
        let alone = built.place(&alone.words().expect("its words"), 1);
        let apart = HeaderLayout { trailing: LayoutKinds::BLANKLINE, ..HeaderLayout::default() }.onto(header(PAIR, 0)).expect("a header");
        let nested = built.place(&[apart, alone.0, cell(read, 1), nested.0], 1);
        let items = row(built, &[cell(nested, 0), unit, cell(other, 0), cell(item, 3)]);
        for at in [read, other] {
            built.arena.hold(at).expect("held by a cell each");
        }
        let again = built.arena.copy_text_ref(text, None).expect("a TextRef of the row's own");
        let settings = SideRecord { separator_kind: Some(KindId(7)), ..SideRecord::default() };
        let settings = settings.write(&mut |words| Ok(built.place(words, 1))).expect("written");
        let (leading, site) = (row(built, &[cell(comment, 0), cell(again, 0)]), row(built, &[unit]));
        let rows = RowFields { next: Some(settings), leading: Some(leading), inner: Some(CellWord(0)), sites: vec![(RowFields::site_key(3, 1, 1), site)], ..RowFields::default() };
        let rows = built.place(&rows.words().expect("its words"), 1);
        let root = built.place(&[header(PAIR, 0), rows.0, cell(first, 2), items.0], OWNED | 1);
        Tree { root, text, read }
    }

    /// What `at`, a record's or a `list`'s run, spells all the way down, and
    /// each entry it holds.
    fn whole(built: &Builder, at: Address, list: bool) -> (String, Vec<Address>) {
        let mut spelling = Spelling::of(&built.arena);
        let spelled = if list { spelling.list(CellWord(cell(at, 0))) } else { spelling.record(at) };
        (spelled, spelling.met)
    }

    impl Builder {
        /// One call for `batch`, from the builder's tail or in the chunk
        /// `own`, as JavaScript makes it.
        fn copy(&mut self, batch: &mut [u32], own: Option<u32>, resumes: bool) -> Result<u32, ArenaError> {
            let mut tail = own.map_or(Tail { chunk: self.chunk, word: self.used, ranked: narrow(self.ranked) }, |chunk| Tail { chunk, word: 0, ranked: 0 });
            let wants = self.arena.copy_built(batch, &mut tail, resumes);
            if own.is_none() {
                (self.used, self.ranked) = (tail.word, tail.ranked as usize);
            }
            wants
        }

        fn open(&mut self, words: u32) {
            let made = self.arena.alloc_words(words).expect("a chunk");
            (self.chunk, self.mem, self.used, self.ranked) = (made.chunk, made.mem, 0, 0);
        }

        /// Copies what `asked` names, going on in shared chunks of `room`
        /// words and in chunks of their own, and answers the copies with the
        /// words each call wanted.
        fn copies(&mut self, asked: &[(Address, u32)], room: u32) -> (Vec<Address>, Vec<u32>) {
            let mut batch: Vec<u32> = asked.iter().flat_map(|&(at, form)| [cell(at, 0), form]).collect();
            let mut wanted = vec![self.copy(&mut batch, None, false).expect("begun")];
            while let Some(&words @ 1..) = wanted.last() {
                let own = (words >= LONG_RUN_WORDS).then(|| self.arena.alloc_own_words(words).expect("a chunk").chunk);
                if own.is_none() && self.used + words > narrow(self.mem.len()) {
                    self.open(room.max(words));
                }
                wanted.push(self.copy(&mut batch, own, true).expect("gone on"));
            }
            (batch.iter().step_by(2).map(|&cell| CellWord(cell).address()).collect(), wanted)
        }
    }

    /// The pool entry the `TextRef` at `text` names.
    fn entry_of(built: &mut Builder, text: Address) -> Address {
        built.arena.live_text_ref(text).expect("a live TextRef").entry()
    }

    #[test]
    fn a_copy_has_its_own_of_every_record_and_of_every_text_ref_over_the_text_its_source_names() {
        let mut built = Builder::new();
        let Tree { root, text, read } = tree(&mut built);
        let entry = entry_of(&mut built, text);
        let (reads, holds, live) = (built.arena.count_of(read).expect("a count"), built.arena.text_holds(entry).expect("held"), built.arena.text_live(text.chunk()).expect("live"));
        let (copies, wanted) = built.copies(&[(root, held::RECORD)], ROOMY);
        let (source, own) = whole(&built, root, false);
        let (copy, copied) = whole(&built, copies[0], false);
        assert_eq!((copy, wanted), (source, vec![0]), "one call copies it as it is");
        assert_eq!(copied.len(), own.len());
        assert!(copied.iter().all(|at| !own.contains(at)), "no entry of the source is the copy's");
        assert!(copied.iter().all(|&at| built.arena.count_of(at) == Ok(1)), "each held once, and by no handle");
        assert_eq!(built.arena.count_of(read), Ok(reads), "the copy names no parsed node, neither by a side nor by a cell");
        assert_eq!(built.arena.text_live(text.chunk()), Some(live + 2), "a TextRef of the copy's own for the cell and for the row");
        assert_eq!(built.arena.text_holds(entry), Ok(holds + 2), "each holding the entry once");
    }

    #[test]
    fn a_source_and_its_copy_are_released_in_either_order() {
        for copy_first in [true, false] {
            let mut built = Builder::new();
            let Tree { root, text, read } = tree(&mut built);
            let entry = entry_of(&mut built, text);
            let parsed = parsed_live(&built.arena);
            let (copies, _) = built.copies(&[(root, held::RECORD)], ROOMY);
            let kept = whole(&built, root, false).0;
            let order = if copy_first { [(copies[0], false), (root, true)] } else { [(root, true), (copies[0], false)] };
            built.release(order[0].0, order[0].1).expect("released");
            assert_eq!(whole(&built, order[1].0, false).0, kept, "what is left is whole");
            built.release(order[1].0, order[1].1).expect("released");
            assert_eq!(built.arena.live_entries(), 0);
            assert_eq!((built.arena.count_of(read), built.arena.text_live(text.chunk()), built.arena.text_holds(entry).is_err()), (Ok(1), Some(0), true), "the parsed tree's own count alone is left: every TextRef freed, and the entry they held retired");
            assert_eq!(parsed_live(&built.arena), parsed, "and no copy of its records");
        }
    }

    #[test]
    fn a_copy_goes_on_in_each_chunk_opened_for_it() {
        let mut built = Builder::new();
        let Tree { root, .. } = tree(&mut built);
        let list = built.arena.words(root, 4).expect("the root")[3];
        built.open(8);
        let (copies, wanted) = built.copies(&[(root, held::RECORD), (CellWord(list).address(), held::RUN)], 8);
        assert!(wanted.len() > 5, "{wanted:?}: each chunk holds one entry or two");
        for (copy, (source, list)) in copies.iter().zip([(root, false), (CellWord(list).address(), true)]) {
            let (spelled, own) = whole(&built, *copy, list);
            assert_eq!(spelled, whole(&built, source, list).0);
            assert!(own.iter().all(|&at| built.arena.count_of(at) == Ok(1)));
        }
    }

    #[test]
    fn a_long_run_takes_no_chunk_but_a_new_one_of_just_its_length() {
        let mut built = Builder::new();
        let unit = CellWord::unit(KindId(9)).expect("a unit").0;
        let list = row(&mut built, &vec![unit; LONG_RUN_WORDS as usize - 1]);
        let mut batch = [list.0, held::RUN];
        assert_eq!(built.copy(&mut batch, None, false), Ok(LONG_RUN_WORDS), "the open chunk has room for it");
        for words in [LONG_RUN_WORDS + 1, LONG_RUN_WORDS - 1] {
            built.open(words);
            assert_eq!((built.copy(&mut batch, None, true), built.used, batch[0]), (Ok(LONG_RUN_WORDS), 0, 0), "a chunk of {words} words");
        }
        built.open(LONG_RUN_WORDS);
        assert_eq!((built.copy(&mut batch, None, true), built.used), (Ok(0), LONG_RUN_WORDS));
        assert_eq!(whole(&built, CellWord(batch[0]).address(), true).0, whole(&built, list.address(), true).0);
        built.open(ROOMY);
        let shorter = row_of(&mut built, LONG_RUN_WORDS - 1, unit);
        assert_eq!(built.copies(&[(shorter, held::RUN)], ROOMY).1, [0], "a shorter one goes on in the open chunk");
    }

    #[test]
    fn a_long_run_is_copied_into_a_chunk_of_its_own_past_any_word_an_address_names() {
        let mut built = Builder::new();
        let leaf = built.place(&[header(LEAF, 0), 0], 1);
        let len = CHUNK_WORDS + 300;
        let run = row_of(&mut built, len + 1, CellWord::unit(KindId(9)).expect("a unit").0);
        *built.arena.words_mut(run, CHUNK_WORDS + 200).expect("its words").last_mut().expect("an item") = cell(leaf, 0);
        let root = built.place(&[header(PAIR, 0), 0, 0, cell(run, 0)], OWNED | 1);
        let (copies, wanted) = built.copies(&[(root, held::RECORD)], ROOMY);
        assert_eq!(wanted, [len + 1, 2, 0], "a chunk for the run, then the open one again for its item");
        assert_eq!(whole(&built, copies[0], false).0, whole(&built, root, false).0);
        assert_eq!(copies[0].chunk(), leaf.chunk(), "the open chunk stays open");
    }

    #[test]
    fn a_copy_given_up_part_way_gives_back_all_it_took() {
        for calls in 1.. {
            let mut built = Builder::new();
            let Tree { root, text, read } = tree(&mut built);
            let entry = entry_of(&mut built, text);
            let before = (built.arena.live_entries(), parsed_live(&built.arena), built.arena.count_of(read), built.arena.text_live(text.chunk()), built.arena.text_holds(entry));
            built.open(4);
            let mut batch = [cell(root, 0), held::RECORD, cell(root, 0), held::RECORD];
            let mut wants = built.copy(&mut batch, None, false).expect("begun");
            for _ in 1..calls {
                if wants > 0 {
                    built.open(wants);
                    wants = built.copy(&mut batch, None, true).expect("gone on");
                }
            }
            for &copy in batch.iter().step_by(2).filter(|&&copy| copy != 0) {
                built.arena.release(Held::Record(CellWord(copy).address()), false).expect("released");
            }
            assert_eq!((built.arena.live_entries(), parsed_live(&built.arena), built.arena.count_of(read), built.arena.text_live(text.chunk()), built.arena.text_holds(entry)), before, "after {calls} calls");
            if wants == 0 {
                assert!(calls > 20, "{calls} calls: one for each entry");
                break;
            }
        }
    }

    #[test]
    fn a_refused_batch_leaves_no_cell_that_holds_no_count_and_nothing_no_cell_names() {
        let mut built = Builder::new();
        let Tree { root, read, .. } = tree(&mut built);
        let freed = Address::new(77, 0).expect("an address");
        let (released, strange) = (built.leaf(), built.place(&[header(KindId(99), 0), 0], OWNED | 1));
        built.arena.hold(released).expect("held");
        built.release(released, true).expect("released");
        built.release(released, false).expect("released");
        let gone = ParsedWriter::new(&mut built.arena).push(&[header(LEAF, 0), 0]).expect("a read's record");
        built.release(gone, false).expect("released");
        let ended = row(&mut built, &[cell(gone, 0)]);
        let list = row(&mut built, &[cell(read, 0), cell(freed, 0), cell(read, 0)]);
        let mut holder = |side: Address, list: CellWord| {
            let nested = built.place(&[header(PAIR, 0), side.0, cell(read, 0), list.0], 1);
            cell(built.place(&[header(PAIR, 0), 0, cell(nested, 0), 0], OWNED | 1), 0)
        };
        let (cut, sideless, countless, edged) = (holder(Address::NONE, list), holder(freed, CellWord(0)), holder(Address::NONE, ended), holder(Address::NONE, CellWord(list.0 | 1)));
        let root = cell(root, 0);
        let out_of_bounds = ArenaError::OutOfBounds { chunk: 77, word: 0, len: 1 };
        let before = (built.arena.live_entries(), built.arena.count_of(read));
        for (mut batch, refusal) in [
            (vec![root, held::RECORD, 7], malformed("copied pair", 7)),
            (vec![root, held::RECORD, root, held::SIDE], malformed("copied form", held::SIDE)),
            (vec![cell(released, 0), held::RECORD, root, held::RECORD], ArenaError::Released(released)),
            (vec![root, held::RECORD, cell(strange, 0), held::RECORD], malformed("copied record kind", 99)),
            (vec![root, held::RECORD, cut, held::RECORD], out_of_bounds.clone()),
            (vec![root, held::RECORD, sideless, held::RECORD], out_of_bounds),
            (vec![root, held::RECORD, countless, held::RECORD], ArenaError::Released(gone)),
            (vec![root, held::RECORD, edged, held::RECORD], malformed("list cell edges", list.0 | 1)),
        ] {
            assert_eq!(built.copy(&mut batch, None, false), Err(refusal));
            for &copy in batch.iter().step_by(2).filter(|&&copy| copy > 7) {
                built.arena.release(Held::Record(CellWord(copy).address()), false).expect("released");
            }
            assert_eq!((built.arena.live_entries(), built.arena.count_of(read)), before);
        }
        let nowhere = built.arena.copy_built(&mut [root, held::SIDE], &mut Tail { chunk: 77, word: 0, ranked: 0 }, false);
        assert!(matches!(nowhere, Err(ArenaError::OutOfBounds { .. })), "a chunk that isn't live is refused before a form");
        assert_eq!(built.copies(&[(CellWord(root).address(), held::RECORD)], ROOMY).1, [0], "and the next copy is whole");
    }

    #[test]
    fn a_builder_places_on_past_a_copy() {
        let mut built = Builder::new();
        let Tree { root, .. } = tree(&mut built);
        for _ in 0..40 {
            built.leaf();
        }
        let copies = built.copies(&[(root, held::RECORD)], ROOMY).0;
        let after: Vec<Address> = (0..80).map(|_| built.leaf()).collect();
        assert!(after.iter().all(|&at| built.arena.count_of(at) == Ok(OWNED | 1)));
        assert!(whole(&built, copies[0], false).1.iter().all(|&at| built.arena.count_of(at) == Ok(1)));
    }
}
