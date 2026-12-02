# Alias Identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An alias over a visible kind stops being an envelope. Assemble makes an `AssembledAlias`: the alias's identity and its storage's kind id, and no shape. Link turns each one into the alias's node (`aliasNodeOf`): an `AssembledNode` built on its storage, with the alias's per-kind fields as its own. A typed guard makes every node field either shape (taken from the storage) or per-kind (set by `aliasNodeOf`), so a per-kind field added later fails to compile until it is classified. Today's alias over a supertype is renamed `AssembledSupertypeEnvelope`. The 8 identifier aliases lose `content()`.

**Architecture:**
- **Classification.** `aliasEnvelopeStorages` (normalize) classifies each alias by its storage. A visible storage makes an `AssembledAlias`, a supertype storage an `AssembledSupertypeEnvelope`, and a hidden storage an `AssembledEnvelope`.
- **Assemble and link.** Assemble puts each `AssembledAlias` in the main loop's place for its kind. `linkAliases` then replaces it in `nodeMap.nodes` with `aliasNodeOf(alias, storage)`, finding the storage by `storageTypeId` through `nodeByKindId`.
- **The alias's node** is `Object.create(storage, …)` with every per-kind field as an own property. It shares the storage's slot objects and answers `instanceof` as its storage's class. `nodeMap.nodes` holds alias nodes, never a raw `AssembledAlias`.
- **Deleted:** the body copy (`copyAliasEnvelopeBodies`), the `aliasStorage` rule metadata and the slot-by-slot drift check.
- **node-model.json5** writes an alias entry as `modelType: 'alias'` plus its identity and `aliasStorage` (its storage's kind name). Every reader resolves it through `resolvedModelNodes`.

The diagram shows the classes and the typed guard.

```mermaid
classDiagram
    class AssembledAlias {
      modelType = 'alias'
      identity: KindIdentity
      storageTypeId: number
      kind (getter)
    }
    class AssembledNodeBase {
      shape fields (inherited by an alias's node)
      per-kind fields (own on an alias's node)
      derived getters (read the own per-kind fields through this)
    }
    class AliasNodeOwn {
      every key of every AssembledNode class
      minus AliasNodeShapeKey minus AliasNodeDerivedKey
    }
    AssembledNodeBase <|-- AssembledEnvelope
    AssembledEnvelope <|-- AssembledSupertypeEnvelope
    AssembledAlias ..> AssembledNodeBase : aliasNodeOf(alias, storage) = Object.create(storage, own satisfies AliasNodeOwn)
```

**Tech Stack:** TypeScript (ESM, `.ts` imports), `tsrs`, vitest, Rust (`sittir-core`, `sittir-node-macros`) with cargo, the codegen emitters, `pnpm run regen:all`, `sittir validate`.

**Spec:** `docs/superpowers/specs/2026-09-21-alias-identity-design.md`, the 2026-12-02 amendment and § A.6 (master `239a63650`: the alias's node, with a typed guard over per-kind fields). brainstorm owns the spec text on master. If this plan and the spec disagree, stop and ask (Stop rules).

**Status:** Handed to sittir-implement 2026-12-02. Branch `fix/alias-identity` sits at `0e0f42e97`, with nothing committed.
- **Done in the tree:** Task 0; Task 1; the deletions and the normalize change of Task 2 Steps 2–3.
- **Also in the tree:** the two test files written for the no-view plan. Task 2 Step 1 says what happens to them.
- **Plan history:** written against master `039d07599`, revised for no view (`4e31115ed`), then returned to this form on the user's final choice ("Prototype view + typed guard").

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/{rust,python,typescript,regex,scm}/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-{rust,python,typescript,regex,scm}/src/*`, and the generated `packages/{rust,typescript,python}/tests/nodes.test.ts`. Change the emitter, then run `pnpm run regen:all`.
- **No stash, amend, rebase, revert or force-push. Never `--no-verify`.** Commit by pathspec. Check in one call, then commit in a separate call.
- **No explanatory comments** in `packages/{codegen,common,tools,types}/src`. Each new exported declaration gets a glossary entry in the same PR, through `mcp__infigraph__doc_entry` (op, target, `path` = the worktree, `apply=true`).
- No spec, plan, PR or task numbers in code, comments or docs. No new jargon, and never the word "Wrapper". Call the object for an alias "the alias's node", not a "view": "view" already names a node's run-time surface over its record.
- Use `tsrs` for type-checks, not `tsc`. grep inside a Bash command is blocked by a hook: search with Infigraph `search` (`regex=true`), or python.
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- No merge and no arming of the PR without the user's word. The PR body starts with `Owner: sittir-implement`.

## Commits

The pre-commit manifest guard accepts codegen source only together with its regenerated outputs.
- **The first commit lands at the first regen the guard accepts** (Task 5 Step 4). It holds the source patch, Tasks 1–5, and every regenerated output.
- After it, there is one commit per task: Task 6 (tests and rows), Task 7 (only if a native gate needed a fix), and Task 8 (glossary).
- Push after each commit by its literal full sha (Task 8 Step 5's push rule), so CI runs on each.

## Stop rules (the executor makes no judgment calls)

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the line, the full error and the step, when any of these happens:

1. A compiler error that no recipe in this plan names.
2. A test failure that is not on the Task 6 list, or a listed test whose failure is not the one its row describes.
3. A generated diff outside § Expected generated diff.
4. One of the 10 flat displays is not byte-identical where this plan says it must be.
5. A validation number in `validate history` moves without the cause listed in § Expected validation rows.
6. Assemble or `linkAliases` throws (`alias-storage-missing`, `alias-storage-is-alias` or `alias-variant-parent`), or the alias's node is needed somewhere this plan doesn't name.
7. A step's command output differs from its Expected line.
8. A node field this plan's table does not classify, or the guard (Task 2 Step 5) fails for a field.

## The decided shapes

All of these are in `packages/codegen/src/compiler/model/node-map.ts`. The source patch already has `KindIdentity`, `KindIdentityCtx`, `kindIdentityOf` and `AssembledAlias`. Task 2 adds `annotations` to the identity, renames `aliasViewOf` to `aliasNodeOf`, and adds the guard types.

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
	readonly annotations: RuleAnnotations | undefined;
}

export function kindIdentityOf(kind: string, opts: KindIdentityCtx): KindIdentity;

export class AssembledAlias {
	readonly modelType = 'alias' as const;
	readonly identity: KindIdentity;
	readonly storageTypeId: number;
	constructor(identity: KindIdentity, storageTypeId: number);
	get kind(): string;
}

type NodeMemberKey<N> = N extends unknown ? keyof N : never;
export type AliasNodeShapeKey = /* the § Field classification Shape column, as a union of string literals */;
export type AliasNodeDerivedKey = /* the § Field classification Derived column */;
export type AliasNodeOwnKeyOf<N> = Exclude<NodeMemberKey<N>, AliasNodeShapeKey | AliasNodeDerivedKey>;
export type AliasNodeOwn = { readonly [K in AliasNodeOwnKeyOf<AssembledNode>]: unknown };

export function aliasNodeOf(alias: AssembledAlias, storage: AssembledNode): AssembledNode;
```

- **`AssembledAlias` is not an `AssembledNode`** and has no `slots`. `nodeMap.nodes` stays `Map<string, AssembledNode>` and holds alias nodes, never a raw `AssembledAlias`.
- **`aliasNodeOf`** builds one object literal of the per-kind fields `satisfies AliasNodeOwn`. That is the exhaustive check: a missing per-kind key, or a key that isn't per-kind, fails to compile. It returns `Object.create(storage, descriptors)`, with each field writable, enumerable and configurable, typed as `AssembledNode`.
- **Every key listed under Shape or Derived must exist on some node class.** `const aliasNodeKeysExist: [Exclude<AliasNodeShapeKey | AliasNodeDerivedKey, NodeMemberKey<AssembledNode>>] extends [never] ? true : never = true;` in `node-map.ts` enforces that.
- **A field added to any node class later** is per-kind until it is listed under Shape or Derived. `aliasNodeOf`'s `satisfies` then fails until the field is set there or classified.

## Field classification

Every public member of every node class (`AssembledNodeBase` and each subclass in `node-map.ts`), as the source patch has them.
- **Per-kind:** own on the alias's node, set by `aliasNodeOf`.
- **Shape:** inherited from the storage.
- **Derived:** a getter that reads only per-kind fields through `this`, so on the alias's node it already gives the alias's value, and `aliasNodeOf` sets nothing.

| member (class) | class | value on the alias's node |
|---|---|---|
| `kind`, `kindEntry`, `seated`, `ownSurface`, `renamedFrom`, `splitFrom`, `variantOf`, `display`, `typeName`, `factoryName`, `hidden`, `irKey` (base) | per-kind | the alias's identity |
| `annotations` (base getter over the rule) | per-kind | the alias's own rule annotations (`identity.annotations`) |
| `ruleMetadata` (base getter over the rule) | per-kind | `undefined` |
| `typeKey`, `builderPath`, `builderPathAlternates` (base; ir-surface writes them per kind later) | per-kind | `undefined` |
| `alias`, `aliasStorageNode`, `aliasDisplays` (base) | per-kind | the raw alias, the storage, `[]` |
| `userFacing`, `factoryInline`, `triviaInterior`, `foldsFixedWord`, `grammarRoot` (base; set per kind by later passes) | per-kind | `true`, `false`, `false`, `false`, `false` |
| `externalRole` (base) | per-kind | `undefined` |
| `variantChildKinds` (compound) | per-kind | `[]`. Assemble refuses an alias that has variant children (`alias-variant-parent`), so `[]` is always the display's own value. |
| `kindId`, `surfaceHidden`, `rawFactoryName`, `configTypeName`, `fromInputTypeName`, `fromFunctionName` (base getters; enum overrides `rawFactoryName` and `fromFunctionName` over `typeName`) | derived | the alias's, through `this` |
| `wordMatcher`, `modelType`, `endTerminals`, `leadingTerminals`, `parameterless`, `argumentOptional`, `storage`, `slots`, `stampExpression`, `diagnosticRule`, `transparent`, `unit` (base) | shape | the storage's |
| `simplifiedRule`, `renderRule`, `fullForm`, `delimited`, `delimiterFacets`, `delimiterPreference`, `freeText`, `delimiterOf`, `configSlots`, `sittingBeside`, `soleSlot`, `keywordConstructibleText`, `innerSite`, `innerGaps` (compound) | shape | the storage's |
| `immediate` (lexed pattern, leaf, enum), `arms` (polymorph), `aliasTypeId` (supertype envelope), `tokenized` (leaf) | shape | the storage's |
| `pattern`, `textPattern`, `fixedLiteralText` (pattern) | shape | the storage's (`leafTextPatterns` keys the display to its storage's pattern) |
| `resolvedKind`, `resolvedKindId`, `text`, `unbuildable` (keyword, punctuation) | shape | the storage's |
| `resolvedKinds`, `resolvedKindIds`, `resolvedByText`, `literalMembers`, `values`, `members` (enum) | shape | the storage's |
| `transitiveParseKinds`, `optionDefaultArm`, `subtypes`, `declared`, `subtypeNames`, `variantSubtypes`, `defaultVariantSubtype`, `optionDefaultSubtype`, `subtypeParseNames`, `subtypeRestampPairs` (supertype) | shape | the storage's. A supertype is never an alias's storage. |
| `elements`, `separatorRule`, `separatorTokenArms`, `leadingDelimiter`, `trailingDelimiter`, `resolvedDelimiterArm`, `resolvedSeparatorArm`, `separatorCandidateKindNames`, `nonEmpty`, `terminatedSeparator`, `singleElementNeedsTrailing`, `separator` (list) | shape | the storage's |

The table's per-kind rows hold A.6's display-site facts as follows:
- **Memberships** are kind-keyed: the supertype node's `subtypes`, resolved by name from the supertype rule, and the `parentAliasedKinds`/`visibleAliasTargets` tables. None is a field of the alias's node.
- **Variant parents:** `variantOf` and `variantChildKinds`, both per-kind.
- **Supertype rows** are kind-keyed on the supertype node, and read the member's node by its kind name.
- **Claims:** `displayClaimedIds` reads `kindId`, which is derived from the own `kindEntry`. Bindings claims are keyed by kind name.

A shape-class pass that writes a field onto the alias's node (for example `fullForm`, written by kind) creates an own property with the same value as the storage's. That is allowed, and Task 4 Step 2's rows check the values match.

## Expected generated diff

- **The 8 identifier aliases become identifier-shaped leaves:** rust `type_identifier`, `field_identifier`, `shorthand_field_identifier`; typescript `type_identifier`, `property_identifier`, `statement_identifier`, `shorthand_property_identifier`, `shorthand_property_identifier_pattern`.
  - Their native struct is `identifier`'s with a `displays` list.
  - Their factory takes text, and their type has `$text` and no `content`.
  - Their `#[node(..., display, content = content)]` line is gone.
  - `test-fixtures.json` and `render-bodies.json` change for these kinds only.
- **The 2 supertype envelopes keep their native `content =` route,** and only `wraps_hidden` leaves their attribute lines: python `as_pattern_target`, rust `closure_parameter`. Their node-model `modelType` changes from `'alias'` to `'supertypeEnvelope'`.
- **The 10 flat displays are byte-identical** to `0e0f42e97` in every generated file except `node-model.json5` and `node-model-portable.json5`:
  - rust `method_declaration`, `signature_method_declaration`, `crate_visibility_modifier`, `self_module`;
  - typescript `interface_body`, `this_type`;
  - python `format_expression`, `method_declaration`, `names`;
  - regex `unicode_property_name`.
- **In the two node-model files, each of the 18 becomes** `{ kind, modelType: 'alias', aliasStorage, typeName, irKey, … }`, with only identity fields.
- **No `ir` key appears or goes for any of the 18.** Check with python: for each grammar, the set of keys in `packages/<lang>/src/factories/build-table.ts` that name one of the 18 (camelCase) is the same at `0e0f42e97` and after the regen. Today typescript has `interfaceBody` and `thisType`, and none of the 8. If one of the 8 gains a key, that's an API change for the user: Stop rule 3.
- **`shownAs` is byte-identical** in every node-model entry. It sits only on a storage that never parses under its own name, and none of the 18 storages is one.
- **Every other kind is byte-identical** in every grammar, scm included.
- **`grammar-diagnostics.json`:** the typescript `identifier.label` unfit row keeps its count, with a new cause: the vocabulary's `SubKindOf<V.Identifier,'$value'>`. No other diagnostic changes.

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
- [x] The `../typescript/src/portable/table.ts` `"placed"` error is stale generated output from base. Task 5's regen removes it; don't touch it.

### Task 2: The alias's node, its guard, and link

**Files:** `compiler/model/node-map.ts`, `compiler/alias-envelopes.ts`, `compiler/assemble.ts`, `dsl/rule-metadata.ts`, `compiler/__tests__/alias-storages.test.ts`, `compiler/model/__tests__/alias-node.test-d.ts` (new), and `compiler/model/__tests__/alias-entry.test-d.ts` (delete).

- [ ] **Step 1: The test files from the no-view plan.**
  - **Delete** `packages/codegen/src/compiler/model/__tests__/alias-entry.test-d.ts`. Its rows assume an alias in the node map; Step 4's `alias-node.test-d.ts` replaces it.
  - **Rewrite** `packages/codegen/src/compiler/__tests__/alias-storages.test.ts` as:

```ts
import { describe, expect, it } from 'vitest';
import { grammarPackage } from '../../grammars.ts';
import { compileGrammar } from '../compile.ts';

const { nodeMap } = await compileGrammar({ package: grammarPackage('typescript') });

describe("an alias over a visible kind is the alias's node: its storage under its own identity", () => {
	const aliasNode = nodeMap.nodes.get('interface_body')!;
	const storage = nodeMap.nodes.get('object_type')!;

	it('shares its storage slot objects', () => {
		expect(aliasNode.slots).toBe(storage.slots);
		expect(Object.getPrototypeOf(aliasNode)).toBe(storage);
	});

	it('keeps its own kind, kind id and names', () => {
		expect(aliasNode.kind).toBe('interface_body');
		expect(aliasNode.kindId).toBe(aliasNode.kindEntry?.id);
		expect(aliasNode.kindId).not.toBe(storage.kindId);
		expect(aliasNode.typeName).not.toBe(storage.typeName);
		expect(aliasNode.alias?.kind).toBe('interface_body');
		expect(aliasNode.alias?.storageTypeId).toBe(storage.kindId);
		expect(aliasNode.aliasStorageNode).toBe(storage);
		expect(storage.aliasDisplays).toContain(aliasNode);
	});

	it('answers as its storage class', () => {
		expect(aliasNode instanceof (storage.constructor as abstract new (...args: never[]) => unknown)).toBe(true);
		expect(aliasNode.modelType).toBe(storage.modelType);
	});

	it("takes its rule facts from the display's own rule", () => {
		expect(aliasNode.ruleMetadata).toBeUndefined();
		expect(aliasNode.annotations).toBe(aliasNode.alias!.identity.annotations);
		expect((aliasNode as { variantChildKinds?: unknown }).variantChildKinds).toEqual([]);
	});

	it('makes the identifier aliases nodes of identifier', () => {
		const identifier = nodeMap.nodes.get('identifier')!;
		for (const kind of ['type_identifier', 'property_identifier', 'statement_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern'])
			expect(nodeMap.nodes.get(kind)!.aliasStorageNode).toBe(identifier);
	});
});
```

  Run: `pnpm exec vitest run packages/codegen/src/compiler/__tests__/alias-storages.test.ts`.
  Expected: the file fails, with any number of rows red.

- [ ] **Step 2: Rename and extend the alias's node.**
  - In `node-map.ts`, rename `aliasViewOf` to `aliasNodeOf` (its declaration and its one caller in `alias-envelopes.ts`).
  - Add `readonly annotations: RuleAnnotations | undefined;` to `KindIdentity`, and `annotations: opts.annotations,` to `kindIdentityOf`'s returned object (import `RuleAnnotations` with the other rule types if it isn't imported yet). The base constructor's destructuring names its fields one by one and does not take `annotations`, so it needs no change.

- [ ] **Step 3: The guard types.**
  - In `node-map.ts`, add the types of § The decided shapes. `AliasNodeShapeKey` is the union of every member in the table's Shape rows, and `AliasNodeDerivedKey` the union of the Derived row.
  - Add the `aliasNodeKeysExist` constant.
  - Rewrite `aliasNodeOf` as:

```ts
export function aliasNodeOf(alias: AssembledAlias, storage: AssembledNode): AssembledNode {
	const { kind, kindEntry, seated, ownSurface, renamedFrom, splitFrom, variantOf, display, typeName, hidden, factoryName, irKey, annotations } = alias.identity;
	const own = {
		kind,
		kindEntry,
		seated,
		ownSurface,
		renamedFrom,
		splitFrom,
		variantOf,
		display,
		typeName,
		hidden,
		factoryName,
		irKey,
		annotations,
		ruleMetadata: undefined,
		typeKey: undefined,
		builderPath: undefined,
		builderPathAlternates: undefined,
		alias,
		aliasStorageNode: storage,
		aliasDisplays: [],
		userFacing: true,
		factoryInline: false,
		triviaInterior: false,
		foldsFixedWord: false,
		grammarRoot: false,
		externalRole: undefined,
		variantChildKinds: []
	} satisfies AliasNodeOwn;
	const descriptors = Object.fromEntries(Object.entries(own).map(([key, value]) => [key, { value, writable: true, enumerable: true, configurable: true }]));
	return Object.create(storage, descriptors) as AssembledNode;
}
```

  - Run: `cd …/packages/codegen && npx tsrs --noEmit -p tsconfig.json 2>&1 | python3 -c "import sys;[print(l,end='') for l in sys.stdin if 'node-map.ts' in l]"`.
  - Expected: no error in `node-map.ts`.
  - An error naming a member in `satisfies` (missing, or not in `AliasNodeOwn`) means the table and the code disagree: Stop rule 8.

- [ ] **Step 4: The guard's type rows.** Create `packages/codegen/src/compiler/model/__tests__/alias-node.test-d.ts`:

```ts
import type { AliasNodeOwn, AliasNodeOwnKeyOf, AssembledAlias, AssembledBranch, AssembledNode } from '../node-map.ts';

declare const alias: AssembledAlias;
declare function takesNode(node: AssembledNode): void;

// @ts-expect-error an alias has no slots
void alias.slots;
// @ts-expect-error an alias is not a node
takesNode(alias);

type Grown = AssembledNode | (AssembledBranch & { readonly addedFact: string });
declare const own: AliasNodeOwn;
// @ts-expect-error a node field no one classified is per-kind, and aliasNodeOf must set it
const grown: { readonly [K in AliasNodeOwnKeyOf<Grown>]: unknown } = own;
void grown;
```

  - Run the Step 3 tsrs command without the filter.
  - Expected: no error in `alias-node.test-d.ts`, which means each `@ts-expect-error` is used.

- [ ] **Step 5: `linkAliases` builds the alias's node; assemble makes the aliases.**
  - **Replace `linkAliases` in `alias-envelopes.ts`** (today it uses `aliasViewOf` and searches by `kindEntry.id`) with:

```ts
export function linkAliases(aliases: readonly AssembledAlias[], nodes: Map<string, AssembledNode>, nodeByKindId: Map<number, AssembledNode>): void {
	for (const alias of aliases) {
		const storage = nodeByKindId.get(alias.storageTypeId);
		if (storage === undefined)
			throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: alias.kind, message: `alias '${alias.kind}': no node has its storage kind id ${alias.storageTypeId}`, details: { alias: alias.kind, storageTypeId: alias.storageTypeId } });
		if (storage.alias !== undefined)
			throw emitShapeFailure({ code: 'alias-storage-is-alias', ownerKind: alias.kind, message: `alias '${alias.kind}': its storage '${storage.kind}' is itself an alias`, details: { alias: alias.kind, storage: storage.kind } });
		const aliasNode = aliasNodeOf(alias, storage);
		nodes.set(alias.kind, aliasNode);
		if (aliasNode.kindId !== undefined) nodeByKindId.set(aliasNode.kindId, aliasNode);
		storage.aliasDisplays = [...storage.aliasDisplays, aliasNode];
	}
}
```
  - **In `assemble.ts`:**
    1. Import `AssembledAlias` and `kindIdentityOf` from `./model/node-map.ts`. Replace the `linkAliasStorages` import with `linkAliases`.
    2. Before the main loop, add `const aliases: AssembledAlias[] = [];`.
    3. Put this as the first statement inside the main loop over `normalized.normalizedRules`:

```ts
		const aliasStorage = normalized.aliasStorages.get(kind);
		if (aliasStorage !== undefined) {
			if (aliasStorage.kindId === undefined)
				throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: kind, message: `alias '${kind}': its storage '${aliasStorage.name}' has no kind id`, details: { alias: kind, storage: aliasStorage.name } });
			if (variantChildrenByParent.has(kind))
				throw emitShapeFailure({ code: 'alias-variant-parent', ownerKind: kind, message: `alias '${kind}': an alias has no rule of its own, so it has no variant arms, but '${kind}' has variant children`, details: { alias: kind } });
			aliases.push(new AssembledAlias(kindIdentityOf(kind, { ...facts, annotations: renderRule.annotations }), aliasStorage.kindId));
			continue;
		}
```

    4. Type the `nodeByKindId` map `new Map<number, AssembledNode>()` (it is already), and put these lines right after the loop that fills it. They bring the map back to today's rule order, so emitted output keeps its order:

```ts
	linkAliases(aliases, nodes, nodeByKindId);
	const ordered = [...Object.keys(normalized.normalizedRules).flatMap((kind) => (nodes.has(kind) ? [kind] : [])), ...[...nodes.keys()].filter((kind) => !Object.hasOwn(normalized.normalizedRules, kind))];
	const entries = ordered.map((kind) => [kind, nodes.get(kind)!] as const);
	nodes.clear();
	for (const [kind, node] of entries) nodes.set(kind, node);
```

    5. Delete the `linkAliasStorages(...)` call.
  - **One source for the kind id.** Link's `stampSymbolRefKindIds` stamps `kindId` on every `SYMBOL` with a kind entry. A probe of master's linked rules (`039d07599`) found it on the storage ref of all 18 aliases: rust `type_identifier` → `identifier` 1, typescript `interface_body` → `object_type` 369, regex `unicode_property_name` → `unicode_property_value` 35, …. A missing `kindId` is a defect at that stamp, which the throw makes `alias-storage-missing` (Stop rule 6). Never resolve it again by name.
  - **The rule metadata fact.** In `dsl/rule-metadata.ts`, delete `aliasStorage?: string;` from `RuleMetadataShape`, and delete `export function aliasStorageOf`. Drop its import from `node-map.ts`. The recipe for TS2305/TS2724 "has no exported member 'aliasStorageOf'": delete the import name. A remaining call is Stop rule 1.

- [ ] **Step 6: Check what runs before the aliases' nodes exist.**
  - Python lists every statement in `assemble.ts` between the main loop's end and the `linkAliases(...)` call that names `nodes`.
  - Expected: only the `nodeByKindId` loop. Today a display node existed from the main loop on, so any other pass there would no longer see it: Stop rule 6.

- [ ] **Step 7: Run the tests.** `pnpm exec vitest run packages/codegen/src/compiler/__tests__/alias-storages.test.ts`. Expected: 5 passed.

### Task 3: The rename reaches the remaining compile errors

- [ ] **Step 1: See the errors.** `cd …/packages/codegen && npx tsrs --noEmit -p tsconfig.json 2>&1 | head -60`.
  Expected: `node-model.ts` (`aliasStorage`, `serializeNode`'s missing return), and the `table.ts` `"placed"` line. Task 4 fixes `node-model.ts`.
  - **Recipe for TS2339 `Property 'aliasStorage' does not exist`** on a node (outside `node-model.ts`): the node is an alias's node when `node.alias !== undefined`, and its storage is `node.aliasStorageNode!.kind`. Replace the read with `node.alias === undefined ? undefined : node.aliasStorageNode!.kind`.
  - Any other error is Stop rule 1.

### Task 4: node-model.json5 writes a raw alias; readers resolve it through one helper

**Files:** `emitters/node-model.ts`, `bindings/input.ts`, `bindings/index.ts`, `tools/src/validate/common.ts`, `tools/src/inventory/index.ts`, `tools/src/census/hoisted.ts`, `tools/src/census/spelled-trivia.ts`.

- [ ] **Step 1: Write the alias entry.** In `node-model.ts`:
  - Delete `aliasStorage?: string;` from `SerializedNodeBase`, and the line `...(node.aliasStorage !== undefined ? { aliasStorage: node.aliasStorage } : {}),` in `serializeNode`. Only an alias entry carries the key now, under the same name as today.
  - Add:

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
	const { kind, typeName, irKey, seated, renamedFrom, splitFrom, variantOf } = alias.identity;
	return {
		kind,
		modelType: 'alias',
		aliasStorage: storage.kind,
		typeName,
		irKey,
		...(seated ? { seated: true } : {}),
		...(renamedFrom === undefined ? {} : { renamedFrom }),
		...(splitFrom === undefined ? {} : { splitFrom }),
		...(variantOf === undefined ? {} : { variantOf })
	};
}
```

  - Add `| SerializedAlias` to `type SerializedNode`. In `buildNodeModel`, right after `if (!node) continue;`, add `if (node.alias !== undefined) { nodes.push(serializeAlias(node.alias, node.aliasStorageNode!)); continue; }`.
  - `const serialized` and `serializeNode`'s return type become `Exclude<SerializedNode, SerializedAlias>`. `serializeNode`'s switch gets `default: throw new Error(\`node model: '${node.kind}' has model type ${node.modelType}, which serializeNode does not write\`);`.

- [ ] **Step 2: The shared reader helper.** In `packages/codegen/src/bindings/input.ts`:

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

export function resolvedModelNodes<N extends { readonly kind: string; readonly modelType?: string }>(entries: readonly NodeModelEntry<N>[]): readonly (N & { readonly aliasStorage?: string })[] {
	const byKind = new Map(entries.flatMap((entry) => (entry.modelType === 'alias' ? [] : [[entry.kind, entry as N] as const])));
	return entries.map((entry) => {
		if (entry.modelType !== 'alias') return entry as N;
		const alias = entry as NodeModelAlias;
		const storage = byKind.get(alias.aliasStorage);
		if (storage === undefined) throw new Error(`node model: alias '${alias.kind}' names storage '${alias.aliasStorage}', which has no entry`);
		const { modelType: _alias, ...identity } = alias;
		return { ...storage, renamedFrom: undefined, splitFrom: undefined, variantOf: undefined, seated: undefined, ...identity };
	});
}
```

  - `NodeModelRecord.nodes` holds `NodeModelEntry<NodeModelNode>`, as an array or a record.
  - `nodesOf` becomes `const nodesOf = (record: NodeModelRecord): readonly NodeModelNode[] => resolvedModelNodes(Array.isArray(record.nodes) ? record.nodes : Object.values(record.nodes));`.
  - Export `resolvedModelNodes`, `NodeModelAlias` and `NodeModelEntry` from `bindings/index.ts`.

- [ ] **Step 3: Resolve in the tools loader.** In `tools/src/validate/common.ts`:
  - Import `resolvedModelNodes, type NodeModelEntry` from `@sittir/codegen/bindings`.
  - Move `ParsedNodeModel.nodes`' inline element type into `interface ParsedModelNode { … }`, with `aliasStorage?: string;` added. Make the field `nodes?: ReadonlyArray<NodeModelEntry<ParsedModelNode>>`.
  - At the top of `parseNodeModel`, write `const nodes = resolvedModelNodes(model.nodes ?? []);`, and read `nodes` wherever it read `model.nodes`.
  - **Recipe for TS2339 "Property 'X' does not exist on type 'NodeModelAlias'"** at any site reading the parsed or recorded nodes: read them through `resolvedModelNodes(...)` the same way. That covers `inventory/index.ts`, `census/hoisted.ts`, `census/spelled-trivia.ts` and any other site the compiler names.
  - Make `NodeModelNode.modelType` `Exclude<string, 'alias'>` only if Step 4's type row doesn't bite without it.

- [ ] **Step 4: Type-check both packages.**
  - Run `npx tsrs --noEmit -p tsconfig.json` in `packages/codegen` and in `packages/tools`. Expected: no errors except the `table.ts` `"placed"` line.
  - Add to `alias-node.test-d.ts`: `import type { NodeModelAlias } from '../../../bindings/input.ts'; declare const entry: NodeModelAlias; // @ts-expect-error a raw alias entry has no slots` above `void entry.slots;`, then rerun. Expected: no error.

### Task 5: Regen, the generated diff, the audits, the first commit

- [ ] **Step 1: Regen.** `cd …/wt-implement && pnpm run regen:all 2>&1 | tail -30`. Expected: every grammar regenerates and the native builds pass. An emitter throw is Stop rule 1, with the stack.
- [ ] **Step 2: Compare against § Expected generated diff.**
  - Run that section's diff-stat command.
  - For each of the 10 flat displays, python counts the hunks naming its kind or type name in every generated file except the two node-model files. Expected: 0.
  - Run the `build-table.ts` key-set check.
  - A hunk outside the expected kinds is Stop rule 3. A hunk for a flat display is Stop rule 4.
- [ ] **Step 3: The audits.**
  - **Shared slot objects.** These sites write onto slot objects that an alias's node shares with its storage:
    - `emitters/shared.ts` ~589 and ~652 (`storageInfo`);
    - `emitters/render-module.ts` ~455–457 (`backingNodeField`, `backingInnerRequired`, `backingDirectField`);
    - `compiler/model/reserved-wordsets.ts` (`effectiveWordsets`, `checksReserved`);
    - `compiler/model/site-preferences.ts` ~179 and ~239–242 (`optionDefaultArm`, `optionDefaultKind`, `registeredOption`, `storageInfo`);
    - `compiler/model/delimiter-facets.ts` ~62 (`delimiterRole`);
    - `compiler/model/spliced-envelopes.ts` ~8 (`splicedEnvelope`).

    Add this row to `alias-storages.test.ts`, run it, and expect it to pass:

```ts
	it("reads every slot stamp the same through the alias's node and its storage", () => {
		for (const [display, aliasNode] of nodeMap.nodes) {
			if (aliasNode.alias === undefined) continue;
			const held = aliasNode.aliasStorageNode!;
			const stamps = (node: typeof held) => JSON.stringify(node.slots.map((s) => [s.storageInfo, s.effectiveWordsets, s.checksReserved, s.optionDefaultArm, s.optionDefaultKind, s.registeredOption, s.delimiterRole, s.splicedEnvelope]));
			expect(aliasNode.slots, display).toBe(held.slots);
			expect(stamps(aliasNode), display).toBe(stamps(held));
		}
	});
```

  - **Node identity.** These sites rely on node identity. List them in the PR body, and change none of them:
    - `node-map.ts` `layoutNodeOf` (`node.aliasStorageNode`) and `layoutDisplaysOf` (`layoutNodeOf(display) === node`);
    - `render-module.ts` ~615, ~1122, ~1492 and ~4470 (`layoutNodeOf(node) === node`);
    - `render-rules.ts` ~858 and `site-preferences.ts` ~94 (the same test);
    - `render-module.ts` ~3966 and `render-rules.ts` ~1130 (`aliasStorageNode !== undefined` and `=== undefined`);
    - `node-projection.ts` ~174 and `shared.ts` ~686 (`aliasStorageNode`);
    - the node-keyed maps and sets: `render-module.ts` ~3617 and ~3670, `factories.ts` ~2127, `sub-factories.ts` ~238, `ir-surface.ts` ~575 (with `host !== node` at ~327), and `is.ts` ~108 (`parent.node === st`).

    The alias's node is its own object, so each of these sees it apart from its storage, as today's display node was seen.
  - **Own-property readers.** `{ ...node }`, `Object.keys`, `Object.entries` and `Object.assign` miss the inherited fields on an alias's node. Today none of them is applied to an `AssembledNode` in `codegen/src`: the spreads in `render-body.ts`, `flatten.ts`, `link.ts` and `dsl/*` are over rules and bodies. If one reaches an alias's node, Stop rule 6.
- [ ] **Step 4: The first commit.**
  - Commit by pathspec: the source patch, Tasks 1–5, the two test files, the deletion of `alias-entry.test-d.ts`, and every regenerated output. The message names each part and ends with the `Co-Authored-By` and `Claude-Session` trailers.
  - If the guard refuses the commit, Stop rule 7, with its output.
  - Push.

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
  - List every changed expectation in the PR body (file, test, before → after). Any other failure is Stop rule 2.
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
- [ ] **Step 2:** Python counts `content = content` in `rust/crates/sittir-python/src/render/node.rs` and `rust/crates/sittir-rust/src/render/node.rs`. Expected: each ≥ 1, and `wraps_hidden` appears 0 times in `rust/crates`. Commit only if a gate needed a fix.

### Task 8: Glossary, gates, Codex, PR

- [ ] **Step 1: Glossary,** through `mcp__infigraph__doc_entry` with `path` = the worktree and `apply=true`. Say "the alias's node" where an entry would say view.
  - `rekey` `AssembledAlias` → `AssembledSupertypeEnvelope`, then `replace` its body: "An alias over a hidden supertype (python `as_pattern_target`, rust `closure_parameter`). It is an envelope with one `content` slot holding the supertype; its model type is `supertypeEnvelope`."
  - `replace` `aliasEnvelopeStorages`: "Maps each alias over a visible kind to its one storage. An alias over a supertype is left out and stays an `AssembledSupertypeEnvelope`; an alias with several storages is the `alias-envelope-storage-count` diagnostic."
  - `create` each of the following:
    - `KindIdentity`, `KindIdentityCtx` and `kindIdentityOf`: a kind's identity facts, shared by every node and alias.
    - `AssembledAlias` (new): an alias over a visible kind, holding its identity and its storage's kind id.
    - `aliasNodeOf`: the alias's node, which is its storage with the alias's per-kind fields as its own, sharing its slot objects.
    - `AliasNodeShapeKey`, `AliasNodeDerivedKey`, `AliasNodeOwnKeyOf` and `AliasNodeOwn`: the classification of every node field, which makes an unclassified field fail to compile.
    - `linkAliases`: puts each alias's node into the node map, found by its storage kind id.
    - `resolvedModelNodes`, `NodeModelAlias` and `NodeModelEntry`: the reader side.
    - `wordLeafKinds`.
    - `refuseVisibleContent`.
  - `delete` each of the following that has an entry: `copyAliasEnvelopeBodies`, `linkAliasStorages`, `aliasStorageOf`, `aliasPatternLeaf`, `placedAlias`, `UnreservedWordFactory`, `unreservedWordFactory`, `slotUnreservedAliases`, `refuseSharedRowContent`, `emitPlacedAliasFactory`, `emitUnreservedWordFactory`.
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
- [ ] **Step 3: Codex once:** `/codex:adversarial-review --base 0e0f42e97`. The focus: "the field classification (a shape field that is really per-kind); slot objects shared between an alias's node and its storage; readers of node-model.json5 that skip `resolvedModelNodes`; the 8 identifier aliases in both storages". Fix what it confirms, rerun the gates that cover the fix, and commit.
- [ ] **Step 4: Push and open the PR.**
  - Run `gh pr list --head fix/alias-identity`, then `git push origin <full sha>:refs/heads/fix/alias-identity`, then check with `git ls-remote origin fix/alias-identity`.
  - Open the PR unarmed. Its body starts `Owner: sittir-implement` and ends with the generated-with line and the session link. It holds:
    - the example table: `property_identifier`, `method_declaration`, `this_type` and `as_pattern_target`, each with source → read → type → build;
    - **the API rows:**
      - the 8 lose `content()`, their builder takes text, and reads give `$text`;
      - `PortableCallShape` and `FactoryShape` lose `'placed'`;
      - in node-model.json5, an alias entry holds only its identity and `aliasStorage`;
      - model type `'alias'` becomes `'supertypeEnvelope'` for supertype envelopes;
    - the field classification table and the Task 5 Step 3 audit lists;
    - the word-only items deleted, and the hidden-storage items kept;
    - the moved `identifier.label` unfit row (same count, new cause);
    - each moved validation row with its cause, and the `validate history` diff;
    - the go, java and csharp inventory, as a note for engine-api's rebase, with those grammars not changed:
      - go: `field_identifier`, `label_name`, `package_identifier`, `type_identifier` ← `identifier`; `type_constraint` ← hidden `_type`, also flat ← `type_elem`;
      - java: `type_identifier`;
      - csharp: `element_binding_expression`, an envelope over the list `arguments`, also flat ← `bracketed_argument_list` (a double entry); `implicit_parameter`, a flat polymorph over `identifier`.
- [ ] **Step 5: Report** to sittir-brainstorm with the PR link, the head sha and the API rows. Tick this plan's steps and update its Status line on the branch.
