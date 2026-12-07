# TextRef census

Phase 0 of the maintainer's brief for record deduplication and common text references (`docs/superpowers/notes/2026-12-07-record-deduplication-brief.md`): where a parsed read's words go on current master, what the navigation runs hold, which code reads each fact, and what a text reference would have to carry. Nothing here changes a stored format.

Measured on master `ffe35c80b`, after one-view-per-kind Tasks 5 and 6 (the one-word parsed cell and the five-word link).

## Method

The probe is the read census of `docs/superpowers/probes/2026-11-17-read-coordinate-census/`, extended in place: the ignored test `rust/crates/sittir-parity-tests/tests/read_census.rs` gains a `textref` section. For each source it reads the records with `Engine::parse_records`, walks them from the root with the arena's public decoders, and counts:

- each leaf cell's and captured-text cell's span length, bucketed, and the largest byte offset a span ends at;
- each row's facts beyond its kind and span (`NodeFacts` and `inner`), by the row's role (slot content, trivia, or unnamed: inside a row a cell names);
- each leaf cell's kind by its slot (holder kind and slot key), to tell a slot whose kind decides its leaf's from one that holds several;
- each kind's parsed layout against its built one (`RecordShape::words` and `built_words`, each `CellShape::word` and `built`), by kind and by record read;
- the words each read's word chunks hold, written or not;
- the reads whose side records name more than one source chunk.

`run.sh <out.jsonl> [<checkout>...]` runs it over every paired-run corpus and over the TypeScript files of each checkout named; `analyze.mjs <out.jsonl>` prints the tables. `report.md` is every table for the runs below; the tables here are taken from it. The corpora here: the five paired-run corpora (`scripts/ci/paired-refs/corpus-<grammar>.json`) and matter.js at `2078d664`, the commit the November census read.

## Findings

### Where a read's words go

On matter.js (2,415 files, 17.6 MB), a read writes 16.7M words:

| holder | words | share |
|---|---|---|
| records (header and cells) | 3,904,276 | 23.4% |
| side records | 11,723,724 | 70.2% |
| list runs | 903,947 | 5.4% |

The paired corpora split the same way (records 22–25%, side records 69–70%, list runs 3–5%).

Each read takes word chunks of up to 2^14 words. On matter.js 66.1% of the chunks' words are never written; on the paired corpora, whose sources are a few hundred bytes, 96–99% are not. Whether unwritten chunk words cost resident memory is not checked here.

### What a side record holds

Every parsed record has a side record. On matter.js it averages 12.37 words:

| field | share of side words | what it repeats |
|---|---|---|
| `run`, the navigation run | 43.3% | its record entries name the children the holder's cells name; its rows hold the kind and span of leaves the cells name |
| `at`, the record's kind and span | 24.2% | the kind is the header's |
| `node`, the record's `NodeFacts` | 8.1% | its field is the holder slot's; named follows from the kind |
| `flags`, which fields are present | 8.1% | |
| `source`, the string chunk of the read's source | 8.1% | one value for every record of a read: no read here names two |
| `parent`, the holder's address | 8.1% | |

The paired corpora give the same proportions within two points.

### Navigation runs

| corpus | run words | of written | record entries | slot rows | trivia rows | unnamed rows | row words |
|---|---|---|---|---|---|---|---|
| matter.js | 5,071,902 | 30.4% | 944,969 (1,889,938 words) | 573,669 | 6 | 94 | 2,309,980 |
| paired typescript | 11,093 | 27.1% | 2,323 (4,646 words) | 1,060 | 1 | 1 | 4,286 |
| paired rust | 14,729 | 26.1% | 3,329 (6,658 words) | 1,276 | 2 | 0 | 5,124 |
| paired python | 17,304 | 25.1% | 4,155 (8,310 words) | 1,287 | 9 | 6 | 5,236 |

Almost every row is slot content: a leaf a cell names. On matter.js the slot rows' facts:

| rows | field | named | aliased | extra | missing | holds error | abuts next | inner | zero width |
|---|---|---|---|---|---|---|---|---|---|
| 573,669 | 98.1% | 100% | 2.6% | 0 | 1 | 1 | 1 | 0 | 1 |

On these well-formed corpora the exceptional facts (extra, missing, error) are absent from slot rows. A malformed corpus is not measured yet.

### Leaf and captured-text spans

| corpus | leaf cells | 1 byte | 2–3 | 4–7 | 8–15 | 16–31 | 32+ |
|---|---|---|---|---|---|---|---|
| matter.js | 573,669 | 7.4% | 7.6% | 37.5% | 31.4% | 9.6% | 6.5% |
| paired typescript | 1,060 | 49.6% | 17.6% | 21.5% | 10.4% | 0.8% | – |
| paired rust | 1,276 | 46.3% | 16.0% | 24.2% | 10.0% | 2.4% | 1.0% |

matter.js holds 77,388 captured-text cells, from 0 bytes to past 4 KiB (12.4% are 64–255 bytes). The largest byte offset any span ends at is 2,779,067, within 22 bits.

### Kinds a slot decides

A leaf cell names a row, which holds the leaf's decided kind (the user's ruling of 2026-12-02 keeps the kind out of leaf cells). Counting the kinds each slot holds, as observed:

| corpus | slots holding leaves | one kind | several | leaves in one-kind slots |
|---|---|---|---|---|
| matter.js | 145 | 125 | 20 | 62.9% |
| paired typescript | 124 | 118 | 6 | 96.5% |
| paired rust | 146 | 141 | 5 | 94.7% |
| paired python | 106 | 84 | 22 | 58.1% |
| paired regex | 18 | 13 | 5 | 15.5% |

Observed kinds are a lower bound on what a slot admits; the generated slot contract is not read here. Where a slot holds several kinds, a text reference carries the kind, as a typed text entry would.

### Parsed and built layouts

Every kind's parsed and built record layouts agree word for word (same width, every cell one word at the same place) except kinds with a captured-text cell, whose parsed cell takes two words:

| corpus | agree: kinds / records | two-word text cell: kinds / records |
|---|---|---|
| matter.js | 232 / 893,083 | 16 / 54,153 |
| paired python | 168 / 3,870 | 22 / 387 |
| paired rust | 231 / 3,280 | 17 / 198 |

## Navigation facts and their readers

Each fact a row (`RunEntry::Row`: `NodeFacts`, span, `inner`) or a side record holds, the code that reads it on master, and the candidate source the brief's § 5 names. The candidate column is what Phase 1 tests, not an established equivalence.

| fact | held in | read by | candidate source |
|---|---|---|---|
| grammar kind | row facts word | `Walk::meet` (`Kid::grammar`), `Walk::depth_move`, `Hydration::open_record` (depth), `OpenRun::edges` | record header, typed text entry or unit cell |
| stamped kind (alias) | row alias word | `SideFacts::cell_row` (a leaf's kind), `Walk::meet` (`Kid::display`), `Walk::line_starts`, `OpenRun::placed`; TypeScript `cellRow` | typed text entry; the slot contract where one kind is admitted |
| span | row start and end | `cell_row`, `Walk::listed_end`, `Walk::line_starts`; TypeScript `cellRow` | text reference |
| field | row facts word | `Walk::meet` (`Kid::field`) | the slot (`CellShape::field`) |
| named | row facts word | `Walk::meet` (`Kid::named`) | the slot (`CellShape::listed`) and the grammar |
| extra | row facts word | `Walk::meet`, `Walk::line_starts`, `Hydration::open_record` | exceptional; extras are trivia records here |
| missing | row facts word | `RunNodes::missing`, `OpenRun::keeps_unit_row` | exceptional |
| holds error | row facts word | `RunNodes::holds_error` | exceptional |
| abuts next | row facts word | `Walk::line_starts` | geometry where sufficient, else kept |
| inner | row | `OpenRun::children`, `Walk::run_edge`, `Walk::list_through`, `Walk::row_into`, `Walk::line_starts` | structural traversal |
| child records, in document order | run record entries | `Walk` listing (children, siblings), `ArenaChunks::release_parsed` | the holder's cells, in the order its render body writes them (`RecordShape::order`) |
| the read's source | side `source` | `RunNodes::source_of` | chunk or allocation metadata |
| the record's kind | side `at` | a view's coordinate | the header |
| the record's span | side `at` | a view's coordinate | a text reference over the source |

## A parsed leaf's lookup path

What acquiring a parsed leaf's kind and span reads today, in TypeScript's `cellRow` (`packages/common/src/record-cell.ts`), the twin of `SideFacts::cell_row`:

1. the cell word: its tag and row;
2. the holder's header, for its side record's address;
3. `sideUnderRows`, past a side record of rows to the parsed side record;
4. the side record's presence mask;
5. the offset of the run: each present fixed field, the slots, the parent, the node facts (one word or two) and the depth;
6. the run's length, against the row;
7. the row's facts word, and its alias word when it has one;
8. the row's start and end;
9. then the bytes, from the read's source.

A text reference that names its bytes directly would replace steps 2–8.

## Not measured yet

- next.js, the other large TypeScript corpus of the November census.
- Link records under edits: a read writes none, so a representative edit workload is needed.
- Source bytes and their retention: the string chunks a read's source takes, and whether a retained substring keeps a large source alive.
- A malformed corpus, for the error, missing and extra facts.
- Lookups per acquisition, counted rather than read from the code (`deep_read_words`, `RUN_ENTRIES_DECODED`).
- The kinds a slot admits, from the generated slot contract rather than observed.
