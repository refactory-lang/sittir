# Relative spans with publication on, without a relocation queue

**The compact relative commit took 15.4 µs at 6,400 functions, compared with 8.46 ms for current publication.** The binary relative tree committed in 14.9 µs. These timings start when the native writer has returned a held pool entry. They include validating the owner, installing the new root state, returning the snapshot’s old hold and incrementing the publication count.

In [the final ARM64 run](https://github.com/refactory-lang/sittir/actions/runs/53202329821), relative publication scheduled **zero callbacks and zero microtasks**. Across both relative implementations, both sizes and all 16 rounds (64 measured cases), the writer published once per case and no descendant moves were requested. A repeat print reused the output entry.

This is a narrow integration experiment with the January Sittir engine, real Rust writer and native string pool. A process-local JS hook hands the output to a separate relative snapshot for one middle rename. The original AST keeps its own structural records until explicitly released. General syntax-tree queries and edits on the published snapshot remain unimplemented.

## Which work remains

- **Printing.** The full first print was 8.85 ms off, 17.58 ms current on, 9.11 ms with a relative tree and 9.07 ms with compact runs. The compact version paid a median paired **+0.22 ms** versus off and saved **8.45 ms** versus current on. Keeping the new entry still hashes and may copy bytes. The 15.4 µs commit is one part of the 9.07 ms print.
- **Scheduling.** At 800 functions the relative paths and off each made zero native drains. Current on made three. At 6,400, `$update` already scheduled one immediate callback before printing in every condition. Off and both relative paths made that one routine drain. Current on made 14. Ordinary batching of releases and reusing or freeing arena buffers continue. The earlier explicit call to `#drainLater()` for relative publication was unnecessary.
- **Setup.** The full JS layout took 6.19 ms to build. One compact run of local byte ends took 0.44 ms. The rename splits that run into a prefix, one replacement and a suffix. Including layout creation and edit as well as the first print, compact runs cost a paired **+0.88 ms** over off. With two prints, scheduled native work and release included they saved **7.52 ms** versus off. The experiment uses known ASCII widths. Measure incremental parse/build costs, memory and multiple edits before applying this to arbitrary documents.
- **Release.** The compact snapshot took 0.16 ms to release its final entry through the native flush. Releasing the original AST took 12.90 ms. No general release saving is established. The commit returns a hold while the original AST still owns its source. Removing the last hold on a large source can cost more.

## 6,400 functions

Medians from 16 balanced rounds, in **milliseconds** except drain counts. Writer and commit are both inside the first print. Dashes indicate a phase without a separate timer or one that does not apply.

| Phase | Off | Current on | Relative tree on | Compact runs on |
| --- | ---: | ---: | ---: | ---: |
| Build extra layout | — | — | 6.1875 | 0.4399 |
| Edit, including any relative path change | 2.8865 | 3.3935 | 3.2109 | 3.1732 |
| First print | 8.8460 | 17.5787 | 9.1053 | 9.0726 |
| Writer and new entry, inside first print | — | 8.9695 | 9.0024 | 8.9275 |
| Commit, inside first print | — | 8.4593 | 0.0149 | 0.0154 |
| Repeat print | 8.6896 | 0.1547 | 0.1023 | 0.2003 |
| Scheduled native work after both prints | 0.0470 | 13.1467 | 0.0385 | 0.0373 |
| Native drain calls, count | 1 | 14 | 1 | 1 |
| Release including flush and snapshot drop | 12.9144 | 12.9225 | 13.0977 | 13.0579 |
| Layout + edit + first print | 11.7310 | 21.2865 | 18.6226 | 12.8753 |
| Layout + edit + two prints + drains + release | 33.4489 | 47.5661 | 31.9045 | 26.3062 |

In the compact condition the commit ranged from 8.1 to 38.5 µs. The current algorithm passed 6,401 unchanged root addresses to native code per print. Both relative paths passed none. All callee identities and positions were checked against the actual native output after releasing the producing AST.

## 800 functions

| Phase | Off | Current on | Relative tree on | Compact runs on |
| --- | ---: | ---: | ---: | ---: |
| Build extra layout | — | — | 0.9389 | 0.1297 |
| Edit, including any relative path change | 1.8125 | 1.8266 | 1.8636 | 1.6918 |
| First print | 1.2620 | 3.1435 | 1.3486 | 1.3333 |
| Writer and new entry, inside first print | — | 1.2484 | 1.2566 | 1.2311 |
| Commit, inside first print | — | 1.8314 | 0.0114 | 0.0110 |
| Repeat print | 1.1576 | 0.0750 | 0.0426 | 0.0414 |
| Scheduled native work after both prints | 0.0000 | 1.6946 | 0.0000 | 0.0000 |
| Native drain calls, count | 0 | 3 | 0 | 0 |
| Release including flush and snapshot drop | 1.7125 | 1.7066 | 1.7682 | 1.7596 |
| Layout + edit + first print | 3.0645 | 5.0883 | 4.1910 | 3.2677 |
| Layout + edit + two prints + drains + release | 5.9565 | 8.5593 | 6.0323 | 5.0504 |

The compact handoff took 11.0 µs at 800. Work was confined to the root at both sizes. These short timers include JS and clock overhead.

## Earlier controls

The [first three-condition run](https://github.com/refactory-lang/sittir/actions/runs/53201633830) measured 18.6 µs at 800 and 17.8 µs at 6,400 for the relative tree, with explicit cleanup scheduling. The [four-condition run](https://github.com/refactory-lang/sittir/actions/runs/53201940871) measured 24.7 µs at 6,400 for compact runs with that request. The final run removed it and instrumented scheduling. At 6,400 the original request could coalesce with the edit’s existing one. Do not attribute the whole difference between runs to scheduling. Compare conditions within a run.

## What runs

[Initial run](https://github.com/refactory-lang/sittir/actions/runs/53201633830) · [Replication and compact runs](https://github.com/refactory-lang/sittir/actions/runs/53201940871) · [No publication drain](https://github.com/refactory-lang/sittir/actions/runs/53202329821) · [Exact runner setup](https://github.com/refactory-lang/sittir/blob/9ce20a0ac67335f2d16b112aa0b7a6469b684f76/.github/workflows/relative-textref-probe.yml) · [Driver](publish-relative.mjs) · [Raw samples](publication-samples.csv) · [Summary](publication-summary.csv)

The driver uses the January build at [c7814747c](https://github.com/refactory-lang/sittir/commit/c7814747cbdaa5487b545bbfc188b1949f238f96) with its release Rust addon, Node 26.12.0, Linux ARM64 and arena storage. The runner restores the checked runtime and addon from the original benchmark. The first run used 12 rounds of three conditions and the next two used 16 rounds of four, balancing order within each run. The last run removes the explicit publication drain from both relative conditions. Every condition starts on a fresh engine and parsed file in the same process. Warmup and requested collections are outside the measured phases. Only the measurement process changes the flag. The default stays off.

- **Off** uses the usual nonpublishing render path. **Current on** exercises the existing publication algorithm. Both relative cases set `publication.on = true` and use the same parsed root, `$update`, replacement table, render guard, native `arenaPublish` and string pool. A Node module hook substitutes the relative commit for `#publishOutput` on just this fixture. No installed JS or Rust files change.
- **Relative tree** uses the immutable binary layout from the earlier prototype. The changed path is prepared during the edit. **Compact runs** use local byte ends for a contiguous run and body-relative callee spans. The edit splits the original run into prefix, replacement and suffix. Both indexes start from known widths for this ASCII fixture. Both are built separately from the parser. The compact path supports this single edit only.
- The relative snapshot holds a source entry alongside the existing syntax tree. The writer supplies a held output entry. On success the snapshot checks owner, root, version and length, swaps the backing, retains the finalized layout and returns its previous hold. A forced cancellation returns the staged hold and preserves the old snapshot. A retry must succeed. A second print reads directly from the retained native entry.
- The driver requires one native publish call in each on condition and zero with publication off. Current on calls `arenaMoveToOutput`. Neither relative case calls it or `arenaFinishMoves`. The owner stays alive while scheduled work runs. Both printed strings must match the exact reference text. After releasing the producing syntax tree, the probe reads the published entry, checks every name, callee byte, position and callee object identity, samples native subrange reads and finally releases the snapshot. Arena live usage must return to zero.
- **Limits.** The published relative snapshot supplies repeat prints and verification reads. The original AST retains its structural holds until explicitly released. General AST queries, further edits, formatting changes, trivia, copies, file publication and arbitrary permutations are outside the measured path. This does not demonstrate a production replacement for step 15a. The checks rely on a known writer layout. Equal total length alone cannot prove a valid layout in general.

## Measurement boundaries

All durations in the samples are milliseconds. Blank fields are inapplicable or unrecorded. `first` spans `engine.render(root)`, string conversion and render handle disposal. `writer` covers the native publication call through its return to JS, including retaining the output. The [existing pool](https://github.com/refactory-lang/sittir/blob/c7814747cbdaa5487b545bbfc188b1949f238f96/rust/crates/sittir-core/src/arena/source.rs) hashes incoming bytes, copies new text and hashes the old key on final removal. The writer and final removal can therefore scale with byte length even when the relative switch touches only one owner.

`commit` is measured after the writer returns and **inside** the first print. In run two `switchAndDrop` covers validation, installing the new state and returning the previous snapshot hold. `schedule` covers the publication count and scheduling cleanup. In run three `commit` covers validation, installation, returning the old hold and incrementing the publication count. The hook observes calls to `setImmediate` and `queueMicrotask` during edit, the first print, handoff and repeat. `handoffImmediate` and `handoffMicrotask` count new requests during the switch itself. The waiting loop observes already scheduled native drains and never calls `arenaDrain` directly. The short measurements include JS timer overhead. `idle` sums actual scheduled native drain calls after both prints, excluding scheduler wait. `astDrop` and `lastDrop` include a native flush via `arenaMemory()`. The latter releases the separate snapshot. Neither measures V8 heap reclamation.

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
