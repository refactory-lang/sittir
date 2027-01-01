# Printing, reading, relocation and release with publication off and on

**The first query can pay the entire relocation bill.** In native run B the immediate query took 13.37 ms more with publication on. Its nested calls to finish pending moves took 13.49 ms. Repeating the query cost essentially the same either way. Reading names on existing views was also close. This makes removing the forced walk the first thing to test with relative spans.

The relative implementation is a separate model. Neither native run changes the TextRef representation. Only child processes in a disposable benchmark checkout turn publication on. The repository default stays off.

## Where publication paid for itself

Current engine, 6,400 functions. Median **ms** for one edit, the indicated number of prints of that version, scheduled native work and release through the native flush. Each row uses a new tree. No parse, initial holder lookup, forced GC or scheduler wait is charged. The sign of the paired difference is on minus off. Each difference is computed within a pair before taking the median.

| Operation | Off | On | Paired difference | On slower |
| --- | ---: | ---: | ---: | ---: |
| 1 print, immediate release | 24.850 | 31.619 | +6.688 | 10/10 |
| 2 prints, immediate release | 33.249 | 30.914 | -2.414 | 0/10 |
| 1 print, drain between operations | 24.797 | 42.998 | +18.247 | 10/10 |
| 2 prints, drain between operations | 33.837 | 42.750 | +9.140 | 10/10 |
| 3 prints, drain between operations | 42.190 | 44.586 | +2.059 | 9/10 |
| 4 prints, drain between operations | 50.613 | 43.546 | -7.403 | 0/10 |

Releasing during the same turn cancels outstanding moves. Two prints won in all ten pairs. When scheduled work ran before the next operation, four prints were needed to win consistently. This threshold depends on size and edit pattern. At 800 functions two immediate prints still cost 5.67 ms off versus 6.48 ms on in this run.

## Native engine, 6,400 functions

Medians in **ms** from [run B](https://github.com/refactory-lang/sittir/actions/runs/53183244322). The first four rows come directly from the project’s update harness. The others isolate phases on separate trees. Query-induced moves, a forced root finish and normal background work are alternative ways to incur the same cost. Do not add those rows together.

| Operation | Off | On | Paired difference | On slower |
| --- | ---: | ---: | ---: | ---: |
| One rename, first print | 8.644 | 13.043 | +4.373 | 10/10 |
| Same print again | 8.540 | 0.105 | -8.438 | 0/10 |
| Reverse after print | 34.583 | 59.473 | +25.100 | 10/10 |
| Alternating parents, per edit + print | 16.285 | 23.616 | +7.431 | 10/10 |
| Get 6,400 name views before a turn | 23.950 | 25.350 | +1.529 | 9/10 |
| Read all those names | 0.825 | 0.803 | -0.015 | 2/10 |
| Reread those views | 0.785 | 0.775 | -0.003 | 5/10 |
| First text query immediately after print | 56.674 | 69.935 | +13.370 | 10/10 |
| ↳ Finish pending moves inside that query | 0.000 | 13.494 | +13.494 | 10/10 |
| Run the query again | 55.164 | 55.345 | +0.077 | 5/10 |
| Scheduled native work while root lives | 0.036 | 13.034 | +12.997 | 10/10 |
| Force moves from the root instead | 0.003 | 12.682 | +12.679 | 10/10 |
| Parse printed bytes again in a fresh engine | 120.664 | 121.129 | -0.100 | 4/10 |
| Release call only | 0.015 | 0.014 | -0.001 | 4/10 |
| Immediate release through native flush | 12.914 | 13.116 | +0.192 | 9/10 |
| Scheduled native work after immediate release | 0.120 | 0.125 | -0.001 | 4/10 |
| Release through flush after forced moves | 12.906 | 12.950 | +0.013 | 6/10 |

- **Print.** The additional instrumented scenario observed 6,401 unchanged root addresses passed to native code. The initial native move call alone took 1.51 ms. The whole print in that scenario was 8.79 ms off and 15.42 ms on. It uses a separate fresh engine and instrumentation, so its times differ from the harness. The remaining difference includes JS planning and other costs. It cannot all be attributed to rebasing.
- **Reread.** Getting the name views cost far more than reading their spelling twice. The instrumented pass over 6,400 existing views made zero `readEntryText` calls and no calls to `arenaFinishMoves`. Building those views made one `readEntryText` call with publication on. This fixture comes from a JS string. File input and other access patterns need their own cache tests. Parsing a new tree from the whole printed string is a separate 121 ms operation.
- **Rebase.** In every on worker the first query made eight calls to `arenaFinishMoves`. With time to settle, normal cleanup used 14 native drains. Their total service time was 13.03 ms, with a median longest call of 1.11 ms and 15.74 ms elapsed to the last drain. Force-finishing from the root took 12.68 ms. These numbers establish the amount of work exposed to removal. They do not predict a net speedup.
- **Release.** Timing just `engine.release` would miss almost all of the work. The immediate release and flush cost about 13 ms in both lanes and left zero live arena usage. Only 0.12–0.13 ms of native cleanup followed. When moves had already been forced, release still cost about 13 ms. Structural teardown remains a separate target.

[Run A](https://github.com/refactory-lang/sittir/actions/runs/53182788728) was faster in absolute terms. First print was 6.86 vs 10.10 ms, the repeat 6.67 vs 0.09 ms, forced finish 0.004 vs 10.88 ms and immediate release through the flush 9.13 vs 9.36 ms. It also found the second immediate print recovered the extra cost at 6,400. The January 1 [reference run](https://github.com/refactory-lang/sittir/actions/runs/53056367833) measured 8.9 vs 12.5 ms, 36.2 vs 60.1 ms and 16.6 vs 24.2 ms for first print, reversal and alternating parents. All three runs show the same direction on each of those rows.

## Relative prototype, 6,400 functions

Medians in **µs** on the same source text, using the standalone JS model. Both lanes have the same prebuilt index and both decode the full result string. The first row is shared setup, charged once per pair. The paired difference can have a different sign from the difference of two marginal medians.

| Operation | Off | On | Paired difference | On slower |
| --- | ---: | ---: | ---: | ---: |
| Construct shared layout once | 4294.94 | 4294.94 | 0.00 | 0/16 |
| Update the name path | 1.83 | 1.81 | -0.03 | 5/16 |
| Print and decode | 104.44 | 103.49 | +1.75 | 9/16 |
| Print and decode again | 120.60 | 22.21 | -98.28 | 0/16 |
| 128 first reads by saved route | 237.77 | 222.66 | -11.76 | 1/16 |
| 128 repeated reads with cached bytes | 18.31 | 12.09 | -6.25 | 0/16 |
| Ordered callee scan | 1120.35 | 1116.54 | +1.45 | 8/16 |
| Logical drop only | 1.56 | 1.00 | -0.57 | 1/16 |

A width-changing rename copies the path, keeping the relative leaves. Both first prints visited 29 plan records and wrote 286,885 bytes. The on path made one owner swap, rewrote zero descendant TextRefs and scheduled zero moves. The second print visited zero plan records and wrote zero output bytes with publication on. Off did the same work as its first print. Materializing the JS string still cost time. With the index already present, the first-print difference was small and inconsistent. Both lanes made a similar ordered scan.

**The construction cost matters.** The simple JS layout took 4.29 ms to build once at 6,400 and 0.58 ms at 800, starting from known widths. Building it during a single print could consume the entire first-print budget. Measure the incremental cost of creating compact placement data during the existing parse or build. Reuse it across prints. Include per-owner retained bytes and bounded disposal before drawing a production conclusion. The model’s explicit pool drop cannot estimate the cost of releasing the native arena.

## What to verify before enabling publication

In an approved integrated experiment compare off, current on and relative on with identical output and ownership checks. Count changed path records, extra decoded cells, root entries, descendant rewrites, first-query finish calls and peak retained bytes. Require a single rename to avoid list-wide planning, bounds and ordinary queries to finish zero moves, and alternating edits to leave unrelated interiors alone. Include source reads, clean repeat prints, fresh parsing, acquisition of the initial layout, deferred cleanup and release through the native batch. Keep conservative fallbacks for uncertain writer intervals and independent holds for detached values. Reject any design that trades the walk for unbounded retired layouts.

## Reproduction and interpretation

[Original January run](https://github.com/refactory-lang/sittir/actions/runs/53056367833) · [Native A](https://github.com/refactory-lang/sittir/actions/runs/53182788728) · [Native B](https://github.com/refactory-lang/sittir/actions/runs/53183244322) · [Relative model](https://github.com/refactory-lang/sittir/actions/runs/53183071368)

[Engine samples](lifecycle-engine.csv) · [Relative samples](lifecycle-relative.csv) · [Computed summary](lifecycle-summary.csv)

Run the summary in this directory with Node 26. It uses only the two sample files.

```sh
node summarize-lifecycle.mjs
```

For new measurements, keep the probe checkout separate from the engine build. The [native run recipe](https://github.com/refactory-lang/sittir/blob/49df13591f34337d4043ef5612116ce4a4c91f5d/.github/workflows/relative-textref-probe.yml) restored the compiled packages and release Rust addon from the original run’s master-labelled bundle, verified by the repository’s restore helper against the expected labels and ABI. That label refers to the off version of the January experiment at [c7814747c](https://github.com/refactory-lang/sittir/commit/c7814747cbdaa5487b545bbfc188b1949f238f96). Both conditions used that same build and worker code. A local reproduction can use a matching compiled checkout of that commit with the release Rust addon instead. Set `PROBE` to this directory, `MEASURED` to that checkout and `OUT` to an existing results directory, all absolute.

```sh
cd "$MEASURED"
SITTIR_BACKEND=native node --expose-gc --no-flush-bytecode "$PROBE/lifecycle.mjs" > "$OUT/native.log"
cd "$PROBE"
node relative-textref.mjs
node base-rows.mjs
node --expose-gc --no-flush-bytecode relative-lifecycle.mjs > "$OUT/relative.log"
node summarize-lifecycle.mjs "$OUT/native.log" "$OUT/relative.log"
```

### Native protocol

- [lifecycle.mjs](lifecycle.mjs) uses ten pairs of fresh Node 26.12.0 processes per run, alternating off/on and on/off on Linux ARM64. Each sets the existing test flag for that process only, restores it in `finally` and asserts publication counts. Every pair produced identical [January harness](https://github.com/refactory-lang/sittir/blob/c7814747cbdaa5487b545bbfc188b1949f238f96/scripts/ci/paired-refs/update-in-place.mjs) output digests at both sizes. Its `jan*` timings run before installing native call counters. `janAlternate` is the per-round mean for the ten alternating edits within each worker. Runner and process conditions differ from the original nine-pair run. Compare within pairs.
- Additional scenarios start on separate engines in rotating order, after a requested GC outside the timers. They rename the middle function to `x` and check exact output. The timer for the edit starts with the holder already selected. `now` releases immediately, `repeat` prints twice within one turn, `pending` visits all function names before a turn, `search` queries immediately, `ready` gives scheduled moves time to finish, `force` calls `arena.finishMoves(root)`, `fresh` reparses the expected printed string, and `reverse` reverses immediately after one rename and print. The January reversal has a different edit history. Run A recorded the two edits in that last extra scenario under a single timer, labelled `reverseBothEdits` in the CSV. Run B separates them. The published reversal comparison uses `janReverse` throughout.
- Name views are built before timing `$text()`. Both passes read every name and the probe validates all values. The query is `root.$query().$descendants.ofType(engine.kinds.FunctionItem).where(c => c.name.eq('x'))`, iterated to completion with exactly one correct match. The repeated query is freshly issued. Timed native calls include bridge overhead. `*Finish`, `*Publish`, `*Move` and `*NativeRelease` are **inside** their containing steps. Do not add them twice. `*MoveRoots` counts supplied unchanged record addresses, not all descendants. `*DecodeCalls` counts only native `readEntryText` calls.
- `*Release` times the public call. `*ReleaseThroughFence` includes the following `diagnostics.arenaMemory()` which flushes pending releases. Arena live usage was zero at that point and again after cleanup. This does not establish zero RSS or zero V8 heap use. `*Drain` sums actual scheduled native calls at the 16,384-cell budget, including any buffer work. `*DrainMax` is the longest such call within a worker. `*ToLast` includes scheduling through the last observed call. Two quiet turns and a false `more` mark completion. `*AfterDrain` covers native cleanup after release.
- `immediate1`, `immediate2` and run B’s `spaced1` through `spaced4` sum each sample’s edit, requested prints, native drain service, release through the flush and post-release native drain service. The spaced cases let the event loop run after each print on a fresh tree for each count. They exclude parse, initial holder lookup, assertions, forced GC and scheduler wait. Medians are taken after summing. Do not sum table medians.
- Each summary row gives off/on medians, median paired difference (on minus off), median paired ratio where defined, number of slower on samples and pair count. Blank native call cells in the raw CSV mean no recorded call. An entire absent scenario has no result. Timings are in milliseconds for the engine and microseconds for the standalone model.

### Relative protocol

[relative-lifecycle.mjs](relative-lifecycle.mjs) uses the [original JS prototype](relative-textref.mjs) with the January flat input, including separators. Both lanes start with the same read-only layout and source. Off keeps the dirty pieces, which refer to the input. On commits the new backing and clean layout after the edit. Each print returns a newly decoded JS string. All first and second strings match the independently constructed expected string. Both lanes get four warm-up pairs and sixteen measured pairs, order reversed each round, 96 owner states per batch at 800 and 24 at 6,400. GC is requested before each lane.

`indexUs` is one shared construction time per round for known ASCII token widths, repeated in both CSV rows. `first128` and `repeat128` read the same 128 saved routes with detached callee bytes cached on first use. `scan` visits every callee and checks a sum of matching byte positions. `release` drops the explicit owner and checks zero pool entries. The fixture still retains its shared index and source. The timings omit JS heap reclamation, grammar work, structural arena teardown and native ownership. The model and native tables cannot be subtracted from each other.
