# Phase 3 · Resolve and edit existing projects

> For implementation, use superpowers:subagent-driven-development or superpowers:executing-plans. Name the executor at handoff and record the branch, revision and remaining work with each task.

**Goal.** Open an existing source tree, answer questions across modules, edit a contribution and save the checked batch. A subsequent fresh project must recover the same declarations and references from disk.

**Architecture.** Extend the [in-memory project](2026-12-22-project-context.md) with engine reads and the [resolver’s module adapters](../specs/2026-12-10-portable-resolver-design.md#module-adapters). Adapters supply relationships to the existing native tables. The [project](../specs/2026-12-22-project-context-design.md) owns the admitted roots, baseline bytes and private edits. The [TextRef owner protocol](../specs/2026-12-16-textref-rendered-text-design.md#owner-edits) governs concrete edits. The [transforms plan](2026-12-22-portable-transforms.md) consumes the same transactions and adds source interval checks.

**Stack.** TypeScript ESM with local `.ts` imports, Rust in `sittir-core`, napi, Vitest and Cargo. Proposed file paths and API rows below use the first plan’s names. Reconcile them with the implementation revision before coding.

## Global constraints

- Start discovery and module fixtures once the Phase 1 project can admit a batch. Connect output tests to Phase 2 printing and save. Start private edits once the TextRef runtime provides the required draft, release and failure semantics. Go and Java depend on their vocabulary and conformance work.
- Use one project and language per analysis. Resolve against admitted sources, the configured module relationships and explicitly registered external exports. Never load dependency implementations, execute project code, expand macros, infer receiver types or use server answers to resolve names.
- Keep the same vocabulary facts and native resolver for disk, parsed and generated inputs. Origins supply evidence. They never identify bindings. Leave ordinary engine parse, build, render and query free of project work.
- Run fixture tests in both object and arena storage. For each task run its command on the new fixture before implementing, verify the stated failure and rerun after implementing. Require the named tests to execute and pass. Apply the [working standards](../../../.claude/coding-standards.md) before committing. Include glossary entries and public JSDoc. Regenerate affected outputs at the source.
- Keep the release gates and outstanding decisions visible in the [roadmap](2026-12-22-project-roadmap.md). A skipped grammar, failed server startup or unavailable prerequisite is a reported gap.

## Review focus

| Risk | Required result | Task |
| --- | --- | --- |
| A late read fails after other roots parsed | No partial batch or leaked owner | 1 |
| Two wildcard routes reach one declaration | Preserve both routes and avoid false ambiguity | 2 |
| An import resolves to the right spelling in the wrong package | Reject the output | 3–6 |
| Replacing a declaration reuses its name and route | Old references never follow the replacement | 7 |
| An unchanged dependency changes on disk after preview | Refuse save before writing | 8 |

## Interfaces to review

Before implementation, present these rows against the existing engine types. Keep the draft and diagnostic types consistent with the engine. The exact return shapes, repeated-path policy and configuration inputs remain proposals.

| Surface | Proposed result |
| --- | --- |
| `await project.add(path)` | Ordered admitted root occurrences with source diagnostics. A directory returns one per selected input. Keep the in-memory `add(rootOrRoots, options?)` overload synchronous. |
| `node.$update(fn)` and the four [occurrence edits](../specs/2026-10-02-node-query-traversal-modification-api-design.md#edits-at-an-occurrence) | Stage on private owners, validate and publish through the owning project. Reacquire changed sites after success. |
| `query.forEach(fn)`, `project.transaction(fn)` | Synchronous, return `void`. Group one selection or several operations. Ordinary reads see the entry state. Nested scopes join. |
| `project.print()`, `diff()`, `staged()`, `files()`, `save()` | Reuse the Phase 2 calls, defaulting unchanged placements to known origins. An anonymous contribution without a destination still needs an output path. |

**Proposed internal adapter contract.** Under `packages/common/src/project-modules/`, share `index.ts` and one implementation per language. Extend Phase 2’s existing adapters in place if already split. The inputs are the admitted roots with origins, generated module facts, available configuration and explicit evidence of the host environment. Each adapter supplies predeclared names, scope membership and directed import and export relationships with the evidence for each decision. For a requested output spelling, resolve it back against candidate destinations and the same configuration. Return the selected module or a reason including missing context, inaccessible target or ambiguous candidates. The project binds new or previously unresolved names through those relationships. Validate established targets against changed relationships without redirecting references by spelling. Extend the shared comparator in `packages/common/src/project-check.ts` for reachability through aliases and re-exports.

## Implementation

### Task 1 · Read and admit a disk batch

**Status** — Planned. Work in `packages/types/src/engine-api.ts`, `packages/common/src/create-engine.ts`, `packages/common/src/project.ts` and `packages/common/src/project-read.ts`. Reuse `rust/crates/sittir-core/src/file_io.rs` where native reads are needed.

- [ ] In `packages/tools/src/__tests__/project-read.test.ts` create a temporary directory with a nested source, wrong extension, ignored subtree, nested ignore exception and a source containing a recoverable parse error. Assert exact relative origins, original bytes, diagnostic sites and absence of declarations under opaque errors. Inject a failed last read. No new root, registered name or baseline may survive.
- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-read.test.ts`. Confirm the path overload cannot yet produce the expected roots. Check the implementation base for `engine.read(path)`. If unavailable, implement and test the existing engine contract first, including read failure and disposal, in a separate commit.
- [ ] Resolve relative inputs against the project directory. Filter directory traversal by the grammar’s extensions and git ignore rules. Normalize and order discovered paths deterministically before collecting facts. Propose deduplicating repeated normalized paths within a batch and refusing a second admission of an already loaded origin until its replacement policy is settled.
- [ ] Publish the collected batch once. Keep exact input bytes for diff and save. Compare an in-memory parse with an explicit source origin in this phase against `add(path)` on identical bytes. Only the disk read establishes a disk baseline. Repeat failure after disposing the project during a pending read and verify owner counts.
- [ ] Rerun the command. Confirm deterministic order under reversed I/O completion, then commit disk admission.

### Task 2 · Link modules inside the native project

**Status** — Planned. Extend `rust/crates/sittir-core/src/names.rs`, `rust/crates/sittir-core/src/napi_engine.rs` and the shared adapter contract. Keep the published Rust project surface aligned.

- [ ] Add synthetic module fixtures to `rust/crates/sittir-parity-tests/tests/project_modules.rs`. Let A export a binding, B and C re-export it and D import it by an alias. Assert the alias identity, the ultimate declaration, each intermediate export site, visibility, direct references and stable contribution order. In a separate admission let C expose an independent homonym and require the configured ambiguity rule.
- [ ] Run `cargo test -p sittir-parity-tests --features arena --test project_modules`. Confirm the absent cross-module link. Add a named cycle with a reachable declaration and an empty re-export cycle. Neither may loop or invent a binding.
- [ ] Collect all declarations before following edges. Propagate candidates until stable, distinguishing namespace, binding identity, access and the routes to each candidate. Preserve alias sites separately. Test explicit imports beside wildcards, private exports, shadowed predeclared names, missing configuration, a registered external target and a project promise. Verify registrations preserve input order within each namespace. External targets and predeclared names without declaration nodes must contribute no entries to declaration queries or diagnostic candidates. A short list supplies values. Keep alias restrictions and report ambiguous routes. A disk path can never turn a trusted external registration into a project promise.
- [ ] Read the alias usage’s `$reference` in D. Check that its address is defined, equals the alias declaration’s by `===` and differs from A’s. Test `isDeclarationFor` from the alias usage and declaration. Require the same local declaration. Verify both re-export routes lead to the same ultimate target in the module adapter. Keep local and ultimate reference sets separate. Admit the provider late and check that completing a previously missing link keeps the local alias address. Test a replacement provider with an identical spelling. A retired target must never silently relink.
- [ ] Rerun parity and `cargo test -p sittir-core names` with and without `--features arena`. Compare native and JavaScript answers through the same fixtures and commit the shared link implementation.

## Supply each adapter and check the reverse path

For each language create a temporary fixture project in its named test. First observe the failed lookup or unsupported adapter. Implement the listed relationships and assert exact declaration and usage sets through the [Phase 1 surface](../specs/2026-12-22-project-phase1-calls.md) using `node.$reference`, the project query recorder. Compare addresses only within the current project. `isDeclaration` selects each declaration occurrence once. Start both node searches at a declaration and at a usage. Combining `isReferenceTo` with `inSubtree` includes the selected subtree and excludes a separate contribution in the same scope. Reparse the entire printed candidate with unchanged dependencies. Match declarations across projects by fixture labels and site correspondence. Include `outputs` that reach a wrong target with an identical spelling and confirm refusal leaves the original project usable. For tasks 3–6 use the proposed test paths under `packages/tools/src/__tests__/` and run the named commands before and after each change. Where syntax permits, compare an equivalent construction without origins. Keep supported configuration, default paths and exclusions explicit in the fixture. Seek a vocabulary ruling for any unsupported declaration form.

### Task 3 · TypeScript modules and scripts

**Status** — Planned. Extend `packages/common/src/project-modules/typescript.ts` and `packages/common/src/project-imports.ts`.

- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-modules-typescript.test.ts` on two scripts sharing a declaration and a module hiding a same-spelled declaration. Pin a relative `./model.js` resolving to `model.ts`, a configured path mapping and an exported package subpath beside a private one.
- [ ] Read the relevant project configuration and package metadata as data. Distinguish script globals from module bindings and supply configured globals. Test an explicit re-export, conflicting wildcard exports and a type-only alias to a class. A runtime base-class reference must refuse the restricted alias. A type query can use a value name without creating a runtime dependency.
- [ ] Reuse the [shared export fixture](../specs/2026-12-22-project-phase1-calls.md#two-namespaces-at-one-usage-typescript). Require two declarations, a shared address and a single export occurrence. `isReferenceTo` with the type declaration selects the annotation and export. On the value declaration it includes the expression and export. From the export itself require the union with duplicates removed. Repeat with `export type` and a class contributing both roles.
- [ ] Register one TypeScript export `Readable` as both type and value. Require one address and a single ordinary import serving both roles. Compile with and without a local alias. Pin duplicate ordinary and type-only imports under one local name as a failing control (TS2300), and a type-only import in a runtime expression as TS1361.
- [ ] Add a configuration fixture for each host. Without host evidence require `missing-context` for `console`, `document` and `process`, as in Phase 1. In an explicit ES-only environment with no ambient packages require `undeclared`. Supply DOM globals separately from Node globals. Verify each environment supplies only its documented names. Record library and host configuration as inputs to the save check. Do not infer the target environment from the process running the tests.
- [ ] Give two destinations distinct aliases for the target of `extends: model`. Compare an explicit `extends: model.$reference`. Repeat `{ target: model, local: 'Base' }` using the address and a resolved usage as `target`. Assert the aliases lead to the same binding. Reject a path override reaching a different package. Rerun the command. Set `fixture` to the generated directory and run `pnpm exec tsc --noEmit -p "$fixture/tsconfig.json"` from the repository root. Require exit zero. Commit the TypeScript adapter. Apply shared script and module rules to JavaScript where bound, in its own project.

### Task 4 · Python packages

**Status** — Planned. Extend `packages/common/src/project-modules/python.ts`.

- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-modules-python.test.ts` on a nested package with `from ..model import Model as Base`, a package re-export, an unrelated top-level `model` and a shadowed builtin.
- [ ] Use configured package roots and the importing module’s package context. Distinguish an absolute import from each relative level. Test statically known wildcard exports and a dynamic export set that cannot be certified. Refuse a relative path outside the package or one missing its package context.
- [ ] Compare `import math` and `result = math.pi` as one contribution and as two in the same Python scope. In both cases the reference to `math` reaches the local import, even when the target lacks context. Print a supported split, check each imported binding and rerun the command. Commit the Python adapter.

### Task 5 · Rust crates

**Status** — Planned. Extend `packages/common/src/project-modules/rust.ts`.

- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-modules-rust.test.ts` against a configured crate with an inline module, an external module and a renamed `pub use`. Test `crate::`, `self::`, `super::`, a prelude name and an inaccessible sibling item.
- [ ] Derive logical ancestry from module declarations and crate configuration. Reject missing and ambiguous external module sources. Test a tuple struct imported into both namespaces, an ordinary local shadow and a macro-only name. Leave expansion-dependent names unresolved.
- [ ] Repeat using the equivalent inline module. Confirm identical relationships by fixture labels, reverse-check generated paths, rerun the command and commit the Rust adapter.

### Task 6 · Go and Java after conformance

**Status** — Planned separately per grammar. Work under `packages/common/src/project-modules/` in `go.ts` and `java.ts`.

- [ ] In `packages/tools/src/__tests__/project-modules-go.test.ts` put two sources in one package. Both see the package declaration. Only the importing source can see its import alias. Cover the module path, exported and private names, a universe binding and mixed short redeclaration. Run `pnpm exec vitest run packages/tools/src/__tests__/project-modules-go.test.ts` before and after implementing package membership and import visibility. Commit Go independently.
- [ ] In `packages/tools/src/__tests__/project-modules-java.test.ts` test two compilation units sharing a package, an outsider trying to use a package-visible type, a wildcard, conflicting simple names and an implicit `java.lang` name. Run `pnpm exec vitest run packages/tools/src/__tests__/project-modules-java.test.ts` before and after implementing package and import relationships. Commit Java independently.
- [ ] Once bindings exist, extend the same fixture pattern to C# shared namespaces and `using` directives. Until then preserve the unsupported-grammar refusal. Record separate fixture-only follow-ups for regex named groups and backreferences and scm captures and predicates.

## Edits and verification

### Task 7 · Stage private updates and preserve established targets

**Status** — Planned. This task can start with the synthetic module fixtures. Extend `packages/common/src/project.ts`, `packages/types/src/engine-api.ts`, `packages/common/src/project-edit.ts` and the native names tables.

- [ ] Start with the [in-memory editing example](../specs/2026-12-22-project-phase1-calls.md#editing-after-phase-1). One query `forEach` alone must group all its node writes. Reproduce the example with the declaration and references in separate roots inside `project.transaction`. Verify original spellings and index answers in both nested callbacks. Reacquire changed sites at exit. Check that established addresses survive and that no disk or print call occurred.
- [ ] Compare the same `$update`, `$replaceWith`, `$remove`, `$insertBefore` and `$insertAfter` via direct navigation and query hits. Check that unrelated owners stay independent, attached copies require no donor read, and changing a token differs from replacing a target. Reject attempts to treat symbolic references as concrete tokens.
- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-update.test.ts` with a provider, a wildcard re-export and a consumer. Add a conflicting provider. Require ambiguity for a fresh occurrence subject to that conflict. An established reference keeps its address. Verify that output planning preserves its target with a legal spelling or refuses to print.
- [ ] Parse `f();` before its declaration in a script. Save the unresolved node and diagnostic. Admit `function f() {}` in a second script. A fresh view must carry the declaration’s address. Check `before.$equals(current)` for the unchanged occurrence. The saved data and diagnostic stay unchanged. In a separate fixture admit the declaration inside an unrelated module and require the original call to remain unresolved.
- [ ] Remove the last declaration, then add another with the same spelling at the same route. The old address stays retired. A retained reference has reason `retired-target` on a fresh view and blocks output. Explicitly replace the referring expression to create a fresh occurrence that can bind to the new declaration. Exercise a retained reference outside the edited root as well.
- [ ] In a separate fixture remove only the type declaration of a shared symbol. Keep the value address and value usages intact. The old type annotation loses its target and reports `retired-target`. Do not silently narrow a previously combined export or follow a new homonym. Explicitly replace affected syntax and verify the fresh references before printing.
- [ ] Hold two independent provisional addresses before admitting two mergeable interface declarations together in a fresh scope. Require the first address on both nodes. Check the redirect from the second in a compatible builder. Compare with successive admissions, then reverse the order in a fresh project. Add a third matching declaration later and require reuse of the admitted address. Compare the declaration lists and references on fresh nodes. A failed merge publishes no redirect. Require refusal for a foreign address or one from a closed project.
- [ ] Reuse [query batching](2026-12-22-native-queries.md#batching-node-edits) for synchronous callback dispatch and composition. Apply the captured edits in one ordinary TextRef `$update` per changed private concrete root. No callback replay or live root commit during iteration. Keep symbolic replacements in project constructions. Record original bytes and occurrence routes independently of borrowed views.
- [ ] Use the same internal candidate in `project-edit.ts` for a standalone node write, batched query iteration, explicit transaction and multi-root codemod. Record retained targets and roles before reanalysis. Collect all changed contributions before checking them through `project-check.ts`. Bind fresh occurrences and retry unresolved spellings. Preserve addresses through a validated rename. Never infer correspondence from spelling, route or a reused storage address. A table rebuild must preserve these constraints. Validate and reserve every owner before publication. Publish roots, facts, reverse entries and redirects together. Revoke each changed owner's views once. Refuse an earlier continuation when its project input changed.
- [ ] Throw during the second of two private root edits. Reject a foreign root, stale site and expired draft. A refusal must preserve prior staged edits, caller views, bytes and bindings. Rerun the command in both storages and check repeated failures return temporary reads and owners to baseline. Commit the edit and invalidation work.
- [ ] Repeat with a promise-like return, a caught nested failure, an invalid last insertion, conflicting writes and an attempted save mid-transaction. Require full rollback to the previously staged input and check previous cache entries and suspended views. Assert zero publication on a read-only batch.

### Task 8 · Save and reopen existing sources

**Status** — Planned. Extend the Phase 2 writer in `packages/common/src/project.ts` and `packages/tools/src/__tests__/project-save.test.ts`.

- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-save.test.ts` on two existing edited inputs, one unchanged dependency and one new destination. Compare preview, diff and staged output. After preview, externally change the dependency or a configuration input used for resolution. Require revalidation and refusal of stale evidence before writing.
- [ ] Use the retained baselines and isolated output verification. Inject a skip and a write failure after replacing one input and creating the new destination. Assert reverse restoration, exact prior bytes and no double interceptor call. Report any failed recovery by path. Keep unsaved changes retryable. Different `outputs` never imply deletion.
- [ ] Exercise discard, retry and successful save. Require an empty subsequent diff for the same `outputs`. Reopen the directory in a fresh project and compare every saved binding through fixture labels and origin-relative sites. Rerun the command and commit existing-source persistence.

### Task 9 · Extend the definition oracle and measure cost

**Status** — Planned. Extend Phase 1’s harness in `packages/tools/src/scripts/project-oracle.ts` and add `packages/tools/src/__tests__/project-oracle.test.ts`.

- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-oracle.test.ts` with recorded definition responses covering an alias, duplicate locations, a partial overload set, a wrong extra site, non-ASCII positions, CRLF, an external target and no answer. Confirm partial answers cannot count as full agreement.
- [ ] Normalize server URIs, negotiated position encodings and definition ranges to the same labeled declaration sites as the fixtures. Keep alias and ultimate-target comparisons distinct. Query `textDocument/definition` for every reference in measured scope. Count external agreement only for a location outside the project. Preserve exact annotated checks when the server is silent.
- [ ] Rerun the fixture command, then run `pnpm exec tsx packages/tools/src/scripts/project-oracle.ts` in the corpus workflow against pinned revisions and server versions. Pair Next.js with typescript-language-server, Tokio with rust-analyzer, Django with pyright, Prometheus with gopls and Guava with jdtls. Select the ASP.NET Core server when C# bindings land.
- [ ] Report startup, memory, answer coverage and denominator per grammar. Separate exact agreement, disagreement with both answers, partial sets, no answer, unresolved reasons and excluded members. Preserve rising floors and the reproducible 200-declaration construction sample for each initial language. A server that cannot load the project gets fixture-only status.
- [ ] Compare collection and resolution per tree and project against parse on the ARM64 reference. Measure configuration, discovery, updates, printing, verification and temporary ownership separately. Compare ordinary parse, build and render on the same TextRef revision. Run local query checks against built packages. Commit the harness and evidence.

**Phase 3 passes** for a supported grammar when the exact cross-module fixtures, failed-update isolation, rollback and fresh reopen all pass, and the corpus report distinguishes measured results from exclusions. Codemod helpers can then reuse private edits, alias links, output verification and position normalization.
