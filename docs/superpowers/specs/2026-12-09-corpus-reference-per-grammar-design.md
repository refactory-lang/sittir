# Corpus reference runs for every grammar

**Status:** built and merged on 2026-12-10: `benchmark-corpus-reference.yml`, started from `benchmarks.yml`, measures all eight grammars, one project each. Approved by the user, 2026-12-09 ("Approve"). The approach and the projects are the user's picks the same day ("A: generalize next.js", "Use these"). Written by smtree-brainstorm. The plan is `docs/archive/superpowers/plans/2026-12-09-corpus-reference-per-grammar.md`.

## Why

The next.js run tells us three things about typescript on real code: fidelity, performance and RSS. Every grammar should report the same (the user, 2026-12-09: "grammar the same things the next.js runs tell us with typescript, fidelity, performance, rss"). So each grammar gets one real project, pinned, run through the measurements typescript's run makes today.

## Before

- One workflow, `benchmark-oxc-reference.yml`, measured typescript only, on two pinned projects, matter.js and next.js (`scripts/ci/paired-refs/reference/corpora.json`).
- `fetch-corpora.py` fetches each pin shallowly and keeps its `.ts`, `.mts` and `.cts` files, and `corpus.mjs` reads them back with each file's sha256 checked.
- `admit.mjs` admits a file when semmetree's typescript parse reports no `ERROR` or `MISSING` region and oxfmt formats it without error.
- `run.py` runs rounds of fresh processes, the tools in a rotating order:
  - semmetree in object and in arena storage, over the phases of `corpus-batch.mjs`: parse, render, same-value edits, `$query`, a whole-tree read and leaf text reads;
  - the arena's native whole read alone (deep-read);
  - oxfmt and oxlint;
  - the walk probe (`ts-walk`): tree-sitter's parse, a cursor walk and the tree's drop, built on semmetree's typescript parser, with a memory mode as well.
- Each semmetree process reports `rendersDifferingFromSource`, and asserts that every batch's render and edit hashes equal the first's. Every process records its peak RSS.
- `reference-summary` writes per-CPU medians over the three copies.

```mermaid
flowchart LR
  pin["corpora.json pin"] --> fetch["fetch-corpora.mts"]
  fetch --> admit["admit.mjs"]
  fetch -.->|"typescript's corpus"| derive["regex literals"]
  derive --> admit
  admit --> run["run.mts: object, arena, deep-read, walk"]
  run --> summary["reference-summary"]
```

## Goals

- Each of the eight grammars has one pinned project corpus, and a run that reports:
  - **fidelity:** the files its parser accepts (no `ERROR` or `MISSING` region), out of all the corpus holds, in files and in bytes; and the accepted files whose read and render is not byte-identical to the source;
  - **performance:** every corpus phase in object and in arena storage, the deep read, and the walk probe on the grammar's own parser as the floor;
  - **RSS:** each process's peak, and the walk probe's memory mode.
- Typescript's run keeps oxfmt and oxlint, as it has them today.

## Non-goals

- No formatter references for the other languages (rustfmt, ruff, gofmt, google-java-format, csharpier). A grammar can gain one later.
- No gate: the runs report. A render that differs from its source is a fidelity figure, not a failure; today's summary failed on one. A difference between storages, rounds or copies, or a deep-read or walk node-count mismatch, still fails the run.
- The paired A/B runner's small corpora (`corpus-<grammar>.json`) do not change.

## Anti-goals

- A corpus is never checked in, and nothing a fetched project contains runs.
- Nothing is measured while a build or another worker runs on the same machine.

## The corpora

| grammar | project | pin | license | files kept |
|---|---|---|---|---|
| typescript | vercel/next.js | v16.4.5, `4e5335a00314be7fbb2aace5e9be56a88e64e5a8` | MIT | `.ts`, `.mts`, `.cts` |
| rust | tokio-rs/tokio | tokio-1.54.1, `b53b2001ed2ccfd9b87e32a0c6da1a1eebdc80b8` | MIT | `.rs` |
| python | django/django | 6.1.4, `839abf0081a919cce3b73c11830df1a3482f2443` | BSD-3-Clause | `.py` |
| go | prometheus/prometheus | v3.16.0, `e2e28adeee2c5883d000fc82aca6008cfbf7e96d` | Apache-2.0 | `.go` |
| java | google/guava | v33.8.0, `309d377f8178f54af3e2cf893c3c4d2014e537c5` | Apache-2.0 | `.java` |
| csharp | dotnet/aspnetcore | v11.0.1, `eaa350d1b3433cb72cdc1c80529274914e73374e` | MIT | `.cs` |
| scm | nvim-treesitter/nvim-treesitter | v0.10.0, `42fc28ba918343ebfd5565147a42a26580579482` | Apache-2.0 | `.scm` |
| regex | the regex literals of typescript's corpus | next.js's pin | MIT | one file per literal's pattern |

- matter.js leaves `corpora.json`, so typescript's numbers from here on cover next.js alone.
- Each pin names its grammar and its file extensions. `fetch-corpora.mts` keeps the files with those extensions and writes the manifest it writes today: path, bytes and sha256 for each file, with the license file it finds at the pin. The licenses above are as each project states them (not checked at these pins).
- **A size cap.** A corpus over 25 MB keeps every k-th file in path order, k the least that brings it under 25 MB, so the subset spans the whole project. The fetch applies it and the manifest records k. Next.js (23.9 MB) is under the cap; aspnetcore will not be (not measured).
- **The regex corpus is derived, not fetched.** After typescript's corpus is fetched, semmetree's typescript engine parses each of its files. It writes the pattern of every regex literal as a file of its own, in file order, under the same manifest format. A literal whose pattern the parse does not yield whole is left out.

## Admission

- For every grammar, a file is admitted when semmetree's parse reports no `ERROR` or `MISSING` region (`$errors` is empty).
- Typescript also requires oxfmt to format the file without error, as today, so its numbers stay comparable with the runs before.
- The admitted manifest keeps the refused files, with each parser's error count. Their share is the first fidelity number.

## The run

- The workflow runs one job per grammar and copy, 8 × 3 = 24 jobs. A `grammars` input names a subset, and the default is all eight.
- Each job builds only its grammar's package and addon. `build-trees.sh` builds the stable grammars' addons today, so go's, java's and csharp's are built by name. The regex job also builds typescript's, which derives its corpus.
- Each job fetches only its own corpus; the regex job fetches typescript's to derive from.
- **The scripts are TypeScript** (the user, 2026-12-10: "Can you implement these in ts, not Python please"). `fetch-corpora.mts`, its test and `run.mts` replace `fetch-corpora.py`, its unittest and `run.py`. `profile.py`, which this work doesn't change, stays as it is.
- `run.mts` takes the grammar. Its tools are object, arena, deep-read and walk, plus oxfmt and oxlint for typescript.
- `reference-worker.mjs`, `admit.mjs` and `corpus.mjs` load `packages/<grammar>` (its dist and its native addon) where they load typescript's today.
- **The walk probe builds any grammar's parser.** Its build script takes the grammar's name and `.smtree/src`, and a generated shim gives the binary one entry point for the parser's language function, so the binary's code is the same for every grammar. `ts-walk` becomes `walk`.
- **Checked:**
  - The deep read calls the same addon functions on every grammar (`parseRecords`, `arenaMemory`, `backerParity`, `externalBuffers`). All eight grammars' addons declare them, because all eight come from one `semmetree_core::napi_engine!`. Go's, java's and csharp's are read from their typings, not run.
  - The reference run passes `corpusBatch` no non-ASCII sources, so its non-ASCII text phases time an empty loop in every grammar, typescript included, and the summary leaves them out. A corpus's own non-ASCII files are read inside the text read. `nonAsciiSources` and its synthetic sources belong to the paired runner.
- The summary job writes one section per grammar, per CPU over the copies that finished:
  - fidelity: accepted, refused, and renders that differ;
  - phase medians in object and arena storage;
  - the deep read and the walk;
  - RSS.

## Local runs

The scripts run the same way on a developer machine, over built trees. The corpora are fetched with `fetch-corpora.mts` into the session's scratchpad, never into a watched tree, and deleted once the measurement is reported.

## Calls made here, for review

- The 25 MB cap, with every k-th file in path order. Next.js is about that size, so each grammar's job takes about what typescript's next.js pass takes now.
- One job per grammar and copy, with a `grammars` input to run fewer.
- Typescript keeps oxfmt's admission condition, so its history stays comparable.

## Left to the builder

- The summary's layout, keeping today's typescript rows.
- The names of new files and inputs: `walk` for the probe, and the workflow named for what it now measures.
- Whether each grammar's job also uploads its built bundles to the benchmark store, as typescript's does.
