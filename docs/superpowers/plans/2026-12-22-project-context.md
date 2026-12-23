# Projects · Resolve a program in memory, then print it

**Status · 2026-12-22.** Revised before implementation. This replaces the earlier plan to build a declaration register from finished files and add resolution later. The [project design](../specs/2026-12-22-project-context-design.md) owns the public contract and output rules. The [resolver design](../specs/2026-12-10-portable-resolver-design.md) owns name semantics. The [TextRef design](../specs/2026-12-16-textref-rendered-text-design.md) owns concrete storage and lifetimes.

**Delivery.** This first plan has two independently testable milestones. Phase 1 ends with a useful in-memory project. Phase 2 ends with one program printed in two arrangements, checked and saved. The [roadmap](2026-12-22-project-roadmap.md) connects these milestones to [existing projects](2026-12-22-project-modules.md), [portable transforms](2026-12-22-portable-transforms.md), TextRef and emitter adoption. The task numbers below replace the old numbering.

> For implementation, use superpowers:subagent-driven-development or superpowers:executing-plans. Name the executor at handoff. Keep all boxes open until the named behavior is tested on the implementation revision.

## Before implementation

- Start from `master` with the vocabulary work that supplies the required paths. The census can start earlier. Verify each proposed path and test location at that base. Import rows and export visibility can arrive separately. Gate each form on its actual facts and builders. Report a missing prerequisite by grammar and form.
- Cover TypeScript, Python and Rust first. Include Go and Java once their conformance work permits it. Refuse unbound grammars with a specific reason. Test object and arena storage, strict and coercing builders where applicable. No branch on language outside the module adapters. Generate facts from the vocabulary.
- Begin each task with the specified failing test. Record the failure, implement the behavior, run the focused command and the applicable project checks, then commit the small verified change. Regenerate affected packages with `gen --all`. Review each changed output. Never edit generated files directly.
- The names below are provisional. Send the public rows, before-and-after examples and refusal behavior for user review before committing any public API. New exports need glossary entries, and hand-written public declarations need JSDoc. The first census must expose differences requiring a vocabulary ruling before those facts are stamped.
- The project owns the resolver. No freestanding resolution API, second name register, semantic file object or symbol fields on ordinary nodes. A project that is never opened adds no work to ordinary parse, build, query or render.

## API rows for review

The Phase 1 rows are worked out, with examples, in [the calls, by example](../specs/2026-12-22-project-phase1-calls.md). Where that page differs from the table, the page is the newer proposal.

| Phase | Proposed calls | Contract to exercise |
| --- | --- | --- |
| 1 | `engine.openProject({ directory? })` | One disposable project in the engine. The directory is optional. Keep `engine.project(node)` for projection. |
| 1 | `project.parse(source, origin?)`, `project.add(rootOrRoots, { in?: scope })` | Admit in memory. Return the root occurrence, or one per input in order for a batch. Use those occurrences in `outputs`. Preserve parse diagnostics. No path is required. |
| 1 | `project.find(name, { in?, namespace? })` | A read-only array of candidate bindings. Multiple declaration sites may contribute to one binding. |
| 1 | `project.lookup(name, { at, namespace })`, `project.resolve(occurrence)` | An answer at a specific place with sites or an explicit unresolved reason. Resolve both declaration sites and uses. |
| 1 | `project.references(binding)`, `project.freeNames(subtree)` | Ordered occurrences. Expose unresolved uses separately for callers moving code. |
| 2 | `project.build.*` | Grammar-shaped constructions, with compatible symbolic inputs. Preserve aliases, variants, options, overloads and rejected spellings. |
| 2 | `project.register(moduleOrScope, names)` | External exports for a module string, promises for a project scope handle. Propose read-only `types` and `values` binding lists in the supplied order within each namespace. |
| 2 | `declaration.$reference`, `binding.$reference` | A read-only field of type [`RefTo<Kind>`](../specs/2026-12-22-project-context-design.md#typed-references) for a single target. Read it before placement. Infer namespace independently at each use. |
| 2 | `project.call(target, args)`, `project.construct(target, args)` | Use the same `$reference` as the direct builder. Accept one binding or unambiguous project declaration. Check namespace, form, receiver and known arity. |
| 2 | `project.print(outputs)` | Checked text by destination, no disk writes. `outputs` maps paths to ordered top-level occurrences, optionally with import aliases per destination. |
| 2 | `project.staged(outputs)`, `project.files(outputs)`, `project.diff(outputs)`, `project.save(outputs)`, `project.discard()` | Preview changed outputs, commit one checked arrangement or discard staged changes. `outputs` can be omitted for a fully specified default. |

Keep the API typed by grammar and builder mode. Narrow occurrences, bindings, constructions and concrete syntax separately. Never admit a search result array via an `object` catch-all. Include the outer scope, enclosing and introduced scopes, slot and list navigation, scalar sites and repeated placements in the same review. Show a one-root project and the example from the project design that prints one program two ways. Supply an example on each supported engine surface. A portable runner must reach the same underlying project, with no duplicate registration.

## Phase 1 · Project and lexical resolution

### Task 1 · Census and generated roles

**Work in** `packages/types/src/vocabulary/`, `packages/codegen/src/bindings/vocabulary.ts`, `packages/codegen/src/bindings/pinned-vocabulary.ts` and the engine and Rust kind emitters. Test in `packages/codegen/src/bindings/__tests__/vocabulary-names.test.ts` and `packages/types/tests/project.test-d.ts`. Add the latter to the explicit includes in `packages/types/tsconfig.json` and prove a deliberately wrong kind fails `pnpm -C packages/types run type-check` before relying on it.

- [ ] Author declaration and slot facts only in the [vocabulary](../specs/2026-09-13-bindings-and-vocabulary-design.md#declarations-and-reference-bearing-slots). Derive project reads, builder input alternatives, runtime admission and native resolver roles from the composed facts. Keep `@sittir/model` free of a duplicate declaration or reference schema.
- [ ] Start with a failing type fixture over `Contract<F>` for a direct function use in `expression.call.callee`. Give `Slot` a fifth argument `Target = never` holding a bare declaration kind-set. Read it in the pinned vocabulary reader before the ordinary map drops it. Check the target refinement separately from syntax overrides and `Fits`. Narrow an expression slot to an identifier and assert its target set survives. Only the project projection adds `RefTo<Target>`.
- [ ] Exercise the same contract over two grammar maps. Compose a macro feature and narrow its `callee` to a macro use. Verify the parent admits the refinement, the ordinary call form rejects a macro use, and a disabled slot or empty target set admits no reference. Preserve optional and repeated slots. A missing route follows the existing inventory policy and cannot materialize a use. No language switch or hand-written second target table.
- [ ] Inventory every declaration and use route in the five languages with bindings. Include host and sub-grammar paths, refinements, aliases, anonymous or scalar names, lists, patterns, wrappers, imports and exports. For each row record scope entry, binding destination, use role, namespace, visibility start, merging or shadowing, access, and any form-specific discriminator. Also record callable shapes and instance forms used in Phase 2. Save the census and open differences with the glossary.
- [ ] Write synthetic cases for inherited roles, a class in two namespaces, a block with no name, multiple declarators, one kind with different forms, a pattern and a kindless scalar slot. Invalid or contradictory routes must fail generation with both the path and the offending field. A valid unclaimed name remains explicitly unclassified.
- [ ] Start the fixture and server harness described in the [roadmap](2026-12-22-project-roadmap.md#shared-evidence). Probe pinned server startup, coverage, memory and response shapes on each corpus project. Record which comparisons require module configuration. Keep rules and expectations independent of the server.
- [ ] Generate native roles and the JavaScript information required for constructions from the same vocabulary facts. Use the model’s slot numbers, accessors and form discrimination. A kind’s declaration bits alone cannot describe a route, visibility or binding identity. Compare the generated roles to the census.
- [ ] Run `pnpm exec vitest run packages/codegen/src/bindings/__tests__/vocabulary-names.test.ts`. Regenerate, check the binding inventory and review grammar-specific changes before committing.

### Task 2 · Collect project contributions in the native resolver

**Work in** `rust/crates/sittir-core/src/names.rs`, `lib.rs` and `napi_engine.rs`. Add native unit tests and `rust/crates/sittir-parity-tests/tests/names.rs`.

- [ ] Start with an anonymous root, two roots sharing a scope, nested functions, one source with nested modules and two occurrences of identical syntax. Assert the complete collected rows against annotated expectations. Require identical rows in both storages.
- [ ] Walk the generated slots over `Nodes`. Record scope boundaries, ordered candidate sites, reads and writes, imports and exports. Retain a project contribution identity and the route of each occurrence, including list index and scalar slot. Retain no borrowed view, raw address, output path as identity or extra node stamp.
- [ ] Use the [shared model slot decoder](../specs/2026-12-16-textref-rendered-text-design.md#model-slots-after-hydration) for scalar and node sites. Compare with direct and paged `slot_hits`. A node-only `slot_into` walk cannot distinguish a scalar value from a missing slot. Its return flag controls traversal. Keep dense slot numbers distinct from render order. Check absent versus present-empty, `TextFlag`, active forms, skipped envelopes, opaque tokens and a filtered hit whose physical list index differs from its result index. Do not manufacture a node for a scalar.
- [ ] Exercise a transparent wrapper, aliased kind, absent slot, opaque token and `ERROR`. Preserve diagnostics in order. A name under an error region must never appear as a usable declaration.
- [ ] Collect the whole batch before publishing. On a bad second input preserve the old facts. On replacement drop removed sites and dependent answers. Verify lookup after donor release and forced address reuse. A new tree at the old location cannot revive a held occurrence.
- [ ] Run `cargo test -p sittir-core names` with and without the arena feature and `cargo test -p sittir-parity-tests --features arena --test names`. Check that the parity harness actually ran the named tests.

### Task 3 · Bind and resolve in the project

**Work in** the native names module, the generated vocabulary roles from Task 1 and the parity fixtures. Keep the first lookup path usable without imports or disk.

- [ ] Pin exact results for `let x = 1; let x = x + 1; consume(x);`. The initializer’s read belongs only to the first Rust binding and the call’s read only to the second. In a Python function, repeated ordinary assignments belong to one binding. For overloads, assert one binding and the exact legal declaration sites.
- [ ] Pin a JavaScript closure over a later `let`, function-scoped `var` inside a loop, a destructuring pattern, Python `global` and a three-function `nonlocal` case, class scope hiding, separate value/type uses and a Rust constant pattern. Include Go mixed redeclaration when supported. Test each redirection and shadow boundary at both sides.
- [ ] Resolve a reference inside `outer` to its nested `helper`. Refuse the identical call outside `outer` despite a unique declaration. Test capture and reverse capture using point lookup. Assert inverse references and subtree free names independently of the forward answers.
- [ ] Join scopes and bindings in declaration order according to the generated rules. Keep local import bindings distinct from ultimate targets. Give distinct reasons for dynamic, external, member, undeclared, unclassified, ambiguous and missing-context cases. Require a known target for any use a caller asks to certify.
- [ ] Check changes in other roots, including a newly shadowing declaration and the removal of a binding followed by a same-spelled replacement. Recompute conservatively where needed. Rerun the native and parity tests and the supported lexical subset of the resolver oracle.

### Task 4 · Expose the in-memory project

**Work in** `packages/types/src/engine-api.ts`, `packages/common/src/create-engine.ts` and `packages/common/src/project.ts`. Test in `packages/common/tests/project-register.test.ts`, `packages/types/tests/project.test-d.ts` and `packages/tools/src/__tests__/project-resolve.test.ts`.

- [ ] Exercise the Phase 1 API rows with no directory or origin. Verify opening two projects on one engine, disposal in either order, engine disposal, foreign handles and named refusals for missing bindings. Compare concrete built and parsed inputs.
- [ ] Admit a batch into the outer scope and one contribution into a nested scope. Navigate the returned roots by slot and list position, select enclosing and introduced scopes, and resolve both repeated Rust declaration sites directly. Verify each use points to the correct one. Verify `find` returns zero, one or several bindings and that `lookup` answers at a use. Reject an arbitrary detached syntax node as a semantic occurrence.
- [ ] Run the same labeled fixtures directly through the native project, through the engine and through its portable projection. Compare site sets and unresolved reasons. Verify a single registration and invalidation across both JavaScript views. The [Rust consumer test](2026-12-22-project-roadmap.md#rust-consumer) follows the published Rust surface when available.
- [ ] Replace the declared multi-engine project type. Wire the existing engine to an isolated project with a native resolver. Keep ordinary engine entry points unchanged. Copy or own input values under the concrete lifetime rules. Ensure discarded candidates and failed parses release temporary owners.
- [ ] Review the Phase 1 public rows and examples before the API commit. Run `pnpm exec vitest run packages/common/tests/project-register.test.ts packages/tools/src/__tests__/project-resolve.test.ts` and the type checks. Run the same fixtures in both storages.

**Milestone 1 passes** when the project can answer forward and inverse queries on several contributions with no physical organization, and ordinary engine operations retain their baseline behavior. No render, output reparse or disk operation may be necessary to construct that analysis.

## Phase 2 · Symbolic construction, printing and save

### Task 5 · Build before placement

**Work in** `packages/common/src/project.ts`, the engine’s builder namespace binding and the factory data constructors, with the construction types under `packages/types/src/`. Test in `packages/tools/src/__tests__/project-build.test.ts` and the project type suite.

- [ ] Write the [two-class fixture](../specs/2026-12-22-project-context-design.md#one-program-two-outputs) using the actual grammar slots. Build `Service` with `extends: model.$reference` before any origin or output exists. Admit them together. Verify the use resolves to the model, and that the reverse lookup reaches exactly that use, before calling print. Disable the renderer and disk writer in this test.
- [ ] First test the read-only `$reference` field on a project declaration construction, a parsed declaration occurrence and its selected binding. Repeated reads must identify the same target. Reading alone adds no occurrence, visible name, import or output obligation. Keep the field off ordinary engine nodes, drafts, grammar slots and serialized data. Test a declaration of two names. Select each declarator independently and reject the whole statement as a target. Require successful resolution before taking a binding from a parsed use.
- [ ] Write compile-time and runtime fixtures for `expression.call.callee`. Read back a construction made with `callee: load.$reference` and require the inferred callee to satisfy `RefTo<V.Declaration.Function.Any<G>>`. Check that an ordinary `f()` parsed from source still exposes syntax and can remain unresolved. A call through a parameter must resolve to the parameter. Keep `obj.m()` and `getHandler()()` as expression cases. Reject a type-only import alias in a runtime call, a wrong target kind in a restricted role, a use in a declaring name and a reference passed to an ordinary engine builder. Compare target sets after feature composition and grammar narrowing. Confirm a foreign project and an expired handle fail at runtime.
- [ ] Store `RefTo<Kind>` in the project construction’s slot with a project-local target key. Place the same `model.$reference` in a type annotation and a class base. Assert one target, two independently inferred namespaces, two inverse references and no copied declaration subtree. Classify `typeof Model` by its operand role while tracking runtime requirements independently. Reject a same-spelled replacement after the original binding disappears. Use a native replacement fixture until the update API is available. Reserve the binding-preserving rename check for the transform phase.
- [ ] Make a provisional use before its declaration is admitted. Add the declaration later. Test a never-admitted target, duplicate placements, an ambiguous construction, an explicit occurrence, an unused builder result and a discarded reference. A previously obtained provisional reference must never choose the first of two distinct bindings. Verify the two admitted occurrences can supply their own `$reference` values. A pending use imposes no obligation after it is dropped. No abandoned declaration appears in `find`.
- [ ] Reuse the grammar’s normalized constructor data, chosen forms and slot validation. Represent project constructions independently of concrete nodes. Give symbolic uses explicit target links. Expose their sites to the same native resolver through a value walk or collected facts using the generated roles. Test equivalent construction and concrete facts. No second implementation of name lookup is permitted.
- [ ] Verify strict and loose surfaces, aliases, defaults, nested coercions, lists, implicit children and wrong-kind rejections. Cover a copied input whose original is then edited or released. Mutating the caller’s config after construction cannot change the project. A foreign construction, callback draft, expired view or symbolic value passed into ordinary rendering must be refused.
- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-build.test.ts` and the type suite. Compare type-check time and union sizes for reference-bearing slots with and without the project types. Test dropping a project while keeping a builder, a binding handle and a provisional use. They must lose access to the disposed project. If shared generated data constructors are still in flight, integrate against their supported surface before claiming parity.

### Task 6 · Registrations and use forms

**Work in** `packages/common/src/project.ts`, `packages/common/src/project-names.ts` and the native project tables. Test in `packages/common/tests/project-register.test.ts` and `packages/tools/src/__tests__/project-forms.test.ts`.

- [ ] Register `node:fs` with `readFileSync` as a value and `Stats` as a type. Read each selected binding’s `$reference` and reject incompatible placements. Test a binding contributing to two namespaces. Distinguish an external module from a promise in a logical project scope before either has a path. Resolve a pair of forward references independent of admission order when the language permits it.
- [ ] Register modules A and B each exporting `load`, then reverse the registration order. Select handles from the [registration result](../specs/2026-12-22-project-context-design.md#identity-and-placement). Confirm each use reaches the chosen module in both orders. Also pass two values and a type of the same spelling as one value. Keep order within each list and never infer a shared binding from equal names. The short form returns an empty type list.
- [ ] Confirm promises by scope, name and namespace. A private or nested homonym cannot satisfy a promised public export. Test the public name of an aliased export. Preserve unfulfilled promises through a refused batch. A missing project promise must block output.
- [ ] Compare `project.call(load, args)` with a project call expression whose `callee` is `load.$reference`. Require identical checks for signature counts, target identity and placement. Ensure the registration of a value by name cannot manufacture a more precise target type.
- [ ] Test one binding, a single declaration occurrence, a provisional target, an empty search and a group of overloads. Reject a candidate array as a target even when it has length one. Exercise a type-only use, a value use, a member with and without an explicit receiver, a foreign binding and a request for an unsupported instance form.
- [ ] Pin positional defaults, rest parameters, overloads, missing and surplus arguments, unknown arity on an external name and required or unknown struct fields. Use the declaration path’s instance form for TypeScript `new Foo(1)`, Python `Foo(1)` and Rust `Foo { a: 1 }`. Assert form and target now, then rendered spelling after Task 8.
- [ ] Run `pnpm exec vitest run packages/common/tests/project-register.test.ts packages/tools/src/__tests__/project-forms.test.ts`. Present the Phase 2 public rows and examples before exposing the construction and printing API.

### Task 7 · Assign destinations and choose spellings

**Work in** `packages/common/src/project-names.ts`, `project-imports.ts` and the module adapters. Test in `packages/common/tests/project-names.test.ts` and `packages/tools/src/__tests__/project-imports.test.ts`.

- [ ] Index the requested destinations before visiting any use. Reject missing roots, ambiguous or duplicate placement, normalized path collisions and illegal module boundaries. Analyze a nested contribution added with `{ in: scope }`. Refuse printing without a concrete enclosing slot and position. Confirm it is neither dropped nor hoisted. Supply it in a legal enclosing construction and check the resulting scope. Do not change the logical scope graph. Confirm the same targets when the caller reverses the enumeration of destinations while preserving the order within each.
- [ ] For each fixture assert the chosen segments, import form, export requirements and refusal sites against independent expectations. Exercise each case in the table. Read all authored imports first, including an alias contributed by a later piece of syntax.

| Case | Required outcome |
| --- | --- |
| Direct local, reachable namespace member, package sibling | A visible local or legal qualification without an invented import |
| A nested function used outside its enclosing function | Refuse even if there is no same-spelled declaration |
| Existing `import { A as B }` or compatible `import * as T` | Use `B` or `T.A` and preserve the original clause |
| Two destinations using the same declaration under different aliases | Each use resolves to that declaration through its own legal spelling |
| One `model.$reference` in `extends Model` and a type annotation | One value-capable import, never a type-only runtime use |
| Dropped request followed by `obj.A` | No import for `A` |
| Shadow on the actual route, an unrelated homonym elsewhere | Refuse capture, permit the unrelated local, honor a legal explicit `local` |
| Generated declaration eligible for export, then an explicitly private or unknown target | Add only the needed export in the first case, refuse the forbidden split |
| Two new modules referring to each other | Both destinations and public names are available before choosing either spelling |

- [ ] Implement direct, qualified, existing named, existing namespace and added-import choices in the design’s order. Collect all surviving use requirements for each destination and binding. Test the `{ roots, aliases }` entry of `outputs` with `{ target: model.$reference, local: 'Base' }`. Treat `local` as a constraint per destination and binding. Ignore aliases with no surviving use. Refuse conflicting explicit aliases. Check that choosing an alias or supplying a receiver cannot change another use of the reference. Validate through the reverse module mapping. Before full configuration support, use explicit supported conventions for generated destinations and known external registrations.
- [ ] Check relative TypeScript `.js` paths, Python relative imports with a known package context and Rust paths under a known crate root. Refuse a request outside supported module facts. Provide a test where a path override resolves to the wrong target. Never treat an unknown export as evidence of visibility.
- [ ] Run `pnpm exec vitest run packages/common/tests/project-names.test.ts packages/tools/src/__tests__/project-imports.test.ts`. Keep tests of planning separate from render and reparse.

### Task 8 · Materialize, verify and preview

**Work in** `packages/common/src/project.ts`, `project-imports.ts`, `project-print.ts` and `project-check.ts`. Test in `packages/tools/src/__tests__/project-print.test.ts` and `project-check.test.ts`.

- [ ] Print the two-class fixture together, apart and together again on the same project. Assert complete text for every output, including the value import and export. Both together prints must be byte-identical. Verify unchanged logical bindings and zero disk writes. Repeat with invalid `outputs` between valid requests.
- [ ] Check names from one and several modules, first-use order, an unused request, explicit aliases and a type-only import beside a runtime use. Check complete outputs with a license, TypeScript directive, Python docstring, Rust inner attributes and module comments. Preserve the first declaration’s own comment. Extend only compatible import clauses. Never sort or remove existing imports.
- [ ] Materialize different legal spellings of the same reference in two destinations without mutating the stored reference. Materialize project values through the grammar’s generated builders. Use ordinary concrete syntax for every emitted name, call, import and export. Check all form examples from Task 6. Do not splice source text or expose symbolic sentinels to the engine, native writer or TextRef codec.
- [ ] Record how each intended site maps into the concrete tree. Reparse and compare the complete concrete structure, including retained opaque forms. Reanalyze the output set together with the required unchanged context in isolated project state. Assert binding correspondence through aliases. A same-spelled but different target, a stolen existing use, a missing parenthesis and a missing declaration must each fail independently.
- [ ] Share one structural comparison with updates and transforms. In `project-check.ts` compare the intended and reparsed path, form, modifiers, slot presence, values and ordered children. For unprojectable children compare concrete kind and exact text. Return the first mismatching route and both values. Test equal structure at different addresses and a single changed opaque byte. Keep source-interval checks and binding correspondence separate from structural equality. Coordinate with [the structural comparison issue](https://github.com/refactory-lang/sittir/issues/644).
- [ ] Compare caller-owned roots, live reads, positions, views and project facts before and after success, refusal and throw. Repeat large failed previews and successful previews in both storages. Temporary owners and reads must return to baseline after their disposal scopes close. Check that each placement owns its structure without retaining a draft or adding marks to nodes.
- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-print.test.ts packages/tools/src/__tests__/project-check.test.ts packages/tools/src/__tests__/project-forms.test.ts`. Record any grammar lacking the facts or builders needed for a promised form.

### Task 9 · Save a checked batch

**Work in** `packages/common/src/project.ts` and the engine writer. Touch `rust/crates/sittir-core/src/file_io.rs` only if required for safe create or recovery. Test in `packages/tools/src/__tests__/project-save.test.ts` using a temporary directory.

- [ ] Confirm `print`, `files`, `staged`, `diff` and `save` agree for a given arrangement. New files have no prior text. Test a changed dependency and different `outputs` after preview. An unsuccessful preview never selects older `outputs` for save. Discard drops staged facts and output, restoring the baseline.
- [ ] Check all destinations and promises before writing. Test an unresolved promise, an occupied new destination and a file created between validation and exclusive creation. Preserve unrelated data and refuse stale baselines. Full disk discovery and source updates remain in Phase 3.
- [ ] Inject a skip on the first or second write, a throwing interceptor, a failing second write and a failed restoration. Run each interceptor at most once per file in the attempt. A skipped write must leave no partial project. Restore in reverse order, remove only files created by this attempt and report any path that could not be recovered. Keep failures scoped to this transaction.
- [ ] Save two new TypeScript outputs with mutual type references. Run `tsc --noEmit` in the fixture with the chosen module configuration. Confirm the intended target of each reference, the absence of duplicate imports and a second unchanged diff.
- [ ] Run `pnpm exec vitest run packages/tools/src/__tests__/project-save.test.ts`. Verify ordinary engine write and interceptor tests remain unchanged.

### Task 10 · Evidence and adoption

- [ ] For each supported grammar, compare the annotated fixture sets exactly. In the corpus workflow check every reference within the measured resolver scope and sample 200 declarations per TypeScript, Python and Rust project for cross-output construction. Keep the sample reproducible. Report exclusions, partial server answers, unsupported module contexts, disagreements and no answer separately. Keep the rising floors. Do not claim project-wide module coverage until Phase 3.
- [ ] Time collection and resolution separately from parse. Compare building the same program inside and outside a project. Measure name and import planning, materialization, rendering, reparse and verification, live register size and temporary storage. Use matched revisions of TextRef for ordinary parse, build and render comparisons. Run local query checks against built packages per the [route measurements](../specs/2026-12-16-textref-rendered-text-design.md#textref-rendering-and-exclusive-tree-ownership).
- [ ] Prepare the spelling fixtures and hand the tested revision to the [pinned emitter adoption steps](2026-12-22-project-roadmap.md#pinned-emitter). Keep the adoption result open until a pin containing the project API regenerates identical bytes across all eight grammars.
- [ ] For implementation changes follow the [working standards](../../../.claude/coding-standards.md), including the targeted read and render checks, validation history, full suites, relevant Cargo configurations, both ratchets, regeneration, type and glossary checks. Document the one-root example and both output arrangements as executable tests. Request adversarial review and present verified API rows, costs and oracle results with the implementation.

**Milestone 2 passes** when the same in-memory program can be checked and saved together or split without changing its logical targets, leaking output choices into the next print, retaining caller trees or leaving partial writes after a recoverable failure. Report any blocked adoption or server checks explicitly. Do not count a blocked case as passing.
