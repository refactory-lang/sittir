# Portable Build Through a Seated Group or a Mount

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the portable build emitter builds a slot or a preset whose route steps through a group its holder seats, or through a mount, instead of leaving the path out as `portable-emit-unfit-slot`. Both are one rewrite, "the steps as the holders' builders take them", applied to two model facts.
- **A group with no builder of its own** that its holder seats is not a container. The holder's builder takes the group's content in its own call. That is what the low-level builders do already (`compiler/model/sub-factories.ts`):
  - **A flatten seat** (`flattenSeatsOf`): the group's keys go onto the holder's config, present as a whole or absent as a whole. Typescript's `catchClause$seated` is `K.catchClause$flatten$catchClauseGroup(F.buildCatchClause, F.buildCatchClauseGroup)`.
  - **A tuple seat** (`tupleSeatOf`): the holder's config takes the group's whole argument list under the slot key, as in `ir.structPattern.strict({ type, fields: [a, b] })`.
- **A mounted step is the holder's builder,** not a container under it. Its builder is a mount: it builds the holder itself, with the kind at the key seated in it, and takes its input as the mount's `call` says (the `PortableSlotStep` doc). A deeper mount on the same holder replaces it, and `mountBuilderOf` already composes a chain into one name (rust's `visibilityModifier.pub.scope.inPath`).
- **Today** the emitter refuses all three. `emit/build.ts::plainStep` refuses a step with `mounted`, `flatten` or `seated`, and `checkContainer` refuses a seat's `within` container with `mounted` or `flatten`.
- **After this plan,** one function rewrites a route's steps, and each seat's `within`, as the holders' builders take them. Every route reader calls it, and `plainStep` and `checkContainer` refuse nothing that function rewrites.

**Authority:**
- the seat shapes in the glossary entries for `sub-factories.ts::flattenSeatsOf`, `tupleSeatOf`, `seatOf` and `mountCallOf`;
- the `PortableSlotStep` and `PortableMount` docs in `packages/types/src/portable-build.ts`;
- the generated-builders spec's `portable-emit-unfit-slot` row.

**Base:** master after the grammar rule library merges. That puts rust's `clause.import.wildcard` row, and the preset guard that names a preset's mounted step, on the base. The implementer is named then.

**Status:** Written 2026-12-02 by sittir-design; the mounted case was folded in the same day. Amended 2026-12-05: rust's 24 kind presets through the `scope` mount chain join the mounted case. One case is built ahead of the tasks (2026-12-22): a seat's `within` container with a `child` mount, where the holder is the form's own builder and the route is the form's only one. Typescript's `declaration.ambient` has it, `body` seated through `ambientDeclaration.global` beside plain seats. `holderRoute` in `pinned/portable-build.ts` gives each plain seat the holder's builder as its outermost container and leaves the mounted seat the mount's, so the slot function returns the built holder and the form adds no call. It takes no steps yet, and a mount it doesn't take still refuses at `checkContainer`. The tasks are not started.

**What is known (read-only census; master `ea2c15a81`, rule library `f3c3a07df`; rechecked 2026-12-05 at rule library `e559e1920` with engine-api's preset guard, which added the presets row):**

| class | grammar | row | route (owner.slot, with the step's model fact) |
|---|---|---|---|
| flatten | typescript | `clause.catch`, `name` | `catch_clause.catch_clause_group[flatten] > catch_clause_group.parameter` |
| tuple | rust | `statement.match`, `arms` | `match_expression.body > match_block.match_block_arms[tuple] > match_block_arms.arms` |
| seated, expected flatten | rust (rule library) | `clause.import.wildcard`, `path` | `use_wildcard > use_wildcard_group > path`. The rule library stops fielding the group. Not checked: whether its fact is `flatten` (a config-shaped group with one slot) or `tuple` |
| flatten container | python | `expression.slice`: "a flattened container at expression" | a seat's `within`. Not traced |
| mounted, `child` ×3 nested | rust | 9 rows, `scope`: `declaration.constant`, `declaration.member.enum_member` (plain, `.struct`, `.tuple`), `declaration.module`, `declaration.variable`, `statement.import.package` and `statement.import`, each `.public.restricted`; and `modifier.visibility.public.restricted` | `… > visibility_modifier.content[pub] > visibility_modifier_pub.visibility_modifier_pub_scope[scope] > visibility_modifier_pub_scope.content[inPath] > visibility_modifier_pub_scope_in_path.path` |
| mounted preset, `child` ×2 nested | rust | 24 rows, each one kind preset: `.private` (`self`, 482), `.public.internal` (`crate`, 130) and `.public.parent` (`super`, 129), on `modifier.visibility` and on the 7 declaration and statement paths of the row above, all but `declaration.member.enum_member.struct` | `… > visibility_modifier.content[pub] > visibility_modifier_pub.visibility_modifier_pub_scope[scope] > visibility_modifier_pub_scope.content`, the preset. `modifier.visibility.*` starts at `visibility_modifier_pub_scope[scope]` (i = 0) |
| mounted, `child` | typescript | `expression.yield.delegate`, `expression` | `yield_expression.expression[delegate] > yield_expression_delegate.expression` |
| mounted, `child` | python | `expression.yield.delegate`, `expression` | `yield.content[fromClause] > yield_from_clause.expression` |
| mounted, `merge` | typescript | `statement.import`, `source` | `import_statement.from_clause[clauseFrom] > import_statement_clause_from.source` |
| mounted, `merge` | typescript | `statement.export.all`, `source` | `export_statement_default_from.content[clauseFrom]` or `[nsFrom] > …_from.source` |
| mounted, `keyed` | typescript | `statement.export.default`, `declaration` | `export_statement_default_declaration.content[defaultKw] > export_statement_default_declaration_default_kw.content` |

- The facts are the model slot's `flattens`, `tuples` and `mounts`, which `stepsOf` reads into the step's `flatten`, `seated` and `mounted`. `flatten` and `seated` are set only when the step has no builder.
- No census mount has an `outer`.
- **The 24 presets** share the `scope` rows' mount chain and stop one step short of the `inPath` mount. Each fills `visibility_modifier_pub_scope.content` with its keyword's kind id, with a builder at every holder step. Each refuses with "a preset at … passes the step at visibilityModifierPubScope, which is mounted, not a plain slot". The interpreter builds all 24 in both storages.
- **Near the presets, not this plan's** (stop 3 covers them):
  - `declaration.member.enum_member.struct`'s presets refuse earlier, at "a container at fieldDeclaration with no builder of its own". Its `.public.restricted` row is one of the 9 above.
  - The 7 `….public` rows (`pub` alone) refuse with "a preset at visibilityModifier.content that is not one keyword or text", before the preset loop reads a step.
- Go, java and csharp have no row of these classes.
- **Ten typescript rows came after this census** (found 2026-12-22 on master, not traced). Task 1 classifies them, and the row counts and ceilings below don't include them:
  - "parameters's step at formalParametersElementsReceiverGroup is seated": `declaration.function`, `declaration.function.signature`, `declaration.member.signature.call`, `expression.function`, `type.function` and `type.function.constructor`;
  - "extends's step at content is mounted": `declaration.type.class` and `expression.class`;
  - "default's step at content is mounted": `clause.import.names`;
  - "exportClause's step at content is mounted": `statement.export`.

  `packages/typescript/tests/ambient-declaration-portable.test.ts` holds `declare function f(): void;` and `declare class C {}` as expected failures of the generated build, which clear with their rows.

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/*/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-*/src/*`.
- **History and commits.** No stash, amend, rebase, revert or force-push. Never `--no-verify`. Commit by pathspec. Check in one call, then commit in a separate call.
- **Glossary, not comments.** No explanatory comments in `packages/{codegen,common,tools,types}/src`. A new declaration gets a glossary entry in the same PR, through `mcp__infigraph__doc_entry` (op, target, `path` = the worktree, `apply=true`).
- **Naming.** No spec, plan, PR or task numbers in code, comments or docs, and no new jargon. The words here are the code's: route, step, seat, container, holder, group, flatten, tuple, mount, mounted, call.
- **Tooling.** Use `tsrs` for type-checks. grep inside a Bash command is blocked: use Infigraph `search` (`regex=true`).
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- **The PR.** No merge and no arming without the user's word. The body starts `Owner: <the implementer>`.

## Stop rules

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the step and the output, when any of these happens:
1. Task 1's census at the base differs from § What is known: a row added, gone, or with another route, fact or mount call.
2. A cleared row fails a later refusal in `slotValue`, `slotFunctionOf`, `wrapList` or `formBuilt` instead. Report the new message; it doesn't count as a drop.
3. Any other `portable-emit-unfit-slot` row appears or goes, in any grammar. That includes a preset outside the census that the rewrite lets build.
4. A tuple step whose group has more than one slot, or whose dropped step is not the route's last (a route into each item of the group's list). Or a tuple step whose `seated` shape is neither `spread` nor `elements`.
5. A flatten step whose next key collides with a key the holder already takes.
6. A python row stays: `expression.slice` or `expression.yield.delegate`. A python row that stays is a stop, not a smaller drop.
7. Python's `within` around its flatten container matches neither reading in § The decided shapes.
8. A mount with an `outer`, or a `keyedArgs` mount whose `seats` is neither `spread` nor `elements`.
9. One `formBuilt` call whose routes go through two different mounts of one holder, or a `child` mount whose holder has another routed slot.
10. A generated hunk outside § Expected generated diff, in any grammar.
11. A step's output differs from its Expected line.

## The decided shapes

**One function, one derivation.** It lives in `emit/build.ts`:
- `holderSteps(steps)` returns the steps as the holders' builders take them;
- `holderRoute(route)` returns the route with `holderSteps` applied to its steps and the same rewrite applied to each seat's `within`.

**The seated rewrite,** for each step that carries `flatten` or `seated`:
- **flatten:** drop the step. The step after it becomes a key of the holder's own builder: the previous step's builder, or the arm's builder when the dropped step was first. The group binds its slots co-optionally, so the next step is optional when the dropped step was.
- **tuple (`seated`):** keep the step, and drop the one after it (the group's one slot). The kept step's key takes the group's argument list in the call shape `seated` names (`spread` or `elements`), and the kept step takes the dropped step's `many` and `kinds`.
- **A seat's `within` container with `flatten`:** drop it, so its holder's container takes its key. There are two readings of the flag, and Task 1 checks which one the python row has:
  - the flag marks the group container (no builder): the holder container before it takes its key;
  - the flag marks the holder container whose key holds the group: that container takes the group's slot key.

  Either way, the holder's builder ends up taking the group's key directly.

**The mounted rewrite,** for a run of consecutive mounted steps i..j whose first step's owner is the holder H:
- **The run becomes one call to step j's builder,** the composed mount. That call replaces the builder that builds H: step i−1's builder, or, when i = 0, the arm's builder.
- **What follows the run goes into the mount's input,** as its `call` says:
  - **`child`:** the mount takes the child's input. Steps i..j are dropped, and step j+1's key is a key of the mount's config. The holder has no other slot: `mountCallOf` gives `child` only when the residual is empty.
  - **`merge`:** the holder's config with the child's keys merged in. Steps i..j are dropped, and step j+1's key goes on the mount's config beside the holder's own keys.
  - **`keyed`:** the holder's config with the child's config under `mounted.key`. Steps i..j−1 are dropped. Step j is kept with key `mounted.key` and no builder, since its config fills the key as is.
  - **`keyedArgs`:** the same as `keyed`, with the child's argument list in the shape `seats` names.
  - `holder` and `none` don't arise: neither leaves a route a slot below the mount.
- **A seat's `within` container with `mounted`** follows the same rule as a mounted step. The census has none. The one case found since is in § Status; any other is checked in Task 1 Step 2.
- **A preset's steps** are rewritten as a route's are. For a `child` run, the preset's last key, holding the keyword's kind id, becomes a key of the mount's config. The holders above the run wrap the mount's call as they wrap a text leaf today.
- **At i = 0** the mount replaces the builder `formBuilt` builds that form with. `armBody` passes `formBuilt` the builder per form (`arm.owners`), so the mount is decided per `formBuilt` call, from the routes and presets it is given (stop 9).
- `armBody`'s refusal of a mounted arm whose call isn't `child` stays. It is about the arm itself being mounted into its holder, not about a route through a mount.

**The callers.** Every reader of a route reads it rewritten:
- `slotEntries` and `ownedEntries` map their routes through `holderRoute` first. `slotEntries` groups routes by their first step's key before it calls `slotValue`, so the rewrite has to come before the grouping. `slotValue`, `slotFunction` and `checkSeat` then see rewritten routes.
- `formBuilt` takes its builder from the rewritten routes and presets (the mounted case at i = 0).
- `formBuilt`'s preset loop calls `holderSteps(preset.steps)` in place of `preset.steps.filter((step) => step.flatten !== true)`, the same rule for presets today, now in one place. Its refusal of a step that is not a plain slot then meets no mounted step.
- After Task 4, `plainStep` and `checkContainer` refuse no fact the rewrite handles. A route still carrying `mounted`, `flatten` or `seated` after `holderRoute` is a codegen error, not an unfit row.

**The emitted calls,** expected shapes. Task 1 Step 2 confirms each.
- typescript `clause.catch`: `catchClause({ parameter: …, body: … })`, through `catchClause$seated`'s flat keys.
- rust `statement.match`: `matchExpression({ value: …, body: matchBlock({ matchBlockArms: [...arms] }) })`. The list goes into `matchBlock`'s config key through `wrapList`'s `config` branch.
- rust `clause.import.wildcard`, if its fact is flatten: `useWildcard({ path: … })`.
- rust `pub(in a::b)`: `visibilityModifier.pub.scope.inPath({ path: … })`, at the holder's `visibilityModifier` key.
- rust `pub(crate)`: `visibilityModifier.pub.scope({ content: 130 })`, and `super` (129) and `self` (482) the same way. It sits at the holder's `visibilityModifier` key, and is the form's builder for `modifier.visibility.*`.
- typescript `yield* h()`: `yieldExpression.delegate({ expression: … })`.
- typescript `import x from "m"`: `importStatement.clauseFrom({ …, source: … })`.
- typescript `export default function f() {}`: `exportStatementDefaultDeclaration.defaultKw({ …, content: { … } })`.

**Cost:** codegen only. A generated builder calls the holder, or its mount, directly. Where a call would go through a group's builder there is an object key or an array instead.

**API rows:** 18 portable builder slots and 24 preset paths gain a working path. Each path was left out of the generated build module before, so a build of it threw "is not generated". Every slot is declared in the vocabulary already (checked at master, and for `clause.import.wildcard` at the rule library), so no type changes. A preset path has no slot to declare.

| grammar | path | slot | class | declared |
|---|---|---|---|---|
| rust | `statement.match` | `arms` | tuple | yes |
| rust | `clause.import.wildcard` | `path` | seated | on the rule library (master declares `useWildcardGroup`) |
| rust | the 9 `….public.restricted` paths above | `scope` | mounted | yes, each |
| rust | the 24 `….private`, `….public.internal` and `….public.parent` paths above | none: a kind preset | mounted preset | no slot |
| typescript | `clause.catch` | `name` | flatten | yes, optional |
| typescript | `expression.yield.delegate` | `expression` | mounted | yes |
| typescript | `statement.import` | `source` | mounted | yes, optional |
| typescript | `statement.export.all` | `source` | mounted | yes, optional |
| typescript | `statement.export.default` | `declaration` | mounted | yes, optional |
| python | `expression.slice` | the slot under the flatten container (`start`, `step` or `stop`; Task 1 Step 2 names it) | flatten container | yes, all three |
| python | `expression.yield.delegate` | `expression` | mounted | yes |

A type that changes after all is an API row too, and goes in the PR body.

## Expected generated diff

- `packages/{rust,typescript,python}/src/portable/build.ts` gain the 42 rows' paths' functions (18 slots, 24 presets), and the helpers and imports those use.
- `packages/{rust,typescript,python}/.sittir/grammar-diagnostics.json` lose the 42 rows.
- Nothing else, in any grammar.

## Expected ceilings (`packages/tools/diagnostic-ceilings.json`, `portable-emit-unfit-slot`)

Each count falls by exactly the rows this plan clears, from its count at the base, which Task 1 Step 1 takes. The base's counts move while the rule library is open, so each line gives the delta and the count at rule library `e559e1920`.
- **rust −35:** −2 from the seated case (`statement.match`, `clause.import.wildcard`), −9 from the mounted slots and −24 from the mounted presets. 133 → 98 at `e559e1920`.
- **typescript −5:** −1 seated, −4 mounted. 75 → 70 at `e559e1920`.
- **python −2:** −1 seated, −1 mounted. 46 → 44 at `e559e1920`. Each python row that stays is stop 6.
- **go, java, csharp:** unchanged.
- **`portable-generated-build.test.ts`'s `UNGENERATED_CEILINGS`:** each grammar's is set to Task 1 Step 3's target, and none rises. At `e559e1920` they are rust 599, typescript 542 and python 346. Rust's includes the 12 `clause.import.wildcard` structures from the corpus entry "Use declarations", which the user's raise for the rule library let through. The seated case generates them, and the other rows' paths may generate more. Task 1 Step 3 counts the exact targets, and Task 5 sets the ceilings to them.
- `packages/tools/validation-report.json` is committed, as `validate` wrote it, in the same commit as the ceilings.

### Task 1: The census at the base

- [ ] **Step 1:** At the base, take each grammar's `portable-emit-unfit-slot` count, and list every row whose message names "not a plain slot" (a route's step or a preset's), "a flattened container" or "a mounted container", for rust, typescript, python, go, java and csharp.
  - Classify each step through `stepsOf`'s facts: the model slot's `mounts` (with the mount and its call), `flattens` and `tuples`.
  - sittir-design's census scripts read them through `loadInputs` and `resolveRoutes`: `/private/tmp/claude-501/-Users-pmouli-GitHub-nosync-refactory-lang-sittir/dbbb684a-b11f-4eff-a2e3-5901a471fa67/scratchpad/setter/unfit-steps.mts` and `mount-steps.mts` (the same, printing each mount). Run them as `TREE=<worktree> pnpm exec tsx <script> <grammars>`. Ask sittir-design for them if that path is gone.
  - **Expected:** § What is known. Record whether rust's `clause.import.wildcard` is flatten or tuple.
- [ ] **Step 2:** For the 42 rows, print the build table's route or preset (each step's key, builder, `flatten`, `seated`, `mounted`, `many`, `optional`), each seat's `at` and `within`, and each preset's kind.
  - **Expected:** the rewrites in § The decided shapes apply to each as written.
  - Python's `within` matches one of the two readings (stop 7).
  - No mount has an `outer` (stop 8).
  - The emitted-call shapes in § The decided shapes hold. A shape that differs is recorded, with the reason, as a `Ruling:`.
- [ ] **Step 3: The ungenerated targets.** At the base, run `portable-generated-build.test.ts` and list each grammar's ungenerated structures by `$path`, as its `NOT_GENERATED` match names them.
  - A grammar's target is its count minus the structures whose path one of the 42 rows makes generated.
  - **Expected:** each grammar counts its `UNGENERATED_CEILINGS` at the base, and rust's count includes 12 `clause.import.wildcard` structures. Not checked at `e559e1920`: the wildcard count.
  - A count other than its ceiling, or a wildcard count other than 12, is stop 11.

### Task 2: The seated case, tests first

- [ ] **Step 1: The rewrite,** in `packages/codegen/src/emitters/overlays/portable/emit/__tests__/`, over hand-built steps:
  - a flatten step is dropped, and the next step is optional when it was;
  - a tuple step keeps its key, drops the next step, and takes its `many` and `kinds`;
  - a mounted step is left as it is (Task 4 changes this case);
  - a seat's flatten container is dropped, and its key moves to the holder's container.

  **Expected:** red; the functions don't exist.
- [ ] **Step 2: The four paths,** in `packages/tools/src/__tests__/portable-generated-build.test.ts`, beside its corpus cases. Each builds from portable input through the generated module, renders, and parses back with the same kinds, in object and arena storage:
  - rust `fn f() { match x { A => 1, _ => 2 } }` (`statement.match`, `arms`);
  - rust `use a::b::*;` (`clause.import.wildcard`, `path` `a::b`);
  - typescript `try {} catch (e) {}` and `try {} catch (e: unknown) {}` (`clause.catch`, `name`);
  - python `a[1:2:3]` (`expression.slice`, the slot Task 1 Step 2 names).

  **Expected:** red. Each build throws "… is not generated".

### Task 3: The seated rewrite

- [ ] **Step 1:** `holderSteps` and `holderRoute` with the seated rewrite, and their callers (§ The decided shapes).
- [ ] **Step 2:** `plainStep` and `checkContainer` no longer refuse `flatten` or `seated`.
- [ ] **Step 3:** Task 2 Step 1 passes.

### Task 4: The mounted case

- [ ] **Step 1: Tests first.**
  - **The rewrite,** beside Task 2 Step 1's tests, over hand-built steps. For each call:
    - `child` drops the run and puts the next key on the mount;
    - `merge` does the same, beside the holder's keys;
    - `keyed` keeps step j at `mounted.key` with no builder;
    - `keyedArgs` does the same in the `seats` shape;
    - a nested run of `child` mounts collapses to the last one's builder;
    - a run at i = 0 gives the form its builder;
    - a preset through a `child` run puts its last key, with its kind id, on the mount's config, below a holder and at i = 0.

    Task 2 Step 1's "a mounted step is left as it is" case becomes the `child` case.
  - **The presets through a mount,** engine-api's red cases, in `portable-generated-build.test.ts`'s describe "a fixed-text arm builds as its kind id". `bothBuilds` renders the interpreter's build and the generated root's build of one structure. Each is red today with "functionAt(...) is not a function":

    ```ts
    it.each([
    	[{ $path: 'modifier.visibility.public.internal' }, 'pub(crate)'],
    	[{ $path: 'modifier.visibility.public.parent' }, 'pub(super)'],
    	[{ $path: 'modifier.visibility.private' }, 'pub(self)'],
    	[{ $path: 'declaration.module.private', name: 'm' }, 'pub(self) mod m;'],
    	[{ $path: 'declaration.module.public.internal', name: 'm' }, 'pub(crate) mod m;']
    ] as const)('rust: %j presets its keyword below its holders, and builds in both builds', async (structure, rendered) => {
    	expect(await bothBuilds('rust', structure)).toEqual([rendered, rendered]);
    });
    ```

    The cases cover the preset at i = 0 (`modifier.visibility.*`) and below a holder (`declaration.module.*`), for each of the three keywords. The other 19 presets clear through the same rewrite, and Task 5's row counts check them.
  - **The slot paths,** beside Task 2 Step 2's, built, rendered and parsed back with the same kinds, in object and arena storage:
    - rust, one source per `.public.restricted` path (`scope`), each with `pub(in a::b)`:
      - `pub(in a::b) const C: u8 = 1;` (`declaration.constant`);
      - `pub(in a::b) mod m {}` (`declaration.module`);
      - `pub(in a::b) static S: u8 = 1;` (`declaration.variable`);
      - `pub(in a::b) use c;` (`statement.import`);
      - `pub(in a::b) extern crate c;` (`statement.import.package`);
      - `enum E { pub(in a::b) V, pub(in a::b) W { x: u8 }, pub(in a::b) X(u8) }` (`declaration.member.enum_member`, `.struct`, `.tuple`);
      - the modifier alone, as `modifier.visibility.public.restricted`.

      Not checked: which declaration each source reads as. Task 1 Step 2 maps each path to its source, and a path no source reaches is named in the PR body;
    - typescript `import x from "m";` (`statement.import`, `source`);
    - typescript `export * from "m";` (`statement.export.all`, `source`);
    - typescript `export default function f() {}` (`statement.export.default`, `declaration`);
    - typescript `function* g() { yield* h(); }` (`expression.yield.delegate`, `expression`);
    - python `def g():\n    yield from h()\n` (`expression.yield.delegate`, `expression`).

  **Expected:** both red.
- [ ] **Step 2:** The mounted rewrite in `holderSteps` and `holderRoute`, and `formBuilt` taking its builder from the rewritten routes (§ The decided shapes).
- [ ] **Step 3:** `plainStep` and `checkContainer` no longer refuse `mounted`.
- [ ] **Step 4:** Step 1's rewrite tests pass, and so do Task 2 Step 1's.

### Task 5: Regen and gates

- [ ] **Step 1:** `pnpm run regen:all`, then `gen` for go, java and csharp.
  - **Expected:** § Expected generated diff. Check it with python over `git diff --stat` and the rows of each `grammar-diagnostics.json`.
- [ ] **Step 2:** Task 2 Step 2's and Task 4 Step 1's slot path tests pass in both storages, and Task 4 Step 1's preset cases pass in both builds.
- [ ] **Step 3:** `pnpm exec tsx packages/cli/src/cli.ts validate counts --node-storage object`, then `--node-storage arena`, then `pnpm run validate:history`.
  - **Expected:** no pass count falls. The `portable-emit-unfit-slot` counts are § Expected ceilings.
  - Lower `diagnostic-ceilings.json`, and commit it with `validation-report.json`.
  - Set `UNGENERATED_CEILINGS` to Task 1 Step 3's targets, and check that the test passes at them. A count above its target is stop 11.
- [ ] **Step 4:** The full unit suite. Isolate a new failure with a WIP commit and a detached switch to the base, never a stash.
- [ ] **Step 5: Commit** by pathspec.

### Task 6: Glossary and PR

- [ ] **Step 1:** Glossary entries for `holderSteps` and `holderRoute`, and edits to `plainStep`'s, `checkContainer`'s and `formBuilt`'s if they have entries (`mcp__infigraph__missing_docs`, `stale_docs`).
- [ ] **Step 2:** A Codex adversarial review of the branch against its base.
- [ ] **Step 3:** Open the PR, `Owner: <the implementer>`, with:
  - the census and what each row became;
  - the ceilings;
  - the API rows, with the declared column;
  - every `Ruling:` from the ledger.
