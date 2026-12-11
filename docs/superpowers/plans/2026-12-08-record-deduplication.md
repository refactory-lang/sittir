# Record deduplication Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the settled record-deduplication representation: a kind-free string pool, TextRefs in shared TextRef chunks, one cell form and one text resolver, then navigation rows and links removed where cells and TextRefs state their facts.

**Architecture:** The Rust arena (`rust/crates/sittir-core/src/arena*`) is the one writer of a read's records. TypeScript (`packages/common/src`) reads them through the codecs in `record-cell.ts` and the arena views in `built-arena.ts`. Every width and reserved value is defined once in Rust and handed to TypeScript through the binding's `CellFormat` (`cellFormatOf`). Phase 3 changes the text representation under the existing structure, Phase 4 removes navigation, Phase 5 removes links and superseded paths, and Phase 6 measures the whole.

**Tech Stack:** Rust (sittir-core, the node macros, napi-rs), TypeScript (ESM, vitest), the paired runner.

**Spec:** `docs/superpowers/specs/2026-12-07-record-deduplication-design.md`. The ruling: the brief's §15, `docs/superpowers/notes/2026-12-07-record-deduplication-brief.md`.

## Global Constraints

- The representation is settled: no representation comparisons, reconfirming experiments, conditional kinds or per-grammar head widths. A concrete correctness impossibility goes to brainstorm as a row quoting §15.
- TextRef head `kind:16 | length:16` for every grammar; `WHOLE = 0xFFFF`, `EXTENDED = 0xFFFE`; a slice holds up to 65,533 bytes.
- Forms: whole `[kind | WHOLE, entry]`; slice `[kind | length, entry, offset]`; extended `[kind | EXTENDED, entry, offset, length]`. Captured text has `KindId::BLANK` (0).
- Every cell is one word, `address:30 | changed edges:2`.
- A composite's span is a slice with the blank kind; the record header holds its kind.
- First `$text()` copies a slice of 13 characters or more, whatever the first-text row reads; a row above the object storage's is a material regression fixed in the implementation.
- Each change runs: CI's cargo test (`cargo test --workspace --no-default-features --features sittir-parity-tests/arena --no-fail-fast`) and clippy in CI's four configurations, the vitest suite, and the gate (`regen:all`, `validate:native`, `sittir validate history` +0 −0 per row against master). Binary goldens change only after logical parity holds, with the physical differences listed in the commit.
- Generated outputs are never hand-edited. Hand-written source in `packages/{codegen,common,tools,types}/src` carries no explanatory comments; each new exported declaration gets its glossary entry in the same commit.
- Arena storage is never slower than object storage, ARM64 the reference. A material regression is fixed in the implementation.

## PRs and status

- **Tasks 1 to 4** merged from `perf/dedup-phase3` on 2026-12-08 as cc66efb49, and **the parity records (Tasks 7 and 10)** from master the same day as cdacd30ab, by sittir-implement. The parity records are recorded through the reader APIs, so every later task runs against them.
- **The rest ships as one PR** from `perf/dedup-phase3-cells`: Tasks 5, 6, 8, 9, 11 and 12, with Phase 6 (Tasks 13 and 14) as its report (the user, 2026-12-09, replacing a PR per phase).
- **The gates run once, on the PR's final head:** the full suite, validate history, the ARM64 paired runs, the census and Codex's review. Until then each task's commits stay green on the task's targeted tests, CI's cargo tests (navigation parity included) and the commit hooks (the user, 2026-12-09, replacing a gate per task). Each task's Status line names its branch, its head and what is left; the PR updates it as it pushes.
- **Two renames ride the PR** (the user, 2026-12-09): the handle field `$entry` becomes `$textRef`, and `Arena.placeEntry` becomes `placeTextRef`, since each holds a TextRef now.
- **Task 15 is a follow-up, its own PR** after the deduplication PR merges and ahead of the transforms plan's list tasks (the user, 2026-12-10: "dedupe plan rather").

## Review Focus

- A slice of exactly 65,533, 65,534 and 65,535 bytes: the first is a slice, the other two extended; a whole string of any length reads its pool entry's length. Pinned in Task 1.
- Two reads of one source text share a pool entry; an edit (a replacement range) on one never shows in the other's render, and neither's errors, sides or release reach the other. Pinned in Task 5; the read identity it rests on, in Task 2.
- A built leaf placed under a read's holder, and a read's leaf placed under a built holder, after the read's root is released: both resolve. Pinned in Task 6. Once a text-only placement names its TextRef, the read's leaf under a built holder keeps no read holder alive. Pinned in Task 11.
- A missing node and a zero-width node at one offset of one holder: each cell finds its own kept row. Pinned in Tasks 5 and 9.
- A missing leaf in malformed source: a zero-length slice at its position, rendered and queried as today. Pinned in Task 5.
- A non-ASCII source whose leaf is read first after its root's release: the text is right, and the kept string holds only its own bytes. Pinned in Task 6.

---

## Phase 3: common resolution

### Task 1: The TextRef codec, defined once

**Status:** done, `c2803dce1`; merged with Tasks 2 to 4 as cc66efb49.

**Files:**
- Create: `rust/crates/sittir-core/src/arena/text_ref.rs`, `rust/crates/sittir-core/src/arena/text-ref-forms.json`
- Modify: `rust/crates/sittir-core/src/arena.rs` (module), the binding's cell format export (where `cellFormatOf` reads `kindBits`/`flagBits`), `packages/common/src/record-cell.ts` (`CellFormat`)
- Create: `packages/common/src/text-ref.ts`
- Test: `text_ref.rs` unit tests; `packages/rust/tests/text-ref.test.ts`

**Interfaces:**
- Produces (Rust): `pub const WHOLE: u16 = 0xFFFF; pub const EXTENDED: u16 = 0xFFFE;` `pub enum TextRef { Whole { kind: KindId, entry: Address }, Slice { kind: KindId, entry: Address, offset: u32, len: u32 } }`; `impl TextRef { pub fn words(&self) -> u32; pub fn write(&self, out: &mut [u32]); pub fn read(words: &[u32]) -> Result<TextRef, ArenaError>; pub fn kind(&self) -> KindId }`. A `Slice` with `len > 0xFFFD` writes the extended form.
- Produces (TS): `CellFormat.textRefWhole`, `CellFormat.textRefExtended` (from the binding, never restated); `decodeTextRef(words: ArrayLike<number>, at: number, format: CellFormat): TextRefFields` where `TextRefFields = { kind: number; entry: number; offset: number; length: number | undefined }` (`length` undefined for a whole string); `textRefWords(head: number, format: CellFormat): 2 | 3 | 4`.

- [ ] **Step 1: Write the shared fixture and the Rust test.** `text-ref-forms.json` lists, per case, the TextRef and its words: whole kind 1 (`0x0001FFFF`, entry); slice kind 1 length 12 offset 450 (`0x0001000C`, entry, 450); blank-kind slice length 95 offset 22 (`0x0000005F`, entry, 22); `ERROR` slice (`0xFFFF000C`…); slices of 0, 65,533 (slice), 65,534 and 65,535 bytes (extended: `kind | 0xFFFE`, entry, offset, length). Test `every_text_ref_form_is_written_and_read_as_the_shared_fixture_holds_it` writes each case and reads it back; `a_text_ref_no_writer_writes_is_refused` refuses a head of `kind | 0xFFFE` with no fourth word and a truncated slice.
- [ ] **Step 2:** `cargo test -p sittir-core text_ref` — Expected: FAIL, module missing.
- [ ] **Step 3:** Implement `text_ref.rs` and export `WHOLE`/`EXTENDED` through the binding's cell format.
- [ ] **Step 4:** `cargo test -p sittir-core text_ref` — Expected: PASS.
- [ ] **Step 5: Write `packages/rust/tests/text-ref.test.ts`**, reading the same fixture as `record-cell.test.ts` reads `cell-forms.json`: `decodeTextRef` gives each case's fields; `textRefWords` gives 2, 3, 3, 3, 3, 3, 4, 4.
- [ ] **Step 6:** `pnpm exec vitest run packages/rust/tests/text-ref.test.ts` — Expected: FAIL, then implement `text-ref.ts`, then PASS.
- [ ] **Step 7:** Glossary entries for `text-ref.ts`'s exports in `docs/glossary/packages-common-src.md`. Commit: `feat(arena): the TextRef codec, defined once in Rust and read by TypeScript`.

### Task 2: A read's identity leaves its source entry

**Status:** done, `ac4a83eea`; merged as cc66efb49. The side record of the read's spans and starts is written at the read's end (`ParsedWriter::finish`), not the root's, since Task 3's commit: its spans cover the records `place_extras` writes after the root, and it lists the TextRef chunks the read counts.

Today a read is found through its source entry. `ParsedWriter::finish` writes the read side record's address into the entry; native release and the readers of a read's replaced ranges, spans and starts follow it; and several readers decide that two records belong to one read by comparing their source entries, by address or by string. Reads of one text will share one entry (Task 5), so each of these moves to the read side record now, while every read still has its own entry. The entry's format and the pool do not change in this task.

**Files:**
- Modify: `rust/crates/sittir-core/src/arena/built_write.rs` (`ParsedWriter::open_read` writes the read side record when the read opens, before its records: its `replaced` list word, its source entry, and the word naming the side record of its spans and starts, `SideRecord::of_read`; `ParsedWriter::finish`: the read side record holds the read's one count on its source entry, and each record's side record a count on the read side record), `arena/hydrate.rs` (each record's side record names the read; hydration hands the read's entry starts to the writer, `HydrateInto::keep_starts`, and the read's end, `ParsedWriter::finish`, writes the side record of the read's spans and starts and fills the read side record's word with it, `SideRecord::fill_spans_and_starts`), `arena/source.rs` (the entry's head loses its read word; `Source::source_side_of` and `ArenaChunks::name_source_side` go), `arena/side.rs` (a parsed record's side record names its read side record in a `read` word in place of the `source` word it held: a side record holds a field only where its mask sets the field's bit, so a record's side record holds `read` and no `source`, and a read side record `source` and no `read`; `replaced_list_of_read`, `read_entry_starts` and `read_spans` take the read side record), `arena/count.rs` (`release_held`), `arena/run_nodes.rs` (`RunNodes::source_of` becomes `RunNodes::read_of`), `arena/prep.rs` (`replaced`'s cache is keyed by the read), `engine.rs` (`holds`, `address_index`, `read_index`, `of_source`, `holding`, `read_starts`), `render.rs` (`SourceTable::same_source`, which an arena table answers by read and a tree table by source string), `spacing.rs` (`MeasuringTable::within`'s same-source test asks `same_source`), `trivia.rs` (`TriviaEntry::source_bytes`, which `layout.rs`'s `inner_item` compares, names a record's read), `packages/common/src/record-cell.ts` (`decodeSideRead` reads a record's `read`; `decodeSideSource` reads a read side record's `source`), `packages/common/src/built-arena.ts` (`readOf`; `#roots`, `#errors`, `#replacedOf`, `errorsOf`, `#siteRows`, `readSide`, `#writeReplaced`, `#parsePlaced` and `release` keyed by, and compared on, the read side record; `SourceText` stays one per entry), the native parse's result, `read_census.rs`, `read_spans.rs`
- Test: `side.rs` unit tests and the shared side fixture (`cell-forms.json`, which `packages/rust/tests/record-cell.test.ts` reads), `rust/crates/sittir-parity-tests/tests/read_spans.rs`, `packages/common/tests/read-identity.test.ts`

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: `RunNodes::read_of(arena: &dyn ArenaRead, at: Address) -> Result<Address, ArenaError>`, a parsed record's read side record; a read side record's `source` names its source entry, and every other parsed side record's `read` names its read side record; `replaced_list_of_read`, `read_entry_starts(arena, read)` and `read_spans(arena, read)` take the read side record; the native parse returns the read side record beside the root and the source entry; TypeScript `Arena.readOf(at: number): number`, with `Arena.sourceOf(at)` reading through it.

- [ ] **Step 1: Write tests.** Rust: `every_record_of_a_read_names_its_read_side_record_which_names_its_source_entry`; `a_source_entry_is_its_length_its_flags_and_its_bytes_and_names_no_read`; `a_read_side_record_lies_in_its_reads_first_span_and_names_its_spans_and_starts`; `a_read_s_own_side_record_takes_its_spans_and_starts_once_at_its_end`; `two_reads_of_one_text_are_two_reads_and_one_outlives_the_others_release`; `releasing_a_read_releases_its_source_entry_through_its_read_side_record`. TypeScript: two reads of one text, each still in its own entry, keep their own errors, sides and replaced ranges, and a record of one is never placed as the other's (`#parsePlaced` compares `readOf`); `readOf` of any record of a read is its root's. These behavior assertions hold before the change too; they guard Task 5, where the two reads share an entry.
- [ ] **Step 2:** Run them — Expected: FAIL (a side record names the entry; `readOf` is missing).
- [ ] **Step 3:** Implement as the Files list says. Every comparison that decides two records share a read compares read side records; none compares source entries or source strings.
- [ ] **Step 4:** Run the tests, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Each read's words rise by 3 (`deep_read_words`): its read side record's `source` and spans-and-starts words, and the mask of the side record of its spans and starts; its entry's head loses its 4-byte read word. A record's side record keeps its one word. The net +8 bytes per read, the same whatever the read's size, is an overhead read identity requires, accepted by the user on 2026-12-08.
- [ ] **Step 5:** Commit: `feat(arena): a read's identity is its side record, not its source entry`.

### Task 3: TextRef chunks and their counts

**Status:** done, `3c4d290d0`; merged as cc66efb49. Rulings: (a) a read writes through `ParsedWriter::text_ref`, which counts each chunk once, from the read's first TextRef there, and refuses a TextRef when no read is open, so none goes uncounted; `ArenaChunks::write_text_ref` is the writer builders share (Task 5). (b) The chunks a read counts are listed in a `TEXT_REFS` field of the side record of its spans and starts, written at the read's end, so releasing the read drops them; an abandoned read gives them back from the writer. (c) A TextRef chunk keeps one count, as a string chunk does, and frees at zero even while open, as a read's open records chunk does. (d) TypeScript reads no TextRef chunk until Task 4 brings its views. (e) The count tests live in `count.rs`, beside the counts.

Counts come with the chunks, so no commit after this one leaks a TextRef chunk or frees one early. Ownership is per chunk: a chunk lives while any read side record or built record counts it, and while it lives it holds every string chunk its TextRefs' entries lie in, a released read's source among them. A released read's TextRefs free with their chunk, not one by one. A read's TextRefs are counted per read, by its read side record (a count taken per record cost corpus edits +4% to +22% when it was measured); each record's side record already counts the read side, so a holder a link retains keeps its read's TextRefs alive after the root's release. The integrated measurement (Task 14) settles the granularity.

**Files:**
- Modify: `rust/crates/sittir-core/src/arena.rs` (chunk metadata and kinds, `ArenaRead`), `arena/memory.rs` and `arena/count.rs` (counts), `packages/common/src/built-arena.ts` (the chunk kind its views read, and reclamation)
- Test: `arena.rs` unit tests

**Interfaces:**
- Consumes: `TextRef` (Task 1); a read's source entry and its read side record (Task 2).
- Produces: `pub enum ChunkKind { Units, Words, TextRefs, Strings }`; `ArenaRead::chunk_kind(&self, n: u32) -> Option<ChunkKind>`; `ParsedWriter::text_ref(&mut self, text: &TextRef) -> Result<Address, ArenaError>`, writing through `ArenaChunks::write_text_ref` into the engine's open TextRef chunk (at most 2^14 words), opening a new one when it is full, and counting the chunk for the open read the first time that read writes into it. A TextRef chunk holds one count on each string chunk its TextRefs' entries lie in. Built TextRefs come with the pool's migration (Task 5).

- [ ] **Step 1: Write tests.** `two_reads_share_one_text_ref_chunk`; `a_full_text_ref_chunk_gives_way_to_a_new_one`; `a_text_ref_chunk_frees_when_its_last_holder_is_released_and_then_its_entries_chunks`; `a_released_reads_source_stays_while_another_read_counts_the_text_ref_chunk_it_wrote_into`; `a_retained_holder_keeps_its_reads_text_ref_chunk_after_the_roots_release` (retain a holder, release the root: the chunk lives; release the holder, its read the only one counting the chunk: it frees); `a_chunk_number_past_the_limit_is_refused`.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement the chunk kind in the chunk table beside each chunk's base, the writer and its counts.
- [ ] **Step 4:** Run the tests, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Commit: `feat(arena): TextRef chunks every read and build shares, and their counts`.

### Task 4: One resolver

**Status:** done, `0fdfd8940` and `5bb08fa27`; merged as cc66efb49. Rulings: (a) an address inside a TextRef is refused only under `read-debug-checks`, by walking the chunk's TextRefs from its first, as `SideFacts::cell_row` walks a run: only the engine's writer hands out a TextRef address, so release pays nothing for the check, with no starts stored, set or tested. (b) No read writes a TextRef before Task 5, so TypeScript's `textOf` is pinned to a shared fixture, `text-resolution.json`, which a Rust test writes through the read's writer and resolves. (c) The 70,000-byte extended slice is tested in Rust alone. (d) `Source::read` checks an entry's UTF-8 whole on every call; Task 5 checks each pool entry once, where it is written, so a resolve checks none.

The resolver lands before any cell names a TextRef, so the cell switch (Task 5) has every interface its readers need.

**Files:**
- Modify: `rust/crates/sittir-core/src/arena.rs` (`ArenaRead::text_ref_at`, `ArenaRead::resolve_text`), `packages/common/src/built-arena.ts` (`Arena.textOf`)
- Test: `arena.rs` tests; `packages/common/tests/text-resolution.test.ts`

**Interfaces:**
- Consumes: `TextRef`, `ArenaRead::chunk_kind`, `ParsedWriter::text_ref`.
- Produces: `ArenaRead::entry_text(&self, entry: Address) -> Result<&str, ArenaError>`, an entry's text through its head (Task 5 changes the head under it, not its signature); `ArenaRead::text_ref_at(&self, at: Address) -> Result<TextRef, ArenaError>`; `ArenaRead::resolve_text(&self, at: Address) -> Result<&str, ArenaError>`; `Arena.textOf(textRef: number): string` in TypeScript, the one path for leaf, captured and composite text.

- [ ] **Step 1: Write tests** on the TextRefs Task 3's writer writes for reads (built TextRefs arrive with Task 5, whose tests resolve them): ASCII, non-ASCII and astral; an empty source; a zero-width span; an extended slice (a 70,000-byte block comment); an out-of-range offset refused, and under `read-debug-checks` an interior address.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement `text_ref_at`, `resolve_text` and `textOf`.
- [ ] **Step 4:** Run the tests, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Commit: `feat(arena): one text resolver for whole strings and slices`.

### Task 5: The pool and the cells switch together; every reader follows

**Status:** done on `perf/dedup-phase3-cells` at `1039d7b16`, not pushed. Its targeted gate moves no row in the five grammars (706 rows), the suite passes (16,567 tests), and CI's cargo tests pass; the local ARM64 run is pending. The user accepted its TextRef words on 2026-12-09, the net to be judged at Task 13's census against master: 3 words a parsed leaf, which is rust +8.5%, typescript +9.9%, python +7.4%, regex +7.3% and scm +10.6% of a read's words on `deep_read_words`, and a fixed +2 words a read, with 2 more on a fresh engine's first read of more than one chunk. The user ruled on 2026-12-08 that a kept row's cell position takes the row's `inner` word (below), and that the time cost of finding a row by its position is measured at this task's gate.

A built leaf's entry holds its kind today (`kind | length` in its head), and the built-cell decoder reads the kind there (`entryAt`). So pool entries lose their kinds in the same task as cells gain TextRefs, and the switch and every consumer's migration are one gated task: no commit carries two entry formats or two cell decoders, or leaves a reader on a decoder that is gone.

Rows stay in this phase, but a leaf's cell names its TextRef and a `MISSING` unit's cell its unit, neither its row any longer. So each kept row a cell describes records that cell's position in its holder, a node's packed site (slot word and item, `NodeId::packed_site`, 23 bits), and every reader that reaches a row through a cell today finds it by that position (spec § Navigation): `view.rs` (`named`), `run_nodes.rs` (`list_cell`, `slot_edge`), `site.rs` (`site_row`, `holds_unit`, `visit_row_sites`, `node_site`), `parsed.rs` (`cells_name_rows`), `cell.rs` (`held_row`, `site_row`), `side.rs` (`SideFacts::cell_row`), and TypeScript's `cellRow`, `record-view.ts` and `#parsedCellAt`. A reader that reaches a row from its cell walks its holder's run once to find it; one that walks a run reads each row's position from the row, where today it decodes its holder's cells. A cell naming its holder's own node (row 1 today, `NodeId::record`) is found the same way: the holder's own row (its side record's `at`) records that cell's position, in a side field written only then; the read census finds none in the paired corpora.

The position takes a row's `inner` word when the row holds no entries inside it, as nearly every row a cell describes does, and a word after the row (after its alias word) when it does; the `inner` word's two top bits tell a position, an `inner` count followed by a position word, and a bare `inner` count apart. The words this adds are the rows a cell describes that hold entries inside them, counted by the read census (`docs/superpowers/probes/2026-12-07-textref-census/`) on the paired corpora on `perf/dedup-phase3`: python 4 (0.03 words a read), regex 18 (0.49), rust 1 (0.01), scm 0, typescript 0; and 0 on matter.js, next.js and matter.js halved in the census of 2026-12-07. A position word on every row a cell describes would add instead: python 1,287 (11.1 words a read, +1.9% of a read's written words), regex 220 (5.9, +2.9%), rust 1,276 (8.6, +2.2%), scm 221 (11.6, +2.8%), typescript 1,060 (8.9, +2.6%). Phase 4 (Tasks 8 and 9) removes the rows the cells state.

**Files:**
- Modify: the pool: `rust/crates/sittir-core/src/arena.rs` (`Arena::intern` writes a length word and the bytes and returns the entry's `Address`; `StringRef` goes), `arena/source.rs` (a read's source is interned; `write_source` goes; the breaks-LF flag moves to the read side record), the binding's source entry head, `packages/common/src/built-arena.ts` (`entry`, `entryAt`, `placeEntry` and `BuiltText` lose the kind; the entries are interned by text alone)
- Modify: the cells: `rust/crates/sittir-core/src/arena/cell.rs` (`Cell::decode_built` becomes `Cell::decode`; remove `BUILT`, `LEAF`, `MISSING`, `TEXT`, `PARSED_VALUE_BITS`, `row_cell`, `text_cell`, `encode_parsed`, `decode_parsed`, `decode_parsed_in`, `parsed_form`, `ParsedForm`), `cell-forms.json`, the read's writers (`arena/admit.rs`, `arena/write.rs`, `arena/parsed.rs`), the built writers (`arena/built_write.rs`, `packages/common/src/built-arena.ts`), every reader of a parsed cell (`arena/view.rs`, `arena/hydrate.rs`, `arena/prep.rs`, `arena/site.rs`, `arena/run_nodes.rs`, `arena/parsed.rs`, `arena/admit.rs`, `arena/built.rs`, `trivia_store.rs`, `packages/common/src/record-view.ts`), the run entry (`arena/side.rs`: a kept row records the position of the cell it describes, `RunEntry::put` and `RunEntry::take`; `packages/common/src/record-cell.ts`: `SideRunFormat` and `cellRow`), the node macros' parsed cell attributes (`rust/crates/sittir-node-macros/src/{record.rs,write.rs,prepare_record.rs}`), `packages/common/src/record-cell.ts` (`decodeParsedCell` and the built decoder become `decodeCell`), the census instrument (`rust/crates/sittir-parity-tests/tests/read_census.rs`, which calls `Cell::decode_parsed`), and the parity tests that decode parsed cells (`named_render.rs`, `render_table.rs`, `stage_one_parity.rs`, `link_record.rs`)
- Test: `arena.rs` and `cell.rs` tests, `packages/rust/tests/record-cell.test.ts`, `packages/common/tests/pool-entry.test.ts`, the parity tests

**Interfaces:**
- Consumes: `ParsedWriter::text_ref`, `ArenaChunks::write_text_ref`, `ArenaRead::chunk_kind`, `ArenaRead::entry_text`, `ArenaRead::resolve_text`, `Arena.textOf`; the read identity of Task 2.
- Produces: `Arena::intern(&mut self, text: &str) -> Result<Address, ArenaError>`, the entry's address (its length word, word-aligned, in a string chunk); `Arena::built_text_ref(&mut self, kind: KindId, text: &str) -> Result<Address, ArenaError>`, a whole TextRef interned per kind and entry, which a built record counts when its cell names it, as it counts string chunks today; the pool drops an interned entry when its chunk frees. `Cell::decode(cell: CellWord, arena: &dyn ArenaRead) -> Result<Cell, ArenaError>` with leaves as `Cell::Leaf { kind: KindId, text: Address, changed }` and captured text as `Cell::Text { text: Address }` (the TextRef's address); `decodeCell(records: RecordWords, word: number): RecordCell` in TypeScript. No `bits` parameter anywhere: the head's split is fixed.

- [ ] **Step 1: Rewrite `cell-forms.json`** to the one form: a unit, a record, a link, a whole leaf, a slice leaf, captured text, a missing leaf (a zero-length slice at its position), each with its TextRef words. The tests `every_cell_form_is_decoded_as_the_shared_fixture_holds_it` and the TypeScript twin in `record-cell.test.ts` read it.
- [ ] **Step 2: Write the pool's and the rows' tests:** `a_pool_entry_is_its_length_then_its_bytes`; `one_text_is_one_entry`; `two_reads_of_one_source_share_its_entry`; `a_built_text_ref_is_interned_per_kind_and_entry`; `a_kept_row_records_the_position_of_the_cell_it_describes`; `a_row_holding_entries_inside_it_keeps_its_position_in_a_word_after_it`; `a_cell_naming_its_holders_own_node_names_its_record`; in TypeScript, two identical malformed reads, either released first, leave the survivor's parse errors, trivia and rendering as they were, and an edit on one never shows in the other's render. Run all of them and Step 1's — Expected: FAIL.
- [ ] **Step 3:** Intern every pool entry by its text, a read's source and a built leaf's text alike, with no kind. Implement `Cell::decode` and `decodeCell`. Reads write a TextRef per leaf and captured text and name it from the cell; a missing leaf writes a zero-length slice; built leaves name `built_text_ref`; every writer takes Task 3's counts as it writes. Every reader resolves a leaf's text through `resolve_text`/`textOf`; where a reader still needs a kept row in this phase, it finds the row by the cell's position in its holder, which the kept row records (spec § Navigation), never by span alone.
- [ ] **Step 4:** Tests: `a_missing_leaf_renders_and_queries_as_today` on the malformed python and rust fixtures; `a_missing_node_and_a_zero_width_node_at_one_offset_find_their_own_rows`; a retained holder, its root released, resolves its leaves' text through its cells, and its release, its read the only one counting the TextRef chunk, frees the chunk and then the read's source.
- [ ] **Step 5:** Run CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Run the paired runner on ARM64 over the reads that find a row by its position (`node_site`, through the render's `NodeNames::named` and edits' `written_sites`), arena against object — Expected: arena no slower; a regression is fixed here. Regenerate (the node macros change generated crates). Update the binary goldens, with the physical differences listed in the commit, and report the words a read's TextRefs add on each grammar's corpus file (`deep_read_words`) beside the accepted +8 bytes a read; more than a word or two a read goes to the user first.
- [ ] **Step 6:** Commit: `feat(arena): kind-free pool entries and one cell form; a leaf's cell names its TextRef`.

### Task 6: Composite spans, first text, and ownership across holders and sources

**Status:** done on `perf/dedup-phase3-cells`, not pushed; its gates run on the PR's final head. A text kept past its read now holds none of its 8 MB source: 0 MB for a first text from an ASCII source and from a two-byte one, and 0.1 MB for a leaf read through a built holder after its root's release, where each held 8 to 8.1 MB before. Rulings: (a) the span keeps the side record's `at` mask bit and position, and its `TextRef`'s head gives its words, so every reader steps past it by that head (`BEFORE_SLOTS`, `SideSpanField`); (b) with the record's kind its header's, the row and its stamped kind go (`Row`): hydration hands `finish` the span, and `HolderRows` and `site_row` take the grammar's kind bits to read a row's kind from its holder's header; (c) the span takes no count of its own: each record's side record counts its read side record, which counts the source entry the span names, and the tests found no count missing; (d) `RunNodes::source_of` and `Arena.sourceOf` read the entry the span names, and `ArenaRead::text_of` reads a `TextRef` already in hand; (e) the first-text copy lives in `spanText`, where every answer cut from a pool entry's string is cut, and a parsed leaf keeps its first answer; (f) the extended-span test lives in `sittir-parity-tests` (`span_text_ref`), since core's tests have no grammar; (g) the ownership tests passed before the change, so they stand as regression guards: the rollback test's one failure was its own argument, built after its baseline; (h) the stale-address test takes the freed numbers (`take_freed`) and fills the chunk table, since a freed number is reused only once no fresh one is left; (i) `deep_read_words` moved by the span words alone: putting the rows back reproduces all five committed hashes.

**Files:**
- Modify: `rust/crates/sittir-core/src/arena/side.rs` (the side record's `at` span becomes the span TextRef; its `source` word keeps naming the read side record), `arena/memory.rs`, `arena/count.rs`, `packages/common/src/built-arena.ts` (`readText`, `parsedLeaf`, `sourceOf` reading the entry the span names, the first-text copy)
- Test: `arena.rs` and `count.rs` tests; `packages/common/tests/text-ref-ownership.test.ts`

**Interfaces:**
- Consumes: Tasks 2 to 5.
- Produces: `SideRecord::span: TextRef` (blank kind); a side record's count on its span's string chunk; whatever count the tests below find missing.

- [ ] **Step 1: Write tests:** an extended composite span (a root over 65,534 bytes); `a_first_text_of_13_characters_or_more_is_a_copy` (the kept string does not hold the source, measured as the census's `retention.mts` does); `a_leaf_read_after_its_roots_release_resolves_and_pins_only_its_bytes`, on a non-ASCII source; a read's leaf placed under a built holder after the read's root is released resolves, its link still retaining the read's holder (Task 11 frees it); a built leaf placed under a read's holder; repeated placement and release; a failed construction rolls back its counts; a freed chunk's number reused, with a stale address refused.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement the span TextRef and the first-text copy for slices of 13 or more characters; add any count the tests find missing.
- [ ] **Step 4:** Run the tests, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Commit: `feat(arena): composite spans are TextRefs; a first text copies; text is owned across holders`.

## Phase 4: navigation

### Task 7: The parity record, before anything goes

**Executor:** sittir-implement, in its own PR from master with Task 10.

**Status:** done, merged 2026-12-08 as cdacd30ab with Task 10. Every exception is listed per occurrence, a lost lookup is a recorded answer, and the audit records its holder count, so a move to cells that loses holders fails.

**Files:**
- Create: `rust/crates/sittir-parity-tests/tests/navigation_parity.rs`, its committed expectations beside it
- Test: that file

- [x] **Step 1:** On every fixture of every grammar, malformed fixtures included, record what the run-walking readers answer today: edge levels, depth moves, list delimiters and separators, line starts, placed sides, query results as (kind, span) sequences with units, each node's field and named flag. Commit the expectations.
- [x] **Step 2:** Assert that each node's field is its parent cell's slot's (`CellShape::field`) and that its named flag follows from the slot and its kind. Run — Expected: PASS before any removal; any failure is a fact the cells cannot state, so its row is kept and listed in the spec's navigation table.
- [x] **Step 3:** Commit: `test(parity): what the navigation readers answer, before rows go`.

### Task 8: Child order from cells; record entries go

**Status:** done on `perf/dedup-phase3-cells`, not pushed; its gates run on the PR's final head. A parsed record's run no longer names a child record one of its cells names: 36,263 entries go from the fixtures of the five grammars (python 15,007, rust 10,172, typescript 8,725, scm 1,223, regex 1,136), and the deep read's words fall by 11.5 to 15.1% (rust 41,646 to 35,994, a chunk fewer; typescript 23,183 to 20,123; python 4,547 to 3,861; regex 1,090 to 927; scm 1,252 to 1,108). The run keeps the children no cell names, its extras among them (rust 1,250, typescript 629, python 403, scm 118, regex 1), and every navigation answer is as Task 7 recorded. Rulings: (a) a reader finds a child a cell names after the run's entries that end at or before the child's start (`RunNodes::list_cell`), and the writer keeps the child's entry where that would misplace it: where the entry after it ends at or before its start, or is a row holding entries that starts there or before; and it keeps every entry of a record whose cells name its children in another order than its run holds them, or name one below its run's top. On every fixture none is kept; (b) a listed child's span is read from its side record alone, not through the table's cache, and only while run entries remain to place it among: through the cache, a plain render kept a side record's facts for each child it listed, 190 bytes a function above its output; (c) the row words a list's blank lines name are taken at the record's end (`Hydration::end_apart`), once the entries left out are known, where `set_apart` took them as the list was written; (d) `childless`, the first and last child (`edge_kid`), the rightmost record and line starts take the children the cells name, and `run_edge` goes; (e) the parity tests walk records through one helper over cells and runs (`sittir_parity_tests::records_under`), and the fixture sources the navigation tests share move beside it; (f) `render_table`'s decode ceiling counts the children the records hold, the run's entries and the children the cells name that the run leaves out, which is what the run alone held before, so its 39 per ten keeps its meaning; its chunk-lookup test reads a root that keeps a run, `// c\nfn f() {}`, since a root whose only child a cell names has none; (g) putting the entries back reproduces all five committed deep-read hashes; (h) JavaScript reads no run entry, so it does not change; (i) the release Step 2 tests is `parsed_release`'s, which releases every fixture's read, run-only children among them, back to the arena's bytes before it.

**Files:** `arena/side.rs` (run record entries), `arena/run_nodes.rs`, `arena/view.rs`, `packages/common/src/record-cell.ts` (`decodeSideRows`), `packages/common/src/record-view.ts`

- [ ] **Step 1:** A traversal test: children in document order from the holder's cells in `RecordShape::order`, against Task 7's expectations.
- [ ] **Step 2:** Remove the run's record entries whose traversal and ownership edges both have cells, and their readers; traversal walks cells. `ArenaChunks::release_parsed` releases a child named only by a `RunEntry::Record` entry: such an entry stays until the release walk takes its edge from a cell, in this same task. Test: on a fixture with run-only children, traversal answers as Task 7 recorded and the read's release reclaims every chunk.
- [ ] **Step 3:** Task 7's parity test, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Commit.

### Task 9: Ordinary rows and node facts go

**Status:** done on `perf/dedup-phase3-cells`, not pushed; its gates run on the PR's final head. Its first commit takes the rows out: a parsed record's run no longer holds the row of a leaf its cell states. 13,244 rows go from the fixtures of the five grammars (python 4,569, typescript 3,798, rust 3,632, scm 651, regex 594), and the deep read's words fall by 11.5 to 17.5% (rust 35,994 to 31,569; typescript 20,123 to 16,831, a chunk fewer; python 3,861 to 3,400; regex 927 to 820; scm 1,108 to 914). Every navigation answer is as Task 7 recorded. Its second takes the node facts out: a parsed record's side record no longer holds the facts its slot and its kind state. 32,125 records lose them on the fixtures of the five grammars, and 3,536 on the deep read's (rust 2,007, typescript 1,175, python 230, regex 62, scm 62), a word each, whose words fall by a further 6.4 to 7.6% (rust 31,569 to 29,563; typescript 16,831 to 15,656; python 3,400 to 3,170; regex 820 to 758; scm 914 to 852), 17.9 to 23.1% over the task. Rust's words fall by one fewer than its records lose, since its records fill a chunk and the count stops at each chunk's last non-zero word: that chunk ended in 7 zero words and now ends in none. Every navigation answer is again as Task 7 recorded. Rulings: (a) `abuts next` comes from the source text (`NodeFacts::abuts_next_in`: the leaf has width, ends in a line break, and a byte that is no whitespace follows), not from the next token's span, which no cell holds; the writer keeps the row wherever that differs from the tree's fact. (b) A record holds an error when its own facts' `holds_error` is set, which tree-sitter sets for an `ERROR` or `MISSING` node anywhere under it; such a record keeps every row, as does every record under an extra or an `ERROR`. (c) Whether a cell states its row is decided where the cell is written (`Hydration::describe`, `Beside::stated`), the leaf's `TextRef` kind compared with the row's, since a leaf type matched by its display kind can store another kind than the row's. (d) The order check covers every entry a cell names, kept rows included, since a reader lists a kept row at its own cell; this tightens Task 8's check, which covered the records alone. (e) The cell naming a record's own node (`at_site`) names no child: listing and `childless` skip it. (f) Step 1's test of a missing node and a zero-width node at one offset is in `site.rs`, its record built by hand; Task 5 has none by that name. (g) No reader asks `SideFacts::cell_row` for a leaf now; it stays for a unit's row and a record's own row, and TypeScript's `cellRow` went before this task. (h) `navigation_parity`'s node-facts audit asks the reader for each cell's node (`site::node_site`, `RunNodes::index_at`) instead of reading run words, as its other readers do; its answers and its exceptions are unchanged. (i) A leaf keeps its row where its cell cannot state it: an aliased leaf, whose row holds the grammar kind the readers answer beside the decided kind its `TextRef` holds (`Kid::grammar`), which the fixtures keep for typescript 306, python 84, rust 47, regex 1 and scm none; and a leaf whose slot does not state its field or named flag, which no fixture holds outside a record that keeps every row. So a record keeps a run for an aliased leaf, where the spec says every other record has none. (j) A child's side record is written when its walk ends, before its holder writes the cell naming it, so the walk hands each child its slot's shape: the node derive passes the slot's shape to `HydrateSlot::take_held`, an envelope its content slot's to `hydrate_wrapped`, `hydrate_value` keeps it with the child's node, and the record that node opens takes it (`Hydration::draft`, `OpenRun::cell`); `OpenRun::states` decides at the record's end. Both signatures are public, an API change the user approves before merge. (k) A record's named flag is stated only where it is its kind's (`EngineGrammar::named_kind`), so a record named on its own answers it with no slot in hand. (l) A reader takes a record's field from the cell naming it: `Listed::Record` carries the cell where the listing has it, else `Walk::naming_cell` finds it among its holder's cells, and a record named on its own has none until a listing of its holder meets it. Every reader of a node's field takes the node from its parent's listing, so no answer changes. (m) A record keeps its facts where its slot and its kind cannot state them, more cases than Step 1's "only when aliased, extra or an error" lists. On the fixtures of the five grammars: one under an extra or an `ERROR`, or itself one, 2,751; one missing or holding an error 3,757; aliased 142; abutting the next token 12 (rust 4, python 8), which no cell states; a named flag not its kind's 2,387, records of hidden kinds alone (python `_simple_statements` 1,807 and `_simple_pattern` 304, typescript `_lhs_expression` 265, rust `_let_chain` 11); and each read's root, which no slot holds, 3,365. None keeps them for a kind or a field its slot does not state.

**Files:** `arena/side.rs` (`RunEntry::Row`, `NodeFacts`, `SideFacts::cell_row`), `arena/admit.rs`, `packages/common/src/record-cell.ts` (`cellRow`, `decodeSideRow`)

- [ ] **Step 1:** Tests: a well-formed record has no run; a run whose only exceptional row is a slot-named missing node, or a slot row holding an error, is kept; a record with an error, a missing node, a trivia row or an unnamed row keeps its run, each cell's row found by the cell's position (Task 5), a missing node and a zero-width node at one offset included; `abuts next` from the two spans where the next is in hand, else a kept row; a side record keeps node facts only when aliased, extra or an error.
- [ ] **Step 2:** Remove the ordinary rows, `cell_row`/`cellRow` for ordinary leaves and the node facts the navigation table removes.
- [ ] **Step 3:** Task 7's parity test on every grammar, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Update the goldens with the physical differences listed. Commit.

## Phase 5: links and layout convergence

### Task 10: Each placement path, classified

**Executor:** sittir-implement, in its own PR from master with Task 7.

**Status:** done, merged 2026-12-08 as cdacd30ab with Task 7. All 36 paths classify as identity, or identity and occurrence; none is text only. Identity shows through the query address as well as `$equals`. The storages part only over a comment beside a replaced value after a second `$with`, listed as an exception (trivia-ownership spec, § Placement rule).

**Files:** Create `rust/crates/sittir-parity-tests/tests/placement_parity.rs`

- [x] **Step 1:** For every path that writes a link today (placing a read's node under a built holder, `$with`, copy, carry, rebuild), a test records the placed node's NodeId, `$equals` against the read's node, trivia, changed edges and render. Commit the expectations; `$equals` is recorded, not held.
- [x] **Step 2:** For each path, list whether it observes identity or occurrence (it keeps its link) or only text, kind and span (it names the TextRef). `$equals` against the read's node counts as neither: a path that keeps its link only for `$equals` names the TextRef. Commit the list in the test file's fixture.

### Task 11: Links go where a TextRef is enough

**Status:** done on `perf/dedup-phase3-cells` with no change, not pushed; its gates run on the PR's final head. Task 10's test (`packages/rust/tests/placement-parity.test.ts`) classifies all 36 placement paths as identity (24) or identity and occurrence (12), none as text, kind and span only, and passes at Task 9's head. So no link goes, since a link stays wherever the placed node's identity or occurrence is observed (spec, § Links), and no `$equals` changes. Step 2's tests have no path to cover: Task 6's read leaf placed under a built holder keeps its link, which retains the read's holder, as Task 6 recorded. `linked`, `LINK_WORDS`, `built_write.rs`, `decodeLinkedLeaf`, `#copyCells`, `#placesOf` and `#widthOf` are unchanged.

**Files:** `arena/cell.rs` (`linked`, `LINK_WORDS`), `arena/built_write.rs`, `packages/common/src/record-cell.ts` (`decodeLinkedLeaf`), `packages/common/src/built-arena.ts` (`#copyCells`, `#placesOf`, `#widthOf`)

- [ ] **Step 1:** Run Task 10's tests — Expected: PASS before the change. After it, every expectation but a text-only path's `$equals` holds.
- [ ] **Step 2:** The text-only paths name the TextRef. Tests: such a placement keeps no read holder alive; Task 6's read leaf under a built holder, its read's root released, resolves and its read's holder is freed. List in the commit each path whose `$equals` against the read's node changed.
- [ ] **Step 3:** Task 10's tests, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Commit.

### Task 12: Superseded paths go

**Status:** done on `perf/dedup-phase3-cells`, not pushed; its gates run on the PR's final head. Its first commit adds Step 1's test (`sittir-parity-tests/tests/record_layouts.rs`): every kind's parsed and built record layouts agree word for word in all eight grammars. Its second gives a record header's kind 16 bits in every grammar: the per-grammar width, every field that stored it and every parameter that passed it go. The deep read's words and chunks hold in the five grammars, and the hashes of rust, typescript, python and scm move through their headers alone: a probe that rewrote every header back into the old layout reproduced all five previous hashes. Its third removes the parsed layout: a record has one layout, every cell is one word at one place, and a list's cell names a run of one-word item cells (`ListCell::cells`). The derive's parsed-layout attributes go (`#[node(built_words)]`, `#[slot(width, forms, built)]`; `run` is a flag), with the cell forms and everything that only computed them (`record::form`, `forms_of`, `RecordCell::STORED`, the `stored` module; codegen's `STORED`, `FORM`, `formsOf` and the slot-stored helpers; `CellFormat.forms` and the `CELL_FORM_*` codec keys); `Stored` keeps `BLANK`. One walk reads a record's cells, parsed or built (`record_cells`). The deep read's words, chunks and hashes hold in the five grammars. Rulings: (a) a record header's kind takes 16 bits in every grammar, the TextRef head's width (the user, 2026-12-09; the spec's Rulings): `KIND_BITS` stays exported by every native package as that one width, and `CellFormat.kindBits` keeps reading it; the per-grammar width goes. (b) Codegen still refuses a grammar whose kind ids need more than the 14 bits a unit cell holds its kind in (`refuseKindsPastUnitCell`), the one kind width left that a grammar can outgrow. (c) Step 1's test goes in Step 2 with the parsed layout it compared, which leaves it no subject; so does `one_word_cell`. The spec's generated record-layout consistency now holds by construction: one derivation (`nodeRecordLayout`) writes both the derive's stamps and the TypeScript records and place rows. The derive's const asserts check each cell's type against its stamp, and the record wire's arena-against-object parity (`record-wire-parity`) reads every stable grammar's corpus through the TypeScript records. (d) A built place row is `[word, run, storageKey]`; the side row is told apart by its `'side'` tag, since a three-word cell row would share its length.

**Files:** `CellFormat`'s parsed-form fields; the per-grammar kind width: `EngineGrammar::KIND_BITS` and the `KIND_BITS` codegen emits for each grammar (`packages/codegen/src/emitters`, the native crate templates), `RecordSpace::kind_bits`, `TriviaStore::with_kind_bits` and every kind-width argument (`header_of`, `HeaderLayout::of` and `onto`), with `PARSED_KIND_BITS` folded into the one width; the node macros' parsed-layout attributes, the parsed-only readers left after Phase 4, and their glossary entries

- [ ] **Step 1:** A test that parsed and built record layouts agree word for word for every kind of every grammar (generated record-layout consistency).
- [ ] **Step 2:** Remove the superseded code. Regenerate.
- [ ] **Step 3:** CI's cargo test, the suite, the gate, and `sittir tool glossary-keys` — Expected: PASS, history +0 −0, the ratchet OK. Commit.

## Phase 6: validation and performance

### Task 13: Storage parity and goldens

**Status:** done on `perf/dedup-phase3-cells`, not pushed; its gates run on the PR's final head. Step 1: the instrument's repairs are `f262df72d` (every allocation category in the per-read dump, the design's run-retention predicate), `0438359fe` (extents from `ArenaChunks::entry_starts`, a public read-only method the census alone calls, the user's pick "A: entry_starts" on 2026-12-10), `b7e9efb95` (allocated bytes and peak resident set) and `6c1ea8f63` (the largest read's chunks). Rerun on master `aaf76d583` and the head (the census README, "After deduplication"): words written fall to 0.65–0.70 of master's on the whole corpora, and each read allocates less than master's on every corpus once a read's word and `TextRef` chunks double from the first chunk's words (`0f54d64b3`); peak resident set varies by up to 32 MiB between runs of the same code, so the paired memory rows measure it. The halved corpora found a quadratic naming of a record's rows (`8b5081ce0`), whose class is searched once a holder (`ade6e8672`) or measured linear and pinned (`bdcd09588`). Step 2: every golden Phases 3 to 5 moved lists its physical differences in its commit or in the PR body (`cell-forms.json` in 1039d7b16 and 6f038dabc), and logical parity holds on every fixture (CI's cargo tests).

- [x] **Step 1:** Repair the census instrument first: written words from allocator extents, reported as live words, used extent and capacity apart (not from a chunk's last nonzero word); the per-read dump exports every allocation category (side-row records and their list runs, read-level sides, link records) and the read's root status; the run-retention count applies the design's full predicate, slot rows with missing or error facts included. Then rerun it (`docs/superpowers/probes/2026-12-07-textref-census/run.sh`) on master and on the branch head. Report written words, allocated memory and resident memory per corpus against master's census.
- [x] **Step 2:** Confirm every golden updated in Phases 3 to 5 has its physical differences listed, and that logical parity holds on every fixture.

### Task 14: The integrated measurement

**Status:** not started.

- [ ] **Step 1:** On the paired runner, ARM64, against a prebuilt master reference, with alternating order and an A/A control: parse, deep read, view acquisition, first and repeated text, captured and linked text, render preparation, queries, structural edits, release and reclamation, and whole-arena memory. Report each row's absolute times, ratios and variability.
- [ ] **Step 2:** Report what the spec's § Measured at Phase 6 lists besides: native chunk residency, the chunk table's kind beside its base, link records under edit workloads, malformed python and rust, and the cost of interning a read's source.
- [ ] **Step 3:** Fix a material regression in the implementation, the first-text row's included, and measure again. Arena storage is never slower than object storage.
- [ ] **Step 4:** Report to brainstorm with the table; the PR is unarmed.

## Follow-up: list memory

### Task 15: A long run takes a chunk of its own

**Status:** not started.

The list-rebuild probe (`docs/superpowers/probes/2026-12-10-list-rebuild-growth/`) found one long list's memory settling near the square of its length when its items are rebuilt one per step: 3000 items hold 177 MiB, where one copy takes 0.27 MiB. Each step's new run shares its chunk with records that outlive it, and a chunk is freed only when nothing in it is live. Reordering alone costs nothing. So a run of at least `longRunWords` words is written to a chunk sized exactly to it, as an allocation over the chunk limit already is, and a superseded long run frees its chunk whatever else lives on (the user, 2026-12-10: "Long runs, own chunks"). The cut is by size, not by kind: a run in a chunk shared only with other runs would still be pinned by an inner list's run that outlives it, since an edit inside a function body rewrites both the body's run and the root's. A run keeps its layout, a length word and one cell per item.

**Files:**
- Modify: the Rust file that defines `ARENA_CHUNK_SHIFT`: `ARENA_LONG_RUN_WORDS` beside it, exported through the codec the same way; native's chunk policy applies it wherever native writes a run.
- Modify: `packages/common/src/record-cell.ts`: `CellFormat.longRunWords`, read in `cellFormatOf` from `codec.ARENA_LONG_RUN_WORDS`.
- Modify: `packages/common/src/built-arena.ts`: `Chunks.alloc`, `Arena.#place`, `Arena.run`.
- Modify: `docs/superpowers/probes/2026-12-10-list-rebuild-growth/probe.mts` and its README.
- Test: `packages/rust/tests/long-lists.test.ts`.

**Interfaces:**
- Produces: `ARENA_LONG_RUN_WORDS: u32` (Rust); `CellFormat.longRunWords: number`; `Chunks.alloc(size: number, own?: boolean)`, which takes the own-chunk path (`#claim(#push(size), size)`) when `own` is set or `size` passes the limit; `Arena.#place(size: number, count: number, own?: boolean)`. `Arena.run(length)` keeps its signature and passes `own` when `length + 1 >= format.longRunWords`.

- [ ] **Step 1: The nested shape, measured before any change.** Add a shape to the probe: a parsed file of N functions whose bodies hold M statements, where each step rebuilds one statement inside one body, which rewrites the body's run and the root's run, and releases the previous root. Run it and the existing edit shape at N = 1000 and 3000 on master, and record both levels in the README. The README's "Not measured" loses its first bullet.
- [ ] **Step 2: Failing tests** in `long-lists.test.ts`, each at `2 * longRunWords` items, read from `cellFormatOf`:
  - `a long run rebuilt item by item settles near one copy`: the probe's edit shape, run until every item has been rebuilt twice; built bytes above the first step's stay under 4 × one dense copy.
  - `a long run inside a list rebuilt item by item settles near one copy`: the nested shape, the same bound.
  - `a short run stays in the open chunk`: a run of `longRunWords - 2` items lies in the same chunk as the record written before it.
  - `a long run's chunk is freed with its last holder`: the arena's chunk count after the holder's release equals the count before the run was written.
  Run: `pnpm exec vitest run packages/rust/tests/long-lists.test.ts`. Expected: the first two fail on the bound, the third and fourth fail on the missing `longRunWords`.
- [ ] **Step 3: Implement** per Interfaces, with native's chunk policy following the same rule. Run Step 2's command. Expected: pass.
- [ ] **Step 4: The threshold.** Rerun both probe shapes with `ARENA_LONG_RUN_WORDS` at 256, 1024 and 4096 words. Keep the smallest at which the paired runner's build and built-root edit rows on ARM64 move by no more than the A/A floor. Record the table in the probe's README.
- [ ] **Step 5: Gate and commit.** `sittir validate history` +0 −0 on every grammar, since allocation changes no output. CI's cargo test, the vitest suite, and the paired build and edit rows: arena storage is never slower than object storage. New exported declarations get glossary entries in the same commit.

### Task 16: A side written on a parsed unit reparses nothing

**Status:** not started. Step 1 comes after the deduplication PR merges.

An arena audit (2026-12-10) found that writing a side on a unit of a parsed node reparses its whole source. `Arena.#siteSpan` asks `readUnitSpan` for a unit's cell, and `Engine::unit_span` (`arena/built.rs`) builds a new `Parser`, parses the source and walks down from the root to find the unit's bytes. So 1,000 comment writes on operators cost 1,000 parses. That re-derives a fact the read had, against working standard 3. A flag's sides never take this path: they are found by the flag's site (the arena-trees spec, "A comment beside a flag is the flag's side").

- [ ] **Step 1: A costed proposal, before any code.** Weigh the audit's two options with numbers: one parse cached per source across a batch of writes, or the unit's span stamped at read, which every parse pays. Measure the stamp's cost on the paired parse rows, and the cache's on a write-heavy edit row. The user picks.
- [ ] **Step 2 onward** follow the pick, red first: 1,000 side writes on the units of one parsed source run no parse after the first, or none.
