# Phase 4 · Portable transforms implementation plan

> For implementation, use superpowers:subagent-driven-development or superpowers:executing-plans. Name the executor at handoff and record the tested revision with each task.

**Goal** — Run rename, inline and both forms of extract over one project. Verify every changed output against its intended tree, bindings and permitted source edits before saving anything.

**Architecture** — Select occurrences through the shared query engine. Codemods issue node edits against the original project state. Portable comparison remains internal. Reuse the project candidate and native resolver to validate all affected roots before publishing once. The printer chooses destinations and names, renders concrete syntax and verifies the whole batch.

**Stack** — Use the checkout’s pinned TypeScript, Node, pnpm and Rust toolchains, generated grammar packages, Vitest, Cargo and the corpus language servers.

**Design** — Read the [projects spec](../specs/2026-12-25-projects-design.md), above all [sections 12 to 16](../specs/2026-12-25-projects-design.md#12-what-the-codemods-stand-on), and the [roadmap](2026-12-22-project-roadmap.md) together. This is Phase 4. All tasks are open.

## Global constraints

- Start matching after the [in-memory project and printer](2026-12-22-project-context.md) support the required paths. Use [existing project integration](2026-12-22-project-modules.md) for configured modules, source updates, multi-root staging, disk baselines and save. A one-root transform still needs a project.
- Before list work, verify the separate long-run allocation fix required by the [projects spec](../specs/2026-12-25-projects-design.md#18-checks) on the chosen base. Repeat the long-list and many-short-lists probe in `docs/superpowers/probes/2026-12-10-list-rebuild-growth/`. Require evidence that repeated single-item rebuilds no longer retain a quadratic number of words. Before private edits, require the deployed [TextRef editor and ownership checks](2026-12-18-textref-rendered-text.md#16-prove-the-integrated-result).
- Run every supported case in object and arena storage. Start with TypeScript, Python and Rust, then add Go and Java on conformance. Report missing paths, forms or bindings per grammar. Use one implementation over feature contracts. Keep Rust tool transforms, lowerings, translation and edits across languages outside this plan.
- Never branch on language in a transform, infer a type, rewrite a member by spelling, splice source beside the tree or retain a draft, view or arena address across passes. Read generated facts and use the project’s APIs. Ordinary parse, build, query and render must do no transform work.

## Review focus

| Risk | Required witness |
| --- | --- |
| Equal siblings share a route | Move the second edited sibling and check that only its edit travels |
| Reformatting escapes the permitted interval | Widen the writer’s fallback and detect one changed byte beyond the selected token |
| A failed preview leaks into the next one | Reject a split after a valid preview, then reproduce the original arrangement exactly |
| A move silently changes evaluation | Require a refusal for a short-circuited call and for a captured value that changes |
| A local change breaks an untouched importer | Refuse a restricted write set when a dependent requires a change |

## Interfaces for review

Use the existing query and node surfaces. Replace the earlier pass descriptors and runner. Review helper signatures and refusal details against the supported grammar contracts. Internal projection and comparison serve the helpers only.

| Proposed call | Contract |
| --- | --- |
| `query.forEach(fn)` | Walk the original selection and group mutations through the [five node operations](../specs/2026-12-25-queries-design.md#7-edits-at-a-hit). Ignore synchronous callback results. |
| `project.transaction(fn)` | Group several queries and direct edits in one synchronous change to the staged program. Nested callbacks read the original state and join the same publication. |
| `rename(target, name)`, `inline(declaration)`, `extract(input, name)` | Stage checked edits in the owning project. Return `void` on success. For rename select a current declaration or reference. Its [`$reference`](../specs/2026-12-25-projects-design.md#5-what-a-name-means) identifies the target and the node supplies the applicable roles. Extract takes an expression occurrence or `{ holder, slot, start, count }` over contiguous list items. |
| `project.textEdits(outputs?)` | For existing inputs return checked edits by destination in ascending original UTF-8 byte order. Each edit has `offset`, `oldLength` and replacement `text`. Use `project.print` for complete new outputs. |

A refusal throws with the operation, reason, primary occurrence and related sites in project order. Include an origin and byte range when available. A failed output check also gives the destination, first mismatching route and expected and observed facts. Return site data by value, usable after temporary owners close.

**Working convention.** Proposed source files below are relative to `packages/common/src/transforms/` and test names to `packages/tools/src/__tests__/transforms/`. Confirm the paths at the implementation base. For each task run the following command twice, setting `case_name` to the test name in its heading. Record the specified failure first, then require all cases to pass with no missing storage mode. Failures in setup do not count as witnesses.

```sh
pnpm exec vitest run "packages/tools/src/__tests__/transforms/${case_name}.test.ts"
```

For every commit apply the [working standards](../../../.claude/coding-standards.md), regenerate affected packages from source, verify the affected read and render paths, compare validation history and run the applicable suites. Write JSDoc for public declarations and add glossary entries. A blocked policy case stays open with its witness.

For example, use the following test data for the Rust shadowing case. Read `$reference` at the second declaration, verify the exact text and independently check the declaration of each remaining read.

```ts
const before = "let x = 1; let x = x + 1; consume(x);"
const after = "let x = 1; let y = x + 1; consume(y);"
```

## Foundation

### Task 1 · Match occurrences (`match`)

- [ ] Test two equal parsed siblings, a parsed `0x1F`, an opaque child and a construction with `callee: load.$reference` before admission to any output. Require a distinct route per match, the exact original spelling, the kept child and the symbolic target. Run `match` and observe the missing route or spelling.
- [ ] In `match.ts` select by `project.$query(path)` and conditionally restrict the query with `inSubtree`. Implement the private projection of each hit with the generated reader. Check refined path membership against portable guards, including structural copies and unprinted constructions. Preserve original order through paging. An unavailable spelling reports that dependency. No public second matcher, result wrapper or callback return protocol.
- [ ] Map projected objects to occurrences for this pass only. Recover a primitive’s original node by holder, slot and list index. Keep a separate occurrence for each reuse of one symbolic target. In `packages/types/src/engine-api.ts` and `packages/types/tests/project.test-d.ts`, check that a missing path fails against the grammar contract and an unsupported runtime grammar gives a reason.
- [ ] Rerun `match` and `pnpm run type-check`. Assert stable traversal order, zero changes for read-only iteration and ignored returns, and no retained reads after a throwing rewrite. Commit the internal matcher and type fixtures.

### Task 2 · Compare and compose nested edits (`compare`)

- [ ] Edit only the second equal sibling. Separately keep, move, copy and drop it in its parent’s rewrite. Run `compare` and demonstrate the lost or misdirected inner edit. Add an identical scalar with different source spelling.
- [ ] In `compare.ts` implement `compare(original, returned, occurrence)` producing changes at original holder routes. Test structural object identity first, recurse by slot for the same path, replace a changed path or scalar at its holder. Compare defined current addresses by `===` within one pass. Check role, containing form and receiver separately. Never count two unresolved fields as equal targets.
- [ ] Compare `extends: model` with `extends: model.$reference` for a class declaration. Test a named function expression in a slot admitting that expression as syntax. It stays intact. An explicit address requests its name and requires visibility. Reject an inaccessible placement, a foreign address and an address from a closed project. Reject an explicit `RefTo<K>` whose declaration kind falls outside the slot’s target set.
- [ ] Place a resolved `load` identifier and the enclosing call under a shadowing local. Require the original target or refuse printing. Check fresh spellings at the destination and distinct parameter identities for two copies of one function. Test internal and external references in one copied list.
- [ ] Compare current addresses on merged interfaces, two independent provisional declarations and two shadowing declarations. Only the merged pair compares equal. Admit the provisional pair together in an empty scope. Both nodes take the first input's address. References made with the second address must reach that target through its private redirect. Rebuild per-pass address maps from the fresh nodes. Each placement keeps its own route.
- [ ] Compose from the inside out. Transfer a retained occurrence’s edits, duplicate them into independently checked placements on copy and discard edits under a removed item. Distinguish a replacement of the whole match from an edit inside it. Use the generated build route for an absent container such as a Python return annotation.
- [ ] Rerun `compare` with an operator encoded in a path, a modifier keyword, an identifier’s own token and a newly inserted list item. Expect the smallest changed routes and no extra holder changes. Apply token changes in place through the generated route for the identifier, modifier or path value. Commit route comparison.

### Task 3 · Preserve grouping on assignment (`precedence`)

- [ ] Set the left operand of a product to `width + 1`. Require `(width + 1) * height`. Run `precedence` to expose the changed parse. Include an already grouped operand, a tighter operand and an equal-precedence right operand of subtraction.
- [ ] Read whether a replacement stands bare from the code the builders plan's Task 11 generates ([builders spec, section 11](../specs/2026-12-25-builders-design.md#11-parentheses)), never from precedence numbers. In `apply.ts` wrap one that doesn't through the grammar’s parenthesized path once. Preserve existing grouping. Refuse a required grouping with no supported path. Verify ambiguous cases against the intended tree.
- [ ] Regenerate and rerun `precedence`. Check a call with an arrow-function callee using the language compiler as well as the parser. Commit grouping on sets. The portable build adds the parentheses by the same generated code, and the direct builders' types refuse ([builders spec, section 11](../specs/2026-12-25-builders-design.md#11-parentheses)); both are the builders plan's Task 11. A codemod keeps the comments beside a usage it replaces (the user, 2026-12-25: a comment goes with its node, so the helper puts them beside the new value). Test it with `price * rate /* yearly */`.

### Task 4 · Stage one transaction across operations (`stage`)

- [ ] Run `stage` on two queries inside one transaction, first on source, then on constructions with rendering disabled. Change a spelling in the first query and require the second to match only the old spelling. Throw on the last match of a second root. Neither root, index nor existing staged change may be lost or partially updated.
- [ ] In `stage.ts`, `apply.ts` and `packages/common/src/project.ts` route the five node edits through the candidate in `packages/common/src/project-edit.ts`. Reuse [query iteration](2026-12-22-native-queries.md#batching-node-edits), original occurrence routes and explicit correspondences. Coalesce private root changes and use draft arrays for structural list edits. Keep symbolic targets until printing. Verify helper calls inside the outer transaction never publish independently.
- [ ] Record intended targets and roles before reparsing concrete edits at known placements. Refresh affected scopes together. Keep the address of a renamed declaration and its established references. Recheck the spelling against that target. Never adopt the result of a captured spelling. Only a spelling without a target binds at the destination. A replacement carrying established references preserves them under the copy rules. Previously unresolved spellings can settle on fresh nodes. Check old diagnostic snapshots. Discard the entire transform candidate on refusal, throw or failed check.
- [ ] Remove the last declaration and add an identical one in its place. A surviving reference must report `retired-target` in the candidate and block publication. Replace that reference deliberately in a separate transaction and check its fresh target. Include a still-pending target at print and verify refusal. Preserve the caller's addresses, role sets and prior staging on failure.
- [ ] Rerun `stage` for whole-project, package and selected-input writes. Verify an affected importer outside the write set forces refusal if it must change. Assert unchanged caller views, prior staging, independent transactions, registrations and disk on candidate failure. On success check that old views expire only on changed owners. Commit transaction integration.
- [ ] In a separate test commit the first change, reacquire the target and run the second transaction. Require the new spelling and fresh roles. A failure now preserves the first successful change. Check the absence of a public pass runner or collection mutation API in the type fixtures.

### Task 5 · Prove edits and replay them (`edits`)

- [ ] In a source with non-ASCII text and CRLF, change an identifier, insert an item and edit inside the insertion in a later pass. Run `edits` and show that current offsets cannot replay on the original input.
- [ ] In `edits.ts` record permitted original intervals before applying changes. Include explicit import and export changes when planning the output. Map surviving original pieces and inserted pieces to emitted intervals by value. Compose overlapping nested changes within the same permitted edit. Reject unexplained overlap or byte differences outside the authorized intervals even on a widened lexical join.
- [ ] Permit a rebuilt list’s owner range, including a root statement list. Check ordered comments there against the intended tree. Keep surviving item bytes where compatible and a following blank line. Remove a deleted item’s comments. Regenerate list gaps with render options. No source comparison applies to wholly new outputs.
- [ ] Refuse an edit that promises exact bytes where that promise can't be kept, before anything is published: a transform that makes the promise [establishes safe boundaries for it or refuses](../specs/2026-12-16-textref-rendered-text-design.md#formatting-the-changed-region).
- [ ] Extend the shared checks in `packages/common/src/project-check.ts` for edits, preview, diff and save. Compare reparsed projections, opaque children by `$type` and exact text, and binding correspondence across all outputs. Release temporary owners, then replay returned edits from highest offset down on the original. Require byte equality with checked output.
- [ ] Retain a view across a successful concrete transaction and acquire a fresh view on the same changed root. For both default and explicit outputs, inject a binding mismatch and an out-of-range byte change separately in the last destination. Require preview, diff, text edits and save to fail before any file write. Verify the prior view stays expired, the fresh one still works and staged roots, bindings, diagnostics and disk are unchanged. Remove the fault and retry successfully without repeating the transform.
- [ ] Rerun `edits` with comment and grouping mismatches. Inject a skipped write and a second-write failure separately. Both must invoke the project’s full save rollback and preserve staging for retry. Commit the verified editor result.

## Codemods

### Task 6 · Rename one binding (`rename`)

- [ ] In the Rust shadowing fixture above, rename the second binding to `y`. Run `rename` expecting only the second declaration and call argument to change. Add the spec’s Python `global total` example and its local-only counterpart.
- [ ] In `rename.ts` take a current declaration or reference with a defined address. Select `project.$query().where(p => p.isDeclarationFor(node).or(p.isReferenceTo(node)))`. Edit a shared site once. Check a starting reference and its declaration select the same roles. Apply `inSubtree` to restrict the query, including the subtree root. Still analyze all affected project references.
- [ ] Reuse the [shared export fixture](../specs/2026-12-25-projects-design.md#two-namespaces-at-one-usage-typescript) with one type annotation and one value initializer. Expect two declarations sharing an address. Select the type declaration. Only the type annotation and the shared export are its usages. Refuse a type-only rename if it would split the address, change the value side or lose its export. Check all prior identities after refusal. Separately replace just the type annotation with a new reference to a different type. Confirm the value references retain their address. Repeat with a class occupying both namespaces and require one occurrence per usage.
- [ ] Have the internal resolver check proposed names and recheck staged declarations and references for collisions, capture and reverse capture. In `const y = 1; function f(x) { return x + y; }` refuse renaming the parameter to `y` and report both sites. Refuse external or member targets, dynamic references in scope and unsettled required references. Leave member properties unchanged.
- [ ] Refuse Rust token-tree matches and report every matching token site. Include `println!("{}", w)` and `println!("{w}")` with no separate identifier for the implicit capture. Check affected opaque regions even when `candidates` is empty. Require the macro site when a finer location is unavailable.
- [ ] Change identifier bytes only for ordinary renames. Follow exports to importers while preserving explicitly renamed locals. Renaming the local side of `import { a }` to `b` yields `import { a as b }`. Report `unsupported-import-alias` with the form for Python `import a.b` and Java single-type imports. Renaming `x` to `y` writes a shorthand `{x}` as `{x: y}` (the user, 2026-12-22). Never silently change the key.
- [ ] Stage a call to `load.$reference`, then rename the declaration in another pass. Print together, split, reject a capturing split and print together again. Verify the same logical target through output aliases, identical first and last bytes and no import for a discarded reference.
- [ ] Rerun `rename` with one refusal fixture per reason, overloads and repeated Python assignments. Commit the verified forms.

### Task 7 · Inline a variable (`inline`)

- [ ] Refuse `const v = tick(); const y = flag && v;` and `let n = 1; const x = n; n = 2; return x;`, each with its reason, by the [evaluation rule](../specs/2026-12-25-projects-design.md#16-evaluation-order-and-shorthand-keys). Count and order calls and compare returned values on the fixtures.
- [ ] Run `inline` with the approved expectations and the Rust product and TypeScript VAT examples. Demonstrate the missing grouping, stale read or skipped call. Require the VAT comment to disappear with its declaration.
- [ ] In `inline.ts` require one initialized declaration. First refuse missing access evidence. Re-run with the grammar feature supplying it. Permit its own initializing write, refuse any other write or usage requiring a name and replace only reads. Compare every free name’s binding at every destination. Apply the approved safety rule within the existing limits. Literals and names may have several references. Other expressions require a single reference in the same block with no intervening statement.
- [ ] Carry original spelling and symbolic targets into replacements, apply grouping and splice out the declaration. Rerun `inline` with `0x1F`, a shadowing Rust `let width`, a cross-block reference, multiple calls and all approved stability cases. Commit only the verified policy.

### Task 8 · Extract an expression (`extract-expression`)

- [ ] Refuse the reverse short-circuit case by the same evaluation rule. Run `extract-expression` on an ordinary operand, a conditional call and two identical expressions with only the second selected. Require insertion before the containing statement and replacement of only the chosen occurrence.
- [ ] In `extract-expression.ts` check that the proposed name is unbound at insertion and at the replacement site and cannot capture any other reference. Verify original free bindings after moving the expression. Build `declaration.variable.constant` or the admitted parent path. Record the actual build path per grammar. Use the new declaration’s `$reference` at the selected slot.
- [ ] Rerun `extract-expression` for conflicting names at each point, missing insertion slots, unsupported paths and the approved conditional case. Commit expression extraction.

### Task 9 · Extract a function (`extract-function`)

- [ ] Run `extract-function` on the spec’s `sum_prices` and `sumPrices` examples. Require one parameter, the original written `Item[]` in TypeScript, one returned `total` and a call in the enclosing function. Check Python’s rendered blank lines and the retained member access.
- [ ] Keep `total = 0` outside the selected Python loop. Refuse both `total += item.price` and `total = item.price` as writes to the same free binding, even when the assignment contributes a site. Include empty input. Verify that the unchanged function still prints zero.
- [ ] In `extract-function.ts` validate one contiguous statement run and a fresh name. Check access evidence first. Use `isFreeIn` for a subtree and test the union of selected sites for a run so a declaration in an earlier statement counts as internal. Collect free bindings declared inside the enclosing function in order of first occurrence. Create parameters from their written types. Keep outside bindings symbolic and preserve predeclared names. Reject collisions and reverse capture at both insertion and call sites. Refuse writes to free names, receiver reads and control leaving the run, including `return`, `break`, `continue`, `?`, `yield` and `await`.
- [ ] Return at most one declared name read afterwards. Refuse missing mandatory written types, including an untyped Rust return. Add the function immediately after its enclosing top-level declaration in the same logical scope. Move compatible bytes and replace the run with a call using the new function’s `$reference`. Verify fresh parameter references inside the function, original targets on the arguments and unchanged addresses for other free references. Recreate a returned declaration with its original path.
- [ ] Rerun `extract-function` with zero, one and two outputs, reversed parameter declaration order, an inner loop, each forbidden exit and a program split across files. Verify all moved and remaining references. Commit function extraction.

## Release evidence

### Task 10 · Validate reference sets, bytes and costs (`corpus`)

- [ ] In the resolver fixture directory, add each grammar’s input, expected output and sidecar expectations for every codemod and refusal. Label roots, binding sites, selected routes, allowed byte intervals and ordered comments. Run `corpus` with a deliberately wrong reference set, a changed gap and a removed comment. Require independent failures for all three.
- [ ] Build `packages/tools/src/scripts/transform-corpus.ts` over `packages/tools/src/scripts/project-oracle.ts`. Reuse pinned projects, servers and coordinate normalization. Sort eligible ordinary lexical declarations by project-relative path and original byte offset. Use the [project plan’s](2026-12-22-project-context.md) sample size of 200 for each initial corpus project, or all eligible declarations if fewer. Report any shortfall separately. Save the manifest and report every exclusion. Run one collision-checked rename per isolated candidate.
- [ ] Check exact identifier-only changes for ordinary renames. Test alias expansions separately. Request `textDocument/references` before and after each sampled rename with declarations excluded. Normalize offsets through verified edits and compare complete reference sets to the project at both revisions. Report partial answers, unavailable servers, disagreements and denominators separately. Measure runtime before adding per-grammar floors that can only rise.
- [ ] Rerun `corpus` with correct expectations. Run `pnpm exec vitest run packages/tools/src/__tests__/transforms` in both storages and `pnpm exec tsx packages/tools/src/scripts/transform-corpus.ts` on built packages. Record analysis, projection, staging, placement, materialization, rendering, reparse and verification costs, live owners and failed-attempt cleanup. Compare ordinary parse, build and render on the same TextRef revision. Measure queries locally.
- [ ] Run the [integration commands](2026-12-18-textref-rendered-text.md#verification-commands) applicable to the changed pipeline. Commit reproducible fixtures, the corpus runner, measured results and usage examples. Report any unsupported form and pending decision explicitly.

**Completion** — Each supported transformation must pass its success and refusal cases, preserve unrelated bytes and bindings and produce replayable edits. A failed transaction must preserve prior staging. A failed output check must permit retry on the published program. A recoverable write failure must leave no partial result. Defer lowerings and translation to their own designs in that order.
