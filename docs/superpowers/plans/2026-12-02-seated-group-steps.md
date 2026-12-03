# Portable Build Through a Seated Group

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the portable build emitter builds a slot whose route steps through a group its holder seats, instead of leaving the path out as `portable-emit-unfit-slot`.
- **A group with no builder of its own** that its holder seats is not a container. The holder's builder takes the group's content in its own call. That is what the low-level builders do already (`compiler/model/sub-factories.ts`):
  - **A flatten seat** (`flattenSeatsOf`): the group's keys go onto the holder's config, present as a whole or absent as a whole. Typescript's `catchClause$seated` is `K.catchClause$flatten$catchClauseGroup(F.buildCatchClause, F.buildCatchClauseGroup)`.
  - **A tuple seat** (`tupleSeatOf`): the holder's config takes the group's whole argument list under the slot key, as in `ir.structPattern.strict({ type, fields: [a, b] })`.
- **Today** the emitter refuses both. `emit/build.ts::plainStep` refuses a step with `flatten` or `seated`, and `checkContainer` refuses a seat's `within` container with `flatten`.
- **After this plan,** one function rewrites a route's steps, and each seat's `within`, as the holder's builder takes them. Every route reader calls it. Then `plainStep` and `checkContainer` refuse only `mounted`.

**Authority:** the seat shapes in the glossary entries for `sub-factories.ts::flattenSeatsOf`, `tupleSeatOf` and `seatOf`, and the generated-builders spec's `portable-emit-unfit-slot` row, whose causes keep "a mounted step".

**Base:** master after the grammar rule library merges, so rust's `clause.import.wildcard` row is on it. The implementer is named then.

**Status:** Written 2026-12-02 by sittir-design. Not started.

**What is known (read-only census; master `ea2c15a81`, rule library `f3c3a07df`):**

| step | grammar | row | route (owner.slot, with the step's model fact) |
|---|---|---|---|
| flatten | typescript | `clause.catch`, `name` | `catch_clause.catch_clause_group[flatten] > catch_clause_group.parameter` |
| tuple | rust | `statement.match`, `arms` | `match_expression.body > match_block.match_block_arms[tuple] > match_block_arms.arms` |
| seated, expected flatten | rust (rule library) | `clause.import.wildcard`, `path` | `use_wildcard > use_wildcard_group > path`. The rule library stops fielding the group. Not checked: whether its fact is `flatten` (a config-shaped group with one slot) or `tuple` |
| flatten container | python | `expression.slice`: "a flattened container at expression" | a seat's `within`. Not traced |

- The facts are the model slot's `flattens` and `tuples` lists, which `stepsOf` reads into the step's `flatten` and `seated`. `seated` is set only when the step has no builder.
- **Out of this plan: mounted steps.** These are rust's 9 `…public.restricted.scope` rows (the `pub(in …)` chain), typescript's `statement.import`, `statement.export.all`, `statement.export.default` and `expression.yield.delegate`, and python's `expression.yield.delegate`. A mounted step is a different model fact, and it gets its own proposal.
- Go, java and csharp have no row of either class.

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/*/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-*/src/*`.
- **History and commits.** No stash, amend, rebase, revert or force-push. Never `--no-verify`. Commit by pathspec. Check in one call, then commit in a separate call.
- **Glossary, not comments.** No explanatory comments in `packages/{codegen,common,tools,types}/src`. A new declaration gets a glossary entry in the same PR, through `mcp__infigraph__doc_entry` (op, target, `path` = the worktree, `apply=true`).
- **Naming.** No spec, plan, PR or task numbers in code, comments or docs, and no new jargon. The words here are the code's: route, step, seat, container, holder, group, flatten, tuple, mounted.
- **Tooling.** Use `tsrs` for type-checks. grep inside a Bash command is blocked: use Infigraph `search` (`regex=true`).
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- **The PR.** No merge and no arming without the user's word. The body starts `Owner: <the implementer>`.

## Stop rules

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the step and the output, when any of these happens:
1. Task 1's census at the base differs from § What is known: a row added, gone, or with another route or fact.
2. A cleared row fails a later refusal in `slotValue`, `slotFunctionOf` or `wrapList` instead. Report the new message; it doesn't count as a drop.
3. Any other `portable-emit-unfit-slot` row appears or goes, in any grammar. That includes a preset that the rewrite lets build.
4. A tuple step whose group has more than one slot, or whose dropped step is not the route's last (a route into each item of the group's list). Or a tuple step whose `seated` shape is neither `spread` nor `elements`.
5. A flatten step whose next key collides with a key the holder already takes.
6. Python's `expression.slice` doesn't clear. A python row that stays is a stop, not a smaller drop.
7. Python's `within` around its flatten container matches neither reading in § The decided shapes.
8. A generated hunk outside § Expected generated diff, in any grammar.
9. A step's output differs from its Expected line.

## The decided shapes

**One function, one derivation.** It lives in `emit/build.ts`:
- `seatedSteps(steps)` returns the steps as the holder's builders take them;
- `seatedRoute(route)` returns the route with `seatedSteps` applied to its steps and the same rewrite applied to each seat's `within`.

The rewrite, for each step that carries `flatten` or `seated`:
- **flatten:** drop the step. The step after it becomes a key of the holder's own builder: the previous step's builder, or the arm's builder when the dropped step was first. The group binds its slots co-optionally, so the next step is optional when the dropped step was.
- **tuple (`seated`):** keep the step, and drop the one after it (the group's one slot). The kept step's key takes the group's argument list in the call shape `seated` names (`spread` or `elements`), and the kept step takes the dropped step's `many` and `kinds`.
- **A seat's `within` container with `flatten`:** drop it, so its holder's container takes its key. There are two readings of the flag, and Task 1 checks which one the python row has:
  - the flag marks the group container (no builder): the holder container before it takes its key;
  - the flag marks the holder container whose key holds the group: that container takes the group's slot key.

  Either way, the holder's builder ends up taking the group's key directly.

**The callers.** Every reader of a route reads it rewritten:
- `slotEntries` and `ownedEntries` map their routes through `seatedRoute` first. `slotEntries` groups routes by their first step's key before it calls `slotValue`, so the rewrite has to come before the grouping. `slotValue`, `slotFunction` and `checkSeat` then see rewritten routes.
- `formBuilt`'s preset loop calls `seatedSteps(preset.steps)` in place of `preset.steps.filter((step) => step.flatten !== true)`, the same rule for presets today, now in one place.
- `plainStep` becomes `step.mounted === undefined`, and `checkContainer` refuses only `mounted`.

**The emitted calls,** expected shapes:
- typescript `clause.catch`: `catchClause({ parameter: …, body: … })`, through `catchClause$seated`'s flat keys.
- rust `statement.match`: `matchExpression({ value: …, body: matchBlock({ matchBlockArms: [...arms] }) })`. The list goes into `matchBlock`'s config key through `wrapList`'s `config` branch.
- rust `clause.import.wildcard`, if its fact is flatten: `useWildcard({ path: … })`.

**Cost:** codegen only. A generated builder calls the holder directly, so where a call would go through a group's builder there is an object key or an array instead.

**API rows:** the portable builders gain a working slot.
- rust `statement.match`'s `arms` and `clause.import.wildcard`'s `path`;
- typescript `clause.catch`'s `name`;
- python `expression.slice`, at its `expression` seat.

The paths were left out of the generated build module before, so a build of them threw "is not generated". Not checked per path: that their portable types already declare these slots. A type that changes is an API row too, listed in the PR body.

## Expected generated diff

- `packages/{rust,typescript,python}/src/portable/build.ts` gain the four paths' functions, and the helpers and imports those use.
- `packages/{rust,typescript,python}/.sittir/grammar-diagnostics.json` lose the four rows.
- Nothing else, in any grammar.

## Expected ceilings (`packages/tools/diagnostic-ceilings.json`, `portable-emit-unfit-slot`)

- **rust 151:** −1 for `statement.match` and −1 for `clause.import.wildcard`, counted at whichever of this PR and the rule library merges second. That is below the 152/153 the user granted.
- **typescript 98 → 97.**
- **python 52 → 51,** only if the container case clears (stop 6).
- **go, java, csharp:** unchanged.
- `packages/tools/validation-report.json` is committed, as `validate` wrote it, in the same commit as the ceilings.

### Task 1: The census at the base

- [ ] **Step 1:** At the base, list every `portable-emit-unfit-slot` row whose message names "is not a plain slot" or "a flattened container", for rust, typescript, python, go, java and csharp.
  - Classify each step through `stepsOf`'s facts: the model slot's `mounts`, `flattens` and `tuples` (sittir-design's census script reads them through `loadInputs` and `resolveRoutes`: `/private/tmp/claude-501/-Users-pmouli-GitHub-nosync-refactory-lang-sittir/dbbb684a-b11f-4eff-a2e3-5901a471fa67/scratchpad/setter/unfit-steps.mts`, run as `TREE=<worktree> pnpm exec tsx <script> <grammars>`. Ask sittir-design for it if that path is gone).
  - **Expected:** § What is known. Rust's `clause.import.wildcard` is flatten or tuple; record which.
- [ ] **Step 2:** For the four rows, print the build table's route (each step's key, builder, `flatten`, `seated`, `many`, `optional`) and each seat's `at` and `within`.
  - **Expected:** the rewrite in § The decided shapes applies to each as written. Python's `within` matches one of the two readings (stop 7).

### Task 2: Tests first

- [ ] **Step 1: The rewrite,** in `packages/codegen/src/emitters/overlays/portable/emit/__tests__/`, over hand-built steps:
  - a flatten step is dropped, and the next step is optional when it was;
  - a tuple step keeps its key, drops the next step, and takes its `many` and `kinds`;
  - a mounted step is left as it is;
  - a seat's flatten container is dropped, and its key moves to the holder's container.

  **Expected:** red; the functions don't exist.
- [ ] **Step 2: The four paths,** in `packages/tools/src/__tests__/portable-generated-build.test.ts`, beside its corpus cases. Each builds from portable input through the generated module, renders, and parses back with the same kinds, in object and arena storage:
  - rust `fn f() { match x { A => 1, _ => 2 } }` (`statement.match`, `arms`);
  - rust `use a::b::*;` (`clause.import.wildcard`, `path` `a::b`);
  - typescript `try {} catch (e) {}` and `try {} catch (e: unknown) {}` (`clause.catch`, `name`);
  - python `a[1:2:3]` (`expression.slice`). Not checked: which of its slots sits under the flatten container. Task 1 Step 2 names it, and the case builds that slot.

  **Expected:** red. Each build throws "… is not generated".

### Task 3: The rewrite

- [ ] **Step 1:** `seatedSteps` and `seatedRoute`, and their callers (§ The decided shapes).
- [ ] **Step 2:** `plainStep` and `checkContainer` refuse only `mounted`.
- [ ] **Step 3:** Task 2 Step 1 passes.

### Task 4: Regen and gates

- [ ] **Step 1:** `pnpm run regen:all`, then `gen` for go, java and csharp.
  - **Expected:** § Expected generated diff, checked with python over `git diff --stat` and the rows of each `grammar-diagnostics.json`.
- [ ] **Step 2:** Task 2 Step 2 passes in both storages.
- [ ] **Step 3:** `pnpm exec tsx packages/cli/src/cli.ts validate counts --node-storage object`, then `--node-storage arena`, then `pnpm run validate:history`.
  - **Expected:** no pass count falls. The `portable-emit-unfit-slot` counts are § Expected ceilings.
  - Lower `diagnostic-ceilings.json`, and commit it with `validation-report.json`.
- [ ] **Step 4:** The full unit suite. Isolate a new failure with a WIP commit and a detached switch to the base, never a stash.
- [ ] **Step 5: Commit** by pathspec.

### Task 5: Glossary and PR

- [ ] **Step 1:** Glossary entries for `seatedSteps` and `seatedRoute`, and edits to `plainStep`'s and `checkContainer`'s if they have entries (`mcp__infigraph__missing_docs`, `stale_docs`).
- [ ] **Step 2:** A Codex adversarial review of the branch against its base.
- [ ] **Step 3:** Open the PR, `Owner: <the implementer>`, with:
  - the census and what each row became;
  - the ceilings;
  - the API rows;
  - every `Ruling:` from the ledger.
