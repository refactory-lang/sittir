# `packages/tools/src/profile` — Function Glossary

### `packages/tools/src/profile/trivia-timing.ts::run`

`semmetree tool trivia-timing`: parses one file deep with the grammar's engine, then times reading every node's leading trivia, best of `rounds`. Each read asks the native engine for the node's line gaps once, addressing the node by its tree and its descendant index. Per-node cost that grows with the file means the lookup scales with the file's width rather than its depth. Prints one line, or the timing as JSON.

### `packages/tools/src/profile/trivia-timing.ts::measureTriviaTiming`

The measurement `run` prints: the file's size in bytes, the number of nodes read, the best round's time and the time per node. The walk and the parse sit outside the timed loop, so only the trivia reads are measured.

### `packages/tools/src/profile/trivia-timing.ts::TriviaTimingOptions`

The grammar, the file, the number of rounds, and whether to print JSON.

### `packages/tools/src/profile/trivia-timing.ts::TriviaTiming`

One measurement: grammar, file, bytes, nodes, the best round in milliseconds, and microseconds per node.

### `packages/tools/src/profile/trivia-timing.ts::ReadNode`

A read node as the timing calls it: a node the slot readers reach (`wrappedNodesOf`), with its `$trivia` reader.

### `packages/tools/src/profile/storage-common.ts::median`

The middle value of a sorted sample, or the mean of its two middle values. An empty sample is an error.

### `packages/tools/src/profile/storage-common.ts::collectGarbage`

Requires exposed GC and gives native finalizers three GC/event-loop turns to settle outside timing regions.

### `packages/tools/src/profile/storage-common.ts::corpusFingerprint`

The corpus-entry count, UTF-8 byte count and SHA-256 of ordered names and sources used by native workflow workers. Round aggregation requires the same population fingerprint.

### `packages/tools/src/profile/validation-storage-worker.ts::ValidationStorageOptions`

One fresh worker's grammar, explicit parsed-node storage, warmup count and measured iteration count. It always exercises the full corpus and deep read validation.

### `packages/tools/src/profile/validation-storage-worker.ts::sampleValidationStorage`

Selects storage through the canonical validation switch before loading an engine, then profiles the actual deep read, raw factory and IR validators. Warmup, GC and memory capture are outside measured samples. GC-settled process snapshots bracket the complete validation workload; peak RSS is the process-lifetime high-water mark, including startup, warmups and all three buckets. Settled deltas describe memory after validation rather than a retained AST population. Each timing sample records total validator time plus instrumented phases, semantic-result, candidate and rendered-output fingerprints. Drift between iterations fails the worker; worker exit bounds cached native engine lifetime.

### `packages/tools/src/profile/validation-storage.ts::validationBuckets`

The three validation buckets a sampler pass runs, in order: deep `read-render-parse`, raw `factory-render-parse` and `ir-render-parse`. Each is the middle part of a validation kind's row (`validation.<bucket>.<phase>Ms`).

### `packages/tools/src/profile/validation-storage.ts::validationPhases`

The timers of a bucket: `validator`, the whole bucket run, then each round-trip phase (`roundtripPhases`). Each is the step a `validation:<phase>Ms` row names.

### `packages/tools/src/profile/validation-storage.ts::ValidationBucket`

One of `validationBuckets`.

### `packages/tools/src/profile/validation-storage.ts::ValidationBucketSample`

One canonical validator bucket's counts, semantic-result digest, ordered candidate/output facts, per-phase call/throw counts and raw iteration durations. Total validator time includes preparation and AST checks; phase durations describe narrower operations.

### `packages/tools/src/profile/validation-storage.ts::ValidationStorageRun`

One fresh process's grammar, selected storage, PID, full ordered corpus fingerprint, all three validation bucket samples, GC-settled baseline/after memory snapshots and peak RSS in bytes. Memory is optional for historical samples recorded before this instrumentation.

### `packages/tools/src/profile/validation-storage.ts::bucketFingerprint`

The non-timing identity of a bucket: the complete validator-result digest, counts, ordered cases, rendered output and phase call/throw counts. The validation kind takes it as each bucket's entry, and the sampler refuses an iteration whose fingerprint differs from its first.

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

### `packages/tools/src/profile/paired-statistics.ts::decideRow`

A row's decision on the pairs given: `decidePairs`, and where they disagree `decideFinal`. A row judged by a borrowed floor (`floorOf`) is not `slower` before `PAIRS_MAX` pairs, only `inconclusive`: that floor is another grammar's noise, and three agreeing pairs on it are not enough to call a difference. A `faster` or `equal` row may rest on three.

### `packages/tools/src/profile/paired-statistics.ts::settles`

Whether a row, on its pairs so far, needs no more of them: its pairs agree (`decidePairs`), and it is not a `slower` row on a borrowed floor short of `PAIRS_MAX`.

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

The time a calibration fills, two seconds: a calibrating worker counts the batches that fit, and every later worker of that kind and grammar runs that count. A test may shorten it with `SMTREE_PAIRED_WINDOW_MS`.

### `packages/tools/src/profile/paired-worker.ts::WARMUP_MS`

The untimed warmup of every worker, two seconds of whole batches.

### `packages/tools/src/profile/paired-worker.ts::WorkerRequest`

One worker's work: what its workload reads (`WorkloadRequest`), its warmup, the batch count (`null` to calibrate), the file its result goes to, whether to read a trajectory, and the file a CPU profile of its timed window goes to, if one is asked for.

### `packages/tools/src/profile/paired-worker.ts::WorkerResult`

One worker's measurement: its batch count, each row's value per batch (keyed `<kind>.<phase>`, a time in milliseconds or a memory delta in bytes), the process CPU time, context switches and wall time of the timed batches, the process's largest resident set over its whole life (the kernel's high-water mark, in bytes), the hash of its output identity, each entry's render and edit hashes and the batch's facts from the first sample of each part, the digests of the inputs it read where its workload reports them, and the CPU, node, V8 and build profile it ran on; with a trajectory asked for, a reading after each timed batch (`BatchReading`).

### `packages/tools/src/profile/paired-worker.ts::measure`

Runs its kind's workload, which loads the grammar's engine from the measured tree's `dist` only if it needs one: warmup by time (and at least the workload's own batches), then the timed window, or one measurement for a kind that isn't calibrated, then any samples the workload takes after the window. Samples of one part must give that part's first output identity, or it throws. Releases are untimed. With a trajectory asked for, it reads the process after each timed batch's yield, from the first timed batch on. With a CPU profile asked for, the inspector's profiler samples every `CPU_PROFILE_INTERVAL_MICROS` from the start of the timed window (or of a kind's one measurement) to its end, so loading, warmup and samples after the window stay out of it. Run as a process, it reads its request as JSON from its argument and writes its result to the request's file.

### `packages/tools/src/profile/paired-worker.ts::TRAJECTORY_BATCHES`

The timed batches of a trajectory run, 150: enough for memory that grows batch by batch to show.

### `packages/tools/src/profile/paired-worker.ts::BatchReading`

What a trajectory run reads after each timed batch and the yield after it: the resident set, heap used, external and array-buffer memory in bytes, the native trees the grammar's addon still holds (`liveTreeCount`; none when the addon has no such export), and the garbage collections reported since the last reading, by kind, each with its count and milliseconds.

### `packages/tools/src/profile/paired-worker.ts::CPU_PROFILE_INTERVAL_MICROS`

The CPU profiler's sampling interval in a profiled worker, 50 µs.

### `packages/tools/src/profile/paired-conditions.ts::IDLE_MIN`

The least idle share of the machine, 75%, a sample may start or end at without being contaminated.

### `packages/tools/src/profile/paired-conditions.ts::IDLE_WAIT_MS`

The longest the runner waits before a pair for the machine to reach `IDLE_MIN`, 60 seconds; it then measures anyway, and the readings around each worker still flag what the wait did not reach.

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

macOS `pmset -g therm`: `elevated` under a CPU speed or scheduler limit below 100 or a recorded thermal or performance warning above 0, else `nominal`. Empty output is `unknown`. Linux's state is `linuxThermal`'s.

### `packages/tools/src/profile/paired-conditions.ts::LinuxThermalReading`

What sysfs says of the machine's heat at one moment: the sum of every core's `thermal_throttle` counters, whether any thermal zone is at or above one of its passive trip points, and each cpufreq policy's `scaling_max_freq`. A part sysfs does not expose is null, or no caps.

### `packages/tools/src/profile/paired-conditions.ts::readLinuxThermal`

Reads a `LinuxThermalReading` under a sysfs root (`/sys` unless a test names another). A zone counts only when it reports its temperature and has a passive trip point. The current frequency is never read: a governor lowers it on an idle core with no heat at all.

### `packages/tools/src/profile/paired-conditions.ts::linuxThermal`

The Linux thermal state of a reading: `elevated` when a throttle counter rose since the previous reading, a zone is at or above its passive trip point, or a policy's frequency cap differs from the run's first reading; `unknown` when nothing is readable, which is recorded and flags nothing; else `nominal`.

### `packages/tools/src/profile/paired-conditions.ts::parseCommandRows`

Reads `ps -axo pid=,ppid=,pri=,args=`. The background class is read only on macOS.

### `packages/tools/src/profile/paired-conditions.ts::busyProcesses`

The cargo, rustc, tsrs, vitest, benchmark-worker and native-call-worker processes that are not in the background class, not a language server (`--lsp`, which an open editor keeps running between requests), not the run itself, an ancestor of it or one of its workers, each command cut to 120 characters.

### `packages/tools/src/profile/paired-conditions.ts::contamination`

The reasons a reading contaminates a sample, empty when it doesn't: idle below `IDLE_MIN`, memory pressure `warn` or `critical`, thermal `elevated`, and each busy process. An `unknown` reading is recorded but is no reason.

### `packages/tools/src/profile/paired-conditions.ts::conditionsReader`

The machine's reader for one run. Each call reads idle over one second (`idlePercent`), load, memory pressure, the thermal state and busy processes. On Linux the thermal state is `linuxThermal` against the reader's first reading and its previous one, so a run keeps one reader, and the readings before and after a worker frame that worker's window.

### `packages/tools/src/profile/paired-conditions.ts::IdleWait`

What a wait for idle came to: whether the machine reached the idle share asked for, the last idle share read, and the milliseconds waited.

### `packages/tools/src/profile/paired-conditions.ts::waitIdle`

Waits up to `IDLE_WAIT_MS` for the machine to be `IDLE_MIN` idle with no live Infigraph watcher on any of the measured trees (`waitForIdle` in `scripts/ci/arena-benchmark-idle.mjs`), and says what it came to rather than failing.

### `packages/tools/src/profile/paired.ts::PairedOptions`

A paired run: its versions, its comparisons, each `<other>/<base>` (every version against the first unless named), grammars (every stable grammar unless named), worker kinds (every kind without forced collection unless named) or else the rows it decides (`--rows`, which choose the kinds), whether to add the forced-collection work (asked for when the rows name `matchedPipelineMs`), the identity version (the base unless named), an A/A pair count for a run of the first version alone, the addons' profile (the first version's stamp unless named), the output directory, whether to hold peers on macOS, the CPUs to pin workers to on Linux, whether to take diagnostic runs, the grammars to take CPU profiles, trajectories and native call counts on, and the bootstrap seed.

### `packages/tools/src/profile/paired.ts::PairedSeams`

What a test may stand in for: spawning a worker or a native calls run, the host's platform, isolated cores and memory, the noise-floor history file, reading the machine, the gate and the build path it gives, fingerprinting and its comparison, the check that the runner itself is built, the master reference, a grammar's host install size, an addon's engine stamp, and the wait for idle before a pair.

### `packages/tools/src/profile/paired.ts::Receipt`

One worker as run: version label, the comparison its pair belongs to (none for calibration and for an A/A run's pairs), kind, grammar, pair (−1 for calibration), whether it is an A/A pair, its order in the pair, batch count, the minimum batch count of its kind and grammar (absent on a receipt written before it existed, which counts as one), start and end, the milliseconds waited for idle before it (the pair's wait on the pair's first worker, else 0), the readings before and after, the contamination reasons, the CPUs it was pinned to, its largest resident set and its result file.

### `packages/tools/src/profile/paired.ts::RowSummary`

One row in one comparison, named `<other>/<base>`: its unit, the median value each side held over the clean pairs, the clean pair ratios, their median and bootstrap range (none when no pair gave a ratio), the noise floor of its history and the band it was decided at, and its decision. A row is decided on every clean pair its series ran (`decideRow`). When the closing A/A control widens the band so that the row is no longer decided the same way, its decision is inconclusive, with its floor and band the widened ones, and `demoted` keeps the decision the control took away.

### `packages/tools/src/profile/paired-rows.ts::RowValues`

One pair's median batch value of one row on each side.

### `packages/tools/src/profile/paired-rows.ts::Pair`

One A/B pair as the runner reads it: each row's values (`RowValues`) and the reasons it is contaminated, none for a clean one.

### `packages/tools/src/profile/paired-rows.ts::Floor`

A row's noise floor (none when neither grammar has A/A pairs) and whether it is borrowed from the grammar the kind's A/A pairs measured.

### `packages/tools/src/profile/paired-rows.ts::valuesOf`

The kept rows of the base worker's result, each with its median batch value on both sides.

### `packages/tools/src/profile/paired-rows.ts::ratioOf`

The other side over the base, or none when either value is zero or below.

### `packages/tools/src/profile/paired-rows.ts::floorOf`

The floor of one row from the history: its own grammar's, else the same row's on the grammar the kind's A/A pairs measured, marked borrowed. Each is taken over the ratios measured under the minimum batch count `minimumOf` gives for that grammar: the policy's in a live run, the receipts' in a run decided again.

### `packages/tools/src/profile/paired-rows.ts::PairTally`

A series' pairs: the clean ones' values and ratios per row, the rows seen and those that gave no ratio, and the reasons of the contaminated ones. `add` answers whether the pair was clean; a second contaminated pair contaminates the series. The live run and a finished run decided again fill the same tally.

### `packages/tools/src/profile/paired-rows.ts::rowSummaries`

One `RowSummary` per row the tally saw, each decided on every clean pair with the floor given; a row with no ratio or no floor is `inconclusive`, and every row of a contaminated series is `contaminated`.

### `packages/tools/src/profile/paired-rows.ts::rechecked`

A decided row checked again against the floor after the closing A/A control: unchanged when it is decided the same way, else `inconclusive` with the widened floor and band and `demoted` keeping the decision taken away.

### `packages/tools/src/profile/paired-rows.ts::valueTable`

Each version's values of each row over the clean pairs of every comparison it ran in, and their medians.

### `packages/tools/src/profile/paired-redecide.ts::RowChange`

A row whose decision differs between a finished run's summary and the same run decided again, with the pairs each rested on.

### `packages/tools/src/profile/paired-redecide.ts::redecide`

Decides a finished run's rows again under the current sampling policy, from its `summary.json`, `receipts.json`, and raw results, measuring nothing. The noise floor is the history entries from before the run's first worker (`noise-history.jsonl` beside the receipts, or the machine's own for a local run) and the run's own A/A pairs, computed from their receipts, so what a later run appended changes nothing. Each comparison's rows take the floor as it stood before their first pair and are checked again with the floor at its last receipt, as the run itself did. It refuses a pair with one side missing or doubled, a row of the summary no receipt holds, and an output directory that is the run's own. A series that stopped short of `PAIRS_MAX` cannot be run on, so a `slower` row on a borrowed floor there reads `inconclusive`. Writes `summary.json` and `summary.md`, the latter opening with the decisions that changed, and returns those changes.

### `packages/tools/src/profile/paired.ts::ControlSummary`

One row's A/A ratios on one version, the base of the comparisons they bracket, clean and contaminated apart, and the noise floor of the clean ones (none when none is clean).

### `packages/tools/src/profile/paired.ts::PairedSummary`

A run's result: CPU, node, V8, profile and pinned CPUs, the build path the gate agreed on, the versions and each tree's fingerprint before the run (with each grammar's host install in bytes when the library kind ran), every row, each version's median value of each row over its clean pairs in every comparison it ran in, the A/A control, the contaminated series with their reasons, the identity version with the entries where it differs from the base and what each version holds on them, the identity mismatches, the diagnostic runs, each version's median largest resident set per kind and grammar, over every worker of that version, calibration and A/A runs included, the CPU profiles taken and where each went, the trajectory runs (`TrajectorySummary`), the native calls runs, and the trees that changed during the run.

### `packages/tools/src/profile/paired.ts::run`

Measures built trees in interleaved pairs, every worker capped at half the machine's memory (`runCapped`). It refuses to start while a `NAPI_RS_` variable is set, since the addon loader would honour it in every worker and no version would load its own tree's addon, and refuses an A/A pair count other than a positive whole number and a seed other than a whole number. It resolves the output root against the working directory, checks the runner is built, gates and fingerprints the trees, sizes each tree's host install when the library kind runs (so a refusal there costs no measurement) and reads the engine stamp of each tree's stable addons (`hostAddonStamp`), refusing a tree whose addons carry more than one and naming each stamp with its grammars, since one library worker loads them all into one process, which maps one engine, holds peers if asked, then calibrates each calibrated kind and grammar on the base of every comparison (a rust-only kind runs on rust, when rust is among the grammars; the other kinds take one measurement). A comparison is `<other>/<base>`, named by `--versus`, or else each version against the first; every version must be in one, and no version is compared with itself or a comparison named twice. Each comparison's pairs take the count calibrated on its base, and their result files a directory of their own, so two comparisons sharing a base never write one file. A run given rows takes only the kinds `kindsOfRows` gives, hands every worker the rows, refuses with exit 2 after calibration a row no calibrated worker reported and no uncalibrated kind declares (`rowName`), and keeps only the named rows in its pairs and A/A controls; it refuses kinds named beside rows. An A/A run, which takes no comparison, times that many pairs of the first version against itself. An A/B run takes each comparison in turn: one A/A control pair of its base per kind on that kind's first planned grammar, then the other against the base, pair order alternating, three pairs at first and more under the sampling policy, each row's band widened by its noise floor over the earlier history and this run's clean A/A pairs so far (its own grammar's floor, else the same row's floor on the grammar the kind's A/A pairs measured), which are appended to the history once the run ends with every base's tree unchanged, every worker pinned as `pinnedCpus` says, each series running on while a rated, floored row of its worker does not settle on its pairs so far (`settles`) and each row decided at the end on every clean pair the series ran (`decideRow`), a row with no floor at all left inconclusive and asking for no more pairs, then a second control pair of its base, after which each decided row is checked again against its band widened by that pair and demoted to inconclusive when the wider band no longer decides it the same way. With diagnostic runs asked for, each kind and grammar then runs once more for each version; those runs join no receipt, row or identity check (`diagnostics.json` and the summary's own section). With CPU profiles asked for, each kind the run measures on a named grammar then runs once more for each version with the profiler on over its timed window (`measure`), into `profiles/<kind>-<grammar>-<version>.cpuprofile` of the output, its result beside it, joining no receipt, row or identity check either; a grammar the run does not measure is refused before any worker starts. With trajectories asked for, each calibrated kind the run measures on a named grammar then runs once more for each version, `TRAJECTORY_BATCHES` timed batches with a reading after each, into `trajectories/<kind>-<grammar>-<version>.json` of the output, joining no receipt, row or identity check either, under the same refusal. With native calls asked for, the corpus batch on each named grammar then runs once more for each version in each edit mode (`measureCalls`), into `calls/` of the output, joining no receipt, row or identity check either, under the same refusal. A row one of whose values is zero or below has no ratio: it stays inconclusive and asks for no more pairs. Before each pair, A/A or A/B but not a calibration, it waits for the machine to idle (`waitIdle`) and measures whatever the wait came to, reading the machine afresh for the pair's first worker. A contaminated pair is kept and replaced once; a second contaminates the series. Receipts are written after every worker. A worker that fails, a worker killed at the cap among them, ends the run with exit 2 and no summary, naming the worker's kind, version label and grammar. Exit 1 when the identity rule finds a mismatch (`judgeIdentity` over every worker) or a tree changed during the run; else 0.

### `packages/tools/src/profile/paired.ts::summaryMarkdown`

The run's summary as Markdown: CPU, builds, the build path and the master reference's commit first, a "Not like for like" section before any table when an identity mismatch was found or a tree changed, the entries where the identity version differs from the base when it does, then the rows (a row measured by each version's own sampler carrying its kind's label, with a note that it gates nothing, and a demoted row naming the decision it had before the closing A/A control), the times and then the memory by grammar (a ratio and range per comparison, a value per version), the A/A control by version, the largest resident sets (a column per version), the contaminated series, the CPU profiles, the native calls (`callsTable`), the diagnostic runs and each tree's fingerprint, with each grammar's host install when the library kind ran.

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

`semmetree tool paired-reference`: runs the steps that prepare the reference, then builds the addons of the stable grammars the tree itself lists. It refuses a profile the native profile flags do not name before any step, so a mistyped profile never moves the reference tree. It is the one place the runner builds anything, and never during a run.

### `packages/tools/src/profile/paired.ts::RowDecision`

A `Decision` as a row words it: a row measured in bytes says `larger` and `smaller` where a timed row says `slower` and `faster`.

### `packages/tools/src/profile/paired-kinds.ts::WorkerKind`

One workload a paired worker measures, in a process of its own: `corpus` (parse, render, edit, release, query, whole read and the leaf-text phases), `built` (the built side's batch), `construction` (the Rust construction cases, then the parsed long list after them), `list` (the parsed long list alone), `commented-list` (one rust list of 800 to 6400 parsed names, each led by a comment, placed in reverse into a built array expression, its build and render timed), `update` (one parsed rust file of 800 and of 6400 functions edited in place with `$update`, each edit timed alone by what stood before it: the first rename after the read, a rename of an untouched item, a repeated rename, a reverse, a print, a rename and a reverse after the print, and a reverse as a second read's first edit), `last-slot` (the last of the twelve slots of each of 2000 parsed rust methods written by its setter and by a draft, a row for each), `modifiers` (a rust function with two listed modifiers built by the portable builders, the modifiers named in the structure, by the steps behind a function kept in a variable, and by steps written out at each call, a row for each), `render` (every parity render fixture's input), `hydration` (each corpus entry parsed into arena records and its root rendered, through the addon), `memory` (the retained population), `held-read`, `held-unread`, `held-dropped` (every corpus entry parsed and held, read or not, or read and dropped), `rebuilt-flat`, `rebuilt-nested` (one parsed list rebuilt item by item, at the root or inside one item's body as well), `validation` (a pass of each validation bucket by the version's own validators) and `library` (the resident set after loading one grammar, then every grammar).

### `packages/tools/src/profile/paired-kinds.ts::HeldMode`

How a held-tree kind holds its trees, as `held-trees.mjs` names the modes.

### `packages/tools/src/profile/paired-kinds.ts::RebuiltShape`

Which of `list-rebuild.mjs`'s shapes a rebuilt kind rebuilds.

### `packages/tools/src/profile/paired-kinds.ts::KindTraits`

What the run loop needs to know of a kind: the one grammar it measures if it measures only one, whether it times a calibrated window of batches or takes one measurement, whether it forces collection (and so stays out of a run unless asked for), the unit of its rows, for a held-tree kind its mode, for a rebuilt kind its shape, whether it runs only when named, whether its rows are steps named `<kind>:<step>`, the fixed rows it reports, and, for a kind measured by each version's own sampler, the label its rows carry.

### `packages/tools/src/profile/paired-kinds.ts::MINIMUM_BATCHES`

The fewest batches a calibrated worker of a kind runs on a grammar, whatever the calibration gave: typescript's built workers run 18. In arena storage a collector pass that finalizes dead arena handles lands in every sixth batch of those rows, so a window of five to seven batches puts its median on whether the pass fell inside; eighteen batches hold three passes, which keeps the pass in every sample.

### `packages/tools/src/profile/paired-kinds.ts::minimumBatches`

The count a calibrated worker of a kind on a grammar is held to at least: its `MINIMUM_BATCHES` entry, or 1.

### `packages/tools/src/profile/paired-kinds.ts::KINDS`

Every worker kind's traits, in the order a run takes them.

### `packages/tools/src/profile/paired-kinds.ts::selectedKinds`

The kinds a run names, refusing an unknown one, or with none named every kind that forces no collection and runs without being named, plus the forced-collection kinds when forced collection is asked for. The validation and library kinds run only when named.

### `packages/tools/src/profile/paired-kinds.ts::grammarsOf`

The grammars of a run a kind measures: all of them, or only its own when it has one.

### `packages/tools/src/profile/paired-kinds.ts::rowName`

The name a worker's row goes by among a run's rows: its last part, behind `<kind>:` for a kind whose rows are steps (construction, validation), so one name covers that step in every case or bucket.

### `packages/tools/src/profile/paired-kinds.ts::stepKindOf`

The kind a `<kind>:<step>` row names, or undefined for a row with no `:`. A name before the `:` that is no kind whose rows are steps throws, listing the kinds that have them.

### `packages/tools/src/profile/paired-kinds.ts::fixedRowKindOf`

The kind whose fixed rows include the row (`render`, `hydration`, `library`), or undefined.

### `packages/tools/src/profile/paired-kinds.ts::kindOrder`

The given kinds in `KINDS` order, each once.

### `packages/tools/src/profile/paired-inputs.ts::namedKinds`

A render input with its kind ids replaced by the kind names `names` gives them, for the digest that says two versions rendered the same input. A grammar change that adds a symbol renumbers every kind after it, so two trees hold one source under different numbers. Each tree names its own input by its own `KIND_NAMES`. A kind id is held by `$type`, by a number in a `_slot` value or its array, and by a layout entry's `leading`, `trailing` and `separator`; a layout entry's `item` is an index and stays. A number no kind has stays too, so a mistake here makes two inputs differ rather than match. The render workload's output identity is compared as before.

### `packages/tools/src/profile/paired-workloads.ts::EntryHashes`

One entry's output: the hash of its render, absent when the batch skipped the renders, and of each edit's render, by member key.

### `packages/tools/src/profile/paired-workloads.ts::Sample`

One batch or measurement: each row's value, the output identity every sample of its part must repeat, the part it belongs to when it repeats the window's output, the facts of the whole batch that versions must agree on, the digests of the inputs it read, which every version must share with the base, the entry hashes (computed only for the first sample of a part) and the release of what it holds.

### `packages/tools/src/profile/paired-workloads.ts::Workload`

How a kind is measured. A calibrated one has a warmup batch (its own sample unless it names one, with a least number of batches), the timed sample (which may be asynchronous), and samples taken after the window. The others have a warmup, if any, and one measurement.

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

The worker kinds a run's rows need, in `KINDS` order: a step row's kind (`stepKindOf`), a fixed row's kind (`fixedRowKindOf`), and the corpus and built kinds as `workersOf` sorts the remaining names.

### `packages/tools/src/profile/paired-workloads.ts::workload`

The workload of a request's kind, over the batch modules (`corpus-batch.mjs`, `built-text.mjs`, `construction-cases.mjs`, `commented-list.mjs`, `update-in-place.mjs`, `last-slot.mjs`, `held-trees.mjs`, `list-rebuild.mjs`). The commented-list kind builds and renders each of its lists once a batch, each list's rendered digest among the facts versions must agree on. The update kind edits each of its lists once a batch, a row for each step of each list, the digest of the two prints its edits leave among those facts; it runs only when named. The last-slot kind writes one slot of each of its methods each way once a batch, a row for each way, the digest of what they print among those facts; it too runs only when named. So does the names kind (`plain-names.mjs`), which builds plain names alone with the direct and the portable builder, a row for each, and the modifiers kind (`modifier-steps.mjs`), which builds a function with listed modifiers, a row for each way to name them; a version without the steps names them in the structure in all three. The corpus kind skips the renders and edits no named row times (`corpusPhasesOf`). The corpus kind with forced collection, when it renders, times the pipeline again, count batches after two settled GCs (`matchedPipelineMs`), so every version starts that window just after its dead trees are reclaimed. The construction kind times every case once a batch, in an order rotated by batch, then the long list after the cases (`longList.`) unless rows are named; its entries are the cases and that list. The render kind renders every parity render fixture's input with the version's engine, the inputs' digest among the facts versions must agree on. The hydration kind parses each corpus entry into arena records through the version's addon, on a fresh native engine each batch, and renders its root; the entries that refuse are left out once, before the window. The validation kind runs the version's own validation sampler from its `dist`, one pass of each bucket a batch, each bucket's `bucketFingerprint` as its entry and the corpus digest among the facts. The library kind reads the resident set after a collection, first with its grammar's engine loaded and a sample parsed and rendered, then with every stable grammar's. Memory, held and rebuilt kinds report heap used, external and resident-set deltas in bytes, heap and external apart. A rebuilt kind, under arena storage, also reports the bytes of arena chunks its rebuilds added, and its facts hold the render of the last root, so two versions must rebuild the same list. Every engine comes from the caller, which creates each on first use and disposes it at the end: a kind that needs none creates none, and the names and modifiers kinds ask for the portable one as their second.

### `packages/tools/src/profile/paired-workloads.ts::PlainNamesModule`

What the names kind reads of its batch module, `plain-names.mjs`.

### `packages/tools/src/profile/paired-workloads.ts::ModifierStepsModule`

What the modifiers kind reads of its batch module, `modifier-steps.mjs`.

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

What one worker of a version held for a kind and grammar: its entry hashes and batch facts, and the digests of the inputs it read.

### `packages/tools/src/profile/paired-identity.ts::IdentityMismatch`

A version's keys of one kind and grammar that hold other values than they must, and what they were held against: the identity version, the version's own first run, or the same tree read in object storage.

### `packages/tools/src/profile/paired-identity.ts::DifferingEntry`

A key where the identity version differs from the base, with its kind and grammar.

### `packages/tools/src/profile/paired-identity.ts::IdentityVerdict`

The identity version, the keys where it differs from the base, how many of them each version holds at the identity version's value and at the base's, and the mismatches.

### `packages/tools/src/profile/paired-identity.ts::FIRST_RUN`

What a mismatch between runs of one version is held against.

### `packages/tools/src/profile/paired-identity.ts::judgeIdentity`

The output-identity gate over every worker of a run. Every run of a version must hold its first run's values. For each kind and grammar, every version must hold the identity version's value of every key, a missing key included, except that where the identity version differs from the base a version may hold the base's instead. A tree read in arena storage must also equal the same tree read in object storage on every key. Every version must hold the base's inputs, with no fallback: a version that read other render fixtures or another validation corpus measured another workload. A mismatch lists every key a version differs on against one tree, though two checks find them. Throws when the identity names no version.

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

Runs a command with stdout ignored and stderr kept, reading every 100 ms the resident sets of its process and every process under it (`/proc/<pid>/task/*/children` and `/proc/<pid>/status` where there are, as on the CI runners, `ps` elsewhere), and the first time their sum passes the cap killing each of them. So a worker run under `perf` or `taskset` is held to the cap and killed with its wrapper.

### `packages/tools/src/profile/paired-launch.ts::pinnedCpus`

The CPUs every worker of a run is pinned to: the list `--cpus` names, else on Linux the isolated cores when the kernel lists some, else none. Throws on `--cpus` off Linux, and on a value that is not a CPU list.

### `packages/tools/src/profile/paired-launch.ts::workerCommand`

The command that starts a worker with node: under `taskset -c` when pinned, and the whole under `perf stat -e instructions,context-switches -x,` for a diagnostic run.

### `packages/tools/src/profile/paired-launch.ts::Counters`

Instructions retired and context switches, each `null` where it was not counted.

### `packages/tools/src/profile/paired-launch.ts::parsePerf`

The counters of `perf stat -x,` output: each event's counts summed over the PMUs that counted it, whatever its modifier, and `null` when no line holds a number.

### `packages/tools/src/profile/build-instructions.ts::buildInstructions`

The processor instructions two built checkouts need to build a grammar's corpus back from its portable reads. A process parses the corpus once and builds it `rounds` times, a second one builds it no times, and the difference over the rounds is one round's count, without the start, the parse and the reads. The checkouts take turns, and each is measured `pairs` times. Only sources that both build whole are used, so a checkout that builds more isn't charged for it; `undefined` where they have none in common. A count of instructions hardly moves with other work on the machine, where a time can double, so it compares two versions of the generated build in half a minute. It says nothing of cache misses or of how long the build takes.

### `packages/tools/src/profile/build-instructions.ts::BuildInstructions`

One grammar's result: the corpus sources used, each checkout's counts per round, and the ratio of their medians.

### `packages/tools/src/profile/build-instructions.ts::BuildInstructionsOptions`

The two checkouts, both with their packages and addons built, the grammars, and how often to measure and to build.

### `packages/tools/src/profile/build-instructions.ts::instructionsRetired`

Runs node with the given arguments and returns the instructions its process retired and what it printed: from `/usr/bin/time -l` on macOS and `perf stat` on Linux (`workerCommand`). Throws where neither counts them.

### `packages/tools/src/profile/build-instructions.ts::run`

The command: prints one line per grammar with the counts of both checkouts and their ratio, and returns 0. It judges nothing, since what a change may cost is the reader's decision.

### `packages/tools/src/profile/paired.ts::Diagnostic`

One diagnostic run: version, kind, grammar, batch count and pinned CPUs; its counters, whether they cover the whole process (under `perf stat`) or the timed window (`process.resourceUsage()` where there is no `perf`, which gives context switches alone), what was unsupported, and its result file (none when nothing ran).

### `packages/tools/src/profile/paired.ts::TrajectorySummary`

One trajectory run in the summary: the version, kind and grammar, the file holding its readings, its batch count, its first and last readings, the largest resident set it read, and each collection kind's mean count and milliseconds per batch.

### `packages/tools/src/profile/hold-peers.ts::MAC_STATE_DIR`

The tool's state directory on macOS, `~/Library/Caches/semmetree`: the peer hold's ledger and the paired runner's noise-floor history live in it.

### `packages/tools/src/profile/paired-history.ts::NoiseEntry`

One clean A/A ratio of a row: when it was measured, on which CPU, for which grammar and row, and the minimum batch count of its kind and grammar (absent on a ratio written before the minimum existed, which counts as one).

### `packages/tools/src/profile/paired-history.ts::HISTORY_PAIRS`

How many of a row's latest A/A ratios its noise floor is taken over, twenty.

### `packages/tools/src/profile/paired-history.ts::noiseHistoryPath`

The machine's noise-floor history, one JSON entry a line: beside the peer hold's ledger on macOS, in `~/.cache/semmetree` elsewhere, and in the run's output directory in CI (`CI` set), where a host changes from job to job and only the run's own ratios mean anything.

### `packages/tools/src/profile/paired-history.ts::readNoiseHistory`

A history file's entries in the order written, empty when there is none.

### `packages/tools/src/profile/paired-history.ts::appendNoiseHistory`

Appends entries to a history file, creating its directory.

### `packages/tools/src/profile/paired-history.ts::rowFloor`

A row's noise floor over its last `HISTORY_PAIRS` ratios for a grammar, or `null` when the history holds none. Only ratios measured under the same minimum batch count pool, since a ratio over fewer batches is noisier than one over more.

### `packages/tools/src/profile/reference-summary.ts::ReferenceSummary`

The corpus reference over one or more copies: the semmetree commits measured, each tool's version or build profile and node's, the output differences found, each corpus's grammar and fidelity, a row per CPU and corpus, and tree-sitter's tree memory per corpus. A corpus's fidelity is the files and bytes its parser admitted out of those fetched, and the admitted files whose unedited render differs from their source (the most any semmetree process found). A row holds the corpus's grammar, fidelity, commit, files, bytes and copies; each semmetree phase's median process milliseconds (keyed `<storage> <row>`), including query, text read and text reread, which carry no rate; MB/s for parse, render, edit and whole read, and each tool's, oxlint's net of its startup; where oxfmt and oxlint ran, each of those four phases over each tool as the median of the per-round ratios with its bootstrap range (`<storage> <row> / <tool>`) and oxlint's startup and own reported time; each process kind's peak resident set; and, when they ran, the walk and deep-read figures per visible node with their ratios.

### `packages/tools/src/profile/reference-summary.ts::referenceSummary`

Reads each copy's run directory (`runs/receipts.json` and the results it names, `runs/*.admitted.json`, `refs.json`, `runs/*-walk-memory.json`) and groups every process by CPU model and corpus, keyed by copy and round, so a ratio pairs a semmetree process with the tool's of the same round in the same copy (`bootstrapMedianRange`, a fixed seed). A corpus's grammar and admission come from its admitted manifest, so a corpus with no admitted file has its fidelity and no row. An output difference is a process whose output signature differs from the first of its family (semmetree's object and arena storage are one family, each other tool its own) across rounds and copies, deep-read and walk counting different visible nodes, or tree-sitter's memory differing between copies; a render that differs from its source is fidelity, not a difference. Throws when a corpus's files, bytes, commit or admission differ between copies, or a result's corpus has no admitted manifest.

### `packages/tools/src/profile/reference-summary.ts::referenceMarkdown`

The reference summary as Markdown: what was measured and how, the output differences, then a section per grammar: each corpus's fidelity, then per CPU the MB/s table by corpus and phase (with the formatter ratios where those tools ran), the query and text-read milliseconds, the per-corpus tool table, and the walk and deep-read tables when they ran; then tree-sitter's tree memory for the grammar's corpora.

### `packages/tools/src/profile/reference-summary.ts::summarizeReference`

Summarizes the copies into the Markdown file named and `summary.json` beside it, prints the Markdown and appends it to `$GITHUB_STEP_SUMMARY` when that is set; 1 when any output difference was found, else 0. The script's entry point, `<out.md> <copy dir>...`, which the corpus reference workflow runs from the built tools package.

### `packages/tools/src/profile/paired-memory.ts::ARENA_FIGURES`

The figures the engine reports about its built arena that have a ceiling, each with the field of `arenaMemory()` it is read from: the bytes of its chunks, and of them the bytes of their count tables. The engine reports no bytes by class of chunk, so none has a ceiling of its own.

### `packages/tools/src/profile/paired-memory.ts::ArenaFigure`

The name of one of those figures, as a worker's rows carry it (see `ARENA_FIGURES`).

### `packages/tools/src/profile/paired-memory.ts::ArenaCeilings`

The most bytes each figure may be. A figure without one is read and not judged.

### `packages/tools/src/profile/paired-memory.ts::HELD_CEILINGS`

The ceilings of the held rows, by grammar, the same for all three held modes. Each is the measured figure exactly, not a rounded one, and only comes down: a change that shrinks a figure lowers its ceiling, and one that grows it fails the run. They are amounts and not multiples of the source bytes, because the corpora are 0.7 to 15 KB of source and one chunk's allowance held every count table without any multiple. A grammar with no entry is measured and not judged.

### `packages/tools/src/profile/paired-memory.ts::REBUILT_CEILINGS`

The ceiling on the arena chunk bytes of each rebuilt row. A rebuilt row has no corpus, and each ceiling is the measured figure exactly, identical in every worker, as the held rows' are. They only come down.

### `packages/tools/src/profile/paired-memory.ts::arenaValues`

A held row's values for the figures an engine's `arenaMemory()` reports; object storage reports none.

### `packages/tools/src/profile/paired-memory.ts::ArenaMeasurement`

What one worker reports for a reading: its kind, grammar, version, the storage it ran in, and its rows.

### `packages/tools/src/profile/paired-memory.ts::ArenaReading`

One version's figure for one kind and grammar: the largest any of its workers read, its ceiling, whether it is over it, and whether its version is held to the ceilings (`judged`). `bytes` is null and `unread` true where a worker reported no finite figure.

### `packages/tools/src/profile/paired-memory.ts::arenaReadings`

One reading for each held or rebuilt kind, grammar, version and figure. It takes each worker's own rows, not the pairs', because a pair holds only the rows its base tree reports. A held worker must report both figures and a rebuilt one its chunk bytes: an arena worker that lacks one, or reports one that is not a finite number, leaves the reading unread, which fails the run as an over-ceiling reading does, so a missing counter cannot pass as a clean run. A worker in object storage has no arena and yields none. `held` names the versions that fail the run with a figure over a ceiling, every version unless named: the ceilings are the ones of the code under test, and a reference tree built before one came down is over it. A missing figure fails the run whichever version lacks it.

### `packages/tools/src/profile/paired-memory.ts::arenaSection`

The summary's table of those readings, in bytes. A held row below its ceiling says so, so the ceiling gets lowered; a rebuilt row does not, since its ceiling is rounded up.

