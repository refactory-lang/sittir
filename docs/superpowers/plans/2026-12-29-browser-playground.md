# Browser execution and playground implementation plan

**Status** — Proposed. Only the [reference UI and probes](../probes/2026-12-29-browser-playground/README.md) exist. No browser engine, published export or production translator is claimed.

**Designs** — [Browser engine](../specs/2026-12-29-browser-engine-design.md), [playground](../specs/2026-12-29-playground-design.md), [feature lowerings](../specs/2026-12-29-feature-lowerings-design.md), [translation](../specs/2026-12-29-portable-translation-design.md). Keep the existing project codemod plan separate. Record the executor, tested revisions, failures and measured outputs on each implementation change.

The HTML prototype is frozen. Do not extend its mock parsers. Remove one-off scripts once the fixtures move into the engine tests. Move any lasting developer command into `packages/tools`.

## 1. Establish the reference and choose the host boundary

**Status** — Native witnesses and current browser import failures reproduced. Proposed packaging remains open.

- [x] Inventory existing grammar Wasm exports. Measure JavaScript chunks separately from engine binaries. Verify a direct and a portable query, one real draft edit, a lowered portable build and its reparse on both native storages.
- [ ] Turn the witnesses into common expected-result fixtures in the engine tests. Add independent slot oracle cases for Python argument counts and positions. Require getter agreement as well as native/browser agreement.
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

## 4. Generate target checks and lower features

**Status** — Shared TypeScript runs on both hosts for one selected object. Use the TypeScript-to-Rust guard experiment as a differential test only. The general dispatcher remains open.

- [ ] Derive callable destination checks and optional occurrence/slot reporting from the same grammar bindings and builder alternatives. Validate feature dependencies and reject cycles or ambiguities during generation. Hold acceptance against strict builders, including absent defaults and explicit nonempty values.
- [ ] Implement the narrow object-literals to map-literals rule in shared transforms. Preserve origin, effects and comments. Prove shorthand expansion, literal keys and identity of the value. Refuse spreads, prototype-dependent behavior, missing policy, required slots and unsupported optional chains. Show the same mechanism on an older target feature set.
- [ ] Test projections with raw nodes, empty lists bearing trivia, holes and aliases. A read alias alone cannot build or authorize an edit. Confirm no extra code loads on an ordinary query.

## 5. Translate and verify

**Status** — Open. Depends on target checks and shared rules. Complete semantic results require project and trivia support.

- [ ] Implement the portable traversal and per-slot decisions. Separate warnings from successful mappings. Preserve evidence after source disposal. Exercise the paired fixtures and compare candidate, rendered and reprojected target. Test sibling survival after refusal.
- [ ] Verify declaration correspondences, fresh names, short-circuit effects and trivia coverage. Require an explicit assumption for any conditional preview. Block complete output for missing evidence, a failed reparse, unresolved mapping or stale revision.
- [ ] Compare translation decisions, warnings and bytes between native and worker for both storages. A different display API must never alter a target.

## 6. Replace the reference UI's simulation

**Status** — Open. Implement against the worker contract, not by extending the mock parsers.

- [ ] Start with a whole file, selection, portable and low-level tree/JSON, generated query and hit spans. Test paste detection, ambiguity, manual override, UTF-16 to byte conversion, slow old responses and worker restart.
- [ ] Add aligned examples, constrained generalization, exclusion checks, separate example/preview revisions and verified edit batches. Test the fixed versus shorthand property, overlapping hits, rollback and manual changes while an operation runs. Exercise Build against whole files and selected nodes.
- [ ] Add translation report, policy controls and navigation to every warning. Finish Explore, Compare, Validate and Extract using the same engine and example data. Replay saved fixtures and emitted snippets independently on native and Wasm.
- [ ] Test keyboard navigation, narrow layouts and focus restoration. Check that user input never leaves the browser and no sample code is evaluated by the editor. Serve from a static non-root path on Chromium, Firefox and WebKit.

## 7. Release decision

**Status** — Open.

- [ ] Run the existing native validation and history comparison for all generator and runtime changes plus focused Rust, TypeScript and browser suites. Compare corpus bytes under object and arena storage. Attach every remaining discrepancy with its witness.
- [ ] Measure cold and warm latency by operation, compressed and raw bytes, crossing counts, byte copies and retained memory after disposal. Use paired ARM64 runs and retain architecture correctness checks. Record supported languages, feature gaps and failure modes. Agree budgets from measurements before publishing a backend or deploying a site.
