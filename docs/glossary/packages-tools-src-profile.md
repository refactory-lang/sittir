# `packages/tools/src/profile` — Function Glossary

### `packages/tools/src/profile/trivia-timing.ts::run`

`sittir tool trivia-timing`: parses one file deep with the grammar's engine, then times reading every node's leading trivia, best of `rounds`. Each read asks the native engine for the node's line gaps once, addressing a deep read's node by its tree, span and stamped kind, so the time is dominated by finding that node again (`node_at_span`). Per-node cost that grows with the file means the lookup scales with the file's width rather than its depth. Prints one line, or the timing as JSON.

### `packages/tools/src/profile/trivia-timing.ts::measureTriviaTiming`

The measurement `run` prints: the file's size in bytes, the number of nodes read, the best round's time and the time per node. The walk and the parse sit outside the timed loop, so only the trivia reads are measured.

### `packages/tools/src/profile/trivia-timing.ts::TriviaTimingOptions`

The grammar, the file, the number of rounds, and whether to print JSON.

### `packages/tools/src/profile/trivia-timing.ts::TriviaTiming`

One measurement: grammar, file, bytes, nodes, the best round in milliseconds, and microseconds per node.

### `packages/tools/src/profile/trivia-timing.ts::ReadNode`

A read node as the timing calls it: a node the slot readers reach (`wrappedNodesOf`), with its `$trivia` reader.

### `packages/tools/src/profile/storage.ts::run`

Runs either native parse/hydrate/render measurements or, with validation enabled, the canonical deep read, factory and IR validator buckets under both storages. Fresh workers keep engine caches independent; paired storage order alternates by round. Settings and complete workload fingerprints are checked before aggregation. The report discriminates native hydration from paired validation samples.

### `packages/tools/src/profile/storage-common.ts::median`

The middle value of a sorted sample, or the mean of its two middle values. An empty sample is an error.

### `packages/tools/src/profile/storage.ts::integer`

Refuses non-integer or out-of-range benchmark settings before any subprocess is started.

### `packages/tools/src/profile/storage.ts::StorageBenchOptions`

Shared runner settings for grammar selection, rounds, warmup and measured iterations, idle gating and JSON output. Validation mode compares the three existing full-corpus validator buckets across object and arena storage. Native mode defaults to full depth and also accepts bounded depth and a corpus smoke limit; those controls cannot silently restrict validation mode.

### `packages/tools/src/profile/storage.ts::retainedMemory`

Summarizes signed baseline-to-retained deltas for the five process memory fields across native worker rounds. External memory and array buffers overlap and must not be added.

### `packages/tools/src/profile/storage.ts::summarizeNativeHydration`

Requires identical corpus, depth, eligible/root-record counts, render bytes/hash and stage-labelled refusal populations across native rounds. Summarizes each phase's per-round batch medians and signed retained-memory deltas, preserving ranges and time per eligible root.

### `packages/tools/src/profile/storage.ts::runWorker`

Runs a named native-hydration or validation-storage worker in a fresh GC-enabled production Node process after the optional idle gate. Records round and idle observations; startup and module imports stay outside worker timings.

### `packages/tools/src/profile/storage-common.ts::collectGarbage`

Requires exposed GC and gives native finalizers three GC/event-loop turns to settle outside timing regions.

### `packages/tools/src/profile/storage-common.ts::corpusFingerprint`

The corpus-entry count, UTF-8 byte count and SHA-256 of ordered names and sources used by native workflow workers. Round aggregation requires the same population fingerprint.

### `packages/tools/src/profile/native-hydration.ts::NativeHydrationSample`

A native worker's timed entry count, roots with a record, stage-labelled refusals, rendered output fingerprint, memory samples and the durations of each phase in `nativePhases`. Root counts do not count individual records or native allocations.

### `packages/tools/src/profile/native-hydration.ts::NativeContext`

The backend each measurement makes its native engine from (`withRecordEngine`), the ordered corpus and the GC-settling callback for a native workflow measurement. It carries no JS node wrappers or copied chunks.

### `packages/tools/src/profile/native-hydration.ts::withRecordEngine`

Makes a native engine from the backend and hands the callback its records parse (`parseRecords`) and its render of a read record (`arenaRenderAt`). It refuses an addon without them, and disposes the engine in a finally block, including on a parse or callback failure. Disposal is outside all recorded timers.

### `packages/tools/src/profile/native-hydration.ts::nativePopulation`

Parses every root into the arena on one engine, which keeps no tree, and samples GC-settled memory with every parse's records held. Then preflights the render of each root's record, fingerprints the output and records complete-workflow eligibility and stage-labelled refusals; a root whose parse left no record is refused at render. Refused inputs remain in the memory population and leave the timed population.

### `packages/tools/src/profile/native-hydration.ts::sampleNativeHydration`

Runs the retained-memory population and the parse/render workflow measurements, each on its own engine of the backend. Requires the native record entry points and transfers only parse answers, addresses and rendered strings.

### `packages/tools/src/profile/native-hydration.ts::renderFingerprint`

The framed SHA-256 and UTF-8 byte count of rendered roots in corpus order. Shared by preflight and iteration checks, all outside timing; a changed output fails the run.

### `packages/tools/src/profile/native-hydration.ts::timeNativeWorkflow`

Measures the records parse, which hydrates the arena, and the render of each root's record sequentially on a fresh engine per iteration, plus their total. Checks the rendered bytes and hash against the population's after timing; a root with no record or a changed output fails the run. No record inspection or chunk transfer occurs.

### `packages/tools/src/profile/native-hydration.ts::nativePhases`

The native report's phase keys, shared by sample initialization and summary aggregation (`summarizeNativeHydration`): parse, render and the total pipeline.

### `packages/tools/src/profile/native-hydration-worker.ts::NativeHydrationOptions`

A fresh worker's grammar, warmup and measured iteration counts, and optional corpus smoke limit.

### `packages/tools/src/profile/native-hydration-worker.ts::NativeHydrationRun`

A native hydration sample with grammar, fresh worker PID and ordered corpus fingerprint. The parent adds round and idle-gate provenance.

### `packages/tools/src/profile/native-hydration-worker.ts::sampleNative`

Loads the grammar's native hooks and corpus, then measures the native records parse and the render of each root's record in a fresh process without constructing wrapped nodes. Returns raw samples plus worker and corpus provenance.

### `packages/tools/src/profile/validation-storage-worker.ts::ValidationStorageOptions`

One fresh worker's grammar, explicit parsed-node storage, warmup count and measured iteration count. It always exercises the full corpus and deep read validation.

### `packages/tools/src/profile/validation-storage-worker.ts::sampleValidationStorage`

Selects storage through the canonical validation switch before loading an engine, then profiles the actual deep read, raw factory and IR validators. Warmup, GC and memory capture are outside measured samples. GC-settled process snapshots bracket the complete validation workload; peak RSS is the process-lifetime high-water mark, including startup, warmups and all three buckets. Settled deltas describe memory after validation rather than a retained AST population. Each timing sample records total validator time plus instrumented phases, semantic-result, candidate and rendered-output fingerprints. Drift between iterations fails the worker; worker exit bounds cached native engine lifetime.

### `packages/tools/src/profile/validation-storage.ts::ValidationBucketSample`

One canonical validator bucket's counts, semantic-result digest, ordered candidate/output facts, per-phase call/throw counts and raw iteration durations. Total validator time includes preparation and AST checks; phase durations describe narrower operations.

### `packages/tools/src/profile/validation-storage.ts::ValidationStorageRun`

One fresh process's grammar, selected storage, PID, full ordered corpus fingerprint, all three validation bucket samples, GC-settled baseline/after memory snapshots and peak RSS in bytes. Memory is optional for historical samples recorded before this instrumentation. The parent adds round and idle-gate observations.

### `packages/tools/src/profile/validation-storage.ts::bucketFingerprint`

The non-timing identity of a bucket: complete validator-result digest, counts, ordered cases and phase call/throw counts, with exact rendered bytes by default. Deep read comparisons may omit byte details across storage modes because native source folding and object reconstruction can preserve different whitespace while passing identical AST checks. Every iteration and same-storage round still uses exact output identity.

### `packages/tools/src/profile/validation-storage.ts::summarizeValidationStorage`

Requires all canonical buckets, identical ordered work, complete validation results and call/throw counts across modes, and exactly paired distinct rounds. Rendered bytes must be stable within each storage mode; factory and IR bytes must also agree across modes. Deep read byte fingerprints are retained for both modes because their production render paths can format whitespace differently. Medians summarize iterations within workers, then medians and ranges across rounds; no expected winner is encoded.

### `packages/tools/src/profile/hold-peers.ts::HoldOptions`

How a hold runs: the seconds between looks (`intervalMs`), the process whose descendants alone it may take (`within`), the ledger file (`state`), the program name that marks a process as a Claude session whose work it takes (`sessionName`, `claude` unless given), how long it waits for the ledger's lock (`lockWaitMs`, five seconds unless given), whether it is exclusive (`exclusive`), and how long it waits to be admitted (`holdWaitMs`, thirty minutes unless given). A process whose program is named otherwise is no session to this hold: its work is never taken and never given back, so a fixture session named differently stays out of every other hold on the machine, including a real one.

The ledger holds one entry per live hold: its owner (pid and start) and the processes it took, kept and left. Holds that name the same ledger overlap: a process found in the background class that another entry holds is joined (the hold lists it as its own), and one no entry holds is kept, never given back. A hold that leaves, by release or because its owner is gone, gives back what it held that no remaining entry holds, so the last of the holds that took a process restores it. Every read and write of the ledger happens under one exclusive lock that is taken for a bounded time and fails by name when it stays taken; a write is a temporary file renamed over the ledger, so a hold killed mid-write leaves no torn file. An exclusive hold, the one a benchmark takes while it measures, is admitted only when no hold is live, and no hold is admitted while an exclusive one is live; a hold that is not admitted checks again every `intervalMs`, says once which pid it waits for, and fails naming that pid when `holdWaitMs` passes. Holds that are not exclusive overlap freely. A file in the earlier one-hold shape is read as a ledger of that one entry; the default ledger is its own file, so a client that still writes the earlier shape to its own default never reads this one.

### `packages/tools/src/profile/paired-statistics.ts::DELTA`

The declared band of a paired row, 2%: a ratio within [1/1.02, 1.02] is no difference. A row's effective band is wider when the machine's A/A noise floor is (`effectiveDelta`).

### `packages/tools/src/profile/paired-statistics.ts::PAIRS_START`

The pairs every row starts with, three. The sampling policy adds pairs only when these leave a row undecided.

### `packages/tools/src/profile/paired-statistics.ts::PAIRS_STEP`

The pairs added at a time when a row is still undecided, two.

### `packages/tools/src/profile/paired-statistics.ts::PAIRS_MAX`

The most pairs a row takes, nine. A row still undecided there is decided from its median's bootstrap range (`decideFinal`), never by running more.

### `packages/tools/src/profile/paired-statistics.ts::Decision`

What a paired row says: `slower` or `faster` when every pair (or, at the last check, the median's range) lies above or below the band, `equal` when it lies inside, `inconclusive` when it crosses an edge, and `contaminated` when two of its pairs failed the contamination criteria.

### `packages/tools/src/profile/paired-statistics.ts::Range`

A low and high bound, the bootstrap range of a median.

### `packages/tools/src/profile/paired-statistics.ts::bootstrapMedianRange`

The 2.5th and 97.5th percentiles, by nearest rank, of the medians of `resamples` resamples with replacement (10 000 unless given), drawn from a 32-bit generator seeded by `seed`, so a seed reproduces a range. Throws on an empty sample.

### `packages/tools/src/profile/paired-statistics.ts::decidePairs`

The first-look rule over a row's pair ratios, each the other version's median batch time over the base's: `slower` when every ratio is above the band, `faster` when every one is below, `equal` when every one is inside, otherwise `inconclusive`. No ratio at all is `inconclusive`.

### `packages/tools/src/profile/paired-statistics.ts::decideFinal`

The rule at the most pairs: the median's bootstrap range wholly above the band is `slower`, wholly below `faster`, wholly inside `equal`, and a range across an edge `inconclusive`.

### `packages/tools/src/profile/paired-statistics.ts::morePairs`

How many pairs to add after `done` pairs: `PAIRS_STEP`, cut to what `PAIRS_MAX` leaves, while the row is `inconclusive`, and none once it is decided or contaminated.

### `packages/tools/src/profile/paired-statistics.ts::noiseFloor`

A machine's noise for one row from its A/A ratios: the 95th percentile, by nearest rank, of |ln r|, as a ratio less one. Throws with no A/A pair.

### `packages/tools/src/profile/paired-statistics.ts::effectiveDelta`

The band a row is decided at: the larger of the declared band (`DELTA` unless given) and the noise floor, so noise widens the band and never narrows it.

### `packages/tools/src/profile/paired-gate.ts::NodeStorage`

The node storage a version reads its trees in, `object` or `arena`.

### `packages/tools/src/profile/paired-gate.ts::NativeProfile`

The cargo profile a tree's addons were built under, as the native build stamp records it.

### `packages/tools/src/profile/paired-gate.ts::Version`

One measured version: its name in the run, the built tree it reads (an absolute path), its node storage and, for the master reference, the commit the reference is built at. Two versions may name one tree in two storages.

### `packages/tools/src/profile/paired-gate.ts::GateChecks`

The three checks a gate runs, so a test can stand in for each: the stale TypeScript projects of a tree, the freshness of a grammar's addon under a profile, and the one-build-path check over every tree, which throws when the trees' stamps disagree and otherwise gives the build path they share.

### `packages/tools/src/profile/paired-gate.ts::HARNESS_ROOT`

The root of the tree the runner itself was built in. Every version is measured by this tree's harness: the batch code, the corpora and the fingerprint script come from here, never from the measured tree.

### `packages/tools/src/profile/paired-gate.ts::harnessScript`

A path under `HARNESS_ROOT`.

### `packages/tools/src/profile/paired-gate.ts::parseVersion`

Reads `name=<tree>[@object|@arena]`, object storage unless named, the tree resolved to an absolute path. A tree spelled `reference` is the master reference, asked of the resolver given, and carries its commit. Throws on anything else, naming the form, and on `reference` with no resolver.

### `packages/tools/src/profile/paired-gate.ts::ReferenceTree`

The master reference as a version resolves it: its tree and the commit it is checked out at.

### `packages/tools/src/profile/paired-gate.ts::REFERENCE`

The tree spelling, `reference`, that names the master reference in a version.

### `packages/tools/src/profile/paired-gate.ts::distinctTrees`

The versions with the first of each tree, in order: a tree is checked and fingerprinted once, under the name of the first version that reads it.

### `packages/tools/src/profile/paired-gate.ts::defaultGateChecks`

The gate's checks as they run: `staleBuilds` on the tree, `nativeBuildFreshness` through the codegen surface, and `holdOnePath` from the paired-refs build-path script.

### `packages/tools/src/profile/paired-gate.ts::builtProfile`

The profile a tree's addon for one grammar was built under, from its native build stamp. Throws when the addon has no stamp. A run that names no profile takes its base's.

### `packages/tools/src/profile/paired-gate.ts::gateVersions`

Refuses to measure unless every tree is fresh and built alike, checking each tree once, in this order, and throwing at the first failure: no TypeScript project older than its sources (`<version>: stale TypeScript builds: …`), every measured grammar's addon fresh under the profile (`<version>: <grammar>: <reason>`), then one build path across every tree, which it gives back. It never builds.

### `packages/tools/src/profile/paired-gate.ts::fingerprint`

Writes a tree's fingerprint (`arena-benchmark-report.mjs capture`, run in the tree) and gives it back: its source, untracked files included, its compiled packages, addons and wasm, and its working-tree diff.

### `packages/tools/src/profile/paired-calls.ts::CallsMode`

How a native calls run edits: `joint` reads each member just before its setter, as the corpus batch's edit phase does; `split` reads every member, then calls every setter with the value read; `noedit` makes no edit, so parse and render run without the garbage edits leave.

### `packages/tools/src/profile/paired-calls.ts::CALLS_MODES`

The edit modes a native calls run takes, in the order the runner runs them.

### `packages/tools/src/profile/paired-calls.ts::CALLS_WARMUP_MS`

How long a native calls run warms up before its timed batches.

### `packages/tools/src/profile/paired-calls.ts::CALLS_WINDOW_MS`

About how long a native calls run's timed batches last: the count is fixed from the warmup's pace, fifty at least.

### `packages/tools/src/profile/paired-calls.ts::CallsRequest`

What a native calls run reads: the tree, grammar and node storage, the edit mode, its warmup and window, and the file its result goes to.

### `packages/tools/src/profile/paired-calls.ts::CallsResult`

A native calls run's counts over its timed batches: the trees and batches, each phase's microseconds per tree, each native call's calls and microseconds per tree keyed `<phase> <call>`, each garbage-collection kind's collections per batch and microseconds per tree, the CPU, and the rendered length that keeps the renders observable.

### `packages/tools/src/profile/paired-calls.ts::CallsRun`

One native calls run in a paired run: the version, grammar and edit mode, with its result.

### `packages/tools/src/profile/paired-calls.ts::measureCalls`

Wraps every export of the grammar's native addon, the engine class's methods among them, before the engine binds them, then runs the corpus batch (parse, render, and the mode's edits and their release) for the warmup, then the timed batches. Each wrapped call made while recording is timed under the phase it is made in, and each collection is counted by kind. The roots are released after every batch, untimed. The worker's entry point when run as a script, writing its result to the request's file.

### `packages/tools/src/profile/paired-calls.ts::callsTable`

The native calls runs as Markdown, a table per grammar: each version's microseconds per tree and its difference from the first version, for each phase (parse, render, edit and release from the joint runs, read and set from the split runs), parse and render without edits and every collection without edits (the noedit runs), each native call by phase with its most calls per tree, and each collection kind from the joint runs with its most collections per batch.

### `packages/tools/src/profile/paired-gate.ts::BuildPath`

What every addon's native build stamp agreed on across the measured trees: the cargo profile, whether the unstripped copy was kept, and each cargo configuration file's hash by path.

### `packages/tools/src/profile/paired-gate.ts::TreeFingerprint`

The part of a tree's fingerprint the summary shows: its commit, the digest and file count of its runtime source, its compiled runtime and its addons and wasm, and the hash of its working-tree diff.

### `packages/tools/src/profile/paired-gate.ts::sameFingerprint`

Throws when two fingerprints of a tree differ (`arena-benchmark-report.mjs verify`).

### `packages/tools/src/profile/paired-worker.ts::WINDOW_MS`

The time a calibration fills, two seconds: a calibrating worker counts the batches that fit, and every later worker of that kind and grammar runs that count. A test may shorten it with `SITTIR_PAIRED_WINDOW_MS`.

### `packages/tools/src/profile/paired-worker.ts::WARMUP_MS`

The untimed warmup of every worker, two seconds of whole batches.

### `packages/tools/src/profile/paired-worker.ts::WorkerRequest`

One worker's work: what its workload reads (`WorkloadRequest`), its warmup, the batch count (`null` to calibrate), the file its result goes to, whether to read a trajectory, and the file a CPU profile of its timed window goes to, if one is asked for.

### `packages/tools/src/profile/paired-worker.ts::WorkerResult`

One worker's measurement: its batch count, each row's value per batch (keyed `<kind>.<phase>`, a time in milliseconds or a memory delta in bytes), the process CPU time, context switches and wall time of the timed batches, the process's largest resident set over its whole life (the kernel's high-water mark, in bytes), the hash of its output identity, each entry's render and edit hashes and the batch's facts from the first sample of each part, and the CPU, node, V8 and build profile it ran on; with a trajectory asked for, a reading after each timed batch (`BatchReading`).

### `packages/tools/src/profile/paired-worker.ts::measure`

Loads the grammar from the measured tree's `dist` and runs its workload: warmup by time (and at least the workload's own batches), then the timed window, or one measurement for a kind that isn't calibrated, then any samples the workload takes after the window. Samples of one part must give that part's first output identity, or it throws. Releases are untimed. With a trajectory asked for, it reads the process after each timed batch's yield, from the first timed batch on. With a CPU profile asked for, the inspector's profiler samples every `CPU_PROFILE_INTERVAL_MICROS` from the start of the timed window (or of a kind's one measurement) to its end, so loading, warmup and samples after the window stay out of it. Run as a process, it reads its request as JSON from its argument and writes its result to the request's file.

### `packages/tools/src/profile/paired-worker.ts::TRAJECTORY_BATCHES`

The timed batches of a trajectory run, 150: enough for memory that grows batch by batch to show.

### `packages/tools/src/profile/paired-worker.ts::BatchReading`

What a trajectory run reads after each timed batch and the yield after it: the resident set, heap used, external and array-buffer memory in bytes, the native trees the grammar's addon still holds (`liveTreeCount`; none when the addon has no such export), and the garbage collections reported since the last reading, by kind, each with its count and milliseconds.

### `packages/tools/src/profile/paired-worker.ts::CPU_PROFILE_INTERVAL_MICROS`

The CPU profiler's sampling interval in a profiled worker, 50 µs.

### `packages/tools/src/profile/paired-conditions.ts::IDLE_MIN`

The least idle share of the machine, 75%, a sample may start or end at without being contaminated.

### `packages/tools/src/profile/paired-conditions.ts::MemoryPressure`

The machine's memory pressure: `normal`, `warn`, `critical`, or `unknown` where it cannot be read.

### `packages/tools/src/profile/paired-conditions.ts::Thermal`

The machine's thermal state: `nominal`, `elevated`, or `unknown` where it cannot be read.

### `packages/tools/src/profile/paired-conditions.ts::Conditions`

One reading of the machine: idle share over one second, one-minute load, memory pressure, thermal state, and the build, test and benchmark processes running outside the hold and outside the run.

### `packages/tools/src/profile/paired-conditions.ts::CommandRow`

One process from `ps`: its pid, parent, whether it is in the macOS background class (where a peer hold puts other sessions' work), and its command line.

### `packages/tools/src/profile/paired-conditions.ts::parseMemoryPressure`

macOS `kern.memorystatus_vm_pressure_level` 1, 2, 4 as `normal`, `warn`, `critical`; Linux `/proc/pressure/memory` as `critical` when `full avg10` is at least 5, `warn` when `some avg10` is at least 10, else `normal`; anything unreadable `unknown`.

### `packages/tools/src/profile/paired-conditions.ts::parseThermal`

macOS `pmset -g therm`: `elevated` under a CPU speed or scheduler limit below 100 or a recorded thermal or performance warning above 0, else `nominal`. Linux, from each core's current and maximum frequency: `elevated` when any core runs below 90% of its maximum. Empty output is `unknown`.

### `packages/tools/src/profile/paired-conditions.ts::parseCommandRows`

Reads `ps -axo pid=,ppid=,pri=,args=`. The background class is read only on macOS.

### `packages/tools/src/profile/paired-conditions.ts::busyProcesses`

The cargo, rustc, tsrs, vitest and benchmark-worker processes that are not in the background class, not a language server (`--lsp`, which an open editor keeps running between requests), not the run itself, an ancestor of it or one of its workers, each command cut to 120 characters.

### `packages/tools/src/profile/paired-conditions.ts::contamination`

The reasons a reading contaminates a sample, empty when it doesn't: idle below `IDLE_MIN`, memory pressure `warn` or `critical`, thermal `elevated`, and each busy process. An `unknown` reading is recorded but is no reason.

### `packages/tools/src/profile/paired-conditions.ts::readConditions`

Reads the machine once: idle over one second (`idlePercent`), load, memory pressure, thermal state and busy processes.

### `packages/tools/src/profile/paired.ts::PairedOptions`

A paired run: its versions, its comparisons, each `<other>/<base>` (every version against the first unless named), grammars (every stable grammar unless named), worker kinds (every kind without forced collection unless named) or else the rows it decides (`--rows`, which choose the kinds), whether to add the forced-collection work (asked for when the rows name `matchedPipelineMs`), the identity version (the base unless named), an A/A pair count for a run of the first version alone, the addons' profile (the first version's stamp unless named), the output directory, whether to hold peers on macOS, the CPUs to pin workers to on Linux, whether to take diagnostic runs, the grammars to take CPU profiles, trajectories and native call counts on, and the bootstrap seed.

### `packages/tools/src/profile/paired.ts::PairedSeams`

What a test may stand in for: spawning a worker or a native calls run, the host's platform, isolated cores and memory, the noise-floor history file, reading the machine, the gate and the build path it gives, fingerprinting and its comparison, the check that the runner itself is built, and the master reference.

### `packages/tools/src/profile/paired.ts::Receipt`

One worker as run: version label, the comparison its pair belongs to (none for calibration and for an A/A run's pairs), kind, grammar, pair (−1 for calibration), whether it is an A/A pair, its order in the pair, batch count, start and end, the readings before and after, the contamination reasons, the CPUs it was pinned to, its largest resident set and its result file.

### `packages/tools/src/profile/paired.ts::RowSummary`

One row in one comparison, named `<other>/<base>`: its unit, the median value each side held over the clean pairs, the clean pair ratios, their median and bootstrap range (none when no pair gave a ratio), the noise floor of its history and the band it was decided at, and its decision.

### `packages/tools/src/profile/paired.ts::ControlSummary`

One row's A/A ratios on one version, the base of the comparisons they bracket, clean and contaminated apart, and the noise floor of the clean ones (none when none is clean).

### `packages/tools/src/profile/paired.ts::PairedSummary`

A run's result: CPU, node, V8, profile and pinned CPUs, the build path the gate agreed on, the versions and each tree's fingerprint before the run, every row, each version's median value of each row over its clean pairs in every comparison it ran in, the A/A control, the contaminated series with their reasons, the identity version with the entries where it differs from the base and what each version holds on them, the identity mismatches, the diagnostic runs, each version's median largest resident set per kind and grammar, over every worker of that version, calibration and A/A runs included, the CPU profiles taken and where each went, the trajectory runs (`TrajectorySummary`), the native calls runs, and the trees that changed during the run.

### `packages/tools/src/profile/paired.ts::run`

Measures built trees in interleaved pairs, every worker capped at half the machine's memory (`runCapped`). It checks the runner is built, gates and fingerprints the trees, holds peers if asked, then calibrates each calibrated kind and grammar on the base of every comparison (a rust-only kind runs on rust, when rust is among the grammars; the other kinds take one measurement). A comparison is `<other>/<base>`, named by `--versus`, or else each version against the first; every version must be in one, and no version is compared with itself or a comparison named twice. Each comparison's pairs take the count calibrated on its base, and their result files a directory of their own, so two comparisons sharing a base never write one file. A run given rows takes only the kinds `kindsOfRows` gives, hands every worker the rows, refuses with exit 2 after calibration a row no calibrated worker reported (`rowName`), and keeps only the named rows in its pairs and A/A controls; it refuses kinds named beside rows. An A/A run, which takes no comparison, times that many pairs of the first version against itself. An A/B run takes each comparison in turn: one A/A control pair of its base per kind on the first grammar, then the other against the base, pair order alternating, three pairs at first and more under the sampling policy, each row's band widened by its noise floor over the earlier history and this run's clean A/A pairs so far, which are appended to the history once the run ends with every base's tree unchanged, every worker pinned as `pinnedCpus` says, each row's decision fixed at the first check that decides it, then a second control pair of its base. With diagnostic runs asked for, each kind and grammar then runs once more for each version; those runs join no receipt, row or identity check (`diagnostics.json` and the summary's own section). With CPU profiles asked for, each kind the run measures on a named grammar then runs once more for each version with the profiler on over its timed window (`measure`), into `profiles/<kind>-<grammar>-<version>.cpuprofile` of the output, its result beside it, joining no receipt, row or identity check either; a grammar the run does not measure is refused before any worker starts. With trajectories asked for, each calibrated kind the run measures on a named grammar then runs once more for each version, `TRAJECTORY_BATCHES` timed batches with a reading after each, into `trajectories/<kind>-<grammar>-<version>.json` of the output, joining no receipt, row or identity check either, under the same refusal. With native calls asked for, the corpus batch on each named grammar then runs once more for each version in each edit mode (`measureCalls`), into `calls/` of the output, joining no receipt, row or identity check either, under the same refusal. A row one of whose values is zero or below has no ratio: it stays inconclusive and asks for no more pairs. A contaminated pair is kept and replaced once; a second contaminates the series. Receipts are written after every worker. A worker that fails, a worker killed at the cap among them, ends the run with exit 2 and no summary, naming the worker's kind, version label and grammar. Exit 1 when the identity rule finds a mismatch (`judgeIdentity` over every worker) or a tree changed during the run; else 0.

### `packages/tools/src/profile/paired.ts::summaryMarkdown`

The run's summary as Markdown: CPU, builds, the build path and the master reference's commit first, a "Not like for like" section before any table when an identity mismatch was found or a tree changed, the entries where the identity version differs from the base when it does, then the rows, the times and then the memory by grammar (a ratio and range per comparison, a value per version), the A/A control by version, the largest resident sets (a column per version), the contaminated series, the CPU profiles, the native calls (`callsTable`), the diagnostic runs and each tree's fingerprint.

### `packages/tools/src/profile/paired-reference.ts::REFERENCE_LOCK`

The reason the master reference is `git worktree lock`ed with. `infigraph worktree clean` takes any clean, unlocked tree contained in master, and the reference would qualify.

### `packages/tools/src/profile/paired-reference.ts::REFERENCE_DEFAULT_COMMIT`

What the reference is checked out at unless a commit is named: `origin/master`, fetched first.

### `packages/tools/src/profile/paired-reference.ts::ReferenceStep`

One command that creates or updates the reference, with the environment it adds to the caller's.

### `packages/tools/src/profile/paired-reference.ts::ReferenceState`

The main checkout, and whether the reference exists there and is locked.

### `packages/tools/src/profile/paired-reference.ts::ReferenceOptions`

The commit the reference moves to (`origin/master` unless named) and the cargo profile its addons are built under (release unless named).

### `packages/tools/src/profile/paired-reference.ts::ReferenceSeams`

What a test may stand in for: reading the reference's state, running a step, listing the tree's grammars, reading its commit, and the profile's napi flags.

### `packages/tools/src/profile/paired-reference.ts::referenceDir`

Where the master reference stands: `scratchpad/wt-bench-master` in the main checkout of the runner's repository, so every worktree measures against one reference.

### `packages/tools/src/profile/paired-reference.ts::referenceSteps`

The steps that bring the reference to a commit and build its TypeScript: a fetch of master when no commit is named, then a detached worktree added with hooks off (or the existing one checked out at the commit), the lock when it is not already held, a frozen offline-preferring install and every package's build.

### `packages/tools/src/profile/paired-reference.ts::referenceAddonSteps`

Each grammar's addon built by the tree's own `scripts/build-native.mts` under the profile's flags, its cargo target pinned to `<tree>/target`, so a caller's `CARGO_TARGET_DIR` never moves it and an update stays incremental.

### `packages/tools/src/profile/paired-reference.ts::resolveReference`

The reference as a version reads it: its tree and checked-out commit. Throws when there is none, naming the command that makes it.

### `packages/tools/src/profile/paired-reference.ts::updateReference`

`sittir tool paired-reference`: runs the steps that prepare the reference, then builds the addons of the stable grammars the tree itself lists. It is the one place the runner builds anything, and never during a run.

### `packages/tools/src/profile/paired.ts::RowDecision`

A `Decision` as a row words it: a row measured in bytes says `larger` and `smaller` where a timed row says `slower` and `faster`.

### `packages/tools/src/profile/paired-kinds.ts::WorkerKind`

One workload a paired worker measures, in a process of its own: `corpus` (parse, render, edit, release, query, whole read and the leaf-text phases), `built` (the built side's batch), `construction` (the Rust construction cases, then the parsed long list after them), `list` (the parsed long list alone), `memory` (the retained population) and `held-read`, `held-unread`, `held-dropped` (every corpus entry parsed and held, read or not, or read and dropped).

### `packages/tools/src/profile/paired-kinds.ts::HeldMode`

How a held-tree kind holds its trees, as `held-trees.mjs` names the modes.

### `packages/tools/src/profile/paired-kinds.ts::KindTraits`

What the run loop needs to know of a kind: the one grammar it measures if it measures only one, whether it times a calibrated window of batches or takes one measurement, whether it forces collection (and so stays out of a run unless asked for), the unit of its rows and, for a held-tree kind, its mode.

### `packages/tools/src/profile/paired-kinds.ts::KINDS`

Every worker kind's traits, in the order a run takes them.

### `packages/tools/src/profile/paired-kinds.ts::selectedKinds`

The kinds a run names, refusing an unknown one, or with none named every kind that forces no collection, plus the others when forced collection is asked for.

### `packages/tools/src/profile/paired-kinds.ts::grammarsOf`

The grammars of a run a kind measures: all of them, or only its own when it has one.

### `packages/tools/src/profile/paired-kinds.ts::CONSTRUCTION_ROW`

The prefix that names a construction step among a run's rows, as the CI harness named it: `construction:buildMs`.

### `packages/tools/src/profile/paired-kinds.ts::rowName`

The name a worker's row goes by among a run's rows: its last step (a construction case row times every case, so one name covers the step in all of them), behind `CONSTRUCTION_ROW` for the construction kind.

### `packages/tools/src/profile/paired-workloads.ts::EntryHashes`

One entry's output: the hash of its render, absent when the batch skipped the renders, and of each edit's render, by member key.

### `packages/tools/src/profile/paired-workloads.ts::Sample`

One batch or measurement: each row's value, the output identity every sample of its part must repeat, the part it belongs to when it repeats the window's output, the facts of the whole batch that versions must agree on, the entry hashes (computed only for the first sample of a part) and the release of what it holds.

### `packages/tools/src/profile/paired-workloads.ts::Workload`

How a kind is measured. A calibrated one has a warmup batch (its own sample unless it names one, with a least number of batches), the timed sample, and samples taken after the window. The others have a warmup, if any, and one measurement.

### `packages/tools/src/profile/paired-workloads.ts::Engine`

The engine surface a worker uses: parsing, disposal and the build profile it reports.

### `packages/tools/src/profile/paired-workloads.ts::Engine::parse`

Parses a source with the measured engine; the root is disposable.

### `packages/tools/src/profile/paired-workloads.ts::Engine::render`

Renders a node with the measured engine; the result reads as text and is disposable.

### `packages/tools/src/profile/paired-workloads.ts::Engine::dispose`

Disposes the measured engine when the worker ends.

### `packages/tools/src/profile/paired-workloads.ts::WorkloadRequest`

What a workload reads: the measured tree, kind, grammar, node storage, whether forced-collection work was asked for, and the rows a run is filtered to, if any.

### `packages/tools/src/profile/paired-workloads.ts::scriptModule`

A module of the runner's own tree imported by path, typed by the caller: the batch code is `.mjs`, outside the TypeScript build, since the probes and the oxc reference worker, which build no harness, import it too.

### `packages/tools/src/profile/paired-workloads.ts::batchModule`

The corpus and built batches the paired workers, the phase probe and the oxc reference worker share (`corpus-batch.mjs`), imported from the runner's own tree and typed.

### `packages/tools/src/profile/paired-workloads.ts::corpusEntries`

A grammar's corpus, each entry's name and source, from the JSON beside the batch code.

### `packages/tools/src/profile/paired-workloads.ts::kindsOfRows`

The worker kinds a run's rows need, in `KINDS` order: the corpus and built kinds as `workersOf` sorts the plain names, the construction kind when a name carries `CONSTRUCTION_ROW`.

### `packages/tools/src/profile/paired-workloads.ts::workload`

The workload of a request's kind, over the batch modules (`corpus-batch.mjs`, `built-text.mjs`, `construction-cases.mjs`, `held-trees.mjs`). The corpus kind skips the renders and edits no named row times (`corpusPhasesOf`). The corpus kind with forced collection, when it renders, times the pipeline again, count batches after two settled GCs (`matchedPipelineMs`), so every version starts that window just after its dead trees are reclaimed. The construction kind times every case once a batch, in an order rotated by batch, then the long list after the cases (`longList.`) unless rows are named; its entries are the cases and that list. Memory and held kinds report the heap-plus-external and resident-set deltas in bytes.

### `packages/tools/src/profile/paired-workloads.ts::TreeRequest`

A measured tree and what loads from it: the tree, the grammar and the node storage. A workload's, a worker's and a native calls run's requests extend it.

### `packages/tools/src/profile/paired-workloads.ts::engineOf`

The grammar's engine, loaded from the measured tree's `dist`, in the request's node storage.

### `packages/tools/src/profile/paired-workloads.ts::addonOf`

The grammar's native addon from the measured tree, typed by the caller. It is the module the engine loads, so wrapping one of its exports reaches the engine's own calls.

### `packages/tools/src/profile/paired-workloads.ts::Tally`

A count of calls or collections and the milliseconds summed over them.

### `packages/tools/src/profile/paired-workloads.ts::tally`

Adds one call or collection and its milliseconds to the tally under a key.

### `packages/tools/src/profile/paired-workloads.ts::observeGcs`

Hands each garbage collection node reports to the callback, with its kind (minor, major, incremental, weakcb, or the raw number) and milliseconds, until the returned observer is disconnected. A collection is reported on a later tick than it ran, so a reading taken after a yield counts each collection with the batch that caused it.

### `packages/tools/src/profile/paired-identity.ts::EntryKey`

One held output: an entry (`#<position> <name>`, or `batch` for a fact of the whole batch) and its key (`render`, `edit <member>`, or the fact's name).

### `packages/tools/src/profile/paired-identity.ts::IdentityRun`

What one worker of a version held for a kind and grammar: its entry hashes and batch facts.

### `packages/tools/src/profile/paired-identity.ts::IdentityMismatch`

A version's keys of one kind and grammar that hold other values than they must, and what they were held against: the identity version, the version's own first run, or the same tree read in object storage.

### `packages/tools/src/profile/paired-identity.ts::DifferingEntry`

A key where the identity version differs from the base, with its kind and grammar.

### `packages/tools/src/profile/paired-identity.ts::IdentityVerdict`

The identity version, the keys where it differs from the base, how many of them each version holds at the identity version's value and at the base's, and the mismatches.

### `packages/tools/src/profile/paired-identity.ts::FIRST_RUN`

What a mismatch between runs of one version is held against.

### `packages/tools/src/profile/paired-identity.ts::judgeIdentity`

The output-identity gate over every worker of a run. Every run of a version must hold its first run's values. For each kind and grammar, every version must hold the identity version's value of every key, a missing key included, except that where the identity version differs from the base a version may hold the base's instead. A tree read in arena storage must also equal the same tree read in object storage on every key. Throws when the identity names no version.

### `packages/tools/src/profile/paired-launch.ts::Host`

What starting a worker reads of a machine: its platform, the kernel's list of isolated cores, why `perf stat` cannot run there (`null` when it can), and its memory in bytes.

### `packages/tools/src/profile/paired-launch.ts::Launch`

How a worker is started: the CPUs it is pinned to, or none, the resident set past which it is killed, and for a diagnostic run under `perf`, the file the counters go to.

### `packages/tools/src/profile/paired-launch.ts::Command`

A command and its arguments.

### `packages/tools/src/profile/paired-launch.ts::thisHost`

This machine as a `Host`, reading `/sys/devices/system/cpu/isolated` where it exists.

### `packages/tools/src/profile/paired-launch.ts::Capped`

How a capped command ended: its exit code or signal, the resident set that passed the cap when it was killed (`null` when it ran to its own exit), and what it wrote to stderr.

### `packages/tools/src/profile/paired-launch.ts::runCapped`

Runs a command with stdout ignored and stderr kept, reading its resident set every 100 ms (`/proc/<pid>/status` where there is one, as on the CI runners, `ps` elsewhere) and killing it the first time that passes the cap. Under `perf` the process read is `perf`'s, not the worker's, so a diagnostic run is not held to the cap; it repeats a worker that already ran under it.

### `packages/tools/src/profile/paired-launch.ts::pinnedCpus`

The CPUs every worker of a run is pinned to: the list `--cpus` names, else on Linux the isolated cores when the kernel lists some, else none. Throws on `--cpus` off Linux, and on a value that is not a CPU list.

### `packages/tools/src/profile/paired-launch.ts::workerCommand`

The command that starts a worker with node: under `taskset -c` when pinned, and the whole under `perf stat -e instructions,context-switches -x,` for a diagnostic run.

### `packages/tools/src/profile/paired-launch.ts::Counters`

Instructions retired and context switches, each `null` where it was not counted.

### `packages/tools/src/profile/paired-launch.ts::parsePerf`

The counters of `perf stat -x,` output: each event's counts summed over the PMUs that counted it, whatever its modifier, and `null` when no line holds a number.

### `packages/tools/src/profile/paired.ts::Diagnostic`

One diagnostic run: version, kind, grammar, batch count and pinned CPUs; its counters, whether they cover the whole process (under `perf stat`) or the timed window (`process.resourceUsage()` where there is no `perf`, which gives context switches alone), what was unsupported, and its result file (none when nothing ran).

### `packages/tools/src/profile/paired.ts::TrajectorySummary`

One trajectory run in the summary: the version, kind and grammar, the file holding its readings, its batch count, its first and last readings, the largest resident set it read, and each collection kind's mean count and milliseconds per batch.

### `packages/tools/src/profile/hold-peers.ts::MAC_STATE_DIR`

The tool's state directory on macOS, `~/Library/Caches/sittir`: the peer hold's ledger and the paired runner's noise-floor history live in it.

### `packages/tools/src/profile/paired-history.ts::NoiseEntry`

One clean A/A ratio of a row: when it was measured, on which CPU, for which grammar and row.

### `packages/tools/src/profile/paired-history.ts::HISTORY_PAIRS`

How many of a row's latest A/A ratios its noise floor is taken over, twenty.

### `packages/tools/src/profile/paired-history.ts::noiseHistoryPath`

The machine's noise-floor history, one JSON entry a line: beside the peer hold's ledger on macOS, in `~/.cache/sittir` elsewhere, and in the run's output directory in CI (`CI` set), where a host changes from job to job and only the run's own ratios mean anything.

### `packages/tools/src/profile/paired-history.ts::readNoiseHistory`

A history file's entries in the order written, empty when there is none.

### `packages/tools/src/profile/paired-history.ts::appendNoiseHistory`

Appends entries to a history file, creating its directory.

### `packages/tools/src/profile/paired-history.ts::rowFloor`

A row's noise floor over its last `HISTORY_PAIRS` ratios for a grammar, or `null` when the history holds none.

### `packages/tools/src/profile/reference-summary.ts::ReferenceSummary`

The oxc speed reference over one or more copies: the sittir commits measured, each tool's version or build profile and node's, the output differences found, a row per CPU and corpus, and tree-sitter's tree memory per corpus. A row holds the corpus's commit, files, bytes and copies; each sittir phase's and tool's median process milliseconds and MB/s (keyed `<storage> <row>` for sittir, the tool's name for oxfmt and oxlint, oxlint's net of its startup); each sittir phase over each tool as the median of the per-round ratios with its bootstrap range (`<storage> <row> / <tool>`); oxlint's startup and own reported time; each tool's peak resident set; and, when they ran, the ts-walk and deep-read figures per visible node with their ratios.

### `packages/tools/src/profile/reference-summary.ts::referenceSummary`

Reads each copy's run directory (`runs/receipts.json` and the results it names, `refs.json`, `runs/*-ts-memory.json`) and groups every process by CPU model and corpus, keyed by copy and round, so a ratio pairs a sittir process with the tool's of the same round in the same copy (`bootstrapMedianRange`, a fixed seed). An output difference is any unedited render differing from its source, a process whose output signature differs from the first of its family (sittir's object and arena storage are one family, each other tool its own) across rounds and copies, deep-read and ts-walk counting different visible nodes, or tree-sitter's memory differing between copies. Throws when a corpus's files, bytes or commit differ between copies.

### `packages/tools/src/profile/reference-summary.ts::referenceMarkdown`

The reference summary as Markdown: what was measured and how, the output differences, then per CPU the MB/s and ratio table by corpus and phase, the per-corpus tool table, and the ts-walk and deep-read tables when they ran; then tree-sitter's tree memory per corpus.

### `packages/tools/src/profile/reference-summary.ts::summarizeReference`

Summarizes the copies into the Markdown file named and `summary.json` beside it, prints the Markdown and appends it to `$GITHUB_STEP_SUMMARY` when that is set; 1 when any output difference was found, else 0. The script's entry point, `<out.md> <copy dir>...`, which the oxc reference workflow runs from the built tools package.
