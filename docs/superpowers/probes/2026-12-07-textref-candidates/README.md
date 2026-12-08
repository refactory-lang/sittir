# TextRef candidates: layouts and lookups

Phase 1 of the maintainer's brief for record deduplication and common text references (`docs/superpowers/notes/2026-12-07-record-deduplication-brief.md`, § 6): each candidate's physical layout for a parsed leaf's and a captured text's kind and span, the words it takes, and what acquiring them costs, against the current layout as the control. Nothing here changes the arena: the candidates are laid out in their own arrays, over the cells a real read holds. The census they draw on is `docs/superpowers/probes/2026-12-07-textref-census/`.

## Method

`read_census.rs` writes each leaf and captured-text cell of a read, in its walk order, when `SITTIR_CENSUS_LEAVES` names a file: its source, its holder's address, kind and start, its slot, and its kind and span. `candidates.mts` lays those cells out in each candidate's words, in chunks of 2^14 words as the arena's, one read's words in chunks of their own:

- every candidate's holder is a record of a header and the cells;
- it checks that every candidate gives back each cell's kind, span and source as the dump holds them;
- it times acquiring them in walk order, as kind and span alone and then with the text sliced from the read's source (read as latin1, so byte offsets are string offsets);
- each candidate runs in its own process, 3 warm passes then 5 timed ones, the best of which is the process's figure; 5 rounds, the candidates' order reversed every other round, the control run twice (A/A).

The control simulates the current layout's lookup, the steps `decodeParsedCell` and `cellRow` take (`packages/common/src/record-cell.ts`), in the same lean code as the candidates, so the comparison is of layouts. The engine's own acquisition does more than this simulation (its format objects, closures and refusals), and is not timed here.

Words per cell count what each candidate adds for text, beside the cells: the control's rows (its side record's other words exist under every candidate), the descriptors, the slice entries, and a header word holding the holder's start where a candidate adds one.

Run on macOS, Apple silicon (ARM64), Node 26.14, typescript's matter.js (651,006 cells: 573,641 leaves, 77,365 captured texts) and next.js (1,087,027: 1,015,578 and 71,449).

## The candidates

A cell is one 32-bit word: a 2-bit tag and 30 value bits. An address is 30 bits: a 16-bit chunk and a 14-bit word.

| candidate | leaf cell | beside the cell | captured-text cell | lookup for kind and span | kind in the cell |
|---|---|---|---|---|---|
| **A**, the control (current) | `row:30 \| LEAF` | a 4-word row in the holder's run: facts (kind and flags), start, end, inner; 5 words when aliased | `length:30 \| TEXT` then `start`, 2 words | cell; the holder's header word 1 (its side record); the side record's mask, twice; the node word, twice; the run's length; the row's facts, start and end; the side record's `source` | no |
| **B**, a descriptor per leaf | `descriptor:30` | 4 words: kind, source, start, end | the same, kind 0 | cell; the descriptor's 4 words | no |
| **C**, slice tables | `entry:30` | 2 words in the read's chunks: `kind:16 \| length:16`, start; the source from the chunk's | the same, kind 0 | cell; the entry's 2 words; the chunk's source | no |
| **D0**, a span-only cell | where the slot admits one leaf kind: `length:14 \| offset:16 \| LEAF`, the kind the slot's, the offset from the holder's start; else C's entry | the holder's start, a header word | `length:14 \| offset:16 \| LEAF` | cell; the holder's start; the slot's kind, or C's entry | no |
| **D0s** | as D0 | none: the holder's start read from its side record's `at` | as D0 | as D0, the holder's start through its side record | no |
| **D1**, a span and kind index in the cell | `index:4 \| length:11 \| offset:15 \| LEAF`, the index naming the kind among the slot's admitted leaf kinds; else C's entry | the holder's start, a header word | as D0 | cell; the holder's start; the slot's kind at the index | **yes** |
| **D1s** | as D1 | none, as D0s | as D0 | as D1, the holder's start through its side record | **yes** |

Overflow: a D cell whose span or index does not fit takes C's entry: at most 4 of next.js's leaves in D0 and 55 in D1, none on matter.js. C's 16-bit length holds every leaf measured (next.js's longest takes 16 bits) but needs its own overflow beyond that.

D1 and D1s put a kind in the leaf cell, which departs from the user's ruling of 2026-12-02: a leaf cell carries no kind, parsed or built, and the row holds the decided kind. Under that ruling's symmetry a built leaf's cell would hold the same index, or leave the kind to its text entry; the design ruling has to say which. D0's kind comes from the slot where it admits one leaf kind (12% of matter.js's leaves, 19% of next.js's) and from C's entry otherwise.

Every D candidate needs the slot's admitted leaf kinds where the lookup can reach them, in the order the index counts (D1) or as the slot's one kind (D0): the generated slot contract holds them, the arena does not.

## Results

Nanoseconds per acquisition, the median of the 5 rounds with their range, and the median over the control's:

### matter.js

| candidate | words per cell (in cells + beside) | kind and span, ns | ÷ A | with text, ns | ÷ A |
|---|---|---|---|---|---|
| A | 4.64 (1.12 + 3.52) | 17.7 (17.0–18.2) | 1.00 | 24.5 (23.9–25.4) | 1.00 |
| B | 5.00 (1.00 + 4.00) | 6.5 (6.5–7.1) | 0.37 | 16.8 (16.1–17.0) | 0.68 |
| C | 3.00 (1.00 + 2.00) | 5.3 (5.0–5.4) | **0.30** | 17.1 (16.7–17.7) | 0.70 |
| D0 | 3.42 (1.00 + 2.42) | 7.6 (7.5–8.0) | 0.43 | 17.2 (16.8–18.3) | 0.70 |
| D1 | 1.88 (1.00 + 0.88) | 5.3 (5.2–5.8) | **0.30** | 14.7 (14.4–16.3) | **0.60** |
| D0s | 2.55 (1.00 + 1.55) | 8.1 (7.8–8.4) | 0.46 | 17.9 (17.3–18.1) | 0.73 |
| D1s | **1.00** (1.00 + 0.00) | 6.6 (6.5–7.4) | 0.37 | 17.0 (16.6–18.6) | 0.69 |
| A again | 4.64 | 17.6 (17.4–18.1) | 0.99 | 24.6 (24.4–24.9) | 1.00 |

### next.js

| candidate | words per cell (in cells + beside) | kind and span, ns | ÷ A | with text, ns | ÷ A |
|---|---|---|---|---|---|
| A | 4.80 (1.07 + 3.74) | 18.1 (18.1–18.4) | 1.00 | 26.9 (26.8–27.2) | 1.00 |
| B | 5.00 (1.00 + 4.00) | 7.2 (7.0–7.4) | 0.40 | 18.9 (18.2–18.9) | 0.70 |
| C | 3.00 (1.00 + 2.00) | 5.6 (5.4–5.7) | **0.31** | 19.6 (19.3–20.9) | 0.73 |
| D0 | 3.36 (1.00 + 2.36) | 8.4 (8.4–8.7) | 0.47 | 19.8 (19.7–20.8) | 0.74 |
| D1 | 1.84 (1.00 + 0.84) | 5.8 (5.6–5.9) | 0.32 | 17.2 (16.7–19.7) | **0.64** |
| D0s | 2.52 (1.00 + 1.52) | 9.0 (8.7–19.4) | 0.50 | 23.2 (20.4–36.1) | 0.86 |
| D1s | **1.00** (1.00 + 0.00) | 7.0 (6.8–7.1) | 0.39 | 19.8 (19.7–25.4) | 0.74 |
| A again | 4.80 | 18.7 (18.2–64.1) | 1.04 | 31.9 (26.7–52.7) | 1.18 |

On next.js one round disturbed the control's second run (64 ns at its worst), so its A/A reads 1.04 and 1.18; matter.js's is 0.99 and 1.00. An earlier run of A to D1 on both corpora gave the same ratios within 0.04.

## What the results say

- Every candidate takes a third to a half of the control's time for kind and span. The control's cost is its walk to the row: the header, the side record's mask twice, the run's offset and length. Any candidate whose cell names its text, directly or through one entry, removes it.
- Slicing the text costs about 10 to 12 ns in every candidate, so with the text they take 0.60 to 0.75 of the control's time (D0s 0.86 on next.js, whose rounds ranged 20 to 36 ns); the differences between candidates are smaller than that slice.
- Words: B takes more than the control, since a 4-word descriptor replaces a 4-word row and adds the source. C takes 3.0 words a cell. Of the candidates that keep the kind out of the cell, D0s is the smallest at 2.5, and the slowest of B to D (a branch on the cell's form, and C's entry for 81 to 88% of leaves). D1s takes 1.0 word a cell, a kind in the cell.
- A header word for the holder's start (D0, D1) buys 0.5 to 1.3 ns over reading it from the side record (D0s, D1s) and costs 0.84 to 0.88 words a cell, since most holders hold one or two cells.

## E: one cell, whole-string and substring entries

The candidate the user stated: whole strings and substrings differ in how their bytes are stored, not in how their kind is represented or how cells reference them.

| | words |
|---|---|
| cell, parsed and built alike | `address:30 \| changed edges:2`, the built cell's form: what the address names (a record, a whole-string entry, a substring entry, a unit) comes from the chunk it is in |
| whole-string entry | `length:(32 − kind bits) \| kind:kind bits`, then the text's UTF-8 bytes: today's built entry |
| substring entry | the same head word, then the offset of its start in its source, 2 words; the source comes from the chunk's metadata |

| value | its kind lives in |
|---|---|
| a composite node | its record's header |
| a built leaf | its whole-string entry's head |
| a parsed leaf | its substring entry's head |
| a captured text | the reserved blank kind, in either head |
| a fixed unit | the cell |

The kind is the decided kind, per the alias rulings, as the census's rows hold it. A parsed leaf takes 1 + 2 = 3 words, against 5 today (6 aliased) and 7 before the one-word cell.

`candidates.mts` lays it out as `Ti`: each read's substring entries in chunks of their own, each chunk recording its source and that it holds substring entries, and the lookup reading that chunk kind before the head. `arena.mts` costs it two ways, `Ti` with a read's entries in a 2^14-word chunk of their own and `Ti exact` with them in one allocation sized to them.

### The head's split, per grammar

| grammar | kind bits | length bits | longest length that fits |
|---|---|---|---|
| typescript, rust, python | 9 | 23 | 8 MiB − 1 |
| regex, scm | 7 | 25 | 32 MiB − 1 |

The longest leaf any corpus holds takes 16 bits (next.js) and the longest captured text 14 (matter.js), so every span measured fits with at least 7 bits to spare. A longer substring, or whole string (today's built entry refuses one past the length field), needs an extended form: the length field all ones and a third word holding the length. No corpus measured uses it.

### Where the substring entries sit

A read's substring entries need a chunk whose metadata gives one source. Today a source too long for a 16 KiB string chunk (`STRING_CHUNK_BYTES`) takes a chunk of its own, and small sources share one, so a shared string chunk's metadata names no one source.

| placement | words | RSS per tree, KiB: matter.js / next.js / halved | heapUsed + arrayBuffers per tree, KiB | chunks or allocations, matter.js |
|---|---|---|---|---|
| C, for comparison | 3 a leaf | 24.8 / 23.8 / 22.0 | 72.2 / 68.8 / 68.2 | 2,709 |
| a 2^14-word chunk of their own per read (`Ti`) | 3 a leaf | 41.1 / 39.6 / 34.6 | 135.5 / 132.1 / 117.3 | 5,086 |
| one allocation per read sized to them (`Ti exact`), as a chunk holding the read's source and its entries could be | 3 a leaf | **25.7 / 24.7 / 22.1** | **73.0 / 69.7 / 68.5** | 5,058 |

A chunk per read of today's size costs about 63 KiB allocated a read with cells and 13 to 16 KiB resident a tree more than C, since each touches a page of its own. Sized to the entries, the cost over C is at most about 1 KiB a tree. The number of a read's entries is known once it has parsed, before it writes, so a chunk holding its source and its entries could be sized then; small sources would no longer share a string chunk. These are JavaScript allocations, as above.

### Against C

| | C | E |
|---|---|---|
| words a parsed leaf / captured text | 3 / 3 | 3 / 3 |
| kind and span, ÷ the control (matter.js / next.js) | 0.31 / 0.30 | 0.44 / 0.45 |
| parsed and built cells | different forms (the parsed cell keeps its tag) | one form |
| whole against substring, record against entry | the parsed cell's tag | the chunk's kind: one more load, 2.5 to 2.7 ns |
| allocation, sized placement | – | C plus about 1 KiB a read |

Two layouts that keep a leaf's kind out of its text's entry were measured too: `T1`, every leaf naming an entry of its kind and its TextRef, 4.76 to 4.87 words a cell and 0.60 to 0.62 of the control's time; `T2`, the kind only where the slot does not decide it, 4.52 to 4.55 words and 0.68 to 0.70. The kind in the entry's head costs no words.

## The whole arena with navigation removed

`arena.mts` takes each read's words by what holds them (`SITTIR_CENSUS_READS`) and, for every candidate but the control, removes the navigation the brief's § 5 names, then adds the candidate's text words:

- a leaf's row: the cell names its text instead;
- the run's record entries: the cells name the child records;
- a run's length word, where no trivia or unnamed row keeps the run (the census counts the records whose run does: `runs_kept`);
- the side record's `source`: the chunk's;
- the kind word of the side record's `at`: the header's;
- the side record's node facts, kept where a record is aliased, extra or an error. This assumes a record's field comes from the slot of the parent's cell that names it, and its named flag from its kind; no parity test establishes either yet.

A captured text loses its second cell word in every candidate. B adds 4 words a leaf or captured text, C 2, D0s 2 for a leaf its slot does not decide or whose span does not fit, D1s 2 for a span or index that does not fit.

| navigation removed | matter.js | next.js | matter.js halved |
|---|---|---|---|
| leaf rows | 2,309,465 (13.8%) | 4,069,851 (11.7%) | 171,354 (2.7%) |
| record entries | 1,889,710 (11.3%) | 4,068,032 (11.7%) | 189,886 (3.0%) |
| run lengths | 871,822 (5.2%) | 1,859,176 (5.4%) | 85,903 (1.4%) |
| side record's source | 947,265 (5.7%) | 2,039,579 (5.9%) | 97,353 (1.5%) |
| the kind of its `at` | 947,265 (5.7%) | 2,039,579 (5.9%) | 97,353 (1.5%) |
| its node facts | 927,757 (5.6%) | 1,991,042 (5.7%) | 89,684 (1.4%) |

Written words, over today's:

| candidate | matter.js (16,695,826 today) | next.js (34,689,014) | matter.js halved (6,339,098) |
|---|---|---|---|
| A | 1.000 | 1.000 | 1.000 |
| B | 0.679 | 0.660 | 0.914 |
| C | 0.601 | 0.597 | 0.899 |
| D0s | 0.583 | 0.582 | 0.892 |
| D1s | **0.523** | **0.535** | **0.884** |

On malformed source every candidate saves about a tenth: an error region keeps its rows, which are 77% of that read's words.

## Memory as allocated

This section and E's placement below measure an engine per file, as the census does, and the figures below their premise fall: one engine keeps one word chunk open for every read, so reads share chunks ("With every read live", below). The written words above count the side record's `source` word as removed, which a shared chunk cannot give (see there).

A read takes chunks of 2^14 words (64 KiB) of its own: `arena.mts` counts each candidate's chunks read by read, and, in a process per candidate, allocates them as `Uint32Array`s, writes each read's words, holds them all and reads what that added, three processes each. Today's chunks it counts agree with the census's (3,004 against 3,004 on matter.js, 6,601 against 6,600 on next.js, 2,566 against 2,574 halved).

| candidate | matter.js: chunks | RSS per tree, KiB | heapUsed + arrayBuffers per tree, KiB | next.js: chunks | RSS | heapUsed + arrayBuffers | halved: chunks | RSS | heapUsed + arrayBuffers |
|---|---|---|---|---|---|---|---|---|---|
| A | 3,004 | 34.6–35.5 | 80.1 | 6,601 | 32.6–33.4 | 75.5 | 2,566 | 22.3–22.8 | 68.3 |
| B | 2,765 | 27.8–28.7 | 73.7 | 6,119 | 25.3–25.6 | 70.0 | 2,560 | 21.0–21.7 | 68.2 |
| C | 2,709 | 23.5–24.6 | 72.2 | 6,028 | 24.0–24.2 | 68.9 | 2,560 | 21.7–21.8 | 68.2 |
| D0s | 2,696 | 23.2–24.7 | 71.9 | 6,003 | 23.3–23.8 | 68.6 | 2,560 | 21.4–21.9 | 68.2 |
| D1s | 2,651 | 21.9–25.4 | 70.7 | 5,949 | 22.6–23.0 | 68.0 | 2,560 | 21.8–22.0 | 68.2 |

- Resident memory follows the words written: 27 to 31% less per tree for C, D0s and D1s on the well-formed corpora (medians), since pages a read never writes are not resident.
- Allocated memory hardly moves: heapUsed plus arrayBuffers, which counts every chunk's 64 KiB, falls 7 to 12%. A read takes a whole chunk however few words it writes (matter.js's average read writes 6,928 words, 27 KiB), so the chunk size, not the candidate, decides what a small read allocates.
- These are JavaScript allocations of the arena's chunk sizes, not the engine's native chunks; whether the native allocator leaves unwritten pages unresident is not measured.

## The first ask's copy

A leaf's first `$text()` returns a slice of its read's source string today, which keeps the whole source alive after release (`../2026-12-07-textref-census/`, 1.79 MB for a 1.79 MB ASCII source); the second ask copies, `(' ' + slice).slice(1)`. `first-ask.mts` times, over every leaf in walk order, the slice, the slice copied where it is 13 characters or more (V8's shortest slice that names its parent), and every slice copied; a process per way, alternating, the slice run twice:

| corpus | leaves of 13+ characters | slice, ns per leaf | copy 13+ | ÷ slice | ns per copied leaf over the slice | copy all | ÷ slice |
|---|---|---|---|---|---|---|---|
| matter.js | 125,829 of 573,641 (21.9%) | 13.3 (13.0–13.6; again 13.5) | 20.8 (19.7–21.4) | 1.56 | 34.2 | 26.6 (26.4–27.1) | 2.00 |
| next.js | 231,286 of 1,015,578 (22.8%) | 14.9 (14.5–17.4; again 14.6) | 23.0 (21.9–24.2) | 1.54 | 35.3 | 28.3 (28.2–30.5) | 1.90 |

Copying on the first ask costs about 34 to 35 ns for each leaf it copies, 7.5 to 8.1 ns a leaf over all leaves; the second-ask copy the memo makes today costs the same per copy, later. A text reference whose bytes do not pin the source string, or a copy made only when a text outlives its tree, would avoid paying it on every first ask; neither is measured.

## With every read live

`chunks.mts` (`chunks.md`) streams each read's words through the shared open chunk the engine's writer keeps, in the corpus's order, with an allocation longer than a chunk in one of its own, and checks today's word chunks against the engine's (`../2026-12-07-textref-census/chunk-numbers.jsonl`): within 0.1% on every well-formed corpus, 9% under on matter.js halved, whose large error-region allocations leave tails it does not model. A shared chunk names no source, so the side record's `source` word stays in every placement but b″, whose chunks hold one read's words.

| placement | chunk numbers, matter.js / next.js / cargo registry (today 1,583 / 3,278 / 48,333) | written words ÷ today, matter.js |
|---|---|---|
| C, 2-word entries in the shared word chunks | 1,233 / 2,550 / 35,168 | 0.657 |
| E, b′: 2-word entries in sized chunks of each read's own | 3,589 / 7,972 / 51,975 | 0.657 |
| E, entry chunks shared by reads | 1,234 / 2,550 / 35,169 | 0.657 |
| E, b″: two-ended chunks of each read's own (allocated 2.66× / 2.85× / 0.92× today) | 3,272 / 7,188 / 45,117 | 0.601 |
| K2, entry chunks shared by reads | 1,225 / 2,534 / 34,563 | 0.649 |
| K, entry chunks shared by reads | 1,194 / 2,484 / 33,912 | 0.618 |

## K and K2: a one-word TextRef

`K` drops the kind: its entry is one word, `offset:22 | length:10` (an extended form past it), and its kind is the slot's where the slot admits one leaf kind, else the first of the slot's admitted kinds' whole-text patterns, most-held first, to match its text. `K2` keeps that TextRef and writes the kind's own word before it where the slot admits several leaf kinds; the slot decides which, and no text is matched. Both pass the check on every cell.

| candidate | words per cell | kind and span ÷ A, matter.js / next.js | with text ÷ A |
|---|---|---|---|
| C | 3.00 | 0.29 / 0.30 | 0.68 / 0.74 |
| Ti (E) | 3.00 | 0.43 / 0.43 | 0.73 / 0.75 |
| K2 | 2.77 / 2.76 | 0.56 / 0.60 | 0.80 / 0.84 |
| K | 2.00 | 2.37 / 2.34 | 2.00 / 1.84 |

A/A 1.00 to 1.02 (`results.md`). Deciding the kind from text costs K about 34 ns a leaf over Ti.

## Not measured yet

- The engine's own acquisition, which does more than the simulated control; the paired runner's parsed-leaf rows time it.
- The engine's native chunks: the memory above is JavaScript's allocation of the same chunk sizes.
- Parity tests for the navigation facts the whole-arena figures assume removable (a record's field and named flag).
- Access out of walk order, built leaves, and captured text's sharing across holders.
