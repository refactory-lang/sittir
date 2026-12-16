# Default root rendering

This compares [the experiment before the render change](https://github.com/refactory-lang/sittir/commit/6a9d4473c954dd741723f8e7ccab01a70dfbae07) with [the implementation](https://github.com/refactory-lang/sittir/commit/b41f4de35bb6b53255218234ef08cc4f8f0636d2). Both use the Rust grammar and arena storage.

## First render and repeat renders

All entries are milliseconds per call, including the JavaScript API. The first call follows a fresh parse and any writes, or a fresh build. The timed section excludes those setup operations. Each repeat calls `$render()` again on the same unchanged root. A repeat can return an existing JavaScript string without making another native call.

| Case | First before | First after | Repeat before | Repeat after |
| --- | ---: | ---: | ---: | ---: |
| Unchanged file | 0.1793 | 0.2497 | 0.0572 | 0.0121 |
| One statement comment | 13.6175 | 0.5169 | 12.1094 | 0.0127 |
| 32 statement comments | 20.0998 | 7.5153 | 17.6943 | 0.0117 |
| Comment on the operand of `&mut x` | 23.5126 | 0.3128 | 23.3860 | 0.0105 |
| 6,400 built identifiers | 8.8194 | 8.6027 | 9.0852 | 0.0127 |

Run `node docs/superpowers/probes/2026-12-15-root-backing/render.mjs` after building JavaScript and the Rust addon in the gate profile. Set `SITTIR_DIR` to the checkout to measure. The probe asserts the exact expected output, repeat equality and zero live builder entries after release. It prints raw samples and SHA-256 digests. The file has 1,024 functions. The boundary case puts a reference expression in each function and separates functions with a blank line.

On Linux x64 with Node 24.24.0, eight pairs of processes ran on the same logical CPU in alternating checkout order. Each process discarded two warmups and measured seven fresh roots per case, with five repeats per root. The table gives the median of the process medians. Other build work ran during measurement. Small differences here need a quieter machine before drawing conclusions.

## Comparison with the earlier speed probe

A separate rerun of the earlier `Sittir-render-speed` harness used its existing fixtures and the same two revisions. All 18 workload hashes matched across eight alternating pairs. The change column is the median of the eight paired percentage changes, which can differ from the change between the two medians. The last column counts pairs in which the new code took longer. Timings are medians in milliseconds. For repeated renders of one root, this measures the cost of returning the current text.

| Workload | Before | After | Paired change | Slower pairs |
| --- | ---: | ---: | ---: | ---: |
| First render after one edit | 12.50977 | 0.34454 | −97.17% | 0/8 |
| Render after replacing the same comment | 12.08594 | 0.24293 | −97.65% | 0/8 |
| Repeat one edited file (1,024 functions) | 12.01974 | 0.00442 | −99.96% | 0/8 |
| Repeat one edited file (512 functions) | 6.39796 | 0.00583 | −99.91% | 0/8 |
| Repeat one edited file (128 functions) | 1.85383 | 0.00531 | −99.69% | 0/8 |
| Repeat one edited file (32 functions) | 0.65096 | 0.00654 | −98.92% | 0/8 |
| Repeat a file with 32 edits | 17.40974 | 0.00597 | −99.97% | 0/8 |
| Repeat an edit on the operand of `&mut x` | 23.94108 | 0.01295 | −99.95% | 0/8 |
| Repeat a clean file | 0.03215 | 0.00531 | −82.17% | 0/8 |
| Repeat a fresh parse of the edited text | 0.02879 | 0.00480 | −83.31% | 0/8 |
| Repeat 149 corpus roots | 3.17909 | 1.02546 | −66.96% | 0/8 |
| Repeat 2,000 built functions | 30.01570 | 9.75771 | −65.01% | 0/8 |
| Repeat one built list of 6,400 items | 8.98616 | 0.00523 | −99.94% | 0/8 |
| Repeat the same list as a parsed subexpression | 0.04319 | 0.04956 | 0.39% | 4/8 |
| Repeat a list with 32 placed comments after release | 0.23473 | 0.00572 | −97.60% | 0/8 |
| Repeat a list with 32 shared comments after release | 0.24992 | 0.00324 | −98.32% | 0/8 |
| Build a list of 1,600 reordered items | 41.54953 | 30.87596 | −11.00% | 3/8 |
| Render that fresh list | 9.85240 | 9.62200 | −0.04% | 4/8 |

The first render of an untouched file cost about 0.07 ms more in the cold probe. The first built list and the reordered list were close across paired trials. The largest repeat gains require reusing the same live root between writes. A parsed subexpression has no root cache of its own. Its timing rose in four of eight pairs.

## What the implementation stores

- A default render publishes its successful result on the parsed root's existing source or the fully built root's handle. A render with overrides, a different engine, a diagnostic template render and direct file output bypass this cache. Previously materialized render handles keep their snapshot.
- A side write, an in-place rebuild or an adopting parse invalidates reuse across the arena. This conservative choice also invalidates unrelated roots. Aliases of shared children need no parent index or dirty flags.
- Each read already lists the holders that have been written to. Rendering follows their parent links, sorts the outermost affected spans and uses a strictly enclosing record for an edge when possible. Ambiguous cases keep the existing template or walk fallback. Token boundaries are scanned for indentation changes only.
- A private read adds three 32-bit byte counts to its metadata. They describe the common prefix, common suffix and output length. Leaf spans in those regions read from the default output. The original coordinates exposed to callers stay stable.
- For a localized change the native chunk holds the rendered bytes and the displaced input. A request for the original contiguous input consumes that spelling and restores the original in the same allocation. A later default render can publish again. If more than one eighth of the input would have to be saved, the native entry stays in input coordinates and the owner still reuses the JavaScript output. This experimental limit bounds the space for displaced bytes.
- A shared built child keeps its pooled spelling. The owning root reuses its whole output. Per-occurrence native spans for every built child remain confined to the separate writer experiment. Assigning an absolute offset to a shared child would confuse two placements of the same record.

## Memory after collection

Run `node --expose-gc docs/superpowers/probes/2026-12-15-root-backing/heap.mjs` with the same checkout selection. This stress case holds 20 independent roots with 512 KiB of ASCII payload each, using one long comment per file or a long unique identifier per built list. The probe samples after explicit garbage collection and retains no caller-owned copy of the result. These are median changes from before to after the first render across four pairs of processes.

| Case | Before, JS heap | After, JS heap | After, additional native chunk bytes |
| --- | ---: | ---: | ---: |
| Clean files | 11 KiB | 16 KiB | 0 |
| Edited files | 8 KiB | 16 KiB | 2,400 |
| Built lists | <1 KiB | 10 MiB | 0 |

The edited files reuse the output in place of the JavaScript input. Fully built roots keep the extra output in addition to their pooled spellings. Releasing those roots dropped the extra 10 MiB. Both revisions still held about 10 MiB of pooled text while the engine stayed alive. The probe measures retained heap and native arena counts, excluding transient copies, process RSS and allocator overhead.

The 24 rows from `retention.mjs` matched byte for byte across revisions, including both placements and explicitly shared comments. Each case ended with zero live builder entries.

## Verification

The four focused Rust grammar suites passed all 45 tests with both gate and development addons. Coverage includes replacing a comment at the same site, keeping separate comments on `&mut x` and `x`, reading UTF-8 spans after a length change, shared built children, style changes, release and failed renders. The Rust core passed 480 tests with arena support. The remaining file I/O test tries to bind a Unix socket, which this environment denied on both revisions. Clippy, TypeScript checks for common and Rust, and lint on the changed TypeScript files passed. The format check flagged `built-arena.ts` and `engine.ts` on both revisions.

The output of `validate counts --node-storage arena` matched byte for byte across both revisions for each language, including all 39 counters per language. Each grammar ran in its own process. Rust used the gate profile. Python and TypeScript used matching development builds with `SITTIR_ALLOW_DEBUG_VALIDATE=1`. These runs do not append to validation history, so the comparison uses the command output directly.

| Grammar | Built render and parse | Read render and parse | Portable round trip |
| --- | ---: | ---: | ---: |
| Rust | 2,976 / 2,976 | 149 / 150 | 142 / 150 |
| Python | 2,693 / 2,693 | 116 / 118 | 116 / 118 |
| TypeScript | 2,430 / 2,430 | 118 / 119 | 118 / 119 |

The workspace suite did not pass in full. I compared the two 1,441-file runs by file and test name, excluding the new `root-backing.test.ts` from the comparison. The initial runs had incomplete builds. I reran 287 files with different outcomes, missing cases or stale builds on the implementation. All newly failing assertions were in `line-endings.test.ts`, which loads several grammars together. The gate and development libraries exported different symbols. After building all five grammars with the same development profile, both revisions passed all 416 line-ending tests.

I also reran 23 suites covering source lifetime, comment placement, edits after release and related behavior on both revisions with matching profiles. Five suites needed the development override above. Their 84 tests passed. Across the 23 suites, each revision had the same 414 passes, 34 failures and 8 skips. The failures included 25 native layout checks in a workspace without C#, Go or Java bindings, plus nine existing formatting assertions.

After substituting those reruns, no previously passing test failed by file and test name. The comparison across 1,440 common files still has 1,278 failed tests and 92 suite errors on the implementation, all also failing on the baseline. These counts combine runs with different build prerequisites. The largest groups involve the pinned build, unavailable addons and mixed-profile loading. They also include 26 existing failures in `written-side-keeps-source.test.ts`. Six failures cleared after rebuilding and rerunning. The comparison cannot attribute those six changes to rendering or rule out regressions in tests that could not run.
