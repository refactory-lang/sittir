# Alias Identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Task 3 (the sweep) is built to be run by Haiku agents: every change is a recipe keyed by a compiler error, and every site a recipe can't settle is decided in § Decided sites.

**Goal:** An alias over a visible kind stops being an envelope and stops being a node. The node map holds an `AssembledAlias`: the alias's identity and its storage's kind id, and no shape. Every site that reads a kind's shape (its slots, its class, its model type) fails to compile until it takes the kind, kind id and names from the entry, and the shape from the storage, found by one helper. Today's alias over a supertype is renamed `AssembledSupertypeEnvelope`. The 8 identifier aliases lose `content()`.

**Architecture:**
- **Identity and shape are separate classes.** `KindIdentityBase` holds a kind's identity: its kind, kind entry and kind id, its names, its provenance, and the name-derived getters. `AssembledAlias` extends it and adds `storageTypeId`. `AssembledNodeBase` extends it and adds everything else (the rule, slots, model type, flags).
- **The node map holds both.** It is renamed from `nodes` to `entries` and holds `NodeMapEntry = AssembledNode | AssembledAlias`, so every site that reads it must be revisited.
- **The compiler refuses shape reads on an entry.**
  - A shape member or `.modelType` read on an entry is a compile error (TS2339), because `AssembledAlias` has neither.
  - `entry instanceof <any node class>` is a compile error (TS2860), because `AssembledNodeBase` declares a static `[Symbol.hasInstance]` whose parameter refuses a type that admits `AssembledAlias`.
  - Passing an entry where an `AssembledNode` is expected is a compile error (TS2345/TS2322).
- **One helper reaches shape.** `storageOf(entry, ctx)` takes an entry to its storage node through `nodeMap.nodeByKindId` and `storageTypeId`. For a node, it returns the node itself.
- **node-model.json5** writes an alias entry as `modelType: 'alias'` plus its identity and `aliasStorage` (its storage's kind name). Its readers refuse shape reads on a raw alias entry the same way, through `modelStorageOf`.
- **Deleted:** the body copy, the `aliasStorage` rule metadata, the drift check, the view (`aliasViewOf`) and its fields.

The diagram shows the classes after the change.

```mermaid
classDiagram
    class KindIdentityBase {
      kind, kindEntry, kindId
      seated, ownSurface, hidden, display
      renamedFrom, splitFrom, variantOf
      typeName, factoryName, irKey, typeKey
      builderPath, builderPathAlternates
      surfaceHidden, rawFactoryName, configTypeName
      fromInputTypeName, fromFunctionName
    }
    class AssembledAlias {
      storageTypeId: number
    }
    class AssembledNodeBase {
      modelType, rule, slots, flags ...
      aliasDisplays: AssembledAlias[]
      static [Symbol.hasInstance] refuses NodeMapEntry
    }
    KindIdentityBase <|-- AssembledAlias
    KindIdentityBase <|-- AssembledNodeBase
    AssembledNodeBase <|-- AssembledEnvelope
    AssembledEnvelope <|-- AssembledSupertypeEnvelope
    AssembledAlias ..> AssembledNodeBase : storageOf(entry, ctx) via nodeByKindId.get(storageTypeId)
```

**Tech Stack:** TypeScript (ESM, `.ts` imports), `tsrs`, vitest, Rust (`sittir-core`, `sittir-node-macros`) with cargo, the codegen emitters, `pnpm run regen:all`, `sittir validate`.

**Spec:** `docs/superpowers/specs/2026-09-21-alias-identity-design.md`, the 2026-12-02 amendment and § A.6 (master `200c63caa`: no resolved view). brainstorm owns the spec text on master. If this plan and the spec disagree, stop and ask (Stop rules).

**Status:** Handed to sittir-implement 2026-12-02; branch `fix/alias-identity` at `0e0f42e97`, nothing committed.
- **Done:** Task 0, and Task 1 (the rename).
- **Applied in the tree, uncommitted:** the old plan's Task 2 Steps 1–3. Task 2 Step 1 below says which of those edits stay.
- **Rewritten:** this plan, on the maintainer's ruling against the view ("No view: Haiku changes the 600").

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/{rust,python,typescript,regex,scm}/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-{rust,python,typescript,regex,scm}/src/*`, and the generated `packages/{rust,typescript,python}/tests/nodes.test.ts`. Change the emitter, then run `pnpm run regen:all`.
- **No stash, amend, rebase, revert or force-push. Never `--no-verify`.** Commit by pathspec. Check in one call, then commit in a separate call.
- **No explanatory comments** in `packages/{codegen,common,tools,types}/src`. Each new exported declaration gets a glossary entry in the same PR, through `mcp__infigraph__doc_entry` (op, target, `path` = the worktree, `apply=true`).
- No spec, plan, PR or task numbers in code, comments or docs. No new jargon, and never the word "Wrapper".
- Use `tsrs` for type-checks, not `tsc`. grep inside a Bash command is blocked by a hook: search with Infigraph `search` (`regex=true`), or python.
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- No merge and no arming of the PR without the user's word. The PR body starts with `Owner: sittir-implement`.

## Commits

The pre-commit manifest guard accepts codegen source only together with its regenerated outputs.
- **The first commit lands at the first regen the guard accepts** (Task 4 Step 3). It holds the source patch, Tasks 1–3 and every regenerated output.
- After it, there is one commit per task: Task 5 (readers of node-model.json5), Task 6 (tests and rows), Task 7 (only if a native gate needed a fix), and Task 8 (glossary).
- Push after each commit by the literal sha (Task 8 Step 4's push rule), so CI runs on each.

## Stop rules (the executor makes no judgment calls)

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the line, the full error and the step, when:

1. A compiler error matches no recipe in § Recipes.
2. A recipe's rule doesn't settle a site, or a site is in § Decided sites and the code there no longer matches what that section quotes.
3. A test fails that is not on the Task 6 list, or a listed test fails for a reason other than its row's.
4. The generated diff has a hunk outside § Expected generated diff, or one of the 10 flat displays is not byte-identical where that section says it must be.
5. A validation number in `validate history` moves without a cause listed in § Expected validation rows.
6. A step's command output differs from its Expected line.
7. Assemble or `storageOf` throws (`alias-storage-missing`, `alias-variant-parent`, `alias-storage-is-alias`).

## The decided shapes (Task 2 builds them; do not change them)

All of these are in `packages/codegen/src/compiler/model/node-map.ts`:

```ts
export abstract class KindIdentityBase {
	readonly kind: string;
	readonly kindEntry: GeneratedKindEntry | undefined;
	readonly seated: boolean;
	readonly ownSurface: boolean;
	readonly renamedFrom: string | undefined;
	readonly splitFrom: string | undefined;
	readonly variantOf: string | undefined;
	readonly display: DisplayStamp;
	readonly hidden: boolean;
	typeName: string;
	factoryName?: string;
	irKey?: string;
	typeKey?: string;
	builderPath?: readonly string[];
	builderPathAlternates?: readonly (readonly string[])[];

	constructor(identity: KindIdentity) { /* assigns each KindIdentity field */ }

	get kindId(): number | undefined;          // this.kindEntry?.id
	get surfaceHidden(): boolean;              // moved from AssembledNodeBase, unchanged
	get rawFactoryName(): string | undefined;  // moved, unchanged
	get configTypeName(): string;              // moved, unchanged
	get fromInputTypeName(): string;           // moved, unchanged
	get fromFunctionName(): string | undefined; // moved, unchanged
}

export class AssembledAlias extends KindIdentityBase {
	readonly storageTypeId: number;
	constructor(identity: KindIdentity, storageTypeId: number);
}

export type NodeMapEntry = AssembledNode | AssembledAlias;

export interface StorageCtx {
	readonly nodeByKindId: ReadonlyMap<number, NodeMapEntry>;
}

export function storageOf(entry: NodeMapEntry, ctx: StorageCtx): AssembledNode;
export function ownsLayout(entry: NodeMapEntry, ctx: StorageCtx): boolean;
export function layoutDisplaysOf(node: AssembledNode, ctx: StorageCtx): readonly AssembledAlias[];
```

- **`KindIdentity` and `kindIdentityOf(kind, opts: KindIdentityCtx)`** stay as the source patch has them.
- **`AssembledAlias` has no `modelType`.** Telling an alias from a node is `entry instanceof AssembledAlias`.
- **`AssembledNodeBase extends KindIdentityBase`.** Its constructor calls `super(kindIdentityOf(kind, { ...opts, annotations: rule.annotations }))`. It keeps every other field (`modelType`, the rule, `wordMatcher`, slots, `userFacing`, `factoryInline`, `triviaInterior`, `foldsFixedWord`, `externalRole`, `grammarRoot`, `aliasDisplays`) and adds:

```ts
	static [Symbol.hasInstance]<T>(value: unknown extends T ? T : AssembledAlias extends T ? never : T): boolean {
		return Function.prototype[Symbol.hasInstance].call(this, value);
	}
```

  It was probed with tsrs. `node instanceof X` and `ref instanceof X` (where `ref: AssembledNode | UnresolvedRef | undefined`) still narrow, and `unknown`/`any` are accepted. `entry instanceof X` with `entry: NodeMapEntry` is TS2860. Run-time `instanceof` answers as before, subclasses included.
- **`aliasDisplays: readonly AssembledAlias[]`**, stamped on each storage at assemble.
- **`storageOf`:** a non-alias entry returns itself. An alias returns `ctx.nodeByKindId.get(entry.storageTypeId)`. It throws `emitShapeFailure` with code `alias-storage-missing` when there is none, and `alias-storage-is-alias` when that is itself an alias.
- **`ownsLayout`:** `!(entry instanceof AssembledAlias) || isFixedTextLeaf(storageOf(entry, ctx))`. That reproduces today's `layoutNodeOf(node) === node`: a display over a fixed-text leaf (rust `self_module`, `crate_visibility_modifier`; typescript `this_type`) is its own leaf in native.
- **`layoutDisplaysOf(node, ctx)`:** `node.aliasDisplays.filter((alias) => !ownsLayout(alias, ctx))`.
- **Deleted:** `aliasViewOf`, the fields `alias` and `aliasStorageNode`, `layoutNodeOf`, and the old one-parameter `layoutDisplaysOf`.
- **In `compiler/types.ts` `NodeMap`:** `readonly nodes: Map<string, AssembledNode>` becomes `readonly entries: Map<string, NodeMapEntry>`, and `nodeByKindId` becomes `ReadonlyMap<number, NodeMapEntry>`. `nodeByRuleId` stays `AssembledNode` (an alias has no rule ids). `NodeMap` therefore satisfies `StorageCtx`, and every call passes `nodeMap` (or any ctx that holds `nodeByKindId`) as the ctx.

## Recipes (the sweep, keyed by compiler error)

Work only in the files you were given. **Identity fields** are the members of `KindIdentityBase`:
- `kind`, `kindEntry`, `kindId`, `seated`, `ownSurface`, `hidden`, `display`;
- `renamedFrom`, `splitFrom`, `variantOf`;
- `typeName`, `factoryName`, `irKey`, `typeKey`, `builderPath`, `builderPathAlternates`;
- `surfaceHidden`, `rawFactoryName`, `configTypeName`, `fromInputTypeName`, `fromFunctionName`.

Every other member is **shape**. In each recipe, `e` is an expression of type `NodeMapEntry` (or `NodeMapEntry | undefined`). `ctx` is whatever value in scope has `nodeByKindId`, usually `nodeMap`.

- **R1. TS2339 "Property 'nodes' does not exist on type 'NodeMap'"** (or on `AssembledNodeMap`, or any type extending `NodeMap`):
  - rename that `.nodes` to `.entries`;
  - a TS2353/TS2561 on a `nodes:` key in an object literal typed `NodeMap` becomes `entries:`.

  Nothing else changes in this recipe.
- **R2. TS2339 "Property 'X' does not exist on type 'AssembledAlias'"** where X is shape:
  - Bind the storage once, right after the line that gives `e` its value: `const eStorage = storageOf(e, ctx);`, or `const eStorage = e === undefined ? undefined : storageOf(e, ctx);` when `e` may be undefined.
  - Name it after the entry variable with the suffix `Storage` (for example `node` gives `nodeStorage`).
  - Replace each shape read `e.X` with `eStorage.X` (or `eStorage?.X`).
  - **Identity reads stay on `e`.**
- **R3. TS2860 "The left-hand side of an 'instanceof' expression must be assignable…"** with left side `e`:
  - Apply R2's binding, and replace `e instanceof C` with `eStorage instanceof C`. Inside the narrowed block, shape reads move to `eStorage`; identity reads stay on `e`.
  - If `C` is `AssembledAlias`, there is no error.
  - **When the left side is not an entry** (typed `{}`, `object` or a record type), write `(x as unknown) instanceof C`.
- **R4. TS2339 "Property 'modelType' does not exist on type 'AssembledAlias'"** (a switch or a comparison): apply R2, and dispatch on `eStorage.modelType`.
- **R5. TS2345/TS2322 "Argument of type 'NodeMapEntry' is not assignable to parameter of type 'AssembledNode'"** (or a property or field typed `AssembledNode` or a subclass). Open the callee or the field's readers, and look at what they read of that parameter or field:
  - **They read any identity field:** change the parameter or field type to `NodeMapEntry` (and its array or map element types the same way). Its shape reads then fail, and R2/R3/R4 fix them inside the callee. If the callee has no ctx in scope, add a last parameter `ctx: StorageCtx` and pass `nodeMap` (or the caller's ctx) at every call site the compiler then flags.
  - **They read only shape:** pass `storageOf(e, ctx)`.
- **R6. A `Map`, `WeakMap` or `Set` keyed by a node, or `===`/`!==` between two nodes** (no compiler error; found by R1–R5's edits or listed in § Decided sites): **key and compare by the entry, never by the storage.** Change `AssembledNode` in the key type to `NodeMapEntry`. Today each alias is its own node object, and keying by the entry keeps it its own.
- **R7. Iterating the map** (`for (const node of nodeMap.entries.values())`, `[...nodeMap.entries]`, `.entries.entries()`): the loop keeps every entry, aliases included, unless the loop is in § Decided sites. Then R2–R5 apply to its body. **Never add a `continue` for aliases on your own:** that is Stop rule 2.
- **R8. TS7053 or TS2538 where a map of kinds is indexed by `e`:** index by `e.kind`.
- **R9. Any other error is Stop rule 1.**

## Decided sites (the sites a recipe can't settle)

Quoted lines are from `0e0f42e97` plus the source patch. Apply them as written, then let the recipes handle what follows.

1. **`compiler/model/node-map.ts`:**
   - `readAsItself`: `(display instanceof AssembledSupertypeEnvelope || display?.aliasStorageNode !== undefined) && …` becomes `(display instanceof AssembledAlias || (display !== undefined && display instanceof AssembledSupertypeEnvelope)) && …`. The alias test comes first, so the second operand is narrowed.
   - `layoutNodeOf` and the old `layoutDisplaysOf` are deleted (§ The decided shapes).
2. **`emitters/render-module.ts`:**
   - Line ~615: `if (layoutNodeOf(node) === node) lines.push(...renderTypedKindFn(node, …))` becomes `if (ownsLayout(node, nodeMap)) lines.push(...renderTypedKindFn(node, …))`. `renderTypedKindFn` then follows R5.
   - Line ~1122: `if (node !== undefined && layoutNodeOf(node) !== node) continue;` becomes `if (node !== undefined && !ownsLayout(node, nodeMap)) continue;`.
   - Line ~1492: `nodes.filter((node) => layoutNodeOf(node) === node)` becomes `nodes.filter((node) => ownsLayout(node, nodeMap))`.
   - Line ~3757: `layoutDisplaysOf(node)` becomes `layoutDisplaysOf(node, nodeMap)`.
   - Line ~3966: `node.aliasStorageNode !== undefined` becomes `node instanceof AssembledAlias`.
   - Line ~4470: `const own = layoutNodeOf(node);` becomes `const own = ownsLayout(node, nodeMap) ? node : storageOf(node, nodeMap);`. Then R2 applies to `own`.
   - Lines ~3617 and ~3670 (`Map<AssembledNode, number>`, `Map<AssembledNode, RecordLayout>`) follow R6, keyed by entry.
3. **`emitters/node-projection.ts`:**
   - Line ~174: `node instanceof AssembledSupertypeEnvelope ? [node.aliasTypeId] : node.aliasStorageNode !== undefined && node.kindId !== undefined ? [node.kindId] : []` becomes `node instanceof AssembledAlias ? (node.kindId === undefined ? [] : [node.kindId]) : node instanceof AssembledSupertypeEnvelope ? [node.aliasTypeId] : []`.
   - Line ~321: `layoutDisplaysOf(node)` becomes `layoutDisplaysOf(node, ctx.nodeMap)`, or whatever ctx in scope has `nodeByKindId`.
4. **`emitters/shared.ts` ~686:** `target.aliasStorageNode === undefined ? target.resolvedKindId : undefined` becomes `target instanceof AssembledAlias ? undefined : target.resolvedKindId`.
5. **`compiler/model/render-rules.ts`:**
   - ~858: `layoutNodeOf(node) !== node` becomes `!ownsLayout(node, nodeMap)`. Put that test before the `instanceof AbstractAssembledCompound` test, and apply R3 to the class test.
   - ~1130: `isFixedTextLeaf(node) && node.aliasStorageNode === undefined` becomes `!(node instanceof AssembledAlias) && isFixedTextLeaf(node)`.
6. **`compiler/model/site-preferences.ts` ~94:** `node === undefined || layoutNodeOf(node) === node` becomes `node === undefined || ownsLayout(node, nodeMap)`.
7. **Node-keyed sets and node identity (R6, keyed by entry):**
   - `emitters/factories.ts` ~2127 `new Set<AssembledNode>()`;
   - `compiler/model/sub-factories.ts` ~238 `hosts`;
   - `compiler/model/ir-surface.ts` ~575 `exportedNodesOf`, and ~327 `host !== node`;
   - `emitters/is.ts` ~108 `parent.node === st`.
8. **`compiler/model/reserved-wordsets.ts`:**
   - `wordLeafKinds` keeps `[word.kind, ...word.aliasDisplays.map((display) => display.kind)]`.
   - `word` is `storageOf` of the word's entry; R2 applies to it.
   - `stampReservedWordsets` iterates entries with R7. An alias entry has no slots of its own, so it gets `continue` there. This loop is decided: the storage's slots are stamped once, when the storage itself is visited.
9. **`emitters/node-model.ts` `buildNodeModel`:** for `entry instanceof AssembledAlias`, push `serializeAlias(entry, storageOf(entry, nodeMap))` and `continue` before the factory data (Task 5 Step 1).
10. **Every other place that wrote, read or compared `aliasStorageNode`** becomes `instanceof AssembledAlias`, with `storageOf` where the storage itself was read. Search `aliasStorageNode` after Task 2. Any hit this list doesn't name is Stop rule 2.

## Expected generated diff

The diff is the sweep's check.
- **The 8 identifier aliases become identifier-shaped leaves:** rust `type_identifier`, `field_identifier`, `shorthand_field_identifier`; typescript `type_identifier`, `property_identifier`, `statement_identifier`, `shorthand_property_identifier`, `shorthand_property_identifier_pattern`.
  - Their native struct is `identifier`'s with a `displays` list.
  - Their factory takes text, and their type has `$text` and no `content`.
  - Their `#[node(..., display, content = content)]` line is gone.
  - `test-fixtures.json` and `render-bodies.json` change for these kinds only.
- **The 2 supertype envelopes keep their native `content =` route,** and only `wraps_hidden` leaves their attribute lines: python `as_pattern_target`, rust `closure_parameter`. Their node-model `modelType` changes from `'alias'` to `'supertypeEnvelope'`.
- **The 10 flat displays are byte-identical** to `0e0f42e97` in every generated file except the two node-model files:
  - rust `method_declaration`, `signature_method_declaration`, `crate_visibility_modifier`, `self_module`;
  - typescript `interface_body`, `this_type`;
  - python `format_expression`, `method_declaration`, `names`;
  - regex `unicode_property_name`.
- **In `node-model.json5` and `node-model-portable.json5`, each of the 18 becomes** `{ kind, modelType: 'alias', aliasStorage, typeName, irKey, … }`, with only identity fields.
- **No `ir` key appears or goes for any of the 18.**
  - Check with python: the set of keys in `packages/<lang>/src/factories/build-table.ts` that name one of the 18 (camelCase) is the same at `0e0f42e97` and after the regen. Today typescript has `interfaceBody` and `thisType`, and none of the 8.
  - If one of the 8 gains a key, that's an API change for the user: Stop rule 4.
- **`shownAs` is byte-identical** in every node-model entry.
- **Every other kind is byte-identical** in every grammar, scm included.
- **`grammar-diagnostics.json`:** the typescript `identifier.label` unfit row keeps its count, with a new cause (the vocabulary's `SubKindOf<V.Identifier,'$value'>`). No other diagnostic changes.

```bash
git diff --stat 0e0f42e97 -- packages/{rust,typescript,python,regex,scm}/src rust/crates packages/*/.sittir
```

## Expected validation rows

Run `pnpm exec tsx packages/cli/src/cli.ts validate counts --node-storage object`, then the same with `--node-storage arena`, then `pnpm run validate:history`. The base is the latest recorded master run for each storage; name it in the PR body.
- No pass count falls.
- A row that rises for one of the 8 identifier aliases has the cause "reads `$text`, builds from text".
- Anything else is Stop rule 5.

---

### Task 0: Take the branch and apply the WIP (done)

- [x] `wt-implement` on `fix/alias-identity` at `0e0f42e97`; `git apply --index …/alias-identity-wip-source.patch`; `git write-tree` = `476532d608fbdcbe43100322cd0b7f26ad4b7929`.

### Task 1: The supertype envelope rename reaches every reader (done)

- [x] The `'alias'` model-type cases became `'supertypeEnvelope'` (14 `case` lines, `from.ts:1043`, `render-module.ts:3595`), along with:
  - node-model's `SerializedCompoundNode.modelType`;
  - `bindings/routes.ts` (`aliasContentSlot`, `TRANSPARENT_MODEL_TYPES`, `isLeafAlias` deleted);
  - `tools` `reparse-derive.ts:8` and `factory-source.ts:1073`;
  - the test fixtures.
- [x] The `../typescript/src/portable/table.ts` `"placed"` error is stale generated output from base. Task 4's regen removes it; don't touch it.

### Task 2: The model types, assemble and link

**Files:** `compiler/model/node-map.ts`, `compiler/types.ts`, `compiler/alias-envelopes.ts`, `compiler/normalize.ts`, `compiler/assemble.ts`, `dsl/rule-metadata.ts`, `compiler/__tests__/alias-storages.test.ts`, `compiler/model/__tests__/alias-entry.test-d.ts` (new).

- [ ] **Step 1: Keep or replace the old Task 2 edits already in the tree.**
  - **Keep:** in `alias-envelopes.ts`, the deletions of `copyAliasEnvelopeBodies`, `literalBody`, `linkAliasStorages`, `formsShape` and `slotsShape`. In `normalize.ts`, the removed copy calls and the added `aliasStorages,`. `SimplifiedGrammar.aliasStorages`, and the `make-normalized.ts` fixture.
  - **Replace:** `linkAliases` (Step 5 below) and the whole of `alias-storages.test.ts` (Step 2 below).

- [ ] **Step 2: Write the failing tests.**

  Replace `packages/codegen/src/compiler/__tests__/alias-storages.test.ts` with:

```ts
import { describe, expect, it } from 'vitest';
import { grammarPackage } from '../../grammars.ts';
import { compileGrammar } from '../compile.ts';
import { AssembledAlias, storageOf } from '../model/node-map.ts';

const { nodeMap } = await compileGrammar({ package: grammarPackage('typescript') });

describe('an alias over a visible kind is its identity and its storage kind id', () => {
	it('holds the raw alias in the node map', () => {
		const entry = nodeMap.entries.get('interface_body')!;
		expect(entry).toBeInstanceOf(AssembledAlias);
		expect(Object.keys(entry)).not.toContain('slots');
	});

	it('finds its storage by its storage kind id', () => {
		const entry = nodeMap.entries.get('interface_body') as AssembledAlias;
		const storage = storageOf(entry, nodeMap);
		expect(storage.kind).toBe('object_type');
		expect(storage.kindId).toBe(entry.storageTypeId);
		expect(storage.aliasDisplays).toContain(entry);
	});

	it('keeps its own kind id and names', () => {
		const entry = nodeMap.entries.get('interface_body') as AssembledAlias;
		const storage = storageOf(entry, nodeMap);
		expect(entry.kindId).not.toBe(storage.kindId);
		expect(entry.typeName).not.toBe(storage.typeName);
	});

	it('makes the identifier aliases aliases of identifier', () => {
		const identifier = nodeMap.entries.get('identifier')!;
		for (const kind of ['type_identifier', 'property_identifier', 'statement_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern'])
			expect(storageOf(nodeMap.entries.get(kind)!, nodeMap)).toBe(identifier);
	});
});
```

  Create `packages/codegen/src/compiler/model/__tests__/alias-entry.test-d.ts`:

```ts
import { AssembledPattern, type AssembledAlias, type AssembledNode, type NodeMapEntry } from '../node-map.ts';

declare const alias: AssembledAlias;
declare const entry: NodeMapEntry;
declare function takesNode(node: AssembledNode): void;

// @ts-expect-error an alias has no slots
void alias.slots;
// @ts-expect-error an alias is not a node
takesNode(alias);
// @ts-expect-error an entry may be an alias, which has no model type
void entry.modelType;
// @ts-expect-error an entry may be an alias, which is no node class
void (entry instanceof AssembledPattern);
void entry.kind;
void entry.typeName;
```

  Run: `pnpm exec vitest run packages/codegen/src/compiler/__tests__/alias-storages.test.ts`.
  Expected: the file fails (`nodeMap.entries` is undefined, or the import fails).

- [ ] **Step 3: Write the decided shapes in `node-map.ts`.**
  - Add `KindIdentityBase`. Move the identity fields and the five name getters, as § The decided shapes lists them, out of `AssembledNodeBase` into it, with a constructor that assigns each `KindIdentity` field.
  - `AssembledNodeBase extends KindIdentityBase`. Its constructor now starts with `super(kindIdentityOf(kind, { ...opts, annotations: rule.annotations }));`, and its destructuring of `kindIdentityOf` goes. Add the static `[Symbol.hasInstance]`. Delete the fields `alias` and `aliasStorageNode`. Type `aliasDisplays` as `readonly AssembledAlias[]`.
  - Replace the source patch's `AssembledAlias` (the one with `modelType = 'alias'` and `identity`) with the decided one. Delete `aliasViewOf`.
  - Add `NodeMapEntry`, `StorageCtx`, `storageOf` and `ownsLayout`. Replace `layoutDisplaysOf`, and delete `layoutNodeOf`.

  `storageOf`:

```ts
export function storageOf(entry: NodeMapEntry, ctx: StorageCtx): AssembledNode {
	if (!(entry instanceof AssembledAlias)) return entry;
	const storage = ctx.nodeByKindId.get(entry.storageTypeId);
	if (storage === undefined)
		throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: entry.kind, message: `alias '${entry.kind}': no node has its storage kind id ${entry.storageTypeId}`, details: { alias: entry.kind, storageTypeId: entry.storageTypeId } });
	if (storage instanceof AssembledAlias)
		throw emitShapeFailure({ code: 'alias-storage-is-alias', ownerKind: entry.kind, message: `alias '${entry.kind}': its storage '${storage.kind}' is itself an alias`, details: { alias: entry.kind, storage: storage.kind } });
	return storage;
}
```

  `emitShapeFailure` comes from `../diagnostics/emit-diagnostics.ts`. If importing it into `node-map.ts` makes an import cycle that fails at run time, stop (Stop rule 1).

- [ ] **Step 4: Rename the node map field.** In `compiler/types.ts` `NodeMap`, apply § The decided shapes (`entries`, and `nodeByKindId` of `NodeMapEntry`).

- [ ] **Step 5: Assemble makes aliases, and link stamps their storages.**
  - **The main loop.** In `assemble.ts`, declare the map as `Map<string, NodeMapEntry>` (its declared type wherever `ctx.nodes` is created). Put this as the first statement of the main loop over `normalized.normalizedRules`:

```ts
		const aliasStorage = normalized.aliasStorages.get(kind);
		if (aliasStorage !== undefined) {
			if (aliasStorage.kindId === undefined)
				throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: kind, message: `alias '${kind}': its storage '${aliasStorage.name}' has no kind id`, details: { alias: kind, storage: aliasStorage.name } });
			if (variantChildrenByParent.has(kind))
				throw emitShapeFailure({ code: 'alias-variant-parent', ownerKind: kind, message: `alias '${kind}': an alias has no rule of its own, so it has no variant arms, but '${kind}' has variant children`, details: { alias: kind } });
			nodes.set(kind, new AssembledAlias(kindIdentityOf(kind, { ...facts, annotations: renderRule.annotations }), aliasStorage.kindId));
			continue;
		}
```

    - **One source for the id.** Link's `stampSymbolRefKindIds` stamps `kindId` on every `SYMBOL` with a kind entry. A probe of the linked rules on master `039d07599` found it on the storage ref of all 18 aliases (rust `type_identifier` → `identifier` 1, typescript `interface_body` → `object_type` 369, regex `unicode_property_name` → `unicode_property_value` 35, …). Never resolve it again by name.
    - The alias is set in rule order inside the loop, so the map's order is today's.
  - **The kind-id map.** `nodeByKindId` becomes `new Map<number, NodeMapEntry>()`. Its loop keys each entry by `entry.kindId`, aliases included.
  - **`linkAliases`.** In `alias-envelopes.ts`, replace it with:

```ts
export function linkAliases(entries: ReadonlyMap<string, NodeMapEntry>, ctx: StorageCtx): void {
	for (const entry of entries.values()) {
		if (!(entry instanceof AssembledAlias)) continue;
		const storage = storageOf(entry, ctx);
		storage.aliasDisplays = [...storage.aliasDisplays, entry];
	}
}
```

  - **Where it runs.** Put `linkAliases(nodes, { nodeByKindId });` right after the loop that fills `nodeByKindId`, and delete the call to `linkAliasStorages`.
  - **The rule metadata fact.** Delete `aliasStorage` from `dsl/rule-metadata.ts`'s `RuleMetadataShape`, and delete `aliasStorageOf` and its import in `node-map.ts`. In `aliasEnvelopeOf`, the `aliasStorageOf(...)` operand is already gone in the source patch.

- [ ] **Step 6: Check the model files compile.**

```bash
cd …/wt-implement/packages/codegen && npx tsrs --noEmit -p tsconfig.json 2>&1 | python3 -c "import sys,re,collections;c=collections.Counter(re.findall(r'error (TS\d+)',sys.stdin.read()));print(c)"
```

  Expected: errors only of the R1–R8 classes; no error in `node-map.ts` or `types.ts` themselves other than R-classes. Record the count per code in the ledger (the sweep's starting size).

### Task 3: The sweep

- [ ] **Step 1: Split the work.**

```bash
cd …/wt-implement/packages/codegen && npx tsrs --noEmit -p tsconfig.json > /tmp/alias-sweep.txt 2>&1
cd ../tools && npx tsrs --noEmit -p tsconfig.json >> /tmp/alias-sweep.txt 2>&1
```

  Group the errors by file. Hand each Haiku agent a disjoint set of files with § Recipes and § Decided sites verbatim, and the rule "edit only your files; when you change an exported function's or field's type (R5), write its name, file and new type to the shared list `<workspace>/alias-sweep-signatures.md`".

- [ ] **Step 2: Run waves until clean.**
  - After each wave, rerun Step 1's commands.
  - The callers that a changed signature broke are the next wave's work, under the same recipes.
  - Stop the waves when both packages report no errors other than `../typescript/src/portable/table.ts` `"placed"`.
  - Then run `pnpm run type-check:tests` and `npx tsrs --noEmit -p tsconfig.json` in `packages/codegen` once more. Expected: no error except that one, and the `@ts-expect-error` lines of `alias-entry.test-d.ts` all used.

- [ ] **Step 3: Check the sweep did what the recipes say.** Python over the diff against the patch base:
  - every new `storageOf(` call's first argument is an entry variable;
  - no `continue` was added after an `instanceof AssembledAlias` test, other than § Decided sites 2, 5, 6 and 8;
  - no node-keyed map was rekeyed to the storage.

  List any exception and stop (Stop rule 2).

### Task 4: Regen, the generated diff, the first commit

- [ ] **Step 1: Regen.** Run `pnpm run regen:all 2>&1 | tail -30`. Expected: every grammar regenerates and the native builds pass. A throw is Stop rule 1, with the stack.
- [ ] **Step 2: Compare against § Expected generated diff**, including the per-display check of the 10 (python counts the hunks naming each display's kind or type name in every generated file except the two node-model files; expected 0) and the `build-table.ts` key-set check. Any mismatch is Stop rule 4.
- [ ] **Step 3: The first commit.** Commit by pathspec: the source patch, Tasks 1–3, the two test files and every regenerated output. The message names each part, and ends with the `Co-Authored-By` and `Claude-Session` trailers. If the guard refuses, Stop rule 6, with its output. Push (Task 8 Step 4's rule).

### Task 5: node-model.json5 writes a raw alias; its readers refuse its shape

**Files:** `emitters/node-model.ts`, `bindings/input.ts`, `bindings/index.ts`, `tools/src/validate/common.ts`, and every reader the compiler names.

- [ ] **Step 1: Write the alias entry.** In `node-model.ts`, delete `aliasStorage?: string;` from `SerializedNodeBase` and its line in `serializeNode`. Add:

```ts
interface SerializedAlias {
	kind: string;
	modelType: 'alias';
	aliasStorage: string;
	typeName: string;
	irKey: string;
	seated?: true;
	renamedFrom?: string;
	splitFrom?: string;
	variantOf?: string;
}

function serializeAlias(alias: AssembledAlias, storage: AssembledNode): SerializedAlias {
	return {
		kind: alias.kind,
		modelType: 'alias',
		aliasStorage: storage.kind,
		typeName: alias.typeName,
		irKey: alias.irKey!,
		...(alias.seated ? { seated: true } : {}),
		...(alias.renamedFrom === undefined ? {} : { renamedFrom: alias.renamedFrom }),
		...(alias.splitFrom === undefined ? {} : { splitFrom: alias.splitFrom }),
		...(alias.variantOf === undefined ? {} : { variantOf: alias.variantOf })
	};
}
```

  - Add `| SerializedAlias` to `type SerializedNode`, and apply § Decided site 9.
  - `serializeNode` takes `AssembledNode` and returns `Exclude<SerializedNode, SerializedAlias>`, and its switch gets `default: throw new Error(\`node model: '${node.kind}' has model type ${node.modelType}, which serializeNode does not write\`);`.

- [ ] **Step 2: The reader side.** In `bindings/input.ts`:

```ts
export interface NodeModelAlias {
	readonly kind: string;
	readonly modelType: 'alias';
	readonly aliasStorage: string;
	readonly typeName: string;
	readonly irKey: string;
	readonly seated?: true;
	readonly renamedFrom?: string;
	readonly splitFrom?: string;
	readonly variantOf?: string;
}

export type NodeModelEntry<N extends { readonly kind: string }> = N | NodeModelAlias;

export function modelStorageOf<N extends { readonly kind: string; readonly modelType?: string }>(entry: NodeModelEntry<N>, byKind: ReadonlyMap<string, NodeModelEntry<N>>): N {
	if (entry.modelType !== 'alias') return entry as N;
	const storage = byKind.get((entry as NodeModelAlias).aliasStorage);
	if (storage === undefined || storage.modelType === 'alias') throw new Error(`node model: alias '${entry.kind}' names storage '${(entry as NodeModelAlias).aliasStorage}', which is no node entry`);
	return storage as N;
}
```

  - `NodeModelNode.modelType` becomes `Exclude<string, 'alias'>`, and `NodeModelRecord.nodes` holds `NodeModelEntry<NodeModelNode>`.
  - `nodesOf` returns `readonly NodeModelEntry<NodeModelNode>[]`.
  - Export the three from `bindings/index.ts`.
  - **In `slotModelOf`,** build the map `byKind` once. For each entry `n`, the kind and identity fields (`kind`, `seated`, `renamedFrom`, `splitFrom`, `variantOf`) come from `n`. Every other field comes from `const shape = modelStorageOf(n, byKind)`. `aliasStorage` is `n.modelType === 'alias' ? n.aliasStorage : null`.
- [ ] **Step 3: Every other reader.** The same rule applies. `tools/src/validate/common.ts` `ParsedNodeModel.nodes` becomes `ReadonlyArray<NodeModelEntry<ParsedModelNode>>` (with `ParsedModelNode` named out of today's inline type), imported from `@sittir/codegen/bindings`. Then:
  - **TS2339 on a shape field of `NodeModelAlias`:** read it from `modelStorageOf(n, byKind)`, building `byKind` once per function, and keep identity on `n`.
  - **A loop over the entries:** keeps aliases (R7).

  This covers `inventory/index.ts`, `census/hoisted.ts`, `census/spelled-trivia.ts` and any reader the compiler names.
- [ ] **Step 4: Type-check, regen, diff and commit.** Run `npx tsrs` in codegen and tools (expected: clean), then `pnpm run regen:all`. Expected: `node-model.json5` and `node-model-portable.json5` change only as § Expected generated diff says. Commit by pathspec and push.

### Task 6: Tests and rows

- [ ] **Step 1: Run the suite.** `pnpm test > /tmp/alias-suite.txt 2>&1; tail -40 /tmp/alias-suite.txt`.
- [ ] **Step 2: Re-express each failure that pins `content()` on the 8.**
  - A read `x.content()` becomes `x.$text`.
  - A build `f.typeIdentifier({ content: f.identifier('a') })` becomes `f.typeIdentifier('a')`.
  - An expected kind `identifier` under the alias becomes the alias's own kind.
  - The candidate files are:
    - `packages/rust/tests/identity.test.ts`, `whitespace-trivia.test.ts`;
    - `packages/typescript/tests/alias-envelope-identity.test.ts`, `alias-envelope-rebuilt-alone.test.ts`, `nested-child-options.test.ts`, `own-text-leaf-affix.test.ts`, `parsed-with.test.ts`;
    - `packages/codegen/src/emitters/__tests__/render-module-emit.test.ts`. Its envelope cases around line 800 expect `envelope-holds-visible-kind`, and the `TypeIdentifierNode` envelope case becomes the same assertion on `match_pattern`.
  - Test fixtures that build a `NodeMap` follow R1 (`entries:`).
  - List every changed expectation in the PR body (file, test, before → after). Any other failure is Stop rule 3.
- [ ] **Step 3: Add the rows** in `packages/typescript/tests/alias-identity.test.ts` and `packages/rust/tests/alias-identity.test.ts`. Run each in both storages (`describe.each(['object', 'arena'])`, with the engine options `alias-envelope-identity.test.ts` uses).
  - **Each of the 8** reads `$text`, builds from text (`f.<factory>('a')`), and round-trips: parse → rebuild → render equals the source, with the same kinds as the parse.
  - **Relaxed keyword (typescript):** `a.type` reads the property as `property_identifier` with `$text` `type`, and rebuilds the same.
  - **Reserved words at a site (typescript):**
    - `a.class` builds `member_expression` with property `class` (a `properties` site);
    - `property_identifier('class')` at a `global` site of `property_identifier` is refused with the reserved-word error the neighbouring tests expect;
    - the bare builder `f.propertyIdentifier('class')` accepts.
  - **Flat display output:** for `interface_body` (typescript) and `method_declaration` (rust), the render of a parse equals the render of its storage kind's parse with only the kind name changed.
- [ ] **Step 4: Run the suite again.** Expected: all green. A new failure is isolated with a WIP commit and `git switch --detach 0e0f42e97`, never a stash.
- [ ] **Step 5: Commit** the tests and rows by pathspec, and push.

### Task 7: Native (`content =` kept, `wraps_hidden` gone)

The source patch already removes `wraps_hidden` from `sittir-core` (`read.rs`, `engine.rs`, `query.rs`) and from `sittir-node-macros` (`attrs.rs`, `expand.rs`, `hydrate.rs`). The `content =` route stays: the 2 supertype envelopes use it.

- [ ] **Step 1:** `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`, `cargo test --workspace --no-default-features`. Expected: all pass, including `query::tests::an_envelope_slot_is_the_hidden_rule_it_wraps`.
- [ ] **Step 2:** Python counts `content = content` in `rust/crates/sittir-python/src/render/node.rs` and `rust/crates/sittir-rust/src/render/node.rs`. Expected: each ≥ 1. `wraps_hidden` appears 0 times in `rust/crates`. Commit only if a gate needed a fix.

### Task 8: Glossary, gates, Codex, PR

- [ ] **Step 1: Glossary,** through `mcp__infigraph__doc_entry` with `path` = the worktree and `apply=true`.
  - `rekey` `AssembledAlias` → `AssembledSupertypeEnvelope`, then `replace` its body: "An alias over a hidden supertype (python `as_pattern_target`, rust `closure_parameter`). It is an envelope with one `content` slot holding the supertype; its model type is `supertypeEnvelope`."
  - `replace` `aliasEnvelopeStorages`: "Maps each alias over a visible kind to its one storage. An alias over a supertype is left out and stays an `AssembledSupertypeEnvelope`, and an alias with several storages is the `alias-envelope-storage-count` diagnostic."
  - `create` each of the following:
    - `KindIdentityBase`: a kind's identity, its names and their derived names, with no shape.
    - `KindIdentity`, `KindIdentityCtx` and `kindIdentityOf`: builds them, and is shared by every node and alias.
    - `AssembledAlias` (new): an alias over a visible kind, holding its identity and its storage's kind id.
    - `NodeMapEntry`.
    - `StorageCtx` and `storageOf`: the one way from an entry to the node that holds its shape.
    - `ownsLayout`: an entry that has its own native layout (a node, or an alias over a fixed-text leaf).
    - `linkAliases`: stamps each storage's `aliasDisplays`.
    - `NodeModelAlias`, `NodeModelEntry` and `modelStorageOf`: the reader side.
    - `wordLeafKinds`.
    - `refuseVisibleContent`.
  - `replace` `layoutDisplaysOf`. `delete` each of the following that has an entry: `layoutNodeOf`, `copyAliasEnvelopeBodies`, `linkAliasStorages`, `aliasStorageOf`, `aliasPatternLeaf`, `placedAlias`, `UnreservedWordFactory`, `unreservedWordFactory`, `slotUnreservedAliases`, `refuseSharedRowContent`, `emitPlacedAliasFactory`, `emitUnreservedWordFactory`.
  - Search `scope="docs"` for each deleted name, and `edit` the prose that names it.
  - Run `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`. Expected: the count of undocumented keys does not rise.
  - Commit by pathspec (`docs/glossary/`) and push.
- [ ] **Step 2: Gates on the final head.**
  - `pnpm run regen:all` (clean);
  - validate counts in both storages, and `pnpm run validate:history` (§ Expected validation rows);
  - `pnpm test`;
  - `pnpm run type-check`;
  - `pnpm run lint`;
  - Task 7's cargo gates.
- [ ] **Step 3: Codex once:** `/codex:adversarial-review --base 0e0f42e97`. The focus: "sites that take identity from a storage (a `storageOf(...)` result's kind or names reaching an emitted name); node-keyed maps rekeyed to the storage; readers of node-model.json5 that skip `modelStorageOf`; the 8 identifier aliases in both storages". Fix what it confirms, rerun the gates that cover the fix, and commit.
- [ ] **Step 4: Push and open the PR.**
  - Run `gh pr list --head fix/alias-identity`, then `git push origin <full sha>:refs/heads/fix/alias-identity`, then check with `git ls-remote origin fix/alias-identity`.
  - Open the PR unarmed. Its body starts `Owner: sittir-implement` and ends with the generated-with line and the session link. It holds:
    - the example table: `property_identifier`, `method_declaration`, `this_type` and `as_pattern_target`, each with source → read → type → build;
    - **the API rows:**
      - the 8 lose `content()`, their builder takes text, and reads give `$text`;
      - `PortableCallShape` and `FactoryShape` lose `'placed'`;
      - in node-model.json5, an alias entry holds only its identity and `aliasStorage`;
      - model type `'alias'` becomes `'supertypeEnvelope'` for supertype envelopes;
      - the internal `NodeMap.nodes` becomes `entries`;
    - the sweep's size (errors per code at Task 2 Step 6) and the decided sites;
    - the word-only items deleted, and the hidden-storage items kept;
    - the moved `identifier.label` unfit row (same count, new cause);
    - each moved validation row with its cause, and the `validate history` diff;
    - the go, java and csharp inventory, as a note for engine-api's rebase, with those grammars not changed:
      - go: `field_identifier`, `label_name`, `package_identifier`, `type_identifier` ← `identifier`; `type_constraint` ← hidden `_type`, also flat ← `type_elem`;
      - java: `type_identifier`;
      - csharp: `element_binding_expression`, an envelope over the list `arguments`, also flat ← `bracketed_argument_list` (a double entry); `implicit_parameter`, a flat polymorph over `identifier`.
- [ ] **Step 5: Report** to sittir-brainstorm with the PR link, the head sha and the API rows. Tick this plan's steps and update its Status line on the branch.
