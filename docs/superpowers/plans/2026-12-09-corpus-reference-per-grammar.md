# Corpus reference per grammar — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** every grammar's pinned project corpus runs through the next.js run's measures (fidelity, performance against a walk of its own parser, and RSS), one CI job per grammar and copy.

**Architecture:** the existing reference scripts (`scripts/ci/paired-refs/reference/`) take a grammar where they assume typescript. Pins name their grammar and file filter, the fetch caps a corpus at 25 MB by stride, and regex derives its corpus from typescript's. The walk probe builds any grammar's parser, the summary groups by grammar, and the workflow becomes a grammar × copy matrix.

**Tech stack:** Node ESM scripts with `node:test` (the fetch and the run in TypeScript, which Node runs by stripping the types; the user's choice over Python, 2026-12-09), TypeScript in `packages/tools` with vitest, a Rust binary (the walk probe) with `cc`, and GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-09-corpus-reference-per-grammar-design.md` (approved by the user, 2026-12-09).

**Status:** branch `tools/corpus-per-grammar`; Tasks 1–8 done, PR open. go has no section: its arena query fails (Task 8).

**Executor:** sittir-tooling. **Reviewer:** sittir-brainstorm. All tasks are one PR, gated once on its final head. The merge needs the user's word.

## Global Constraints

- The pins are exactly the spec's table. matter.js leaves `corpora.json`.
- A corpus is never checked in, and nothing a fetched project contains is checked out, installed, built or run. The fetch reads blobs from a bare repository, as today.
- The cap is 25,000,000 bytes. Path order is the byte order of git's paths, as `entries.sort()` gives today.
- Typescript admits a file only when sittir's parse has no `ERROR` or `MISSING` region and oxfmt formats it without error. Every other grammar admits on sittir's parse alone.
- Tests for `scripts/ci/**` are `node:test` files, added to `ci.yml`'s "Benchmark reporting tests" step; they run before any build, so they need no built tree. `packages/tools` tests run in vitest.
- No explanatory comments in `packages/tools/src` (a script's usage header in `scripts/ci` stays, as the existing ones have). A new export in `packages/tools/src` gets its glossary entry in the same commit (`mcp__infigraph__doc_entry`).
- No new jargon: corpus, pin, admit, walk probe, phase, object and arena storage, deep read.
- This is tooling, so the proof is running the scripts, not validation rows (coding standards, rule 5's second paragraph).
- No stash, amend, rebase, revert or force-push; commit by pathspec; check in one call, then commit in another.

## Review Focus

1. **A file that is not UTF-8** (a Latin-1 test file, a binary fixture under a source extension). The worker reads sources as UTF-8, so a corrupted read would count as a render that differs. The fetch leaves such a file out and records it as skipped. Task 2 tests it.
2. **Two paths that differ only in case** (possible in aspnetcore and guava). On macOS's case-insensitive disk the second write would overwrite the first. The fetch keeps the first in path order and records the other as skipped. Task 2 tests it.
3. **A grammar whose parser refuses most of its corpus.** The summary shows the accepted share first and never divides by zero admitted files. Task 6 tests it.
4. **A grammar whose addon lacks a deep-read function.** The run must not crash on it; Task 1 finds this before code, and a gap stops the task.
5. **A regex literal the regex grammar refuses** (a `v`-flag class, say) is refused at admission, not lost at derivation. Task 4 derives every literal the typescript parse yields whole.

---

### Task 1: The census before code

**Files:** none changed. The report goes to sittir-brainstorm.

- [x] **Step 1:** For each of the eight grammars, read whether its addon (`packages/<grammar>/native`, typed by its `index.d.ts`) exports `parseRecords`, `arenaMemory` and `backerParity`, the three functions the deep read calls.
  - **Expected:** a table of grammar × function. A missing function stops the task: report it, and brainstorm decides whether that grammar's run leaves out the deep read.
- [x] **Step 2:** Read which sources `corpus-batch.mjs`'s non-ASCII text phases (`nonAsciiTextReadMs`, `nonAsciiTextRereadMs`) read for each grammar.
  - **Expected:** a table. A grammar with none has those phases report nothing; confirm that is what happens, not a failure.

### Task 2: Pins, filters and the size cap

**Files:**
- Modify: `scripts/ci/paired-refs/reference/corpora.json`, `scripts/ci/paired-refs/reference/fetch-corpora.mts`
- Create: `scripts/ci/paired-refs/reference/fetch-corpora.test.mts`
- Modify: `.github/workflows/ci.yml` (the `node --test` list)

**Interfaces:**
- A pin is `{ name, url, commit, tag, license, grammar, extensions, exclude }`. `exclude` holds path suffixes; typescript's is `[".d.ts", ".d.mts", ".d.cts"]`, which keeps today's rule. The derived regex corpus is `{ name: "next.js-regex", grammar: "regex", derivedFrom: "next.js" }`, and the fetch skips it.
- `fetch-corpora.mts` gains, run only when it is the entry script:
  - `kept(path: str, extensions: list[str], exclude: list[str]) -> bool` (today's `admitted`, generalized);
  - `stride(sizes: list[int], cap: int) -> int`: the least k ≥ 1 such that the bytes of the entries at indices 0, k, 2k, … are at most `cap`.
- The manifest gains `stride` (1 when uncapped), `skipped: [{ path, reason }]` and `licenseFile`: the first of `LICENSE`, `LICENSE.md`, `LICENSE.txt` and `COPYING` at the pin's root, matched ignoring case (next.js's is `license.md`), or `null`.

- [x] **Step 1: The failing tests.**
  - `kept('src/a.rs', ['.rs'], [])` is true; `kept('node_modules/x/a.rs', ['.rs'], [])`, `kept('../a.rs', …)`, `kept('/a.rs', …)` and `kept('a.d.ts', ['.ts'], ['.d.ts'])` are false.
  - `stride([10, 10, 10, 10], 25) == 2`, `stride([10, 10], 25) == 1`, `stride([30], 25) == 1`. A single file over the cap is kept: the cap never empties a corpus.
  - Writing two entries `A/x.cs` and `a/x.cs` keeps `A/x.cs` and skips `a/x.cs`, with reason `case collision with A/x.cs`.
  - A blob `b'\xff\xfe'` under a kept path is skipped with reason `not UTF-8`.
- [x] **Step 2:** Run `node --test scripts/ci/paired-refs/reference/fetch-corpora.test.mts`. Expected: the tests fail.
- [x] **Step 3: Implement.** Sizes come from `git ls-tree -r -l -z`, so only the sampled blobs are read with `cat-file --batch`. Write the six new pins from the spec's table and remove matter.js.
- [x] **Step 4:** Run the tests again. Expected: they pass.
- [x] **Step 5: Fetch every pin** into the session scratchpad: `node scripts/ci/paired-refs/reference/fetch-corpora.mts <scratchpad>/corpora`.
  - **Expected:** one line per corpus giving files, MiB and stride. Next.js's stride is 1; aspnetcore's is above 1.
  - Report the table to brainstorm, then delete the corpora.
- [x] **Step 6:** Commit.

### Task 3: Admission, loading and the worker per grammar

**Files:**
- Modify: `scripts/ci/paired-refs/reference/corpus.mjs`, `admit.mjs`, `reference-worker.mjs`
- Create: `scripts/ci/paired-refs/reference/admit.test.mjs`

**Interfaces:**
- `loadSittir(tree, grammar, nodeStorage)` and `loadNative(tree, grammar)` resolve `packages/<grammar>` (its `dist/index.js` and its `native/index.cjs`).
- `admit.mjs` reads each manifest's `grammar`. It exports the pure function `admits(grammar: string, counts: { sittirErrors: number, oxfmtErrors?: number }) -> boolean`, which needs `oxfmtErrors === 0` only for typescript. Refused files carry their counts, as today.
- `reference-worker.mjs` takes the grammar from the admitted manifest and refuses the `oxfmt` tool for any other grammar.

- [x] **Step 1: The failing test** (`admit.test.mjs`):
  - `admits('typescript', { sittirErrors: 0, oxfmtErrors: 1 })` is false, and `admits('typescript', { sittirErrors: 0, oxfmtErrors: 0 })` is true;
  - `admits('rust', { sittirErrors: 0 })` is true, and `admits('rust', { sittirErrors: 2 })` is false.
- [x] **Step 2:** Run `node --test scripts/ci/paired-refs/reference/admit.test.mjs`. Expected: it fails.
- [x] **Step 3:** Implement, and add the test to `ci.yml`'s list.
- [x] **Step 4:** The test passes.
  - Then, on a built tree with every grammar's addon (`pnpm run build:native` builds the stable five; build go, java and csharp by name, as Task 7's `GRAMMARS` does), run `admit.mjs` over the fetched corpora.
  - **Expected:** one line per corpus giving files admitted of files fetched and refused counts. Report it to brainstorm.
- [x] **Step 5:** Commit.

### Task 4: The regex corpus

**Files:**
- Create: `scripts/ci/paired-refs/reference/derive-regex-corpus.mjs`, `scripts/ci/paired-refs/reference/derive-regex-corpus.test.mjs`

**Interfaces:**
- `node derive-regex-corpus.mjs <tree> <corpora-dir>` reads `next.js.json` and its files (`loadCorpus`). It parses each file with the typescript engine in object storage (`loadSittir(tree, 'typescript', 'object')`, from Task 3), and takes the `$text` of every `regex_pattern` node (the `pattern` of a `regex`), in file order and then tree order.
- It writes the files through the exported pure function `regexCorpus(next: { name, commit }, patterns: Array<{ path: string, texts: string[] }>) -> { manifest, files: Array<{ path, text }> }`. The n-th pattern of `<path>` is at `<path>/<n>.regex`, counting from 0. The manifest is `{ name: 'next.js-regex', grammar: 'regex', url, commit, license, derivedFrom: { name, commit }, rule, files: [{ path, bytes, sha256 }] }`; `url`, `commit` and `license` are the source corpus's, since the run and the summary read them from every manifest.

- [x] **Step 1: The failing test.** `regexCorpus({ name: 'next.js', commit: 'c' }, [{ path: 'a.ts', texts: ['a+b', '[x-z]{2}'] }, { path: 'b.ts', texts: [] }])` gives:
  - `a.ts/0.regex` with `a+b` and `a.ts/1.regex` with `[x-z]{2}`, each file's sha256 of its UTF-8 bytes;
  - nothing for `b.ts`;
  - `derivedFrom` set to `{ name: 'next.js', commit: 'c' }`.
- [x] **Step 2:** Run `node --test scripts/ci/paired-refs/reference/derive-regex-corpus.test.mjs`. Expected: it fails.
- [x] **Step 3:** Implement, and add the test to `ci.yml`'s `node --test` list.
- [x] **Step 4:** The test passes. Then run the script on the fetched next.js corpus. Expected: a count of patterns and bytes, reported to brainstorm.
- [x] **Step 5:** Commit.

### Task 5: The walk probe for every grammar

**Files:**
- Move: `scripts/ci/paired-refs/reference/ts-walk/` to `scripts/ci/paired-refs/reference/walk/` (`git mv`)
- Modify: `walk/build.rs`, `walk/src/main.rs`, `walk/Cargo.toml` (the package name `walk`)

**Interfaces:**
- `build.rs` reads `SITTIR_GRAMMAR` and `SITTIR_SRC`, which replace `SITTIR_TS_SRC`. Into `OUT_DIR` it writes a C shim that defines `const void *sittir_walk_language(void) { return tree_sitter_<name>(); }`, compiled with the parser and its scanner; `<name>` is `grammar.json`'s, which for csharp is `c_sharp`.
- `main.rs` declares `fn sittir_walk_language() -> *const ()` in place of `tree_sitter_typescript`, and writes `grammar` (from the `SITTIR_GRAMMAR` value baked in at build time, `env!`) into each JSON it writes.

- [x] **Step 1:** Build the probe for typescript and for rust. Run `walk timing` over three files of each fetched corpus with 2 passes.
  - **Expected:** `files == 3`, the same checksum in both passes, and `grammar` matching.
  - Run `walk memory` once on each. **Expected:** it reports tree bytes.
- [x] **Step 2:** Commit.

### Task 6: `run.mts` and the summary per grammar

**Files:**
- Modify: `scripts/ci/paired-refs/reference/run.mts`, `packages/tools/src/profile/reference-summary.ts`, `packages/tools/tests/reference-summary.test.ts`
- Glossary: the changed and new exports of `reference-summary.ts`, in `docs/glossary/`

**Interfaces:**
- `run.mts <out> <tree> <corpora> <grammar> [<batches>] [<rounds>]`:
  - Its tools are `object`, `arena`, `deep-read` and `walk`, plus `oxfmt` and `oxlint` when the grammar is typescript.
  - It runs only the admitted corpora of that grammar.
  - `WALK` names the built probe, replacing `TS_WALK`.
- `ReferenceRow` gains `grammar` and `fidelity: { fetched: number, admitted: number, refused: number, admittedBytes: number, rendersDiffering: number }`, read from each corpus's admitted manifest and the sittir results.
- `referenceMarkdown` writes one section per grammar: fidelity first, then the phases, the deep read, the walk and RSS. Its labels say "walk", not "ts". Query, text read and text reread are shown in milliseconds, apart from the MB/s rows. A render that differs from its source is reported as fidelity and no longer fails the summary.

- [x] **Step 1: The failing tests** (`reference-summary.test.ts`), over a fixture of two grammars' result directories:
  - typescript, with oxfmt and oxlint results;
  - rust, with none, and with an admitted manifest of 4 fetched files, 1 admitted.

  **Expected:**
  - two sections, typescript's with its oxfmt and oxlint rows and rust's without;
  - rust's fidelity reads 1 of 4 admitted (25%);
  - a grammar with 0 admitted files gets a fidelity line and no phase table, with no `NaN` or `Infinity` anywhere in the output.
- [x] **Step 2:** Run `pnpm exec vitest run packages/tools/tests/reference-summary.test.ts`. Expected: the new tests fail.
- [x] **Step 3:** Implement, and write the glossary entries.
- [x] **Step 4:** The tests pass. Then run `run.mts` locally for rust with 2 batches and 1 round, and summarize.
  - **Expected:** a rust section with every measure filled in.
- [x] **Step 5:** Commit.

### Task 7: Building by grammar, and the workflow

**Files:**
- Modify: `scripts/ci/paired-refs/build-trees.sh`
- Move: `.github/workflows/benchmark-oxc-reference.yml` to `.github/workflows/benchmark-corpus-reference.yml` (`git mv`)
- Modify: `.github/workflows/benchmarks.yml`, `.github/workflows/ci.yml`

**Interfaces:**
- `build-trees.sh` builds the addons named by `GRAMMARS` (space-separated). With `GRAMMARS` unset it builds the stable set, as today.
- `benchmark-corpus-reference.yml` takes `runner`, `sittir-ref`, `profile` and `grammars`. `grammars` is a space-separated list, defaulting to all eight.
- Its `measure` job is a matrix of grammar × copy (1–3). Each job:
  - builds its grammar's addon; the regex job builds typescript's as well;
  - fetches its pin; regex fetches next.js and then derives its corpus;
  - admits its corpus;
  - builds `walk` with `SITTIR_GRAMMAR` and that grammar's `.sittir/src`;
  - runs `run.mts` for its grammar;
  - checks that the tree did not change;
  - summarizes its copy.

  The `summarize` job writes every grammar's section from every finished copy. The store job keeps typescript's bundle upload. Whether other grammars upload theirs is the executor's call; report it.
- `benchmarks.yml`'s `oxc-reference` option becomes `corpus-reference`, which passes `grammars`. That input is shared with the probes, so its default is empty and each reads empty its own way: the probes as `python regex typescript`, the corpus reference as every grammar `corpora.json` pins (a `plan` job reads them there).
- `fetch-corpora.mts` and `admit.mjs` take an optional grammar, so a job fetches and admits its own corpus alone.
- Typescript's job alone packs and stores its bundles.

- [x] **Step 1:** If `actionlint` is installed, run it on the changed workflows. Expected: no errors. (Not installed; the workflows were parsed as YAML only.)
- [x] **Step 2:** Commit, push the branch, and dispatch `benchmarks.yml` with `benchmark: corpus-reference` and `grammars: rust`.
  - **Expected:** three rust jobs, each finishing with a summary section, and a `summarize` job with rust's section.
  - Report the run's URL and its summary to brainstorm. Hand CI watching to sittir-maint.

### Task 8: The first full run

- [x] **Step 1:** Dispatch with every grammar. Run 48454902146 gave seven sections, not eight: all three go copies stop in the arena process, where `$query().$descendants` throws "the walk found node N, which its records do not name" on a parenthesized import (`package p\n\nimport (\n\t"x"\n)\n`). On the prometheus corpus arena storage fails on 723 of 747 files and object storage on none. The engine defect is fixed outside this plan, and go's section comes from a run with `grammars: go` after that.
  - **Expected:** 24 measure jobs and a summary with eight sections.
  - Report to brainstorm, which takes the eight grammars' fidelity, performance and RSS to the user:
    - each section's fidelity line;
    - the object and arena whole-read medians against the walk;
    - peak RSS.
- [x] **Step 2:** Open the PR, with `Owner: <executor>` on the first line. The body holds the API rows (none for the packages' public surface; the tools' changed exports are listed), the census, the fetch table and the run's summary. Tick each task here and its Status line.
