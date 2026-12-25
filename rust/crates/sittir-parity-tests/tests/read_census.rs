//! The read coordinate census (`docs/superpowers/probes/2026-11-17-read-coordinate-census/`):
//! the words a parsed read stores, by role, and what a read without
//! fixed-token rows would need stamped. Ignored; run one grammar and corpus
//! at a time:
//!
//! `SITTIR_CENSUS_GRAMMAR=<lang> SITTIR_CENSUS_CORPUS=<label>
//! SITTIR_CENSUS_SOURCES=<file | list:<file of paths> | json:<paired-run corpus>>
//! SITTIR_CENSUS_OUT=<jsonl> cargo test -p sittir-parity-tests --no-default-features
//! --features arena --test read_census -- --ignored`
//!
//! Paths are absolute: the test runs in its crate's directory. Each run
//! appends one JSON line; `analyze.mjs` in the probe's directory turns the
//! lines into the report. The `textref` section is the text-reference census
//! (`docs/superpowers/probes/2026-12-07-textref-census/`), read by that
//! probe's own `analyze.mjs`. `SITTIR_CENSUS_LEAVES=<file>` also writes each
//! leaf and captured-text cell's facts, one line each, for the lookup probe
//! of the text-reference candidates, and `SITTIR_CENSUS_READS=<file>` each
//! read's words by what holds them. `read_chunk_numbers`, run the same way
//! with `--exact read_chunk_numbers`, reads every source into one engine and
//! appends the chunks it then holds, by what they hold; `SITTIR_CENSUS_SOURCES`
//! may there name several specs, comma-separated.
#![cfg(feature = "arena")]

use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::Write as _;

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::site::{site_row, CellSite};
use sittir_core::arena::{header_of, text_span, Address, ArenaRead, Cell, CellWord, HydrateNode, ListCell, RecordCells, RecordGrammar, MAX_CHUNKS};
use sittir_core::engine::{Backing, Engine, EngineGrammar, Records};
use sittir_core::nodes::{Kid, Nodes, Step, Visit};
use sittir_core::options::ResolvedOptions;
use sittir_core::read::{Route, Router};
use sittir_core::types::{Delimiter, KindId, NodeIndex};

#[derive(Default, serde::Serialize)]
struct Count {
    n: u64,
    words: u64,
}

impl Count {
    fn add(&mut self, words: u64) {
        self.n += 1;
        self.words += words;
    }
}

#[derive(Default, serde::Serialize)]
struct Tally {
    grammar: String,
    corpus: String,
    sources: u64,
    source_bytes: u64,
    parse_errors: u64,
    read_chunks: u64,
    /// The words of the reads' entries whose count is live, each entry as
    /// long as the walk found it.
    live_words: u64,
    /// The words from each read chunk's start to its last entry's end.
    used_words: u64,
    /// The bytes every chunk of the reads' engines takes, its counts
    /// included (`ArenaChunks::allocated_bytes`).
    allocated_bytes: u64,
    /// The most bytes the chunks of one read's engine take: what of a
    /// run's peak resident set the arena holds.
    largest_read_bytes: u64,
    /// Entries the walk did not reach, each taken to run to the next entry's
    /// start, or for a chunk's last entry to its last nonzero word.
    entries_unwalked: u64,
    /// Each entry the walk reached, by its address: its words.
    #[serde(skip)]
    extents: HashMap<u32, u64>,
    records: Count,
    records_header_only: u64,
    records_error: u64,
    records_extra: u64,
    record_gap_words: u64,
    side_records: Count,
    side_encoded_words: u64,
    side_rows: Count,
    side_row_runs: Count,
    side_fields: BTreeMap<String, Count>,
    read_sides: Count,
    side_at_zero_width: u64,
    side_at_header_only: u64,
    side_at_extra: u64,
    side_at_error: u64,
    run_records: Count,
    rows: BTreeMap<String, Count>,
    cells: BTreeMap<String, Count>,
    leaf_cells: BTreeMap<String, Count>,
    unit_cells: BTreeMap<String, Count>,
    /// The unit cells that keep no row: a unit read as its kind alone,
    /// with no bytes of its own in the read.
    units_row_less: Count,
    list_cells: Count,
    list_runs: Count,
    cell_rows_named: u64,
    cell_rows_kind_mismatch: u64,
    cell_rows_not_a_row: u64,
    cell_row_kind_pairs: BTreeMap<String, u64>,
    /// The largest row a leaf or unit cell names, the largest record address
    /// a child cell names, and the longest captured string: what a one-word
    /// parsed cell keeps in 30 bits.
    largest_row: u32,
    largest_child_address: u32,
    longest_text: u32,
    /// Leaf cells and unit cells that name a row, by `form\tmissing\tkind`:
    /// a unit's row is `MISSING` (`is`), holds a `MISSING` row (`holds`) or
    /// neither (`no`); `kind` says whether the kind the cell holds is its
    /// row's `NodeFacts::kind`, only its `display()`, or neither.
    row_cells: BTreeMap<String, u64>,
    /// Those whose kind is not their row's `NodeFacts::kind`, by
    /// `form cell -> kind / display`.
    row_cell_kind_pairs: BTreeMap<String, u64>,
    /// Row-1 cells by `holder kind -> cell kind`: whether the kind a holder's
    /// own content holds follows from the holder's kind alone.
    row_one_by_holder: BTreeMap<String, u64>,
    /// The first source example of each `row_cell_kind_pairs` key:
    /// `label@start..end: text`.
    row_cell_examples: BTreeMap<String, String>,
    stage_one: StageOne,
    textref: TextRefCensus,
}

/// What a text reference would name in place of a row, and what a row holds
/// besides a leaf's kind and span.
#[derive(Default, serde::Serialize)]
struct TextRefCensus {
    /// Leaf cells, and captured-text cells, by the byte length of their span,
    /// bucketed by `length_bucket`.
    leaf_lengths: BTreeMap<&'static str, u64>,
    text_lengths: BTreeMap<&'static str, u64>,
    /// The largest byte offset a leaf's or captured string's span ends at.
    largest_end: u32,
    /// Every row, by `role\tfact` for each fact it holds beyond its kind and
    /// span, and `role\trows` for all of them.
    row_facts: BTreeMap<String, u64>,
    /// Leaf cells by `holder kind id\tslot key`, then by the id of the kind
    /// each holds: ids, since several rules can show one name.
    slot_leaf_kinds: BTreeMap<String, BTreeMap<String, u64>>,
    /// Leaf cells, and captured-text cells, by `form\tlength bits\toffset
    /// bits`: the bits a span's length takes, and the bits its start takes
    /// counted from its holder's start.
    span_bits: BTreeMap<String, u64>,
    /// The words the reads' word chunks hold, written or not.
    chunk_capacity_words: u64,
    /// Records whose run holds an error, a missing node, a trivia row or an
    /// unnamed row: a run that stays when a leaf's row and the record entries
    /// leave it.
    runs_kept: u64,
    /// Allocations longer than a chunk, each of which takes a chunk of its
    /// own sized to it, leaving the chunk reads share open: their count and
    /// their words.
    own_chunks: u64,
    own_chunk_words: u64,
    /// Reads whose records' side records name more than one read.
    reads_with_several_sources: u64,
    /// The read every record's side record names, for the read being walked.
    #[serde(skip)]
    named_reads: HashSet<u32>,
    /// Where `SITTIR_CENSUS_LEAVES` names a file, one line per leaf and
    /// captured-text cell, in walk order: `form source holder holder-kind
    /// holder-start slot-key kind start end`, a captured text's kind 0.
    #[serde(skip)]
    leaves: Option<std::io::BufWriter<std::fs::File>>,
    /// The index of the source being walked, in the corpus's order.
    #[serde(skip)]
    source_index: usize,
    /// Where `SITTIR_CENSUS_READS` names a file, one JSON line per read: its
    /// words by what holds them (`ReadWords`).
    #[serde(skip)]
    reads: Option<std::io::BufWriter<std::fs::File>>,
}

/// A read's words by what holds them, the difference of the tally across
/// the read's walk: its chunks' live words, used extent and capacity, its records,
/// side records and list runs, its side-row records and their list runs,
/// its read-level sides, each side-record field's words,
/// the run's record entries and rows by role, its extra and error records,
/// its leaf and captured-text cells, and whether the read has a root.
#[derive(Default, serde::Serialize)]
struct ReadWords {
    source: usize,
    live_words: u64,
    used_words: u64,
    allocated_bytes: u64,
    capacity: u64,
    records: u64,
    side: u64,
    list_runs: u64,
    side_records: u64,
    side_rows: u64,
    side_row_runs: u64,
    read_sides: u64,
    side_fields: BTreeMap<String, u64>,
    node_records: u64,
    run_records: u64,
    rows: BTreeMap<String, u64>,
    runs_kept: u64,
    records_extra: u64,
    records_error: u64,
    leaf_cells: u64,
    text_cells: u64,
    own_chunks: u64,
    own_chunk_words: u64,
    root: bool,
}

impl ReadWords {
    fn of(tally: &Tally) -> Self {
        let mut rows = BTreeMap::new();
        for (key, count) in &tally.rows {
            *rows.entry(key.split('\t').next().unwrap_or_default().to_string()).or_default() += count.words;
        }
        Self {
            source: tally.textref.source_index,
            live_words: tally.live_words,
            used_words: tally.used_words,
            allocated_bytes: tally.allocated_bytes,
            capacity: tally.textref.chunk_capacity_words,
            records: tally.records.words,
            side: tally.side_encoded_words,
            list_runs: tally.list_runs.words,
            side_records: tally.side_records.n,
            side_rows: tally.side_rows.words,
            side_row_runs: tally.side_row_runs.words,
            read_sides: tally.read_sides.words,
            side_fields: tally.side_fields.iter().map(|(field, count)| (field.clone(), count.words)).collect(),
            node_records: tally.side_fields.get("node").map_or(0, |count| count.n),
            run_records: tally.run_records.words,
            rows,
            runs_kept: tally.textref.runs_kept,
            records_extra: tally.records_extra,
            records_error: tally.records_error,
            leaf_cells: tally.leaf_cells.values().map(|count| count.n).sum(),
            text_cells: tally.textref.text_lengths.values().sum(),
            own_chunks: tally.textref.own_chunks,
            own_chunk_words: tally.textref.own_chunk_words,
            root: false,
        }
    }

    fn since(mut self, before: &Self) -> Self {
        let minus = |after: &mut BTreeMap<String, u64>, before: &BTreeMap<String, u64>| {
            for (key, words) in after.iter_mut() {
                *words -= before.get(key).copied().unwrap_or_default();
            }
            after.retain(|_, words| *words > 0);
        };
        self.live_words -= before.live_words;
        self.used_words -= before.used_words;
        self.allocated_bytes -= before.allocated_bytes;
        self.capacity -= before.capacity;
        self.records -= before.records;
        self.side -= before.side;
        self.list_runs -= before.list_runs;
        self.side_records -= before.side_records;
        self.side_rows -= before.side_rows;
        self.side_row_runs -= before.side_row_runs;
        self.read_sides -= before.read_sides;
        minus(&mut self.side_fields, &before.side_fields);
        self.node_records -= before.node_records;
        self.run_records -= before.run_records;
        minus(&mut self.rows, &before.rows);
        self.runs_kept -= before.runs_kept;
        self.records_extra -= before.records_extra;
        self.records_error -= before.records_error;
        self.leaf_cells -= before.leaf_cells;
        self.text_cells -= before.text_cells;
        self.own_chunks -= before.own_chunks;
        self.own_chunk_words -= before.own_chunk_words;
        self
    }
}

/// Notes the entry at `at`, `words` words long, and whether it takes a
/// chunk of its own.
fn allocated(tally: &mut Tally, at: Address, words: u64) {
    tally.extents.insert(at.0, words);
    if words > u64::from(sittir_core::arena::CHUNK_WORDS) {
        tally.textref.own_chunks += 1;
        tally.textref.own_chunk_words += words;
    }
}

/// The bucket of a span `len` bytes long.
/// Counts a cell's span by the bits its length takes and the bits its start
/// takes counted from its holder's start.
fn count_span_bits(tally: &mut Tally, form: &str, (start, end): (u32, u32), holder_start: u32) {
    let offset = start.checked_sub(holder_start).expect("a cell's span starts within its holder's");
    *tally.textref.span_bits.entry(format!("{form}\t{}\t{}", (end - start).bit_width(), offset.bit_width())).or_default() += 1;
}

/// Writes a leaf or captured-text cell's line to the leaf dump, when one is open.
fn dump_cell(tally: &mut Tally, form: &str, (holder, holder_kind, holder_start): (Address, KindId, u32), key: &str, kind: KindId, (start, end): (u32, u32)) {
    let source = tally.textref.source_index;
    if let Some(leaves) = tally.textref.leaves.as_mut() {
        writeln!(leaves, "{form}\t{source}\t{}\t{}\t{holder_start}\t{key}\t{}\t{start}\t{end}", holder.0, holder_kind.0, kind.0).expect("the leaf dump writes");
    }
}

fn length_bucket(len: u32) -> &'static str {
    match len {
        0 => "0",
        1 => "1",
        2..=3 => "2-3",
        4..=7 => "4-7",
        8..=15 => "8-15",
        16..=31 => "16-31",
        32..=63 => "32-63",
        64..=255 => "64-255",
        256..=4095 => "256-4095",
        _ => "4096+",
    }
}


/// The form of a cell that names a row.
#[derive(Clone, Copy)]
enum Naming {
    Leaf,
    Unit,
}

impl Naming {
    fn name(self) -> &'static str {
        match self {
            Naming::Leaf => "leaf",
            Naming::Unit => "unit",
        }
    }
}

/// What a read with no row for a fixed token or a unit has to answer from
/// elsewhere, counted over the records' navigation.
#[derive(Default, serde::Serialize)]
struct StageOne {
    /// Variable-text leaves ending in a line break whose next token starts
    /// at their end and is a token stage one drops.
    abutting_leaves: u64,
    /// Lists of a kind whose separator is a choice, with at least one gap.
    choice_lists: u64,
    choice_gaps: u64,
    /// Gaps whose separator is not their list's majority.
    choice_outliers: u64,
    /// Lists whose record stamps a delimiter.
    flanked_lists: u64,
    /// Flanked lists whose kind leaves the trailing flank optional and whose
    /// stamped trailing flag differs from the kind rule: a separator child
    /// follows the list's last item.
    delimiter_disagreements: u64,
    /// Those disagreements by list kind: stamped none where the kind rule
    /// says trailing, and stamped trailing where it says none.
    delimiter_to_trailing: BTreeMap<String, u64>,
    delimiter_to_none: BTreeMap<String, u64>,
    /// Items `$descendants` yields today for a named token no cell holds, by
    /// `holder > token (unit|node)`.
    named_fixed_query_items: BTreeMap<String, u64>,
    /// Every case behind a non-zero disagreement or named fixed item.
    cases: Vec<String>,
}

type ShapeFn = fn(KindId) -> Option<sittir_core::arena::RecordShape>;

thread_local! {
    static SHAPES: std::cell::RefCell<Option<ShapeFn>> = const { std::cell::RefCell::new(None) };
}

fn census<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, name: &str, corpus: &str, sources: &[(String, String)]) -> Tally {
    SHAPES.with(|shapes| *shapes.borrow_mut() = Some(N::shape));
    let model = ListModel::of(name);
    let mut tally = Tally { grammar: name.to_string(), corpus: corpus.to_string(), ..Tally::default() };
    tally.textref.leaves = std::env::var("SITTIR_CENSUS_LEAVES").ok().map(|path| std::io::BufWriter::new(std::fs::File::create(path).expect("the leaf dump opens")));
    tally.textref.reads = std::env::var("SITTIR_CENSUS_READS").ok().map(|path| std::io::BufWriter::new(std::fs::File::create(path).expect("the read dump opens")));
    for (index, (label, source)) in sources.iter().enumerate() {
        tally.textref.source_index = index;
        let before = ReadWords::of(&tally);
        let text = source.as_str();
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let parsed = engine.parse_records::<N>(source).expect("a read");
        if let Some(root) = parsed.root {
            engine
                .read_node(parsed.identity(), root, |tree, at| stage_one(grammar, tree, at, source, label, &model, &mut tally.stage_one))
                .expect("the records read")
                .expect("a read wrote the root's record");
        }
        tally.sources += 1;
        tally.source_bytes += source.len() as u64;
        if !parsed.errors.is_empty() {
            tally.parse_errors += 1;
        }
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        tally.allocated_bytes += built.allocated_bytes() as u64;
        tally.largest_read_bytes = tally.largest_read_bytes.max(built.allocated_bytes() as u64);
        tally.extents.clear();
        if let Some(root) = parsed.root {
            let read = sittir_core::arena::RunNodes::read_of(arena, root).expect("the root's read");
            let own_spans = SideRecord::read(arena, read).expect("the read's own side record").spans_and_starts;
            let spans_and_starts = SideRecord {
                spans: sittir_core::arena::read_spans(arena, read).expect("the read's spans"),
                starts: sittir_core::arena::read_entry_starts(arena, read).expect("the read's starts").map(<[u32]>::to_vec),
                ..SideRecord::default()
            };
            let own = encoded(&SideRecord::of_read(parsed.source, sittir_core::arena::read_breaks(arena, parsed.read).expect("the source's line breaks"))).len() as u64;
            let spans = encoded(&spans_and_starts).len() as u64;
            tally.read_sides.add(own + spans);
            allocated(&mut tally, read, own);
            if let Some(at) = own_spans {
                allocated(&mut tally, at, spans);
            }
            let mut seen = HashSet::new();
            let mut pending = vec![root];
            tally.textref.named_reads.clear();
            while let Some(at) = pending.pop() {
                if seen.insert(at) {
                    walk_record(arena, at, &grammar, &mut tally, &mut pending, (label, text));
                }
            }
            if tally.textref.named_reads.len() > 1 {
                tally.textref.reads_with_several_sources += 1;
            }
        }
        for n in (1..MAX_CHUNKS).filter(|&n| arena.parsed_chunk(n)) {
            if let Some(chunk) = arena.chunk(n) {
                tally.read_chunks += 1;
                tally.textref.chunk_capacity_words += chunk.len() as u64;
                extents_in(&mut tally, arena, n, chunk, &built.entry_starts(n));
            }
        }
        if tally.textref.reads.is_some() {
            let line = serde_json::to_string(&ReadWords { root: parsed.root.is_some(), ..ReadWords::of(&tally).since(&before) }).expect("a read's words serialize");
            if let Some(reads) = tally.textref.reads.as_mut() {
                writeln!(reads, "{line}").expect("the read dump writes");
            }
        }
    }
    for dump in [tally.textref.leaves.as_mut(), tally.textref.reads.as_mut()].into_iter().flatten() {
        dump.flush().expect("a dump flushes");
    }
    tally
}

/// Adds read chunk `n`'s entries, which start at `starts`, to the live
/// words and the used extent: each entry as long as the walk found it, or
/// to the next entry's start, or, for an unwalked last entry, to `chunk`'s
/// last nonzero word.
fn extents_in(tally: &mut Tally, arena: &dyn ArenaRead, n: u32, chunk: &[u32], starts: &[u32]) {
    for (index, &start) in starts.iter().enumerate() {
        let at = Address::new(n, start).expect("an entry's address");
        let words = if let Some(&words) = tally.extents.get(&at.0) {
            words
        } else {
            tally.entries_unwalked += 1;
            u64::from(starts.get(index + 1).map_or_else(|| chunk[start as usize..].iter().rposition(|&word| word != 0).map_or(1, |last| narrow(last + 1)), |&next| next - start))
        };
        if !arena.released(at) {
            tally.live_words += words;
        }
        if index + 1 == starts.len() {
            tally.used_words += u64::from(start) + words;
        }
    }
}

/// The entry a list's run is: its length word, one word before the first
/// item `ListCell::run` names.
fn run_entry(list: ListCell) -> Address {
    Address::new(list.run.chunk(), list.run.word() - 1).expect("a run's length word")
}

fn narrow(n: usize) -> u32 {
    u32::try_from(n).expect("a chunk's words fit 32 bits")
}

fn kind_name<G: EngineGrammar>(_: &G, kind: KindId) -> String {
    if kind == KindId::ERROR {
        "ERROR".to_string()
    } else {
        G::kind_name(kind).to_string()
    }
}

fn kind_id<G: EngineGrammar>(grammar: &G, kind: KindId) -> String {
    format!("{}#{}", kind_name(grammar, kind), kind.0)
}

fn walk_record<G: EngineGrammar>(arena: &dyn ArenaRead, at: Address, grammar: &G, tally: &mut Tally, pending: &mut Vec<Address>, (label, text): (&str, &str)) {
    let header = arena.words(at, 2).expect("a header");
    let (kind, flags) = header_of(header[0]);
    assert_eq!(flags, 0, "{label} {text:?}: the record at {} holds header flags no writer sets", at.0);
    let side_at = Address(header[1]);
    let record_shape = if kind == KindId::ERROR { None } else { SHAPES.with(|shapes| (shapes.borrow().as_ref().expect("shapes"))(kind)) };
    let header_only = record_shape.is_none_or(|shape| shape.cells.is_empty());
    tally.records.add(u64::from(record_shape.map_or(2, |shape| shape.words.max(2))));
    allocated(tally, at, u64::from(record_shape.map_or(2, |shape| shape.words.max(2))));
    if header_only {
        tally.records_header_only += 1;
    }
    if kind == KindId::ERROR {
        tally.records_error += 1;
    }
    let mut side = SideRecord::read(arena, side_at).expect("a side record");
    let rows = std::mem::take(&mut side.rows);
    let side_at = if rows.is_empty() { side_at } else { rows.next.unwrap_or(Address::NONE) };
    if !rows.is_empty() {
        let written = rows.words().expect("a side record of rows encodes");
        let at = Address(header[1]);
        assert_eq!(arena.words(at, u32::try_from(written.len()).expect("within a chunk")).expect("its words"), written.as_slice(), "the side record of rows at {at:?} reads back as its encoder writes it");
        tally.side_rows.add(written.len() as u64);
        allocated(tally, at, written.len() as u64);
        for cell in rows.cells().filter(|cell| cell.0 != 0) {
            let row = ListCell::of_word(cell, arena).expect("a row");
            tally.side_row_runs.add(1 + u64::from(row.len));
            allocated(tally, run_entry(row), 1 + u64::from(row.len));
        }
    }
    tally.textref.named_reads.extend(side.read.map(|read| read.0));
    let extra = side.node.is_some_and(|facts| facts.extra);
    if extra {
        tally.records_extra += 1;
    }
    if side_at != Address::NONE {
        let written = encoded(&side);
        let len = u32::try_from(written.len()).expect("a side record within a chunk");
        assert_eq!(arena.words(side_at, len).expect("the side record's words"), written.as_slice(), "the side record at {side_at:?} reads back as its encoder writes it");
        tally.side_encoded_words += u64::from(len);
        allocated(tally, side_at, u64::from(len));
        side_words(&side, header_only, extra, kind == KindId::ERROR, tally);
    }
    let word_of: Vec<usize> = std::iter::once(0).chain(side.run.iter().scan(0, |word, run_entry| {
        *word += run_entry.words() as usize;
        Some(*word)
    })).collect();
    let entry_at_word: HashMap<usize, usize> = word_of.iter().enumerate().map(|(entry, &word)| (word, entry)).collect();
    let mut named: HashMap<usize, (KindId, Naming, &'static str)> = HashMap::new();
    let mut own: Vec<(KindId, Naming)> = Vec::new();
    let record_entry: HashMap<Address, usize> = side.run.iter().enumerate().filter_map(|(entry, run_entry)| match *run_entry { RunEntry::Record { at, .. } => Some((at, entry)), RunEntry::Row { .. } => None }).collect();
    let mut lists: Vec<Vec<usize>> = Vec::new();
    let holder_start = side.at.and_then(text_span).map_or(0, |span| span.start);
    if let Some(shape) = record_shape {
        let record = arena.words(at, shape.words.max(2)).expect("a record");
        let cell_words = u32::try_from(shape.cells.len()).expect("a record's cells fit a word count");
        tally.record_gap_words += u64::from(shape.words.max(2) - 2 - cell_words);
        for &cell in shape.cells {
            let word = CellWord(record[cell.word as usize]);
            if !cell.run {
                count_cell(word, cell, CellSite { word: cell.word, item: 0 }, (at, holder_start), arena, grammar, tally, pending, "", &mut named, &mut own);
                continue;
            }
            tally.list_cells.add(1);
            let list = ListCell::of_word(word, arena).expect("a list cell");
            if list.len > 0 {
                tally.list_runs.add(1 + u64::from(list.len));
                allocated(tally, run_entry(list), 1 + u64::from(list.len));
            }
            let mut items = Vec::new();
            for (n, item) in (0..).zip(list.cells(arena).expect("list items")) {
                match count_cell(item, cell, CellSite { word: cell.word, item: n }, (at, holder_start), arena, grammar, tally, pending, "item ", &mut named, &mut own) {
                    Some(Item::Row(word)) => items.extend(entry_at_word.get(&word).copied()),
                    Some(Item::Record(child)) => items.extend(record_entry.get(&child).copied()),
                    None => {}
                }
            }
            items.sort_unstable();
            if !items.is_empty() {
                lists.push(items);
            }
        }
    }
    for (cell_kind, naming) in own {
        *tally.row_one_by_holder.entry(format!("{}\t{}\t{}", naming.name(), kind_id(grammar, kind), kind_id(grammar, cell_kind))).or_default() += 1;
        let row_kind = side.at.map(|_| kind);
        let compared = if row_kind == Some(cell_kind) { "kind" } else { "neither" };
        *tally.row_cells.entry(format!("{}\trow-1\t{compared}", naming.name())).or_default() += 1;
        let facts = match side.node {
            None => "no facts",
            Some(facts) => match (cell_kind == facts.kind, cell_kind == facts.stamped_kind()) {
                (true, true) => "kind",
                (true, false) => "kind-only",
                (false, true) => "display-only",
                (false, false) => "neither",
            },
        };
        *tally.row_cells.entry(format!("{}\trow-1 node facts\t{facts}", naming.name())).or_default() += 1;
        if compared != "kind" {
            *tally.row_cell_kind_pairs.entry(format!("{} row-1 {} -> {}", naming.name(), kind_name(grammar, cell_kind), row_kind.map_or_else(|| "no AT".to_string(), |kind| kind_name(grammar, kind)))).or_default() += 1;
        }
    }
    let named: HashMap<usize, (KindId, Naming, &'static str)> = named.into_iter().filter_map(|(word, named)| entry_at_word.get(&word).map(|&entry| (entry, named))).collect();
    let holder = kind_name(grammar, kind);
    let trivia_holder = extra || kind == KindId::ERROR;
    let mut open: Vec<(usize, String, &'static str)> = Vec::new();
    let mut separators: Vec<HashSet<KindId>> = vec![HashSet::new(); lists.len()];
    for (list, items) in lists.iter().enumerate() {
        for entry in items[0] + 1..*items.last().expect("an item") {
            if items.binary_search(&entry).is_ok() || named.contains_key(&entry) {
                continue;
            }
            if let Some(RunEntry::Row { facts, inner: 0, .. }) = side.run.get(entry) {
                if !facts.extra {
                    separators[list].insert(facts.kind);
                }
            }
        }
    }
    let mut keeps_run = false;
    for (entry, run_entry) in side.run.iter().enumerate() {
        while open.last().is_some_and(|(last, _, _)| *last < entry) {
            open.pop();
        }
        match *run_entry {
            RunEntry::Record { at, .. } => {
                tally.run_records.add(u64::from(run_entry.words()));
                pending.push(at);
                if named.contains_key(&entry) {
                    tally.cell_rows_not_a_row += 1;
                }
            }
            RunEntry::Row { facts, span, inner, .. } => {
                if let Some(&(cell_kind, naming, slot)) = named.get(&entry) {
                    tally.cell_rows_named += 1;
                    if !cell_holds_row_kind(cell_kind, facts) {
                        tally.cell_rows_kind_mismatch += 1;
                        *tally.cell_row_kind_pairs.entry(format!("{} -> {} / {}", kind_name(grammar, cell_kind), kind_name(grammar, facts.kind), kind_name(grammar, facts.stamped_kind()))).or_default() += 1;
                    }
                    let missing = match naming {
                        Naming::Leaf => "-",
                        Naming::Unit if facts.missing => "is",
                        Naming::Unit => {
                            let end = word_of[entry + 1] + inner as usize;
                            let held = side.run[entry + 1..].iter().zip(&word_of[entry + 1..]).take_while(|&(_, &word)| word < end).any(|(inside, _)| matches!(inside, RunEntry::Row { facts, .. } if facts.missing));
                            if held { "holds" } else { "no" }
                        }
                    };
                    let compared = match (cell_kind == facts.kind, cell_kind == facts.stamped_kind()) {
                        (true, true) => "kind",
                        (true, false) => "kind-only",
                        (false, true) => "display-only",
                        (false, false) => "neither",
                    };
                    *tally.row_cells.entry(format!("{}\t{missing}\t{compared}", naming.name())).or_default() += 1;
                    if compared != "kind" {
                        let key = format!("{}\t{compared}\t{}\t{}\t{}\t{}\t{slot}", naming.name(), kind_id(grammar, cell_kind), kind_id(grammar, facts.kind), kind_id(grammar, facts.stamped_kind()), kind_id(grammar, kind));
                        tally.row_cell_examples.entry(key.clone()).or_insert_with(|| {
                            let shown: String = text.get(span.start as usize..span.end as usize).unwrap_or("?").chars().take(60).collect();
                            format!("{label}@{}..{}: {shown:?}", span.start, span.end)
                        });
                        *tally.row_cell_kind_pairs.entry(key).or_default() += 1;
                    }
                }
                let role = if named.contains_key(&entry) {
                    "slot"
                } else if facts.extra || trivia_holder {
                    "trivia"
                } else {
                    "unnamed"
                };
                keeps_run |= role != "slot" || facts.missing || facts.holds_error || facts.kind == KindId::ERROR;
                let held = [
                    ("rows", true),
                    ("extra", facts.extra),
                    ("missing", facts.missing),
                    ("holds_error", facts.holds_error),
                    ("aliased", facts.alias.is_some()),
                    ("field", facts.field.is_some()),
                    ("named", facts.named),
                    ("abuts_next", facts.abuts_next),
                    ("inner", inner > 0),
                    ("zero_width", span.start == span.end),
                    ("error_kind", facts.kind == KindId::ERROR),
                ];
                for (fact, _) in held.into_iter().filter(|&(_, set)| set) {
                    *tally.textref.row_facts.entry(format!("{role}\t{fact}")).or_default() += 1;
                }
                let list_place = lists.iter().zip(&separators).find_map(|(items, kinds)| {
                    let (first, last) = (items[0], *items.last().expect("an item"));
                    if entry > first && entry < last && items.binary_search(&entry).is_err() {
                        Some("between-list-items")
                    } else if entry == last + 1 && kinds.contains(&facts.kind) {
                        Some("after-last-list-item-as-a-separator")
                    } else {
                        None
                    }
                });
                let (parent, place) = match open.last() {
                    Some((_, row_kind, "slot")) => (row_kind.clone(), "under-slot-row"),
                    Some((_, row_kind, "trivia")) => (row_kind.clone(), "under-trivia-row"),
                    Some((_, row_kind, _)) => (row_kind.clone(), "under-unnamed-row"),
                    None => (holder.clone(), list_place.unwrap_or("in-record")),
                };
                let shape = if inner > 0 { "has-inner" } else { "leaf" };
                let width = if facts.missing {
                    "missing"
                } else if span.start == span.end {
                    "zero-width"
                } else {
                    "wide"
                };
                let key = format!(
                    "{role}\t{parent}\t{place}\t{}\t{}\t{}\t{shape}\t{width}",
                    kind_name(grammar, facts.kind),
                    kind_name(grammar, facts.stamped_kind()),
                    if facts.named { "named" } else { "anonymous" }
                );
                tally.rows.entry(key).or_default().add(u64::from(run_entry.words()));
                if inner > 0 {
                    let parent_role = match open.last() {
                        Some((_, _, "slot")) => "slot",
                        Some((_, _, "trivia")) => "trivia",
                        _ => role,
                    };
                    open.push((entry_at_word[&(word_of[entry + 1] + inner as usize)] - 1, kind_name(grammar, facts.kind), parent_role));
                }
            }
        }
    }
    if keeps_run {
        tally.textref.runs_kept += 1;
    }
    for &entry in named.keys() {
        if entry >= side.run.len() {
            tally.cell_rows_not_a_row += 1;
        }
    }
}

enum Item {
    Row(usize),
    Record(Address),
}

#[allow(clippy::too_many_arguments, reason = "a cell fills the tally, the pending records and the named rows of its record")]
fn count_cell<G: EngineGrammar>(word: CellWord, shape: sittir_core::arena::CellShape, site: CellSite, (holder, holder_start): (Address, u32), arena: &dyn ArenaRead, grammar: &G, tally: &mut Tally, pending: &mut Vec<Address>, place: &str, named: &mut HashMap<usize, (KindId, Naming, &'static str)>, own: &mut Vec<(KindId, Naming)>) -> Option<Item> {
    let cell = Cell::decode(word, arena).expect("a parsed cell");
    let row = match cell {
        Cell::Leaf { .. } | Cell::Unit { .. } => site_row(arena, holder, site).ok(),
        _ => None,
    };
    let item = match cell {
        Cell::Leaf { .. } | Cell::Unit { .. } => row.filter(|&row| row >= 2).map(|row| Item::Row(row as usize - 2)),
        Cell::Child { at, .. } => Some(Item::Record(at)),
        _ => None,
    };
    let span_of = |text| text_span(arena.text_ref_at(text).expect("a TextRef")).expect("a read's slice");
    let form = match cell {
        Cell::Absent => "absent",
        Cell::Leaf { kind, text, .. } => {
            let span = span_of(text);
            tally.leaf_cells.entry(kind_name(grammar, kind)).or_default().add(1);
            *tally.textref.leaf_lengths.entry(length_bucket(span.end - span.start)).or_default() += 1;
            tally.textref.largest_end = tally.textref.largest_end.max(span.end);
            count_span_bits(tally, "leaf", (span.start, span.end), holder_start);
            let holder_kind = header_of(arena.word(holder).expect("a header")).0;
            dump_cell(tally, "leaf", (holder, holder_kind, holder_start), shape.key, kind, (span.start, span.end));
            *tally.textref.slot_leaf_kinds.entry(format!("{}\t{}", holder_kind.0, shape.key)).or_default().entry(kind.0.to_string()).or_default() += 1;
            match row {
                Some(row) if row >= 2 => {
                    tally.largest_row = tally.largest_row.max(row);
                    named.insert(row as usize - 2, (kind, Naming::Leaf, shape.key));
                }
                Some(row) => {
                    tally.largest_row = tally.largest_row.max(row);
                    own.push((kind, Naming::Leaf));
                }
                None => {}
            }
            "leaf"
        }
        Cell::Text { text } => {
            let span = span_of(text);
            tally.longest_text = tally.longest_text.max(span.end - span.start);
            *tally.textref.text_lengths.entry(length_bucket(span.end - span.start)).or_default() += 1;
            tally.textref.largest_end = tally.textref.largest_end.max(span.end);
            count_span_bits(tally, "text", (span.start, span.end), holder_start);
            let holder_kind = header_of(arena.word(holder).expect("a header")).0;
            dump_cell(tally, "text", (holder, holder_kind, holder_start), shape.key, KindId(0), (span.start, span.end));
            "text"
        }
        Cell::Child { at, .. } => {
            tally.largest_child_address = tally.largest_child_address.max(at.0);
            pending.push(at);
            "child"
        }
        Cell::Unit { kind } => {
            tally.unit_cells.entry(kind_name(grammar, kind)).or_default().add(1);
            if row.is_none() {
                tally.units_row_less.add(1);
            }
            if let Some(row) = row {
                tally.largest_row = tally.largest_row.max(row);
            }
            if let Some(row) = row.filter(|&row| row >= 2) {
                named.insert(row as usize - 2, (kind, Naming::Unit, shape.key));
            } else if row == Some(1) {
                own.push((kind, Naming::Unit));
            }
            "unit"
        }
        _ => "other",
    };
    tally.cells.entry(format!("{place}{form}")).or_default().add(1);
    item
}

fn encoded(side: &SideRecord) -> Vec<u32> {
    let mut written = Vec::new();
    side.write(&mut |words| {
        written = words.to_vec();
        Ok(Address::NONE)
    })
    .expect("a side record encodes");
    written
}

type Clear = fn(&mut SideRecord);

const SIDE_FIELDS: [(&str, Clear); 17] = [
    ("at", |side| side.at = None),
    ("edges", |side| side.edges = None),
    ("span", |side| side.span = None),
    ("sides", |side| side.sides = None),
    ("delimiter", |side| side.delimiter = None),
    ("separator_kind", |side| side.separator_kind = None),
    ("flanks", |side| side.flanks = sittir_core::layout_kinds::Flanks::default()),
    ("slots", |side| side.slots.clear()),
    ("parent", |side| side.parent = None),
    ("node", |side| side.node = None),
    ("source", |side| side.source = None),
    ("read", |side| side.read = None),
    ("depth", |side| side.depth = 0),
    ("run", |side| side.run.clear()),
    ("spans", |side| side.spans.clear()),
    ("starts", |side| side.starts = None),
    ("spans_and_starts", |side| side.spans_and_starts = None),
];

fn words_after_flags(side: &SideRecord) -> u64 {
    encoded(side).len().saturating_sub(1) as u64
}

fn side_words(side: &SideRecord, header_only: bool, extra: bool, error: bool, tally: &mut Tally) {
    let mut total = 1u64;
    tally.side_fields.entry("flags".to_string()).or_default().add(1);
    let whole = words_after_flags(side);
    for (name, clear) in SIDE_FIELDS {
        let mut without = side.clone();
        clear(&mut without);
        let words = whole - words_after_flags(&without);
        if words > 0 {
            tally.side_fields.entry(name.to_string()).or_default().add(words);
            total += words;
        }
    }
    if let Some(span) = side.at.and_then(text_span) {
        if span.start == span.end {
            tally.side_at_zero_width += 1;
        }
        if header_only {
            tally.side_at_header_only += 1;
        }
        if extra {
            tally.side_at_extra += 1;
        }
        if error {
            tally.side_at_error += 1;
        }
    }
    tally.side_records.add(total);
}

/// Each source of `spec` with the label a case names it by: its path, or its
/// place in a paired-run corpus.
fn sources_of(spec: &str) -> Vec<(String, String)> {
    let read = |path: &str| std::fs::read_to_string(path).unwrap_or_else(|e| panic!("{path}: {e}"));
    if let Some(list) = spec.strip_prefix("list:") {
        read(list).lines().filter(|line| !line.is_empty()).map(|path| (path.to_string(), read(path))).collect()
    } else if let Some(json) = spec.strip_prefix("json:") {
        let entries: Vec<serde_json::Value> = serde_json::from_str(&read(json)).expect("corpus json");
        entries.iter().enumerate().map(|(n, entry)| (format!("{json}#{n}"), entry["source"].as_str().expect("a source").to_string())).collect()
    } else {
        vec![(spec.to_string(), read(spec))]
    }
}

/// A grammar's list kinds, by kind name, from its node model: the separators
/// each one's rule allows, and the kinds that leave the trailing flank
/// optional.
struct ListModel {
    separators: HashMap<String, Vec<String>>,
    trailing_optional: HashSet<String>,
}

/// Whether a separator child follows the last item of its slot.
fn trailing_by_kind(routes: &[Route]) -> bool {
    routes.iter().enumerate().any(|(at, route)| match *route {
        Route::Separator { slot, .. } => {
            let item = |route: &Route| matches!(*route, Route::Slot { slot: of, .. } if of == slot);
            routes[..at].iter().any(item) && !routes[at + 1..].iter().any(item)
        }
        _ => false,
    })
}

impl ListModel {
    fn of(grammar: &str) -> Self {
        let path = format!("{}/../../../packages/{grammar}/.sittir/node-model.json5", env!("CARGO_MANIFEST_DIR"));
        let model: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{path}: {e}"))).expect("a node model");
        let nodes = model["nodes"].as_array().expect("the model's nodes");
        let separators = nodes
            .iter()
            .filter_map(|node| {
                let names: Vec<String> = match (&node["separator"], &node["separatorCandidateKindNames"]) {
                    (serde_json::Value::String(one), _) => vec![one.clone()],
                    (_, serde_json::Value::Array(many)) => many.iter().filter_map(|value| value.as_str().map(str::to_string)).collect(),
                    _ => return None,
                };
                let kinds = std::iter::once(node["kind"].as_str()?.to_string()).chain(node["shownAs"].as_array().into_iter().flatten().filter_map(|shown| shown.as_str().map(str::to_string)));
                Some(kinds.map(move |kind| (kind, names.clone())).collect::<Vec<_>>())
            })
            .flatten()
            .collect();
        let trailing_optional = nodes
            .iter()
            .filter(|node| node["trailingDelimiter"].as_str() == Some("optional"))
            .flat_map(|node| std::iter::once(node["kind"].as_str()).chain(node["shownAs"].as_array().into_iter().flatten().map(serde_json::Value::as_str)))
            .flatten()
            .map(str::to_string)
            .collect();
        Self { separators, trailing_optional }
    }

    fn is_choice(&self, list: &str) -> bool {
        self.separators.get(list).is_some_and(|names| names.len() > 1)
    }
}

/// What stage one does with a node of the read: keeps it (a record, slot
/// content held as a leaf, trivia, or what a kept row holds), or drops it (a
/// fixed token, a unit, or what a dropped row holds).
#[derive(Clone, Copy, PartialEq, Eq)]
enum Fate {
    Record,
    Kept,
    Dropped,
}

/// The stage-one tallies of the read at `root`.
fn stage_one<G: RecordGrammar + Copy>(grammar: G, tree: &Records<'_, G>, root: NodeIndex, source: &str, label: &str, model: &ListModel, tally: &mut StageOne) {
    let mut nodes = tree.nodes();
    let mut met: Vec<(Kid, Option<NodeIndex>, bool, bool)> = Vec::new();
    let mut open: Vec<(NodeIndex, bool, bool)> = Vec::new();
    nodes.walk(root, &mut |step, kid| match step {
        Step::Meet => {
            let (under_trivia, inside_extra) = open.last().map_or((false, false), |&(_, trivia, extra)| (trivia, extra));
            met.push((*kid, open.last().map(|&(index, ..)| index), under_trivia, inside_extra));
            open.push((kid.index, under_trivia || kid.extra || kid.error(), inside_extra || kid.extra));
            Visit::Enter
        }
        Step::Leave => {
            open.pop();
            Visit::Enter
        }
    });
    let mut fates: HashMap<NodeIndex, Fate> = HashMap::new();
    let name = |kind: KindId| G::kind_name(kind).to_string();
    for &(kid, parent, under_trivia, _) in &met {
        let fate = match tree.name_at(kid.index) {
            Some(named) if named.site().is_none() => Fate::Record,
            _ if kid.extra || kid.error() || under_trivia => Fate::Kept,
            Some(_) => {
                if grammar.unit_id(&mut nodes, &kid).is_some() {
                    Fate::Dropped
                } else {
                    Fate::Kept
                }
            }
            None => match parent.and_then(|parent| fates.get(&parent)) {
                Some(Fate::Kept) => Fate::Kept,
                Some(Fate::Dropped) => Fate::Dropped,
                _ => Fate::Dropped,
            },
        };
        fates.insert(kid.index, fate);
    }
    let leaves: Vec<&(Kid, Option<NodeIndex>, bool, bool)> = met.iter().filter(|(kid, ..)| kid.count == 1).collect();
    for pair in leaves.windows(2) {
        let (leaf, next) = (pair[0].0, pair[1].0);
        let ends_line = leaf.end > leaf.start && source.as_bytes().get(leaf.end as usize - 1) == Some(&b'\n');
        if fates[&leaf.index] == Fate::Kept && ends_line && next.start == leaf.end && fates[&next.index] == Fate::Dropped {
            tally.abutting_leaves += 1;
        }
    }
    let arena = tree.records_arena();
    for &(kid, ..) in &met {
        if fates[&kid.index] != Fate::Record {
            continue;
        }
        let list = name(kid.grammar);
        if model.is_choice(&list) {
            if let Some(routed) = grammar.slot_routes(&mut nodes, &kid) {
                for slot in sittir_core::list_slots::slot_gaps(&routed) {
                    if slot.gaps.is_empty() {
                        continue;
                    }
                    let kinds: Vec<KindId> = slot.gaps.iter().map(|gap| gap.separator.kind).collect();
                    let majority = sittir_core::list_slots::majority(&kinds, None);
                    tally.choice_lists += 1;
                    tally.choice_gaps += kinds.len() as u64;
                    tally.choice_outliers += kinds.iter().filter(|&&kind| Some(kind) != majority).count() as u64;
                }
            }
        }
        let Some(record) = tree.name_at(kid.index).map(|named| Address(named.address())) else { continue };
        let side_at = Address(arena.words(record, 2).expect("a header")[1]);
        let Some(delimiter) = SideRecord::read(arena, side_at).expect("a side record").delimiter else { continue };
        tally.flanked_lists += 1;
        if !model.trailing_optional.contains(&list) {
            continue;
        }
        let Some(routed) = grammar.slot_routes(&mut nodes, &kid) else { continue };
        let stamped = delimiter.has(Delimiter::TRAILING);
        let by_kind = trailing_by_kind(&routed.routes);
        if stamped != by_kind {
            tally.delimiter_disagreements += 1;
            let flips = if by_kind { &mut tally.delimiter_to_trailing } else { &mut tally.delimiter_to_none };
            *flips.entry(list.clone()).or_default() += 1;
            let tail: Vec<String> = routed.children.iter().zip(&routed.routes).rev().take(3).rev().map(|(child, route)| format!("{} {route:?} {}..{}", name(child.grammar), child.start, child.end)).collect();
            tally.cases.push(format!("delimiter\t{label}\t{list}\t{}..{}\tstamped trailing {stamped}\tby kind {by_kind}\tlast kids {}", kid.start, kid.end, tail.join(", ")));
        }
    }
    let surface = grammar.surface_kinds();
    for &(kid, parent, _, inside_extra) in &met {
        if kid.index == root || inside_extra || kid.extra {
            continue;
        }
        if !kid.named || surface.is_depth_member(kid.grammar) || !(kid.error() || grammar.admits(kid.grammar, kid.display)) {
            continue;
        }
        let unit = grammar.unit_id(&mut nodes, &kid);
        let Some(parent) = parent else { continue };
        let holder = nodes.kid(parent);
        let role = match grammar.router(holder.grammar, holder.display) {
            Some(Router::Children(route, ..)) => match route(&kid) {
                Ok(Route::Slot { .. }) => None,
                Ok(Route::Separator { .. }) => Some("separator"),
                Ok(Route::Layout) => Some("layout"),
                Ok(Route::Trivia) | Err(_) => None,
            },
            _ => Some("envelope"),
        }
        .filter(|_| fates.get(&kid.index) == Some(&Fate::Dropped));
        if unit.is_none() && role.is_some() && matches!(grammar.router(holder.grammar, holder.display), Some(Router::Children(..))) && !kid.error() {
            continue;
        }
        if let Some(role) = role {
            let form = if unit.is_some() { "unit" } else { "node" };
            *tally.named_fixed_query_items.entry(format!("{} > {} ({role}, {form})", name(holder.grammar), name(kid.grammar))).or_default() += 1;
            tally.cases.push(format!("query\t{label}\t{} > {}\t{}..{}\t{role}\t{form}", name(holder.grammar), name(kid.grammar), kid.start, kid.end));
        }
    }
}

/// Whether a cell naming a row holds the kind the row holds: the one the read
/// stamped the node as.
fn cell_holds_row_kind(cell: KindId, row: sittir_core::arena::side::NodeFacts) -> bool {
    cell == row.stamped_kind()
}

#[test]
fn a_cell_holding_the_grammar_kind_of_a_row_stamped_as_another_does_not_match() {
    let row = sittir_core::arena::side::NodeFacts { kind: KindId(1), field: None, alias: Some(KindId(2)), named: true, extra: false, missing: false, holds_error: false, abuts_next: false };
    assert!(cell_holds_row_kind(KindId(2), row));
    assert!(!cell_holds_row_kind(KindId(1), row));
    assert!(cell_holds_row_kind(KindId(1), sittir_core::arena::side::NodeFacts { alias: None, ..row }));
}

#[test]
fn the_side_words_a_census_attributes_are_the_words_their_encoder_writes() {
    let source = "// lead\nfn f<T>(a: u8, b: T,) -> Vec<u8> {\n    let x = [1, 2,];\n    x.len(); /* t */\n}\n\nstruct S { a: u8, }\n";
    let tally = census::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, "rust", "guard", &[("guard".to_string(), source.to_string())]);
    assert!(tally.side_records.n > 0, "the source's records keep side records");
    let attributed = tally.records.words + tally.side_records.words + tally.side_rows.words + tally.side_row_runs.words + tally.list_runs.words + tally.read_sides.words;
    assert_eq!(attributed, tally.live_words, "every word of a one-chunk read is a record's, a side record's, a side record of rows' or one of its rows', a list run's or the read's own side record's");
    assert_eq!((tally.used_words, tally.entries_unwalked), (tally.live_words, 0), "the walk reaches every entry, and the entries leave no hole");
    assert!(tally.side_rows.n > 0, "the source's comments are rows of its records");
    assert_eq!(tally.side_records.words, tally.side_encoded_words, "words attributed to side record fields, flags word included, against the words their encoder writes");
    let run = &tally.side_fields["run"];
    let entries = tally.rows.values().map(|count| count.words).sum::<u64>() + tally.run_records.words;
    assert_eq!(run.words, run.n + entries, "a run's words are its length word and the words of its entries, by role");
}

#[test]
fn a_read_writes_the_sides_it_placed_on_a_record_once_leaving_no_word_unattributed() {
    let source = "fn f() {\n    /* l */ g(); /* t */\n    // before\n    let x = 1; // after\n}\n";
    let tally = census::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, "rust", "guard", &[("guard".to_string(), source.to_string())]);
    let attributed = tally.records.words + tally.side_records.words + tally.side_rows.words + tally.side_row_runs.words + tally.list_runs.words + tally.read_sides.words;
    assert_eq!(tally.side_rows.n, 2, "each statement's two comments are rows of one side record of rows");
    assert_eq!(attributed, tally.live_words, "every word the read wrote is a live entry's");
    assert_eq!((tally.used_words, tally.entries_unwalked), (tally.live_words, 0), "the walk reaches every entry, and the entries leave no hole");
}

/// The chunks one engine holds once every source of a corpus is read into it
/// and none is released, by what they hold.
#[derive(Default, serde::Serialize)]
struct ChunkNumbers {
    grammar: String,
    corpus: String,
    reads: u64,
    source_bytes: u64,
    read_word_chunks: u64,
    read_words_written: u64,
    read_word_capacity: u64,
    other_word_chunks: u64,
    string_chunks: u64,
    string_capacity: u64,
}

fn chunk_numbers<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, name: &str, corpus: &str, sources: &[(String, String)]) -> ChunkNumbers {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let mut numbers = ChunkNumbers { grammar: name.to_string(), corpus: corpus.to_string(), ..ChunkNumbers::default() };
    for (_, source) in sources {
        engine.parse_records::<N>(source).expect("a read");
        numbers.reads += 1;
        numbers.source_bytes += source.len() as u64;
    }
    let built = engine.written().built();
    let arena: &dyn ArenaRead = &*built;
    for n in 1..MAX_CHUNKS {
        if let Some(chunk) = arena.chunk(n) {
            if arena.parsed_chunk(n) {
                numbers.read_word_chunks += 1;
                numbers.read_words_written += chunk.iter().rposition(|&word| word != 0).map_or(0, |last| last + 1) as u64;
                numbers.read_word_capacity += chunk.len() as u64;
            } else {
                numbers.other_word_chunks += 1;
            }
        } else if let Some(bytes) = arena.string_chunk(n) {
            numbers.string_chunks += 1;
            numbers.string_capacity += bytes.len() as u64;
        }
    }
    numbers
}

#[test]
#[ignore = "a census over corpora named by the environment, run by hand"]
fn read_chunk_numbers() {
    let grammar = std::env::var("SITTIR_CENSUS_GRAMMAR").expect("SITTIR_CENSUS_GRAMMAR");
    let corpus = std::env::var("SITTIR_CENSUS_CORPUS").expect("SITTIR_CENSUS_CORPUS");
    let sources: Vec<(String, String)> = std::env::var("SITTIR_CENSUS_SOURCES").expect("SITTIR_CENSUS_SOURCES").split(',').flat_map(sources_of).collect();
    let numbers = match grammar.as_str() {
        "rust" => chunk_numbers::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &grammar, &corpus, &sources),
        "typescript" => chunk_numbers::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &grammar, &corpus, &sources),
        "python" => chunk_numbers::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, &grammar, &corpus, &sources),
        "regex" => chunk_numbers::<_, sittir_regex::render::AnyNode>(sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &grammar, &corpus, &sources),
        "scm" => chunk_numbers::<_, sittir_scm::render::AnyNode>(sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &grammar, &corpus, &sources),
        other => panic!("no grammar {other}"),
    };
    let mut line = serde_json::to_string(&numbers).expect("json");
    line.push('\n');
    std::fs::OpenOptions::new().create(true).append(true).open(std::env::var("SITTIR_CENSUS_OUT").expect("SITTIR_CENSUS_OUT")).expect("out").write_all(line.as_bytes()).expect("write");
}

#[test]
#[ignore = "a census over corpora named by the environment, run by hand"]
fn read_census() {
    let grammar = std::env::var("SITTIR_CENSUS_GRAMMAR").expect("SITTIR_CENSUS_GRAMMAR");
    let corpus = std::env::var("SITTIR_CENSUS_CORPUS").expect("SITTIR_CENSUS_CORPUS");
    let sources = sources_of(&std::env::var("SITTIR_CENSUS_SOURCES").expect("SITTIR_CENSUS_SOURCES"));
    let tally = match grammar.as_str() {
        "rust" => census::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &grammar, &corpus, &sources),
        "typescript" => census::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &grammar, &corpus, &sources),
        "python" => census::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, &grammar, &corpus, &sources),
        "regex" => census::<_, sittir_regex::render::AnyNode>(sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &grammar, &corpus, &sources),
        "scm" => census::<_, sittir_scm::render::AnyNode>(sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &grammar, &corpus, &sources),
        other => panic!("no grammar {other}"),
    };
    let mut line = serde_json::to_string(&tally).expect("json");
    line.push('\n');
    std::fs::OpenOptions::new().create(true).append(true).open(std::env::var("SITTIR_CENSUS_OUT").expect("SITTIR_CENSUS_OUT")).expect("out").write_all(line.as_bytes()).expect("write");
}

/// The holders a parsed root's walk meets for each entry it reaches, by
/// address: a record by the cell, list item or row naming it, or, named by
/// no cell of its parent, by the residual run; a run by its list cell or
/// row; a side record by its record or the rows over it; a `TextRef` by its
/// cell. And the records the residual run holds. The source side record,
/// which each side record of the tree names, is left out.
fn holders_from<N: RecordCells>(arena: &dyn ArenaRead, root: Address) -> (HashMap<Address, u32>, HashSet<Address>) {
    fn named(holders: &mut HashMap<Address, u32>, at: Address) -> bool {
        let held = holders.entry(at).or_insert(0);
        *held += 1;
        *held == 1
    }
    fn listed(holders: &mut HashMap<Address, u32>, arena: &dyn ArenaRead, word: CellWord, cells: &mut Vec<Cell>) {
        if word.0 == 0 {
            return;
        }
        let list = ListCell::of_word(word, arena).expect("a list");
        if named(holders, run_entry(list)) {
            cells.extend(list.cells(arena).expect("its items").map(|item| Cell::decode(item, arena).expect("an item")));
        }
    }
    let (mut holders, mut residual, mut pending, mut cells) = (HashMap::new(), HashSet::new(), vec![root], Vec::new());
    while let Some(record) = pending.pop() {
        cells.clear();
        if let Some(shape) = N::shape(header_of(arena.word(record).expect("a header")).0) {
            let words = arena.words(record, shape.words.max(2)).expect("its words");
            for cell in shape.cells {
                let word = CellWord(words[cell.word as usize]);
                if cell.run {
                    listed(&mut holders, arena, word, &mut cells);
                } else {
                    cells.push(Cell::decode(word, arena).expect("a cell"));
                }
            }
        }
        let by_cell: HashSet<Address> = cells.iter().filter_map(|cell| if let Cell::Child { at, .. } = cell { Some(*at) } else { None }).collect();
        let side = Address(arena.words(record, 2).expect("its header")[1]);
        let mut fields = side;
        if side != Address::NONE && named(&mut holders, side) {
            if let Some(rows) = sittir_core::arena::RowFields::read(arena, side).expect("its side record") {
                for row in rows.cells() {
                    listed(&mut holders, arena, row, &mut cells);
                }
                fields = rows.next.unwrap_or(Address::NONE);
                if fields != Address::NONE {
                    named(&mut holders, fields);
                }
            }
        }
        if fields != Address::NONE {
            for entry in SideRecord::read(arena, fields).expect("its fields").run {
                if let RunEntry::Record { at } = entry {
                    if !by_cell.contains(&at) {
                        residual.insert(at);
                        if named(&mut holders, at) {
                            pending.push(at);
                        }
                    }
                }
            }
        }
        for cell in &cells {
            match *cell {
                Cell::Child { at, .. } if named(&mut holders, at) => pending.push(at),
                Cell::Leaf { text, .. } | Cell::Text { text } => {
                    named(&mut holders, text);
                }
                _ => {}
            }
        }
    }
    (holders, residual)
}

/// Each of `sources` whose parsed tree breaks the one-holder census: an
/// entry with other than one holder, save a placed extra, which its row and
/// the residual run hold; an entry whose count is not the number of its
/// holders; or a live entry of the source's spans its root's walk does not
/// reach.
fn holder_census<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, sources: &[String]) -> (usize, Vec<String>) {
    let mut broken = Vec::new();
    for source in sources {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(source).expect("a parsed tree").root else { continue };
        let mut built = engine.written().built_mut();
        let (holders, residual) = holders_from::<N>(&*built, root);
        let read = sittir_core::arena::RunNodes::read_of(&*built, root).expect("the root's source side record");
        let own = [Some(read), SideRecord::read(&*built, read).expect("the source side record").spans_and_starts];
        let mut wrong = Vec::new();
        for (&at, &held) in &holders {
            match built.chunk_kind(at.chunk()) {
                Some(sittir_core::arena::ChunkKind::TextRefs) if held != 1 => wrong.push(format!("TextRef {at:?} held by {held}")),
                Some(sittir_core::arena::ChunkKind::Words) => {
                    let count = built.count_of(at).expect("a count") & 0x7f;
                    if u32::from(count) != held || !(held == 1 || (held == 2 && residual.contains(&at))) {
                        wrong.push(format!("entry {at:?} counted {count}, held by {held}"));
                    }
                }
                _ => {}
            }
        }
        if built.count_of(root) != Ok(0x81) {
            wrong.push(format!("the root counted {:?}, its handle's one count", built.count_of(root)));
        }
        for span in sittir_core::arena::read_spans(&*built, read).expect("the source's spans") {
            for chunk in span.start.chunk()..=Address(span.end.0 - 1).chunk() {
                for word in built.entry_starts(chunk) {
                    let at = Address::new(chunk, word).expect("an address");
                    if span.contains(&at) && at != root && !own.contains(&Some(at)) && !holders.contains_key(&at) && built.count_of(at).is_ok_and(|count| count != 0) {
                        wrong.push(format!("entry {at:?} live and unreached"));
                    }
                }
            }
        }
        if !wrong.is_empty() {
            broken.push(format!("{source:?}: {}", wrong.join("; ")));
        }
    }
    (sources.len(), broken)
}

#[test]
fn every_entry_a_parsed_tree_leaves_has_one_holder_a_placed_extra_two_each_counted_and_its_root_reaches_them() {
    use sittir_parity_tests::{edge_and_malformed_sources as edge, fixture_sources as fixtures};
    let checked = [
        ("python", holder_census::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge("python"))),
        ("regex", holder_census::<_, sittir_regex::render::AnyNode>(sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge("regex"))),
        ("rust", holder_census::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge("rust"))),
        ("scm", holder_census::<_, sittir_scm::render::AnyNode>(sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge("scm"))),
        ("typescript", holder_census::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge("typescript"))),
        ("go", holder_census::<_, sittir_go::render::AnyNode>(sittir_go::GoGrammar, sittir_go::render::options::defaults, &fixtures("go"))),
        ("java", holder_census::<_, sittir_java::render::AnyNode>(sittir_java::JavaGrammar, sittir_java::render::options::defaults, &fixtures("java"))),
        ("csharp", holder_census::<_, sittir_csharp::render::AnyNode>(sittir_csharp::CsharpGrammar, sittir_csharp::render::options::defaults, &fixtures("csharp"))),
    ];
    for (name, (sources, broken)) in checked {
        assert!(sources > 0, "{name} has edge and malformed sources");
        assert!(broken.is_empty(), "{name}: {} of {sources} sources break the census:\n{}", broken.len(), broken.iter().take(6).cloned().collect::<Vec<_>>().join("\n"));
    }
}
