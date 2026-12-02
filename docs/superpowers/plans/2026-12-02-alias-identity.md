# Alias Identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An alias over a visible kind stops being an envelope. It becomes an `AssembledAlias`, which holds only its identity and its storage's type id. Every reader sees it through one resolved view: its storage's shape under the alias's own kind id and names. Today's alias over a supertype is renamed `AssembledSupertypeEnvelope`. The 8 identifier aliases lose `content()`. The compiler refuses any site that reads shape from a raw alias.

**Architecture:** `aliasEnvelopeStorages` (normalize) classifies each alias by its storage. A visible storage makes an `AssembledAlias`. A supertype storage stays a `AssembledSupertypeEnvelope`, and a hidden storage stays an `AssembledEnvelope`. Assemble builds one `AssembledAlias` per alias display. `linkAliases` (new, in `alias-envelopes.ts`) then finds each alias's storage node by `storageTypeId` and puts `aliasViewOf(alias, storage)` into `nodeMap.nodes` under the alias's kind, in rule order. The view is `Object.create(storage)` with the identity fields as own properties. It shares the storage's slot objects and answers `instanceof` as its storage's class. Nothing is copied or kept in step: the body copy (`copyAliasEnvelopeBodies`), the `aliasStorage` rule metadata and the slot-by-slot drift check are deleted. node-model.json5 writes an alias as `modelType: 'alias'` plus `storage` and its identity fields. Every reader resolves it through one helper, `resolvedModelNodes`.

The diagram shows the model types after the change.

```mermaid
classDiagram
    class AssembledAlias {
      modelType = 'alias'
      identity: KindIdentity
      storageTypeId: number
      kind (getter)
    }
    class AssembledNodeBase {
      kind, kindEntry, typeName, irKey, ...
      slots
      alias?: AssembledAlias
      aliasStorageNode?: AssembledNode
      aliasDisplays: AssembledNode[]
    }
    class AssembledEnvelope
    class AssembledSupertypeEnvelope {
      modelType = 'supertypeEnvelope'
    }
    AssembledNodeBase <|-- AssembledEnvelope
    AssembledEnvelope <|-- AssembledSupertypeEnvelope
    AssembledAlias ..> AssembledNodeBase : aliasViewOf(alias, storage) = Object.create(storage) + identity
```

**Tech Stack:** TypeScript (ESM, `.ts` imports), `tsrs`, vitest, Rust (`sittir-core`, `sittir-node-macros`) with cargo, the codegen emitters, `pnpm run regen:all`, `sittir validate`.

**Spec:** `docs/superpowers/specs/2026-09-21-alias-identity-design.md` § A.6 (amended 2026-12-02: an alias's shape comes from one resolved view, and a raw alias carries none). brainstorm owns the spec text on master. If this plan and the spec disagree, stop and ask (see Stop rules).

**Status:** Handed to sittir-implement 2026-12-02. Branch `fix/alias-identity` sits at `0e0f42e97` with no WIP commit. The WIP is the source patch (Task 0). Not started.

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/{rust,python,typescript,regex,scm}/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-{rust,python,typescript,regex,scm}/src/*`, and the generated `packages/{rust,typescript,python}/tests/nodes.test.ts`. Change the emitter, then run `pnpm run regen:all`.
- **No stash, amend, rebase, revert or force-push. Never `--no-verify`.** Commit by pathspec. Check in one call, then commit in a separate call.
- **No explanatory comments** in `packages/{codegen,common,tools,types}/src`. Each new exported declaration gets a glossary entry in the same PR, through `mcp__infigraph__doc_entry` (op, target, `path` = the worktree, `apply=true`).
- No spec, plan, PR or task numbers in code, comments or docs. No new jargon, and never the word "Wrapper".
- Use `tsrs` for type-checks, not `tsc`. grep inside a Bash command is blocked by a hook: search with Infigraph `search` (`regex=true`), or python.
- **A failed gate stops the work.** Keep the failing state as it is, with no revert, and report it to sittir-design and sittir-brainstorm.
- No merge and no arming of the PR without the user's word. The PR body starts with `Owner: sittir-implement`.

## Stop rules (the executor makes no judgment calls)

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the line, the full error and the step, when any of these happens:

1. A compiler error that no recipe in this plan names.
2. A test failure that is not on the Task 6 list, or a listed test whose failure is not the one its row describes.
3. A generated diff outside § Expected generated diff.
4. Any of the 10 flat displays is not byte-identical where this plan says it must be.
5. A validation number in `validate history` moves without the cause listed in § Expected validation rows.
6. `linkAliases` throws (`alias-storage-missing` or `alias-storage-is-alias`), or `aliasViewOf` is needed somewhere this plan doesn't name.
7. A step's command output differs from its Expected line.

## The decided shapes (already in the source patch; do not change them)

All of these are in `packages/codegen/src/compiler/model/node-map.ts`:

```ts
export interface KindIdentity {
	readonly kind: string;
	readonly kindEntry: GeneratedKindEntry | undefined;
	readonly seated: boolean;
	readonly ownSurface: boolean;
	readonly renamedFrom: string | undefined;
	readonly splitFrom: string | undefined;
	readonly variantOf: string | undefined;
	readonly display: DisplayStamp;
	readonly typeName: string;
	readonly hidden: boolean;
	readonly factoryName: string | undefined;
	readonly irKey: string;
}

export interface KindIdentityCtx extends KindFacts {
	readonly annotations: AnyRule['annotations'];
	readonly factoryName?: string;
	readonly irKey?: string;
	readonly hidden?: boolean;
	readonly rowless?: RowlessDisplaySource;
}

export function kindIdentityOf(kind: string, opts: KindIdentityCtx): KindIdentity;

export class AssembledAlias {
	readonly modelType = 'alias' as const;
	readonly identity: KindIdentity;
	readonly storageTypeId: number;
	constructor(identity: KindIdentity, storageTypeId: number);
	get kind(): string;
}

export function aliasViewOf(alias: AssembledAlias, storage: AssembledNode): AssembledNode;
```

- **Model types.** `ModelType` no longer has `'alias'`, and `AssembledSupertypeEnvelope.modelType` is `'supertypeEnvelope'`. `AssembledAlias` is not an `AssembledNode` and has no `slots`, so a site that takes one where a node is expected fails to compile. That is the enforcement.
- **What the view sets.** `aliasViewOf` sets these own properties on the view, and everything else is inherited from the storage:
  - the identity fields;
  - `typeKey`, `builderPath`, `builderPathAlternates` and `externalRole` set to `undefined`;
  - `alias` (the raw alias) and `aliasStorageNode` (the storage);
  - `aliasDisplays` set to `[]`, and `userFacing` set to `true`;
  - `factoryInline`, `triviaInterior`, `foldsFixedWord` and `grammarRoot` set to `false`.
- `nodeMap.nodes` stays `Map<string, AssembledNode>`: it holds views, never a raw `AssembledAlias`.

## Expected generated diff

- **The 8 identifier aliases lose their envelope:** rust `type_identifier`, `field_identifier`, `shorthand_field_identifier`; typescript `type_identifier`, `property_identifier`, `statement_identifier`, `shorthand_property_identifier`, `shorthand_property_identifier_pattern`.
  - Their node struct is `identifier`'s, with a `displays` list, and their factory takes text.
  - Their type has `$text` and no `content`, and their `#[node(..., display, content = content)]` line is gone.
  - `test-fixtures.json` and `render-bodies.json` change for these kinds only.
  - The `envelope-holds-visible-kind` refusal never fires.
- **The 2 supertype envelopes keep their native `content =` route,** and only `wraps_hidden` disappears from their attribute lines: python `as_pattern_target`, rust `closure_parameter`. Their node-model `modelType` changes from `'alias'` to `'supertypeEnvelope'`.
- **The 10 flat displays are byte-identical** to `0e0f42e97` in every generated file except `node-model.json5` and `node-model-portable.json5`:
  - rust `method_declaration`, `signature_method_declaration`, `crate_visibility_modifier`, `self_module`;
  - typescript `interface_body`, `this_type`;
  - python `format_expression`, `method_declaration`, `names`;
  - regex `unicode_property_name`.
- **In `node-model.json5`, each of the 10 entries becomes** `{ kind, modelType: 'alias', storage, typeName, irKey, ... }`, with only identity fields, and its `aliasStorage` key goes away.
- **Every other kind is byte-identical** in every grammar (scm included).
- **`grammar-diagnostics.json`:** the typescript `identifier.label` unfit row keeps the same count but has a new cause: the vocabulary's `SubKindOf<V.Identifier,'$value'>`. No other diagnostic changes.

Check, after each regen:

```bash
git diff --stat 0e0f42e97 -- packages/{rust,typescript,python,regex,scm}/src rust/crates packages/*/.sittir
```

## Expected validation rows

Run `pnpm exec tsx packages/cli/src/cli.ts validate counts` with `--node-storage object`, then again with `--node-storage arena`. Then run `pnpm run validate:history`. Compare with the recorded runs for `0e0f42e97` (run them on that commit first, in Task 0, if no record exists).
- No pass count falls.
- A row that rises for one of the 8 identifier aliases is the expected cause ("reads `$text`, builds from text").
- Any other movement is Stop rule 5.

---

### Task 0: Take the branch and apply the WIP

**Files:** none edited by hand.

- [ ] **Step 1: Check out the branch in `wt-implement`.**

```bash
cd /Users/pmouli/GitHub.nosync/refactory-lang/sittir
git -C scratchpad/wt-implement status --short     # must print nothing; otherwise stop
git -C scratchpad/wt-implement switch fix/alias-identity
git -C scratchpad/wt-implement rev-parse HEAD
```
Expected: `0e0f42e97def9d4a79ea8e58e86cb2fd1d15bbba`.

- [ ] **Step 2: Apply the source patch.**

```bash
cd /Users/pmouli/GitHub.nosync/refactory-lang/sittir/scratchpad/wt-implement
git apply --index /Users/pmouli/GitHub.nosync/refactory-lang/sittir/scratchpad/alias-identity-wip-source.patch
git write-tree
```
Expected: no output from `git apply`, and `git write-tree` prints a tree starting `476532d608fb`. Leave it staged; do not commit (the pre-commit manifest guard refuses codegen source without its regen).

- [ ] **Step 3: Confirm to sittir-design and sittir-brainstorm.** Send: "alias WIP applied in wt-implement, tree 476532d608fb…". sittir-design then discards its own copy.

- [ ] **Step 4: Pick the base numbers.**
  - Run `pnpm run validate:history` and take the latest recorded run on master for each storage as the base, and name it in the PR body.
  - If there is no run for one of the storages, ask sittir-brainstorm before going on.

### Task 1: The supertype envelope rename reaches every reader

**Files:**
- `packages/codegen/src/compiler/assemble.ts`
- `packages/codegen/src/emitters/{emit,factories,from,node-model,node-projection,render-module,templates,test,types,wrap}.ts`
- `packages/codegen/src/validate/rule-lookup.ts`
- `packages/codegen/src/bindings/routes.ts`
- `packages/tools/src/validate/reparse-derive.ts`
- `packages/tools/src/emit/factory-source.ts`
- tests named below

- [ ] **Step 1: See the errors.**

```bash
cd /Users/pmouli/GitHub.nosync/refactory-lang/sittir/scratchpad/wt-implement/packages/codegen && npx tsrs --noEmit -p tsconfig.json 2>&1 | head -60
```
Expected: the TS2678/TS2367/TS2345/TS2322 errors at the sites listed in Step 2, plus `aliasStorage` errors in `alias-envelopes.ts` and `node-model.ts`.

- [ ] **Step 2: Apply the recipe for the rename.** For **TS2678 `Type '"alias"' is not comparable`** at a `case 'alias':` line, replace it with `case 'supertypeEnvelope':`. The lines are:
  - `assemble.ts:205`, `emit.ts:330`, `factories.ts:1988`, `factories.ts:3819`;
  - `node-model.ts:272`, `node-projection.ts:92`, `render-module.ts:714`;
  - `templates.ts:568`, `templates.ts:1723`, `test.ts:153`, `test.ts:383`;
  - `types.ts:581`, `wrap.ts:768`, `validate/rule-lookup.ts:64`.

  The `never` errors on the next line (`node-projection.ts:97`, `templates.ts:579`, `templates.ts:1732`, `types.ts:603`) clear by themselves.

- [ ] **Step 3: Apply the recipe for TS2367 `'"alias"' have no overlap`.** Replace `'alias'` with `'supertypeEnvelope'` in the comparison:
  - `from.ts:1043`: `node.modelType === 'alias'` becomes `node.modelType === 'supertypeEnvelope'`.
  - `render-module.ts:3595`: `node.modelType === 'alias' ||` becomes `node.modelType === 'supertypeEnvelope' ||`.

- [ ] **Step 4: Update the serialized model type.** In `node-model.ts`, `interface SerializedCompoundNode`, change `modelType: 'branch' | 'lexedPattern' | 'envelope' | 'polymorph' | 'alias';` to `modelType: 'branch' | 'lexedPattern' | 'envelope' | 'polymorph' | 'supertypeEnvelope';`.

- [ ] **Step 5: Update the string readers the compiler can't see.**
  - **`bindings/routes.ts`:**
    - In `aliasContentSlot`, `node?.modelType === 'alias'` becomes `node?.modelType === 'supertypeEnvelope'`.
    - `TRANSPARENT_MODEL_TYPES` becomes `new Set(['envelope', 'supertypeEnvelope', 'polymorph'])`.
    - Delete `function isLeafAlias` (whole function). In its one caller, `for (const slot of isLeafAlias(input, node) ? [] : slots) {` becomes `for (const slot of slots) {`.
  - **`tools/src/validate/reparse-derive.ts:8`:** `new Set(['list', 'alias', 'envelope'])` becomes `new Set(['list', 'supertypeEnvelope', 'envelope'])`.
  - **`tools/src/emit/factory-source.ts:1073`:** `model.modelTypes[k] === 'alias'` becomes `model.modelTypes[k] === 'supertypeEnvelope'`.

- [ ] **Step 6: Update the test fixtures that name the old model type.**
  - `codegen/src/emitters/overlays/portable/__tests__/read-tests.test.ts:49`: `modelType: 'alias'` becomes `modelType: 'supertypeEnvelope'`.
  - `codegen/src/bindings/__tests__/routes.test.ts` lines 608, 812, 842, 843, 844: `{ modelType: 'alias' }` becomes `{ modelType: 'supertypeEnvelope' }`.
  - `routes.test.ts`, the test `'gives an alias envelope of a leaf no slots: its text is its own value'`:
    - rename it `'gives an alias of a leaf no slots: it is its storage leaf under its own kind'`;
    - replace its `field_name` line with `model.set('field_name', node('field_name', [], { modelType: 'pattern', pattern: '[a-z]+', aliasStorage: 'word' }));`.
    - Its expectation stays `[]`.

- [ ] **Step 7: Check.** Run the Step 1 command again.
  Expected: no error mentions `"alias"`. What remains is `alias-envelopes.ts(69,…)` and `node-model.ts(250/264,…)` (`aliasStorage`), which Tasks 2 and 3 fix.

### Task 2: Classify, link and resolve (compiler)

**Files:**
- `packages/codegen/src/compiler/alias-envelopes.ts`
- `packages/codegen/src/compiler/normalize.ts`
- `packages/codegen/src/compiler/assemble.ts`
- `packages/codegen/src/compiler/types.ts` (the `SimplifiedGrammar` interface)
- `packages/codegen/src/dsl/rule-metadata.ts`
- `packages/codegen/src/compiler/model/node-map.ts`
- `packages/codegen/src/compiler/__tests__/alias-storages.test.ts`

- [ ] **Step 1: Write the failing test.** Replace the whole body of `packages/codegen/src/compiler/__tests__/alias-storages.test.ts` with:

```ts
import { describe, expect, it } from 'vitest';
import { grammarPackage } from '../../grammars.ts';
import { compileGrammar } from '../compile.ts';

const { nodeMap } = await compileGrammar({ package: grammarPackage('typescript') });

describe('an alias over a visible kind is its storage under its own identity', () => {
	const view = nodeMap.nodes.get('interface_body')!;
	const storage = nodeMap.nodes.get('object_type')!;

	it('shares its storage slot objects', () => {
		expect(view.slots).toBe(storage.slots);
		expect(Object.getPrototypeOf(view)).toBe(storage);
	});

	it('keeps its own kind and names', () => {
		expect(view.kind).toBe('interface_body');
		expect(view.typeName).not.toBe(storage.typeName);
		expect(view.alias?.kind).toBe('interface_body');
		expect(view.aliasStorageNode).toBe(storage);
		expect(storage.aliasDisplays).toContain(view);
	});

	it('answers as its storage class', () => {
		expect(view instanceof (storage.constructor as abstract new (...args: never[]) => unknown)).toBe(true);
		expect(view.modelType).toBe(storage.modelType);
	});

	it('makes the identifier aliases views of identifier', () => {
		const identifier = nodeMap.nodes.get('identifier')!;
		for (const kind of ['type_identifier', 'property_identifier', 'statement_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern'])
			expect(nodeMap.nodes.get(kind)!.aliasStorageNode).toBe(identifier);
	});
});
```

Run: `cd …/wt-implement && pnpm exec vitest run packages/codegen/src/compiler/__tests__/alias-storages.test.ts`
Expected: FAIL. Compiling throws, or `view.slots` is not `storage.slots`.

- [ ] **Step 2: Rewrite `alias-envelopes.ts`.**
  - Delete `copyAliasEnvelopeBodies`, `literalBody`, `linkAliasStorages`, `formsShape` and `slotsShape`, plus the imports only they used (`STRING`, `makeRuleMetadata`, `reownRuleIds`, `withKindFacts`, `LinkedRefineForm`, `isUnresolvedRef`, `AssembledNonterminal`).
  - Keep `AliasStorage`, `aliasEnvelopeStorages` (unchanged: the SUPERTYPE `continue` is the classification) and `withAliasEnvelopeEntries`.
  - Add:

```ts
export function linkAliases(aliases: readonly AssembledAlias[], nodes: Map<string, AssembledNode>): void {
	const byTypeId = new Map<number, AssembledNode>();
	for (const node of nodes.values()) if (node.kindEntry !== undefined && node.alias === undefined) byTypeId.set(node.kindEntry.id, node);
	for (const alias of aliases) {
		const storage = byTypeId.get(alias.storageTypeId);
		if (storage === undefined)
			throw emitShapeFailure({
				code: 'alias-storage-missing',
				ownerKind: alias.kind,
				message: `alias '${alias.kind}': no node has its storage type id ${alias.storageTypeId}`,
				details: { alias: alias.kind, storageTypeId: alias.storageTypeId }
			});
		if (storage.alias !== undefined)
			throw emitShapeFailure({
				code: 'alias-storage-is-alias',
				ownerKind: alias.kind,
				message: `alias '${alias.kind}': its storage '${storage.kind}' is itself an alias`,
				details: { alias: alias.kind, storage: storage.kind }
			});
		const view = aliasViewOf(alias, storage);
		nodes.set(alias.kind, view);
		storage.aliasDisplays = [...storage.aliasDisplays, view];
	}
}
```

  Its import from `./model/node-map.ts` becomes `import { aliasContentRefs, aliasViewOf, isAliasEnvelopeKind, type AssembledAlias, type AssembledNode } from './model/node-map.ts';`.

- [ ] **Step 3: Update `normalize.ts`.**
  - Delete the two lines `copyAliasEnvelopeBodies(simplifiedRules, aliasStorages);` and `copyAliasEnvelopeBodies(normalizedRules, aliasStorages);`, and drop `copyAliasEnvelopeBodies` from its import.
  - In the object `normalizeGrammar` returns, add `aliasStorages,`.
  - In `compiler/types.ts`, interface `SimplifiedGrammar`, add `readonly aliasStorages: ReadonlyMap<string, AliasStorage>;` and import the type from `./alias-envelopes.ts`.
  - Fix each TS2741 "property 'aliasStorages' is missing" in a test fixture or other builder of a `SimplifiedGrammar` by adding `aliasStorages: new Map()`.

- [ ] **Step 4: Update `assemble.ts`.**
  1. Import `AssembledAlias` and `kindIdentityOf` from `./model/node-map.ts`. Replace `import { linkAliasStorages } from './alias-envelopes.ts';` with `import { linkAliases } from './alias-envelopes.ts';`.
  2. Before the main loop (`for (const [kind, renderRule] of Object.entries(normalized.normalizedRules)) {`), add `const aliases: AssembledAlias[] = [];`.
  3. Insert this as the first line inside that loop, before `if (ctx.topLevelAliasBodies.has(kind)) continue;`:

```ts
		const aliasStorage = normalized.aliasStorages.get(kind);
		if (aliasStorage !== undefined) {
			const storageEntry = findOwnKindEntry(kindEntries, aliasStorage.name);
			const storageTypeId = aliasStorage.kindId ?? storageEntry?.id;
			if (storageTypeId === undefined)
				throw emitShapeFailure({
					code: 'alias-storage-missing',
					ownerKind: kind,
					message: `alias '${kind}': its storage '${aliasStorage.name}' has no kind id`,
					details: { alias: kind, storage: aliasStorage.name }
				});
			aliases.push(new AssembledAlias(kindIdentityOf(kind, { ...facts, annotations: renderRule.annotations }), storageTypeId));
			continue;
		}
```

  (Import `emitShapeFailure` from `./diagnostics/emit-diagnostics.ts` if it isn't imported yet.)
  4. Immediately before the loop `for (const [kind, rule] of Object.entries(normalized.normalizedRules)) {` that fills `nodeByRuleId`, insert:

```ts
	linkAliases(aliases, nodes);
	const ordered = [...Object.keys(normalized.normalizedRules).flatMap((kind) => (nodes.has(kind) ? [kind] : [])), ...[...nodes.keys()].filter((kind) => !Object.hasOwn(normalized.normalizedRules, kind))];
	const entries = ordered.map((kind) => [kind, nodes.get(kind)!] as const);
	nodes.clear();
	for (const [kind, node] of entries) nodes.set(kind, node);
```

  5. Delete the line `linkAliasStorages(nodes, normalized.refineForms);`.

- [ ] **Step 5: Delete the rule metadata fact.**
  - In `dsl/rule-metadata.ts`, delete `aliasStorage?: string;` from `RuleMetadataShape` and delete `export function aliasStorageOf`.
  - In `node-map.ts`, drop `aliasStorageOf` from the `../../dsl/rule-metadata.ts` import.
  - **Recipe for TS2305/TS2724 "has no exported member 'aliasStorageOf'":** delete that import name. If the site then uses `aliasStorageOf(...)`, stop (Stop rule 1).

- [ ] **Step 6: Drop the alias guard in `readAsItself`.** In `node-map.ts` `readAsItself`, `(display instanceof AssembledSupertypeEnvelope || display?.aliasStorageNode !== undefined)` stays as it is: views carry `aliasStorageNode`. No change.

- [ ] **Step 7: Run the test.**

```bash
pnpm exec vitest run packages/codegen/src/compiler/__tests__/alias-storages.test.ts
```
Expected: 4 passed.

### Task 3: node-model.json5 writes a raw alias; readers resolve it through one helper

**Files:**
- `packages/codegen/src/emitters/node-model.ts`
- `packages/codegen/src/bindings/input.ts`
- `packages/codegen/src/bindings/index.ts` (export)
- `packages/tools/src/validate/common.ts`
- `packages/tools/src/inventory/index.ts`
- `packages/tools/src/census/hoisted.ts`
- `packages/tools/src/census/spelled-trivia.ts`

- [ ] **Step 1: Write the alias entry.** In `node-model.ts`:
  - Delete `aliasStorage?: string;` from `SerializedNodeBase`.
  - Delete the line `...(node.aliasStorage !== undefined ? { aliasStorage: node.aliasStorage } : {}),` in `serializeNode`.
  - Add:

```ts
interface SerializedAlias {
	kind: string;
	modelType: 'alias';
	storage: string;
	typeName: string;
	irKey: string;
	seated?: true;
	renamedFrom?: string;
	splitFrom?: string;
	variantOf?: string;
}

function serializeAlias(alias: AssembledAlias, storage: AssembledNode): SerializedAlias {
	const { kind, typeName, irKey, seated, renamedFrom, splitFrom, variantOf } = alias.identity;
	return {
		kind,
		modelType: 'alias',
		storage: storage.kind,
		typeName,
		irKey,
		...(seated ? { seated: true } : {}),
		...(renamedFrom === undefined ? {} : { renamedFrom }),
		...(splitFrom === undefined ? {} : { splitFrom }),
		...(variantOf === undefined ? {} : { variantOf })
	};
}
```

  - Add `| SerializedAlias` to `type SerializedNode`.
  - In `buildNodeModel`, inside `for (const kind of kinds) {`, right after `if (!node) continue;`, add:

```ts
		if (node.alias !== undefined) {
			nodes.push(serializeAlias(node.alias, node.aliasStorageNode!));
			continue;
		}
```

  - Fix the compile errors this causes in `buildNodeModel`'s later `serialized.factoryShape = …` lines: they now see `SerializedNode` including `SerializedAlias`. Change `const serialized = serializeNode(...)` to `const serialized: Exclude<SerializedNode, SerializedAlias> = serializeNode(...)`, and make `serializeNode`'s return type `Exclude<SerializedNode, SerializedAlias>`.
  - Fix TS2366 at `node-model.ts:250`: `serializeNode` lacks an ending return because its switch no longer covers every model type. Add a final `default: throw new Error(\`node model: '${node.kind}' has model type ${node.modelType}, which serializeNode does not write\`);` to the switch.

- [ ] **Step 2: Write the shared reader helper.** In `packages/codegen/src/bindings/input.ts`:

```ts
export interface NodeModelAlias {
	readonly kind: string;
	readonly modelType: 'alias';
	readonly storage: string;
	readonly typeName: string;
	readonly irKey: string;
	readonly seated?: true;
	readonly renamedFrom?: string;
	readonly splitFrom?: string;
	readonly variantOf?: string;
}

export type NodeModelEntry<N extends { readonly kind: string }> = N | NodeModelAlias;

export function resolvedModelNodes<N extends { readonly kind: string; readonly modelType?: string }>(entries: readonly NodeModelEntry<N>[]): readonly (N & { readonly aliasStorage?: string })[] {
	const byKind = new Map(entries.flatMap((entry) => (entry.modelType === 'alias' ? [] : [[entry.kind, entry as N] as const])));
	return entries.map((entry) => {
		if (entry.modelType !== 'alias') return entry as N;
		const alias = entry as NodeModelAlias;
		const storage = byKind.get(alias.storage);
		if (storage === undefined) throw new Error(`node model: alias '${alias.kind}' names storage '${alias.storage}', which has no entry`);
		const { storage: storageKind, modelType: _alias, ...identity } = alias;
		return { ...storage, renamedFrom: undefined, splitFrom: undefined, variantOf: undefined, seated: undefined, ...identity, aliasStorage: storageKind };
	});
}
```

  - In `NodeModelRecord`, change the `nodes` type to `readonly NodeModelEntry<NodeModelNode>[] | Readonly<Record<string, NodeModelEntry<NodeModelNode>>>`.
  - Change `nodesOf` to: `const nodesOf = (record: NodeModelRecord): readonly NodeModelNode[] => resolvedModelNodes(Array.isArray(record.nodes) ? record.nodes : Object.values(record.nodes));`.
  - Export `resolvedModelNodes`, `NodeModelAlias` and `NodeModelEntry` from `packages/codegen/src/bindings/index.ts` (add them to its existing `./input.ts` export line).

- [ ] **Step 3: Resolve in the tools loader.** In `packages/tools/src/validate/common.ts`:
  - import `resolvedModelNodes, type NodeModelEntry` from `@sittir/codegen/bindings`;
  - in `interface ParsedNodeModel`, give the element type of `nodes?: ReadonlyArray<{ … }>` its own name, `ParsedModelNode` (move the object type into `interface ParsedModelNode { … }`, and add `aliasStorage?: string;`), and make the field `nodes?: ReadonlyArray<NodeModelEntry<ParsedModelNode>>`;
  - in `parseNodeModel`, replace each read of `model.nodes` with `resolvedModelNodes(model.nodes ?? [])`, computed once at the top as `const nodes = resolvedModelNodes(model.nodes ?? []);`.

  **Recipe for any TS2339 "Property 'slots' (or another shape field) does not exist on type 'NodeModelAlias'"** at a site that reads the parsed or recorded nodes: route that read through `resolvedModelNodes(...)` the same way. This covers `inventory/index.ts`, `census/hoisted.ts`, `census/spelled-trivia.ts` and any other site the compiler names.

- [ ] **Step 4: Type-check both packages.**

```bash
cd …/wt-implement/packages/codegen && npx tsrs --noEmit -p tsconfig.json
cd …/wt-implement/packages/tools && npx tsrs --noEmit -p tsconfig.json
```
Expected: no errors. If an error isn't covered by a recipe, Stop rule 1.

### Task 4: The type rows (the compiler refuses a raw alias's shape)

**Files:** create `packages/codegen/src/compiler/model/__tests__/alias-view.test-d.ts`.

- [ ] **Step 1: Write the type rows.**

```ts
import type { AssembledAlias, AssembledNode } from '../node-map.ts';
import type { NodeModelAlias, NodeModelNode } from '../../../bindings/input.ts';

declare const alias: AssembledAlias;
declare const entry: NodeModelAlias;
declare function takesNode(node: AssembledNode): void;
declare function takesModelNode(node: NodeModelNode): void;

// @ts-expect-error an alias has no slots
void alias.slots;
// @ts-expect-error an alias is not a node
takesNode(alias);
// @ts-expect-error a raw alias entry has no slots
void entry.slots;
// @ts-expect-error a raw alias entry is not a resolved model node
takesModelNode(entry);
```

- [ ] **Step 2: Check it.** `cd …/packages/codegen && npx tsrs --noEmit -p tsconfig.json`
  Expected: no errors (each `@ts-expect-error` is used).
  Then remove one `@ts-expect-error` line by hand, rerun, and expect exactly one error (TS2339 or TS2345). Put the line back.
  - If `takesModelNode(entry)` gives no error, `NodeModelNode` accepts `modelType: 'alias'`. Narrow `NodeModelNode.modelType` to `Exclude<string, 'alias'>`; if that doesn't bite either, Stop rule 1.

### Task 5: Regen and the generated diff

- [ ] **Step 1: Regen.**

```bash
cd …/wt-implement && pnpm run regen:all 2>&1 | tail -30
```
Expected: every grammar regenerates, the native builds pass, and the workspace check passes. If an emitter throws, Stop rule 1, with the stack.

- [ ] **Step 2: Compare against § Expected generated diff.**
  - Run the diff-stat command from that section.
  - For each of the 10 flat displays, compare every generated file except the two node-model files with `git diff 0e0f42e97 -- <file>`. Python counts the hunks that name the display's kind or type name; the expected count is 0.
  - Any hunk outside the expected kinds triggers Stop rule 3. A hunk for a flat display triggers Stop rule 4.

- [ ] **Step 3: Check the shared slot objects** (the audit; its findings are listed in the PR body).
  - **Slot writes.** These sites write onto slot objects that a view shares with its storage. For each, run `pnpm exec vitest run packages/codegen/src/compiler/__tests__/alias-storages.test.ts` with an added row asserting the written field is equal when read from the view and from the storage:
    - `emitters/shared.ts:589` `slot.storageInfo = classifyFieldStorageInfo(slot, nodeMap, node)`
    - `emitters/shared.ts:652` `field.storageInfo ??=`
    - `emitters/render-module.ts:455-457` (`backingNodeField`, `backingInnerRequired`, `backingDirectField`)
    - `compiler/model/reserved-wordsets.ts:33,42` (`effectiveWordsets`, `checksReserved`)
    - `compiler/model/site-preferences.ts:179,239-242` (`optionDefaultArm`, `optionDefaultKind`, `registeredOption`, `storageInfo`)
    - `compiler/model/delimiter-facets.ts:62` (`delimiterRole`)
    - `compiler/model/spliced-envelopes.ts:8` (`splicedEnvelope`)

    The row to add, for `interface_body` against `object_type`, is:

```ts
	it('reads every slot stamp the same through the view and the storage', () => {
		for (const [i, slot] of storage.slots.entries()) expect(view.slots[i]).toBe(slot);
		expect(JSON.stringify(view.slots.map((s) => [s.storageInfo, s.effectiveWordsets, s.checksReserved, s.optionDefaultArm, s.delimiterRole, s.splicedEnvelope]))).toBe(
			JSON.stringify(storage.slots.map((s) => [s.storageInfo, s.effectiveWordsets, s.checksReserved, s.optionDefaultArm, s.delimiterRole, s.splicedEnvelope]))
		);
	});
```

  - **Node identity.** These sites rely on node identity; list them in the PR body, and change none of them:
    - `node-map.ts` `layoutNodeOf` (`node.aliasStorageNode`) and `layoutDisplaysOf` (`layoutNodeOf(display) === node`);
    - `render-module.ts:615`, `:1122`, `:1492`, `:4470` (`layoutNodeOf(node) === node`);
    - `render-rules.ts:858` and `site-preferences.ts:94` (same test);
    - `render-module.ts:3966` and `render-rules.ts:1130` (`aliasStorageNode !== undefined`/`=== undefined`);
    - `node-projection.ts:174` and `shared.ts:642` (`aliasStorageNode`);
    - `ir-surface.ts:575` (`new Set<AssembledNode>`, iterated by identity).
  - **Own-property readers.** These miss inherited fields on a view; list them, and if one is reached by a view, Stop rule 6:
    - `{ ...node }` and `Object.keys/entries/assign(node)` in `codegen/src`. Today none is reached by an `AssembledNode` (the spreads in `render-body.ts`, `flatten.ts`, `link.ts`, `dsl/*` are over rules and bodies, not nodes).

### Task 6: Tests and rows

- [ ] **Step 1: Run the suite.**

```bash
cd …/wt-implement && pnpm test > /tmp/alias-suite.txt 2>&1; tail -40 /tmp/alias-suite.txt
```

- [ ] **Step 2: Re-express each failure that pins `content()` on the 8 identifier aliases.** The recipe for a failure reading `x.content()` or building `kind({ content: … })` for one of the 8:
  - a read becomes `x.$text`;
  - a build `f.typeIdentifier({ content: f.identifier('a') })` becomes `f.typeIdentifier('a')`;
  - an expectation of kind `identifier` under the alias becomes the alias's own kind.

  The candidate files are:
  - `packages/rust/tests/identity.test.ts`, `packages/rust/tests/whitespace-trivia.test.ts`;
  - `packages/typescript/tests/alias-envelope-identity.test.ts`, `alias-envelope-rebuilt-alone.test.ts`, `nested-child-options.test.ts`, `own-text-leaf-affix.test.ts`, `parsed-with.test.ts`;
  - `packages/codegen/src/emitters/__tests__/render-module-emit.test.ts` (envelope cases around line 800: their expected codes become `envelope-holds-visible-kind`, and the `TypeIdentifierNode` envelope case is replaced by the same assertion on `match_pattern`).

  List every changed expectation in the PR body (file, test name, before → after). A failure that is not one of these is Stop rule 2.

- [ ] **Step 3: Add the rows** in a new `packages/typescript/tests/alias-identity.test.ts` and `packages/rust/tests/alias-identity.test.ts`. Run each in both storages, with `describe.each(['object', 'arena'])` and the engine options the neighbouring `alias-envelope-identity.test.ts` uses.
  - **Each of the 8 aliases** (in its grammar) reads `$text`, builds from text (`f.<factory>('a')`), and round-trips: parse → rebuild → render equals the source, and the rebuilt kinds equal the parsed kinds.
  - **Relaxed keyword (typescript):** `a.type` reads the property as `property_identifier` with `$text` `type`, and rebuilds the same, in both storages.
  - **Reserved words at a site (typescript):**
    - `a.class` builds `member_expression` with property `class` (a `properties` site);
    - `property_identifier('class')` at a `global` site of `property_identifier` is refused with the reserved-word error the neighbouring tests expect;
    - the bare builder `f.propertyIdentifier('class')` accepts.
  - **Flat display output (both grammars):** for `interface_body` (typescript) and `method_declaration` (rust), the rendered output of a parse equals the rendered output of its storage kind's parse with only the kind name changed.

- [ ] **Step 4: Run the suite again.** Expected: all green. A new failure is isolated with a WIP commit and `git switch --detach 0e0f42e97`, never a stash.

### Task 7: Native (`content =` route kept, `wraps_hidden` gone)

The source patch already removes `wraps_hidden` from `sittir-core` (`read.rs`, `engine.rs`, `query.rs`) and `sittir-node-macros` (`attrs.rs`, `expand.rs`, `hydrate.rs`). Do not remove the `content =` route: the 2 supertype envelopes use it.

- [ ] **Step 1: Run the cargo gates.**

```bash
cd …/wt-implement && cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
cargo test --workspace --no-default-features
```
Expected: all pass, including `query::tests::an_envelope_slot_is_the_hidden_rule_it_wraps`.

- [ ] **Step 2: Confirm the route is still used.** Python counts `content = content` in `rust/crates/sittir-python/src/render/node.rs` and `rust/crates/sittir-rust/src/render/node.rs`. Expected: each count ≥ 1 (`as_pattern_target`, `closure_parameter`), and `wraps_hidden` appears 0 times in `rust/crates`.

### Task 8: Glossary, then the gates

- [ ] **Step 1: Glossary,** through `mcp__infigraph__doc_entry` with `path` = the worktree and `apply=true`.
  - `rekey` `AssembledAlias` → `AssembledSupertypeEnvelope`, then `replace` its body: "An alias over a hidden supertype (python `as_pattern_target`, rust `closure_parameter`). It is an envelope with one `content` slot holding the supertype, and its model type is `supertypeEnvelope`."
  - `replace` `aliasEnvelopeStorages`: "Maps each alias over a visible kind to its one storage. An alias over a supertype is left out and stays an `AssembledSupertypeEnvelope`; an alias with several storages is the `alias-envelope-storage-count` diagnostic."
  - `create` each of the following:
    - `KindIdentity`: a kind's identity facts, with no shape.
    - `kindIdentityOf`: builds them, and is shared by every node constructor and by `AssembledAlias`.
    - `KindIdentityCtx`.
    - `AssembledAlias` (new): an alias over a visible kind, holding its identity and its storage's type id and no shape.
    - `aliasViewOf`: the one resolved view, which is the storage under the alias's identity, sharing its slot objects.
    - `linkAliases`: puts each alias's view into the node map by its storage type id.
    - `resolvedModelNodes`, `NodeModelAlias`, `NodeModelEntry`: the reader side of the same rule.
    - `wordLeafKinds`: the word and its displays, which share one reserved set.
    - `refuseVisibleContent`: an envelope over a visible kind is refused.
  - `delete` each of: `copyAliasEnvelopeBodies`, `linkAliasStorages`, `aliasStorageOf`, `aliasPatternLeaf`, `placedAlias`, `UnreservedWordFactory`, `unreservedWordFactory`, `slotUnreservedAliases`, `refuseSharedRowContent`, `emitPlacedAliasFactory`, `emitUnreservedWordFactory`. Skip any that has no entry.
  - Then run `search` with `scope="docs"` for each deleted name, and `edit` the prose that names it.

```bash
pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys
```
Expected: the undocumented count does not rise above master's.

- [ ] **Step 2: Run the gates, in this order, on the final head.**
  1. `pnpm run regen:all` (expected: clean; then `git status --short` shows only intended files);
  2. `pnpm exec tsx packages/cli/src/cli.ts validate counts --node-storage object`, then with `--node-storage arena`, then `pnpm run validate:history` (compare with § Expected validation rows);
  3. `pnpm test` (all green);
  4. `pnpm run type-check` (no errors);
  5. `pnpm run lint` (no new errors);
  6. the cargo gates of Task 7.

- [ ] **Step 3: Commit by pathspec.** The commit holds the source patch's changes plus Tasks 1–8, with the regenerated outputs staged in the same commit. The pre-commit guard then passes.
  - The message describes each part, as the summary of this plan's Tasks does.
  - It ends with the `Co-Authored-By` and `Claude-Session` trailers.

- [ ] **Step 4: Codex once,** on the final head: `/codex:adversarial-review --base 0e0f42e97`, with the focus "views sharing slot objects; any reader of node-model.json5 that skips resolvedModelNodes; the reorder in assemble; the 8 identifier aliases in both storages". Fix what it confirms, and rerun the gates that cover the fix.

- [ ] **Step 5: Push and open the PR.**
  - Run `gh pr list --head fix/alias-identity` first.
  - Push by the literal full sha: `git push origin <sha>:refs/heads/fix/alias-identity`, then verify with `git ls-remote origin fix/alias-identity`.
  - Open the PR unarmed. Its body starts `Owner: sittir-implement` and ends with the generated-with line and the session link. It holds:
    - the example table: `property_identifier`, `method_declaration`, `this_type` and `as_pattern_target`, each with source → read → type → build;
    - the API rows: the 8 aliases lose `content()`, their builder takes text, and reads give `$text`; `PortableCallShape` loses `'placed'`; `FactoryShape` loses `'placed'`; node-model.json5's `aliasStorage` key becomes `modelType: 'alias'` + `storage`; modelType `'alias'` becomes `'supertypeEnvelope'` for supertype envelopes;
    - each compile error the compiler flagged and how it was fixed (the recipes above, with their sites);
    - the audit lists from Task 5 Step 3;
    - word-only items deleted, and hidden-storage items kept;
    - the moved `identifier.label` unfit row (same count, new cause);
    - each moved validation row with its cause, and the `validate history` diff;
    - `shownAs` keeping the storage id, as a known difference and not a fix;
    - the go, java and csharp inventory as a note for engine-api's rebase, with those grammars not changed:
      - go: `field_identifier`, `label_name`, `package_identifier`, `type_identifier` ← `identifier`; `type_constraint` ← hidden `_type` (also flat ← `type_elem`);
      - java: `type_identifier`;
      - csharp: `element_binding_expression`, an envelope over the list `arguments`, also flat ← `bracketed_argument_list` (a double entry); `implicit_parameter`, a flat polymorph over `identifier`.

- [ ] **Step 6: Report** to sittir-brainstorm, with the PR link, the head sha and the API rows. Then tick this plan's steps and update its Status line on the branch.
