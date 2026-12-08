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
- First `$text()` copies a slice of 13 characters or more, provided the paired runner's first-text row stays at or below the object storage's.
- Each change runs: CI's cargo test (`cargo test --workspace --no-default-features --features sittir-parity-tests/arena --no-fail-fast`) and clippy in CI's four configurations, the vitest suite, and the gate (`regen:all`, `validate:native`, `sittir validate history` +0 −0 per row against master). Binary goldens change only after logical parity holds, with the physical differences listed in the commit.
- Generated outputs are never hand-edited. Hand-written source in `packages/{codegen,common,tools,types}/src` carries no explanatory comments; each new exported declaration gets its glossary entry in the same commit.
- Arena storage is never slower than object storage, ARM64 the reference. A material regression is fixed in the implementation.

## PRs and status

- **Phase 3 (Tasks 1 to 6)** ships as one PR from `perf/dedup-phase3`, cut from master.
- **The parity records (Tasks 7 and 10)** ship as their own PR from master, by sittir-implement. They are recorded through the reader APIs, so Phase 3 runs against them.
- **Phase 4 (Tasks 8 and 9)** and **Phase 5 (Tasks 11 and 12)** ship as one PR each. **Phase 6 (Tasks 13 and 14)** is the report on Phase 5's PR.
- Every task passes the gate on its own. Each task's Status line names its branch, its head and what is left; the PR that carries the task updates it as it pushes.

## Review Focus

- A slice of exactly 65,533, 65,534 and 65,535 bytes: the first is a slice, the other two extended; a whole string of any length reads its pool entry's length. Pinned in Task 1.
- Two reads of one source text share a pool entry; an edit (a replacement range) on one never shows in the other's render. Pinned in Task 2.
- A built leaf placed under a read's holder, and a read's leaf placed under a built holder, after the read's root is released: both resolve, and neither keeps the released holder alive. Pinned in Task 6.
- A missing leaf in malformed source: a zero-length slice at its position, rendered and queried as today. Pinned in Task 4.
- A non-ASCII source whose leaf is read first after its root's release: the text is right, and the kept string holds only its own bytes. Pinned in Task 5.

---

## Phase 3: common resolution

### Task 1: The TextRef codec, defined once

**Status:** done on `perf/dedup-phase3`, `c2803dce1`; ships with Phase 3's PR.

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

### Task 2: Pool entries are kind-free, length-first and interned by text

**Status:** not started.

**Files:**
- Modify: `rust/crates/sittir-core/src/arena.rs` (`Arena::intern`, `StringRef`, `ArenaRead::text`), the read's source writer (`arena/source.rs` and its caller in `arena/admit.rs`), `packages/common/src/built-arena.ts` (`SourceText` keyed by pool entry)
- Test: `arena.rs` unit tests; `packages/common/tests/` (a new `pool-entry.test.ts`)

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: `Arena::intern(&mut self, text: &str) -> Result<Address, ArenaError>` returning the entry's address (its length word, word-aligned, in a string chunk); `ArenaRead::entry_text(&self, entry: Address) -> Result<&str, ArenaError>`; a read's source is `Arena::intern(source)`.

- [ ] **Step 1: Write tests.** `a_pool_entry_is_its_length_then_its_bytes`; `one_text_is_one_entry` (interning `foo` twice gives one address); `two_reads_of_one_source_share_its_entry` (two parses of one text: equal source entries). In TypeScript, `an edit on one read never shows in the other`: parse one text twice, set a leaf on the first, and the second renders its original text.
- [ ] **Step 2:** Run them — Expected: FAIL (the entry has no length word; each read writes its own source).
- [ ] **Step 3:** Write the length word ahead of the bytes in `intern`, return the entry's address, and route a read's source through `intern`. `SourceText` is kept by pool entry.
- [ ] **Step 4:** Run the tests, CI's cargo test and the suite — Expected: PASS.
- [ ] **Step 5:** Commit: `feat(arena): a pool entry is a length and its bytes, interned by text; a read's source is one`.

### Task 3: TextRef chunks and their counts

**Status:** not started.

Counts come with the chunks, so every later commit is whole: no TextRef chunk leaks or frees early between tasks. The granularity is per read for a read's TextRefs: a count taken per record cost corpus edits +4% to +22% when it was measured. The integrated measurement (Task 14) settles it.

**Files:**
- Modify: `rust/crates/sittir-core/src/arena.rs` (chunk metadata and kinds, `ArenaRead`), `arena/memory.rs` and `arena/count.rs` (counts), `packages/common/src/built-arena.ts` (the chunk kind its views read, and reclamation)
- Test: `arena.rs` unit tests

**Interfaces:**
- Consumes: `TextRef` (Task 1), pool entry addresses (Task 2).
- Produces: `pub enum ChunkKind { Units, Words, TextRefs, Strings }`; `ArenaRead::chunk_kind(&self, n: u32) -> Option<ChunkKind>`; `Arena::text_ref(&mut self, r: &TextRef) -> Result<Address, ArenaError>`, writing into the engine's open TextRef chunk (at most 2^14 words) and opening a new one when it is full; `Arena::built_text_ref(&mut self, kind: KindId, text: &str) -> Result<Address, ArenaError>`, a whole TextRef interned per kind and entry. Counts: a read holds one count on each TextRef chunk it writes into, dropped when the read is released; a built record holds one on each TextRef chunk its cells name, as it holds string chunks today; a TextRef chunk holds one on each string chunk its TextRefs' entries lie in, taken by the first TextRef naming it; the pool drops an interned entry when its chunk frees.

- [ ] **Step 1: Write tests.** `two_reads_share_one_text_ref_chunk`; `a_full_text_ref_chunk_gives_way_to_a_new_one`; `a_text_ref_chunk_frees_when_its_last_holder_is_released_and_then_its_entries_chunks`; `a_released_reads_text_refs_free_while_another_reads_in_the_same_chunk_stay`; `a_built_text_ref_is_interned_per_kind_and_entry` (`identifier`/`foo` twice: one address; `type_identifier`/`foo`: another, on the same entry); `a_chunk_number_past_the_limit_is_refused`.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement the chunk kind in the chunk table beside each chunk's base, and the two writers.
- [ ] **Step 4:** Run the tests, `cargo test --workspace --no-default-features --features sittir-parity-tests/arena`, the suite and the gate — Expected: PASS, history +0 −0. Commit: `feat(arena): TextRef chunks every read and build shares, and their counts`.

### Task 4: One cell form; reads write TextRefs

**Status:** not started.

**Files:**
- Modify: `rust/crates/sittir-core/src/arena/cell.rs` (`Cell::decode_built` becomes `Cell::decode`; remove `BUILT`, `LEAF`, `MISSING`, `TEXT`, `PARSED_VALUE_BITS`, `row_cell`, `text_cell`, `encode_parsed`, `decode_parsed`, `decode_parsed_in`, `parsed_form`, `ParsedForm`), `cell-forms.json`, the read's writers (`arena/admit.rs`, `arena/write.rs`, `arena/parsed.rs`), the built writers (`arena/built_write.rs`, `packages/common/src/built-arena.ts`), the node macros' parsed cell attributes (`rust/crates/sittir-node-macros/src/{record.rs,write.rs,prepare_record.rs}`), `packages/common/src/record-cell.ts` (`decodeParsedCell` and the built decoder become `decodeCell`)
- Test: `cell.rs` tests, `packages/rust/tests/record-cell.test.ts`, the parity tests

**Interfaces:**
- Consumes: `Arena::text_ref`, `Arena::built_text_ref`, `ArenaRead::chunk_kind`.
- Produces: `Cell::decode(cell: CellWord, arena: &dyn ArenaRead) -> Result<Cell, ArenaError>` with leaves as `Cell::Leaf { kind: KindId, text: Address, changed }` and captured text as `Cell::Text { text: Address }` (the TextRef's address); `decodeCell(records: RecordWords, word: number): RecordCell` in TypeScript. No `bits` parameter anywhere: the head's split is fixed.

- [ ] **Step 1: Rewrite `cell-forms.json`** to the one form: a unit, a record, a link, a whole leaf, a slice leaf, captured text, a missing leaf (a zero-length slice at its position), each with its TextRef words. The tests `every_cell_form_is_decoded_as_the_shared_fixture_holds_it` and the TypeScript twin in `record-cell.test.ts` read it.
- [ ] **Step 2:** Run both — Expected: FAIL.
- [ ] **Step 3:** Implement `Cell::decode` and `decodeCell`. Reads write a TextRef per leaf and captured text and name it from the cell; a missing leaf writes a zero-length slice; built leaves name `built_text_ref`. Every writer takes the counts Task 3 defines as it writes. Kept rows are found by the cell's span (`TextRef` offset and length) where a reader still needs a row in this phase.
- [ ] **Step 4:** Test `a_missing_leaf_renders_and_queries_as_today` on the malformed python and rust fixtures.
- [ ] **Step 5:** Run CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Regenerate (the node macros change generated crates). Update the binary goldens, with the physical differences listed in the commit.
- [ ] **Step 6:** Commit: `feat(arena): one cell form; a leaf's cell names its TextRef`.

### Task 5: One resolver; composite spans; first text

**Status:** not started.

**Files:**
- Modify: `rust/crates/sittir-core/src/arena.rs` (`ArenaRead::resolve_text`), `arena/side.rs` (the side record's `at` span and `source` word become the span TextRef), `packages/common/src/built-arena.ts` (`Arena::readText`, `parsedLeaf`, `sourceOf`), `packages/common/src/record-cell.ts` (remove `decodeSideSource`)
- Test: `arena.rs` tests; `packages/common/tests/` (`text-resolution.test.ts`)

**Interfaces:**
- Consumes: `TextRef`, `ArenaRead::entry_text`, `ArenaRead::chunk_kind`.
- Produces: `ArenaRead::resolve_text(&self, text_ref: Address) -> Result<&str, ArenaError>`; `ArenaRead::text_ref_at(&self, at: Address) -> Result<TextRef, ArenaError>`; `SideRecord::span: TextRef` (blank kind); `Arena.textOf(textRef: number): string` in TypeScript, the one path for leaf, captured and composite text.

- [ ] **Step 1: Write tests**, each on parsed and built text: ASCII, non-ASCII and astral; an empty source; a zero-width span; an extended slice (a 70,000-byte block comment) and an extended composite span (a root over 65,534 bytes); an out-of-range offset and an interior address refused; `a_first_text_of_13_characters_or_more_is_a_copy` (the kept string does not hold the source: retention as in the census's `retention.mts`); `a_leaf_read_after_its_roots_release_resolves_and_pins_only_its_bytes`.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement `resolve_text`, `textOf` and the side record's span TextRef; the first-text copy for slices of 13 or more characters.
- [ ] **Step 4:** Run the tests, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0.
- [ ] **Step 5:** Commit: `feat(arena): one text resolver for leaves, captured text and composite spans`.

### Task 6: Ownership across holders and sources

**Status:** not started.

The counts exist from Task 3; this task proves them where text crosses holders and sources.

**Files:**
- Modify: `rust/crates/sittir-core/src/arena/memory.rs`, `arena/count.rs`, `packages/common/src/built-arena.ts` (reclamation of TextRef chunks and pool entries)
- Test: `count.rs` / `memory.rs` tests; `packages/common/tests/` (`text-ref-ownership.test.ts`)

**Interfaces:**
- Consumes: Tasks 2 to 5.
- Produces: a side record's count on its span's string chunk; whatever count the tests below find missing.

- [ ] **Step 1: Write tests:** a read's leaf placed under a built holder after the read's root is released resolves, and the read's holder is freed; a built leaf placed under a read's holder; repeated placement and release; a failed construction rolls back its counts; a freed chunk's number reused, with a stale address refused.
- [ ] **Step 2:** Run — Expected: FAIL where counts are missing.
- [ ] **Step 3:** Add any count the tests find missing.
- [ ] **Step 4:** Run the tests, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Commit: `feat(arena): TextRef chunks and pool entries are counted and reclaimed`.

## Phase 4: navigation

### Task 7: The parity record, before anything goes

**Executor:** sittir-implement, in its own PR from master with Task 10.

**Status:** not started.

**Files:**
- Create: `rust/crates/sittir-parity-tests/tests/navigation_parity.rs`, its committed expectations beside it
- Test: that file

- [ ] **Step 1:** On every fixture of every grammar, malformed fixtures included, record what the run-walking readers answer today: edge levels, depth moves, list delimiters and separators, line starts, placed sides, query results as (kind, span) sequences with units, each node's field and named flag. Commit the expectations.
- [ ] **Step 2:** Assert that each node's field is its parent cell's slot's (`CellShape::field`) and that its named flag follows from the slot and its kind. Run — Expected: PASS before any removal; any failure is a fact the cells cannot state, so its row is kept and listed in the spec's navigation table.
- [ ] **Step 3:** Commit: `test(parity): what the navigation readers answer, before rows go`.

### Task 8: Child order from cells; record entries go

**Status:** not started.

**Files:** `arena/side.rs` (run record entries), `arena/run_nodes.rs`, `arena/view.rs`, `packages/common/src/record-cell.ts` (`decodeSideRows`), `packages/common/src/record-view.ts`

- [ ] **Step 1:** A traversal test: children in document order from the holder's cells in `RecordShape::order`, against Task 7's expectations.
- [ ] **Step 2:** Remove the run's record entries and their readers; traversal walks cells.
- [ ] **Step 3:** Task 7's parity test, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Commit.

### Task 9: Ordinary rows and node facts go

**Status:** not started.

**Files:** `arena/side.rs` (`RunEntry::Row`, `NodeFacts`, `SideFacts::cell_row`), `arena/admit.rs`, `packages/common/src/record-cell.ts` (`cellRow`, `decodeSideRow`)

- [ ] **Step 1:** Tests: a well-formed record has no run; a record with an error, a missing node, a trivia row or an unnamed row keeps its run, its rows found by span; `abuts next` from the two spans where the next is in hand, else a kept row; a side record keeps node facts only when aliased, extra or an error.
- [ ] **Step 2:** Remove the ordinary rows, `cell_row`/`cellRow` for ordinary leaves and the node facts the navigation table removes.
- [ ] **Step 3:** Task 7's parity test on every grammar, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Update the goldens with the physical differences listed. Commit.

## Phase 5: links and layout convergence

### Task 10: Each placement path, classified

**Executor:** sittir-implement, in its own PR from master with Task 7.

**Status:** not started.

**Files:** Create `rust/crates/sittir-parity-tests/tests/placement_parity.rs`

- [ ] **Step 1:** For every path that writes a link today (placing a read's node under a built holder, `$with`, copy, carry, rebuild), a test records the placed node's NodeId, `$equals` against the read's node, trivia, changed edges and render. Commit the expectations.
- [ ] **Step 2:** For each path, list whether it observes identity or occurrence (it keeps its link) or only text, kind and span (it names the TextRef). Commit the list in the test file's fixture.

### Task 11: Links go where a TextRef is enough

**Status:** not started.

**Files:** `arena/cell.rs` (`linked`, `LINK_WORDS`), `arena/built_write.rs`, `packages/common/src/record-cell.ts` (`decodeLinkedLeaf`), `packages/common/src/built-arena.ts` (`#copyCells`, `#placesOf`, `#widthOf`)

- [ ] **Step 1:** Run Task 10's tests — Expected: PASS before the change.
- [ ] **Step 2:** The text-only paths name the TextRef. A test: such a placement keeps no read holder alive.
- [ ] **Step 3:** Task 10's tests, CI's cargo test, the suite and the gate — Expected: PASS, history +0 −0. Commit.

### Task 12: Superseded paths go

**Status:** not started.

**Files:** `CellFormat`'s `kindBits` and the parsed-form fields, `RecordSpace::kind_bits`, the grammar's emitted kind bits in codegen (`packages/codegen/src/emitters`, the native crate templates), the node macros' parsed-layout attributes, the parsed-only readers left after Phase 4, and their glossary entries

- [ ] **Step 1:** A test that parsed and built record layouts agree word for word for every kind of every grammar (generated record-layout consistency).
- [ ] **Step 2:** Remove the superseded code. Regenerate.
- [ ] **Step 3:** CI's cargo test, the suite, the gate, and `sittir tool glossary-keys` — Expected: PASS, history +0 −0, the ratchet OK. Commit.

## Phase 6: validation and performance

### Task 13: Storage parity and goldens

**Status:** not started.

- [ ] **Step 1:** Rerun the census (`docs/superpowers/probes/2026-12-07-textref-census/run.sh`) on the branch head. Report written words, allocated memory and resident memory per corpus against master's census.
- [ ] **Step 2:** Confirm every golden updated in Phases 3 to 5 has its physical differences listed, and that logical parity holds on every fixture.

### Task 14: The integrated measurement

**Status:** not started.

- [ ] **Step 1:** On the paired runner, ARM64, against a prebuilt master reference, with alternating order and an A/A control: parse, deep read, view acquisition, first and repeated text, captured and linked text, render preparation, queries, structural edits, release and reclamation, and whole-arena memory. Report each row's absolute times, ratios and variability.
- [ ] **Step 2:** Report what the spec's § Measured at Phase 6 lists besides: native chunk residency, the chunk table's kind beside its base, link records under edit workloads, malformed python and rust, and the cost of interning a read's source.
- [ ] **Step 3:** Fix a material regression in the implementation and measure again. If the first-text row reads above the object storage's, the first ask keeps the slice. Arena storage is never slower than object storage.
- [ ] **Step 4:** Report to brainstorm with the table; the PR is unarmed.
