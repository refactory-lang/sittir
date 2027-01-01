# Paired benchmark runner: one runner over built trees, locally and in CI

**Status:** Approved by the user, 2026-12-04 (§ Decided). Written by smtree-brainstorm. The requirements are the user's (§ Requirements).

## Why

A question about one release check cost two ARM64 runs of about 3.5 hours each. Each run:

- checked out, installed and built every version (32 minutes on the arm runner);
- then timed five rotating rounds of the whole suite for about eight versions, one after another on one runner;
- spent most of that time on rows the candidates couldn't move.

Iterating on performance needs answers in minutes. They should come from builds that already exist, under a protocol that bounds noise by measuring it, not by repeating everything.

## Requirements (the user, 2026-12-04)

**Building and benchmarking are separate.**

- The runner consumes two or more already-built distributions. It never clones, installs, regenerates or rebuilds a tree.
- Locally it reads the development tree's own builds and a standing, prebuilt master reference.
- It reuses the normal development build, with incremental TypeScript and Rust. A TypeScript-only change needs no native rebuild.
- Reference builds are cached by commit, toolchain and build configuration.
- Compatibility and freshness are verified before measuring. A stale or incompatible build is refused, never silently rebuilt.
- Native local execution is the default. Docker is optional, for Linux-specific reproduction only.
- Uncommitted working-tree changes can be measured without experimental commits, branches or pushes. The source fingerprint is recorded with the results.
- The same runner runs in CI from the build store.

**The protocol.**

- Reduce repetition rather than overcoming environmental variability through exhaustive repetition.
- Default to three independent, interleaved A/B process pairs with calibrated, time-based measurement windows. More pairs are added only under a predefined sampling policy, when the first result is inconclusive.
- Forced-GC workloads are selectable separately.
- Process CPU time is recorded beside wall-clock time.
- Where supported, instructions retired and context switches are collected in separate diagnostic runs.
- System load, memory pressure and thermal conditions are monitored, and contaminated runs are flagged by predetermined criteria.
- A lightweight periodic A/A control establishes the machine's noise floor.
- Raw samples are kept. No measurement is discarded merely because it shows a regression.
- No builds or other benchmark workers run during timed measurement.
- CPU affinity and isolated cores are supported on Linux. Neither Docker nor a dedicated machine is required for ordinary local development.
- The first step is establishing whether native local measurements are stable enough.
- The goal is reliable, minute-scale feedback, not maximum statistical precision on every experiment.

**No Python harness.** The runner and its summary are TypeScript, run with plain `node` from built output.

## Constraints

- **The ARM64 reference.** Performance is developed and gated on ARM64 (.claude/peers.md).
  - Local Apple Silicon results are for iteration.
  - A landing gate is a CI ARM64 run of a pushed commit.
  - Every report names its CPU.
- **Like for like.** Every version in a run is built with the same profile, RUSTFLAGS, toolchain and build path, or the runner refuses. One harness, the runner's own tree, measures every version. A tree's own copy of the harness never measures it.
  - One exception: the `validation` kind times each version's own validators, because the validators ship with the version and their timing is what that kind asks about. Its ratios therefore move with a change to the validators as well as to the product. Its rows are labelled `version's own validator` in the summary and gate nothing, and the identity check on each bucket's result still holds.
- **Benchmarks run built output.** Workers run with plain `node` on `dist`, never through tsx, which forces `keepNames` and adds a `defineProperty` per generated function.
- **The output-identity gate stays.** A version whose renders or edits differ from the identity tree fails the run, and its timing tables are read only after each differing entry is explained.
- **One fact, one derivation.** The runner reuses the checks and fingerprints below and does not copy them (§ What exists).
- **A failed gate stops the work for review.** Nothing is reverted or discarded.

## What exists

| need | existing piece | gap |
|---|---|---|
| measure built trees by path | `scripts/ci/paired-refs/run.py` takes `name=<tree>[@storage]`. `semmetree tool bench-storage --baseline <tree>` compares the running tree with another built tree | two harnesses with two protocols |
| refuse stale TypeScript output | `packages/tools/src/built.ts::staleBuilds` (`tsrs --build --dry`), and `measureBuilt` | reads only the runner's own tree; needs a tree argument |
| refuse a stale or mismatched addon | `native-binary-freshness.ts::nativeBuildFreshness`: binary against native inputs, toolchain, build configuration (RUSTFLAGS among it), profile | none |
| one build path for every version | `scripts/ci/paired-refs/build-path.mjs check` over the stamps in `node_modules/.cache/semmetree/native-build` | none |
| source fingerprint, uncommitted changes included | `scripts/ci/arena-benchmark-report.mjs::capture`: content digests of tracked source, compiled output, addons and wasm, plus `workingTreeDiffSha256`. `verify` compares before and after | tracked files only; an untracked source file is missed |
| reference builds cached by commit, toolchain and configuration | `scripts/ci/paired-refs/build-store.mts`: addons labelled by platform, native fingerprint, toolchain and configuration; compiled packages by content hash. `benchmark-builds.yml` stores master's on every master push, on `ubuntu-24.04-arm` | no darwin bundles; a pull request's own builds aren't stored |
| idle gate | `scripts/ci/arena-benchmark-idle.mjs::waitForIdle` (at least 75% idle, no live Infigraph watcher on the tree) | none |
| peers kept off the measured cores (macOS) | `packages/tools/src/profile/hold-peers.ts::holdPeers`: other sessions' processes move to the efficiency cores through `taskpolicy`; a shared ledger; an `exclusive` hold that makes a second benchmark wait | macOS only, by design |
| CPU identity | `scripts/ci/arena-benchmark-cpu.mjs::cpu` | none |
| statistics | median of per-round ratios with a seeded bootstrap range, written twice in Python (`paired-refs/summarize.py`, `paired-refs/reference/summarize.py`); `median` again in `packages/tools/src/profile/storage-common.ts` | three copies |
| workers | `corpus-worker.mjs`, `built-worker.mjs`, `construction-worker.mjs`, `held-worker.mjs`, about 1,300 lines of Node | fixed counts (2 s warmup, 50 + 50 batches); CPU time not recorded |
| row selection | the row filter on the paired summary (the view PR) | none |

## Approaches

1. **One runner in `packages/tools`, grown from `bench-storage` (recommended).**
   - `semmetree tool paired-refs` owns versions, pairs, gates and the summary. The paired workers move beside `bench-storage`'s, and `bench-storage`'s and `bench`'s workloads become rows of the same runner.
   - It already has the built-code refusal, the peer hold and the TypeScript statistics.
   - Cost: every exported declaration gets a glossary entry, and the code carries no explanatory comments.
2. **Port in place under `scripts/ci/paired-refs`.** `run.py` and `summarize.py` become `.mjs`, with a local entry script beside them.
   - Less to move, and no glossary work.
   - It keeps two harnesses (paired-refs and bench-storage) with two protocols, so the fact "how we time a version" has two sources.
3. **Keep Python and add local wiring.** Refused by the requirements.

## Design

### Versions and where their builds come from

A **version** is a built tree plus a node storage (object unless named), as in `run.py`. A run names two or more versions and the comparisons between them. A **comparison** is `<other>/<base>`: the other version's ratios are taken against that base. By default each version is compared with the first; `--versus` names the comparisons instead, and every version must be in one.

- **A local tree** is a path. The runner reads it as it is, uncommitted changes included.
- **The local master reference** is a standing worktree, `scratchpad/wt-bench-master`, detached at a master commit and built in release.
  - An explicit subcommand updates it: check out, install, `pnpm build`, build the addons. It's the one place a build happens, and never during a run.
  - It is `git worktree lock`ed, because `infigraph worktree clean` takes any clean, unlocked tree contained in master, and this one would qualify.
  - Its cargo target stays inside it and is reused across updates, so an update is incremental.
- **A CI version** is restored from the build store (§ CI).

### The gate before measuring

For every version, in order, refusing with the first reason:

1. `staleBuilds(tree)`: no TypeScript project is older than its sources.
2. `nativeBuildFreshness(tree, grammar, profile)` for each grammar measured, with the profile the run names, else the profile the first version's addons were stamped with.
3. Every version's stamps agree on profile, toolchain, configuration and build path (`build-path.mjs check`).
4. `capture()` fingerprints each tree, untracked non-ignored files included. The fingerprint goes in the receipt.

After the last sample, `capture()` runs again. A tree whose fingerprint moved during the run fails the run.

### The protocol

- **A row** is one workload measured one way (corpus parse, a split built-text row, construction, a held-tree mode, …). Rows are named and selected by name or by named sets. The default set holds the timed rows without forced GC.
- **A worker kind** is the worker that measures a group of rows:

  | kind | workload | rows |
  |---|---|---|
  | `corpus` | the corpus pipeline: parse, query, render, edits | `parseMs`, `queryMs`, `renderMs`, `editMs`, … |
  | `built` | built-node text and its reads | `builtTextRereadMs`, `placedTextAgainMs`, … |
  | `construction`, `list` | built Rust construction cases; the long list | `construction:<step>`; `editMs` |
  | `render` | every parity render fixture's input, rendered by the version's engine | `fixtureRenderMs` |
  | `hydration` | each corpus entry parsed straight into arena records by the version's addon, its root rendered | `recordParseMs`, `recordRenderMs`, `recordPipelineMs` |
  | `memory`, `held-read`, `held-unread`, `held-dropped` | retained memory; trees held in each mode, from a GC-settled baseline | `heapUsedBytes`, `externalBytes`, `rssBytes`, heap and external apart so native memory reads apart from JS handles |
  | `rebuilt-flat`, `rebuilt-nested` | a parsed rust list rebuilt item by item, the previous root released at each step: 1,000 functions, 8,000 rebuilds; 1,000 functions of four, 2,000 rebuilds of an inner one | the memory rows, and `arenaChunkBytes` under arena storage |
  | `validation` | a pass of each validation bucket by the version's own validators (§ Constraints) | `validation:<phase>Ms` |
  | `library` | the resident set after loading one grammar, then every grammar; uncalibrated, in bytes | `oneGrammarRssBytes`, `allGrammarsRssBytes` |

  The `validation` and `library` kinds run only when named. The fingerprint table gives each grammar's host install, the bytes `npm pack` reports for what a consumer on this host installs, when the `library` kind runs. One library worker loads every grammar's addon into one process, which maps one engine, so before any worker the runner refuses a library run in which a tree's addons carry more than one engine stamp, naming each stamp and its grammars; and in CI a run of the `library` kind builds every addon of a tree in that tree's own job, restoring none.
- **Settled memory under repeated rebuilds** (the user, 2026-12-11): rows that rebuild a list item by item, flat and nested, in both storages, and report the arena's settled memory after forced collections, as the `memory` rows report theirs. They guard the rule that gives a run of 256 words or more a chunk of its own (record-deduplication plan, Task 15). No other row rebuilds a list item by item.
- **No row for reads with parse errors** (the user, 2026-12-11: "Drop the row"). From JavaScript a file cut in half is one ERROR root with nothing visible inside, so such a row times the same before and after a fix inside error records. Those costs are guarded by Rust tests at the read.
- **A pair** is one fresh process of a comparison's base and one of its other version, for one row, run back to back. The order alternates by pair, and the row order rotates by pair. A run takes its comparisons in turn, and each runs its own pairs under the sampling policy, so every ratio comes from adjacent processes. In CI the arena comparisons come first (the user, 2026-12-30: "flip it so arena runs first"), so a run cut off at its time limit still has them.
- **The window:**
  - A worker warms up for a fixed time, then runs a fixed number of batches.
  - The count is calibrated once per row on each comparison's base, at the start of the run, so the window lasts about W seconds. Both versions of a comparison then run that same count, so both do the same work and the identity hashes cover the same batches.
  - The calibrated count goes in the receipt.
  - Typescript's built workers run at least 18 batches, whatever W gives (the user, 2026-12-18: "Typescript built rows only"). In arena storage a collector pass that finalizes dead arena handles lands in every 6th batch of those rows, so a window of 5–7 batches puts its median on whether the pass fell inside; three collector cycles per window keep the pass in every sample. Measured over 18 pairs of master against itself in arena storage, an 18-batch window leaves the median-statistic noise at about 6% rms on `built.parsedTextAgainMs` and 10% on `built.nonAsciiParsedTextAgainMs` (p95 of 13.5% and 25%), the rest being slow stretches of one side's window that batch count does not remove; the minimum stays for the collector pass, and it carries no promise of a lower floor. The decision statistic stays the median, and no other grammar takes the minimum on this evidence.
- **A pair's ratio** is the other version's median batch time over the base's.
- **The sampling policy, fixed before any run:**
  - Start with three pairs per row.
  - **Conclusive:**
    - all pair ratios fall on the same side of the band [1/(1+δ), 1+δ] and outside it, which is a difference;
    - or all fall inside it, which is no difference larger than δ.
  - **Inconclusive:** two more pairs, up to nine in all. Then the row is decided by the median pair ratio and its seeded bootstrap range against the band. A range that straddles a band edge is reported inconclusive at δ, never resolved by more runs.
  - δ for a row is the larger of the row's declared δ and the machine's current noise floor for that row (below).
  - **A row is decided on every pair that ran for it** (the user, 2026-12-14: "Use every pair"). The rows of one worker share its pairs, so the worker runs on while any of its rows is undecided, and a row that looked decided at three is decided again on the pairs it ran since, by the final rule above. The ratios, median and range a row reports are all its pairs.
  - **A difference on a borrowed floor needs all nine pairs** (the same answer). A row judged by another grammar's floor (below) that would be called slower or larger before nine pairs stays undecided until nine. A row called equal or faster may still end at three.
- **The A/A control:**
  - Each comparison starts and ends with one A/A pair (its base against itself) for each worker kind the run plans, on that kind's first planned grammar.
  - Its ratios go in the run's receipts and in a noise-floor history kept per machine, under the tool's state directory locally and the run's artifact in CI.
  - The noise floor of a row kind is the 95th percentile of |log ratio| over that history's last N A/A pairs.
  - Only A/A pairs run under the same minimum batch count pool: each ratio and each receipt records the minimum of its kind and grammar (one where no minimum applies), and a ratio or receipt written before the minimum existed counts as one. A grammar's history under a different minimum is not borrowed from or discarded: it is another series. A row whose grammar has no history under its minimum borrows the control grammar's floor under that grammar's own minimum, as for any row without a floor, and a finished run is decided again under the minimums its receipts recorded.
  - A row's floor is its own grammar's where that grammar has one, otherwise the same row's floor on the grammar the run's A/A pairs measured. A row never goes without a floor: one with neither, as when the opening control is contaminated on a machine with no history, is inconclusive and asks for no more pairs.
  - After the closing A/A pair, each decided row is checked again against its band widened by that pair's clean ratios. A row the wider band no longer decides the same way is inconclusive, and the summary names the decision the closing control took away.
- **Forced GC:** rows whose worker forces collection (the corpus worker's matched window, the retained-memory worker, the held-tree modes, the validation buckets, the library's memory) form their own set. The default set leaves them out, and a run includes them by naming the set; the `validation` and `library` kinds still need naming.

### Contamination

These criteria are fixed in the tool, not chosen per run. A sample is **contaminated** when, at the start or end of its window:

- the machine is less than 75% idle (`waitForIdle`'s threshold);
- a build or test process outside the hold is running (cargo, rustc, tsrs, vitest, another benchmark worker);
- memory pressure is above normal (macOS `kern.memorystatus_vm_pressure_level`; Linux PSI `memory some avg10`);
- the thermal state isn't nominal. On macOS that is `pmset -g therm`'s reading. On Linux it is any of: a `thermal_throttle` counter rose across the window, a thermal zone is at or above its passive trip point, or a policy's `scaling_max_freq` moved from its reading at the run's start; the current frequency never counts. Where none of these is readable the state is unknown, which the receipt prints and which doesn't flag.

What happens to it:

- Each reading goes in the sample's receipt, contaminated or not.
- A contaminated pair is kept and flagged. It doesn't count toward the sampling policy and is replaced once.
- A row with more than one contaminated pair is reported contaminated.
- Nothing is dropped, for contamination or for its result.

**Isolation:**

- Locally on macOS, the runner takes `holdPeers({ exclusive: true })` for the whole run. Other sessions' work moves to the efficiency cores, and a second benchmark waits for this one to end.
- Whether a held peer still moves the numbers shows in the A/A pairs of real runs, not as an assumption.
- On Linux, `--cpus` pins workers with `sched_setaffinity` (or `taskset`), and isolated cores are used when the kernel has them. Neither is required.

### What is recorded

**Per process:**
- version, row, pair, order, calibrated count, start and end;
- wall time per batch;
- process CPU time (user and system, `process.resourceUsage()` around the window);
- idle percentage, load, memory pressure, thermal state, peers held, and the time waited for idle before the pair;
- fingerprint, CPU identity, node and V8 versions.

**Per row:** the pair ratios, the decision under the policy, δ and the noise floor used.

Raw samples and receipts are kept as files beside the summary.

**Diagnostic runs** are separate from timed ones and never mixed into their ratios:
- **Linux:** `perf stat` with instructions retired and context switches.
- **macOS:** context switches from `getrusage`. Instructions retired need root there, so they're reported as unsupported.

### CI

- **The benchmark job restores and measures.** It never builds.
- **Master's bundles** come from `benchmark-builds.yml`, as today.
- **A pull request's ARM64 build** stores its compiled packages and addons under the store's labels, from its paired-refs run's tree jobs. `benchmark-builds.yml` on a pull request that changes the store's scripts builds the pull request's head commit, never the merge commit, in a job with no token that can write, and stores nothing.
  - Not checked: whether `ci.yml`'s release addons share the benchmark's build path. If they don't, `ci.yml`'s build takes the benchmark's flags, so one build serves CI and the benchmark.
- **A candidate** whose native fingerprint equals feature's restores feature's addon, so only its compiled packages differ.
- **Trust:**
  - only master pushes write master's bundles;
  - any other run writes under `ref-<head>-<tree>-`: its head, and the tree whose job built the bundle. A tree restores from its own scope first, then feature's and the merge base's, never another candidate's, then master's. A scope is named by its tree, so no candidate's name is another tree's, feature's, base's and master's included, followed by a hyphen;
  - a bundle a pull request wrote serves only runs of that pull request;
  - a restored addon passes `nativeBuildFreshness` like any other;
  - no job that installs or runs a tree's code holds a token that can write. Each tree's job packs its bundles into an artifact the workflow names for that tree, and a store job that runs no tree's code takes each tree's bundles from the artifact its workflow names for it, never from what an artifact holds, and uploads them, refusing the whole lot if any bundle lies outside its tree's scope. A job that builds several trees, as the probe does, stores nothing when a candidate is among them. This protects against the measured candidates; a dispatched branch's own workflow file stays trusted by whoever dispatches it.
- **Protocol:** the same as locally: three pairs, the sampling policy, and an A/A pair at each end of the job. A CI host changes from job to job, so the in-job A/A floor says whether this host was quiet.
- **Not checked:** whether a restored tree still needs `pnpm install`, or whether the compiled-packages bundle can carry what the workers load.

### Leaving Python

| script | fate |
|---|---|
| `paired-refs/run.py`, `paired-refs/summarize.py` | replaced by the runner and its summary |
| `paired-refs/probes/run-phase-time.py` | a row selection of the runner (one phase, no profiler) |
| `paired-refs/probes/run-profile.py` | two diagnostics of the runner, after the pairs: `--cpu-profile`, each worker once more with the CPU profiler on over its timed window, and `--trajectory`, each worker once more, reading the memory, the native trees still live and the collections by kind after each batch; `corpus-worker.mjs`, which only it ran, goes with it |
| `paired-refs/probes/run-parse-profile.py` | the runner's `--cpu-profile`, which profiles each worker's timed window alone, as its probe did, with the rows `parseMs renderMs` for its times; `parse-profile.mjs` goes with it |
| `paired-refs/probes/run-phase-profile.py`, `run-phase-flat.py` | diagnostic modes of the runner |
| `paired-refs/probes/run-probe.py` | its worker, `native-calls.mjs`, is the runner's `--calls` diagnostic: native calls by phase and collections by kind, in three edit modes, after the pairs |
| `paired-refs/probes/run-waiting.py` | retired from CI; its worker is kept as a record with the engine dylib migration's probes, since the live-tree table it measured against is gone |
| `paired-refs/probes/phase_trees.py` | goes with the last of the phase scripts it serves; its lookup of a tree's unstripped addon moves into the runner's profiling diagnostics |
| `paired-refs/reference/summarize.py` | `reference-summary.ts` in the tools package, on the shared statistics module, which the reference workflow runs once it has built the packages |
| `paired-refs/reference/run.py`, `profile.py`, `fetch-corpora.py` | the oxc reference harness's runs, ported beside the phase scripts' diagnostic modes; `profile.py`'s folding of sampled stacks by phase is theirs |

One statistics module serves the paired summary and the reference summary.

### Leaving `bench` and `bench-storage`

| workload | home |
|---|---|
| `bench`, coordinate: every corpus root read and rendered as read | the `corpus` kind's `renderMs` |
| `bench`, node: the parity render fixtures | the `render` kind, `fixtureRenderMs` |
| `bench-storage`, native workflow: parse into records, render, pipeline | the `hydration` kind |
| `bench-storage`, native workflow's retained memory | the `held-unread` kind in arena storage, which parses through `engine.parse` and so holds each tree's JS handle as a user does, where the native workflow called the addon's `parseRecords` bare |
| `bench-storage --validation`: memory left after the validators finish | dropped: `--trajectory` on the `validation` kind reads memory after every batch, so a leak shows as growth, and every worker's peak RSS is in the summary |
| `bench-storage --validation`: the three validation buckets by phase | the `validation` kind, `validation:<phase>Ms` |
| `bench-storage --baseline`: the library's resident set and each grammar's host install | the `library` kind and the fingerprint table's host install column |
| `benchmark-corpus.yml`, `benchmark-build.yml`, `benchmark-native.yml` | the paired-refs workflow, whose build jobs and build store replace the build and addon workflows |

## Order

1. **The runner's core:** versions, the gate, the pair protocol, the A/A control and the receipts, for the corpus and built rows. There is no study stop (§ Decided).
2. **Local A/B:** the master reference subcommand, every paired row, the sampling policy, the summary.
3. **CI:** the pull request's stored builds, the benchmark job switched to the runner, `run.py` and `summarize.py` deleted.
4. **The rest of Python, and `bench-storage`'s and `bench`'s workloads as rows.**

## Decided (the user, 2026-12-04)

1. **The protocol's numbers:** W = 2 s windows, δ = 2% declared for every row, three pairs to start, nine at most, and an A/A pair at each end of a run. A different δ for a row comes back to the user.
2. **Placement:** one runner, `semmetree tool paired-refs` in `packages/tools`, grown from `bench-storage` (approach 1). The master reference is `scratchpad/wt-bench-master`, locked.
3. **No stability study** (the user, later the same day: "no need to overthink no study just implement"). The runner is implemented through local A/B, the CI switch and the rest of Python without a study stop. The A/A control stays in every run, and its pairs build the noise-floor history that widens δ. That replaces § Order's first stage.

## Decided (the user, 2026-12-10)

- **Memory by class, with ceilings** ("Memory by class + ceilings", from an arena audit). The arena reports its bytes by class of chunk: read records, built records, sources and text entries, trivia and count tables. It keeps one counter per class, added to when a chunk opens and taken from when one is freed, with nothing per record. The memory rows report each class, and each row carries a memory ceiling per class. Then a retention problem, such as one kept string holding its whole source, shows as a class rising past its ceiling rather than as drift in external memory.
- **The ceilings' form** (the user, 2026-12-28: "Absolute, at the measured bytes"; it replaces the 2026-12-10 form of k × the corpus's source bytes + 64 KiB per class). The held rows (held-read, held-unread, held-dropped) have a ceiling per grammar, in bytes, on each figure the engine reports about its arena: the bytes of its chunks, and of them the bytes of their count tables. Each is the measured figure exactly and only comes down, and an arena worker that reports no figure fails the run. The run holds the versions under test to them, which `--ceilings` names: a reference tree built before a ceiling came down is over it. The corpora are 0.7 to 15 KB of source, so one chunk's allowance held every count table without any multiple, and the engine reports no bytes by class. Ceilings by class follow once it does. The held rows keep their engine, so a dropped tree's read records stay until parsed release lands.
- **The rebuilt rows' ceilings** (the user, 2026-12-11). The rows that rebuild a list item by item have no corpus, so each one's ceiling on arena chunk bytes is an absolute amount: set from the first measurement with the long-run rule on `master` (about 1 MiB flat and 1.5 MiB nested), rounded up, and only coming down. A row over its ceiling fails, as a held row does. First measurement on a master build at 3e97eedbb: 1,031,132 bytes flat and 1,568,182 nested, identical in all six workers of each; the ceilings are those rounded up to the next 64 KiB, 1,048,576 and 1,572,864. The ceiling catches a rise that a comparison misses when its base rose too. *Since an edited list keeps its parsed bytes and records the changed ranges (2026-12-27), these rows write no superseded long run: with the long-run rule switched off they read the same. What they show is memory that outlives the released roots.* *Each is now the measured figure exactly (2026-12-30): 253,923 bytes flat and 147,409 nested, identical in every arena worker, and a row below its ceiling says to lower it.*

## Left to the builder

- How the calibration picks the count (one timed probe batch, or a short doubling search).
- How the noise-floor history is stored and how long it's kept.
- The subcommand and flag names beyond the command itself.
- The receipt and summary file layout, kept close to today's so earlier runs stay comparable where the protocol allows.
