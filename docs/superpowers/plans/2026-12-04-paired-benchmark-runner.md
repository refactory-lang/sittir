# Paired Benchmark Runner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** merged: Tasks 1–11 as #1354 (`afacf15ca`), 2026-12-08, and Task 13 as #1386 (`c14b3aec9`), 2026-12-11, with its ceilings (Step 5) as #1424 (`34fe8da61`), 2026-12-18. Task 12 is dropped. Open: Task 11's next pull request, just before reading a node's fields in native code. § History has the status as it was kept while the runner was built.

**Goal:** Build `semmetree tool paired-refs`, one TypeScript runner that measures already-built trees in interleaved A/B process pairs under a fixed sampling policy, locally and in CI, and retire the Python harness.

**Architecture:** The runner lives in `packages/tools/src/profile/` beside `bench-storage`, as flat `paired-*.ts` files. It reuses the existing checks:
- `staleBuilds` and `nativeBuildFreshness` for freshness;
- `holdOnePath` for one build path;
- `capture` and `verify` for fingerprints;
- `holdPeers` and `processTable` for isolation;
- `waitForIdle`'s threshold.

Its worker imports the corpus and built batches from `scripts/ci/paired-refs/` by URL, so the old CI harness and the new runner time the same code until Task 10 moves it.

**Tech Stack:** TypeScript (ESM, `.ts` imports), Node 26+, plain `node` on `dist`, vitest from the repo root, `tsrs` for builds.

**Spec:** `docs/superpowers/specs/2026-12-04-paired-benchmark-runner-design.md` (approved by the user 2026-12-04).

**Executor:** smtree-brainstorm, inline (the user, 2026-12-04), on branch `feat/paired-runner` from origin/master in brainstorm's own locked tree, `scratchpad/wt-brainstorm`, for Tasks 1–9. Tasks 10 and 11: smtree-prototype, inline (the user's queue, 2026-12-07), on the same branch in `scratchpad/wt-arena-crossing`. The main checkout stays on master for doc commits.
- There is no stability study (spec § Decided). Tasks 1–7 build the runner's core and its CI A/A job; Tasks 9–11 follow at once. The view PR's split built rows come with master once it merges.

## Global Constraints

- **Protocol constants** (spec § Decided): `WINDOW_MS = 2000`, `WARMUP_MS = 2000`, `DELTA = 0.02`, `PAIRS_START = 3`, `PAIRS_STEP = 2`, `PAIRS_MAX = 9`, `IDLE_MIN = 75`. One A/A pair at each end of an A/B run.
- **No Python.** The runner and its summary are TypeScript, and workers run with plain `node --expose-gc` on `dist`, never tsx.
- **One harness measures every version:** the runner's own tree. A measured tree contributes only its `packages/<grammar>/dist` and addons.
- **The runner never builds, installs, clones or regenerates a measured tree.** It refuses a stale or mismatched one with the first reason.
- **Raw samples and receipts are always written.** No sample is dropped for contamination or for its result.
- **Glossary rules:**
  - hand-written source under `packages/tools/src/` carries no explanatory comments;
  - each exported declaration gets its entry in `docs/glossary/packages-tools-src-profile.md` (or `packages-tools-src.md` for `built.ts`) in the same commit;
  - `semmetree tool glossary-keys` must not rise.
- **No spec, plan, PR or task numbers** in code, glossary or commit-visible docs.
- **Commits:** pathspec commits only. Check first, then commit in a separate call.

## Review Focus

1. **A measured tree edited during the run** (a peer saves a file in it): the run fails after the last sample, naming the tree whose fingerprint moved. Task 6 pins it.
2. **Versions built under different profiles or configurations** (a `gate` addon against a `release` one, or one RUSTFLAGS changed): refused before any worker starts, naming the tree, grammar and reason. Task 2 pins it.
3. **A worker that exits non-zero mid-run:** the run stops with the worker's stderr. Receipts written so far stay on disk, and no summary claims a decision. Task 5 pins it.
4. **A machine contended for the whole run:**
   - each contaminated pair is replaced once;
   - a row with more than one contaminated pair is reported `contaminated`;
   - the run ends, never looping, with every sample kept.

   Task 5 and Task 6 pin it.
5. **A version whose renders or edits differ from the base:** the run exits 1, the summary lists the differing grammar and kind, and the timing tables are still written but headed as not like for like. Task 5 pins the exit and the list; Task 6 pins the heading.

---

### Task 1: The statistics and the sampling policy

**Files:**
- Create: `packages/tools/src/profile/paired-statistics.ts`
- Test: `packages/tools/tests/paired-statistics.test.ts`
- Modify: `docs/glossary/packages-tools-src-profile.md`

**Interfaces:**
- Consumes: `median(values: readonly number[]): number` from `packages/tools/src/profile/storage-common.ts`. It stays there, and this module imports it.
- Produces:
  - `export const DELTA = 0.02; export const PAIRS_START = 3; export const PAIRS_STEP = 2; export const PAIRS_MAX = 9;`
  - `export type Decision = 'slower' | 'faster' | 'equal' | 'inconclusive' | 'contaminated';`
  - `export function bootstrapMedianRange(values: readonly number[], seed: number, resamples?: number): { readonly low: number; readonly high: number }`: a seeded resample of the median, 2.5th and 97.5th percentiles, with `resamples` defaulting to 10 000.
  - `export function decidePairs(ratios: readonly number[], delta: number): Decision`: the first-look rule.
  - `export function decideFinal(ratios: readonly number[], delta: number, seed: number): Decision`: the rule at `PAIRS_MAX`.
  - `export function morePairs(done: number, decision: Decision): number`
  - `export function noiseFloor(aaRatios: readonly number[]): number`: `exp(p95(|ln r|)) − 1`, with p95 by nearest rank.
  - `export function effectiveDelta(floor: number | null, declared?: number): number`: `max(declared ?? DELTA, floor ?? 0)`.

- [x] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { bootstrapMedianRange, decideFinal, decidePairs, effectiveDelta, morePairs, noiseFloor } from '../src/profile/paired-statistics.ts';

describe('the sampling policy', () => {
	it('decides on three pairs that agree outside the band', () => {
		expect(decidePairs([1.05, 1.04, 1.06], 0.02)).toBe('slower');
		expect(decidePairs([0.95, 0.96, 0.94], 0.02)).toBe('faster');
	});
	it('decides equal when every pair is inside the band', () => {
		expect(decidePairs([1.01, 0.99, 1.0], 0.02)).toBe('equal');
	});
	it('is inconclusive when pairs straddle a band edge', () => {
		expect(decidePairs([1.05, 1.01, 1.04], 0.02)).toBe('inconclusive');
	});
	it('adds two pairs at a time up to nine, and none once decided', () => {
		expect(morePairs(3, 'inconclusive')).toBe(2);
		expect(morePairs(7, 'inconclusive')).toBe(2);
		expect(morePairs(9, 'inconclusive')).toBe(0);
		expect(morePairs(3, 'slower')).toBe(0);
	});
	it('reports a final range across a band edge as inconclusive, never more pairs', () => {
		expect(decideFinal([1.05, 1.0, 1.04, 1.01, 1.03, 0.99, 1.06, 1.0, 1.02], 0.02, 7)).toBe('inconclusive');
		expect(decideFinal([1.05, 1.06, 1.04, 1.07, 1.05, 1.04, 1.06, 1.05, 1.03], 0.02, 7)).toBe('slower');
	});
});

describe('the noise floor', () => {
	it('is the 95th percentile of |ln r|, as a ratio', () => {
		expect(noiseFloor([1.01, 0.99, 1.0, 1.02, 0.98])).toBeCloseTo(Math.exp(Math.abs(Math.log(0.98))) - 1, 10);
	});
	it('widens the declared band, never narrows it', () => {
		expect(effectiveDelta(0.035)).toBe(0.035);
		expect(effectiveDelta(0.01)).toBe(0.02);
		expect(effectiveDelta(null)).toBe(0.02);
	});
});

describe('the bootstrap', () => {
	it('is reproducible for a seed and brackets the median', () => {
		const values = [1.02, 1.05, 0.99, 1.03, 1.04];
		const a = bootstrapMedianRange(values, 7);
		expect(bootstrapMedianRange(values, 7)).toEqual(a);
		expect(a.low).toBeLessThanOrEqual(1.03);
		expect(a.high).toBeGreaterThanOrEqual(1.03);
	});
});
```

- [x] **Step 2: Run them and see them fail**

Run, from the repo root: `pnpm vitest run packages/tools/tests/paired-statistics.test.ts`
Expected: FAIL, because the module doesn't exist.

- [x] **Step 3: Implement `paired-statistics.ts`**
  - The band is `[1 / (1 + delta), 1 + delta]`. A ratio is the other version's time over the base's, so above the band is `slower`.
  - `decideFinal` takes the median and `bootstrapMedianRange`:
    - a range wholly above the band is `slower`;
    - wholly below is `faster`;
    - wholly inside is `equal`;
    - anything else is `inconclusive`.
  - The PRNG is a seeded 32-bit generator (mulberry32 or the same kind), so a seed reproduces a range.
- [x] **Step 4: Run them again.** Expected: PASS.
- [x] **Step 5: Add a glossary entry for each export.** Then `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`. Expected: no rise.
- [x] **Step 6: Commit** `packages/tools/src/profile/paired-statistics.ts packages/tools/tests/paired-statistics.test.ts docs/glossary/packages-tools-src-profile.md`, with the message `feat(tools): the paired runner's statistics and sampling policy`.

### Task 2: The gate before measuring

**Files:**
- Modify: `packages/tools/src/built.ts` (`staleBuilds` takes a root)
- Modify: `scripts/ci/arena-benchmark-report.mjs::capture`, so its source section includes untracked files that aren't ignored
- Create: `packages/tools/src/profile/paired-gate.ts`
- Test: `packages/tools/tests/paired-gate.test.ts`
- Modify: `docs/glossary/packages-tools-src.md`, `docs/glossary/packages-tools-src-profile.md`

**Interfaces:**
- Consumes:
  - `nativeBuildFreshness(repoRoot, grammar, profile)` from `@semmetree/codegen` (native-binary-freshness.ts);
  - `holdOnePath(trees: { name: string; dir: string }[])` from `scripts/ci/paired-refs/build-path.mjs`, imported by `new URL('../../../../scripts/ci/paired-refs/build-path.mjs', import.meta.url).href`, the same depth from `src/profile` and `dist/profile`.
- Produces:
  - `export function staleBuilds(root?: string): string[]`, defaulting to the tools tree's root as today;
  - `export type NodeStorage = 'object' | 'arena';`
  - `export interface Version { readonly name: string; readonly tree: string; readonly storage: NodeStorage }`
  - `export function parseVersion(spec: string): Version`, reading `name=<tree>[@object|@arena]`;
  - `export async function gateVersions(versions: readonly Version[], grammars: readonly GrammarName[], profile: NativeProfile): Promise<void>`. It throws `Error` with the first reason, as `<version>: <grammar>: <reason>` or `<version>: stale TypeScript builds: <projects>`, and the build-path disagreement as `holdOnePath` words it.
  - `export function fingerprint(tree: string, into: string): void` runs `node scripts/ci/arena-benchmark-report.mjs capture <into>` with `cwd: tree`.
  - `export function sameFingerprint(before: string, after: string): void` runs `… verify <before> <after>` and throws if it fails.

- [x] **Step 1: Write the failing tests.** Build fixture trees in a temp directory the way `packages/codegen/src/scripts/__tests__/native-binary-freshness.test.ts` builds its stamps.
  - `parseVersion('feature=/t/a@arena')` → `{ name: 'feature', tree: '/t/a', storage: 'arena' }`; `parseVersion('m=/t/b').storage` → `'object'`; `parseVersion('nope')` throws `name=<tree>`.
  - `gateVersions` refuses two trees whose stamps differ in `profile` (`gate` against `release`), and the message names both trees.
  - `gateVersions` refuses a tree whose stamp records a different RUSTFLAGS, with `RUSTFLAGS changed since the build`.
  - `staleBuilds(tree)` reads the given tree, not the tools tree. A fixture with a source newer than its build info is listed.
- [x] **Step 2: Run them and see them fail.** `pnpm vitest run packages/tools/tests/paired-gate.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement.** `gateVersions` checks, in this order, and stops at the first failure:
  1. `staleBuilds(tree)` for each version;
  2. `nativeBuildFreshness` for each version and grammar;
  3. `holdOnePath` over all versions.
- [x] **Step 4: Run them again.** Expected: PASS. Then run `node --test scripts/ci/paired-refs/build-path.test.mjs` and `pnpm vitest run scripts/ci/arena-benchmark-report.test.mjs`. Expected: PASS, since `capture`'s new untracked-file lines change only the source section.
- [x] **Step 5: Add glossary entries for each export** (`built.ts` → `packages-tools-src.md`). Run glossary-keys. Expected: no rise.
- [x] **Step 6: Commit**, with the message `feat(tools): the paired runner refuses stale or mismatched trees`.

### Task 3: The worker

**Files:**
- Create: `packages/tools/src/profile/paired-worker.ts` (a process entry, spawned as `./paired-worker.js`, as `storage.ts` spawns its workers)
- Test: `packages/tools/tests/paired-worker.test.ts`
- Modify: `docs/glossary/packages-tools-src-profile.md`

**Interfaces:**
- Consumes:
  - `corpusBatch`, `builtBatch`, `hash`, `nonAsciiSources` from `scripts/ci/paired-refs/corpus-batch.mjs`;
  - `builtText` from `scripts/ci/paired-refs/built-text.mjs`;
  - `corpus-<grammar>.json` beside them.

  All are imported by URL, as `packages/tools/tests/re-edit-after-release.test.ts` does, and typed by a local interface in the worker.
- Produces:
  - `export type WorkerKind = 'corpus' | 'built';`
  - `export interface WorkerRequest { readonly tree: string; readonly kind: WorkerKind; readonly grammar: GrammarName; readonly storage: NodeStorage; readonly warmupMs: number; readonly count: number | null }`. A null `count` means calibrate.
  - `export interface WorkerResult { readonly count: number; readonly rows: Readonly<Record<string, readonly number[]>>; readonly cpu: { readonly userMicros: number; readonly systemMicros: number }; readonly wallMs: number; readonly signature: string; readonly cpuModel: string; readonly node: string; readonly v8: string }`
    - `rows` maps a row id, `<kind>.<times key>` (for example `corpus.parseMs`), to one time per batch.
    - `signature` is `hash` of the first batch's identity fields, as the corpus and built workers compute them.
  - The worker reads one JSON `WorkerRequest` from `argv[2]` and prints one JSON `WorkerResult` on stdout.

- [x] **Step 1: Write the failing test.** Spawn `node --expose-gc packages/tools/dist/profile/paired-worker.js` on this checkout (built), for `regex`, the smallest corpus, with `{ kind: 'corpus', storage: 'object', warmupMs: 200, count: 3 }`.
  - Assert: `count === 3`; every `rows[...]` has length 3; `cpu.userMicros > 0`; `signature` is a non-empty string.
  - Then with `count: null` and `WINDOW_MS` overridden by the environment variable `SMTREE_PAIRED_WINDOW_MS=300`: `count >= 1` and `wallMs` within 3× the window.
- [x] **Step 2: Run it and see it fail** (`pnpm build` first, then the vitest command). Expected: FAIL.
- [x] **Step 3: Implement the worker:**
  - load the grammar from `<tree>/packages/<grammar>/dist/index.js` and create an engine with `nodeStorage`;
  - warm up for `warmupMs` by time;
  - with a null `count`, calibrate the count so `count` batches take about `WINDOW_MS`. The calibration method is the implementer's choice (spec § Left to the builder);
  - read `process.resourceUsage()` before and after the timed batches, and record the difference;
  - dispose every root after each batch, untimed, as `corpus-worker.mjs` does;
  - no forced GC.
- [x] **Step 4: Run it again.** Expected: PASS.
- [x] **Step 5: Glossary entries, glossary-keys, then commit**, with the message `feat(tools): the paired worker times a calibrated window and its CPU time`.

### Task 4: The machine's conditions

**Files:**
- Create: `packages/tools/src/profile/paired-conditions.ts`
- Test: `packages/tools/tests/paired-conditions.test.ts`
- Modify: `docs/glossary/packages-tools-src-profile.md`

**Interfaces:**
- Consumes:
  - `processTable(): ProcessRow[]` from `./hold-peers.ts` (`ProcessRow.background` is true for a process in the background class);
  - `idlePercent(before, after)` from `scripts/ci/arena-benchmark-idle.mjs`, by URL.
- Produces:
  - `export const IDLE_MIN = 75;`
  - `export interface Conditions { readonly idle: number; readonly load1: number; readonly memoryPressure: 'normal' | 'warn' | 'critical' | 'unknown'; readonly thermal: 'nominal' | 'elevated' | 'unknown'; readonly busy: readonly string[] }`
  - `export function parseMemoryPressure(platform: NodeJS.Platform, text: string): Conditions['memoryPressure']`
  - `export function parseThermal(platform: NodeJS.Platform, text: string): Conditions['thermal']`
  - `export function busyProcesses(rows: readonly ProcessRow[], self: number): string[]`: the commands of processes matching `/\b(cargo|rustc|tsrs|vitest)\b/` or a `paired-worker.js` that isn't a descendant of `self`, and not `background`.
  - `export async function readConditions(self: number): Promise<Conditions>`: one-second idle, load, pressure, thermal, busy.
  - `export function contamination(c: Conditions): string[]`: the reasons, empty when clean. They are `idle <N>% < 75%`, `memory pressure <level>`, `thermal <state>`, `busy: <command>`. An `unknown` reading is recorded, never a reason.

- [x] **Step 1: Capture this Mac's real outputs as fixtures:** `sysctl -n kern.memorystatus_vm_pressure_level` and `pmset -g therm`. Linux fixtures are `/proc/pressure/memory` text, for example `some avg10=12.00 avg60=1.00 avg300=0.10 total=1\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=0`. Write the failing tests:
  - macOS pressure `1` → `normal`, `2` → `warn`, `4` → `critical`;
  - Linux `some avg10` ≥ 10 → `warn`, `full avg10` ≥ 5 → `critical`, else `normal`;
  - the captured `pmset -g therm` text with no recorded warning → `nominal`, and a text with `CPU_Speed_Limit = 70` → `elevated`;
  - `busyProcesses` lists a non-background `rustc`, skips a background one, and skips the runner's own worker;
  - `contamination({ idle: 60, … })` includes `idle 60% < 75%`, and an all-`unknown` reading gives `[]`.
- [x] **Step 2: Fail. Step 3: Implement.** Linux thermal reads `/sys/devices/system/cpu/cpu*/cpufreq/scaling_cur_freq` against `cpuinfo_max_freq`, elevated below 0.9 on any core. It reports `unknown` when the files aren't readable. **Step 4: Pass.**
- [x] **Step 5: Glossary entries, glossary-keys, then commit**, with the message `feat(tools): the paired runner's contamination readings and criteria`.

### Task 5: The run loop

**Files:**
- Create: `packages/tools/src/profile/paired.ts`
- Test: `packages/tools/tests/paired.test.ts`
- Modify: `packages/tools/src/index.ts` (`export { run as pairedRefs, type PairedOptions } from './profile/paired.ts';`), `docs/glossary/packages-tools-src-profile.md`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `export interface PairedOptions { readonly versions: readonly string[]; readonly grammars?: readonly GrammarName[]; readonly kinds?: readonly WorkerKind[]; readonly aa?: number; readonly profile?: NativeProfile; readonly output: string; readonly holdPeers?: boolean }`. `aa` set means an A/A run of the first version only, with that many pairs per kind and grammar.
  - `export async function run(options: PairedOptions): Promise<number>`: the exit code.
  - `export interface Receipt { readonly version: string; readonly kind: WorkerKind; readonly grammar: GrammarName; readonly pair: number; readonly aa: boolean; readonly order: 0 | 1; readonly count: number; readonly start: string; readonly end: string; readonly before: Conditions; readonly after: Conditions; readonly contaminated: readonly string[]; readonly result: string }`
  - It writes these into `output`:
    - `receipts.json`, after every worker;
    - each `WorkerResult` as `<kind>-<grammar>-<version>-<pair>-<order>.json`;
    - `before-<version>.json` and `after-<version>.json` fingerprints;
    - `summary.json`.
  - `run` takes a test seam, `spawnWorker?: (request: WorkerRequest) => Promise<WorkerResult>`, so the loop is tested without engines.

The loop, fixed by the spec:
1. Parse the versions and run `gateVersions`. Then take `fingerprint` of each tree.
2. On darwin with `holdPeers`, take `holdPeers({ exclusive: true })` and release it in `finally`.
3. For each `(kind, grammar)`:
   - calibrate once on the base version (`count: null`). That process is receipted with `pair: -1` and kept out of every ratio. Pass its count to every later worker of that kind and grammar.
   - run `PAIRS_START` pairs per non-base version, the order alternating by pair;
   - after each batch of pairs, decide every row of the kind with `decidePairs` at `effectiveDelta(null)` (the noise-floor history arrives in Task 9). Add `morePairs` while any row is undecided, and call `decideFinal` at `PAIRS_MAX`.
4. **The A/A control** (unless `aa`): one A/A pair (base against base) for each kind on the first grammar, before the first `(kind, grammar)` and after the last. Its ratios are reported with their `noiseFloor`.
5. **A pair is contaminated** when either worker's `contamination(before)` or `contamination(after)` is non-empty. It is kept and replaced once. A second contaminated pair for the same row makes the row `contaminated`, and no more pairs run for it.
6. **A worker exiting non-zero** stops the run with its stderr, exit code 2. `receipts.json` stays, and no `summary.json` is written.
7. **Identity:** every worker's `signature` must equal the base's for that `(kind, grammar)`. A mismatch is listed in the summary as `{ kind, grammar, version }`, and the exit code is 1.
8. **After the last worker,** run `sameFingerprint` for each tree. A moved fingerprint is exit 1, naming the tree.

- [x] **Step 1: Write the failing tests,** with `spawnWorker` stubbed to return scripted rows:
  - three agreeing pairs at ratio 1.05 → that row is `slower` after exactly 3 pairs (count the stub's calls);
  - straddling ratios → 3 + 2 + 2 + 2 = 9 pairs, then `decideFinal`;
  - every calibrated count after the first equals the first (the stub records `request.count`);
  - a stub run whose `readConditions` (also injectable) reports `busy` on pairs 1 and 2 of a row → the row is `contaminated`, `receipts.json` has every sample, and the run ends;
  - a stub that throws on the fourth worker → exit 2, `receipts.json` has three entries, and there's no `summary.json`;
  - a stub whose second version returns a different `signature` → exit 1 and `summary.json.mismatches` names it;
  - `aa: 5` on one version → 5 pairs per kind and grammar, all `aa: true`, no A/B rows.
- [x] **Step 2: Fail. Step 3: Implement. Step 4: Pass.**
- [x] **Step 5: Glossary entries, glossary-keys, then commit**, with the message `feat(tools): the paired run loop under the fixed sampling policy`.

### Task 6: The command, the summary text and an end-to-end run

**Files:**
- Create: `packages/cli/src/commands/tool/paired-refs.ts` (shaped like `bench-storage.ts`)
- Modify:
  - `packages/cli/src/commands/tool/index.ts` (register it in `toolModules`);
  - `packages/cli/tests/commands/tool/index.test.ts` (`EXPECTED` gains `'paired-refs'`);
  - `docs/cli-command-glossary.md` (regenerated: `pnpm exec tsx packages/cli/src/glossary.ts > docs/cli-command-glossary.md`).
- Modify: `packages/tools/src/profile/paired.ts`, which also writes `summary.md`.

**Interfaces:**
- **The command:** `semmetree tool paired-refs <versions...> [--grammars <g...>] [--kinds corpus|built...] [--aa <n>] [--profile <p>] [--hold-peers] --output <dir>`.
- **`summary.md`:**
  - the CPU, node and V8 at the top;
  - one table per kind and grammar with: row, versus, pair ratios, median, range, δ, decision;
  - an A/A table with each row's ratios and noise floor;
  - a contamination list;
  - the identity mismatches first, headed "Not like for like" when there are any.

- [x] **Step 1: Test the command.** `EXPECTED` gets `'paired-refs'`. Run `pnpm vitest run packages/cli/tests/commands/tool/index.test.ts`. Expected: FAIL, then PASS after registration.
- [x] **Step 2: Run it end to end on this checkout, built:**

```bash
pnpm build
node --expose-gc packages/cli/dist/cli.js tool paired-refs base="$PWD" --grammars regex --aa 3 --output "$TMPDIR/paired-smoke"
```

Expected: exit 0. `summary.md` has an A/A table for `corpus` and `built` on regex. `receipts.json` has 14 entries: 2 kinds × 3 pairs × 2 processes, plus one calibration process per kind.
- [x] **Step 3: Edit a tracked file in this checkout during that run,** then restore it. Expected: exit 1, naming `base` as the tree whose fingerprint moved.
- [x] **Step 4: Full gates:** `pnpm run lint`, the workspace type check, `pnpm vitest run packages/tools packages/cli`, and glossary-keys. Expected: green, no rise.
- [x] **Step 5: Commit**, with the message `feat(cli): semmetree tool paired-refs`.

### Task 7: The CI A/A job

**Files:**
- Create: `.github/workflows/benchmark-paired-aa.yml`
- Modify: `.github/workflows/benchmarks.yml` (option `paired-aa`, calling the new workflow as it calls `benchmark-paired-refs.yml`)

**Steps of the job:**
1. Checkout, pnpm, node and the rust toolchain, as `benchmark-paired-refs.yml` does.
2. `resolve-refs.sh`, with master as `master-ref`.
3. `scripts/ci/paired-refs/build-trees.sh "$RUNNER_TEMP/paired-refs" "$RUNNER_TEMP/trees" master`, with `BUILD_STORE: 'true'` and no `BUILD_STORE_WRITE`. Master's bundles come from `benchmark-builds.yml`, and a missing bundle builds, which the log shows.
4. `pnpm build` in the workspace. This builds the harness, not a measured tree.
5. `node --expose-gc packages/cli/dist/cli.js tool paired-refs master="$RUNNER_TEMP/trees/master" --aa 9 --output "$RUNNER_TEMP/paired-aa"`.
6. Upload the output directory, and append `summary.md` to the step summary.

- [x] **Step 1: Run `actionlint`** on both workflow files (if installed; otherwise skip and say so). Push the branch, and dispatch `benchmarks.yml` with `benchmark: paired-aa`, `runner: ubuntu-24.04-arm`. Skipped: `actionlint` isn't installed on the Mac that ran this. GitHub's own workflow parse accepted both files.
- [x] **Step 2: Expected:**
  - the restore step logs restored bundles, not builds;
  - the job ends green;
  - the artifact has 2 kinds × 5 grammars × 9 A/A pairs.

  Report the job's minutes.

  Result, run 47404111786 (Neoverse-N2, release): it restored master from the store, ran 29 minutes in all, and wrote 228 receipts. Only 2 were contaminated, both at 74% idle. The noise floors over 9 pairs:
  - **Core rows** (parse, pipeline, query, whole read): 1.2–3.5% for python, regex and scm, and 5.6–6.6% for rust and typescript, except rust's whole read at 15%.
  - **Short rows** (release, text read and reread, non-ASCII, the built reads): 5–114%.

  A row's band widens to its floor. The declared 2% decides only the core rows of python, regex and scm. The ×1.10 bar decides every core row, but not the short ones on every grammar.
- [x] **Step 3: Commit** the workflow files before the dispatch, with the message `ci(bench): an A/A job for the paired runner on master's stored builds`.

---

## Then, without a stop

### Task 9: Local A/B

- `semmetree tool paired-refs reference --update [--commit <sha>]`:
  - creates or updates `scratchpad/wt-bench-master`, detached at master or `--commit`;
  - `pnpm install --frozen-lockfile`, `pnpm build`, release addons through the tree's own `build-native`;
  - `git worktree lock --reason "paired-refs master reference"`;
  - its cargo target stays inside the tree.

  A run naming `master=reference` resolves to that tree and reports its commit.
- The remaining worker kinds move behind the same worker request: construction, list, held modes, retained memory. The forced-GC ones (the corpus matched window, retained memory, held modes) form the selectable set `--gc`.
- `summarize.py`'s identity rule is ported: the identity tree, else base for an entry where the identity tree differs, listed by grammar, entry and key.
- Linux `--cpus <list>` pins workers with `taskset`, and uses isolated cores when `/sys/devices/system/cpu/isolated` lists any.
- Diagnostic runs: `--diagnose`. On Linux it runs each worker once under `perf stat -e instructions,context-switches`. On macOS it records context switches from `process.resourceUsage()` and reports instructions as unsupported. It is never mixed into a timed summary.
- The noise-floor history feeds `effectiveDelta` per row, from the A/A pairs of earlier runs on the machine.
  - It pools only ratios measured under the same minimum batch count; a ratio or receipt without one counts as one, so the history of a grammar with a raised minimum starts again until its own A/A pairs fill it.

Done as `semmetree tool paired-reference [--commit] [--profile]`, its own command rather than a `paired-refs` mode. A run's `name=reference` resolves to the tree. The forced-GC kinds are selected by `--gc` or by naming them in `--kinds`. Construction, list and memory measure rust alone. The noise history is kept per machine, keyed by grammar and row, last 20 pairs. In CI it lives in the run's output directory.

### Task 10: CI from the build store

- One build path for the main checkout and every worktree. Native stamps record `.cargo/config.toml` files by their path relative to the tree, so the main checkout and a `scratchpad/wt-*` tree list the same files under different keys, and the gate refuses the main checkout against the reference. Key them so the same file reads the same from any tree, in `nativeBuildConfig` or `build-path.mjs`'s path facts. The stamp feeds every addon label, so the build store rebuilds each addon once after the change.

- `ci.yml`'s ARM64 native job stores its compiled packages and addons under `build-store.mts`'s labels.
  - First check that its build path equals the benchmark's (`holdOnePath` over one restored tree of each). If not, align `ci.yml`'s flags with the benchmark's, so one build serves both.
- A candidate restores feature's addon when its native fingerprint matches.
- Bundle trust: only master pushes write master's bundles. A pull request's bundle is labelled with its head and restored only for that pull request.
- `benchmark-paired-refs.yml` measures with `semmetree tool paired-refs`. Its build step becomes a restore.
- `run.py`, `summarize.py` and `summarize.test.mjs` are deleted.
**Ledger (Task 10).** The rulings brainstorm relayed (2026-12-07), all covered by the spec and this plan:

- The workflow's `rounds` input is dropped: the sampling policy sets the pairs.
- `BUILT_PROFILE` becomes `--cpu-profile <grammars>`, a run after the pairs and never a timed row, as `--diagnose` is; the workflow's `built-profile` input keeps working through it.
- The summary keeps the decision table and adds the wide per-grammar table, the memory tables, the build path and the fingerprints. The 10-29 column is dropped.
- A job per tree fetches its bundles or builds and stores them under `ref-<head sha>-`, never in master's label space; the measuring job only restores; master's labels are written only by master pushes, and a test refuses a non-master write to one.
- `--versus <other>/<base>` comparisons, every version against the first by default, each with its own calibrated, interleaved pairs and an A/A pair of its base at each end; the identity check stays per version; the spec's version and pair definitions amended in this PR.
- `--rows`, the resident-set cap (half the machine's memory; kill and stop, naming the worker and size) and the peak table.

The executor's rulings:

- Ruling: `ci.yml` has no ARM64 job, on this branch or on master. Master's bundles come from `benchmark-builds.yml`, on every master push, on the benchmark runner, through the same `build-trees.sh`, so its build path is the benchmark's by construction; `ci.yml` gains nothing. Cost if wrong: one more store job.
- Ruling: the tree jobs run one at a time (`max-parallel: 1`). Parallel tree jobs that share a label both build and both upload, and one upload's manifest beside the other's archive fails the restore. In turn, a later tree restores what an earlier one stored, a candidate whose native fingerprint matches feature's among them. Cost if wrong: the wall time of serial jobs.
- Ruling: `--cpu-profile` profiles every kind the run measures on a named grammar. A run filtered to built rows profiles the built worker alone, as `BUILT_PROFILE` did; the input keeps its name. Cost if wrong: more profiles on an unfiltered run.
- Ruling: a worker's peak resident set is its own `maxRSS`, exact and free; the cap is a 100 ms poll, as `rss_cap.py`'s was. A diagnostic run under `perf` is not held to the cap, since the polled process is `perf`'s. Cost if wrong: a diagnostic run could pass the cap.
- Ruling: result files take a directory per comparison. With three versions, the base's files of two comparisons had one name, and the second overwrote the first.
- Ruling: `corpus-worker.mjs` stays while the profile probe runs it; the probes' fate is Task 11's first stop. The built, held and construction workers are deleted.
- Deferred to Task 11 (brainstorm, 2026-12-07): the batch modules' move to TypeScript. The runner is not their only caller: `capture` and `verify` serve `benchmark-corpus.yml`, `benchmark-probe.yml` and `benchmark-oxc-reference.yml`, none of which builds the harness; `cpuModel` is imported by seven probe scripts, `corpus-worker.mjs` and `reference/reference-worker.mjs`; `corpus-batch.mjs` by `probes/phase-profile.mjs` and `reference/reference-worker.mjs`, and `construction-cases.mjs` by `phase-profile.mjs`. Moving them once the probes' and the reference's fate is ruled re-points or deletes each caller once. Meanwhile one copy of how a version is timed serves the runner and the probes alike.

### Task 11: The rest of Python, and one harness

- Each script in the spec's § Leaving Python table gets its stated fate, except those the next pull request takes (below). The three unread probe runners are read first, and their fate goes to brainstorm before porting.
- The oxc reference summary uses `paired-statistics.ts`, and its Python is deleted.
- `bench-storage`'s and `bench`'s workloads become worker kinds of `paired-refs` (render, hydration, validation), chosen with `--kinds` or `--rows`, and `benchmark-corpus.yml` moves onto `paired-refs`. The two commands are removed.

**Next pull request**, which lands just before the native hydration work that needs its native profiles:

- `run-phase-profile.py`, `run-phase-flat.py`, `phase-profile.mjs`, `alloc-count.c` and `alloc-buckets.json` become diagnostic modes of the runner, with `phase_trees.py`'s lookup of a tree's unstripped addon in TypeScript; `phase_trees.py` is deleted.
- The oxc reference's `run.py`, `profile.py` and `fetch-corpora.py`. `profile.py`'s folding of sampled stacks by phase is the phase modes' folding. Whether the reference becomes one `oxc-reference` command is CLI surface, so it goes to the user then.
- The workers' batch modules (`corpus-batch.mjs`, `built-text.mjs`, `construction-cases.mjs`, `held-trees.mjs`, the corpus JSONs) move into `packages/tools/src/profile/` as TypeScript, with glossary entries. `capture`, `verify`, `cpu` and `idlePercent` move beside them, and `scripts/ci` keeps nothing that a workflow no longer calls.

**Ledger (Task 11).** The rulings brainstorm relayed (2026-12-07):

- `native-calls.mjs` becomes the runner diagnostic `--calls`: three edit modes and collections by kind, after the pairs, with a summary table; `run-probe.py` is deleted.
- `waiting-trees` is retired from CI and kept as a record with the engine dylib migration's probes, its README naming its last run; `run-waiting.py` and the `waiting` input are deleted.
- `phase_trees.py`: the lookup of a tree's unstripped addon moves to TypeScript in the runner's profiling diagnostics, its tree names go, and the file is deleted with the last phase script.
- The oxc reference summary moves onto `paired-statistics.ts`.
- The `bench` and `bench-storage` commands go to the user.
- The user: remove both. Their workloads become `paired-refs` worker kinds, and `benchmark-corpus.yml` moves onto `paired-refs`. The removed commands, flags and exports are API rows in the pull request's body.
- The phase scripts (phase-profile, phase-flat, alloc-count) are deferred to the next pull request; their Python stays meanwhile.
- The oxc reference: its summary is a module the workflow runs after building the packages, not a command; `run.py`, `fetch-corpora.py` and `profile.py` go with the phase scripts.
- The `validation` kind runs each version's own validators, an exception to like-for-like written into the spec beside it: its rows are labelled `version's own validator` and gate nothing, and each bucket's result is still held to the identity tree.
- `library` is an uncalibrated kind in bytes (the resident set after loading one grammar, then every grammar), and each grammar's host install is a column of the fingerprint table.
- Each deleted workflow's workload and its new home are listed in the pull request's body; a workload without one comes to brainstorm first. `benchmark-native.yml` measured nothing: it built and cached addons.
- The generalized row naming (`steps` and fixed `rows` on a kind's traits, in place of the construction-only prefix) is the DRY move.
- A row's floor is its own grammar's where it has one, otherwise the same row's floor on the grammar the run's A/A pairs measured; never none.
- `bench-storage`'s retained memory lives in the `held-unread` kind in arena storage, which parses through `engine.parse` and so holds the JS handle a user holds; memory rows keep heap and external apart, so native record memory reads apart from JS handles. The validation run's before/after leak delta is dropped: `--trajectory` on the validation kind shows a leak as growth, and peak RSS is in every summary.
- Typescript's corpus peak RSS, +4% on feature in 47858563493, is noise: master n = 13, 258–321 MiB, median 263.7; feature n = 9, 254–322 MiB, median 275.3; product code identical between the refs.
- Codex's pre-PR review: fix all eight before the pull request, not as issues. The build store's write token moves to a store job that runs no tree's code and enforces the run's own label prefix itself; the spec's trust section says the split protects against measured candidates, while a dispatched branch's own workflow file stays trusted by whoever dispatches it. After the closing A/A pair each decided row is checked again against its widened band, and one no longer decided the same way is inconclusive, the summary naming the decision it lost.

Done:

- `--calls` (1518b5d25); `waiting-trees` retired (6d742999c); the spec's Leaving Python rows (335b1092c).
- `run-phase-time.py` is a row selection of `paired-refs` (18819e6ec).
- `run-profile.py` is two runner diagnostics: `--cpu-profile`, and `--trajectory`, each calibrated worker once more for `TRAJECTORY_BATCHES` batches with the memory, the native trees still live and the collections by kind read after each (4c71b6f5f). `trajectory.mjs` and `corpus-worker.mjs` are deleted.
- `run-parse-profile.py`: `--cpu-profile` profiles the timed window alone through the inspector, as its probe did, and the launch loses `--cpu-prof` (803523d37). Its medians are the rows `parseMs renderMs`.
- The oxc reference summary is `reference-summary.ts` on `paired-statistics.ts` (47ca69b54); `summarize.py` is deleted.
- `bench` and `bench-storage` are removed (bb1c5cd63). Their workloads are the `render`, `hydration`, `validation` and `library` kinds, chosen with `--kinds` (the workflows' `kinds` input) or `--rows`. `benchmark-corpus.yml`, `benchmark-build.yml`, `benchmark-native.yml`, their two actions and `arena-benchmark-idle.sh` are deleted, and `arena-benchmark-report.mjs` keeps `capture` and `verify` alone. The same commit adds the floor fallback, with its test, and the memory rows `heapUsedBytes` and `externalBytes`.
- Codex's eight findings are fixed (e889a71db): the store split in the paired-refs, probe and oxc-reference workflows (`benchmark-store.yml`, `build-store.mts upload`, anonymous fetch, the A/A workflow read-only), the closing-control recheck, no decision without a floor, a decided row's series ending at its decision, input digests among the identity facts, the loader-override refusal, host install sizing that refuses an occupied `npm` folder before any worker runs, library rows by `--rows`, and an absolute output root.
- Validating run 47883481863 stopped at the library worker: feature's tree mixed engine stamps, since `benchmark-builds.yml` had stored a pull request's merge-commit build under its head. Fixed with Copilot's ten findings (C8, absolute cargo keys, declined): a library run refuses mixed stamps before any worker and builds each tree's addons in its own job in CI; `benchmark-builds.yml` stores on master alone and builds a pull request's head read-only; the store scopes bundles by head and tree (`ref-<head>-<tree>-`), its store job mapping artifacts to trees from its own inputs, and `resolve-refs.sh` refuses a candidate whose name is another tree's, feature's, base's and master's included, followed by a hyphen; the oxc reference's first copy alone stores; Linux's thermal state reads throttle counters, passive trip points and frequency caps; each pair waits up to 60 s for idle; input digests are held to the base's; the resident-set cap covers the worker's process tree; `--aa`, `--seed` and the reference's profile are checked first.
- Validating run 47920524307 at 87674614a, in place of 47900798779 (whose cancel GitHub refused; it stays as it is), passed with every job succeeding, on Neoverse-N2. Like for like, no row that gates was decided: feature against master 19 equal and 11 inconclusive, feature-arena against master-arena 27 equal and 3 inconclusive. Across storages, feature-arena against master, the resident set after loading every grammar read larger in the python (×1.097) and regex (×1.054) runs: arena storage against object storage, the product code identical between the refs. The 31 decided `version's own validator` rows, of 270, gate nothing. No review thread of the 11 is unresolved.

Carried to the dedup census as measured inputs, beside the arena-gaps measurements: the cross-storage rows of 47858563493, feature in arena storage against master in object storage. Query is ×0.32–0.37 (faster). Text reread is ×1.37–3.5 (slower). Built text is mixed: python ×0.40, rust ×0.60, the rest ×1.24–1.34. Construction at 8000 nodes is ×1.09–2.85 (slower). Arena peak RSS is lower. Python's `builtTextRereadMs` took a 98% floor, which is the floor doing its job; its process-to-process swing is worth a look when the census reaches built text.

The executor's rulings:

- Ruling: the trajectory runs in the paired worker itself, not a batch of its own. Its readings then describe the workload the pairs time, released as the pairs release it; the old trajectory never released its roots, so in arena storage it measured its own leak. The timed pairs pay one optional call per batch. Cost if wrong: a trajectory of a batch the pairs don't time needs a workload of its own.
- Ruling: a CPU profile covers the timed window, or an uncalibrated kind's one measurement, and not the samples after the window. Cost if wrong: a profile of the long list or the matched window needs a run of its own.
- Ruling: the batch modules' move goes with the next pull request. Their callers besides the runner are `phase-profile.mjs` and `reference-worker.mjs`, which that pull request ports or deletes, so the move re-points each caller once, as the deferral from Task 10 intended. Cost if wrong: the move waits one pull request.

### Task 12: Reads with parse errors (the user, 2026-12-11, "Small halved row")

**Dropped** (the user, 2026-12-11: "Drop the row"). The row can't go red. From JavaScript, a file cut in half parses to one ERROR root with nothing visible inside, so the deduplication branch before its row-naming fix and master timed the same in every JavaScript call. The 367 s for django cut in half was the Rust read census (`engine.read_node`), and the fix carries a Rust test that fails if the walk returns (`a_rows_name_reads_its_own_run_entry_alone`, by decode count). Two findings stand for whoever reuses half-cut files: the earlier choice of committed real files (the user, 2026-12-11: "Commit real files"), and halving by lines, since a cut at half the characters can parse with no errors (django's `test_autodetector.py` ends inside a comment).

### Task 13: Settled memory under repeated list rebuilds (the user, 2026-12-11)

The spec's "Settled memory under repeated rebuilds" row. The record-deduplication plan's Task 15 gives a run of 256 words or more a chunk of its own. Its probe measured settled memory falling from 28 to 1.4 MiB for a 1,000-item list rebuilt item by item, and from 713 to 20.5 MiB for 3,000 nested. No paired row rebuilds a list item by item: the construction rows write no long run, and the long-list row rebuilds once and records no memory. The user asked for the row in tooling's pull request ("Yes, in tooling's PR"); that pull request was Task 12's, which is dropped, so the row is a pull request of its own.

- [x] **Step 1:** The input: the long-run probe's two shapes, flat and nested, as the deduplication plan's Task 15 probe builds them.
- [x] **Step 2:** The row: each shape in both storages, reporting the arena's settled memory after forced collections, named and reported as the `memory` rows are. State its added time per run in the pull request.
- [x] **Step 3:** Red first: on the deduplication branch's last commit before the long-run rule, the row reports the probe's high settled memory; at the rule's head, its low one. Then its A/A floor from the first CI run (48840714434: arena chunk and external bytes 0.00% in both shapes).
- [x] **Step 4:** Commit by pathspec, as its own pull request from `master`.
- [x] **Step 5:** Once the long-run rule is on `master`: the rows' absolute ceilings (the spec's "The rebuilt rows' ceilings"; the user, 2026-12-11), each set from the first measurement there, rounded up. A row over its ceiling fails. Its own pull request from `master`.
- The executor's call (smtree-tooling's, not the user's): each shape runs a fixed count of rebuilds, 8,000 of one function in a 1,000-function list for `rebuilt-flat` and 6,000 of one inner function in a 3,000-function list for `rebuilt-nested`, not to the level either settles at (about 100,000 rebuilds for the nested shape, six minutes a measurement on master). At those counts the arena chunks read 27.0 and 78.1 MiB before the long-run rule and 1.0 and 1.5 MiB with it. Each rebuild renames its item after its step, and the workload throws unless the final names are the ones the rebuilds left, so a version whose edits did not all take effect cannot pass. Cost if wrong: a fault that only shows past those counts needs a longer row.
- The executor's call (smtree-tooling's, not the user's): the rows are the `memory` rows (heap, external and resident-set deltas after two settled collections), which both storages report, plus `arenaChunkBytes`, the arena chunk bytes the rebuilds added, under arena storage alone. Cost if wrong: object storage's rows move only with heap and resident set.
- The executor's call (smtree-tooling's, not the user's): the kinds measure rust alone, as `memory` does; the probe found python's levels within a few percent of rust's. Cost if wrong: a fault of the rule that only python shows goes unseen.

### Task 14: A run can be measured and rerun from its own artifacts (brainstorm, 2026-12-15)

Run 49414759338 showed two faults, both fixed by smtree-tooling as a CI pull request from `master`. The measuring job restored its trees only from the release, which hadn't yet served a bundle the run's store job had just uploaded; it now takes the run's own bundle artifacts first, as the tree jobs do. And artifacts that one job hands another were named with `run_attempt`, so "Re-run failed jobs" couldn't find them; they're named by the run alone, with `overwrite: true`, in the paired, probe and corpus-reference workflows.

The same pull request carries one change outside this plan, at brainstorm's request so that it costs no CI run of its own. When generated output is stale because a `packages/common` or `packages/model` module that codegen imports has changed, the pre-commit refusal now names those modules, and the input files that differ from the committed tree. Before, it named neither, so the refusal read as a false alarm.

- [x] **Step 1:** Red first: `scripts/ci/paired-refs/artifacts.test.mjs` for both workflow rules, `local-manifest.test.ts` for the message. A live rerun of a measuring job (run 49438606128, attempt 2) restores from attempt 1's artifacts.

## History

Kept until 2026-12-11. Tasks 1–7 and 9 are done on `feat/paired-runner`: Tasks 1–6 in 3eb756f41, Task 7 in its A/A job, Task 9 in fd8c3a46e through 5b0774fcb. Task 7's first A/A run (47395794451) stopped at the gate: the restore stamped each file with its own extraction time, so `cli` and `codegen` looked older than `common`. ad776bfdf restores every file with one time, and the rerun (47404111786) passed in 29 minutes; its findings are under Task 7 Step 2. Master, with the view PR, is merged in (8782abc5b). Task 10 is done: the runner's half (7f4eba6e7 through 6804f026f, the spec amended in 58424d55e) and the CI half (84ceb28f6, 7637dfe50), whose validating run 47858563493 passed, its measuring job 55 minutes on `ubuntu-24.04-arm`. The head's validating run, 47920524307 at 87674614a, passed; Task 11's ledger holds its decisions. Task 11 is done for this pull request; its ledger says what goes to the next one. Task 12 is dropped (the user, 2026-12-11: "Drop the row"), and Task 13, the settled-memory row, is merged (c14b3aec9), with its A/A floor from run 48840714434. Its Step 5, the absolute ceilings (the user, 2026-12-11), waits for the long-run rule on `master`.
