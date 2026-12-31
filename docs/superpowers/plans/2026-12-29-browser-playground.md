# Browser execution and playground implementation plan

**Status** — Proposed. The [reference UI](../probes/2026-12-29-browser-playground/README.md) and the [WASI worker experiment](../probes/2026-12-29-wasm-runtime/README.md) run separately. Browser packages, integrated UI and production translation remain open.

**Designs** — [Browser engine](../specs/2026-12-29-browser-engine-design.md), [playground](../specs/2026-12-29-playground-design.md), [Lowerings](../specs/2026-12-30-lowerings-design.md), [translation](../specs/2026-12-29-portable-translation-design.md). Keep the existing project codemod plan separate. Record the executor, tested revisions, failures and measured outputs on each implementation change.

The HTML prototype is frozen. Do not extend its mock parsers. Remove one-off scripts once the fixtures move into the engine tests. Move any lasting developer command into `packages/tools`.

## 1. Establish the reference and choose the host boundary

**Status** — Native test cases and current browser import failures reproduced. Proposed packaging remains open.

- [x] Inventory existing grammar Wasm exports. Measure JavaScript chunks separately from engine binaries. Verify a direct and a portable query, one real draft edit, a manually mapped portable build and its reparse on both native storages.
- [ ] Turn the examples into common expected-result fixtures in the engine tests. Add independent slot oracle cases for Python argument counts and positions. Require getter agreement as well as native/browser agreement.
- [ ] Review the remaining live-tree and JavaScript packaging work against the native library design. Record the agreed common interface, asset selection, lifetime responsibilities and missing operations before production changes. Keep implementation of native packaging independent.
- [ ] Isolate the host dependencies in `packages/common/src` and generated language hooks. Test import resolution from installed packages in a real module worker. Fail on any reachable Node-only import or browser use of unguarded process state.

## 2. Link and execute one real grammar

**Status** — The WASI experiment runs. Production selection and release tests remain open.

- [x] Link a static `wasm32-wasip1` engine with generated readers, printers, C scanners and existing N-API bindings through emnapi. Exercise all eight grammar crates, both storages and the six available portable surfaces. Check the native export inventory and compare two worker lifecycles.
- [ ] Compare a wrapper without N-API, the C sysroots and host imports before production packaging. Record asset sizes, copies and lifetime behavior.
- [ ] Compare the two C/Rust target choices in the engine design. Require a worker to instantiate and dispose the artifact twice. Prove a generated read, a portable selector, one `$update`, a render and reparse of the same input as the native fixture. Check Unicode spans and malformed input. Publish measurements before deciding on module layout.
- [ ] Implement the object and arena paths with allocation and release tests. Grow memory between reads, recycle an allocation, reject a stale or foreign reference, cancel deep nesting and prove the next request succeeds. Keep storage capability explicit while either is incomplete.

## 3. Generate browser packages and add the second language

**Status** — Open. Depends on the host boundary and one working grammar.

- [ ] Extend `packages/codegen/src/emitters/pinned/engine-modules.ts` and native crate generation. Reuse existing generated hooks, wrapper, query plan, draft and projection code. Add regeneration, export-map, version-skew and no-Node bundle tests. Make the ordinary native build and tests pass unchanged.
- [ ] Load TypeScript and Python in one worker. Test duplicate numerical handles owned by different instances, disposal in both orders and a target build receiving a foreign live value. Compare a module per language to the two-language build. Record transfer, startup and peak resident memory for both shapes.
- [ ] Check import graphs for direct queries, portable inspection, full portable construction and two-language translation. Keep unrelated languages out. Measure source-only projection separately from target construction. Verify cached and cold starts and a mismatched asset deployment.

## 4. Wire the target build and cover all literals

**Status** — The [worker experiment](../probes/2026-12-29-wasm-runtime/README.md) builds one selected object as a map. The TypeScript-to-Rust comparison covers only its Boolean guard. Neither experiment establishes a general code lowering.

- [ ] Enforce the [portable transfer rule](../specs/2026-12-25-portable-api-design.md#moving-between-engines) at source export and destination admission. Check complete decomposition before translation or a lowering in the same engine too. Keep ordinary local projection and rebuilding unchanged.
- [ ] Put an opaque child last in a nested list, then repeat in trivia. Try two instances of one language, different languages, both storage modes and worker transfer. Warn at the route. When the source can finish the child, continue and compare with fully owned input. Otherwise require an unresolved warning, zero lowering calls, no published prefix and balanced temporary holds. Repeat with structure verification disabled. A local carried-node round trip remains a control.
- [ ] Compare source-backed and owned text leaves on fully materialized parsed and built inputs. After materialization, dispose the source before target admission. Disallow further source reads, including text. Render and reproject in the target. Verify bytes, routes, equal-spelling occurrences and trivia.
- [ ] Count imports separately from lowerings. Reads, local placements and reattachment of a destination node cause neither. A compatible foreign node has one subtree import and zero lowerings. A foreign literal in a mixed list triggers one import and only the needed nested calls. Exercise scalar slots, public builders and draft list edits. Force the last attachment to fail and verify rollback of the entire edit. A changed source must be reprojected on its next import.
- [ ] Rebuild from the destination root for every cross-engine transfer. Trace parent entry before child entry, a direct parent with lowered children and a parent that consumes children without invoking their original builders. Force a late failure and check that no root or partial placements escape. Compare object to arena and arena to object within one grammar.
- [ ] Implement [lazy path bindings](../specs/2026-12-30-lowerings-design.md#first-invocation) for public builders, generated slot calls and lowering bodies. Use only the public portable API from translation and lowering. Keep existing strict construction behind it. Type-check a shared lowering against just its public requirements. Disallow grammar imports, private helpers, hidden build arguments and parallel implementations of form selection. Verify an internal child call reaches the public entry even under a direct parent. Verify captured functions, callable parent namespaces, call-specific evidence and preferences, isolated targets, first-use failures and cache reuse. Compare cold and repeated calls separately.
- [ ] Check a newly created intermediate with and without a direct builder, two siblings, a recursive original child, a mandatory cycle at generation and an indirect cycle through fresh objects at runtime. Verify the diagnostic, rollback and successful retry. Prove that a nested change of meaning needs its own explicit selection.
- [ ] Start with structured refusals from the strict builder. Add optional source routes and spans to the existing projector. If more than the first failure is needed, share one decision per alternative with the builder. Fail generation on disagreement and measure the additional bytes per language.
- [ ] Pin direct acceptance and refusal at missing slots. Compare `client.fetch(url)` with `client.fetch<T>(url)` and `@cache` with `@cache()`. Exercise raw nodes, holes, read aliases and empty lists bearing trivia. A read alias alone cannot authorize an edit.
- [ ] Exercise the [approved comment cases](../specs/2026-12-30-lowerings-design.md#7-the-lowerings-for-comments) through the target build. Check the default, a named override, an invalid name, a missing preference at generation and fallback when the builder refuses the preferred text. Trace grouped comments to all their sources. Check original children independently. Verify the final form against the target, including nested builds.
- [ ] Run [one literal suite](../probes/2026-12-31-literal-lowerings.md#one-literal-suite) for all 55 paths and six target surfaces. Account for every cell with a direct result, a verified lowering or a located refusal. Include exactness, suffixes, escapes, string composition and trivia. Compare standalone and nested paths, types, native and worker behavior in both storages. Defer unary and binary expressions until the whole suite is accounted for.
- [ ] Test [automatic code lowering](../specs/2026-12-30-lowerings-design.md#6-when-it-runs) with structural facts alone, caller evidence and project evidence. A missing fact blocks even a named choice. Require explicit selection for a change in meaning, including after a preferred form fails.
- [ ] Later, for the proposed `map` lowering, test the [object example](../specs/2026-12-29-portable-translation-design.md#what-one-preview-can-prove) with and without plain-data evidence. Cover shorthand, duplicate or computed keys, prototype keys, spreads, accessors, methods and a slot that excludes maps. Check order, effects, comments and origins. Repeat with a reduced feature set of the same language. Verify ordinary queries load no code lowerings.

## 5. Translate and verify

**Status** — Open. Depends on target build decisions and source routes. Complete semantic results require project and trivia support.

- [ ] Implement the portable traversal and per-slot decisions. Separate warnings from successful mappings. Preserve evidence after source disposal. Exercise the paired fixtures and compare candidate, rendered and reprojected target. Distinguish an unresolved source warning from unsupported target forms in a complete input. Verify a sibling can be previewed independently after an unresolved warning.
- [ ] Add [non-structural formatting](../specs/2026-12-25-formatting-design.md#non-structural-formatting) to the existing grammar options. Reuse existing radix, exponent and quote declarations. Generate typed identifier case, hex digit case and digit grouping choices, reuse address validation and test a general default, a narrower name slot, an engine override, invalid choices and rejection of per-render overrides.
- [ ] Wire one off-by-default [`coerceScalarFormatting` switch](../specs/2026-12-25-portable-api-design.md#non-structural-formatting) to portable and loose low-level identifier and literal construction. Keep spelling functions independent of portable bindings. Assert one call on both cold and warm paths through portable parents, lowerings and loose string arguments. Verify strict construction always keeps the exact spelling.
- [ ] Run the [scalar formatting controls](../probes/2026-12-31-literal-lowerings.md#scalar-formatting-controls) in the same literal suite. Compare off and on, byte-exact strict controls, terminal-only formatting under nested lowering, existing quote selection, explicit parts, exact magnitudes and decoded text. Keep existing defaults when off.
- [ ] Test [quote selection](../specs/2026-12-25-formatting-design.md#string-quotes) through a TypeScript variant and Python delimiter pair. Compare a decoded value with explicit parts containing an apostrophe, both quote characters, escapes and newlines. Verify compatible fallback or the normal diagnostic, exact typed variants, matching open and close tokens, identical decoded values and unchanged supplied children. Exercise the four fixed-quote targets as controls.
- [ ] With the switch on and a snake case preference, check that `userID` becomes `user_id` in a standalone identifier and an identifier slot built from text. Compare a read and query before rendering with a reparse of the emitted name. Check an already built local identifier under a different slot preference and a string-valued arm of an ambiguous input. Confirm that identifier formatting never changes which argument arm accepts a string.
- [ ] Check all four styles, preserve, omitted conventions, toggle off, acronyms, digits, underscores, unsupported characters and reserved results. Compare standalone names, bare and long forms, qualified names, keys, nested lowerings, cross-engine attachment and string literals. Prove no source mutation, recasing on render or repeat conversion at placement.
- [ ] Pin the [intentional limits](../specs/2026-12-29-portable-translation-design.md#what-the-toggle-can-change) with converging spellings, a declaration and use that differ, shorthand and an external member. Confirm the mechanical result without a resolver. Verify semantic checks can independently block a complete translation.
- [ ] Verify declaration correspondences, fresh names, short-circuit effects and trivia coverage. Require an explicit assumption for any conditional preview. Block complete output for missing evidence, a failed reparse, unresolved mapping or stale revision.
- [ ] Compare translation decisions, warnings and bytes between native and worker for both storages. A different display API must never alter a target.

## 6. Replace the reference UI's simulation

**Status** — Open. Implement against the worker contract, not by extending the mock parsers.

- [ ] Start with a whole file, selection, portable and low-level tree/JSON, generated query and hit spans. Test paste detection, ambiguity, manual override, UTF-16 to byte conversion, slow old responses and worker restart.
- [ ] Add aligned examples, constrained generalization, exclusion checks, separate example/preview revisions and verified edit batches. Test the fixed versus shorthand property, overlapping hits, rollback and manual changes while an operation runs. Exercise Build against whole files and selected nodes.
- [ ] Exercise the shared scalar toggle for identifiers and literals from the original source in both inspector modes. Replay the option and show per-route spelling changes.
- [ ] Add translation report, target preferences, named overrides, separate inputs for caller facts and navigation to every warning. Finish Explore, Compare, Validate and Extract using the same engine and example data. Replay saved fixtures and emitted snippets independently on native and Wasm.
- [ ] Test keyboard navigation, narrow layouts and focus restoration. Check that user input never leaves the browser and no sample code is evaluated by the editor. Serve from a static non-root path on Chromium, Firefox and WebKit.

## 7. Release decision

**Status** — Open.

- [ ] Run the existing native validation and history comparison for all generator and runtime changes plus focused Rust, TypeScript and browser suites. Compare corpus bytes under object and arena storage. Attach every remaining discrepancy with its witness.
- [ ] Measure cold and warm latency by operation, compressed and raw bytes, crossing counts, byte copies and retained memory after disposal. Use paired ARM64 runs and retain architecture correctness checks. Record supported languages, feature gaps and failure modes. Agree budgets from measurements before publishing a backend or deploying a site.
