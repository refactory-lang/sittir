# Relative spans and publication

**[Relative spans with publication on, using the native writer](publication.md)** compares off, current on, a relative tree and compact runs. At 6,400 functions the compact commit took 15.4 µs and scheduled no cleanup. The first print took 9.07 ms including the commit.

[New lifecycle measurements with publication off and on](lifecycle.md) cover the actual ARM64 engine and the separate relative model. They include first and repeat prints, name reads, queries, relocation, release and the number of prints needed to recover the extra cost.

Can an edit change the layout of a document, then publish a new byte buffer with one root assignment while every surviving leaf keeps its original reference?

The JavaScript model tests that invariant. The Rust microbenchmark measures the cost of different indexes over the same bytes. A third check imports the repository’s `BaseRows` and `standingRuns` directly. All three run without a native addon. They leave the engine and publication switch untouched.

## Reproduce

Run in this directory inside the repository with Node 22.18+ and stable Rust. There are no packages to install.

```sh
node relative-textref.mjs
node base-rows.mjs
rustc --edition=2021 -O paired.rs -o /tmp/sittir-relative-bench
/tmp/sittir-relative-bench
```

## Why we still need the edit’s occurrence mapping

[base-rows.mjs](base-rows.mjs) supplies synthetic origins at the point immediately after `itemRuns()` in [#noteCells](../../../../packages/common/src/built-arena.ts#L3181-L3208). It calls the unchanged [standingRuns](../../../../packages/common/src/list-runs.ts) and [BaseRows](../../../../packages/common/src/base-slice.ts) methods. It exercises staging, abandoning a whole rewrite and composing a deletion with an insertion. Retained runs give the expected original spans, with a hole for the inserted item.

For a stronger test, repeat the method names `[first, δ, last, δ]`. Reversing them and rotating them left both give `[δ, last, δ, first]` in each group. The old occurrences at the destinations differ.

| List size | Normalized runs per edit | Identical moved rows | Destinations with a different occurrence |
| ---: | ---: | ---: | ---: |
| 800 | 1 | 800 | 798 |
| 6,400 | 1 | 6,400 | 6,398 |

Even the printed **bytes** agree between the two edits. The old list positions tell the writer which bytes to replace. To place a surviving relative TextRef, take its occurrence from the original run and its final position from the writer. The probe checks all callee projections. Sittir must also reconcile the survivor with ownership and final placement before commit.

## What can stay immutable

Each occurrence has a frozen layout. A binary branch places its left child at zero and the right one at the byte width of the left. It stores aggregate width, so later siblings can move without a write to their leaves. Replacing a name creates layout records on its route. A permutation moves whole methods and constructs new list structure. These operations still do work. The root switch happens **after** that work and after the writer has produced the output.

An owner holds one pool entry. While editing, a separate write plan stores runs of that entry and new literals. A second edit splits only the affected runs. An unchanged run needs its old read position and its new logical position until the writer finishes. The writer coalesces adjacent compatible copies. Staging acquires one new entry. Successful publication checks that the owner is current, installs the new backing with the already-finalized layout and drops the old hold. A failed or stale attempt drops its new hold. Copies of clean documents have independent occurrences and can share the original entry. A saved route checks its edit token, so its spelling can survive a print while a structural change expires the route.

**A blind swap fails even at identical total length.** One test inserts a space before the callee and removes one after it. Reading at the old offset returns a space. The oracle catches that control. Staging the two affected layout changes first preserves the callee reference and moves its start by one byte. In Sittir, the writer must provide the final intervals for layout-sensitive regions, including comments, indentation, separators, and line endings. An uncertain placement must keep its proven text or use the normal fallback.

## Model checks

The independent string oracle verifies exact output bytes, every callee’s identity, spelling and logical byte position, and the ordered results of a text predicate. It also checks selected direct routes. These are simulated queries. The model has no grammar, JS/native boundary, or Sittir query planner.

| Workload | Edit visits | Writer plan visits | Copy runs | Callee starts shifted |
| --- | ---: | ---: | ---: | ---: |
| 800 methods, rename middle | 12 | 23 | 2 | 400 |
| 6,400 methods, rename middle | 15 | 29 | 2 | 3,200 |
| 6,400 methods, reverse after print | 12,799 | 12,799 | 6,400 | 6,400 |
| 6,400 methods, alternating two parents over 10 rounds | ≤18 | ≤35 | 2 per round | — |

The rename shifts 3,200 callee positions, and the reversal shifts all 6,400. Neither changes a surviving callee reference. Reversal enumerates the list once to collect methods, rebuilds its index, and visits each copied method in the writer. It skips the interiors. Visit counters exclude index construction, output copying, allocation, validation and garbage collection. They count structural work.

There were 220,908 callee checks across all cases, including a separate 1,000-round stress test over 32 methods in two blocks. That test peaked at two simultaneous pool entries (old and staged output), kept one after commit and none after release. This counts explicit backing holds only. The JS implementation relies on GC for temporary metadata. Native reclamation needs an independent bound. Other cases cover independent owners, duplicate occurrences, UTF-8, CRLF, a failed edit, a canceled file write, supersession, late completion after release, cached and uncached saved reads, and identical repeat prints.

## Rust timing method

Four specialized layouts use the same 32-bit offsets, logical order, input bytes and writer.

| Layout | Stored byte positions | Change after one rename |
| --- | --- | --- |
| Absolute | Method ends and absolute starts of all callees | Shift suffix ends and all affected callee starts |
| Flat relative | Method ends and body-relative callee starts | Shift suffix ends |
| Weighted tree | Binary sums of method widths and body-relative callee starts | Update one route |
| Grouped relative | Absolute start per 64 methods, group-relative method ends and body-relative callee starts | Shift ends in the touched group and starts of later groups |

The grouped variant adds 100 32-bit starts (400 bytes) to 6,400 method ends. The binary tree uses 16,384 width slots in this fixture. Both counts exclude leaf spans, method order and bytes. Group size 64 is a trial choice. A fixed group size still has O(n/64) later groups in the worst case.

Fixture construction and a separate string oracle are outside timing. Each size and call density runs 13 verification steps on both flat and two-block inputs for all four layouts. Each step checks exact emitted bytes, method order, every callee position, predicates and routed lookups. Timing uses one optimized Rust process, warm-up and common calibrated batches with 12 interleaved samples per variant. A balanced order rotates first position and predecessor. Raw samples are in microseconds per operation. Paired ratios use the median of per-round ratios. A ratio below one is faster than the absolute control.

- A rename changes UTF-8 width and emits the entire file from a clean state, repeating at the middle method. The two-block series cycles through ten locations. The timings measure steady-state operations.
- Reverse plan collects old ranges in reverse order without printing. Reverse + print includes that work, output copying and updating the index.
- Predicate scans every call, testing a one-byte callee. Indexed reads resolve 128 deterministic method indices. Routed reads use the same indices with their enclosing ends already resolved outside timing. Neither read row caches the spelling. Ordered traversal carries a running position.
- The fixture fixes each body's width at a given call density. Body offsets follow a known suffix boundary. The benchmark mutates the index in place on success. The JS probe separately exercises rollback. Timings exclude parsing, hydration, actual layout decisions, crossing the JS boundary, backing counts, native destruction, and repeated construction of the initial index. The absolute control eagerly shifts offsets and shares one root backing. The publication-off and step 15a figures come from a [separate engine run](https://github.com/refactory-lang/sittir/actions/runs/53056367833). Do not extrapolate these ratios to the full engine.


## Results on Linux ARM64

[First run](https://github.com/refactory-lang/sittir/actions/runs/53180571355) and [replication with the BaseRows checks](https://github.com/refactory-lang/sittir/actions/runs/53181088923) used identical Rust and model sources, Node 22.24.0, rustc 1.100.1 and `ubuntu-24.04-arm`. Each run covers 800 and 6,400 methods, with one or eight calls per method. [Raw samples](samples.csv) contain all 672 paired rounds across the two runs. [Summary](summary.csv) contains medians, batch sizes, paired ratios and counts of slower samples for each layout. Samples are rounded to five decimal places, summary values to four. Each run repeats batches within one process.

The tables give **median microseconds per operation** in the replication. The last two rows time a whole batch of 128 lookups.

### 6,400 methods with eight calls each

| Operation | Absolute | Flat relative | Weighted tree | Groups of 64 |
| --- | ---: | ---: | ---: | ---: |
| Rename + print | 17.7002 | 13.8395 | 13.4360 | 13.4296 |
| Reverse ranges only | 11.9190 | 11.9194 | 12.0715 | 14.2788 |
| Reverse + print | 61.4881 | 53.5258 | 62.4580 | 58.6098 |
| Alternate + print | 22.3467 | 16.7565 | 16.1660 | 16.2134 |
| Ordered predicate scan | 28.4015 | 29.2748 | 29.4074 | 31.0305 |
| 128 indexed reads | 0.2005 | 0.2257 | 1.2248 | 0.2608 |
| 128 reads with enclosing ends | 0.1745 | 0.1867 | 0.1867 | 0.1866 |

### 6,400 methods with one call each

| Operation | Absolute | Flat relative | Weighted tree | Groups of 64 |
| --- | ---: | ---: | ---: | ---: |
| Rename + print | 5.4065 | 3.3692 | 3.0620 | 3.0995 |
| Reverse ranges only | 11.9184 | 11.9088 | 12.0670 | 14.2638 |
| Reverse + print | 35.2422 | 31.5567 | 41.2280 | 38.0154 |
| Alternate + print | 6.9614 | 3.9879 | 3.4759 | 3.5044 |
| Ordered predicate scan | 6.6081 | 7.4284 | 6.8795 | 8.7467 |
| 128 indexed reads | 0.1662 | 0.2047 | 1.1912 | 0.2372 |
| 128 reads with enclosing ends | 0.1387 | 0.1533 | 0.1508 | 0.1509 |

### Decision

- **Keep descendant spans relative.** With eight calls, flat relative reduced rename + print by 21.6%, reverse + print by 12.7–12.9% and alternating edits + print by 24.8–25.0% across the two runs. The ordered scan cost 3.2–3.3% more. With one call the flat scan penalty grew to 12.4%. Reversing ranges alone stayed essentially level in both fixtures.
- **Evaluate a separate layout index for large lists.** The flat array still updates every following method end on a rename. It is a comparison for dense permutations and a useful small-list option. The weighted tree avoids that suffix walk. With eight calls it cut edit times by about 23–28% but made reverse + print 1–2% slower than absolute. With one call, reverse + print cost about 17% more. The groups of 64 recovered most of the indexed-read loss, with a roughly 20% penalty collecting reversed ranges and a 32% penalty on the one-call scan.
- **Use the route while visiting.** A weighted tree lookup at an arbitrary index took 6.1× the absolute time with eight calls. Supplying the enclosing end cut that to 1.07×. A structural route alone does not supply the byte base for free. Carry the base while traversing. Measure path acquisition and any JS spelling cache separately. Indexed reads here are repeated on warm data. They do not measure a cold cache miss.
- **Next experiment, subject to approval.** Use compact immutable runs of local positions under a weighted list index. Split just the touched run on edits. Walk the list with a running base for ordered visitors and dense permutations, building the next index once as output is emitted. Keep the simpler flat control. This combination has not been timed. Count index construction, splits, compaction and retirement so the work cannot disappear into setup or cleanup.

## Sittir integration gates

The [January engine comparison](https://github.com/refactory-lang/sittir/issues/1948) found 8.9 → 12.5 ms for a one-shot print, 36.2 → 60.1 ms for reversal after print and 16.6 → 24.2 ms for alternating large parents. These add 3.6, 23.9 and 7.6 ms, respectively. The prototype does not exercise those production paths. The microsecond timings above cannot establish that any of those regressions are fixed.

1. Get approval for changing the TextRef ownership invariant in the spec and step 15a. A rendered owner holds the backing. Relative descendants are valid only in that occurrence and layout. An independently live copy or extracted part must acquire an independent backing hold or materialize before detaching. Never retarget a shared pool entry. Distinguish occurrence, owner/allocation generation, edit version and backing version. Keep the current ownership and query barriers on unconverted paths.
2. Reuse candidate origin runs before normalization and sparse changed holder sites even if a cell is unchanged. Verify transfers, copies, additions and deletions at final placement. Compose edits in the current layout. Reuse interiors only for proven identical copy intervals. Use checked backing-relative coordinates from `Placed.copies` and real frame and value intervals elsewhere. Distinguish written range, own text and flank trivia. If proof fails, including ambiguous copies, rewrites and coupled `ERROR` records, keep the last valid state and print without publication.
3. A read resolves the current owner and occurrence, accumulating relative starts. For a dirty layout keep source coordinates distinct from logical positions. Cover `#sliceAt`, `#formerCell`, `#sidesOf`, native standing and text predicates. Bounds and ordinary reads must settle zero moves. Cache decoded spelling only under valid view semantics. Never keep a physical pointer across publication. Check saved routes, text predicates, result order and manual navigation against a fresh parse before and after a print. Include UTF-8, CRLF, comments, nested edits, duplicated values, splice then reverse and reverse twice.
4. Stage the index, affected owners and new holds privately. Commit after file success and owner/version validation, outside edits and builds. Failure, supersession or release cancels the attempt and returns staged holds. Reclaim displaced metadata iteratively on the existing shared 16,384-cell turn budget, accounting for buffer costs. Avoid recursive destruction and chains of past backings. Respect current retained-text limits even without event-loop turns, skipping optional publication when capacity runs out. Test zero, partial and full cleanup, budget one, repeated output, stale completion and final release.
5. Re-run the actual ARM64 harness on the same revisions and fixtures in a separate approved experiment. Compare off, step 15a, flat relative and the indexed prototype using paired orders at 800 and 6,400. Time edit, print, query and cleanup separately and together. Include repeat print, reversal immediately after print, alternating two vs eight parents, copy and release, cold and warm JS reads, and native predicate scans. Count extra cell decodes, visits inside untouched parents, synchronous moves, fallbacks, retained bytes and longest cleanup turn. Require no list-wide publication planning for one rename, no untouched sibling drain, identical output and query semantics, bounded memory and preservation of repeat-print gains. Leave publication disabled until the engine evidence is reviewed.
