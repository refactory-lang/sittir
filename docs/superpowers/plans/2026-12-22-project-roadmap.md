# Project resolution, printing and transforms · Implementation roadmap

**Goal.** Build and resolve a program before choosing any paths. Print it as one file or as several, apply the same analysis to existing sources and make verified changes across a project.

**Architecture.** Vocabulary interfaces describe declaration sites, slot roles and permitted targets. One native resolver belongs to each project. The project owns binding identity and staged changes. TextRef governs concrete ownership and bytes. The printer checks each proposed output against the logical program. Transforms use the same project, staging and printer.

**Stack.** TypeScript ESM, the pinned vocabulary reader and grammar builders, Rust in `sittir-core`, napi, Vitest, Cargo and the existing corpus workflow. The oracle checks already completed below remain in place. The project surface and the new checks are planned work.

> Implement the linked plans task by task using superpowers:subagent-driven-development or superpowers:executing-plans. Record the implementation base and executor at handoff. Check an item only against its own evidence. A dependency’s completion is evidence for that dependency alone.

## What ships in each phase

| Phase and governing design | Implementation order | Demonstration required for acceptance |
| --- | --- | --- |
| 1 · [Vocabulary](../specs/2026-09-13-bindings-and-vocabulary-design.md#declarations-and-reference-bearing-slots), [project resolver](../specs/2026-12-10-portable-resolver-design.md) and [public calls](../specs/2026-12-22-project-phase1-calls.md) | [First plan, Tasks 1–4](2026-12-22-project-context.md#phase-1--project-and-lexical-resolution) | Batch two sources with `project.parse([a, b])`. Query both live roots and compare defined `$reference` fields with `===`. Select nodes via `project.$query()` and `project.$query(K)`. Start `isDeclarationFor` and `isReferenceTo` at declarations and references. Distinguish inclusive subtree from direct scope. Settle a forward spelling, distinguish shadowing and keep existing targets. No rendering or disk access. |
| 2 · [Construction, output and save](../specs/2026-12-22-project-context-design.md) | [First plan, Tasks 5–10](2026-12-22-project-context.md#phase-2--symbolic-construction-printing-and-save) | Build with `extends: model` before admission. Compare with `extends: model.$reference` and a named expression that fits as syntax. Preserve targets on copied syntax. Keep the first address on a legal merge. Verify node-valued aliases and a registered TypeScript symbol in both roles. Print together and apart, refuse capture, recover the same bytes and roll back a failed second write. |
| 3 · [Existing projects](../specs/2026-12-22-project-context-design.md#phases) and [module relationships](../specs/2026-12-10-portable-resolver-design.md#module-adapters) | [Source integration, Tasks 1–9](2026-12-22-project-modules.md) | Batch edits through iteration and transactions over the original in-memory input. Open real sources, resolve through an alias and re-export, edit a provider, invalidate an unchanged consumer, save and reproduce the intended bindings in a fresh project. |
| 4 · [Portable transforms](../specs/2026-12-10-portable-transforms-design.md) | [Node edits and codemods, Tasks 1–10](2026-12-22-portable-transforms.md) | Rename, inline and extract on supported forms. Reject capture and unsafe cases. Prove comment and byte preservation, then replay editor edits after all temporary owners have closed. |

The [TextRef design](../specs/2026-12-16-textref-rendered-text-design.md) and [existing implementation plan](2026-12-18-textref-rendered-text.md) govern storage, routes and standalone owner commits. Keep their pull request order. The [query plan](2026-12-22-native-queries.md#batching-node-edits) adds batching after the switch. The work below specifies the evidence project consumers need at each boundary.

## Sequence and dependencies

Start with the vocabulary census, labeled fixtures and TextRef lifetime probes in parallel. The first runnable feature is lexical resolution in a project with one anonymous root. Add a second contribution to prove that lookup belongs to the project. Keep a single native register from the first fixture onward.

```mermaid
flowchart TD
  facts["Vocabulary facts"] --> lexical["In-memory resolution"]
  slots["TextRef slot decoder"] --> lexical
  lexical --> select["Project queries"]
  predicates["Native query plans"] --> select
  lexical --> build["Symbolic construction"]
  lexical --> modules["Sources and module links"]
  constructors["Shared data constructors"] --> build
  build --> print["Checked print and save"]
  print --> pin["Pinned emitter"]
  predicates --> edits["Query forEach batching"]
  ownership["Existing root update"] --> edits
  select --> batch["Project transactions"]
  edits --> batch
  modules --> verify["Check project edits"]
  batch --> verify
  print --> match["Match and compare"]
  match --> tools["Rename, inline and extract"]
  verify --> tools
```

| Work that can start | What must be ready before it lands |
| --- | --- |
| Inventory declaration and usage sites, probes over `Contract<F>`, test fixtures | Use the [vocabulary names plan](2026-12-03-vocabulary-compiler-names.md) for actual paths. Verify the selected forms against generated bindings. Preserve the later macro `callee` ruling. |
| Collect and bind concrete input | The shared slot decoder must supply every required node and scalar route. A grammar missing a required route gets a diagnostic. Keep unsupported forms out of the passing count. |
| Expose semantic selection | Combine the register with the [shared query provider](2026-12-22-native-queries.md#project-predicates-and-batched-iteration). Ship a feature predicate only with its grammar implementation. No project dependency for ordinary structural queries. |
| Edit selected occurrences | [Query iteration](2026-12-22-native-queries.md#batching-node-edits) intercepts edits and applies the composed changes through the existing root update. Phase 3 adds private project candidates and explicit transactions. Exercise in-memory inputs before requiring disk fixtures. |
| Construct symbolic programs | Use the data constructors shared with the draft builders. A project construction can survive ordinary calls. A callback draft expires on exit. Project values never enter the ordinary renderer. Portable paths such as `project.build.expression.call`, and any comparison with `engine.project(node)`, also need the [portable engine](2026-11-13-portable-generated-builders.md#task-6-the-portable-engine-and-the-removals), which isn't started. |
| Check generated outputs | Require both import and export facts and builders for the split example. The first vocabulary changes supply imports. The [Go and Java conformance work](2026-12-03-go-java-conformance.md) sits between the two vocabulary changes. The second supplies the remaining export forms. Test a single combined file earlier if possible. |
| Read directories and exercise individual adapters | Engine reads and batch admission unlock discovery. Start with synthetic module graphs. Verify a language’s reverse paths against the Phase 2 printer before claiming that language’s output support. |
| Match and compare, then apply private edits | Matching can start after Phase 2. Multi-root write-back uses Phase 3’s private candidates and TextRef’s owner protocol. Run the long-list prerequisite before transforming lists. |
| Adopt in the pinned emitter and expose the Rust client | Each follows its own dependency below. Neither requires shipping the codemods first. |

Start with TypeScript, Python and Rust as each becomes supported. Add Go and Java after conformance. Preserve the explicit refusal for C#, regex and scm until their bindings exist. Eight-grammar regeneration measures emitter compatibility, independent of which grammars support symbol resolution.

## Shared contracts

- **Identity.** The project interns one opaque address per symbol. Preserve it on rename. Keep established references fixed through shadowing. A retired target cannot be replaced by its spelling. A legal merge follows the [address rules](../specs/2026-12-22-project-context-design.md#identity-and-placement). Compare defined addresses on current nodes with `===`. Test `Set` and `Map` with both current and saved keys. Across prints and reopens compare by explicit declaration correspondence through aliases.
- **Typing.** `RefTo<K>` is the opaque address type. The [name field](../specs/2026-12-22-project-phase1-calls.md#what-an-answer-holds) is plain data. An unsettled spelling exposes `undefined` and gets a diagnostic. `Slot<G, P, M, Syntax, Target = never>` keeps syntax and target alternatives independent. A fitting node goes in as syntax with its [references preserved](../specs/2026-12-22-project-context-design.md#copying-project-syntax). Otherwise a compatible project node can supply an address. Pass the address explicitly to force a reference. Only the project projection adds these alternatives, and only for nonempty target sets.
- **Selection.** [Phase 1](../specs/2026-12-22-project-phase1-calls.md#finding-declarations-from-a-node) gives the acceptance cases. Check `isDeclaration` by spelling and direct scope, `isDeclarationFor` and `isReferenceTo` by role, `isFreeIn` and `isUnresolved` by occurrence. Test overloads, merged interfaces, the shared TypeScript export, a built-in without a local declaration and rejection of a bare address. Project hits carry their own fields.
- **Publication.** Read the original tree and facts throughout a synchronous query `forEach` or explicit `project.transaction`. Nesting joins the outer scope. Publish once on success. Test two roots, a late exception and stale operands. Keep publication, preview and save separate.
- **Ownership.** Admit copied, project-owned input while a donor is live. Each concrete placement owns its structure and descriptors. Immutable bytes may be shared. A private edit, materialization and verification each close their temporary owners on every exit.
- **Visibility.** Phase 1 takes no paths or host configuration. Language rules decide lexical and import visibility. Report missing host evidence as `missing-context`. Add configured environments and remote import target following with the module adapters. Printing cannot grant access to hidden locals or silently redirect a reference.

| Failure injected | State the test must observe |
| --- | --- |
| Bad second input during admission | No new contributions or leaked owners |
| Failed batch after a tentative declaration merge | Both saved provisional addresses remain distinct. No redirect escapes. A successful retry keeps the first address in input order and accepts both earlier values for their original intent |
| Forward spelling followed by a declaration | A fresh name view has the address. The old snapshot stays unresolved and `before.$equals(current)` holds. A declaration in an unrelated module changes neither |
| Copy a function beneath a shadowing declaration | Its parameter reads follow the copy. Its free references keep their targets. New spellings bind at the destination. Refuse unprintable capture |
| New shadow at a retained usage | Its original target remains. Require a legal spelling for that target or a capture refusal |
| Later operation in one transaction fails | Restore the state before this transform transaction, including earlier unrelated staging |
| `outputs` cannot express a surviving target | Reject that preview only. Different `outputs` can still be tried |
| Interceptor skips or a later write fails | Abort the save, reverse this attempt’s writes, preserve unsaved changes and report any unrecovered paths |
| Removed target replaced at the same name and route | Its old address is refused. A retained usage reports `retired-target`. Only a fresh occurrence can bind to the new declaration |

## Shared evidence

These tasks run alongside the numbered phase tasks. Each has a single owner in the linked plans. Record the first relevant failure, the implementation revision, the command and the passing result in that owner’s change. Use the [working standards](../../../.claude/coding-standards.md). A skipped test or missing grammar is an outstanding item.

### Fixtures and oracle

Start this work with the first plan’s census. Phase 3 extends these fixtures to modules and Phase 4 reuses them for edits. The first cases can come before the census if they identify each site by its label and byte interval alone. Add the slot route, list index, role and namespace once the census has settled them, because slot names are still changing.

- [x] Extend `packages/tools/tests/__fixtures__/project/` from the three initial cases. Retain their labels, UTF-8 intervals and negative controls. Check the labeled sites, namespaces, shared addresses with different namespace roles, overlapping declarations and writes, and names the language supplies. Compare stable labels, never addresses across runs. Take the stored reasons from the [calls](../specs/2026-12-22-project-phase1-calls.md#the-reasons), with a case for each but `retired-target`, which needs an edit, and `unclassified`, which is never the right answer. Keep expectations independent of generated tables and server output.

- [ ] Adapt the fixture comparator to read the returned node directly and its `$unresolved` diagnostic. Keep existing site labels and internal access evidence as independent expectations. Compare optional access tests only when the grammar advertises the feature. Preserve the lexical oracle even when no access classifier exists.
- [ ] Add scope, internal slot route and physical list index as the census settles them, a contribution placed with `in`, and an edit that retires a target. Check one result per matching occurrence, in contribution and tree order.
- [x] In `packages/tools/src/__tests__/project-oracle.test.ts` start with Rust shadowing, a Python closure and a TypeScript overload. Deliberately add a wrong declaration with the same spelling, remove one inverse reference and turn an unclassified site into a success. Run `pnpm exec vitest run packages/tools/src/__tests__/project-oracle.test.ts`. Require each mismatch to name the fixture and site.
- [x] Implement the comparison and position normalization in `packages/tools/src/scripts/project-oracle.ts`. Include a non-ASCII identifier, CRLF and a partial overload response. Compare complete site sets. Count scope exclusions, unresolved reasons, missing server answers, partial answers and disagreements separately. Re-run the negative controls, restore the correct expectations and require a clean result before committing.
- [ ] Reuse the [corpus pins](../../archive/superpowers/plans/2026-12-09-corpus-reference-per-grammar.md) in `.github/workflows/benchmark-corpus-reference.yml`. Save the input revision, server versions, grammar, configuration and selected site labels. Use development fixtures without a live server. For the corpus, probe startup before measuring coverage. Compare all in-scope definitions, then separately test the construction and rename samples. Never use an oracle response to decide a binding.

### TextRef integration

Use the [four-PR sequence](2026-12-18-textref-rendered-text.md#pull-requests) and the [slot and storage rulings](../specs/2026-12-16-textref-rendered-text-design.md#model-slot-api-review). The [switch branch snapshot](https://github.com/refactory-lang/sittir/blob/ab635df5d17befa5d51ec6257f6302ccae1cac0d/docs/superpowers/plans/2026-12-18-textref-rendered-text.md) records intermediate progress. Reconcile it with the integration base before running these tests. Keep the following checks with their owning changes.

| TextRef work | Consumer and evidence |
| --- | --- |
| Baseline, Java ordering and standalone depth tokens | Establish the exact comparison revision and preserve existing parser, builder and writer fixtures. Keep the experimental arena branch as a measurement control only. |
| Steps 2–4 · Hydration, live reads and constructors | First plan Tasks 2 and 5 use shared scalar and node decoding, physical routes and common constructors. No hidden text node, borrowed node identity or callback builder survives admission. |
| Steps 5–11 · Drafts, transfer, ownership, codecs and writer switch | First plan Task 8 and Phase 3 Task 7 require compatible concrete bytes and reliable teardown. The writer can widen or omit a replacement table. Phase 4 Task 5 must still prove the allowed edit intervals independently. |
| Steps 12–15 · Access, private storage, exported buffers and retirement | Repeat disposal with pending retirement and held exported buffers. Confirm that later cleanup cannot reuse a declaration identity or change a checked output. |
| Steps 16–17 · Integrated verification and measurement | Attach parity, retention and performance results for the same runtime revision before claiming final ownership or cost properties. Keep query measurements local on built packages. |

- [ ] In `packages/common/tests/draft.test.ts` save a slot accessor, an option accessor, a forwarded method and a scoped builder from a configuration getter. Exercise a second session, ordinary exit and throwing exit. Every expired invocation must fail before reading the prior payload. In `packages/tools/tests/draft-builders-corpus.test.ts` close each session even when comparison throws. Run `pnpm exec vitest run packages/common/tests/draft.test.ts packages/tools/tests/draft-builders-corpus.test.ts` against both storages.
- [ ] On a failure, check the originating session on invocation in `packages/common/src/draft.ts`. Follow the retained references through `packages/common/src/create-engine.ts`. Keep only a revocable link and lookup key in a saved accessor. Rerun the tests. Separately add a built-package probe at `packages/tools/src/scripts/project-retention.ts`. Run `node --expose-gc --import tsx packages/tools/src/scripts/project-retention.ts` with 100 disposed engines and a no-retained-method control. Keep only extracted methods alive across event-loop turns. Record weak reachability and native owner counts. Investigate a retained path with a heap snapshot. A throwing method proves revocation only. One delayed collection is insufficient evidence of a leak.
- [ ] Add `packages/common/tests/project-view-expiry.test.ts`. Cache sibling B through navigation and query, edit only A, and test both with and without address reuse. Old arena reads must fail even when B remains allocated. Object reads may continue. In both storages stale updates must fail before calling user code, fresh views must work and a failed or no-write edit must leave previous views usable. Run `pnpm exec vitest run packages/common/tests/project-view-expiry.test.ts` before and after connecting the owner check.
- [ ] In the existing TextRef writer tests retain three independent assertions. [Java separators](https://github.com/refactory-lang/sittir/issues/1442) and [Python line breaks](https://github.com/refactory-lang/sittir/issues/1443) must project the model fields on their corrected paths. [Standalone token rendering](https://github.com/refactory-lang/sittir/issues/1444) must retain CRLF and lone CR exactly, even outside a parent slice. Re-run after the codec switch and on project print. Keep the actual writer fix in Step 10.
- [ ] Run the [integration commands](2026-12-18-textref-rendered-text.md#verification-commands). Preserve any failing evidence. Commit each regression with its owning change. Repeat successful print, rejected preview, thrown edit and project disposal with the integrated build and compare the live owner counts to the control.

### Rust consumer

The first plan covers the native resolver and JavaScript bridge. Expose the public Rust client after the [Rust API prerequisites](2026-12-10-rust-api.md) supply public views on the integrated TextRef owner. This does not make Rust transforms part of Phase 4.

- [ ] In `rust/crates/sittir-parity-tests/tests/public_project.rs` write a consumer that opens a one-language project without napi. Compare scopes, declaration nodes, address equality, usage roles, subtree selection, free names and diagnostics with the JavaScript fixtures. Run `cargo test -p sittir-parity-tests --no-default-features --features arena --test public_project` and record the missing public capability.
- [ ] Propose the equivalents of admission, typed opaque references and query predicates over admitted occurrences in `rust/crates/sittir-core/src/api/project.rs` and export through `api/mod.rs`. Keep hypothetical lookup private. Verify a closed or foreign project, a retired target, a replaced site and a donor released after admission. Test configured links as Phase 3 lands.
- [ ] Rerun the consumer and `cargo test --workspace`. Confirm that a default client compiles without the addon feature. Compare fixture labels across the surfaces and commit the public API, documentation and parity tests together.

### Pinned emitter

The printer must be available in a completed earlier revision before the emitter can use it. Keep the [pin update procedure](2026-12-09-emitters-on-pinned-builders.md) separate from adoption so code generation can still bootstrap from a clean checkout.

- [ ] On the integrated Phase 2 revision run `SITTIR_REGEN_FORCE=1 pnpm run regen:all`. Preserve the generated path list and bytes for all eight grammars. Add fixtures in `packages/codegen/src/emitters/pinned/__tests__/project-imports.test.ts` for existing aliases, type and runtime usages, a discarded reference and two outputs. Verify expected bytes with the existing emitter first.
- [ ] In its own change select a full merged base SHA in `bootstrap.json` containing the tested APIs. Run `pnpm exec tsx packages/cli/src/cli.ts bootstrap`, `pnpm exec vitest run packages/codegen/src/bootstrap packages/codegen/src/bindings` and `pnpm run type-check:pinned-types`. Force regeneration again before changing the emitter. Any byte difference here belongs to the pin change and needs independent explanation.
- [ ] In `packages/codegen/src/emitters/pinned/code.ts` replace manual import assembly with project construction and checked printing. Keep the emitter’s public inputs and output conventions. Require `pnpm exec vitest run packages/codegen/src/emitters/pinned/__tests__/project-imports.test.ts` to exercise the project path. Inject a wrong target with the same spelling to verify refusal even when textual comparison alone would pass.
- [ ] From a clean candidate revision regenerate twice. Compare path sets and contents to the preserved baseline and to one another. Check `git status --porcelain -- packages rust` after each run to catch new files. Commit adoption only with byte parity and the pipeline checks below. If the pin cannot yet advance, name the missing capability and retain the open follow-up.

## Decisions to settle before the affected change

| Decision | Witness and proposed disposition | Blocks |
| --- | --- | --- |
| Public surface and result shapes | Review generated predicate types, feature availability, registration lists, edit conflict diagnostics and refusal details on one-root and two-module examples. Preserve `engine.project(node)` for projection. | Public API commits for each phase |
| Output and configuration defaults | Prove the reverse mapping for each supported form. Require explicit `outputs` or configuration when the project cannot choose safely. Decide how repeated disk admission works. | The affected adapter and disk overload |
| Removing files after a failed save | A rollback removes the files the attempt created ([rule](../specs/2026-12-22-project-context-design.md)). A single failed create [removes nothing by path](2026-11-10-native-file-io-and-format-batch.md), because another process may have replaced the file. Decide which holds for a batch, or how it proves that a file is still its own. | The batch save |
| Running language servers on the corpora | A server needs a project's configuration and dependencies. The corpus plan [installs and checks out nothing](../../archive/superpowers/plans/2026-12-09-corpus-reference-per-grammar.md) that it fetches. Decide whether the oracle job may, and which server versions to pin. | The corpus comparison only. The labeled cases need no server. |

The user settled two on 2026-12-22: inline and extract refuse a move that could change what runs or what it reads, and renaming `x` to `y` writes `{x}` as `{x: y}` ([rules](../specs/2026-12-10-portable-transforms-design.md#evaluation-order-and-shorthand-keys)). On 2026-12-23 the user settled a third: an operand that needs parentheses gets them in the portable layer and is refused by a direct builder ([call 11](../specs/2026-12-10-portable-transforms-design.md#current-decisions)).

## Verification and handoff

For each implementation PR record the base and candidate revisions, affected paths, fixture names, the failing assertion, the passing command, actual grammar and storage coverage, refusals and any unverified cases. Keep the corpus manifest with the report so the same cases can be replayed.

- [ ] Use [Development](../../../DEVELOPMENT.md) and the [working standards](../../../.claude/coding-standards.md). For pipeline changes run focused read and render probes, regenerate, run `pnpm run validate:native` and compare `pnpm run validate:history` numerically. Run `pnpm test`, `pnpm run type-check`, the applicable Cargo feature combinations, glossary checks and both ratchets. Check that new tests were included. Preserve unexpected regressions for review.
- [ ] On the ARM64 reference measure collection, lookup, construction, placement, rendering, verification, live owners and temporary storage separately. Compare with projects disabled at the same TextRef revision. Separate first-hit queries from full traversal and object from arena. Preserve the [accepted route cost rules](../specs/2026-12-16-textref-rendered-text-design.md#textref-rendering-and-exclusive-tree-ownership).
- [ ] Run a final two-root scenario in both storages. Hold a `$reference` across a staged rename, separate the outputs, force capture, recover with a legal alias and save. Reopen the outputs, check normalized declaration and reference sets, chain an insertion and an edit within the inserted text, replay editor edits against the original bytes and confirm the next diff is empty after saving.
- [ ] Publish a per-grammar evidence table with separate columns for lexical resolution, construction and print, modules, each codemod, exact bytes, server coverage and costs. Withhold a passing result wherever a dependency or decision is outstanding. Report pin adoption and Rust parity separately.

Lowerings and translation need their own designs in that order. This plan supplies reusable project operations. It does not add type inference, runtime cycle analysis, macro expansion or cross-language resolution.
