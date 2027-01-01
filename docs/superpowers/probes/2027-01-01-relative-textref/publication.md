# Relative spans with publication on

**At 6,400 functions the compact relative commit took 24.7 µs, including 22.4 µs to validate the handoff, replace the root state and return its old hold.** The rest records the publication and schedules cleanup. The current algorithm spent 8.85 ms after the writer returned. The relative owner kept its descendant references and made zero calls to move them.

This is a narrow integration experiment using the January Sittir engine and its native string pool. The Rust writer actually publishes with `publication.on = true`. A process-local JS hook gives the result to a relative snapshot for one middle rename. The original AST keeps its own records. The experiment does not convert Sittir’s full AST or query system to relative spans.

## What the caller pays

On ARM64 the first print cost 9.14 ms off, 18.19 ms with current publication, 9.28 ms with the relative tree and 9.30 ms with compact runs. Relative publication still has to obtain the new pool entry. For compact runs, the median paired difference from off was **+0.19 ms** on the first print, **+1.09 ms** including extra layout construction and edit, and **−7.57 ms** over an edit, two prints, native drains and release including setup. All are specific to this fixture.

The two representations differ mainly in setup. Constructing the full JS layout took 6.29 ms. Building one compact run took 0.46 ms. The edit split it into an unchanged prefix, a replacement and an unchanged suffix. I would next integrate compact spans with the existing parse and edit paths and measure the marginal cost across multiple edits. They should preserve occurrence identity from the edit and use actual writer intervals for any formatting changes.

## 6,400 functions

Median **milliseconds** across 16 rounds of four conditions. The commit and the writer are **inside** the first print. Dashes mark inapplicable measurements or phases without a separate timer.

| Phase | Off | Current on | Relative tree on | Compact runs on |
| --- | ---: | ---: | ---: | ---: |
| Build additional layout | — | — | 6.2900 | 0.4553 |
| Edit, including the relative path change | 3.2319 | 3.4527 | 3.2453 | 3.9378 |
| First print | 9.1381 | 18.1918 | 9.2822 | 9.2950 |
| Native writer and pool, inside first print | — | 9.1938 | 9.1577 | 9.1745 |
| Checked switch and return of previous hold, inside commit | — | — | 0.0240 | 0.0224 |
| Counter and scheduling, inside commit | — | — | 0.0025 | 0.0024 |
| Publication commit, inside first print | — | 8.8528 | 0.0264 | 0.0247 |
| Repeat print | 8.9576 | 0.2029 | 0.1262 | 0.2045 |
| Scheduled native work after both prints | 0.0555 | 13.2002 | 0.0389 | 0.0384 |
| Release including flush and any snapshot drop | 13.0428 | 13.0739 | 13.2293 | 13.2392 |
| Layout + edit + first print | 12.4236 | 21.8049 | 18.9912 | 13.6855 |
| Layout + edit + two prints + drains + release | 34.5213 | 48.2893 | 32.3736 | 26.9201 |

The current path supplied 6,401 unchanged root addresses in every round and used 14 native drains. Both relative cases used one short drain for routine cleanup. The compact commit ranged from 20.4 to 54.4 µs. The compact snapshot’s final release including flush cost 0.21 ms in addition to about 13.03 ms to release the original AST. Changing the backing did not remove structural release costs.

## 800 functions

| Phase | Off | Current on | Relative tree on | Compact runs on |
| --- | ---: | ---: | ---: | ---: |
| Build additional layout | — | — | 0.9845 | 0.1297 |
| Edit, including the relative path change | 1.9771 | 2.0486 | 2.0244 | 1.8329 |
| First print | 1.3005 | 3.2579 | 1.3929 | 1.3868 |
| Native writer and pool, inside first print | — | 1.2880 | 1.2694 | 1.2679 |
| Checked switch and return of previous hold, inside commit | — | — | 0.0127 | 0.0106 |
| Counter and scheduling, inside commit | — | — | 0.0100 | 0.0101 |
| Publication commit, inside first print | — | 1.8726 | 0.0226 | 0.0210 |
| Repeat print | 1.1861 | 0.0966 | 0.0470 | 0.0471 |
| Scheduled native work after both prints | 0.0000 | 1.6973 | 0.0126 | 0.0124 |
| Release including flush and any snapshot drop | 1.7424 | 1.7212 | 1.7869 | 1.7826 |
| Layout + edit + first print | 3.3058 | 5.5419 | 4.5562 | 3.4417 |
| Layout + edit + two prints + drains + release | 6.2409 | 9.1202 | 6.4053 | 5.3191 |

The compact commit at 800 functions took 21.0 µs. The work is confined to the owner in the relative cases. Wall time varies with the runtime, hold counts and timers. The [first three-condition run](https://github.com/refactory-lang/sittir/actions/runs/53201633830) measured 18.6 µs at 800 and 17.8 µs at 6,400 for the relative tree. Its 6,400 first print took 8.90 ms off, 17.37 ms current on and 9.03 ms relative on. Use within-run comparisons. The extra instrumentation, fixture and operation history differ from the [earlier lifecycle tests](lifecycle.md).

## What runs

[Initial run](https://github.com/refactory-lang/sittir/actions/runs/53201633830) · [Replication and compact runs](https://github.com/refactory-lang/sittir/actions/runs/53201940871) · [Exact runner setup](https://github.com/refactory-lang/sittir/blob/5e625f58e862d81fd54a2a6f94c0ad2d1e7cc2c4/.github/workflows/relative-textref-probe.yml) · [Driver](publish-relative.mjs) · [Raw samples](publication-samples.csv) · [Summary](publication-summary.csv)

The driver uses the January build at [c7814747c](https://github.com/refactory-lang/sittir/commit/c7814747cbdaa5487b545bbfc188b1949f238f96) with its release Rust addon, Node 26.12.0, Linux ARM64 and arena storage. The runner restores the checked runtime and addon from the original benchmark. The first run used 12 rounds of three conditions and the second used 16 rounds of four, balancing order within each run. Every condition starts on a fresh engine and parsed file in the same process. Warmup and requested collections are outside the measured phases. Only the measurement process changes the flag. The default stays off.

- **Off** uses the usual nonpublishing render path. **Current on** exercises the existing publication algorithm. Both relative cases set `publication.on = true` and use the same parsed root, `$update`, replacement table, render guard, native `arenaPublish` and string pool. A Node module hook substitutes the relative commit for `#publishOutput` on just this fixture. No installed JS or Rust files change.
- **Relative tree** uses the immutable binary layout from the earlier prototype. The changed path is prepared during the edit. **Compact runs** use local byte ends for a contiguous run and body-relative callee spans. The edit splits the original run into prefix, replacement and suffix. Both indexes start from known widths for this ASCII fixture. Both are built separately from the parser. The compact path supports this single edit only.
- The relative snapshot holds a source entry alongside the existing syntax tree. The writer supplies a held output entry. On success the snapshot checks owner, root, version and length, swaps the backing, retains the finalized layout and returns its previous hold. A forced cancellation returns the staged hold and preserves the old snapshot. A retry must succeed. A second print reads directly from the retained native entry.
- The driver requires one native publish call in each on condition and zero with publication off. Current on calls `arenaMoveToOutput`. Neither relative case calls it or `arenaFinishMoves`. The owner stays alive while scheduled work runs. Both printed strings must match the exact reference text. After releasing the producing syntax tree, the probe reads the published entry, checks every name, callee byte, position and callee object identity, samples native subrange reads and finally releases the snapshot. Arena live usage must return to zero.
- **Limits.** The published relative snapshot supplies repeat prints and verification reads. The original AST retains its structural holds until explicitly released. General AST queries, further edits, formatting changes, trivia, copies, file publication and arbitrary permutations are outside the measured path. This does not demonstrate a production replacement for step 15a. The checks rely on a known writer layout. Equal total length alone cannot prove a valid layout in general.

## Measurement boundaries

All durations in the samples are milliseconds. Blank fields are inapplicable or unrecorded. `first` spans `engine.render(root)`, string conversion and render handle disposal. `writer` covers the native publication call through its return to JS, including retaining the output. The [existing pool](https://github.com/refactory-lang/sittir/blob/c7814747cbdaa5487b545bbfc188b1949f238f96/rust/crates/sittir-core/src/arena/source.rs) hashes incoming bytes, copies new text and hashes the old key on final removal. The writer and final removal can therefore scale with byte length even when the relative switch touches only one owner.

`commit` is measured after the writer returns and **inside** the first print. In run two `switchAndDrop` covers validation, installing the new state and returning the previous snapshot hold. `schedule` covers the publication count and scheduling cleanup. It does not include the subsequent callback. The short measurements include JS timer overhead. `idle` sums actual scheduled native drain calls after both prints, excluding scheduler wait. `astDrop` and `lastDrop` include a native flush via `arenaMemory()`. The latter releases the separate snapshot. Neither measures V8 heap reclamation.

`withIndex` sums extra index construction, edit and first print. `total` also includes the repeat print, native drains, AST release and any final snapshot release. Both exclude parsing, selecting the edit target and validation after the timers. Compute sums and paired differences within a round before taking the median. Do not add marginal medians or charge the commit twice.

## Reproduce

With a probe checkout and the matching built engine, set `PROBE` to this directory, `MEASURED` to the engine root and `OUT` to an existing results directory, all absolute. The driver checks the compiled JS method shapes and stops if the instrumentation does not match.

```sh
cd "$MEASURED"
SITTIR_BACKEND=native node --expose-gc --no-flush-bytecode "$PROBE/publish-relative.mjs" > "$OUT/relative.log"
cd "$PROBE"
node report-publication.mjs "$OUT/relative.log"
node report-publication.mjs publication-samples.csv
```
