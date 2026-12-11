# TextRef census

Phase 0 of the maintainer's brief for record deduplication and common text references (`docs/superpowers/notes/2026-12-07-record-deduplication-brief.md`): where a parsed read's words go on current master, what the navigation runs hold, which code reads each fact, what a text reference would have to carry, and what a kept leaf text retains. Nothing here changes a stored format.

Measured on master `ffe35c80b`, after one-view-per-kind Tasks 5 and 6 (the one-word parsed cell and the five-word link).

## Method

The probe is the read census of `docs/superpowers/probes/2026-11-17-read-coordinate-census/`, extended in place: the ignored test `rust/crates/sittir-parity-tests/tests/read_census.rs` gains a `textref` section. For each source it reads the records with `Engine::parse_records`, walks them from the root with the arena's public decoders, and counts:

- each leaf cell's and captured-text cell's span length, bucketed, and the largest byte offset a span ends at;
- each row's facts beyond its kind and span (`NodeFacts` and `inner`), by the row's role (slot content, trivia, or unnamed: inside a row a cell names);
- each leaf cell's kind by its slot (holder kind id and slot key), by kind id, since several rules can show one name (python's `dotted_name` and `member_type` both show as `qualified_identifier`);
- each leaf and captured-text span by the bits its length and its offset from its holder's start take;
- each kind's parsed layout against its built one (`RecordShape::words` and `built_words`, each `CellShape::word` and `built`), by kind and by record read;
- the words each read's word chunks hold, written or not;
- the reads whose side records name more than one source chunk.

The scripts in this directory:

- `run.sh <out.jsonl> [<corpora dir>...]` runs the census over every paired-run corpus (`scripts/ci/paired-refs/corpus-<grammar>.json`) and over each corpus a corpora dir holds;
- `halve.mjs` writes the malformed corpus: each source of a fetched corpus cut to its first half of lines, as an editor holds a file mid-edit;
- `analyze.mjs <out.jsonl>` prints the census tables;
- `admitted.mjs <out.jsonl>` joins each slot's observed leaf kinds with the kinds the slot admits in `packages/<grammar>/.sittir/node-model.json5`: the rule each slot value names, through supertypes, kept where it is a variable-text leaf (`pattern` or `lexedPattern`) or an alias stored as one; an alias holder's slots are its storage's. Kind ids resolve to rule names through the grammar's generated `KIND_NAMES`;
- `slot-contract.mjs` is that slot-contract lookup, which `admitted.mjs` and the candidates probe (`../2026-12-07-textref-candidates/`) share;
- `retention.mts` measures what a kept leaf text or leaf node retains after its tree is released;
- `kinds.mjs` decides each leaf's kind as a layout without a stored kind would: by its slot, or by its text against the slot's admitted kinds' whole-text patterns, and times the text decision;
- `spans.mjs` counts the bits each span's offset and length take, and how many miss each one-word `offset | length` split.

`read_census.rs`'s second ignored test, `read_chunk_numbers`, reads every source of a corpus into one engine, releases none, and counts the chunks the engine then holds (`chunk-numbers.jsonl`). Its per-read dump also counts each read's leaf and captured-text cells and its allocations longer than a chunk, which take a chunk of their own.

With `SITTIR_CENSUS_LEAVES=<file>` the census also writes each leaf and captured-text cell's facts, one line each, which the candidates probe lays out.

`report.md` holds every table for the runs below. The corpora: the five paired-run corpora; matter.js and next.js at the commits `scripts/ci/paired-refs/reference/corpora.json` pins, fetched with `fetch-corpora.py` as the November census was (`.ts`, `.mts` and `.cts` files, no declaration files); and matter.js halved.

| corpus | sources | bytes | with parse errors |
|---|---|---|---|
| matter.js `2078d664` | 2,410 | 17,593,826 | 3 |
| next.js `4e5335a0` | 5,563 | 23,890,734 | 21 |
| matter.js halved | 2,410 | 8,632,581 | 1,371 |

## Findings

### Where a read's words go

| corpus | written words | records | side records | list runs | chunk words never written |
|---|---|---|---|---|---|
| matter.js | 16,695,826 | 23.4% | 70.2% | 5.4% | 66.1% |
| next.js | 34,689,014 | 24.3% | 70.3% | 4.6% | 67.9% |
| matter.js halved | 6,339,098 | 6.3% | 91.8% | 1.0% | 85.0% |

The paired corpora split as the whole ones do (records 22–25%, side records 69–70%, list runs 3–5%).

The last column is wrong for an engine holding many reads: the census reads each source in an engine of its own, so every read opens chunks of its own. One engine keeps one word chunk open, which every read writes into, and one string chunk open, into which every source that fits is packed, a longer source taking a chunk of its own (`ParsedWriter::alloc`, `write_source`), so reads share them. With every read of a corpus live in one engine (`chunk-numbers.jsonl`), matter.js's reads take 1,020 word chunks and 563 string chunks, against the census's 3,004 word chunks, and leave 0.1% of the word chunks' words unwritten:

| corpus, one engine, every read live | reads | word chunks | string chunks | chunk numbers | a read on average |
|---|---|---|---|---|---|
| matter.js | 2,410 | 1,020 | 563 | 1,583 | 0.66 |
| next.js | 5,563 | 2,118 | 1,160 | 3,278 | 0.59 |
| matter.js and next.js | 7,973 | 3,138 | 1,722 | 4,860 | 0.61 |
| matter.js halved | 2,410 | 282 | 336 | 618 | 0.26 |
| sittir's TypeScript (`packages/`) | 2,763 | 6,403 | 743 | 7,146 | 2.59 |
| sittir's rust crates | 178 | 2,723 | 109 | 2,832 | 15.9 |
| Python standard library | 2,059 | 6,021 | 1,132 | 7,153 | 3.47 |
| cargo registry | 18,470 | 39,195 | 9,138 | 48,333 | 2.62 |

A cell's address names one of 2^16 chunks, so the cargo registry live in one engine already takes 74% of them.

### What a side record holds

Every parsed record has a side record:

| corpus | words each | `run` | `at` | `node` | `flags` | `source` | `parent` |
|---|---|---|---|---|---|---|---|
| matter.js | 12.38 | 43.3% | 24.2% | 8.1% | 8.1% | 8.1% | 8.1% |
| next.js | 11.95 | 41.1% | 25.1% | 8.4% | 8.4% | 8.4% | 8.3% |
| matter.js halved | 59.77 | 88.2% | 5.0% | 1.7% | 1.7% | 1.7% | 1.6% |

What each field repeats:

- `run`, the navigation run: its record entries name the children the holder's cells name, and its rows hold the kind and span of leaves the cells name;
- `at`, the record's kind and span: the kind is the header's;
- `node`, the record's `NodeFacts`: its field is the holder slot's, and named follows from the kind;
- `source`, the string chunk of the read's source: one value for every record of a read. No read on any corpus names two.

No cell on any corpus names its holder's own row (row 1): the census's `row_one_by_holder` is empty on all eight.

### Navigation runs

| corpus | run words | of written | record entries | slot rows | trivia rows | unnamed rows | row words |
|---|---|---|---|---|---|---|---|
| matter.js | 5,071,485 | 30.4% | 944,855 (1,889,710 words) | 573,641 | 6 | 94 | 2,309,868 |
| next.js | 10,024,891 | 28.9% | 2,034,016 (4,068,032 words) | 1,015,582 | 6,416 | 411 | 4,097,338 |
| matter.js halved | 5,132,528 | 81.0% | 94,943 (189,886 words) | 42,718 | 113,760 | 1,055,803 | 4,854,124 |
| paired typescript | 11,093 | 27.1% | 2,323 (4,646 words) | 1,060 | 1 | 1 | 4,286 |
| paired rust | 14,729 | 26.1% | 3,329 (6,658 words) | 1,276 | 2 | 0 | 5,124 |
| paired python | 17,304 | 25.1% | 4,155 (8,310 words) | 1,287 | 9 | 6 | 5,236 |

On well-formed source almost every row is slot content, a leaf a cell names. The slot rows' facts:

| corpus | slot rows | field | aliased | extra | missing | holds error | abuts next |
|---|---|---|---|---|---|---|---|
| matter.js | 573,641 | 98.1% | 2.6% | 0 | 1 | 1 | 1 |
| next.js | 1,015,582 | 96.5% | 0.7% | 0 | 5 | 5 | 261 |
| matter.js halved | 42,718 | 96.3% | 1.1% | 0 | 34 | 34 | 0 |

### Malformed source

Cut to its first half of lines, 1,371 of matter.js's 2,410 sources parse with errors, and a read keeps most of its structure in rows rather than records:

- records fall to 97,353, against 947,265 whole, at half the bytes; a side record averages 59.8 words, 88% of them its run;
- 1,055,803 unnamed rows: inside an error region every token and node is a row nested under a row, 323,346 of them with an inner run of their own. The largest groups are a string's `"` (139,230), a pair's `:` (70,429), a `pair` with its inner run (68,703), a string fragment (66,189) and a pair's identifier key (65,088);
- 113,760 trivia rows, of which 5,201 are extra, 804 hold an error and 144 are missing.

So a representation that removes rows on well-formed source still needs them, or an equivalent, for error regions, where they are 77% of a read's words.

### Leaf and captured-text spans

| corpus | leaf cells | 1 byte | 2–3 | 4–7 | 8–15 | 16–31 | 32+ |
|---|---|---|---|---|---|---|---|
| matter.js | 573,641 | 7.4% | 7.6% | 37.5% | 31.4% | 9.6% | 6.5% |
| next.js | 1,015,578 | 4.7% | 9.9% | 41.0% | 28.6% | 11.7% | 4.2% |
| paired typescript | 1,060 | 49.6% | 17.6% | 21.5% | 10.4% | 0.8% | – |
| paired rust | 1,276 | 46.3% | 16.0% | 24.2% | 10.0% | 2.4% | 1.0% |

matter.js holds 77,365 captured-text cells and next.js 71,449, from 0 bytes to 12,836. The largest byte offset any span ends at is 2,779,067 (matter.js), within 22 bits.

### Kinds a slot decides

A leaf cell names a row, which holds the leaf's decided kind (the user's ruling of 2026-12-02 keeps the kind out of leaf cells). For each slot holding leaves, the kinds observed there and the variable-text leaf kinds the slot contract admits:

| corpus | slots holding leaves | admitting one leaf kind | leaves in slots observed with one kind | leaves in slots admitting one leaf kind |
|---|---|---|---|---|
| matter.js | 146 | 80 | 62.9% | 12.2% |
| next.js | 152 | 80 | 83.7% | 18.5% |
| matter.js halved | 136 | 78 | 88.3% | 38.8% |
| paired typescript | 126 | 76 | 96.5% | 69.0% |
| paired rust | 150 | 55 | 94.7% | 41.1% |
| paired python | 107 | 38 | 58.1% | 32.9% |
| paired regex | 18 | 13 | 15.5% | 15.5% |
| paired scm | 10 | 9 | 100% | 84.2% |

Every observed kind is one its slot admits. Observation overstates what the contract decides: most leaves sit in a slot that admits several leaf kinds yet holds one in practice. On matter.js and next.js the heaviest are `member_expression.property` (identifier or private property identifier), a string's elements (its fragment or an escape sequence), and expression slots such as `call_expression.function`, `member_expression.object` and `arguments.elements`, which admit identifier and the 12 leaf kinds sittir splits `number` into.

Named among its slot's admitted leaf kinds, every leaf's kind fits in 4 bits:

| corpus | 0 bits | 1 bit | 2 bits | 3 bits | 4 bits |
|---|---|---|---|---|---|
| matter.js | 12.2% | 35.5% | – | – | 52.3% |
| next.js | 18.5% | 39.1% | – | – | 42.4% |
| paired python | 32.9% | – | – | – | 67.1% |
| paired rust | 41.1% | 19.3% | – | 7.2% | 32.4% |
| paired regex | 15.5% | 16.8% | 10.9% | 56.8% | – |

### What one cell could hold

A parsed cell has 30 value bits under its 2-bit tag. The census counts each span by the bits its length takes and the bits its start takes counted from its holder's start (`span_bits`), so any packing can be costed. Two packings for a leaf: its span alone, 30 bits for its length and offset; or its span with a 4-bit index naming its kind among its slot's admitted leaf kinds, 26 bits left. A captured text has no kind:

| corpus | leaf cells | span alone: not fitting 14-bit length, 16-bit offset | with a kind index: not fitting 11 / 15 | largest length, offset (bits) | captured texts | not fitting 14 / 16 | largest length, offset (bits) |
|---|---|---|---|---|---|---|---|
| matter.js | 573,641 | 0 | 0 | 11, 14 | 77,365 | 0 | 14, 6 |
| next.js | 1,015,578 | 4 | 55 | 16, 16 | 71,449 | 0 | 12, 3 |
| matter.js halved | 42,685 | 0 | 0 | 11, 12 | 6,236 | 0 | 13, 6 |
| each paired corpus | 220 to 1,287 | 0 | 0 | at most 7, 7 | 7 to 606 | 0 | at most 7, 5 |

So a one-word cell holds a leaf's span, counted from its holder's start, for all but 4 of 1.6 million leaves, and every captured text; the rest would need an overflow form. The span is not what decides the design: the kind is.

- A kind index in the cell departs from the user's ruling of 2026-12-02: a leaf cell carries no kind, parsed or built, and the row holds the decided kind. It would also need a built leaf's cell to say whether it holds the same index or leaves the kind to its text entry, as the ruling's symmetry asks.
- Without it, a span-only cell gives the kind only where its slot admits one leaf kind (12% of leaves on matter.js, 19% on next.js); every other leaf's kind needs an entry that holds it.

Either way two facts are not stored today: the holder's start, now in its side record's `at`, and, for a kind index or a slot that decides its kind, the slot's admitted leaf kinds in an order a cell can index (the generated slot contract holds them, not the arena).

### Parsed and built layouts

Every kind's parsed and built record layouts agree word for word (same width, every cell one word at the same place) except kinds with a captured-text cell, whose parsed cell takes two words:

| corpus | agree: kinds / records | two-word text cell: kinds / records |
|---|---|---|
| matter.js | 232 / 892,987 | 16 / 54,130 |
| next.js | 232 / 1,968,078 | 16 / 71,080 |
| paired python | 168 / 3,870 | 22 / 387 |
| paired rust | 231 / 3,280 | 17 / 198 |

Header-only records (148 on matter.js, 421 on next.js) have no shape to compare.

### What a kept leaf text retains

`retention.mts`, typescript, a source of about 2 MiB (50,000 declarations), one identifier leaf of 20 characters, the tree released and the source dropped; bytes of heapUsed plus arrayBuffers after a full collection, against before the parse, three processes each:

| storage | kept after release | ASCII source | Latin-1 source (é) | two-byte source (日) |
|---|---|---|---|---|
| arena | nothing | 2,088 | 3,192 | 3,192 |
| arena | the leaf's first `$text()` | **1,791,352** | **2,042,880** | **4,081,768** |
| arena | its second `$text()` | 2,480 | 4,008 | 4,032 |
| arena | the leaf node | 6,112 | 7,216 | 7,216 |
| object | nothing | about 0 | about 0 | about 0 |
| object | the leaf's first or second `$text()` | about 0 | about 0 | about 0 |
| object | the leaf node | 8,808,232 | 8,805,072 | 8,808,232 |

Under arena storage a leaf's first `$text()` is a slice of the source's one string, so keeping it keeps the whole source: its bytes for a one-byte string, twice that for a two-byte one. The second ask returns a copy (the ruled leaf-text memo) and keeps nothing. A kept leaf node keeps nothing: its tree's chunks free with the release. Object storage's texts keep nothing, and its node keeps its whole tree. One object first-ask process read −8.0 MB, a collection that freed more before than after; its other two read about 0.

### What decides a leaf's kind

`kinds.mjs` (`kinds.jsonl`). No leaf on any corpus is of an affixed kind: an affixed kind has a content slot, so it has a record, whose header holds its kind. A leaf's slot decides its kind for 12% (matter.js) to 42% (sittir's rust) of parsed leaves; one whole-text pattern among the slot's admitted kinds decides 60–87%; 0–0.1% are undecided where two patterns overlap (python's `{{` and `}}`, rust's comment variants, typescript template text with `$`), 0.8% on the paired python corpus. The text decision costs one regex test per access, 18–46 ns a leaf by corpus, and python's `integer_decimal_imaginary` pattern, which nests one unbounded quantifier in another, does not return in JavaScript on a 66-digit integer; the census sets apart long leaves in slots with such a pattern. A built leaf has no slot when it is made, so its kind is stored either way.

### Offsets and lengths

`spans.mjs` (`spans.jsonl`). The largest offset takes 23 bits (sittir's generated TypeScript) and the largest length 17 (the cargo sample). A one-word `offset:23 | length:9` holds all but 0.006–0.39% of spans on every corpus; `22 | 10` misses 3.8% on sittir's TypeScript.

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

What acquiring a parsed leaf's kind and span reads today, in TypeScript's `decodeParsedCell` and `cellRow` (`packages/common/src/record-cell.ts`), the twin of `SideFacts::cell_row`, with the chunk lookups (`RecordWords.words`) and word loads each step takes:

1. the cell word: its tag and row (1 load, from the holder's words already in hand);
2. the holder's header word 1, for its side record's address (1 chunk lookup, 1 load);
3. `sideUnderRows`: the side record's mask, to pass a side record of rows to the parsed one (1 chunk lookup, 1 load; more when the record has rows);
4. the side record's mask again (1 chunk lookup, 1 load);
5. the offset of the run past the fixed fields, the slots, the parent, the node facts and the depth (0–1 loads for the slot count, 1–2 for the node word, which is read twice);
6. the run's length, against the row (1 load);
7. the row's facts word, and its alias word when it has one (1–2 loads);
8. the row's start and end (2 loads);
9. then the bytes, from the read's source.

That is 3 chunk lookups and 9 to 12 word loads before the bytes, from the code rather than counted at run time. A text reference that names its bytes directly would replace steps 2–8.

## After deduplication: the branch head against master

The census, repaired as Limits says, run on the deduplication branch at `6c1ea8f63` and on master `aaf76d583` with the census's commits applied: the five paired corpora; django, next.js, tokio and nvim-treesitter at the commits `fetch-corpora.mts` pins; and django, next.js and tokio cut to half their lines. Each source is read in an engine of its own, in the debug profile. Words written are the read chunks' entry extents (`ArenaChunks::entry_starts`), exact on both; the allocated bytes are each read's engine's chunks, their counts included, divided by the corpus's sources; the largest read's chunks are the most one read's engine took.

| grammar, corpus | words written, master | head | head ÷ master | allocated a read, KiB, master | head | largest read's chunks, MiB, master | head | peak resident, MiB, master (two runs) | head | census time, s, master | head |
|---|---|---|---|---|---|---|---|---|---|---|---|
| python, paired | 69,178 | 47,812 | 0.69 | 90.5 | 25.4 | 0.09 | 0.03 | 47.0, 46.8 | 46.8 | 0.5 | 0.4 |
| regex, paired | 7,712 | 5,333 | 0.69 | 90.5 | 24.5 | 0.09 | 0.02 | 46.7, 47.0 | 46.7 | 0.1 | 0.1 |
| rust, paired | 56,999 | 39,165 | 0.69 | 90.5 | 24.8 | 0.09 | 0.03 | 47.0, 46.9 | 47.0 | 0.6 | 0.5 |
| scm, paired | 7,781 | 5,197 | 0.67 | 90.5 | 25.2 | 0.09 | 0.03 | 46.8, 46.5 | 46.6 | 0.1 | 0.1 |
| typescript, paired | 41,294 | 28,466 | 0.69 | 90.5 | 24.9 | 0.09 | 0.03 | 47.0, 47.0 | 46.5 | 0.5 | 0.4 |
| python, django-halved | 21,373,407 | 14,409,304 | 0.67 | 110.3 | 55.1 | 2.38 | 1.89 | 63.2, 64.5 | 70.0 | 59.0 | 46.6 |
| python, django | 45,559,646 | 29,886,643 | 0.66 | 145.1 | 89.1 | 4.90 | 3.86 | 98.8, 127.7 | 124.8 | 112.2 | 94.2 |
| typescript, next.js-halved | 13,111,299 | 11,926,608 | 0.91 | 93.7 | 38.7 | 3.68 | 3.61 | 91.5, 114.9 | 125.0 | 60.4 | 77.8 |
| typescript, next.js | 34,737,042 | 22,817,760 | 0.66 | 105.7 | 50.5 | 11.74 | 8.77 | 135.2, 167.3 | 173.3 | 107.8 | 119.3 |
| scm, nvim-treesitter | 2,385,569 | 1,557,008 | 0.65 | 92.1 | 32.0 | 0.49 | 0.40 | 46.8, 46.8 | 46.5 | 7.4 | 5.9 |
| rust, tokio-halved | 4,332,861 | 3,668,142 | 0.85 | 98.2 | 58.9 | 0.39 | 0.34 | 46.7, 46.5 | 46.6 | 17.0 | 13.9 |
| rust, tokio | 11,534,914 | 8,037,833 | 0.70 | 130.3 | 89.0 | 0.84 | 0.68 | 50.4, 47.8 | 51.3 | 34.1 | 29.2 |

- Words written fall to 0.65–0.70 of master's on the whole corpora, and to 0.85–0.91 on the halved ones, whose records that hold an error keep their runs.
- Each read allocates less than master's on every corpus. A read's word chunks and its `TextRef` chunks start at a first chunk's words and double, as builder and string chunks do; master's read took a whole 64 KiB word chunk, and the branch before that rule a whole `TextRef` chunk as well.
- The largest read's chunks shrink on every corpus.
- Peak resident set is no stable measure here: master's two runs of the same code differ by up to 32 MiB (next.js 135.2 and 167.3, django 98.8 and 127.7), and the head's lies within that spread. The paired runner's memory rows measure resident memory.
- Census time moves by a fifth between runs of the same code. The halved corpora found a read that named each row of a record by walking its run from the first entry: django halved took 367 s and next.js halved 4,368 s before the fix (`8b5081ce0`), and now run at master's pace.

## Not measured yet

- Link records under edits: a read writes none, and the edit workload is the paired runner's (`paired-workloads.ts`), not yet on master. Phase 1 measures them there.
- Lookups per acquisition counted at run time rather than read from the code (`RUN_ENTRIES_DECODED` counts run-entry decodes natively); Phase 1 counts them for each candidate.
- Native source storage: the bytes a read's source chunk takes and when it frees, beside the JavaScript retention above.
- Malformed python and rust sources; the halved corpus is typescript only.

## Limits

The figures above were taken by an instrument that estimated in three ways. The plan's storage-parity task repaired it for the rerun:

- Written words were read from a chunk's last nonzero word, so a final zero word a writer wrote (a row's `inner` of 0) counted as unwritten, and a hole before a later allocation as written. The instrument now reads each read chunk's entries from its allocator (`ArenaChunks::entry_starts`), each entry as long as the walk finds it, and reports live words (entries whose count is live), used words (to the last entry's end) and capacity apart. An entry the walk does not reach is counted in `entries_unwalked`.
- The per-read dump omitted side-row records and their list runs, read-level sides and link records, and did not say whether the read has a root. It now carries each of them, and `root`.
- A run was counted as removable when its only exceptional row was a slot row holding a missing node or an error, which the design keeps, so the removal estimate was high by those runs. A run now counts as kept when it holds an error, a missing node, a trivia row or an unnamed row.

