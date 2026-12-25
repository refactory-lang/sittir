# Alias Identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Task 3 (the sweep) is built for Haiku agents: every change is a recipe, every site a recipe can't settle is decided here, and implement reviews each batch.

**Goal:** An alias over a visible kind stops being an envelope.
- **What the node map holds.** For each alias it holds the alias itself, an `AssembledAlias<T>`: its identity, `modelType: 'alias'`, `storageTypeId`, and a lazy `storageNode: T` that looks its storage up by type id.
- **No shape of its own.** The alias has no prototype and holds no shape. Every shape read on a node that may be an alias goes through `storageNodeOf(x)`.
- **How code dispatches on an alias.** Only through `modelType`: each model-type switch has an explicit `alias` case, and model-type comparisons, class tests and shape reads ask `storageNodeOf(x)`.
- **What goes.** Nothing in the node map reaches a storage by name or by an alias field: `aliasStorageOf`, `aliasStorageNode`, `aliasDisplays` and `layoutNodeOf` are all removed. The bindings read node-model.json5, which names kinds and holds no kind ids, so they keep one read by name: a resolved alias node's `aliasStorage`, for the slot names the bindings write on its storage's kind (§ Dispatch removed, the claims row).
- **Renamed.** Today's alias over a supertype becomes `AssembledSupertypeEnvelope`.
- **API.** The 8 word displays are dropped as kinds: the parser and sittir show `identifier` at their sites, and each site's word reference carries its relaxed keywords and reserved wordsets (Task 3c).

**Architecture:**
- **Normalize** (`aliasEnvelopeStorages`) classifies each alias by its storage: a visible storage gives an `AssembledAlias`, a supertype storage an `AssembledSupertypeEnvelope`, and a hidden storage an `AssembledEnvelope`.
- **Assemble's main loop** builds each `AssembledAlias` in rule order, from its identity, its storage type id and the assemble's `nodeByKindId` table, which assemble now creates before the loop.
- **The table is filled** right after `collectAnonymousNodes`, the last pass that adds nodes, with every node, aliases included. Assemble then reads each alias's `storageNode` once, so a missing storage fails at compile time.
- **Groups and layout.** Grouping the aliases by `storageTypeId` gives a storage's display ids. A node owns its native layout when `modelType !== 'alias'`, so the three aliases over a fixed-text leaf take their storage's layout (the user's ruling). Each still keeps its own `AnyNode` unit, so a read by index finds its id (12-05).
- **node-model.json5** writes an alias entry as `modelType: 'alias'`, its identity, and `aliasStorage: "<storage kind>"`. Only `resolvedModelNodes` reads that key. It keeps the key on the resolved alias node, beside its storage's shape, so the bindings' routes take the slot names written on the storage's kind (12-05). Every other resolved node carries `aliasStorage: null`.

The diagram shows the types after the change.

```mermaid
classDiagram
    class AssembledAlias~T~ {
      modelType = 'alias'
      storageTypeId: number
      identity fields and the per-kind facts it declares
      get storageNode(): T
      #table: nodeByKindId
    }
    class StorageNode {
      the 11 node classes
    }
    AssembledAlias~T~ ..> StorageNode : storageNode, looked up in nodeByKindId on first read, then kept
    class storageNodeOf {
      x.modelType === 'alias' ? x.storageNode : x
    }
```

**Tech Stack:** TypeScript (ESM, `.ts` imports), `tsrs`, vitest, Rust (`sittir-core`, `sittir-node-macros`) with cargo, the codegen emitters, `pnpm run regen:all`, `sittir validate`.

**Spec:** `docs/superpowers/specs/2026-09-21-alias-identity-design.md`, the 2026-12-02 amendment and § A.6 (master `3bb701a77`). brainstorm owns the spec text. If this plan and the spec disagree, stop and ask (Stop rules).

**Status:** merged as #1350 (`87ef76c4d`), 2026-12-05: Tasks 0–8. Its departures are listed in the PR body. Nothing in this plan is open. Task 8's go, java and csharp inventory goes with engine-api's rebase of the rule library (§ History).
- **The user's rulings this version follows:**
  - `modelType` drives dispatch, and type ids drive lookups;
  - the alias holds its storage node through a generic parameter;
  - class tests are asked of the storage node;
  - `modelType !== 'alias'` replaces `layoutNodeOf`;
  - there is no `Object.create`, and `storageNode` is a lazy getter.

**Appendix:** `docs/superpowers/plans/2026-12-02-alias-identity-class-tests.md` lists every `instanceof` site (recipe R3).

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/{rust,python,typescript,regex,scm}/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-{rust,python,typescript,regex,scm}/src/*`, and the generated `packages/{rust,typescript,python}/tests/nodes.test.ts`. Change the emitter, then run `pnpm run regen:all`.
- **No stash, amend, rebase, revert or force-push. Never `--no-verify`.** Commit by pathspec. Check in one call, then commit in a separate call.
- **Glossary, not comments.** No explanatory comments in `packages/{codegen,common,tools,types}/src`. Each new exported declaration gets a glossary entry in the same PR, through `mcp__infigraph__doc_entry` (op, target, `path` = the worktree, `apply=true`).
- **Naming.** No spec, plan, PR or task numbers in code, comments or docs. No new jargon, and never the word "Wrapper" or "view" for the alias.
- **Tooling.** Use `tsrs` for type-checks, not `tsc`. grep inside a Bash command is blocked by a hook: search with Infigraph `search` (`regex=true`), or python.
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- **The PR.** No merge and no arming of the PR without the user's word. The PR body starts with `Owner: sittir-implement`.

## Commits

The pre-commit manifest guard accepts codegen source only together with its regenerated outputs.
- **The first commit lands at the first regen the guard accepts** (Task 5 Step 3). It holds the source patch, Tasks 1–4 (Tasks 3b and 3c included) and every regenerated output.
- **After it, one commit per task:** Task 6 (tests and rows), Task 7 (the envelope layout fix with its tests, and any fix a native gate needed), Task 8 (glossary). Push each by its literal full sha (Task 8 Step 4's rule).

## Stop rules (the executor makes no judgment calls)

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the line, the full error and the step, when any of these happens:

1. A compiler error matches no recipe in § Recipes.
2. A site matches a recipe's "else": an `instanceof` that is neither bare nor narrowed-then-used, a write to a shape member through a node that may be an alias (R5), or a comparison or switch the recipes don't cover. Or a site in § Dispatch removed no longer reads as quoted.
3. A test fails that is not on the Task 6 list, or a listed test fails for a reason other than its row's.
4. The generated diff has a hunk outside § Expected generated diff, or one of the 7 flat displays that keep their output is not byte-identical (ids mapped) where that section says it must be.
5. A validation number in `validate history` moves without a cause listed in § Expected validation rows.
6. A step's command output differs from its Expected line.
7. Assemble throws (`alias-storage-missing`, `alias-storage-is-alias`, `alias-variant-parent`), or a `storageNode` read throws anywhere.
8. A TS2339 on `AssembledAlias` names a member listed in § What the alias declares: the class lacks a member this plan says it has. Or one of the 10 aliases needs a value, for a declared member no pass writes, other than the one that section gives. Or a TS2540 names a member the section doesn't list as written.
9. A probe of `this_type`, `self_module` or `crate_visibility_modifier` (Task 6 Step 3) fails, read or built, in either storage. Report the error, and don't put a branch back.

## The decided shapes

These go in `packages/codegen/src/compiler/model/node-map.ts`. `KindIdentity`, `KindIdentityCtx` and `kindIdentityOf` stay as the source patch has them, with `annotations` added.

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

export type ModelType = /* today's members */ | 'alias';

export type StorageNode =
	| AssembledBranch | AssembledLexedPattern | AssembledEnvelope | AssembledPolymorph | AssembledSupertypeEnvelope
	| AssembledPattern | AssembledKeyword | AssembledPunctuation | AssembledEnum | AssembledSupertype | AssembledList;

export class AssembledAlias<T extends StorageNode = StorageNode> {
	readonly modelType = 'alias' as const;
	readonly kind: string;
	readonly kindEntry: GeneratedKindEntry | undefined;
	readonly seated: boolean;
	readonly ownSurface: boolean;
	readonly renamedFrom: string | undefined;
	readonly splitFrom: string | undefined;
	readonly variantOf: string | undefined;
	readonly display: DisplayStamp;
	typeName: string;
	readonly hidden: boolean;
	factoryName: string | undefined;
	irKey: string;
	readonly annotations: RuleAnnotations | undefined;
	typeKey: string | undefined = undefined;
	builderPath: /* the base's type */ | undefined = undefined;
	builderPathAlternates: /* the base's type */ | undefined = undefined;
	userFacing = true;
	factoryInline = false;
	triviaInterior = false;
	grammarRoot = false;
	externalRole: /* the base's type */ | undefined = undefined;
	readonly variantChildKinds: readonly string[] = [];
	readonly storageTypeId: number;
	readonly #table: ReadonlyMap<number, AssembledNode>;
	#storageNode: T | undefined;

	constructor(identity: KindIdentity, storageTypeId: number, table: ReadonlyMap<number, AssembledNode>) {
		({ kind: this.kind, kindEntry: this.kindEntry, seated: this.seated, ownSurface: this.ownSurface, renamedFrom: this.renamedFrom, splitFrom: this.splitFrom, variantOf: this.variantOf, display: this.display, typeName: this.typeName, hidden: this.hidden, factoryName: this.factoryName, irKey: this.irKey, annotations: this.annotations } = identity);
		this.storageTypeId = storageTypeId;
		this.#table = table;
	}

	get storageNode(): T {
		if (this.#storageNode !== undefined) return this.#storageNode;
		const storage = this.#table.get(this.storageTypeId);
		if (storage === undefined)
			throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: this.kind, message: `alias '${this.kind}': no node has its storage kind id ${this.storageTypeId}`, details: { alias: this.kind, storageTypeId: this.storageTypeId } });
		if (storage.modelType === 'alias')
			throw emitShapeFailure({ code: 'alias-storage-is-alias', ownerKind: this.kind, message: `alias '${this.kind}': its storage kind id ${this.storageTypeId} is another alias`, details: { alias: this.kind, storageTypeId: this.storageTypeId } });
		this.#storageNode = storage as T;
		return this.#storageNode;
	}

	/* the derived getters: kindId, surfaceHidden, rawFactoryName, configTypeName, fromInputTypeName, fromFunctionName */
}

export type AssembledNode = StorageNode | AssembledAlias;

export function storageNodeOf<T extends StorageNode>(node: T | AssembledAlias<T>): T {
	return node.modelType === 'alias' ? node.storageNode : (node as T);
}

// on AssembledNodeBase, inherited by every node class:
static [Symbol.hasInstance]<V>(value: unknown extends V ? V : [Extract<V, { modelType: 'alias' }>] extends [never] ? V : never): boolean {
	return Function.prototype[Symbol.hasInstance].call(this, value);
}

export function fixedTextOfKind(node: AssembledNode | undefined): string | undefined {
	const storage = node === undefined ? undefined : storageNodeOf(node);
	return storage !== undefined && isFixedTextLeaf(storage) ? storage.text : undefined;
}

export interface SeparatorTextCtx {
	readonly nodes: ReadonlyMap<string, AssembledNode>;
}

export function aliasesByStorage(nodeMap: Pick<NodeMap, 'nodes'>): ReadonlyMap<number, readonly AssembledAlias[]>;
```

- **`AssembledAlias` is this class,** the user's `AssembledAlias<K, T extends AssembledNode<K>>`. The source patch's class `AssembledAlias { modelType; identity; storageTypeId }` and the previous version's type alias are both replaced by it.
  - No kind parameter `K`: the node classes take a rule type (`AssembledNodeBase<R>`), not a kind, so nothing binds `K`.
  - It extends nothing, so `x instanceof AssembledBranch` is `false` for an alias. That is why class tests ask `storageNodeOf(x)` (R3).
- **The derived getters are not written twice.** Today `AssembledNodeBase` computes `kindId`, `surfaceHidden`, `rawFactoryName`, `configTypeName`, `fromInputTypeName` and `fromFunctionName` inline from its identity fields. Move each body into a function over `KindIdentity` (for example `kindIdOf(identity)`), and make both classes' getters call it. Enum's two overrides stay on `AssembledEnum`.
- **The class-test guard.** `x instanceof C`, for any node class `C`, is a compile error (TS2860) when `x`'s type includes `AssembledAlias`. The compiler therefore lists every class test R3 must convert.
  - The left side's type is inferred as `V`. If `V` includes `AssembledAlias`, the parameter is `never`; `unknown` and `any` stay accepted.
  - The run-time `instanceof` is unchanged: the body is the default check.
  - A tsrs probe of this signature on master's tree showed TS2860 on a union that includes the alias, with `unknown`, `any` and class narrowing intact.
  - `AssembledAlias` itself extends nothing, so `x instanceof AssembledAlias` is not guarded.
- **`fixedTextOfKind` and `SeparatorTextCtx`** take `AssembledNode`. The fixed text of an alias over a fixed-text leaf is its storage's text, as master's display node held it. This one change settles the TS2345 errors at `node-projection.ts:260`, `refine-emit.ts:53, 58`, `render-module.ts:756, 902, 1308`, `templates.ts:1055` and `types.ts:304, 664`; their call sites don't change.
- **`storageNodeOf`** is the one helper every class test, model-type comparison and shape read asks. Its comparison is the sanctioned dispatch on an alias. The glossary's `storageTargetOf` (a supertype's sole subtype) and `storageKindOfRef` don't collide with it.
- **`aliasesByStorage`** groups the nodes whose model type is `alias` by `storageTypeId`, cached per `NodeMap` in a `WeakMap`. Call it only after assemble returns.
- **Deleted from `AssembledNodeBase`:** the fields `aliasStorageNode` and `aliasDisplays`, and the getter `aliasStorage`. The functions `layoutNodeOf` and `layoutDisplaysOf` are deleted too.

## The lazy `storageNode` and its table

- **The table.** Each alias holds a reference to assemble's `nodeByKindId`: one `Map` object per grammar, which becomes `NodeMap.nodeByKindId`. Only `assemble.ts` writes to it: on master, `assemble.ts:335` is the only `nodeByKindId.set` in source, and test fixtures build their own maps. Assemble creates it before its main loop, so an alias can be built in the loop with a reference to the table that will hold its storage.
- **The first read** looks `storageTypeId` up in the table, keeps the result, and throws `alias-storage-missing` if it's absent (`alias-storage-is-alias` if it's another alias).
- **No read happens before the table is filled.** It is filled right after `collectAnonymousNodes`. Before that point there are only two things:
  - **Assemble's main loop** (master `assemble.ts` 159–299) never reads `nodes`; it only calls `nodes.set`.
  - **`collectAnonymousNodes`** (master 1004–1058) reads `nodes` only through `nodes.has`, which reads no node.

  Every pass that reads a node's shape comes after the fill: `stampWhitespaceBuilders`, `stampDelimiterTokens`, `stampFullForms`, `stampDelimited`, `recordUnguardedDelimiters`, `resolveCollidingNames`, `resolveIrKeys`, `stampSupertypeClosures`, `stampFactoryInline`, the alias-source loop and `markUserFacing`. Task 2 Step 5 checks this on the live tree.
- **A missing storage still fails at compile time.** Right after the fill, assemble reads every alias's `storageNode` once. So a missing storage is a compile-time diagnostic, never a throw at a later emitter.
- **Why the table is filled before the stamping passes, not where it is filled today.** `collectAnonymousNodes` is the last pass that adds nodes, and the fixed-text aliases' storages (`this`, `self`, `crate`) can be nodes it adds. Filling the table earlier would miss them; filling it later would leave the stamping passes reading aliases whose storage can't yet be found.

## What the alias declares

A member that is the alias's own fact is declared on `AssembledAlias`, with its initial value: its identity, what derives from its identity, and what assemble's passes write per kind. A member that is a fact of the storage, derived from its rule or its shape, is not redeclared on the alias, even where a site reads it without knowing whether the node is an alias: that site reads it through `storageNodeOf` (12-05). A member the base lets assemble's passes write is writable on the alias too. The pass writes the alias's own fact, as it wrote master's display node:
- `externalRole` (`assemble.ts` ~407);
- `factoryInline` (`stampFactoryInline`, ~501);
- `userFacing` (`markUserFacing`, ~831, ~834);
- `typeName`, `irKey`, `factoryName` (`resolveCollidingNames` ~903–949; `resolveIrKeys` ~996, ~1006; `ir-surface.ts` ~569);
- `grammarRoot` (~1258);
- `triviaInterior` (`trivia.ts` ~288);
- `typeKey`, `builderPath`, `builderPathAlternates` (`ir-surface`).

| member | on the alias (initial value) |
|---|---|
| `modelType` | `'alias'` |
| `storageTypeId`, `storageNode` | the storage's kind id, and the storage node from the table |
| `kind`, `kindEntry`, `seated`, `ownSurface`, `renamedFrom`, `splitFrom`, `variantOf`, `display`, `typeName`, `factoryName`, `hidden`, `irKey`, `annotations` | the alias's identity |
| `kindId`, `surfaceHidden`, `rawFactoryName`, `configTypeName`, `fromInputTypeName`, `fromFunctionName` | derived from the identity, by the same functions the base uses |
| `typeKey`, `builderPath`, `builderPathAlternates` | `undefined`; ir-surface writes them per kind later |
| `userFacing`, `factoryInline`, `triviaInterior`, `grammarRoot` | `true`, `false`, `false`, `false` |
| `externalRole` | `undefined` |
| `variantChildKinds` | `[]`. Assemble refuses an alias with variant children (`alias-variant-parent`). |

For a member no pass writes, the value holds for all 10 aliases. If one of them needs a different value, that's Stop rule 8.

Every other member of a node class is the storage's shape, and the alias doesn't have it. That includes `unit`: whether a kind is a fixed-text unit is its storage's shape, and `this_type`, `self_module` and `crate_visibility_modifier` read `true` through their keyword storage, as they do on master. It also includes three members the alias once redeclared (12-05):
- `foldsFixedWord`, which assemble derives from the storage's render rule. `from.ts`'s `bareAcceptClosure` and `types.ts`'s `heldBare` read it through `storageNodeOf`.
- `ruleMetadata`, its rule's metadata.
- `delimited`, the storage's delimited verdict. `stampDelimited` skips an alias, as `stampFixedWordFolds` does: the storage's own visit stamps it, and every reader already asks the storage.

The compiler finds each read of one on a node that may be an alias (TS2339), and R5 sends it through `storageNodeOf`. A count by name on master finds about 243 such reads in 58 files (`slots` 228, `argumentOptional` 5, `parameterless` 4, `endTerminals` 2, `diagnosticRule` 2, `leadingTerminals` 1, `transparent` 1), an upper bound; the compiler's list is the work list.

A.6's display-site facts:
- **Memberships:** kind-keyed on the supertype node and tables.
- **Variant parents:** `variantOf` and `variantChildKinds`.
- **Supertype rows:** read the member by kind name.
- **Claims:** read `kindId`, which is derived from `kindEntry`.

## Recipes (the sweep)

`x` is an expression whose type includes `AssembledAlias` (any `AssembledNode`). The appendix lists the R3 sites; the compiler lists the R4 and R5 sites.

- **R1. A switch on `x.modelType`** (the 15 in § Decided sites):
  - The function takes `modelType: ModelType = x.modelType` as its last parameter and switches on it.
  - Add `case 'alias': return f(…same arguments…, (x as AssembledAlias).storageNode.modelType);`.
  - In each other case, bind `const n = x as C | AssembledAlias<C>;`, where `C` is the case's class, and use `n` where the case used the narrowed `x`. `n` is either the node of that class or an alias whose storage is one, so the cast is true for both.
  - Reads on `n` of a member § What the alias declares lists stay on `n`. For any other read, the compiler reports TS2339 on the `AssembledAlias<C>` half, and R5 sends it through `storageNodeOf(n)`, which is typed `C`.
  - A case that passes `n` whole to a helper typed `C` gets TS2345. Widen that helper's parameter to `C | AssembledAlias<C>`, and its body follows R5 the same way. A helper also called with a plain `C` still accepts it.
  - Replace a `default:` with the remaining model types written out, then `default: { const unreachable: never = modelType; throw new Error(\`${String(unreachable)}: no case\`); }`.

  This is the only dispatch on an alias in a switch. Identity comes from the alias and shape from its storage, as on master's display node, and the compiler lists every place that has to choose between them.
- **R2. A comparison `x.modelType === '<m>'` or `!== '<m>'`, where `m` isn't `'alias'`:** it becomes `storageNodeOf(x).modelType === '<m>'`.
- **R3. A TS2860 on `x instanceof C`** (the class-test guard; the appendix's 438 sites are the cross-check):
  - **A bare test,** whose narrowed value is not used after it: `x instanceof C` becomes `storageNodeOf(x) instanceof C`.
  - **A test whose narrowed value is used:** bind `const xStorage = storageNodeOf(x);` just before, named after `x` with the suffix `Storage`, and test `xStorage instanceof C`. Inside the narrowed region, shape reads use `xStorage`, and reads of members § What the alias declares lists stay on `x`.
  - This holds for every node class. A test of `AssembledSupertypeEnvelope` may instead read `x.modelType === 'supertypeEnvelope'`: an alias is never one.
  - **A test whose narrowed value is returned or passed whole** (a list of nodes, an argument): when the value must keep the alias's identity, it is the R1 binding, `x as C | AssembledAlias<C>` after `storageNodeOf(x) instanceof C`. The compiler then reports each consumer that reads its shape.
  - **A left side that may be `undefined`:** `x !== undefined && storageNodeOf(x) instanceof C`.
  - **An appendix site the compiler doesn't list** has a left side whose type excludes the alias, and stays as it is. When that type is `unknown` or `any`, it's Stop rule 2: the guard can't see it, and it could hold an alias at run time.
  - **Anything else** is Stop rule 2.
- **R4. A compile error from adding `AssembledAlias` to the union.**
  - **`AssembledAlias` is not assignable to `never`** (TS2322, TS2345) at an exhaustive `default`, or a function lacks an ending return (TS2366): that's one of § Decided sites' switches, so apply R1.
  - **A `TS2305` import of a deleted name** follows its § Dispatch removed row.
  - **An `AssembledNode` argument meeting a parameter typed only by shape members** (for example `{ readonly slots: …; readonly configSlots?: … }`): pass `storageNodeOf(x)`. On implement's tree these are `factories.ts:1792`, `factory-map.ts:83`, `from.ts:707, 1287`, `overlays/portable/build.ts:327`, `shared.ts:796, 802` and `types.ts:1455, 1468, 1480, 1488, 1541, 1542`.
  - **A function parameter typed with one node class** (for example `AssembledPattern`) that receives `storageNodeOf(x)` after R3 needs no change.
  - **Any other** TS2367, TS2322 or TS2345 naming `AssembledAlias`, `AssembledNode` or `'alias'` is Stop rule 1.
- **R5. A shape read on a node that may be an alias.** TS2339 `Property '<m>' does not exist on type 'AssembledAlias<…>'`, for a member § What the alias declares doesn't list: `x.<m>` becomes `storageNodeOf(x).<m>`. When the same `x` has two or more such reads in one function, bind `const xStorage = storageNodeOf(x);` once and read through it. A write (`x.<m> = …`, or a mutating call on `x.<m>`) is Stop rule 2. A TS2339 for a listed member is Stop rule 8.
- **R6. A cast to a node class** (`x as AssembledC`), which the compiler can't check. On implement's tree there are 19 outside tests: 9 in `from.ts`, 2 each in `templates.ts` and `shared.ts`, and 1 each in `rule-lookup.ts`, `types.ts`, `factory-map.ts`, `node-projection.ts`, `scc.ts` and `node-map.ts`.
  - If the cast value is used only for shape, it becomes `storageNodeOf(x) as AssembledC`.
  - If its identity is used too, it becomes `x as AssembledC | AssembledAlias<AssembledC>`, and R5 follows.
  - `factory-map.ts:97` is the first kind: an alias over a separated list reads the list's shape from its storage.

## Decided sites

**The 15 switches (R1):**
- `validate/rule-lookup.ts` `classify`;
- `emitters/wrap.ts` `dispatchNode`;
- `emitters/emit.ts` `dispatchNodeMapByTaxonomy`;
- `emitters/render-module.ts` `renderTypedKindFn`;
- `emitters/node-model.ts` `serializeNode`;
- `emitters/templates.ts` `emitOne` and `runTemplateEmitter`;
- `emitters/factories.ts` `emitFactoryMapConst`, `builtTypeSurfaceOf`, `constructorSurface` and `dispatchNode`;
- `emitters/types.ts` `collectNodesByCategory`;
- `emitters/test.ts` `emitTests` and `childBareCallArgs`;
- `emitters/node-projection.ts` `isConcreteNodeNode`.

Two of them don't re-dispatch:
- **`serializeNode`:** its `alias` case is `return serializeAlias(n, n.storageNode)`.
- **`renderTypedKindFn`:** it is called only for layout owners, so its `alias` case is `throw new Error(\`${x.kind}: an alias owns no layout\`)`.

## Dispatch removed (the work list)

Every line on master that branches on whether a node is an alias, or reaches its storage by an alias field or by name (tests excluded):

| site (master line) | today | after |
|---|---|---|
| `compiler/alias-envelopes.ts:71, 92, 93` (`linkAliasStorages`) | reads `node.aliasStorage`, stamps `aliasStorageNode` and `aliasDisplays` | deleted with the drift check. Assemble's main loop builds each `AssembledAlias`. |
| `compiler/model/node-map.ts:1112, 1113, 1155` | `aliasStorageNode`, `aliasDisplays`, the `aliasStorage` getter | deleted, together with `aliasStorageOf` and the metadata key |
| `compiler/model/node-map.ts:1485` (`readAsItself`) | `display instanceof AssembledAlias \|\| display?.aliasStorageNode !== undefined` | `display?.modelType === 'supertypeEnvelope' \|\| display?.modelType === 'alias'` |
| `compiler/model/node-map.ts:1729–1734` | `layoutNodeOf`, `layoutDisplaysOf` | deleted |
| `compiler/model/node-map.ts:2291` (`aliasEnvelopeOf`) | `\|\| aliasStorageOf(...) !== undefined` | that operand is deleted. `isAliasEnvelopeKind` stays: it classifies a rule before nodes exist. |
| `compiler/model/render-rules.ts:858` | `layoutNodeOf(node) !== node` | `node.modelType === 'alias'`; its class test follows R3 |
| `compiler/model/render-rules.ts:1130` | `isFixedTextLeaf(node) && node.aliasStorageNode === undefined` | `node.modelType !== 'alias' && isFixedTextLeaf(node)` |
| `compiler/model/site-preferences.ts:94` | `layoutNodeOf(node) === node` | `node === undefined \|\| node.modelType !== 'alias'` |
| `emitters/node-projection.ts:174` (`displayClaimedIds`) | branches on `AssembledAlias` and on `aliasStorageNode` | `node.modelType === 'alias' ? (node.kindId === undefined ? [] : [node.kindId]) : node.modelType === 'supertypeEnvelope' ? [node.aliasTypeId] : []` |
| `emitters/node-projection.ts:321`, `emitters/render-module.ts:3757` | `layoutDisplaysOf(node)` | `(aliasesByStorage(nodeMap).get(node.kindId!) ?? [])`, keeping each one's `kind` as today |
| `emitters/render-module.ts:615, 1122, 1492` | `layoutNodeOf(node) === node` / `!== node` | `node.modelType !== 'alias'` / `=== 'alias'` |
| `emitters/render-module.ts:3966` (`collectFixedLiterals`) | a display over a fixed-text leaf had its own literal accepting its own id | the loop skips `node.modelType === 'alias'`, and a storage's `acceptedIds` gain its aliases' ids: `...(aliasesByStorage(nodeMap).get(ownId) ?? []).flatMap((alias) => alias.kindId === undefined ? [] : [alias.kindId])` |
| `emitters/render-module.ts:4470` (`rustNodeStructName`) | `layoutNodeOf(node)` | `storageNodeOf(node)` |
| `emitters/shared.ts:686` | `target.aliasStorageNode === undefined ? target.resolvedKindId : undefined` | `node.modelType === 'alias' ? undefined : target.resolvedKindId`, with `node` the value's node and `target = storageTargetOf(storageNodeOf(node), nodeMap)` |
| `emitters/node-model.ts:264` | writes `aliasStorage` per node | deleted; `serializeNode`'s `alias` case writes the alias entry (Task 4) |
| `bindings/derive.ts:287` (`resolveKind`) | re-routes an alias through `aliasStorage` by name | deleted |
| `bindings/routes.ts:908` | `claims = envelope?.storage.kind ?? node.aliasStorage ?? kind` | unchanged (12-04, from Task 4 Step 5's check): the bindings' claims are written on the storage kind, so which kind's claims an alias's slots take is shape, read through its storage. Dropping `aliasStorage` here broke 24 routes |
| `bindings/facts.ts:207`, `bindings/input.ts:61, 177` | `aliasStorage` on the resolved model node | kept (`aliasStorage: string \| null`), resolved from the alias entry's `aliasStorage`, for the claims row above |
| `compiler/model/reserved-wordsets.ts` `wordLeafKinds` (source patch) | `word.aliasDisplays` | `[word.kind, ...(aliasesByStorage(nodeMap).get(word.kindId!) ?? []).map((alias) => alias.kind)]` |

- **The two bindings rows** can change what the bindings derive. Task 4 Step 5 checks that they don't. Any difference goes to brainstorm as an exception for the user (Stop rule 4).
- **The node-keyed maps and sets** key by node object: `render-module.ts` ~3617 and ~3670, `factories.ts` ~2127, `sub-factories.ts` ~238, `ir-surface.ts` ~575 (with `host !== node` at ~327), and `is.ts` ~108. An alias is its own object, so they keep it apart from its storage, as today's display node was kept. They don't change.

## Expected generated diff

- **Ids are compared by name.** Task 3c renumbers five rust and typescript alias ids (its table). Every comparison in this section first maps the base's ids through that table.
- **The 8 word displays are gone (Task 3c):** rust `type_identifier`, `field_identifier`, `shorthand_field_identifier`; typescript `type_identifier`, `property_identifier`, `statement_identifier`, `shorthand_property_identifier`, `shorthand_property_identifier_pattern`.
  - **Parser files (rust and typescript):** `.sittir/src/grammar.json` holds `$.identifier` and `alias('<keyword>', $.identifier)` at their sites; `parser.c` loses their alias symbols and renumbers the later aliases; `node-types.json` loses their types and lists `identifier` in their fields.
  - **Removed:** their types, guards, builders (raw, objects, records, `build-table.ts`), `TSKindId` members, native `AnyNode` variants and structs, `render_*` functions, `kind_name_from_id` arms and node-model entries.
  - **Changed:** slot types and value sets that named them name `Identifier`; `options.rs` rows that named #483 or #510 name `identifier`; `test-fixtures.json` and `render-bodies.json` for these sites.
  - **Relaxation (rust, typescript, python):** node-model's `relaxes` table becomes the word slots' `relaxedKeywords` and `reservedWordsets`; `kind_ids.rs`'s `decided_kind` keeps one relaxation arm, the word's. Python's `decided_kind` is byte-identical.
  - The parser files of python, regex and scm are byte-identical.
- **The 3 aliases over a fixed-text leaf move in native:** rust `self_module` over `self` and `crate_visibility_modifier` over `crate`, typescript `this_type` over `this`. In `rust/crates/sittir-{rust,typescript}/src/render/*.rs`:
  - their own fixed-literal leaf is gone: its `render_*` function and its row in the fixed-literal table;
  - their kind ids join their storage token's accepted ids in the storage's own choice. The storage's `AnyNode` variant claims its own id only;
  - each keeps its own `AnyNode` variant, claiming its own id alone (12-05). It becomes an edged unit over `Edges`, as its storage's variant is, and renders through its storage's literal and id. A unit variant stores no id, and the codec writes a variant's first claim. So a position-free read, `engine.read(tree, i)` by index, finds the alias's id only in a variant of its own. Reading picks the variant by the same match over the decided kind, so the read path gains no load.

  Anything else these three move in native is listed in the PR body, and a hunk naming another kind is Stop rule 4. Their TypeScript surface (types, factories, `is`) stays byte-identical.
- **The other 7 flat displays are byte-identical** to `0e0f42e97`, ids mapped, in every generated file except the two node-model files: rust `method_declaration`, `signature_method_declaration`; typescript `interface_body`; python `format_expression`, `method_declaration`, `names`; regex `unicode_property_name`.
- **The 2 supertype envelopes** keep their native `content =` route; only `wraps_hidden` leaves their attribute lines (python `as_pattern_target`, rust `closure_parameter`). Their node-model `modelType` becomes `'supertypeEnvelope'`.
- **In the two node-model files, each of the 10 aliases becomes** `{ kind, modelType: 'alias', aliasStorage, typeName, irKey, … }`, with only identity fields.
- **No `ir` key appears or goes for any of the 10.**
  - Check with python: for each grammar, the set of keys in `packages/<lang>/src/factories/build-table.ts` that name one of the 10 (camelCase) is the same at `0e0f42e97` and after.
  - Today typescript has `interfaceBody` and `thisType`.
  - A gained key is an API change for the user: Stop rule 4.
- **`shownAs` is byte-identical.**
- **Task 3b, in all five native crates:** `render/kind_ids.rs` gains `decided_kind` and loses `RELAXED_KEYWORDS`, `RELAXED_DISPLAYS` and `relaxes`; `render/node.rs`'s `stamp` becomes `kind::decided_kind`; and `lib.rs`'s `EngineGrammar` impl gives `decided_kind` in place of `shows` and `relaxes`. Also:
  - `options.rs`'s `EDGE_SITES`: an arm keyed by a union's shown id splits by its elements' storages (rust 263, typescript 244, python 219, scm 5), as Task 3b Step 4 lists. No other key changes.
  - Typescript, at `string_double`, `string_single`, `template_string` and `template_literal_type`'s `elements`: `parseKindId` 99 becomes 176, and whatever reads it there (Task 3b Step 6).
  - `AnyNode`'s arms for `crate` and `self` (rust) and `this` (typescript) are byte-identical. Rust gains `SelfModule` and `CrateVisibilityModifier`, and typescript gains `ThisType`, as the fixed-text aliases' bullet above gives them (Task 3b Step 7).
- **Every other kind is byte-identical** in every grammar, scm included.
- **`grammar-diagnostics.json`:** typescript's `portable-emit-unfit-slot` row "identifier.label: arm 508 builds through its holder" goes (−1), since typescript no longer claims `identifier.label`.
- **Typescript's portable files** change only by Task 3c's label rows (its API rows).

```bash
git diff --stat 0e0f42e97 -- packages/{rust,typescript,python,regex,scm}/src rust/crates packages/*/.sittir
```

## Expected validation rows

Run `pnpm exec tsx packages/cli/src/cli.ts validate counts --node-storage object`, then the same with `--node-storage arena`, then `pnpm run validate:history`. The base is the latest recorded master run for each storage; name it in the PR body.
- No pass count falls.
- A row keyed by one of the 8 word displays moves to `identifier`, with the cause "the word display is dropped (Task 3c)". The pass counts it moves are compared, not only listed.
- A row that moves for one of the 3 fixed-text aliases is listed with its cause.
- A row at one of the 8 boundaries whose member-keyed arm now fires (Task 3b Step 4) is listed with its source text and that cause.
- A typescript row at a string or template fragment is listed with the cause "the shown id comes from the parser's symbol map" (Task 3b Step 6).
- A rust row at a closure parameter, or a python row at an `as` target, whose content holds a comment is listed with the cause "the content keeps its trivia" (Task 7 Step 3). These rows are compared after Task 7.
- Anything else is Stop rule 5.

---

### Task 0: Take the branch and apply the WIP (done)

- [x] `wt-implement` is on `fix/alias-identity` at `0e0f42e97`, with the source patch applied; `git write-tree` = `476532d608fbdcbe43100322cd0b7f26ad4b7929`.

### Task 1: The supertype envelope rename reaches every reader (done)

- [x] The `'alias'` model-type cases became `'supertypeEnvelope'`, plus the node-model union, the `bindings/routes.ts` sites, the two tools readers and the fixtures.
  - The `../typescript/src/portable/table.ts` `"placed"` error is stale generated output, which Task 5's regen removes.
  - Task 2 adds `'alias'` back to `ModelType` with its new meaning: an alias over a visible kind.

### Task 2: The types, the alias, assemble

**Files:** `compiler/model/node-map.ts`, `compiler/alias-envelopes.ts`, `compiler/assemble.ts`, `dsl/rule-metadata.ts`, `compiler/__tests__/alias-storages.test.ts`, `compiler/model/__tests__/alias-node.test-d.ts`.

- [x] **Step 1: What stays from earlier versions.**
  - **Keep:**
    - `'alias'` in `ModelType`;
    - `StorageNode` (the 11 classes);
    - `storageNodeOf`;
    - `annotations` on `KindIdentity`;
    - the deletions of `layoutNodeOf`, `layoutDisplaysOf`, `aliasStorageNode`, `aliasDisplays`, the `aliasStorage` getter and `aliasStorageOf`;
    - the deletions in `alias-envelopes.ts` (`copyAliasEnvelopeBodies`, `literalBody`, `linkAliasStorages`, `formsShape`, `slotsShape`);
    - the normalize change and `SimplifiedGrammar.aliasStorages`, with its fixture.
  - **Delete:**
    - `AliasNodeShapeKey`, `AliasNodeDerivedKey`, `AliasNodePerKindKey`, `NodeMemberKey`, `AliasNodeOwn` and `aliasNodeKeysExist`;
    - `aliasNodeOf` (and any `aliasViewOf`), `linkAliases`, and the `aliasSites` array with the rule-order rebuild of `nodes` in `assemble.ts`;
    - the type alias `AssembledAlias<T> = Omit<T,'modelType'> & …` and the source patch's class form;
    - `alias-entry.test-d.ts`, if present.
  - **Replace** `alias-storages.test.ts` and `alias-node.test-d.ts` with Step 2's.

- [x] **Step 2: Write the failing tests.** Write `alias-storages.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { grammarPackage } from '../../grammars.ts';
import { compileGrammar } from '../compile.ts';
import { AssembledAlias, aliasesByStorage, storageNodeOf } from '../model/node-map.ts';

const { nodeMap } = await compileGrammar({ package: grammarPackage('typescript') });

describe('an alias over a visible kind is an AssembledAlias', () => {
	const alias = nodeMap.nodes.get('interface_body')!;
	const storage = nodeMap.nodes.get('object_type')!;

	it('has model type alias and finds its storage node by type id', () => {
		expect(alias).toBeInstanceOf(AssembledAlias);
		expect(alias.modelType).toBe('alias');
		if (alias.modelType !== 'alias') return;
		expect(alias.storageNode).toBe(storage);
		expect(alias.storageTypeId).toBe(storage.kindId);
		expect(storageNodeOf(alias)).toBe(storage);
		expect(aliasesByStorage(nodeMap).get(storage.kindId!)).toContain(alias);
	});

	it('keeps its own kind, kind id, names and rule annotations, and no shape', () => {
		expect(alias.kind).toBe('interface_body');
		expect(alias.kindId).not.toBe(storage.kindId);
		expect(alias.typeName).not.toBe(storage.typeName);
		expect(alias.annotations).toBe(nodeMap.normalizedRules!['interface_body']!.annotations);
		for (const storageFact of ['slots', 'ruleMetadata', 'foldsFixedWord', 'delimited']) expect(storageFact in alias).toBe(false);
		expect(Object.getPrototypeOf(alias)).toBe(AssembledAlias.prototype);
	});

	it('makes the identifier aliases aliases of identifier, and this_type an alias of this', () => {
		const identifier = nodeMap.nodes.get('identifier')!;
		for (const kind of ['type_identifier', 'property_identifier', 'statement_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern'])
			expect(storageNodeOf(nodeMap.nodes.get(kind)!)).toBe(identifier);
		expect(storageNodeOf(nodeMap.nodes.get('this_type')!)).toBe(nodeMap.nodes.get('this'));
	});
});

describe('the lazy storage node', () => {
	const identity = nodeMap.nodes.get('interface_body')!;

	it('looks its storage up on first read and keeps it', () => {
		const table = new Map(nodeMap.nodeByKindId);
		const alias = new AssembledAlias(identity as never, nodeMap.nodes.get('object_type')!.kindId!, table);
		const first = alias.storageNode;
		table.clear();
		expect(alias.storageNode).toBe(first);
	});

	it('throws alias-storage-missing when no node has its storage kind id', () => {
		const alias = new AssembledAlias(identity as never, -1, new Map());
		expect(() => alias.storageNode).toThrow(/alias-storage-missing|no node has its storage kind id -1/);
	});
});
```

  (`identity as never` passes an assembled node where a `KindIdentity` is expected: it carries every identity field.)

  Write `alias-node.test-d.ts`:

```ts
import { AssembledBranch } from '../node-map.ts';
import type { AssembledAlias, AssembledNode, StorageNode } from '../node-map.ts';

declare const node: AssembledNode;
declare const alias: AssembledAlias<AssembledBranch>;
declare function takesStorage(node: StorageNode): void;

// @ts-expect-error an alias is not a storage node
takesStorage(alias);
// @ts-expect-error an alias holds no shape
void alias.slots;
// @ts-expect-error a class test on a node that may be an alias must ask its storage node
void (node instanceof AssembledBranch);
declare const storage: StorageNode;
declare const value: unknown;
if (storage instanceof AssembledBranch) void storage.slots;
if (value instanceof AssembledBranch) void value.slots;
if (node.modelType === 'alias') {
	const storage: StorageNode = node.storageNode;
	void storage;
}
const branchStorage: AssembledBranch = alias.storageNode;
void branchStorage;
```

  Run: `pnpm exec vitest run packages/codegen/src/compiler/__tests__/alias-storages.test.ts`. Expected: the file fails.

- [x] **Step 3: Write § The decided shapes** in `node-map.ts`.
  - Rename today's `AssembledNode` union (its 11 classes) to `StorageNode` if Step 1 didn't keep it, and add the `AssembledAlias` class and the new `AssembledNode`.
  - Move the six derived getter bodies out of `AssembledNodeBase` into functions over `KindIdentity`, and make both classes call them.
  - Add the static `[Symbol.hasInstance]` to `AssembledNodeBase`, change `fixedTextOfKind` and `SeparatorTextCtx`, and make the passes' members writable on the alias, all as § The decided shapes and § What the alias declares give them.
  - Add `aliasesByStorage`.
  - Delete `aliasStorage` from `dsl/rule-metadata.ts`'s `RuleMetadataShape`, if Step 1 didn't.
  - Run `cd …/packages/codegen && npx tsrs --noEmit -p tsconfig.json 2>&1 | python3 -c "import sys;[print(l,end='') for l in sys.stdin if 'alias-node.test-d' in l]"`. Expected: no output.

- [x] **Step 4: Assemble.** In `assemble.ts`:
  - Move `const nodeByKindId = new Map<number, AssembledNode>();` to before the main loop.
  - Make this the first statement in the main loop:

```ts
		const aliasStorage = normalized.aliasStorages.get(kind);
		if (aliasStorage !== undefined) {
			if (aliasStorage.kindId === undefined)
				throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: kind, message: `alias '${kind}': its storage '${aliasStorage.name}' has no kind id`, details: { alias: kind, storage: aliasStorage.name } });
			if (variantChildrenByParent.has(kind))
				throw emitShapeFailure({ code: 'alias-variant-parent', ownerKind: kind, message: `alias '${kind}': an alias has no rule of its own, so it has no variant arms, but '${kind}' has variant children`, details: { alias: kind } });
			nodes.set(kind, new AssembledAlias(kindIdentityOf(kind, { ...facts, annotations: renderRule.annotations }), aliasStorage.kindId, nodeByKindId));
			continue;
		}
```

    The storage kind id has one source. Link's `stampSymbolRefKindIds` stamps `kindId` on every `SYMBOL` with a kind entry. A probe of master's linked rules (`039d07599`) found it on all 18 aliases' storage refs (rust `type_identifier` → `identifier` 1, typescript `interface_body` → `object_type` 369, regex `unicode_property_name` → `unicode_property_value` 35, …). Nothing resolves it by name.
  - Move the loop that fills `nodeByKindId` to right after `collectAnonymousNodes(...)`, and follow it with:

```ts
	for (const node of nodes.values()) if (node.modelType === 'alias') void node.storageNode;
```

  - Delete the `linkAliasStorages` call.

- [x] **Step 5: Check that nothing reads a node before the table is filled.** Python over `assemble.ts`:
  - lists every statement in the main loop that names `nodes` other than `nodes.set`. Expected: none.
  - lists every `nodes.` use in `collectAnonymousNodes`. Expected: only `nodes.has` and `nodes.set`.
  - lists every `nodes.set`/`nodes.delete` after the fill loop, and every `nodeByKindId.set` outside it. Expected: none.

  Any other line is Stop rule 6. Then run `alias-storages.test.ts` once Task 3 has made the package compile (Task 3 Step 2).

### Task 3: The sweep

- [x] **Step 1: Split the work.**
  - **R1:** § Decided sites' 15 switches.
  - **R3:** the TS2860 lines the compiler prints. Cross-check them against the appendix's list, re-listed from the live tree with its python since line numbers moved: a TS2860 site missing from the appendix is Stop rule 2, and so is an appendix site that isn't converted and whose left side is typed `unknown` or `any`.
  - **R2:** python lists every `.modelType ===`/`!==` in `packages/codegen/src` and `packages/tools/src` (tests excluded).
  - **R5:** the TS2339 lines `npx tsrs --noEmit -p tsconfig.json` prints for `AssembledAlias`, in `packages/codegen` and `packages/tools`.
  - **§ Dispatch removed** rows: the first batch, which implement does itself.
  - **The rest:** group by file. Give each Haiku agent disjoint files, with § Recipes, § What the alias declares, § Decided sites and § Dispatch removed verbatim, and the rule "edit only your files".
- [x] **Step 2: Run batches until clean.**
  - After each batch, implement reviews its diff against the recipes, then runs `npx tsrs --noEmit -p tsconfig.json` in `packages/codegen` and `packages/tools`. Fixing one error can surface the next, so R5 runs until the compiler is clean.
  - Batches end when both report nothing but the `table.ts` `"placed"` line, and `pnpm run type-check:tests` is clean except for it.
  - Then run `alias-storages.test.ts`. Expected: it passes.
- [x] **Step 3: Check the sweep.** Python over the tree (tests excluded) finds no:
  - TS2860 in either package (the compiler is the check for class tests);
  - `as AssembledC` or `as AbstractAssembledC` cast whose operand isn't `storageNodeOf(…)` or an `…Storage` binding, or whose target type doesn't include `AssembledAlias<…>` (R6);
  - `.modelType ===`/`!==` against a literal other than `'alias'` or `'supertypeEnvelope'` whose left side isn't `storageNodeOf(…)`, an `…Storage` binding, or `node.storageNode`;
  - hit for `aliasStorageNode`, `aliasDisplays`, `layoutNodeOf` or `aliasNodeOf`;
  - hit for `aliasStorage\b`, outside node-model's `SerializedAlias`, `NodeModelAlias` inside `resolvedModelNodes`, normalize's `aliasStorages`/`AliasStorage` and assemble's local read of it, `dsl/symbol-table.ts`'s local map, and the resolved model node's field (`NodeModelNode`, `ModelNode`, `slotModelOf` and the claims line in `bindings/routes.ts`).

  Each exception is Stop rule 2.

### Task 3b: A parsed row holds its node's decided kind

The user chose "Row holds the decided kind" (spec master `ae21a4c15`: the alias-identity amendment's bullet "A leaf's stored kind is one of its row's two ids", A.6's corrected line, and the read spec's § The one-word parsed cell).
- **Today.** A parsed row (`NodeFacts`, `arena/side.rs`) holds the grammar id (`kind`) and, when tree-sitter shows the node by another id, that id as an extra word (`alias`, flag `ALIASED`; `display()` reads it).
- **The census.** The kind the read stores is `read::stamp(grammar, display, shows, relaxes)`. That is the shown id for an alias or a relaxed keyword, and the grammar id for a member of a display union over terminal storages: typescript `string_fragment` #99/#100 shown as #176, scm `identifier` #6 shown as #5, rust `string_content` #160 shown as #157, rust `_block_comment_content` #165 shown as `doc_comment` #166. The census over nine corpora found 35 (grammar, shown) pairs, each storing one kind in every slot.
- **After this task,** the row's second id is that kind. `alias` is written only when the stamped kind differs from the grammar id. A union member then writes no second word, and every reader gets the kind from the row with no check. No generated file changes.

**The decided kind is generated code, not a table** (the user: "We don't need a runtime table it can be in the generated code explicitly right?"; spec master `a84505101`). Today the read decides it with `read::stamp(grammar, display, shows, relaxes)`, where `shows` and `relaxes` are function pointers. The generated `relaxes` scans `RELAXED_KEYWORDS` and `RELAXED_DISPLAYS` at run time. After this task, each grammar's `kind_ids.rs` holds one explicit `match`, and the core calls it once per node, at read.

**Files:**
- `rust/crates/sittir-core/src/arena/side.rs` (`NodeFacts`);
- `arena/hydrate.rs` (`facts_of`, `meet`, `placed`, the `Stamp` type);
- `arena/run_nodes.rs`;
- `read.rs` (`stamp`, `relaxes_nothing`, `ReadCtx`'s `shows` and `relaxes`);
- `engine.rs` (`EngineGrammar::shows` and `relaxes`, and the two `ReadCtx::new(…).with_relaxes(…)` sites);
- `rust/crates/sittir-node-macros/src/expand.rs` (the default `__stamp`);
- `packages/codegen/src/emitters/kind-id-rust.ts` (`emitKindIdRust`, `relaxationTable`'s use), `render-module.ts` (the `stamp` it writes into `render/node.rs`), `native-crate.ts` (`lib.rs`'s `EngineGrammar` impl);
- every reader the audit names in `packages/common/src`;
- a test in `rust/crates/sittir-parity-tests/tests/`.

- [x] **Step 1: The reader audit.** Before any edit, list every reader of the row's second id, with what it does with it, and check each against the new value. On master these are:
  - `sittir-core`:
    - `arena/hydrate.rs:599, 606`: `SurfaceKinds::holds_inner` / `places_inner(kind, facts.kind, facts.display())`;
    - `hydrate.rs:907, 919`: `read::stamp(facts.kind, facts.display(), …)`;
    - `arena/run_nodes.rs:536`: the `Kid` the typed reader dispatches on, through `admits`, `takes_tagged`, `scalar` and `router`, all taking `(grammar, display)`;
    - `run_nodes.rs:683`: a row built with `alias` directly;
    - `run_nodes.rs:956, 966`: `shown_as_error(facts.display())`;
    - `spacing.rs::boundary_marks`: looks up `inner.display` in the holder's generated `boundary_arms` (Step 4 rekeys both sides);
    - `arena/parsed.rs::runs_agree` and `aligned_kids` (`tool backer-parity`): compare a record's `Kid` with the tree's, the shown id included (Step 5).
  - The JavaScript row decoders in `packages/common/src`: every reader of `ALIASED` or of the word after a row's facts word, found with Infigraph `search`.
  - The parity tests, `read_census.rs` among them.

  For each, record one of:
  - **same answer:** the value differs only for a union member, and the reader gives that member the same answer either way;
  - **was re-deciding the kind:** it now reads it (the two `hydrate.rs` stamps);
  - **needs tree-sitter's shown id itself:** Stop rule 6, sent to sittir-design with the reader and the case.

  For the generated `(grammar, display)` functions (`admits`, `takes_tagged`, `scalar`, `router`, `shows`, `relaxes`, `holds_inner`, `places_inner`), list per grammar the display ids each one tests. The answer for a union member can change only if a union's shown id is tested beside one of its members, and any such case is Stop rule 6. The unions, as shown id ← grammar ids:

  | grammar | unions |
  |---|---|
  | rust | 263 ← 264, 265; 157 ← 160; 166 ← 165 |
  | typescript | 176 ← 99, 100; 244 ← 319; 289 ← 452, 453; 387 ← 454 |
  | python | 219 ← 220; 187 ← 236; 223 ← 280; 206 ← 300; 207 ← 301; 185 ← 308 |
  | regex | 20 ← 14; 37 ← 19 |
  | scm | 5 ← 6 |

  - They are the slot values whose `parseKindId` differs from their storage's id and is neither an alias symbol nor the word, joined with the named entries of each parser's `ts_symbol_map` folds (`GeneratedIdTables.folds`). Typescript's 176 ← 99, 100 is the map's: codegen's `parseKindId` says 99 today, which Step 6 fixes.
  - A fold of a keyword onto the word (typescript 1 ← 54, python 1 ← 120) is a relaxation, which `decided_kind`'s relaxation arm decides, not a union.
  - Go's 159 ← 268 and csharp's 233 ← 234, 235 and 238 ← 239 are on the rule-library branch. Their crates follow the same code once both PRs merge.
  - **The presence keyword (regex).** `node-projection.ts::presenceKeyword` keys an aliased presence keyword by its `parseKindId`. Regex `dash` (#14, shown as #20) is one, in `character_class`'s `leading` and `trailing` and `class_range`'s `start` and `end`. List every run-time test of that id (the generated `presence = …` attributes and the macro's `presence_check`), each with whether it tests the tree's `(grammar, display)` at read or a row's kind over records. A test over records is Stop rule 6.
    - **Found 12-04: the trivia side lists (`SurfaceKinds::holds_inner` / `places_inner`, `trivia_table.rs`).** They test `inner.contains(kind) || inner.contains(display)`. Typescript's `SURFACE_KINDS.inner` holds 289 (`formal_parameters`) but not 452 and 453 (the get and set accessor signatures' members, shown as 289), and the row now holds the member, so `interface I { set x(/* c */) }` loses its comment's Inner place over records. The fix is at codegen: the side lists are written over decided kinds, each union member whose shown kind holds a side joining the list from `decidedKindOf`'s fact, so the run-time test is unchanged. Red: the setter source, placed Inner, in both storages. Any reader found in this audit that tests a shown id the same way joins the fix.
    - **Answered (12-03), corrected 12-04 by run-time instrumentation: `class_range`'s `start` and `end` gates hold.** `render_class_range` places the dash's sites around a slot that holds the `Dash` arm, under `start.kind_in(&*w, &[KindId(14)])`.
      - The ids are the arm's (`#[kind(kind::DASH)]`), and a built `Dash` passes.
      - A parsed dash in `start` or `end` is a unit cell, not a `SlotCell::Parsed` cell, so `RecordSlot::kind_in` answers from the variant's constant, 14, and the gate is true. The kind-20 parsed cells are real `class_character`s (`/`, `a`, `z`), and for them the gate is correctly false. The earlier answer, that over records the gate is never true, rested on a static reading that wasn't checked, and it was wrong.
      - No cell change and no `kind_of` change. A test pins it: `[--/]` renders alike from the tree and from records with `dash`/`before` set to a newline (`"[\n-\n-/]"`), and forcing the unit gate false changes the record render to `"[-\n-/]"`.
      - **Every gate of this shape:** a census of the gates whose ids include a folded member of the union table below finds only `render_class_range`'s `start` and `end`. Gates on alias displays are not enumerated.
      - Not checked: the built node on its own (it is the same unit variant, constant 14); and `[a-z]`'s false answer, which rests on the instrumentation, since `class_character` admits no newline before it and its render can't tell true from false.

  The audit also confirms that no row id is reachable through `createEngine`: no API rows. The audit table goes in the PR body.
- [x] **Step 2: Write the failing test.** `rust/crates/sittir-parity-tests/tests/row_kind.rs` reads the paired corpora of all five grammars in arena storage. For every parsed leaf and every `MISSING` unit, the kind its cell holds equals the row's second id. It fails today on the union members (for example typescript `string_double`'s fragments: cell #99, row #176).
- [x] **Step 3a: Generate the decided kind as code.**
  - `kind-id-rust.ts` emits, in each grammar's `kind_ids.rs`:

    ```rust
    #[must_use]
    pub fn decided_kind(grammar: KindId, display: KindId) -> KindId {
        match (grammar.0, display.0) {
            (_, 457 | 458 | …) => display,
            (7 | 32 | …, 1) => display,
            (27 | 56 | …, 505) => display,
            _ => grammar,
        }
    }
    ```

  - **The arms come from codegen's one fact for each case,** never a second derivation:
    - The first arm lists the display ids the grammar's nodes are claimed by: the set the render module marks `display` today, which `ReadNode::shows` is derived from. Find the predicate `render-module.ts` uses for that attribute and call it.
    - Then one arm per relaxed display, from `relaxationTable`: the word rule's tokens with the word's id, and each word display's tokens with its id. Task 3c then drops the word-display arms and moves the word arm's source to the word references' `relaxedKeywords`.
    - A grammar with no such pairs emits `pub fn decided_kind(grammar: KindId, _display: KindId) -> KindId { grammar }`.
    - The arm sets are built once, by `decidedKindOf` in `kind-id-rust.ts`, which returns the `(grammar, display) → kind` the match encodes. The match printer prints its arms, and Step 4's boundary emitter calls it, so the two emitters read one fact. It is exported.
  - **Delete:**
    - `RELAXED_KEYWORDS`, `RELAXED_DISPLAYS`, the generated `relaxes`;
    - `read::stamp`'s function-pointer form and `read::relaxes_nothing`;
    - `EngineGrammar::shows` and `EngineGrammar::relaxes`.

    On master no other run-time reader of the two tables exists in the five crates: Infigraph finds them only in `kind_ids.rs` itself. If the audit finds one, give it generated explicit code too, or stop and say why it can't (Stop rule 6). The TypeScript validators' `relaxesOf` over the node model is tooling and stays.
  - **Add** `EngineGrammar::decided_kind(self) -> fn(KindId, KindId) -> KindId`, which `lib.rs` (`native-crate.ts`) implements as `render::kind_ids::decided_kind`. `ReadCtx` holds that one function in place of `shows` and `relaxes`. `ReadCtx::stamped_kind` calls it, and so does each of its callers' grammar (engine.rs, hydrate.rs, built.rs).
  - **`render/node.rs`'s `stamp`** (written by `render-module.ts`) becomes `kind::decided_kind`, and `AnyNode`'s `#[node(choice, stamp = …)]` names it.
  - **The macro's default `__stamp`** for a choice without `stamp =` becomes an explicit match over its own `#displayed`: `match display { #(KindId(#displayed))|* if display != grammar => display, _ => grammar }`, with no function pointer and no `relaxes_nothing`.
  - **What it saves:** per stamped node, one call to a generated `match` in place of two calls through function pointers, a slice scan and a scan of a slice of slices. `sittir-core` is grammar-agnostic, so the read still reaches the grammar's `decided_kind` through one function pointer, at read only. After Step 3 every later reader takes the kind from the row with no call at all.
- [x] **Step 3: The read writes the stamped kind.**
  - In `hydrate.rs::facts_of`, set the row's `alias` to the grammar's `decided_kind(kid.grammar, kid.display)` when that differs from `kid.grammar`, else `None`.
  - Rename `NodeFacts::display` to `NodeFacts::stamped_kind`, the name `ReadCtx::stamped_kind` already gives this value. Rename `alias` with it if the audit shows no reader needs the old meaning.
  - Replace the two `read::stamp(facts.kind, facts.display(), …)` calls in `hydrate.rs` with `facts.stamped_kind()`, since the row now holds the decided kind.
  - Change each reader as Step 1 recorded.
  - Do the same in the JavaScript decoders. Their word layout is unchanged; only the value is.
- [x] **Step 4: Boundary arms are keyed by the decided kind, on both paths.**
  - **The finding.** The generated `EDGE_SITES` boundary arms are keyed by the parser's shown id, and `spacing.rs::boundary_marks` looks up `inner.display`. A union member's arm is keyed by its grammar id (rust `trait_bounds`' after arm is keyed 265, not 263), so it fires on neither path on master. After Step 3, records look up the decided kind (265) and find it, while the tree looks up the shown id (263) and misses: `record_render::a_listed_edge_chain_renders_the_same_bytes` fails.
  - **Run time.** `boundary_marks` looks up `inner.stamp`.
    - Every `EdgeLevel` carries `stamp` on both paths: `nodes::for_each_edge_part` computes it for each level with `ReadCtx::stamped_kind`, and `Lookups::edge_levels`' top level uses `at.stamp`. So no per-level work is added; only the key changes.
    - Object storage renders through the tree (`ParsedTree`) and arena storage through records. Both reach `boundary_marks`, so this one change covers both.
    - `EdgeLevel`'s doc says the boundary arm names a level by its stamp, not by its shown id.
    - **A spelled enum ends the chain at its member, on both paths** (12-04, from the run). A unit read from a token's text, such as typescript's `unique symbol` (records: unit #125, the member), is the last level on records, while the tree went one level further, to the token (stamp #44 `symbol`, shown #125). Keyed by stamp, the two paths then pick different arms (`PREDEFINED_TYPE_SYMBOL_KEYWORD_AFTER` against `PREDEFINED_TYPE_UNIQUE_AFTER`). The tree's chain ends where records' does, at the member, its level taken from the same unit function as Step 7's (one derivation). A lookup that tries two keys, and a decided kind for anonymous aliases, stay out.
      - Census every spelled enum an edge chain reaches, in all five grammars, before the code. The rows that move are the spelled enums' only.
      - **Test with teeth:** a render with a non-default flank at a member-keyed boundary and at `unique symbol`, in both storages. `placed`, the test helper, mirrors the lookup, so the edge tests alone don't exercise it.
  - **Codegen.** `render-module.ts::boundaryElementsOf` keys each element by `decidedKindOf(its storage's grammar id, its parseKindId)`. An element with no `parseKindId` keeps its own id, which is already its decided kind.
  - **Expected `options.rs` diff:**
    - An arm keyed by a union's shown id splits by its elements' storages. An element stored as the shown id keeps that key, and an element stored as a member is keyed by the member's id. The arms keyed by a shown id today:
      - rust 263: 10, in `use_clauses`, `tuple_pattern_elements`, `patterns`, `array_expression_list_elements` and `tuple_expression_elements`, before and after each;
      - typescript 244: `extends_type_clause` after;
      - python 219: `decorator` after;
      - scm 5: `parameters` before and after.
    - The arms keyed by a member's grammar id keep their key: rust 265 (`trait_bounds` after; `types` before and after) and typescript 319 (`implements_clause` after; `types` and `tuple_type_members`, before and after).
    - No other key changes. An arm the emitter drops as `ambiguous` after the rekeying is Stop rule 6.
  - **Expected rows.** The 8 member-keyed arms (rust 3, typescript 5) now fire on both paths. A validation row may move only at one of those boundaries. Each moved row goes in the PR body with its source text and the cause "the boundary arm keyed by the member's id fires". Any other move is Stop rule 5.
  - **Test.** `record_render::a_listed_edge_chain_renders_the_same_bytes` passes. Add one source per member-keyed row (rust `trait_bounds` and `types`; typescript `implements_clause`, `types` and `tuple_type_members`), each holding a qualified type at the arm's edge, rendered alike in object and arena storage.
- [x] **Step 5: Backer parity compares decided kinds.** `arena/parsed.rs::runs_agree` and `aligned_kids` compare a record's kind with the tree child's decided kind, `decided_kind(kid.grammar, kid.display)`, not with its shown id. Otherwise every union member reports as differing.
  - The working tree already has this (the kept kid's `display` replaced by its decided kind in `runs_agree`; the placed match in `aligned_kids`). Keep it, and name it in the PR body.
  - Units still match on the tree kid's grammar id, shown id or unit id, as on master.
  - **Expected:** `tool backer-parity`, which reads a corpus's TypeScript sources, reports on this branch what it reports on master. Its numbers go in the PR body.
- [x] **Step 6: The shown id comes from the parser's symbol map.**
  - **The finding.** Four typescript slots carry `parseKindId` 99: `string_double.elements`, `string_single.elements`, `template_string.elements` and `template_literal_type.elements`. But parser.c's `ts_symbol_map` maps 99, 100 and 176 all to 176 (`sym__template_chars`), and tree-sitter issues 176. Every other slot value in all eight grammars agrees with the map (checked).
  - **The root.** The four values don't get an `aliasedToId`. `node-map.ts::deriveValuesForRule` (`:879` in implement's tree) gives them `parseKindId: rule.aliasedToId ?? parseEntry?.parseId ?? parseEntry?.id`, where `parseEntry` is `findEntryForKindName(kindEntries, 'string_fragment')`: `unescaped_double_string_fragment`, #99, with no `parseId`. So the value takes the entry's own id. The id tables hold the fold (`GeneratedIdTables.folds`, public id → its raw ids, read by `foldedSymbols`), but no entry carries it.
  - **The fix comes in two parts, in this order.**
    1. **Predict the folds** (below), so that predicted and committed tables give the same entries.
    2. **Stamp each union member's shown id once, where entries are collected.** `symbol-table.ts::collectGeneratedKindEntries` maps `entry.parseId ?? entry.id` through `tables.folds` to its public id. It sets `parseId` to that id when the fold is a union: a named entry folded onto a named public symbol other than the word. Its argument already carries the folds, and `kind-discriminant.ts::collectKindEntries` collects through it.
       - **What makes a union (12-03).** Every union comes from tree-sitter's alias branch for a public symbol. The member's symbol is default-aliased, and the public symbol is another symbol with the alias's name and kind: an unaliased one if there is one, else the lowest aliased one.
         - Typescript 99, 100 → 176 is the second case: all three are aliased to `string_fragment`.
         - Regex 19 → 37 is the first: `bslash_dash` (the `\-` token) is default-aliased to `identity_escape`, a rule of its own. The Step 1 table missed it and now lists it.
         - The two cases differ only in which symbol is public, not in what the member is: its decided kind is its own id, as the regex dash's (14) is.
         - The test reads the fold and the two entries' metadata, never a list: a named entry, a named public symbol, and a public symbol that isn't the word. A relaxation fails the last test, and an anonymous dedup (the terminal branch) fails the first.
       - **Relaxations stay out.** A keyword folded onto the word (python 1 ← 120, typescript 1 ← 54) keeps its own id, and `decided_kind`'s relaxation arm decides it (Step 1).
       - **Anonymous dedups stay out.** Two anonymous tokens with the same text (python's `STAR2` and the like) keep their own ids.
       - The predicted folds still mirror tree-sitter's whole map. Only the stamp narrows.
       - Implement's live regen with the stamp over every fold: `_CONSTRUCTOR_DECLARATION`'s layout moved (`IDENTIFIER | …_KEYWORD`); `KIND_NAMES` and `KIND_DISPLAY_NAMES` gained rows keyed by public ids in five grammars; regex `BSLASH_DASH` left two enums; `test-fixtures.json` was regenerated (python −11k lines). None of those is expected with the stamp narrowed to unions.

       No reader takes a folds argument: a reader of `parseId ?? id` gets the public id from the entry.
  - **The predicted tables.** `predictKindCatalog` sets `folds: new Map()`, so a link over predicted tables would keep 99, a second derivation that disagrees.
    - Predict the folds by tree-sitter's rule for a public symbol (implement read it in tree-sitter v0.27.1's `render.rs`; the pin decides).
      - Symbols that share a name and kind are reported as one of them: an unaliased one if there is one, else the lowest in tree-sitter's `Symbol` order. In that order, externals sort before terminals. Typescript's `_template_chars` #176 is an external, so it is the public symbol although its id is the highest: the parser's 176 ← 99, 100.
      - A terminal with no default alias is reported as the first terminal with the same name and kind, as implement mirrors from the source. Two anonymous tokens with the same text, such as `"<"` and `token(prec(1, "<"))`, are one public symbol.
    - `predict-id-tables.test.ts` pins the predicted folds equal to parser.c's for every grammar it covers, beside the rows it pins already. A mismatch the rule doesn't explain is Stop rule 6.
  - **The readers, listed before the stamp.** List every reader of an entry's `parseId`, with Infigraph `search` for `\.parseId\b` and `regex=true`. Then list, per grammar, the entries whose `parseId` the union stamp changes. Expected: typescript #99 and #100 only. This is not checked; every other slot value already agrees with the map, but entries no slot reads may not. Each reader is one of three kinds:
    - **It reads the shown id.** These are `parseId ?? id` as a parse kind or an accepted id: `deriveValuesForRule`'s `parseKindId`s, `render-module.ts`'s two, `wrap.ts`, `assemble.ts` and `link.ts::stampAliasTargetId`. They get the public id, as intended.
    - **It reads the id as a storage id.** `link.ts` stamps a symbol reference's `kindId` from `parseId ?? id` in `stampSymbolRefKindIds`, `canonicalizeRuleLiterals`, `memberRef` and the literal visit. One exception: `canonicalizeRuleLiterals`'s site for an `ALIAS` rule reads the shown id, since an `ALIAS` node's `kindId` is the alias's own shown id. It keeps `entry.parseId ?? entry.id` (12-03, implement's regen then matches the expected diff exactly). `deriveValuesForRule` then takes `storageKindId` from `rule.kindId`. A storage id that moves is Stop rule 6, not a hunk to keep.
      - **Answered (12-03), regex 19.** With the union stamp, `stampSymbolRefKindIds` moved a reference to `bslash_dash` from kind 19 to 37. Regex `node.rs` then dropped `BSLASH_DASH` from `CharacterClassClassAtomsNodeSlot` and `TermGroupContentNodeSlot`.
      - A member's storage is its own id. Only its shown id is the public one. So these four readers take a stamped member's `kindId` from `entry.id`, and keep `parseId ?? id` for an alias row.
      - A stamped member has a `parseId` and no `parseName`; an alias row has both (checked over every grammar's tables before the stamp). That is the one test: one named predicate in `symbol-table.ts`, which the four readers and `isDissolvedHiddenRef` share.
      - **Expected:** regex `node.rs` keeps `BSLASH_DASH` in both slots, and no storage id moves in any grammar.
      - **The shown id rides on the reference (12-03).** With the storage fix applied, the four typescript slots went back to 99. `deriveValuesForRule`'s `parseKindIdOf(rule)` (`rule.aliasedToId ?? rule.kindId`, at the symbol and literal branches) had been getting 176 through the reference's `kindId`.
        - The fix: where `storageKindIdOf` gives a stamped member's reference `kindId: entry.id`, it also sets `aliasedToId: entry.parseId`, unless the rule already has one. It covers all four readers, symbol references and literals alike.
        - This is the true fact: every union member is default-aliased, so the parser shows the public id at every reference to it. It is stamped once at link, and `parseKindIdOf` stays a read of the rule.
        - `aliasedTo` stays unset. No alias name is written in the grammar, and the member is not a display.
      - **The other readers of `aliasedToId` don't flip** (read in implement's tree):
        - These are guarded by `aliasedTo`, directly or through `aliasEnvelopeOf`, which reads only `aliasedTo`: `rule.ts::subtypeRestampPairsOf` and `transitiveParseKinds`; `assemble.ts::resolveSupertypeSubtypes` (`refOf`) and its subtype visit; `node-map.ts::aliasEnvelopeValueOf`; the literal-lexeme branch in `deriveValuesForRule` (`:818`).
        - These read it as the shown id and gain the public id, as intended: `parseKindIdOf`, and `deriveValuesForRule`'s `:879` and `:907`.
        - `extractSeparatorKindId` (`node-map.ts`, `shared.ts`) reads a separator string's stamp. A separator is anonymous, and the union stamp takes named entries only.
        - None of these asks whether a rule is an alias row, so none moves to `isAliasRow`.
      - **Expected:** the four typescript slots' `parseKindId` is 176, and the alias pair moves (§ Expected generated diff). Nothing else changes.
    - **It asks whether `parseId` is set**, meaning "an alias row gave this kind another id": `symbol-table.ts::isRenamedEntry`, `link.ts::isDissolvedHiddenRef`, and `types.ts::emitKindIdEnumAndLookups`'s three `[parseId, …]` rows. These must keep their answers for a union member. Each change below is made only if a union-fold stamp flips that reader's answer; the reader list says which do.
      - `isRenamedEntry` and `isDissolvedHiddenRef` ask `parseName` instead. `place` sets `parseName` with every alias row's `parseId`; a fold sets no `parseName`. First check, with python over each grammar's loaded tables, predicted and committed, that every entry with a `parseId` has a `parseName`. If one doesn't, that is Stop rule 6.
      - `emitKindIdEnumAndLookups` skips a `parseId` that is another entry's own id, as `kind-id-rust.ts::kindConstants` already does (`ids.has`). A union member's shown id already has its own row, from the public symbol's entry.
      - `kindConstants` and `emitKindIdRust`'s alias rows require `parseName`, so they are unchanged.
  - **The test,** `packages/codegen/src/__tests__/parse-kind-ids.test.ts`. For every grammar with a committed parser, compile through `loadPackageIdTables` (gen's path). For every slot value with a `parseKindId` p:
    - p is public: `ts_symbol_map[p] === p`;
    - a value whose parse kind is its storage kind has p equal to its storage id's public id.

    Write and run it before the fix. **Expected:** it fails on the four typescript slots (p 99, the map gives 176), and passes for rust, python, regex and scm. After the fix it passes for all five.
  - **Expected generated diff:** typescript only, at those four slots: their `parseKindId` becomes 176 in `node-model.json5`, and so does whatever reads it there, with the alias pair's move below. `types.ts`'s `KIND_NAMES`, `KIND_DISPLAY_NAMES` and `KIND_LITERAL_TEXT` and every `kind_ids.rs` are unchanged. Not checked: which other generated files read those slots' `parseKindId`. One candidate is `resolveSlotAliasPairs`, which keys a pair by `parseKindId` ≠ `storageKindId`, so its pair would move from the two template slots (storage 176) to the two string slots (storages 99, 100). List each hunk in the PR body. A hunk at another slot is Stop rule 4.
  - **Expected rows:** a typescript row may move at a string or template fragment, with the cause "the shown id comes from the parser's symbol map".
- [x] **Step 7: `AnyNode` admits a fixed-text alias through its storage's variant, and the parsed-tree walk lists a unit by its slot.** This is the Stop rule 9 report on `stage_one_parity`. Its two tests, `queries_list_units_in_render_body_order` and `edge_levels_agree_from_render_bodies`, fail on rust `crate mod foo; …`, where records list 28 items and the tree 23.
  - **What happens.** This was read from the working tree's generated code, not run.
    - Tree-sitter issues `crate_visibility_modifier` (#476, an alias over `crate` #126) under `visibility_modifier` (#235).
    - The read stores it as its storage's edged unit, `VisibilityModifierContentNodeSlot::Crate(Edges)` (arm `display(kind::_CRATE_VISIBILITY_MODIFIER)`), with the kind #476. Records list it as a unit of #476, and that row is right.
    - The tree walk, `Backing::descendants_under`, skips a node `EngineGrammar::admits` refuses. `AnyNode`'s variant for the storage is `#[kind(kind::CRATE)] Crate(Edges)`, with no `display(kind::_CRATE_VISIBILITY_MODIFIER)`. So `AnyNode::admits(#126, #476)`, which looks up `__variant_of_kind(decided_kind(126, 476))`, which is `__variant_of_kind(476)`, finds no variant, and the walk skips the node.
    - On master, `AnyNode` admitted #476 through the alias's own variant, `#[kind(display(kind::_CRATE_VISIBILITY_MODIFIER))] CrateVisibilityModifier`, which this plan removes. `CrateNode`, the storage's own choice, already reads `#[kind(kind::CRATE, display(kind::_CRATE_VISIBILITY_MODIFIER))]`.
    - Rust's `Self_` (`self_module`) and typescript's `This` (`this_type`) are the same.
    - So the 5 "extra" rows in records are 5 rows the tree drops. Not checked separately: that `edge_levels_agree_from_render_bodies` fails through the same skip.
  - **Does the alias display appear in units?** Yes. A fixed-text alias is its storage's leaf at that position, read with the alias's kind, and both backings list it as a unit of that kind. It shares its storage's leaf, so no branch comes back.
  - **The root.** Two derivations of the ids a fixed-text leaf admits:
    - `render-module.ts::renderAnyNode` claims a fixed literal's `AnyNode` variant by `literal.ownId` only;
    - the leaf's own choice prints the literal's `acceptedIds`, which `collectFixedLiterals` builds with its aliases' display ids (`aliasesByStorage`).
  - **The fix (amended 12-05, from Codex).** `renderAnyNode` gives each fixed-text alias its own edged unit, claiming the alias's display id alone, and the storage's variant claims its own id only. This plan's first fix had the storage's variant claim its aliases' display ids too. That admitted the alias on the walk, but a unit variant stores no id and the codec writes the variant's first claim. So a read by index (`engine.read(tree, i)`) returned the storage's kind for #476, #479 and #505, while a nested read, through a slot variant claiming the alias's id alone, was right.
    - One helper gives a storage's display ids (the spec: display ids come from grouping aliases by storage type id). It serves `renderAnyNode`, `collectFixedLiterals`, `renderNodeDataStruct`'s `displayIds` and `node-projection.ts::nodeArgs`' `displays`.
    - Today those compute it three ways: two by `findKindEntry(kindEntries, display.kind)`, one by `alias.kindId`.
  - **Expected generated diff:** rust `AnyNode` gains `#[kind(display(kind::_SELF_MODULE))] #[node(edged)] SelfModule(Edges)` and `CrateVisibilityModifier` in the same form, and typescript's gains `ThisType`. Each also gains its arms in `AnyNode`'s generated matches. The storage arms `Crate`, `Self_` and `This` are as on the base. Any other hunk is Stop rule 4.
  - **Second cause: the unit's kind on the parsed-tree walk.** This is the Stop rule 9 report after the admission fix: with `AnyNode` admitting #476, both tests still fail. 5 of 28 units differ, and they are the five `crate` units: the tree lists #126 and the records #476. Read from the code, not run:
    - The records hold the kind the read stored. The read stores a unit's kind through its holder's slot unit function, `Router::Children`'s `SlotUnit` (`ReadSlot::unit_id` by slot number). Here that is `VisibilityModifierContentNodeSlot`'s `Crate` arm, whose one id is #476.
    - A built tree's writer stores the same arm's first id (`sittir-node-macros/src/write.rs::choice`: "a unit arm, edged or not, its first kind"). Built trees in both storages are walked through `Records`.
    - On a `ParsedTree`, `Backing::descendants_under` asks `EngineGrammar::unit_id` instead, which is `AnyNode::unit_id`. That is position-free: it returns the `AnyNode` arm's first id, `kind::CRATE` (#126).
    - So the one derivation of a unit's kind is the slot's unit function at the child's position. The read, the parsed arena and built records all use it; only the parsed-tree walk departs from it.
  - **The fix, in `sittir-core/src/engine.rs::descendants_under`.**
    - Take a kid that is not a held unit, whose holder routes `Router::Children(route, slot_unit, _)`, and whose `route(&kid)` is `Route::Slot { slot, .. }`. It is listed with `unit = slot_unit(slot, nodes, &kid)`.
    - **A presence flag's slot has no unit** (12-04, from the run): `slot_unit` answers `None` there, and the walk then lists the keyword as a node where records list a unit. A corpus walk of all five grammars shows every `Slot`-routed kid with no slot unit and an `AnyNode` unit is a presence flag: rust `mutable_specifier`; regex `dash`, `bslash_dash`, `_negation`, `_lazy`; scm `_anchor`; typescript `override_modifier`, `optional_chain`, `_optional_chain_marker`. So the unit is `slot_unit(slot, nodes, &kid).or_else(|| AnyNode::unit_id(&kid))`. By the same walk, the only rows where the slot's unit differs from `AnyNode`'s are rust `crate` (476 against 126) and `self` (479 against 124), the intended ones. A macro change giving flag slots a unit id stays out (no macro change).
    - The walk already calls `router(&holder)` and `route(&kid)` for each such kid to decide `written_by_holder`. The unit is now taken after the route instead of before it.
    - A holder with no `Children` router (`Envelope`, `Interior`, or none) keeps `AnyNode::unit_id`.
    - No macro, codegen or generated change. The `unitKindIdsOf` edit stays reverted.
    - **Cost:** none on `Records`. On a `ParsedTree` walk or query, the one `AnyNode::unit_id` call per candidate kid becomes a slot-number match plus the slot type's `unit_id`. There is no read-path change and no memory cost. The paired run's query rows measure it against the usual bar.
    - **No API row:** no kind a query returns changes, apart from the five fixed-text alias units this fixes.
  - **Two read-only checks before the code.** Their results go in the PR body.
    1. **The fallback.** Census the holder kinds with no `Children` router (an `Envelope`, an `Interior`, or none) that can hold an edged or fixed unit whose `AnyNode` arm lists more than one id.
       - If there are none, the PR body states that as the reason the fallback is safe.
       - If there are any, they are part of this step (coding standard 7): stop and propose how they reach the slot's answer.
    2. **The arms with more than one id.** 65 generated unit or edged arms list more than one id: rust 18, typescript 31, python 6, regex 1, scm 9. They come in three shapes:
       - an alias display (`Crate`, `Self_`, `This`);
       - a folded union member (`BANG` with `folded(BANG2)`);
       - two grammar ids (`IMPORT` with `IMPORT_KEYWORD`).

       For each arm, at the positions the corpora reach, record whether the id the slot lists (the arm's first id) equals the id tree-sitter shows there (`ts_node_symbol`).
       - If they are equal everywhere, the PR body records that as the reason the folded and two-id shapes are not defects.
       - A mismatch is a stop to brainstorm. It is not part of the PR by default.
       - scm's two enum kinds among the 65 (`QuantifierEnum`, `PredicateTypeEnum`) are `spelled`: their unit is the member read from the text, so this check leaves them out.
  - **Tests** (`stage_one_parity`, both storages):
    - **Red before, green after:**
      - rust `crate` in a visibility and in a path: `crate mod foo; use crate::a;`;
      - `self` as a visibility scope: `pub(self) fn f() {}`;
      - typescript `this` as a type: `class C { m(): this { return this; } }`.
    - **Green before and after:**
      - a folded token: rust `fn f() { !a; m!(); }`, typescript `` `a` `` and `"b"`, python `from a import *` and `a * b`;
      - a two-id token: typescript `import.meta` and `function f(this: T) {}`.
  - **Expected:** both `stage_one_parity` tests pass, and then Task 6 Step 3's three probes. A failure is Stop rule 9 again: report it, and don't put a branch back.
  - **The four sites the census marked.** None of them causes the failure.

    | site | end state |
    |---|---|
    | `node-map.ts::resolveSlotAliasPairs`'s `readAsItself` | As written. An envelope or alias over a non-terminal storage reads as itself. A fixed-text alias's storage is terminal, so its (alias, storage) pair stays a slot alias pair: the predicate is master's, renamed. |
    | `render-rules.ts::ownsKindEdges` | As written. An alias owns no kind edges; its storage's are its own (the ruling: a node owns its layout when `modelType !== 'alias'`). |
    | `render-rules.ts::seatedUnitKinds` | The set names storages. A seat child that is an alias over a fixed-text leaf adds its storage's kind (`storageNodeOf`) instead of being dropped, since whether a unit carries its own edges belongs to the storage. Each of the three storages is also seated directly today, so regen is byte-identical, and a hunk is Stop rule 4. |
    | `site-preferences.ts::ownsLayout` | As written: `modelType !== 'alias'`, the same ruling. |

- [x] **Step 8: Verify.**
  - `row_kind.rs` passes.
  - `cargo test --workspace` and the `sittir-core` arena tests pass.
  - `pnpm exec vitest run packages/common` passes.
  - The generated diff from this task is exactly:
    - in all five crates, `render/kind_ids.rs` (`decided_kind` in, the tables and `relaxes` out), `render/node.rs`'s `stamp` line, and `lib.rs`'s `EngineGrammar` impl;
    - Step 4's `options.rs` keys;
    - Step 6's typescript hunks at the four slots;
    - Step 7's three `AnyNode` lines.

    Any other generated hunk from this task is Stop rule 4. These are in § Expected generated diff.
  - The PR body names two savings: no slice scan and only one indirect call per stamped node, at read only; and each union member's row writing no second word (about 148K words on matter.js; the census gives the number per corpus).
  - Ask sittir-prototype to run `read_census.rs` (its kind column, at `5e74e95a6` or later) on this branch's head over all nine corpora. Expected: the kind column is 0 everywhere, and the read's `stamp` equals the row's kind for every leaf. Put the census numbers in the PR body, the read words that fall (the union members' second words) among them.
  - Any other change is Stop rule 6.

### Task 3c: The word displays dissolve in enrich

The user chose "Grammar layer, in enrich" (spec master `44654a0dc`, A.6 "The word displays are dropped"). The user's words: "It's different by slot, so you would want to add that to the slot itself and throw away the id in fact"; "decide based on the approach we took for the portable api? Which was dropping the kind"; "Attach the word list to the symbol ref".
- **The 8 word displays:** rust `field_identifier` #477, `shorthand_field_identifier` #481, `type_identifier` #483; typescript `property_identifier` #505, `shorthand_property_identifier` #506, `shorthand_property_identifier_pattern` #507, `statement_identifier` #508, `type_identifier` #510. They are recognized by `dsl/rule-transforms.ts::wordDisplaysOf` (the relaxed-keywords spec's Recognition), never by a name list.
- **After this task** they are not kinds anywhere. The parser issues `identifier` at their sites, so tree-sitter and sittir agree, and nothing needs their ids. A site's relaxed keywords and reserved wordsets are facts of its word reference, stamped once at link.

**The design.**
- **Enrich (both runtimes).** A new transform `unaliasWordDisplays(rules, { word })` in `dsl/rule-transforms.ts`. **It runs first**, on the base rules (`baseRules`), before `mintInlineTextTokens` and `EnrichCtx.create`. Every later pass, and the context's symbol facts, start from its result.
  - **Why first.** Placed after `EnrichCtx.create`, enrich was not its own fixpoint (implement's bisect).
    - Pass 1 rewrote the hidden rule `_type_identifier` (rust, typescript; also `_field_identifier`) from `alias($.identifier, $.type_identifier)` to `$.identifier`, after the context was built from the aliased body.
    - Pass 2's `applyClauseHoist` then rewrapped each plain `$._type_identifier` reference as `alias($._type_identifier, $.type_identifier)`.
    - The result was `layer-not-enrich-fixpoint` on 12 rust and 15 typescript rules no layer authors. With the transform first, both passes get the same input, and the two-pass check is empty for rust and typescript, layerless and through both layers.
  - **Recognition.** It asks `wordDisplaysOf(rules, { word })` for the displays. A site counts when its content is the word, or a `CHOICE` with the word among its arms (read through `PREC`). At the base, typescript's `shorthand_property_identifier` and `shorthand_property_identifier_pattern` have no site over the bare word, only `alias(choice($.identifier, $._reserved_identifier), …)`.
  - **Every site of a display is rewritten, whatever its content:**

    | content at the site | becomes | where (upstream) |
    |---|---|---|
    | the word | `$.identifier` | rust `_type_identifier`, `_field_identifier`, `field_pattern`; typescript `member_expression`, `break_statement`, … |
    | a `CHOICE` | the choice, each arm rewritten by this table; an arm equal to an earlier arm of the choice is dropped | typescript `_property_name`, `labeled_statement`, `object`, `object_pattern`: `choice($.identifier, alias($._reserved_identifier, $.identifier))` |
    | anything else (a keyword string, a hidden rule) | `alias(<content>, $.identifier)` | typescript `object_assignment_pattern`'s `$._reserved_identifier` arm; `alias('<keyword>', $.<display>)` sites in any grammar |

  - **A choice arm keeps the choice's shape (12-03).** Where the site is itself an arm of a `CHOICE`, the rewritten choice's arms splice into that choice in place. They don't stay a choice nested in an arm; tree-sitter reads the two forms as the same language. Enrich over the unaliased rules must decide what it decided over the aliased ones, except for the dropped display. A kind that exists only because a display dissolved isn't a kind the language has.
    - **The finding.** On master, the alias's distribution left typescript `object`'s properties choice 30 flat arms with literal-only pairs, so `enrich.ts`'s arm mint (`~2076`) declined. The WIP left 5 outer arms, one of them a nested `choice($.identifier, alias(<keyword>, $.identifier))`. No literal-only sibling remained, so `mintStructuredChoiceArm` minted `object_arm` (#397) and `object_pattern_arm` (#398). Those renumbered the union ids 452–454 to 454–456.
    - The splice is the transform's `CHOICE` row, for the same reason the distribution splices an alias over a choice. The equal-arm drop below then runs over the joined choice.
    - **Test,** red first, in the transform's tests: a choice whose arm is `alias(choice($.identifier, $._kw), $.<display>)` comes back with `$.identifier` and `alias($._kw, $.identifier)` as arms of the outer choice. Over typescript's base, enrich mints neither `object_arm` nor `object_pattern_arm`.
    - **Expected:** no new kinds. The rule names in each parser's `.sittir/src/grammar.json` are the base's, minus the 8 displays, and typescript's union ids stay Task 3b's table's, 452–454.
  - **Only a choice holding a rewritten site drops equal arms:** a display's content, or a choice one of whose arms was a display site. A choice with no display site comes back unchanged.
    - The constructor split's clone blanks its optional fields (`"static:": blank()` … `"optional:": blank()`), so the derived layer holds `choice(BLANK, BLANK)` in `_method_definition_plain_class_body_member_method`.
    - Dropping equal arms in every choice collapsed that to `BLANK` on enrich's second run over the layer, so the rule failed the fixpoint.
  - **The later passes** turn `alias($._reserved_identifier, $.identifier)` into the keyword arms `alias('<keyword>', $.identifier)` (`liftAliasedHiddenRuleBodies`, then the distribution), as python's relaxation already works.
  - **Wrappers stay.** Only `ALIAS` nodes change, so a `reserved(...)` or `PREC` wrapper around the site stays where it is.
  - **`_jsx_attribute_name`** is `alias($._jsx_identifier, $.property_identifier)`, the one site whose content is neither the word nor keywords. It is unreachable from `program` in the typescript dialect (implement, on the committed `.sittir/src/grammar.json`), so its rewrite is harmless and Recognition isn't broken.
  - **Erasable syntax only:** `rule-transforms.ts` is imported by the grammar file tree-sitter's CLI runs.
  - **Fixpoint.** On enrich's own output, `wordDisplaysOf` finds no display, so the transform changes nothing, and enrich stays its own fixpoint.
  - **`mintInlineTextTokens` now receives the unaliased bodies.** The display aliases sit outside tokens, so its mints are expected unchanged. A changed text-mint name in `grammar.json` is Stop rule 4.
- **The grammar layers.** A layer must be enrich's fixpoint (`layer.ts::enrichFixpoint`, diagnostic `layer-not-enrich-fixpoint`), and a reauthored rule's `original` is the enriched rule. So the typescript layer is written in the enriched form:
  - `decorator_member_expression` (`packages/typescript/grammar.sittir.ts:846`) authors `field('property', $.identifier)`, and `ambient_declaration_module` (`:896`) authors `field('name', $.identifier)`.
  - The `member_expression` transform at `:817–828` no longer finds `rule.value === 'property_identifier'` in `original`. It widens the word reference inside the `property` field instead:

    ```ts
    ($, original) => {
    	const keywordProperties = [/* unchanged */];
    	const widenWord = (rule: any): any => {
    		if (rule.type === 'SYMBOL' && rule.name === 'identifier') return choice(rule, ...keywordProperties.map((value) => alias(value, $.identifier)));
    		if (Array.isArray(rule.members)) return { ...rule, members: rule.members.map(widenWord) };
    		if (rule.content !== undefined) return { ...rule, content: widenWord(rule.content) };
    		return rule;
    	};
    	const widen = (rule: any): any => {
    		if (rule.type === 'FIELD' && rule.name === 'property') return { ...rule, content: widenWord(rule.content) };
    		if (Array.isArray(rule.members)) return { ...rule, members: rule.members.map(widen) };
    		if (rule.content !== undefined) return { ...rule, content: widen(rule.content) };
    		return rule;
    	};
    	return widen(original);
    }
    ```

    Its witness row (`a?.for;` → `member_expression`) is the check.
- **Link (sittir only).** `stampParserVisibility` no longer meets a display.
  - `relaxedWord` and `dedupeWordArms` collapse the word arms of one choice (`$.<word>` and each `alias('<keyword>', $.<word>)`) into one word `SYMBOL` reference. `dedupeWordArms`' `alias:<display>` key goes, and so does link's `wordDisplaysOf` call.
  - The reference carries two fields beside `kindId` and `inline`, stamped once here:
    - `relaxedKeywords`: the keyword texts its collapsed arms relaxed;
    - `reservedWordsets`: the wordset names of the `RESERVED` wrapper enclosing the site, else the grammar's default set.
  - `stampParserVisibility` stops returning `relaxedLiterals` and `relaxedDisplayLiterals`.
- **The readers read the reference.** Each reads the two lists from the word reference its slot holds:
  - `compiler/model/reserved-wordsets.ts::stampReservedWordsets` becomes a read. A slot's `effectiveWordsets` is its word reference's `reservedWordsets`, and `checksReserved` and `wordLeafReserved` read them. Its `placedUnder` pass and its `AssembledAlias` branch go: they existed because a display was a node with slots of its own.
  - `factories.ts` (~183, ~335, ~448 `rejectKeywordText`) and `render-module.ts::foldsWithRelaxed` read the slot's lists.
  - **A slot that reaches the word through supertypes** (12-04, from the run). Not every checked slot holds a word reference. In typescript, 60 expression slots reach the word only through `primary_expression`, which relaxes `export` and `new`, and 38 type slots reach it through supertypes that relax nothing.
    - A slot's relaxed set is the union of `relaxedKeywords` over every word reference it reaches, directly or through its supertypes. Link stamps the supertype reference's `relaxedKeywords` once (`SubtypeRef`), and no reader walks the supertypes again.
    - The slot's reserved list is its wordsets' words minus that set.
    - **No grammar-wide subtraction remains.** With the displays dissolved, typescript's grammar-wide union covers all 35 global reserved words, because `member_expression.property` relaxes every one. Subtracting it would leave strict builders refusing nothing.
    - **Delta from base:** a slot that reaches no relaxing reference also refuses `export` and `new`, as the parser does there. That covers the word slots that relax nothing (a class name, a break label, `nested_identifier`) and the type slots. Expression slots are as base. The delta is listed in the PR body's behaviour changes.
    - **Witness:** probe the parser at one site of each kind of slot: a word slot that relaxes nothing, one that relaxes two words, an expression slot, a type slot, and any slot under a `RESERVED` wrapper that reaches the word through a supertype. Each probe fills the slot with every word in its computed list and with each relaxed word. The strict builder refuses exactly what the parser refuses.
  - `kind-id-rust.ts`: `decided_kind`'s relaxation arm is `(<keyword ids>, <word id>) => display`, where the keyword ids are the union over the word references' `relaxedKeywords`, sorted. There are no word-display arms and no `wordDisplayIds`. `relaxationTable`, `relaxedKeywordIds` and `relaxedDisplayIds` go.
  - `node-model.ts`: the grammar-level `relaxes` table goes. A slot whose value is the word gains its reference's `relaxedKeywords` and `reservedWordsets`. `tools/src/validate/common.ts::relaxesOf` reads those.
    - **The fixed word names stay a grammar-level fact** (12-04, from the run). `NodeMap.fixedNameLiterals` (python `__init__`, typescript `constructor`) are fixed tokens in templates, held by no word slot, and today both `decided_kind`'s arm and the `relaxes` table include them. So node-model writes a grammar-level `fixedNameLiterals` where `relaxes` was; `decided_kind`'s relaxation arm is the word references' `relaxedKeywords` together with the fixed word names, and its output is unchanged; and `relaxesOf` reads the same union through one helper. Without it the validator loses `__init__`'s identity.
  - `bindings/grammar-bindings.ts`: `relaxedTexts` and `relaxedFamilyOf` stop re-deriving relaxation from the rules (and `deriveGrammarBindings` stops calling `wordDisplaysOf`); they read the node model's slot lists.
  - `NodeMap.relaxedLiterals` and `relaxedDisplayLiterals` go, with every phase that carries them.
- **The derive refuses a placed claim on the grammar's word.** In `deriveGrammarBindings`, a claim with a placement (`within` not empty) whose kind is the grammar's `word` fails with the grammar diagnostic `placed-claim-on-word` (`severity: 'fail'`, `canProceed: false`), and the derive makes no split for it.
  - **Why.** The bindings spec §2.1: a bare identifier in a role slot stays an identifier, and the slot names its role.
    - Without the refusal the derive realizes such a claim as a split, an alias over the word, which is a new word display.
    - The unalias dissolves it on enrich's second run, so the only error was `layer-not-enrich-fixpoint` on the owners, naming no claim.
  - The check comes before the literal branch, so a placed fixed-text claim on the word is refused too.
  - The diagnostic names the claim (`details: { file, claim, within }`). Its proposal is to drop the claim, since the member that holds the slot names the role.
  - It joins `UNEXPECTABLE_CODES` in `compiler/diagnostics/grammar-diagnostics.ts`, beside `literal-split-not-keyword`.
  - **Cost:** one comparison per placed claim, at derive time only.
  - **Today it refuses nothing.** No grammar with bindings has a placed claim on its word once the consumers table's edits are made: rust, typescript and python on master, go and java on the rule library.
- **What stays.** `wordDisplaysOf` has one caller, `unaliasWordDisplays`, the first thing enrich runs (Step 3). `AssembledAlias` covers the 10 flat displays only; the 8 never reach `aliasEnvelopeStorages` after enrich. The raw stage (the base grammar, before enrich) still diagnoses them there, so `alias-envelopes.ts` keeps its skip of an envelope whose refs include the word (12-04, from the run: without it, typescript's raw stage raised `alias-envelope-storage-count` for `statement_identifier` and returned no rule catalog). The sweep's other work stands.

**Parser ids.** Tree-sitter numbers alias symbols last, in name order, so dropping the 8 renumbers only the aliases after them. Every other id is unchanged.

| grammar | gone | renumbered |
|---|---|---|
| rust (`ALIAS_COUNT` 9 → 6) | #477, #481, #483 | `let_chain` 478 → 477, `method_declaration` 479 → 478, `self_module` 480 → 479, `signature_method_declaration` 482 → 480 |
| typescript (`ALIAS_COUNT` 8 → 3) | #505–#508, #510 | `this_type` 509 → 505 |

**API rows** (sent to the user by brainstorm with the PR):

| grammar | removed builders (raw and `ir`) | removed guards | removed types and `TSKindId` members | `$type` at their sites |
|---|---|---|---|---|
| rust | `fieldIdentifier`, `shorthandFieldIdentifier`, `typeIdentifier` | the three `is.*` | `FieldIdentifier`, `ShorthandFieldIdentifier`, `TypeIdentifier` | `Identifier` (#1) |
| typescript | `propertyIdentifier`, `shorthandPropertyIdentifier`, `shorthandPropertyIdentifierPattern`, `statementIdentifier`, `typeIdentifier` | the five `is.*` | `PropertyIdentifier`, `ShorthandPropertyIdentifier`, `ShorthandPropertyIdentifierPattern`, `StatementIdentifier`, `TypeIdentifier` | `Identifier` (#1) |

- Slot types that named a word display name `Identifier`: typescript `member_expression.property` becomes `Identifier | PrivatePropertyIdentifier`, rust `field_expression.property` becomes `Identifier | IntegerLiteral`.
- A relaxed keyword built at a slot is `identifier('type')`, accepted where that slot's word reference relaxes `type`.
- The ids of `this_type`, `self_module`, `let_chain`, `method_declaration` and `signature_method_declaration` change (table above). Kind ids are public through `TSKindId`, so this is a row.
- **The typescript label (portable).** A label is an `identifier` in its parent's `label` member (bindings spec §2.1), so typescript no longer claims `identifier.label`. Rust still does: its `label` is a compound kind, `'` and a `name`.
  - The `label` member of `statement.labeled`, `statement.break`, `statement.continue`, `statement.block`, `statement.loop.counted` and `statement.loop.for_each` reads `V.Read<TypeScriptMap, 'identifier'>`, where it read `'identifier.label'`.
  - The per-path member table's `{ readonly label: 'identifier.label' }` entries become `'identifier'`.
  - `'identifier.label': TSKindId.StatementIdentifier` leaves the map.
  - `portable-emit-unfit-slot` "identifier.label: arm 508 builds through its holder" goes (−1).
- Otherwise the portable surface is unchanged: the vocabulary already maps every other word display to `identifier`. Any other diff under `packages/*/src/portable/` is Stop rule 4.
- node-model.json5: the 8 entries and the `relaxes` table go; a word slot gains the two lists.

**Example table** (builder slot names are master's; the exact call follows the regenerated surface):

| source | read today | read after | build after |
|---|---|---|---|
| ts `a.type` | `member_expression { object: identifier "a", property: property_identifier "type" }` (keyword token, shown #505) | `property: identifier "type"` (keyword token, shown #1) | `f.memberExpression({ object: 'a', property: 'type' })`: the `property` slot's word reference relaxes `type` |
| ts `let x: T` | `type_annotation { type: type_identifier "T" }` | `type: identifier "T"` | `f.typeAnnotation('T')` |
| ts `label: for(;;){}` | `labeled_statement { label: statement_identifier "label", body: for_statement }`; portable `statement.labeled { label: identifier.label "label" }` | `label: identifier "label"`; portable `statement.labeled { label: identifier "label" }` | `f.labeledStatement({ label: 'label', body: … })`; `bindings.scm` claims nothing for the label: its `label` member names the role |
| rust `s.field` | `field_expression { object: identifier "s", property: field_identifier "field" }` | `property: identifier "field"` | `f.fieldExpression({ object: 's', property: 'field' })` |
| rust `S { field }` | `struct_expression { name: type_identifier "S", body: field_initializer_list { shorthand_field_initializer { name: identifier "field" } } }` | `name: identifier "S"`; the initializer's `name` is already `identifier` | `f.structExpression({ name: 'S', body: f.fieldInitializerList(f.shorthandFieldInitializer({ name: 'field' })) })` |
| rust `let S { field } = s;` | `struct_pattern { type: type_identifier "S", fields: field_pattern_shorthand { name: shorthand_field_identifier "field" } }` | `type: identifier "S"`; the shorthand's `name: identifier "field"` | `f.fieldPatternShorthand({ name: 'field' })` in `f.structPattern({ type: 'S', … })` |

**Consumers that name the kinds (hand-written):**

| file | after |
|---|---|
| `packages/typescript/grammar.sittir.ts:817–828, 846, 896` | the enriched form above |
| `packages/typescript/bindings.scm:50, 505–514` | lines 505, 506, 508, 509 and 514 go. `(identifier) @identifier` covers the four `@identifier` lines. 514, `(statement_identifier) @identifier.label`, gets no replacement: a label is an `identifier` in its parent's `label` member, and the member names the role (bindings spec §2.1). A positional claim on the word is refused (`placed-claim-on-word`). Line 50's `name: (property_identifier)` becomes `name: (identifier)`. |
| `packages/types/src/vocabulary/features/labeled-control-flow/identifier.ts` | `identifier.label`'s `// claimed by rt` becomes `// claimed by r` |
| `packages/rust/bindings.scm:508–510` | the three lines go |
| `packages/codegen/src/bindings/pinned-vocabulary.ts:181, 193, 219, 315` | `K.Identifier`, told apart by the slot it sits in |
| `packages/codegen/src/emitters/envelope-claims.ts:20` | the `MemberExpressionPropertyNodeSlot.PropertyIdentifier` claim is deleted |
| `rust/crates/sittir-core/src/query.rs:433, 514, 582–587`, `sittir-node-macros/src/codec.rs:1164` (tests and fixtures) | re-expressed over `identifier` at its slot; the fixture variant renamed |
| `packages/tools/baselines/native.json` | rows keyed by the 8 move to `identifier`; refreshed from the row diff |
| `compiler/__tests__/alias-storages.test.ts` (Task 2) | the identifier-alias case asserts the 8 have no node; its `this_type` line stays |
| tests naming the kinds: `packages/{rust,typescript}/tests/*` (about 25 files), `packages/codegen/src/**/__tests__/*` (about 15), `packages/tools/tests/*` (about 6) | re-expressed as `identifier` at the slot; each changed expectation goes in the PR body |
| `packages/*/grammar.bindings.ts` (derived) | regenerated (`bindings-inventory --write`); a change beyond these names is Stop rule 4 |

**Stops** (none is known to fail; Step 1 checks each):
1. **A site the Recognition doesn't cover.** A site aliased to one of the 8, in a rule reachable from the root, whose content holds anything but the word, keyword strings, and hidden rules of keyword strings. Report the rule and the site. `_jsx_attribute_name` is unreachable and doesn't count.
2. **Render spacing.** `options.rs` `EdgeSite` boundary arms name `type_identifier` as a neighbour: rust #483 five times, typescript #510 six times. After this task they name `identifier`. A site with arms for both `identifier` and a dropped display carrying different marks is a stop: report the site and the two marks.
3. **The bindings.** A claim that told kinds apart only by a word display, other than those the consumers table settles. A role is its slot's (bindings spec §2.1), and a placed claim on the word is never the fix.
4. **The parse.** Any corpus tree that differs in anything but the 8 names (Step 1).
5. **`layer-not-enrich-fixpoint`** naming a rule other than `member_expression`, `decorator_member_expression` and `ambient_declaration_module`.
6. **The derived typescript layer doesn't evaluate.** After Step 4's `--write`, an edit callback in `packages/typescript/grammar.bindings.ts` throws.
   - It was seen once, in a tree mid-run: `object`'s relax path `1/properties:/0/0/0` threw "member.members is not iterable".
   - Recheck in a clean state after this amendment. If it persists, report the rule, the path and the error.
7. **The typescript label slots' types.** After regen, typescript's generated portable map types the `label` slots (§ API rows) `identifier` without a hand-written override. If it gives another type, or needs an override, report the path and the type.

Not a stop: the builders plan's typescript fold narrowing (`name: PropertyIdentifier` against `name: TypeIdentifier`) collapses, since both positions now take `identifier`. sittir-design drops that type pin.

- [x] **Step 1: The checks, before any edit.**
  - Probe: list each site in the rust and typescript base grammars aliased to one of the 8, with its content and whether its rule is reachable from the root. Expected: the forms in the design's table, and `_jsx_attribute_name` unreachable (stop 1).
  - Read each `options.rs` boundary arm that names #483 or #510 beside an `identifier` arm (stop 2).
  - Read the bindings claims in the consumers table (stop 3).
- [x] **Step 2: Write the failing tests.**
  - `packages/codegen/src/dsl/__tests__/unalias-word-displays.test.ts`: over a minimal grammar with `word: 'identifier'`, each row of the design's table:
    - a display site over the word;
    - a keyword arm inside `reserved('properties', …)`;
    - a display over `choice($.identifier, $._reserved_identifier)`, as its only site;
    - a choice holding `$.identifier` beside a display arm.

    The results are `$.identifier`, `reserved('properties', alias('type', $.identifier))`, `choice($.identifier, alias($._reserved_identifier, $.identifier))`, and one word arm.
  - Two more rows in the same file:
    - a grammar holding `choice(BLANK, BLANK)` and no display: every rule comes back unchanged;
    - a choice holding `$.identifier` beside a display arm: one word arm, as above.
  - **The derive's refusal, red first:** `packages/codegen/src/bindings/__tests__/grammar-bindings.test.ts`. Over a minimal grammar with `word: 'identifier'`, the claim `(labeled_statement label: (identifier) @identifier.label)` fails with `placed-claim-on-word`, whose details name the claim, and the bindings hold no split. It fails before Step 4's refusal.
  - **The rust regression shape:** an inline hidden rule `_type_identifier: alias($.identifier, $.type_identifier)` referenced from two rules, run through `enrich` twice, gives equal rules, rule by rule. It fails with the transform placed after `EnrichCtx.create`.
  - A link unit test: a choice of `$.identifier` and two `alias('<keyword>', $.identifier)` arms under `reserved('properties', …)` yields one word reference with `relaxedKeywords` the two texts and `reservedWordsets` `['properties']`.
  - The example table, read and built in both storages, in `packages/{rust,typescript}/tests/alias-identity.test.ts` (with Task 6's rows).
- [x] **Step 3: Enrich.**
  - Add `unaliasWordDisplays` and call it first in `enrich` (on `baseRules`, before `mintInlineTextTokens`).
  - Remove the experiment's `SITTIR_EXPERIMENT_EARLY` flag, so the one placement is unconditional.
  - Drop equal arms only in a choice holding a rewritten site (design).
  - Write the typescript layer's three sites in the enriched form.
  - `literalAliasStoragePlan` no longer calls `wordDisplaysOf`, since no display reaches it once the transform has run. Its skip of a literal aliased to the word itself stays. So `wordDisplaysOf` has one caller, `unaliasWordDisplays`.
- [x] **Step 4: Link and the readers,** as the design says.
  - **The derive's refusal** (`placed-claim-on-word`, design). Step 2's refusal test passes. Its glossary edit is in Task 8.
  - **Then regenerate the derived bindings layers,** before any regen that judges the fixpoint: `pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --write`.
  - **Why the order matters.** The `packages/typescript/grammar.bindings.ts` written before this task carries display aliases in its edit callbacks (`alias("constructor", $.property_identifier)`, `$.statement_identifier`, `$.shorthand_property_identifier`). Enrich now dissolves them, so the stale file fails `layer-not-enrich-fixpoint` on typescript's remaining 11 rules.
  - **Expected** after `--write`:
    - the three `packages/*/grammar.bindings.ts` name none of the 8, and typescript's holds no `label_identifier`;
    - no `placed-claim-on-word`;
    - typescript's layer evaluates (stop 6).

    A display name that survives means the derivation still names a display: Stop rule 4.
- [x] **Step 5: The consumers table.**
- [x] **Step 6: Verify.**
  - The Step 2 tests pass.
  - `pnpm run regen:all`, run after Step 4's `--write`, passes with no `layer-not-enrich-fixpoint` (stop 5).
  - **The parse is the same.** Extract the base's `.sittir` with `git archive 0e0f42e97 packages/{rust,typescript}/.sittir | tar -x -C <scratchpad dir>` (no worktree), build both parsers, and parse every upstream and local corpus entry of rust and typescript with each. Expected: each pair of S-expressions is equal once the 8 names are replaced by `identifier` (stop 4). The command lines are not checked; the comparison is the gate.
  - **The generated diff** is § Expected generated diff, compared with the ids mapped by the table above: a python script replaces each renumbered old id with its new id in the base's files before diffing.
  - `pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --check` passes once the derived files are regenerated.

### Task 4: node-model.json5 and its readers

- [x] **Step 1: Write the alias entry** in `node-model.ts`.
  - Delete `aliasStorage` from `SerializedNodeBase`, and its line in `serializeNode`.
  - Add:

```ts
interface SerializedAlias {
	kind: string;
	modelType: 'alias';
	aliasStorage: string;
	typeName: string;
	irKey: string;
	builderPath?: readonly string[];
	builderPathAlternates?: readonly (readonly string[])[];
	seated?: true;
	renamedFrom?: string;
	splitFrom?: string;
	variantOf?: string;
}

function serializeAlias(node: AssembledAlias, storage: StorageNode): SerializedAlias {
	return {
		kind: node.kind,
		modelType: 'alias',
		aliasStorage: storage.kind,
		typeName: node.typeName,
		irKey: node.irKey,
		...(node.builderPath === undefined ? {} : { builderPath: node.builderPath }),
		...(node.builderPathAlternates === undefined ? {} : { builderPathAlternates: node.builderPathAlternates }),
		...(node.seated ? { seated: true } : {}),
		...(node.renamedFrom === undefined ? {} : { renamedFrom: node.renamedFrom }),
		...(node.splitFrom === undefined ? {} : { splitFrom: node.splitFrom }),
		...(node.variantOf === undefined ? {} : { variantOf: node.variantOf })
	};
}
```

  - **The builder path is identity** (12-04, from the run): an alias entry writes its own `builderPath` and `builderPathAlternates`, the display's builder route, and `resolvedModelNodes` takes every identity field from the alias entry, never from its storage, which supplies shape only. Without them the spread took the storage's (`method_declaration` → `["functionDefinition"]`), and `bindings-inventory --check` reported 24 routed members no interface declares. The types above are the shape implement confirms against `AssembledAlias`.
  - Add `| SerializedAlias` to `type SerializedNode`. `serializeNode`'s `alias` case (R1) returns `serializeAlias(n, n.storageNode)`.
  - `buildNodeModel` skips the factory-data fields for an alias entry: right after `serializeNode(...)`, write `if (serialized.modelType === 'alias') { nodes.push(serialized); continue; }`.
- [x] **Step 2: The reader helper** in `bindings/input.ts`:

```ts
export interface NodeModelAlias {
	readonly kind: string;
	readonly modelType: 'alias';
	readonly aliasStorage: string;
	readonly typeName: string;
	readonly irKey: string;
	readonly builderPath?: readonly string[];
	readonly builderPathAlternates?: readonly (readonly string[])[];
	readonly seated?: true;
	readonly renamedFrom?: string;
	readonly splitFrom?: string;
	readonly variantOf?: string;
}

export type NodeModelEntry<N extends { readonly kind: string }> = N | NodeModelAlias;

export function resolvedModelNodes<N extends { readonly kind: string; readonly modelType?: string }>(entries: readonly NodeModelEntry<N>[]): readonly N[] {
	const byKind = new Map(entries.flatMap((entry) => (entry.modelType === 'alias' ? [] : [[entry.kind, entry as N] as const])));
	return entries.map((entry) => {
		if (entry.modelType !== 'alias') return entry as N;
		const alias = entry as NodeModelAlias;
		const storage = byKind.get(alias.aliasStorage);
		if (storage === undefined) throw new Error(`node model: alias '${alias.kind}' names storage '${alias.aliasStorage}', which has no entry`);
		const { modelType: _alias, ...identity } = alias;
		return { ...storage, builderPath: undefined, builderPathAlternates: undefined, renamedFrom: undefined, splitFrom: undefined, variantOf: undefined, seated: undefined, ...identity };
	});
}
```

  - `NodeModelRecord.nodes` holds `NodeModelEntry<NodeModelNode>`, and `nodesOf` returns `resolvedModelNodes(...)`.
  - Keep `aliasStorage` on `NodeModelNode`, on `ModelNode` (`facts.ts`) and in `slotModelOf`. A resolved alias node carries its storage's kind there, for the claims row in § Dispatch removed, and every other node carries `null`.
  - Export the three new names from `bindings/index.ts`.
- [x] **Step 3: The tools loader.** In `tools/src/validate/common.ts`:
  - Name today's inline node type `ParsedModelNode`, and make the field `nodes?: ReadonlyArray<NodeModelEntry<ParsedModelNode>>`.
  - At the top of `parseNodeModel`, write `const nodes = resolvedModelNodes(model.nodes ?? []);`, and read `nodes` wherever it read `model.nodes`.
  - Do the same for any reader the compiler names, among them `inventory/index.ts`, `census/hoisted.ts` and `census/spelled-trivia.ts`.
- [x] **Step 4: Type-check both packages.** Expected: clean except the `table.ts` line.
- [x] **Step 5: The bindings derive the same.** Run `pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --check`.
  - Expected: it passes for every grammar. Task 5's regen then leaves every `packages/*/grammar.bindings.ts` and the vocabulary outputs byte-identical.
  - Any difference is Stop rule 4, sent to brainstorm as an exception for the user.

### Task 5: Regen, diff, first commit

- [x] **Step 1: Regen.** `pnpm run regen:all 2>&1 | tail -30`. Expected: every grammar regenerates and the native builds pass. A throw is Stop rule 1 (or 7 for a `storageNode` read).
- [x] **Step 2: Diff against § Expected generated diff.**
  - For each of the 7 flat displays that keep their output, python counts the hunks naming its kind or type name in every generated file except the two node-model files. Expected: 0.
  - List the 3 fixed-text aliases' hunks against that section's bullet.
  - Run the `build-table.ts` key-set check.
- [x] **Step 3: The first commit.** Commit by pathspec: the source patch, Tasks 1–5, the test files and every regenerated output. The message names each part and ends with the `Co-Authored-By` and `Claude-Session` trailers. Push. If the guard refuses, that's Stop rule 6.

### Task 6: Tests, rows, the fixed-text probes

- [x] **Step 1: Run the suite.** `pnpm test > /tmp/alias-suite.txt 2>&1; tail -40 /tmp/alias-suite.txt`.
- [x] **Step 2: Re-express each failure that names one of the 8 word displays,** as Task 3c's consumers table says.
  - `x.content()` on one of them becomes `x.$text` on the `identifier` at that slot.
  - `f.typeIdentifier({ content: f.identifier('a') })` becomes the slot's text, `'a'`, or `f.identifier('a')`.
  - An expected kind among the 8 becomes `identifier`.
  - **The candidate files:**
    - `packages/rust/tests/identity.test.ts`, `whitespace-trivia.test.ts`;
    - `packages/typescript/tests/alias-envelope-identity.test.ts`, `alias-envelope-rebuilt-alone.test.ts`, `nested-child-options.test.ts`, `own-text-leaf-affix.test.ts`, `parsed-with.test.ts`;
    - `packages/codegen/src/emitters/__tests__/render-module-emit.test.ts`: its envelope cases around line 800 expect `envelope-holds-visible-kind`, and the `TypeIdentifierNode` case moves to `match_pattern`.
  - Fixtures that build node maps, or nodes typed `AssembledNode`, follow the recipes. A fixture that builds an `AssembledAlias` passes its own table.
  - List every changed expectation in the PR body. Any other failure is Stop rule 3.
- [x] **Step 3: Add the rows** in `packages/typescript/tests/alias-identity.test.ts` and `packages/rust/tests/alias-identity.test.ts`. Run each in both storages (`describe.each(['object', 'arena'])`, with the engine options `alias-envelope-identity.test.ts` uses).
  - **Task 3c's example table,** each row read, built and round-tripped with the same kinds as its parse.
  - **The 3 fixed-text aliases:**
    - the inputs: `this_type` at a `this` type position the typescript corpus has; `self_module` in `use self::a;`; and `crate_visibility_modifier` in `crate fn f() {}`, or else the corpus entry that holds one.
    - Each reads with its own kind and its text, builds through its factory and renders its text, and round-trips with the same kinds.
    - A read by descendant index (`engine.read(tree, i)`) gives the alias's own kind, as a nested read does (12-05).
    - A failure is Stop rule 9.
  - **Relaxed keyword (typescript):** `a.type` reads as `identifier` with `$text` `type`, and rebuilds the same.
  - **Reserved words at a site (typescript):**
    - `a.class` builds `member_expression` with property `class`;
    - `identifier('class')` at a site whose word reference reserves `class` (a variable declarator's `name`) is refused with the reserved-word error the neighbouring tests expect;
    - the bare builder `f.identifier('class')` behaves as on master (not checked: record what master does first).
  - **Flat display output:** for `interface_body` (typescript) and `method_declaration` (rust), the render of a parse equals the render of its storage kind's parse with only the kind name changed.
- [x] **Step 4: Run the suite again.** Expected: all green. Isolate a new failure with a WIP commit and `git switch --detach 0e0f42e97`, never a stash.
- [x] **Step 5: Commit** by pathspec, and push.

### Task 7: Native (`content =` kept, `wraps_hidden` gone)

- [x] **Step 1:** Run `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace` and `cargo test --workspace --no-default-features`. Expected: all pass, including `query::tests::an_envelope_slot_is_the_hidden_rule_it_wraps`.
- [x] **Step 2:** Python counts `content = content` in `rust/crates/sittir-python/src/render/node.rs` and `rust/crates/sittir-rust/src/render/node.rs` (expected ≥ 1 each), and `wraps_hidden` in `rust/crates` (expected 0).
- [x] **Step 3: An envelope takes its content's layout only when the content is its own node.**
  - **The finding.** `read::envelope_layout`'s first arm is guarded by `Some(layout) if layout.trivia.is_some()`, so it takes the content's layout whenever the content has trivia. Its doc limits that to a content that names the envelope's own node.
    - For an envelope whose content is a child, the arm moves the content's inner trivia onto the envelope. In rust `|(/* c */)| 1`, the comment inside the tuple pattern's parentheses lands on `closure_parameter`'s inner side. Master does the same.
    - The ruling: the content keeps its trivia, where the tree places it.
  - **The two envelopes left have child content.** Rust `closure_parameter` is `alias($._pattern, $.closure_parameter)`, and python `as_pattern_target` is `alias($.expression, $.as_pattern_target)`. Both alias a supertype, so the parser issues the alias's node with the concrete subtype as its child (python's `node-types.json` gives `as_pattern_target` one child, of `expression`'s subtypes).
    - Master's own-node envelopes are rust's three word displays (`type_identifier`, `field_identifier`, `shorthand_field_identifier`: `content = content` without `wraps_hidden`). Task 3c drops them.
  - **Test first,** in `rust/crates/sittir-parity-tests/tests/`. Each case asserts in both storages, and its render is exact before and after an edit elsewhere in the source.
    - Rust `|(/* c */)| 1`: the envelope holds no trivia, and its content holds `[[], [(11,18)], []]`.
    - Python, the same shape: an `as_pattern_target` whose content holds a comment inside its own delimiters, for example `with a as (b  # c\n): pass\n`. Not checked: that this source parses with the comment inside `parenthesized_expression`; if it doesn't, take a corpus source that does, and name it in the PR body.
    - **Expected:** both red under today's arm.
  - **The fix.** The arm fires only when the content is the envelope's own node, as its doc says. No grammar has such an envelope once Task 3c lands, so the fix is to remove the arm and whatever only feeds it:
    - the arm, and `envelope_layout`'s `taken` parameter: every envelope takes its own node's sides (`ctx.layout(index, at, false)`), and its content keeps its own layout;
    - each piece of `sittir-node-macros/src/expand.rs::envelope_body` and `read.rs` that only feeds it. Read `envelope_body`'s `#hidden`, `#restore` and `#take_layout`, and `take_layout_keeping_at`, and list each one with whatever else reads it.
  - **Prove there is no own-node envelope before removing the arm.** Count the envelopes whose content is the envelope's own node over the five grammars' corpora in both storages, through the read and through `engine.rs::snapshot_layout`, with a counter in an uncommitted build. **Expected:** 0. Today's arm has a nonzero hit count, from child content, so its hits are not the measure. A nonzero own-node count is Stop rule 6.
  - **Gate:** the tests pass in both storages, then Step 1's three cargo runs. A gate that fails is Stop rule 6.
  - **The PR body** lists this as a behaviour fix to trivia placement on master, in rust's `closure_parameter`, and in python's `as_pattern_target` if its test was red.
- [x] **Step 4: Commit** Step 3's removal, and any fix a gate needed.

### Task 8: Glossary, gates, Codex, PR

- [x] **Step 1: Glossary,** through `mcp__infigraph__doc_entry` with `path` = the worktree and `apply=true`.
  - `rekey` `AssembledAlias` → `AssembledSupertypeEnvelope`, and `replace` its body: "An alias over a hidden supertype (python `as_pattern_target`, rust `closure_parameter`). It is an envelope with one `content` slot holding the supertype; its model type is `supertypeEnvelope`."
  - `replace` `aliasEnvelopeStorages`: "Maps each alias over a visible kind to its one storage. An alias over a supertype is left out and stays an `AssembledSupertypeEnvelope`; an alias with several storages is the `alias-envelope-storage-count` diagnostic."
  - `create` entries:
    - `AssembledAlias` (the class): an alias over a visible kind, holding its identity, model type `alias`, its storage kind id, and the per-kind facts it declares; it holds no shape. `storageNode` looks the storage up in the grammar's type-id table on first read and keeps it, and throws `alias-storage-missing` when no node has the id;
    - `StorageNode`;
    - `storageNodeOf`: the storage node when the model type is `alias`, the node otherwise; every class test, model-type comparison and shape read on a node that may be an alias asks it;
    - `aliasesByStorage`;
    - each function the derived getters moved into;
    - `KindIdentity`, `KindIdentityCtx` and `kindIdentityOf`;
    - `resolvedModelNodes`, `NodeModelAlias` and `NodeModelEntry`;
    - `wordLeafKinds`;
    - `refuseVisibleContent`;
    - `unaliasWordDisplays`: rewrites each alias to a word display (`wordDisplaysOf`) to the word, a keyword arm to `alias('<keyword>', <word>)`, so the parser issues the word at those sites. Only a choice holding a site it rewrote drops an equal arm.
  - `replace` `wordDisplaysOf`: its one caller is `unaliasWordDisplays`, the first pass of enrich; link no longer asks it.
  - `edit` `deriveGrammarBindings`: a placed claim on the grammar's word is refused with `placed-claim-on-word`, naming the claim, since a word in a role slot stays the word and the slot names its role. `edit` `stampParserVisibility`, `dedupeWordArms` and `stampReservedWordsets` for the word reference's `relaxedKeywords` and `reservedWordsets`.
  - `edit` `assemble`'s entry: it builds each alias in its main loop, fills `nodeByKindId` right after `collectAnonymousNodes`, and reads every alias's storage node once.
  - `delete` each of these that has an entry: `layoutNodeOf`, `layoutDisplaysOf`, `copyAliasEnvelopeBodies`, `linkAliasStorages`, `aliasStorageOf`, `aliasPatternLeaf`, `placedAlias`, `UnreservedWordFactory`, `unreservedWordFactory`, `slotUnreservedAliases`, `refuseSharedRowContent`, `emitPlacedAliasFactory`, `emitUnreservedWordFactory`.
  - Search `scope="docs"` for each deleted name and edit the prose.
  - `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`. Expected: no rise.
  - Commit by pathspec and push.
- [x] **Step 2: Gates on the final head:**
  - Task 3 Step 3's python check, run again: no type can catch an unconverted model-type comparison, so this is a gate. Any hit fails it;
  - `pnpm run regen:all` (clean);
  - validate counts in both storages, and `pnpm run validate:history`;
  - `pnpm test`;
  - `pnpm run type-check`;
  - `pnpm run lint`;
  - Task 7's cargo gates.
- [x] **Step 3: Codex once:** `/codex:adversarial-review --base 0e0f42e97`. The focus: "a class test, model-type comparison or shape read that reaches an alias without `storageNodeOf`; a read of `storageNode` before assemble fills `nodeByKindId`; a switch whose `alias` case loses the alias's identity; a per-kind member the alias declares with the wrong value; readers of node-model.json5 that skip `resolvedModelNodes`; the 3 fixed-text aliases in native". Fix what it confirms, rerun the covering gates, and commit.
- [x] **Step 4: Push and open the PR.**
  - Run `gh pr list --head fix/alias-identity`, then `git push origin <full sha>:refs/heads/fix/alias-identity`, then check with `git ls-remote origin fix/alias-identity`.
  - Open the PR unarmed. Its body starts `Owner: sittir-implement` and ends with the generated-with line and the session link. It holds:
    - the example table: Task 3c's rows, `method_declaration`, `this_type` and `as_pattern_target`, each with source → read → type → build;
    - **the API rows:**
      - Task 3c's rows: the 8 word displays' builders, guards, types and `TSKindId` members go, `$type` at their sites is `Identifier`, slot types name `Identifier`, a word slot carries `relaxedKeywords` and `reservedWordsets` in node-model.json5, and five alias ids renumber;
      - `PortableCallShape` and `FactoryShape` lose `'placed'`;
      - in node-model.json5, an alias entry holds only its identity and `aliasStorage`;
      - model type `'alias'` now means an alias over a visible kind, and `'supertypeEnvelope'` names the supertype envelopes;
    - § Dispatch removed, the sweep's batch sizes with the R5 count, and § What the alias declares;
    - the 3 fixed-text aliases' native move, with their probes;
    - the `identifier.label` unfit row, gone (−1);
    - each moved validation row with its cause, and the `validate history` diff;
    - the go, java and csharp inventory, as a note for engine-api's rebase:
      - go: `field_identifier`, `label_name`, `package_identifier`, `type_identifier` ← `identifier`; `type_constraint` ← hidden `_type`, also flat ← `type_elem`;
      - java: `type_identifier`;
      - go's `(label_name) @identifier.label` goes as typescript's label line does;
      - go's 11 primitive-type claims on `type_identifier`, e.g. `((type_identifier) @type.primitive.integral.int8 (#eq? … "int8"))`, need a ruling at the rebase. Without the display, `(identifier)` with the same text test also matches a value named `int`.
      - csharp: `element_binding_expression`, an envelope over the list `arguments`, also flat ← `bracketed_argument_list`; `implicit_parameter`, a flat polymorph over `identifier`.
- [x] **Step 5: Report** to sittir-brainstorm with the PR link, the head sha and the API rows. Tick this plan's steps and update its Status line on the branch.

## History

- **2026-12-02:** handed to sittir-implement, with `fix/alias-identity` at `0e0f42e97` and nothing committed. The tree held Task 0, Task 1 and part of Task 2 from the previous version of this plan; Task 2 Step 1 says which of those edits stood. Task 3c was added the same day. Task 3b was amended the same day: boundary arms keyed by the decided kind, the shown id from the parser's symbol map, `AnyNode` admitting a fixed-text alias through its storage's variant, and (12-03) the parsed-tree walk listing a unit by its holder's slot unit function.
- **2026-12-03:** Step 6's root is the entry's `parseId`, stamped through the union folds where entries are collected; regex `class_range`'s dash gate is answered by the cell's decided kind; Task 3c's rewritten choice splices into a choice it is an arm of.
- **2026-12-05:** Tasks 0–8 done and the PR opened. The adversarial review ran on the PR: two findings fixed, one declined. Amended the same day: a resolved alias node keeps `aliasStorage` for the slot names the bindings write on its storage's kind; an alias redeclares no storage fact; a fixed-text alias keeps its own `AnyNode` unit. Merged the same day.
