# Arm Shapes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A node's type knows its arm.
- A kind whose choice holds arms with different slots types its node as a union over its arms, and `$has` narrows it to an arm.
- A setter whose crossing would leave a slot the new arm needs unset, or keep a value the new arm doesn't admit, is absent from the type of the arm it would cross from. Moving the node to such an arm is a build.

**Spec:** the group-seating spec (`docs/superpowers/specs/2026-09-08-group-seating-design.md`), the paragraph "A node's type knows its arm" and its four bullets (master `52913c726`):
- what `$has` narrows;
- what counts as set;
- what a new arm admits;
- one source.

brainstorm owns the spec text. If this plan and the spec disagree, stop and ask.

**Base:** master after the grammar rule library merges. It adds go, java and csharp, which hold most of the affected kinds. The implementer is named by brainstorm after that merge. If the alias identity change is also on the base, read an alias kind's shape through its storage, as that spec says; a census difference it causes is Stop rule 1.

**Status:** Written 2026-12-02 by sittir-design. Not started.

**Architecture:**
- **One source.** Codegen computes each kind's per-arm fact once, from `exclusiveArmsOf` and the new `armSettersOf`, and emits it as one hint, `$arms`, on the kind's slot hints. Three readers take it:
  - the builder's rows (`ArmRows`);
  - the node's arm shapes (`ArmShapesOf`, new, beside `FlatShapesOf` and `BranchShapesOf`);
  - `$clears`, which the types now derive from `$arms`.

  This is a DRY gain: today the arm pairs are emitted inline in every `BuildArgs`, and `$clears` separately by `armClearsOfNode`, which goes.
- **The model.** Each arm's slot carries the arm's own values (`SlotArms.held[].values`), stamped where `stampArms` stamps `held`. That is what lets codegen decide admission by kind.
- **Run time.** `$has` stays `hasSlot`: one read of the node's own getter on both storages, with no discriminant and no native change. The only run-time change is that kinds with arms gain the `$has` member. Setter code and `'runtime'`'s refusals are unchanged.

```mermaid
flowchart LR
  A[stampArms: held + per-arm values] --> B[exclusiveArmsOf]
  B --> C[armSettersOf]
  B --> H
  C --> H["$arms hint (types.ts)"]
  H --> R[ArmRows: BuildArgs]
  H --> S[ArmShapesOf: Bound / Parsed]
  H --> L[ClearedBy: $clears]
  B --> W[hasShapes: $has member]
```

**Tech Stack:** TypeScript (ESM, `.ts` imports), `tsrs`, vitest with `.test-d.ts` type tests, the codegen emitters, `pnpm run regen:all`, `sittir validate`.

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/*/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-*/src/*`. Change the emitter, then run `pnpm run regen:all`.
- **History and commits.** No stash, amend, rebase, revert or force-push. Never `--no-verify`. Commit by pathspec, and check in one call, then commit in a separate call.
- **Glossary, not comments.** No explanatory comments in `packages/{codegen,common,tools,types}/src`. Each new exported declaration gets a glossary entry in the same PR, through `mcp__infigraph__doc_entry` (op, target, `path` = the worktree, `apply=true`).
- **The public API carries JSDoc.** `ArmShapesOf` and `$has`'s arm form are reachable through the engine, so they carry JSDoc in source, as `BranchHas` does.
- **Naming.** No spec, plan, PR or task numbers in code, comments or docs, and no new jargon. The words here are the spec's: arm, shape, slot, needed, crossing, narrow.
- **Tooling.** Use `tsrs` for type-checks. grep inside a Bash command is blocked: use Infigraph `search` (`regex=true`).
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- **The PR.** No merge and no arming without the user's word. The body starts `Owner: <the implementer>`.

## Stop rules

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the step and the output, when any of these happens:

1. Step 1's census at the merged head differs from § The census below: a kind added or gone, a dropped setter added or gone, or an arm union added or gone. Report the difference; don't adjust the plan's tables yourself.
2. The `$has` type test (Task 3 Step 1) shows that a generic `this is` predicate doesn't narrow, both sides, in `tsrs`.
3. The generated diff has a hunk outside § Expected generated diff.
4. A test fails that isn't on a task's list.
5. A setter census row the tool prints (Task 1) changes between the stamp and the end of the PR without a cause in this plan.
6. A kind seats a flattened group beside arms, or a validation row moves.

## The decided shapes

### The model: each arm's own values

`packages/codegen/src/compiler/model/node-map.ts`:

```ts
export interface SlotArms {
	readonly choice: RuleId;
	readonly held: readonly { readonly arm: number; readonly required: boolean; readonly values: readonly NodeOrTerminal[] }[];
}
```

Keep whatever other fields the rule library adds to `SlotArms` (such as `armCount`). In `compiler/collect-slots.ts`:
- `stampArms` writes `values: slot.values` beside `required`;
- `mergeArmsHeld` keeps each arm's entry with its own `values`. The merged slot's `values` stay the union, as today.

### `armSettersOf`: what each arm offers

In `packages/codegen/src/emitters/factories.ts`, beside `armCrossingClears`:

```ts
export interface ArmSetters {
	readonly offered: ReadonlyMap<string, readonly number[]>;
	readonly clears: ReadonlyMap<string, readonly number[]>;
}

export function armSettersOf(node: FieldCarryingNode, slots: readonly AssembledNonterminal[], nodeMap: NodeMap): readonly ArmSetters[] | undefined
```

**`offered`** is computed for each arm `A` (an index into `exclusiveArmsOf(...).arms`) and each slot `s` in `found.keys`:
- **`A` holds `s`:** offered, result `[A]`.
- **Otherwise:** let `targets` be the arms `T` that hold `s` and satisfy both:
  - **set:** every slot `T` needs, other than `s`, is one `A` needs;
  - **admitted:** for every slot `k` that both `A` and `T` hold, and that isn't `s`, the concrete kinds of `A`'s own values for `k` are a subset of `T`'s.
    - Kinds come from `slotKindNames` over the `held` entry's `values`, each closed by `concreteKindsOf(kind, nodeMap)`.
    - A literal value compares by its text.

  When `targets` is non-empty, `s` is offered with result `targets`. Otherwise it is absent from `A`.

**`clears`** holds, for each slot `A` holds, the arms a clearing leaves the node on:
- `[A]` when `A` holds the slot optionally;
- for a slot `A` needs, the choice's empty arm when it has one, and nothing otherwise (11-23's rule).

**The narrowing names** of a kind are the slots `s` such that some arm, but not every arm, holds `s`, and every arm holding `s` needs it.

### The `$arms` hint

`emitters/types.ts`, where the hints are written (today's `$branch` and `$clears` lines). The `$clears` line goes. For go `field_declaration`:

```ts
    readonly $arms: ArmsHint<
      [
        ArmHint<'names' | 'type', 'names' | 'type', { readonly names: 0; readonly type: 0; readonly fieldDeclarationArm: 1 }, {}>,
        ArmHint<'fieldDeclarationArm', 'fieldDeclarationArm', { readonly fieldDeclarationArm: 1 }, {}>
      ],
      { readonly names: 0; readonly type: 0; readonly fieldDeclarationArm: 1 }
    >;
```

The `ArmHint` parameters are: keys, needed, the offered setters with their result arms, and the clearings with their result arms. The second `ArmsHint` parameter maps each narrowing name to the arms holding it.

### `@sittir/types`

**In `packages/types/src/node-surface.ts`:**
- `ArmHint`, `ArmsHint`, `ArmsOf<Self>` (read from `HintsOf<Self>['$arms']`, `never` when absent);
- `ArmMembers`, `ArmHas` and `ArmShapesOf`, built as `BranchMembers`, `BranchHas` and `BranchShapesOf` are;
- `'$arms'` joins the `Remap` list of `SlotHintsOf`, in place of `'$clears'`.

```ts
export type ArmShapesOf<Surface, N, ByChild> = [ArmsOf<N>] extends [never]
	? {}
	: ArmHas<Surface, N, ArmsOf<N>, ByChild> & ArmUnion<Surface, N, ArmsOf<N>, ByChild, ArmIndexOf<ArmsOf<N>>>;
```

**`ArmMembers<…, I>`:**
- **Getters:** each name some arm holds is a getter.
  - When arm `I` needs it, it reads `NonNullable` of today's type.
  - When `I` holds it optionally, it reads today's type.
  - When `I` doesn't hold it, it reads `() => undefined`.
- **`$with`:** only the slots in `I`'s offered map.
  - Each takes today's input (`AdmitsOne<Admit<SlotInput<…>>>`) and returns the union of its result arms' nodes.
  - A slot in `I`'s clears map also has a nullary call returning its clearing's result arms.
- **Arm nodes:** as `BranchNode` does, `Edited<Surface> & ArmHas<…> & ArmMembers<…, I>`.

**`ArmHas`:**

```ts
type ArmHas<Surface, N, As extends ArmsHint, ByChild> = {
	$has<P extends keyof NarrowingOf<As> & string>(name: P): this is ArmUnion<Surface, N, As, ByChild, NarrowingOf<As>[P]>;
	$has(name: Exclude<ArmNameOf<As>, keyof NarrowingOf<As>>): boolean;
};
```

**`ClearedBy<Self, K>`:** the names some arm holds, minus the keys of every arm holding `K`. It is read from `ArmsOf<Self>`, so `WithSlot`'s cleared getters keep their meaning with no `$clears` hint.

**In `packages/types/src/index.ts`:** `ArmRows<Row, As extends ArmsHint>` reads each arm's `[keys, needed]` from the hint in place of its `All` and `Arms` parameters. `ArmRow` is unchanged.

### Emission

- **`emitNodeSurfaceInterfaces`** takes `'ArmShapesOf'` as a third `shapesOf` value, chosen when `exclusiveArmsOfNode(node) !== undefined`. The factories already throw when a kind has an optional branch beside arms. Whether any kind seats a flattened group beside arms is not checked; if one does, it is Stop rule 6.
- **`factories.ts`:** `BuildArgs`/`LooseArgs` write `ArmRows<${rows}, ArmsOf<T.${node.typeName}>>` in place of the inline pairs (`armPairs` goes).
- **`hasShapes`** (`factories.ts`) is also true when `exclusiveArmsOfNode(node) !== undefined`, so `wrap.ts`, `objects.ts` and `node-members.ts` emit `$has: hasSlot` on those kinds.
- **Deleted:** `armClearsOfNode`. On master its only reader is `emitters/types.ts::emitSlotHints`, the `$clears` line (Infigraph `find_all_references`); recheck at the base. The setters' run-time clearing keeps reading `armCrossingClears`.

## The census

From `exclusiveArmsOfNode` plus the set rule:
- master `c02a75297` for rust, typescript, python, regex and scm;
- `wt-rule-library` at `dd499e3a7` (the rule library's branch) for go, java and csharp.

The admission rule isn't in it, since the model lacks per-arm values until Task 1. Task 1's tool reruns all of it at the merged head (Stop rule 1).

C#'s `interpolated_string_expression` rows follow the rule library's tooling item 22 (the user, 2026-12-07), which came after `dd499e3a7`. The regular and verbatim arms write their quotes as fixed `"` text and hold no quote slot. So both quote setters are absent from those two arms, `interpolationRawStart` needs both quotes outright, and both quotes narrow to the raw arm. That is design's reading of the set rule, not run; Task 1's census checks it.

**Kinds whose node type becomes per-arm (20):**

| grammar | kinds |
|---|---|
| rust (master) | `attribute_input` |
| go | `field_declaration`, `slice_expression` |
| java | `cast_expression`, `_unqualified_object_creation_expression`, `method_declaration`, `object_creation_expression_arm` |
| csharp | `operator_declaration`, `conversion_operator_declaration`, `constructor_declaration`, `destructor_declaration`, `method_declaration`, `event_declaration`, `accessor_declaration`, `indexer_declaration`, `yield_statement`, `local_function_statement`, `recursive_pattern`, `interpolated_string_expression`, `subpattern_arm` |
| typescript, python, regex, scm | none |

**Setters absent from an arm (17; the set rule):**

| grammar | kind | arm | absent | needs |
|---|---|---|---|---|
| go | `field_declaration` | embedded `*T` | `names` | `type` |
| go | `field_declaration` | embedded `*T` | `type` | `names` |
| go | `slice_expression` | `a[i:j]` | `capacity` | `end`, held optionally (the set rule) |
| java | `cast_expression` | `(T) x` (`castExpressionArm`) | `types` | `value` |
| java | `cast_expression` | `(T) x` | `value` | `types` |
| csharp | `interpolated_string_expression` | regular | `interpolatedVerbatimStringContents` | `interpolationVerbatimStart` |
| csharp | `interpolated_string_expression` | regular | `interpolatedRawStringContents` | the raw start and both quotes |
| csharp | `interpolated_string_expression` | regular | `interpolationRawStart` | both quotes |
| csharp | `interpolated_string_expression` | regular | `interpolationStartQuote` | the raw start and the end quote |
| csharp | `interpolated_string_expression` | regular | `interpolationEndQuote` | the raw start and the start quote |
| csharp | `interpolated_string_expression` | verbatim | `interpolatedStringContents` | `interpolationRegularStart` |
| csharp | `interpolated_string_expression` | verbatim | `interpolatedRawStringContents` | the raw start and both quotes |
| csharp | `interpolated_string_expression` | verbatim | `interpolationRawStart` | both quotes |
| csharp | `interpolated_string_expression` | verbatim | `interpolationStartQuote` | the raw start and the end quote |
| csharp | `interpolated_string_expression` | verbatim | `interpolationEndQuote` | the raw start and the start quote |
| csharp | `interpolated_string_expression` | raw | `interpolatedStringContents` | `interpolationRegularStart` |
| csharp | `interpolated_string_expression` | raw | `interpolatedVerbatimStringContents` | `interpolationVerbatimStart` |

- **Admission drops** come once the per-arm values exist. The known candidate, read from `grammar.json` and not checked in the model: csharp `recursive_pattern.type` is `_name` in arms 0–1 and `type` in arms 4–5, so a crossing from arm 4 or 5 that keeps `type` into arm 0 or 1 is absent.
- **The other 7 kinds** offer every setter on every arm.

**Reachability by guard:**
- Every arm of 19 of the 20 kinds is reached by a guard or a false side.
- csharp `recursive_pattern` has two unions no guard splits: arms 2|6 and 3|7. Each pair differs only in `propertyPatternClause`, which arms 0–1 hold optionally, so it is not a narrowing name.
- No setter is offered on one member of a union and not the other, so **no setter is unreachable**.

| grammar | kind | arms | narrowing names | unions |
|---|---|---|---|---|
| rust | `attribute_input` | 2 | `value`, `arguments` | none |
| go | `field_declaration` | 2 | `names`, `type`, `fieldDeclarationArm` | none |
| go | `slice_expression` | 2 | `capacity` | none |
| java | `cast_expression` | 2 | `types`, `value`, `castExpressionArm` | none |
| java | `_unqualified_object_creation_expression` | 2 | `typeArguments` | none |
| java | `method_declaration` | 2 | `body` | none |
| java | `object_creation_expression_arm` | 2 | `typeArguments` | none |
| csharp | `operator_declaration`, `conversion_operator_declaration`, `constructor_declaration`, `destructor_declaration`, `method_declaration`, `accessor_declaration`, `local_function_statement` | 2 each | `body` | none |
| csharp | `event_declaration` | 2 | `accessors` | none |
| csharp | `indexer_declaration` | 2 | `accessors`, `value` | none |
| csharp | `yield_statement` | 2 | `expression` | none |
| csharp | `recursive_pattern` | 10 | `type`, `positionalPatternClause`, `variableDesignation` | arms 2\|6, 3\|7 |
| csharp | `interpolated_string_expression` | 3 | the three starts, and both quotes for the raw arm | none |
| csharp | `subpattern_arm` | 2 | `expression`, `identifier` | none |

## API rows

The user sees these with the PR.
- **master, rust `attribute_input`:** `AttributeInput`'s `Bound` and `Parsed` types become a union of two arm shapes, `#[a = 1]` (`value`) and `#[a(x)]` (`arguments`).
  - `n.$has('value')` and `n.$has('arguments')` narrow.
  - The other arm's getter reads `undefined`.
  - Both setters stay offered on both arms, since each crossing completes.
  - At run time, `attribute_input` nodes gain the `$has` member.
- **`@sittir/types`:**
  - new exported types: `ArmHint`, `ArmsHint`, `ArmsOf`, `ArmShapesOf`;
  - `ArmRows`' parameters change to `<Row, As extends ArmsHint>`;
  - the `$clears` slot hint is replaced by `$arms`.
- **go, java and csharp (the rule library's grammars):** the 19 kinds' types become per-arm; the 17 setters above are absent from those arms; and the admission drops are listed once Task 1's census has them.
- **No other kind** in any grammar changes type.

## Expected generated diff

- **rust:**
  - `packages/rust/src/types.ts`: `AttributeInput`'s hints (`$clears` → `$arms`), its `BuildArgs`/`LooseArgs` (`ArmRows` reading the hint), and its `Bound`/`Parsed` (the `…Surface` + `ArmShapesOf` form);
  - `packages/rust/src/wrap.ts` and `factories/objects.ts`: `$has: hasSlot` on `attribute_input`'s node literals.
- **go, java, csharp:** the same three kinds of hunk for their kinds with arms.
- **typescript, python, regex, scm:** byte-identical.
- **Native:** byte-identical everywhere. No crate file changes.

```bash
git diff --stat <base> -- packages/{rust,typescript,python,regex,scm,go,java,csharp}/src rust/crates packages/*/.sittir
```

## Expected validation rows

None move. The change is to types and to one member that answers a read. A moved row is Stop rule 6.

---

### Task 0: Take the branch

- [ ] Create the worktree from the merged master, as `CLAUDE.md` says (`git worktree add -b feat/arm-shapes scratchpad/wt-<name> master`), or use the implementer's existing peer worktree on a fresh branch.

### Task 1: Each arm's own values, and the census tool

**Files:** `compiler/model/node-map.ts`, `compiler/collect-slots.ts`, `compiler/__tests__/exclusive-arms-stamp.test.ts`, a new tool in `packages/tools/src/` registered under `sittir tool`, and its test.

- [ ] **Step 1: Failing test.** In `exclusive-arms-stamp.test.ts`, use a synthetic grammar: `choice(seq(field('type', $.name), field('value', $.digits)), seq(field('type', $.word), field('extra', $.digits)))`. `held` for `type` carries arm 0's values (`name`) and arm 1's (`word`) apart, while the merged slot's `values` stay both. It fails today: `held` has no `values`.
- [ ] **Step 2: Stamp them** (§ The model). The test passes; `pnpm exec vitest run packages/codegen/src/compiler` passes.
- [ ] **Step 3: The census tool,** `sittir tool arm-shapes [--grammar <g>]`. It is the promoted scratch census (`arm-census.mts` and `arm-reach.mts`, kept in design's scratchpad).
  - For each kind with arms it prints the arms (keys, needed), the narrowing names, the unions no guard splits, each absent setter with its rule (set or admitted) and what it needs or doesn't admit, and any setter offered on one member of a union and not another.
  - It reads `armSettersOf` (Task 2), so it lands with Task 2. Write its test with Task 2's synthetic cases.
- [ ] **Step 4: Run it on all eight grammars at the merged head.** Expected: § The census, plus the admission drops, which are now visible. Any other difference is Stop rule 1. Put the output in the PR body.

### Task 2: `armSettersOf`

**Files:** `emitters/factories.ts`, `compiler/__tests__/exclusive-arms-stamp.test.ts` (or a sibling `arm-setters.test.ts`).

- [ ] **Step 1: Failing tests,** over synthetic grammars, one per rule:
  - **Crossing completes:** `choice(field('value', $.digits), field('arguments', $.word))`. Each arm offers both slots; `value` on arm 1 results in `[0]`.
  - **Set rule:** `seq('[', choice(seq(optional(field('start', $.d)), ':', optional(field('end', $.d))), seq(optional(field('start', $.d)), ':', field('end', $.d), ':', field('capacity', $.d))), ']')`. Arm 0 doesn't offer `capacity`.
  - **Admitted rule:** Task 1 Step 1's grammar. On arm 1, `value` is not offered (arm 0 doesn't admit arm 1's `word` in `type`). On arm 0, `extra` is not offered (arm 1 doesn't admit `name`).
  - **Clears:** a choice with an empty arm offers a nullary clear of its needed slot, resulting in the empty arm. Without one, there is no clear.
  - **Narrowing names:** the slice case narrows on `capacity` only.
- [ ] **Step 2: Implement** § `armSettersOf`. The tests pass.

### Task 3: The types

**Files:** `packages/types/src/node-surface.ts`, `packages/types/src/index.ts`, `packages/types/tests/arm-shapes.test-d.ts` (new).

- [ ] **Step 1: Failing type test** over a hand-written hint shaped like go `field_declaration`'s (§ The `$arms` hint), with a stand-in `N` as `branch` type tests build theirs. It proves:
  - on the union, `n.$with.names` is an error;
  - after `if (n.$has('names'))`, `n.$with.names([...])` is offered and returns the named arm, and `n.fieldDeclarationArm()` reads `undefined`;
  - on the false side, `n.fieldDeclarationArm()` is `NonNullable`;
  - `n.$has('tag')` (a slot every arm holds) returns `boolean`;
  - `ClearedBy` derived from the hint equals today's `$clears` for that kind;
  - `ArmRows<Row, As>` equals today's `ArmRows<Row, All, Arms>` for the same arms (`Equals` from the test helpers).

  If the generic `this is` predicate doesn't narrow both sides, that is Stop rule 2.
- [ ] **Step 2: Implement** § `@sittir/types`. The test passes. `pnpm exec tsrs -p packages/types` is clean.

### Task 4: Emission and regen

**Files:** `emitters/types.ts`, `emitters/factories.ts` (`BuildArgs` rows, `hasShapes`, `armClearsOfNode` deleted), `emitters/node-members.ts` if `hasShapes` doesn't already reach it.

- [ ] **Step 1:** Emit `$arms`, write `ArmRows<…, ArmsOf<T.X>>`, choose `'ArmShapesOf'`, extend `hasShapes`, and delete `armClearsOfNode` and its `$clears` line.
- [ ] **Step 2:** `pnpm run regen:all 2>&1 | tail -30`. Expected: every grammar regenerates and the native builds pass.
- [ ] **Step 3:** Run the diff check against § Expected generated diff. Expected: typescript, python, regex, scm and every crate are byte-identical; the other hunks are as listed. Anything else is Stop rule 3.
- [ ] **Step 4:** Commit by pathspec: the source, the tool, the tests and every regenerated output.

### Task 5: Grammar type tests and run-time `$has`

**Files:** `packages/rust/tests/arm-shapes.test-d.ts`; `packages/{go,java,csharp}/tests/arm-shapes.test-d.ts`; `packages/tools/tests/has-guard.test.ts`.

- [ ] **Step 1: Type tests** on the generated surfaces:
  - **rust `attribute_input`:** `$has('value')` narrows both ways, and both setters are offered on both arms.
  - **go `field_declaration`:**
    - `n.$with.names(['f'])` is an error on the union and on the embedded arm, and offered after `n.$has('names')`;
    - `n.$with.fieldDeclarationArm(x)` is offered on both arms and returns the embedded arm.
  - **go `slice_expression`:**
    - `capacity` is absent from the two-index arm and offered after `n.$has('capacity')`;
    - on the three-index arm, `n.$with.capacity()` is an error (no empty arm).
  - **java `cast_expression`:** `types` and `value` are absent from the `castExpressionArm` arm.
  - **csharp `interpolated_string_expression`:** on the regular arm, the verbatim and raw contents setters, `interpolationRawStart` and both quote setters are absent, and `interpolationVerbatimStart` is offered and returns the verbatim arm.
  - **csharp `recursive_pattern`:** the unions 2|6 and 3|7 are reached by guards, and one admission drop from Task 1's census is absent from its arm.
- [ ] **Step 2: Run-time `$has`.** Add the arm kinds to `has-guard.test.ts`'s cases: rust `#[a = 1]` and `#[a(x)]`, go `S { *T }` and `S { a, b int }`, and java `(T) x` and `(A & B) x`.
  - `$has(<narrowing name>)` answers `true`/`false` on parsed, built and edited nodes, in object and arena storage.
  - A setter that crosses and completes gives a node whose `$has` answers for its new arm.
- [ ] **Step 3:** `pnpm test > <scratchpad>/arm-suite.txt 2>&1; tail -40 <scratchpad>/arm-suite.txt`. Expected: green. Isolate any new failure with a WIP commit and `git switch --detach <base>`, never a stash.
- [ ] **Step 4:** Commit by pathspec.

### Task 6: Glossary, gates, Codex, PR

- [ ] **Step 1: Glossary** through `mcp__infigraph__doc_entry`.
  - `create` entries for `armSettersOf`, `ArmSetters`, the tool's exports, and `ArmHint`, `ArmsHint`, `ArmsOf` and `ArmShapesOf`. The public ones also get JSDoc in source.
  - `edit` the entries of `SlotArms` (each arm's own `values`), `stampArms`, `mergeArmsHeld`, `ArmRows`, `ClearedBy`/`WithSlot` (derived from `$arms`), `hasShapes` and `emitNodeSurfaceInterfaces`.
  - `delete` `armClearsOfNode`'s entry.
  - Search `scope="docs"` for `armClearsOfNode` and `$clears`, and edit the prose.
  - `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`. Expected: no rise.
- [ ] **Step 2: Gates on the final head:**
  - `pnpm run regen:all`, clean;
  - `validate counts` in both storages and `pnpm run validate:history`, with no row moved;
  - `pnpm test`;
  - `pnpm run type-check` (`tsrs`) and the type tests;
  - `pnpm run lint`;
  - `sittir tool arm-shapes`, whose output equals Task 1 Step 4's.
- [ ] **Step 3: Codex once,** with `--base <base>`. Focus:
  - a setter offered on an arm whose crossing leaves a needed slot unset or keeps an unadmitted kind;
  - a `$has` that narrows for a slot some holding arm holds optionally;
  - `ClearedBy` or `ArmRows` reading the hint differently from what was emitted before;
  - a kind with arms missing `$has` at run time.

  Fix what it confirms, rerun the covering gates, and commit.
- [ ] **Step 4: Push and open the PR,** unarmed: `gh pr list --head feat/arm-shapes`, then push by full sha, then `git ls-remote`. The body holds:
  - the API rows;
  - the census tool's output;
  - the reachability table;
  - the DRY gain (one `$arms` hint for rows, shapes and `$clears`; `armClearsOfNode` gone);
  - each type test's case as source → call → result.
- [ ] **Step 5:** Report to sittir-brainstorm with the PR link, the head sha and the API rows.
