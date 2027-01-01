# Bindings Tooling: One Owner Lookup, and a Node Model Stamped With Its Inputs

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** two follow-ups in the bindings tooling, one small PR.
1. **Every capture reaches the kinds its owner covers, or fails.** Today `resolveRoutes` answers "which kinds does a capture's owner cover" two ways, and they disagree:
   - `heldForms` follows `shownAs`;
   - `formsOf` doesn't.

   A capture whose owner is a name the grammar bindings show by alias (rust and typescript `qualified_identifier`, python `rest_pattern`, `map_rest_pattern`, `bare_tuple_pattern`, `block_statement`) passes the refusal but reaches no kind, with no error.
2. **`bindings-inventory` refuses a stale node model.**
   - gen stamps `node-model.json5` with a hash of the inputs it was derived from, as `join-seams.json` carries its `inputs`.
   - Before it derives anything from the committed model, `bindings-inventory` compares that stamp with the current inputs, and when they differ it says to run gen first.
   - This covers every run, including a second `--write` before gen, which today reads the stale model again.

**Spec:** the bindings-and-vocabulary spec §2.1, "Member captures are constructive and exhaustive": "The slot model … confirms that the capture resolves to a slot; it never adds a member." A capture that reaches no kind confirms nothing.

**Base:** master after the grammar rule library merges, so all five grammars with bindings are on it: rust, typescript, python, go, java. The implementer is engine-api.

**Status:** Written 2026-12-02 by smtree-design. Not started.

**What is known (master `ea2c15a81`, read-only census):**
- 11 rename captures reach no kind: python 6, rust 2, typescript 3. go and java have none.
- None loses a member today. Each is a capture the derive already realized as a field rename (`path` → `qualifier`, `target` → `pattern`, …). So the slot carries the member's name, and the read routes the member by that name.
- The risk is latent: a capture whose field the derive left unrenamed would lose its member with no error.
- Rust's 3 flags on `mutable_specifier` (`reference_expression_mut`, `reference_expression_raw_mut`, `pointer_type_mut`) also hold no slot. They are spelled flags, routed by `spelledFlagRouteOf`, and stay as they are.

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/*/src/*`, `packages/*/.smtree/*`, `packages/*/grammar.bindings.ts`, `rust/crates/semmetree-*/src/*`.
- **History and commits.** No stash, amend, rebase, revert or force-push. Never `--no-verify`. Commit by pathspec. Check in one call, then commit in a separate call.
- **Glossary, not comments.** No explanatory comments in `packages/{codegen,common,tools,types}/src`. A new exported declaration gets a glossary entry in the same PR, through `mcp__infigraph__doc_entry` (op, target, `path` = the worktree, `apply=true`).
- **Naming.** No spec, plan, PR or task numbers in code, comments or docs, and no new jargon. The words here are the code's: owner, form, shown kind, capture, selector, spelled flag, layer, node model.
- **Tooling.** Use `tsrs` for type-checks. grep inside a Bash command is blocked: use Infigraph `search` (`regex=true`).
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to smtree-design and smtree-brainstorm.
- **The PR.** No merge and no arming without the user's word. The body starts `Owner: <the implementer>`.

## Stop rules

Stop, keep the tree as it is, and send smtree-design (copy smtree-brainstorm) the file, the step and the output, when any of these happens:
1. Step 1's census at the base differs from § What is known: a capture added or gone.
2. A route, read entry or container differs between base and head (Task 2's gate) in any of the five grammars.
3. `bindings-inventory --write` changes any `grammar.bindings.ts`, or `regen:all` (or `gen` for go and java) changes any generated file beyond Task 3's one `inputs` line in each `node-model.json5`.
4. A refusal fires at the head on a grammar the base reads without error.
5. A step's output differs from its Expected line.
6. A reader of `node-model.json5` fails on the new top-level key `inputs`. Not checked: that every reader ignores a key it doesn't know; `tools/src/validate/common.ts::parseNodeModel` reads its keys by name.

## The decided shapes

**One owner lookup.** Every place that asks which kinds a fact's owner covers asks `heldForms`: the owner, every kind shown as it, and their forms.
- **The six sites** that use `formsOf(…, <fact>.owner)` today:
  - `bindings/routes.ts`: `captureReaches`, the slot-name loop and the through-containers loop in `resolveRoutes`, and `slotsOf`'s `flagSlots`;
  - `bindings/lead-facts.ts`: `heldSlots` and `headSlots`.
- `formsOf` stays for a kind's own forms. `heldForms` is exported from `routes.ts` for `lead-facts.ts`.
- **`shownKinds` reads an index.** It scans the model's values on every call. A `WeakMap` from the model to its `shownAs` index (shown name → kinds) is built on first use, so each model builds it once. That costs nothing at run time; the routes are built at gen time.

**`captureReaches`:**

```ts
export function captureReaches(model: SlotModel, slot: NamedSlotFact, kind: string): boolean {
	if (isListDelimiter(model, slot, kind)) return true;
	if (slot.route !== 'rename' && !(isDeep(slot) && slot.claims !== undefined)) return slot.owner === kind;
	const forms = heldForms(model, slot.owner);
	if (!forms.includes(kind)) return false;
	const holds = (form: string): boolean =>
		slot.route === 'rename' ? slotFor(model, shownSlots(model, form), slot) !== undefined : isDeep(slot) && viaPath(model, form, slot.via).length > 0;
	return holds(kind) || (spelledFlag(slot) && !forms.some(holds));
}
```

- **(a) The pass-through is for a spelled flag only.** `spelledFlag(slot)` is `slot.route === 'rename' && slot.flag === true && spelledFlagRouteOf(slot) !== undefined`. Any other capture reaches only a kind that holds its selector.
- **(b) `holdsCapture`'s refusal loses its guard** `heldForms(owner).some((form) => modelNode(model, form) !== undefined)`.
  - An owner the model has neither as a node nor as a shown name fails: `bindings: <owner>'s @<name> names no kind the model has`.
  - An owner it has, none of whose held forms holds the selector, fails as today: `… which no form of <owner> holds`.
- **Optional, if it's cheap: the line.** A slot fact gains `pattern?: PatternOrigin`, set where the facts reader makes it, as `ContainerFact`'s `pattern` is. The refusals then end with ` (bindings.scm:<line>)`.
  - Take it only if the reader has the pattern's line where it makes the slot fact.
  - Otherwise leave it out and say so in the PR body.

**The node model's inputs stamp.**
- **The inputs:** the grammar package's `grammar.smtree.ts`, its `base.ts` where there is one, and its `grammar.bindings.ts` with the `export const hash = …` line removed.
  - These are the files gen evaluates the grammar from.
  - The layer's hash line is left out because it changes with the vocabulary and `bindings.scm`, and the model is derived from the layer's rules, not from them.
  - The codegen sources, the toolchain and the lockfile are left out, so a codegen change doesn't restamp every model. Gen and the generated-files manifest already cover those.
- **The hash.** `nodeModelInputsHash(dir)` in `bindings/hash.ts`, beside `bindingsSourceHash`. It is sha256 over `<file>\0<text>\0` for each input in the order above, and a file that doesn't exist is skipped, as `computeSourceHash` skips one.
  - It names the files through `GRAMMAR_ENTRY`, `BASE_ENTRY` and the layer's path (`bindingsModulePath`).
  - It drops the hash line through `layerTextWithoutHash(text)` in `bindings/module.ts`, beside `printBindingsModule`. The writer and it share the line's prefix, `export const hash = `, as one constant. (`loadBindingsHash` reads the hash by parsing the module, which the stamp doesn't need.)
- **The stamp.** `emitNodeModel` takes the hash in its config and writes it as the top-level key `inputs`, after `name` and `root`. gen computes it from the files it evaluated. Every grammar's `node-model.json5` gets one, a grammar without bindings included.
- **The refusal.** `nodeModelStaleness(grammar, stamp, dir = grammarPackageDir(grammar))` in `bindings/hash.ts`, as `bindingsStaleness` is. It returns `undefined` when the stamp equals `nodeModelInputsHash(dir)`, and otherwise this line:

  ```text
  <grammar>: node-model.json5 is stale against grammar.smtree.ts, base.ts and grammar.bindings.ts. Run `<regenerateGrammarCommand(grammar)>`, then bindings-inventory again.
  ```

  - A missing stamp counts as stale.
  - `assertNodeModelFresh` throws it, as `assertBindingsFresh` does.
- **The two callers:**
  - **`run`** (`tools/src/inventory/index.ts`) checks every grammar it was given after the `--write` loop and before `--check` and the derivation. When any is stale, it prints one line per stale grammar and returns 1, so the layers `--write` wrote stay written.
  - **`loadInputs`** asserts freshness for each grammar, so every other reader of the committed model through the inventory refuses too: tests, and Task 2's routes dump.
- **One mechanism.** Nothing compares the layer's text before and after `--write`. The stamp is the one test.
- **One spelling of the gen command.** `regenerateGrammarCommand(grammar)` in `codegen/src/grammars.ts`, with the other facts of a grammar package, spells `pnpm exec tsx packages/cli/src/cli.ts gen --grammar <grammar> --all --output packages/<grammar>/src`.
  - The refusal uses it.
  - So do the three sites that spell the same command today: `scripts/native-binary-freshness.ts::assertNativeBinaryFresh`, `emitters/render-module.ts::generatedHeader`, and `tools/src/bootstrap/templates.ts`.
  - Their text doesn't change, so regen stays byte-identical except for the stamp (stop 3).

**Examples:**

| case | today | after |
|---|---|---|
| capture `@prefix` on `qualified` (shown by `a_scoped` and `b_scoped`, each with slot `qualifier`) | reaches no kind; the member `prefix` is never routed, and nothing fails | `a_scoped` and `b_scoped` route `prefix` to `qualifier` |
| the 11 captures on master (e.g. rust `(scoped_identifier path: (_) @qualifier)`, owner `qualified_identifier`) | reach no kind; the member is routed by the slot's own name | reach the shown kinds and route the same slot under the same name: routes identical |
| a capture on an owner the model has neither as a node nor as a shown name | passes silently | `bindings: <owner>'s @<name> names no kind the model has` |
| rust `mutable_specifier` flag on `reference_expression_mut` | spelled flag route | unchanged |
| `bindings-inventory --write` that changes typescript's layer | derives the vocabulary from the old node model | writes the layer, prints the stale line for typescript, exits 1 |
| a second `bindings-inventory` run, before gen | derives from the old node model again | prints the same line, exits 1 |
| after `gen --grammar typescript` | derives | derives |
| a change to the layer's hash line only (a vocabulary edit) | derives | derives: the stamp doesn't cover that line |

**API rows:**
- **`node-model.json5` (generated, public):** every grammar's file gains the top-level key `inputs`, the hash of the files its model was derived from. Regen is otherwise byte-identical.
- **The tool:** `bindings-inventory` refuses to derive from a stale node model, and exits 1 with the line above.
- **`resolveRoutes`** gains one refusal message: "names no kind the model has".
- **None** on the engine surface.

## Tasks

### Task 1: The census and the red tests

- [ ] **Step 1: Census at the base.**
  - Run the census of rename captures no `formsOf` form holds, for the five grammars through `loadInputs`. The script is in smtree-design's session scratchpad as `unreached-captures.mts`; ask for it, or write the 20 lines again from § What is known.
  - Expected: python 6, rust 2 plus 3 spelled flags, typescript 3, go 0, java 0 (stop 1).
- [ ] **Step 2: The failing tests,** in `packages/codegen/src/bindings/__tests__/routes.test.ts`:
  - **The shown kinds.** A model with `a_scoped` and `b_scoped`, each `shownAs: ['qualified']` with a slot `qualifier`, and the capture `{ route: 'rename', owner: 'qualified', name: 'prefix', field: 'qualifier', … }`: `resolveRoutes` routes `prefix` to `qualifier` on both. Fails today: no route named `prefix`.
  - **An unknown owner.** A non-flag rename capture whose owner is neither a model node nor a shown name: `resolveRoutes` throws "names no kind the model has". Fails today: no throw.
  - **A spelled flag** on a variant form whose selector no slot holds is still routed by `spelledFlagRouteOf`. Passes before and after.
  - Run them. Expected: the first two fail, the third passes.
- [ ] **Step 3: The stamp's tests,** in `packages/codegen/src/bindings/__tests__/hash.test.ts`, beside `bindingsStaleness`'s. They run over a fixture package directory.
  - `nodeModelInputsHash`:
    - is equal when only the layer's `export const hash` line changes;
    - differs when another line of the layer, `grammar.smtree.ts` or `base.ts` changes;
    - doesn't fail when there is no `base.ts`.
  - `nodeModelStaleness`:
    - `undefined` for the current hash;
    - the stale line, naming the grammar and the gen command, for another hash or none.
  - Run them. Expected: they fail, since the functions don't exist.

### Task 2: One owner lookup and the refusals

- [ ] **Step 1: Before you edit,** dump the base's routes for the five grammars:
  - from `loadInputs([grammar])`, serialize `resolveRoutes(input)` (`slots`, `readEntries`, `containers` and `vocabOf`, each with its keys sorted) to one JSON file per grammar, in the scratchpad;
  - also keep each grammar's `grammar.bindings.ts` text.
- [ ] **Step 2: The lookup.** Export `heldForms`, index `shownKinds` per model, and move the six sites to `heldForms` (§ The decided shapes).
- [ ] **Step 3: The refusals:** (a) in `captureReaches`, (b) in `resolveRoutes`. The optional line origin goes in as a separate commit, so it can be judged alone.
- [ ] **Step 4: Verify.**
  - Task 1's routes tests pass.
  - The routes dump at the head equals the base's, file for file (stop 2).
  - `bindings-inventory --write` leaves every `grammar.bindings.ts` byte-identical (stop 3).
  - `pnpm run regen:all`, and `gen` for go and java, change no generated file (stop 3).
  - `bindings-inventory --check` passes for the five grammars.

### Task 3: The inputs stamp

- [ ] **Step 1:** `regenerateGrammarCommand`, and its three existing callers (§ The decided shapes).
- [ ] **Step 2:**
  - `nodeModelInputsHash`, `nodeModelStaleness` and `assertNodeModelFresh`;
  - the stamp in `emitNodeModel`, and gen passing it;
  - the two callers, `run` and `loadInputs`.
- [ ] **Step 3: Regen.**
  - Run `pnpm run regen:all`, and `gen` for go, java and csharp.
  - **Expected:** each grammar's `node-model.json5` gains its `inputs` line, and nothing else changes anywhere (stop 3). Check it with python over `git diff`: every changed line is a `node-model.json5` line that starts with `"inputs":`.
- [ ] **Step 4: Verify.**
  - Task 1 Step 3's tests pass.
  - Then, by hand, in the worktree:
    1. Add a line to typescript's `bindings.scm` that renames a field.
    2. Run `bindings-inventory --write`. It writes the layer, prints the stale line for typescript and exits 1.
    3. Run `bindings-inventory` again with no option. It prints the same line and exits 1.
    4. Run gen for typescript, then `bindings-inventory --write`. It derives and exits 0.
    5. Remove the line, then run `--write` and gen again. The tree is back to Step 3's head; check it with `git status`.

### Task 4: Glossary, gates, PR

- [ ] **Step 1: Glossary,** through `doc_entry`:
  - `replace` `captureReaches` ("The kinds each capture reaches"): a capture reaches the kinds its owner's held forms hold, and a spelled flag passes through where no form holds its selector;
  - `edit` `resolveRoutes` for the refusal "names no kind the model has";
  - `create` `heldForms` (now exported), `regenerateGrammarCommand`, `nodeModelInputsHash`, `nodeModelStaleness` and `assertNodeModelFresh`;
  - `edit` `emitNodeModel` for the `inputs` stamp, and `run` and `loadInputs` (the inventory tool) for the refusal.

  Then `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`. Expected: no rise.
- [ ] **Step 2: Gates on the final head:**
  - Task 2 Step 4 again;
  - `pnpm test`, with any new failure isolated by stash-and-rerun on a WIP commit, never by `git stash`;
  - `pnpm run type-check`;
  - `pnpm run lint`.
- [ ] **Step 3: The PR,** unarmed.
  - Body: `Owner: <the implementer>`.
  - The example table, with the base and head routes dump as the evidence of no route change.
  - The census of Task 1 Step 1.
  - The API rows, the `node-model.json5` stamp first.
  - Whether the line origin went in.
  - It ends with the generated-with line and the session link.
- [ ] **Step 4: Report** to smtree-brainstorm with the PR link and the head sha. Tick this plan's steps and update its Status line on the branch.
