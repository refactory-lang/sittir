# Rendered text and ownership experiments

**Historical controls · 2026-12-18** · [Design and decision register](../../specs/2026-12-16-textref-rendered-text-design.md#decision-register)

The [editing API](../../specs/2026-12-16-textref-rendered-text-design.md#owner-edits) offers two operations with the same draft fields and scoped builders. A changed `$with(callback)` or `$with.slot(value)` produces an [independently owned result](../../specs/2026-12-16-textref-rendered-text-design.md#exclusive-structural-ownership) for the selected receiver. The original and its read capabilities stay intact. A callback without writes keeps the identical receiver. `$update(callback)` [changes the existing owner](../../specs/2026-12-16-textref-rendered-text-design.md#updating-an-existing-owner). Only a successful callback commits its changes. The owner immediately releases displaced records at commit. A throw or failed validation leaves the tree unchanged. Compatible text may still supply render spans. The [implementation plan](../../plans/2026-12-18-textref-rendered-text.md) specifies the integrated checks.

The experimental baseline is [`ef805f1`](https://github.com/refactory-lang/sittir/commit/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3). The tests below describe historical versions of the API and standalone models. The two publication paths under exclusive ownership and the native replacement-table renderer remain design work.

| Question | Observed result | Consequence |
| --- | --- | --- |
| Can one table serve a rebuilt call and its parent? | The compatible projections matched whole and standalone renders. Independent edits produced independent outputs in the model. | The current owner may project the same rows for matching coordinates and edits. Remove references to displaced records before recycling storage. |
| Are byte bounds sufficient for every edit? | No. An insertion at a boundary can belong to either neighbor. | Widen to an owned interval with complete output or decline the splice. |
| Is lookup likely to dominate? | A 6,400-row hit or miss took about 34 ns in isolation. Building that table one edit at a time took about 3.76 ms. | Focus measurements on composition, list construction and first render. |
| Does a fresh leaf release its old file? | The list and its elements wrapper each retained the parsed holder. Either one held the extra 4 MiB. | Detach both and replace every lookup through the old read. |
| Can copied and generated formatting coexist? | The existing writer respaced `x  +=  1` and changed the block. A token splice preserves the gaps. | Copy compatible runs and format only the generated region. |

The [JS draft experiment](draft/README.md) tests multiple edits, string coercion and scoped construction with the old JS arena writer. Its callback preserves the receiver as `$with` requires, but the prototype retains unchanged records through counts. The [earlier replay](ownership-replay/README.md) compares two ways of counting shared records. In the proposed design only immutable text and context-free TextRef descriptors can be shared.

The [full-copy model](ownership-replay/exclusive.md) estimates the structural payload of a changed `$with` result. Over 1,216,780 edit positions in 1,411 accepted Rust, TypeScript and Python files, duplicating a file averaged **143,614 bytes** of record and run payload. Duplicating only the nearest compound list item averaged **240 bytes**. Neither estimate predicts the cost of `$update`. Measure memory use, edit time and release time separately for both operations on an integrated implementation.

## What was exercised

- [table.mjs](table.mjs) is an independent UTF-8 byte model. It uses strings for completed targets and object identity for the captured state of a delayed job. It has no arena, real concurrency, scheduling or layout engine.
- [arena.mjs](arena.mjs) runs the baseline Rust grammar through JavaScript, uses both storage modes for output checks and restricts memory and timing measurements to arena storage. It imports the byte model for the shared-child comparison.
- [lookup.rs](lookup.rs) measures a sorted flat table of three-word rows. It includes a brute-force comparison and checks sequential and batched composition. No native renderer or allocator changes are involved.
- [ownership.mjs](ownership.mjs) isolates the two counted holder links on the experimental build and tests independently owned values with the same grammar. Run it in its own process. It temporarily intercepts one method on a fresh arena for the negative controls, restores it immediately after construction and never changes the package files.
- [release-orders.mjs](release-orders.mjs) enumerates a finite graph of ownership and publication events. It operates entirely on model counters.

Run the following from the repository root with Node 26.15.0. The arena and ownership probes require built JavaScript packages and the matching Rust grammar addon from the experimental branch. Set `SMTREE_DIR` to the built checkout when running from a separate docs checkout. The reported run used the existing development addon on macOS arm64. The standalone Rust probe used rustc 1.100.1 with optimizations. A pinned checkout toolchain may differ.

```sh
P=docs/superpowers/probes/2026-12-17-textref
node "$P/table.mjs"
SMTREE_ALLOW_DEBUG_VALIDATE=1 node "$P/arena.mjs"
SMTREE_ALLOW_DEBUG_VALIDATE=1 node "$P/ownership.mjs"
node "$P/release-orders.mjs"
D=$(mktemp -d)
rustc --edition 2021 -O "$P/lookup.rs" -o "$D/lookup"
for i in 1 2 3; do "$D/lookup"; done
```

## Projection and repeated edits

**Historical byte model.** The model enumerated 1,884 histories of one to three edits across three leaves with 12 choices per step. Each edit selects a leaf and substitutes one of four spellings, including a deletion and a comment. The test alphabet includes different UTF-8 widths. Each line ends in CRLF. It compared 9,424 projections of whole inputs, enclosed slices and previous versions to freshly constructed bytes. It also checked 5,655 translated slices in the materialized output. All passed. These checks exercise byte arithmetic. A deletion in the model need not form a valid program.

| Case | Check |
| --- | --- |
| Same input, two edits | The same old interval produces `long` in one result and `z` in another. Both inputs remain readable. |
| Repeated occurrence | The second `x` in `[f(x), f(x)]` lies at byte 9. The local offset 2 of a standalone `f(x)` would overwrite the wrong byte. |
| Partial overlap | A row starting before a slice and crossing into it forces a fallback. Misaligned UTF-8 and CRLF cuts are refused. |
| Insertions | Both `x!` followed by `y` and `x` followed by `!y` produce `x!y`. Their left slices differ. The model refuses a bare empty interval. |
| Edit inside an insertion | Replacing `x` with `g(t)` then editing `t` rewrites the original target to `g(u)`. Complete enclosing replacements can absorb prior rows. |
| Delayed publication | A failed job leaves both holds available. A later job using an old state is refused even when the source and bounds match a different table. A separately held child still renders. This is a state model only. |

**Cross-check with the baseline.** The same child `[x]` appears twice in one list and once in a different list. Rebuilding just the second occurrence yields `[[x], [long]]` or `[[x], [/* note */ x]]`. The model and actual outputs agree in arena and object storage, with parent first and child first. The original and the other root stay unchanged. Placement can adopt a handle's count. A second live parent keeps the child available for the check that releases the first parent before rendering the child again.

## Spacing and positions

**Baseline.** In both storages a rename of `x` to `long` in the following input rendered the expression as `long += 1`. An exact token splice gives `long  +=  1`. The complete rebuild also expanded the block and added an empty line. The original render remained byte-identical.

```rust
fn f() { x  +=  1; }
fn 東京() {}
```

The UTF-8 span of `東京` in the parsed input was `[24, 30)`. Its start in the edited output was 30. Its start in the standalone second function was 3. The parsed span remained `[24, 30)` after both renders. This is a counterexample to using the last rendered offset as a stable file position.

**Design expectation.** Byte 9 is the changed `x`. Replacing only `[9,10)` with `long` leaves both original gaps, the one-line block and the single newline before the second function intact. The new start of `東京` is 27. A whole-expression replacement lets the writer supply `long += 1` while copying the surrounding block. The function's own text was unchanged even in the baseline. Its preceding gap was regenerated. These exact and mixed outputs are design witnesses, separate from the observed baseline output at byte 30.

**Trivia regression case.** In both modes the donor leaf renders `/* note */ x`. Moving a parsed donor into the second position of `[a, x]` via `$with.elements` yields `[a, /* note */ x]`. Using a built donor with a written leading side yields `[a, x]`. The script reports this difference as baseline behavior. Both operations should place the chosen effective side consistently. A caller must still be able to clear it explicitly.

## Storage and lifetime

The numbers are `diagnostics.arenaMemory().chunks` in bytes after releasing the read and rendering the surviving list twice. Each case uses a fresh engine. The padding is an unrelated block comment in a second function. The same values were observed immediately before rendering. All arena probe cases that check release ended at zero live entries. Chunk capacity, allocator overhead, JS heap and RSS are distinct measurements.

| Surviving value | No padding | 4 MiB padding |
| --- | ---: | ---: |
| New list containing only a placed parsed leaf | 9,912 | 9,912 |
| New list containing only a placed parsed call | 9,736 | 4,208,032 |
| Rebuilt list retaining only the old leaf | 14,872 | 4,213,168 |
| Rebuilt list containing only a fresh identifier | 14,872 | 4,213,168 |
| Rebuilt list retaining the call | 9,736 | 4,208,032 |
| Placed leaf plus a separately retained call | 14,872 | 4,213,168 |
| Same leaf after releasing the call | 9,912 | 9,912 |

### What keeps the old input alive

The input is `const A: [u8; 2] = [x, f(y)];` followed by a function whose block comment carries the padding. Replace both elements with a single built identifier `z`. The surviving value renders as `[z]`. The traced build has **two independent links**, even though no old child was selected.

1. [The rebuild](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/packages/common/src/utils.ts#L145) goes through [sourcedRecord](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/packages/common/src/utils.ts#L324) once for `ArrayExpressionListElements` covering `[20,27)` and once for `ArrayExpressionList` covering `[19,28)`. [rebuiltFromParsed](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/packages/common/src/built-arena.ts#L2164) passes the old holder, site and span. [#baseNaming](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/packages/common/src/built-arena.ts#L2269) takes a count of the holder. [Sides.tree](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/semmetree-core/src/arena/side.rs#L739) stores the record address for a named site. The probe decodes both new side entries and checks the actual keys and spans.
2. Both parsed holders address the same read. The read owns [the input entry](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/semmetree-core/src/arena/built_write.rs#L75) and [its directory of spans, starts and TextRef chunks](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/semmetree-core/src/arena/built_write.rs#L185). The [release walk](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/semmetree-core/src/arena/count.rs#L742) drops these separately. [TextRef chunks](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/semmetree-core/src/arena/count.rs#L602) also hold the string chunks their descriptors reference. Dropping a root handle removes that root's count. A surviving parsed child can still require the read.
3. [Native publication](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/semmetree-core/src/arena/backing.rs#L128) requires an eligible parsed root. The rebuilt list fails that test. [The JavaScript output cache](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/packages/common/src/built-arena.ts#L951) can answer the next render without severing the two links. The [source cache sweep](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/packages/common/src/built-arena.ts#L483) clears its strings when native storage retires.
4. The links have consumers. [Native preparation](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/semmetree-core/src/arena/prep.rs#L334) uses the old record for slot layout and missing sides. JavaScript [defers unit transfer](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/packages/common/src/utils.ts#L268) and [carries a place](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/packages/common/src/node-data.ts#L344) for further lookups. Numeric coordinates alone can become stale even when they no longer own bytes.

**Isolation.** In a private arena, let each selected call to `rebuiltFromParsed` return its just-built, privately owned draft without attaching the old holder. Complete deferred unit transfers before releasing the input for this comparison. Read the native liveness checks, the arena byte counter and the length of the JavaScript source cache, then repeat after two renders. The file root had no count in every row. The values were unchanged across both renders.

| Links installed | Parsed holders still live | Read live | Chunk bytes, no pad | Chunk bytes, 4 MiB pad | JS input length with pad |
| --- | --- | --- | ---: | ---: | ---: |
| Both | Outer and inner | Yes | 14,872 | 4,213,168 | 4,194,352 |
| Outer only | Outer and inner | Yes | 14,872 | 4,213,168 | 4,194,352 |
| Inner only | Inner | Yes | 14,872 | 4,213,168 | 4,194,352 |
| Neither | Neither | No | 9,912 | 9,912 | 0 |

The old outer record owns the inner record structurally. The inner alone can keep the read alive. The length is in JavaScript code units for this ASCII fixture. It cannot be added to arena chunk bytes to estimate resident memory. The original root may still have a JS variable in the probe. Counts and cache fields are tested explicitly.

**Why removing the links fails.** Suppressing the outer link loses the leading or trailing block comment in two separate fixtures. Suppressing both without first transferring unit sides causes the first render to consult a released record. After early transfer the bare list renders twice, yet reading `$trivia.leading()` follows the stale outer address and a second `$with.elements` follows the stale inner address. The probe asserts these failures on the test double. The unmodified baseline keeps the read alive.

**Independent ownership control.** With the existing builders, give the result its own array and elements records, use the parsed comment content to build both effective sides, and give it either a fresh identifier or a separately placed parsed leaf. Do not attach the original place. Vary padding, the leaf, whether a second list keeps the parsed call, and whether the result renders before input release. All 16 combinations settled at 9,912 chunk bytes after the last source owner released. The separate call kept the read live until released. In every combination, the read retired, both JS source fields cleared, a new parse could coexist, both comments remained readable and a second edit produced `/* prefix */ [again] /* suffix */` after releasing the earlier result. All ended with zero live entries. This establishes a working ownership shape for this fixture. It does not exercise an integrated immutable editor or native rebase.

**Release order model.** Across 630 legal orders of seven events, 4,410 intermediate states satisfied the counter checks. The model cancels jobs and disposes all owners at each prefix. It checks a failed publication, two successful publications, an independently retained version, a retained child, read release, separate spelling lifetime and 504 cleanups that cannot write to a released or superseded child. The second publication visits the child synchronously. This finite model predates exclusive ownership. Test successful commits, rejected writes and late cleanup after address reuse separately. No stale view or pending job may follow a displaced record.

### Neighboring pooled spellings

Keep `[x]`, build and release a second list with one spelling of 16 bytes or 4 MiB, then build and release 4,200 other distinct identifiers. Three fresh engines per size gave identical results.

| Stage | 16 bytes | 4 MiB |
| --- | ---: | ---: |
| Immediately after releasing the second list | 9,912 | 4,204,228 |
| After the additional identifiers | 65,240 | 4,259,556 |
| After releasing `[x]` | 53,944 | 53,944 |

The pool already shares equal text across grammatical kinds. A TextRef chunk can hold a string chunk on behalf of many references. To reclaim dead independent spellings, retire obsolete interning entries and their holds at the last live owner. A new counter with the same coarse retention edges would leave the problem in place. A new count for each spelling is a candidate. These numbers do not determine its exact encoding or its cost.

### Span storage

The [native span test](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/semmetree-core/src/arena/side.rs#L2144-L2155) covers 65,533 and 65,534 bytes at the width boundary. The following word counts assume a new layer with one mask and one lower address. They exclude table contents, counts, padding and allocator costs.

| Representation | Regular slice | Extended slice |
| --- | ---: | ---: |
| Inline | 5 | 6 |
| Inline plus table address | 6 | 7 |
| Pointer and unique external TextRef | 6 | 7 |
| Pointer, unique external TextRef and table address | 7 | 8 |

An existing reusable descriptor changes this arithmetic. Retain the inline default for unique compound spans until measured sharing, write frequency and actual access costs justify a different encoding.

## Lookup and composition

Each timed lookup visits a sorted, disjoint table of positive-width intervals. The shuffled workload uses 65,536 queries, half single hits and half misses for nonempty tables. The zero-row workload always misses. Each process takes one warmup and eleven samples. Values below are the median of three process medians. The lookup includes the target read and accumulation. The compiler may specialize trivial cases. Results exclude the side-record lookup, allocation of real targets, layout, writing output, ownership and cleanup.

| Rows | Lookup (ns/query) | Sequential flat copies (µs) | One stable batch (µs) |
| ---: | ---: | ---: | ---: |
| 0 | 0.36 | 0.001 | 0.001 |
| 1 | 2.89 | 0.011 | 0.011 |
| 8 | 9.46 | 0.213 | 0.021 |
| 64 | 17.22 | 2.888 | 0.407 |
| 1,024 | 26.77 | 115.292 | 7.001 |
| 6,400 | 33.88 | 3,762.750 | 55.150 |

Every run checked 417,792 lookup checksums against a linear scan, including multi-row intersections, and compared final tables for shuffled and repeated replacements. The Rust benchmark checks overlap, not whether a splice is safe. The byte model separately rejects partial coverage. The immutable sequential case allocates and copies a new vector at every step. At 6,400 rows that is 245,798,400 cumulative bytes of row writes versus a final table of 76,800 bytes. These are calculated volumes, not measured peak memory. Batching is appropriate where intermediate states need not be exposed. This comparison does not establish end-to-end speedup.

## Wide lists on the baseline

Median milliseconds across eleven measured runs after four warmups, alternating the two cases. The list contains `x` at every site. Change the last item to a fresh `long` or a parsed `x` with a leading block comment. The incoming array is copied before timing. The rebuild includes the JS spread and `$with.elements`. First render includes string materialization. Every trial compares prior, edited and repeated output and releases the result. Values below come from one run of the formatted script. Absolute timings are specific to the development build.

| Items | Rename rebuild | Rename render | Comment rebuild | Comment render |
| ---: | ---: | ---: | ---: | ---: |
| 64 | 0.059 | 0.276 | 0.083 | 0.326 |
| 1,024 | 0.396 | 3.999 | 0.456 | 4.448 |
| 6,400 | 1.843 | 24.475 | 2.059 | 27.334 |

The baseline rebuilt a list run before rendering. With `$with`, a changed list receiver needs an independent run and all surviving item structure. With `$update`, a fixed-width replacement can reuse the run and leave untouched items in place. Resizing can move surviving edges to a new run. Measure these cases separately from rendering. The lookup and list probes use different builds and workloads.

## Baseline test record

The tests below exercise the unmodified experimental runtime. Rust used the repository toolchain, rustc 1.100.0. The JS checks used Vitest 4.1.5 and the development Rust addon. Commands assume a built checkout and a shell with brace expansion.

```sh
RUSTC_WRAPPER='' cargo test --locked --offline -p semmetree-core --lib --features arena
cd packages/rust
SMTREE_ALLOW_DEBUG_VALIDATE=1 ../../node_modules/.bin/vitest run --configLoader runner \
  tests/{root-backing,parsed-side-rows,with-same-value-trivia,rebuilt-list-trailing,leaf-text-release,record-render-options,with-list-setter,parsed-release,leaf-render-routes,parse-dispose-retention,written-side-keeps-source,fold-in-place-trivia}.test.ts
```

- Rust passed 481 of 482 tests. The environment refused a Unix socket bind in `file_io::tests::a_path_that_is_not_a_regular_file_is_refused`. An explicit rerun skipping only that case passed 481 with one filtered out.
- JavaScript passed 95 of 129 tests across 12 files. The 34 baseline failures were in `written-side-keeps-source` (26), `leaf-render-routes` (4) and `fold-in-place-trivia` (4). Keep the failures visible and compare against the same checkout. These tests exercise the old in-place API. The probes add no runtime fix.
- The checks above leave native splice correctness, real asynchronous cleanup, position reporting after reclamation, whole-suite compatibility and production performance unproved. A future candidate must preserve compatible output, pass the release controls and account explicitly for any intended changes in behavior.
