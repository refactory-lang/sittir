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

## Not measured yet

- The engine's own acquisition, which does more than the simulated control; the paired runner's parsed-leaf rows time it.
- Memory as allocated: these are words, and a read leaves 66 to 68% of its chunks' words unwritten (the census).
- Navigation rows and record entries other than a leaf's row: removing them (the brief's § 5) is the census's run words, apart from the text reference.
- Access out of walk order, built leaves, and captured text's sharing across holders.
