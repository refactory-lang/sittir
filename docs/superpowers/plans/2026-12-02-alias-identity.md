# Alias Identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Task 3 (the sweep) is built for Haiku agents: every change is a recipe, every site a recipe can't settle is decided here, and implement reviews each batch.

**Goal:** An alias over a visible kind stops being an envelope.
- **What the node map holds.** For each alias it holds the alias's node, typed `AssembledAlias<T>`. That node has model type `'alias'`, the alias's identity and per-kind facts, and its storage node as `storageNode: T`.
- **How code dispatches on an alias.** Only through `modelType`: each model-type switch has an explicit `alias` case, and model-type comparisons read through `storageNodeOf`. Class tests stay `instanceof`, asked of `storageNodeOf(x)`.
- **What goes.** Nothing reaches a storage by name or by an alias field: `aliasStorageOf`, `aliasStorageNode`, `aliasDisplays`, `layoutNodeOf` and `aliasStorage` on resolved model nodes are all removed.
- **Renamed.** Today's alias over a supertype becomes `AssembledSupertypeEnvelope`.
- **API.** The 8 identifier aliases lose `content()`.

**Architecture:**
- **Normalize** (`aliasEnvelopeStorages`) classifies each alias by its storage: a visible storage gives an alias's node, a supertype storage an `AssembledSupertypeEnvelope`, and a hidden storage an `AssembledEnvelope`.
- **Assemble** records each alias's identity and storage type id. **Link** finds each storage by type id through `nodeByKindId` and builds the alias's node: `aliasNodeOf(identity, storageTypeId, storage)` = `Object.create(storage, own)`.
- **The guard.** `own` holds every per-kind field: the identity, `modelType: 'alias'`, `storageTypeId`, `storageNode` and the per-kind facts. It `satisfies` a type built from § Field classification, so a field nobody classified fails to compile.
- **Groups and layout.** Grouping the alias nodes by `storageTypeId` gives a storage's display ids. A node owns its native layout when `modelType !== 'alias'`, so the three aliases over a fixed-text leaf take their storage's layout (the user's ruling).
- **node-model.json5** writes an alias entry as `modelType: 'alias'`, its identity, and `aliasStorage: "<storage kind>"`. Only `resolvedModelNodes` reads that key, and a resolved node carries no `aliasStorage`.

The diagram shows the types after the change.

```mermaid
classDiagram
    class AssembledAlias~T~ {
      modelType = 'alias'
      storageTypeId: number
      storageNode: T
      identity and per-kind facts (own)
      shape (through the prototype; see § What still reads through the prototype)
    }
    class StorageNode {
      Exclude~AssembledNode, AssembledAlias~
    }
    AssembledAlias~T~ ..> StorageNode : storageNode, from nodeByKindId.get(storageTypeId) at link
    class storageNodeOf {
      x.modelType === 'alias' ? x.storageNode : x
    }
```

**Tech Stack:** TypeScript (ESM, `.ts` imports), `tsrs`, vitest, Rust (`sittir-core`, `sittir-node-macros`) with cargo, the codegen emitters, `pnpm run regen:all`, `sittir validate`.

**Spec:** `docs/superpowers/specs/2026-09-21-alias-identity-design.md`, the 2026-12-02 amendment and § A.6 (master `2a3b47df6`). brainstorm owns the spec text. If this plan and the spec disagree, stop and ask (Stop rules).

**Status:** Handed to sittir-implement 2026-12-02. The branch `fix/alias-identity` is at `0e0f42e97`, with nothing committed.
- **In the tree:** Task 0, Task 1, and part of `1de5ca7da`'s Task 2. Task 2 Step 1 says what stays.
- **The user's rulings this version follows:**
  - `modelType` drives dispatch, and type ids drive lookups;
  - the alias holds its storage node through a generic parameter;
  - class tests are asked of the storage node;
  - `modelType !== 'alias'` replaces `layoutNodeOf`.
- **One open point:** whether `storageNode` is a lazy getter goes back to brainstorm with a reason (§ Why `storageNode` is set at link).

**Appendix:** `docs/superpowers/plans/2026-12-02-alias-identity-class-tests.md` lists every `instanceof` site (recipe R3).

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/{rust,python,typescript,regex,scm}/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-{rust,python,typescript,regex,scm}/src/*`, and the generated `packages/{rust,typescript,python}/tests/nodes.test.ts`. Change the emitter, then run `pnpm run regen:all`.
- **No stash, amend, rebase, revert or force-push. Never `--no-verify`.** Commit by pathspec. Check in one call, then commit in a separate call.
- **Glossary, not comments.** No explanatory comments in `packages/{codegen,common,tools,types}/src`. Each new exported declaration gets a glossary entry in the same PR, through `mcp__infigraph__doc_entry` (op, target, `path` = the worktree, `apply=true`).
- **Naming.** No spec, plan, PR or task numbers in code, comments or docs. No new jargon, and never the word "Wrapper". The object for an alias is "the alias's node", never a "view": "view" names a node's run-time surface over its record.
- **Tooling.** Use `tsrs` for type-checks, not `tsc`. grep inside a Bash command is blocked by a hook: search with Infigraph `search` (`regex=true`), or python.
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- **The PR.** No merge and no arming of the PR without the user's word. The PR body starts with `Owner: sittir-implement`.

## Commits

The pre-commit manifest guard accepts codegen source only together with its regenerated outputs.
- **The first commit lands at the first regen the guard accepts** (Task 5 Step 4). It holds the source patch, Tasks 1–4 and every regenerated output.
- **After it, one commit per task:** Task 6 (tests and rows), Task 7 (only if a native gate needed a fix), Task 8 (glossary). Push each by its literal full sha (Task 8 Step 4's rule).

## Stop rules (the executor makes no judgment calls)

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the line, the full error and the step, when any of these happens:

1. A compiler error matches no recipe in § Recipes.
2. A site matches a recipe's "else": an `instanceof` that is neither bare nor narrowed-then-used, or a comparison or switch the recipes don't cover. Or a site in § Dispatch removed no longer reads as quoted.
3. A test fails that is not on the Task 6 list, or a listed test fails for a reason other than its row's.
4. The generated diff has a hunk outside § Expected generated diff, or one of the 7 flat displays that keep their output is not byte-identical where that section says it must be.
5. A validation number in `validate history` moves without a cause listed in § Expected validation rows.
6. A step's command output differs from its Expected line.
7. Assemble or link throws (`alias-storage-missing`, `alias-storage-is-alias`, `alias-variant-parent`).
8. The guard (`satisfies AliasNodeOwn`, `aliasNodeKeysExist`) fails for a field the table doesn't classify.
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

type NodeMemberKey<N> = N extends unknown ? keyof N : never;
export type AliasNodeShapeKey = /* § Field classification, the Shape rows, as string literals */;
export type AliasNodeDerivedKey = /* § Field classification, the Derived rows */;
export type AliasNodePerKindKey = Exclude<NodeMemberKey<StorageNode>, AliasNodeShapeKey | AliasNodeDerivedKey | 'modelType'>;

export type AssembledAlias<T extends StorageNode = StorageNode> = Omit<T, 'modelType'> & {
	readonly modelType: 'alias';
	readonly storageTypeId: number;
	readonly storageNode: T;
};

export type AssembledNode = StorageNode | AssembledAlias;

export type AliasNodeOwn = { readonly [K in AliasNodePerKindKey | 'modelType' | 'storageTypeId' | 'storageNode']: unknown };

export function storageNodeOf(node: AssembledNode): StorageNode {
	return node.modelType === 'alias' ? node.storageNode : node;
}

export function aliasNodeOf(identity: KindIdentity, storageTypeId: number, storage: StorageNode): AssembledAlias;
export function aliasesByStorage(nodeMap: Pick<NodeMap, 'nodes'>): ReadonlyMap<number, readonly AssembledAlias[]>;
```

- **`AssembledAlias` is now this type,** the user's `AssembledAlias<K, T extends AssembledNode<K>>`. The source patch's class `AssembledAlias { modelType; identity; storageTypeId }` is deleted.
  - No kind parameter `K`: the node classes take a rule type (`AssembledNodeBase<R>`), not a kind, so nothing binds `K`. A kind-name literal parameter, if wanted, is a question for brainstorm.
  - Assemble keeps each alias's identity and storage type id in a local `{ identity: KindIdentity; storageTypeId: number }` array until link.
- **`storageNodeOf`** is the one helper every class test and model-type comparison asks. Its comparison is the sanctioned dispatch on an alias. `storageNode` is typed `T`, and no lookup happens at the sites. The name keeps the spec's field name. The glossary's `storageTargetOf` (a supertype's sole subtype) and `storageKindOfRef` don't collide with it.
- **`aliasNodeOf`** builds the literal of every per-kind field `satisfies AliasNodeOwn`: the identity, `modelType: 'alias'`, `storageTypeId`, `storageNode: storage`, and the per-kind facts. It returns `Object.create(storage, descriptors) as AssembledAlias`, with each field writable, enumerable and configurable.
- **`aliasNodeKeysExist`:** `const aliasNodeKeysExist: [Exclude<AliasNodeShapeKey | AliasNodeDerivedKey, NodeMemberKey<StorageNode>>] extends [never] ? true : never = true;` in `node-map.ts`.
- **`aliasesByStorage`** groups the nodes whose model type is `alias` by `storageTypeId`, cached per `NodeMap` in a `WeakMap`. Call it only after assemble returns.
- **Deleted from `AssembledNodeBase`:** the fields `aliasStorageNode` and `aliasDisplays`, and the getter `aliasStorage`. The functions `layoutNodeOf` and `layoutDisplaysOf` are deleted too.

## Why `storageNode` is set at link, not a lazy getter

The user said `storageNode` "would be lazy init getter probably". Two facts argue against it while the alias's node is built on its storage. brainstorm has them for the user.

1. **`Object.create(storage, …)` needs the storage when the alias's node is built.** Its prototype is the storage node. So the storage is already in hand at that moment, found by `nodeByKindId.get(storageTypeId)`, and a later lazy lookup would look up what the prototype already is.
2. **A getter needs a reference to the type-id table.** `nodeByKindId` is built inside `assemble` and handed to `NodeMap`. A lazy getter would have to close over it, so each alias's node would hold the whole table to find one node. It would also throw if read before the table exists: every pass between assemble's main loop and the line that fills `nodeByKindId` (Task 2 Step 5 lists them).

A lazy getter fits only if the alias's node is not built on its storage, that is, if the user drops `Object.create` (§ What still reads through the prototype). In that design, assemble would create the alias's node in its main loop with no storage, and `storageNode` would look it up on first read. Until the user says otherwise, `storageNode` is an own field that `aliasNodeOf` sets at link, from the type-id lookup.

## Field classification

Every public member of every node class:
- **Per-kind:** own on the alias's node, set by `aliasNodeOf`.
- **Shape:** reached through the prototype, or through `storageNode` after narrowing.
- **Derived:** a getter that reads only per-kind fields through `this`.

| member (class) | class | on the alias's node |
|---|---|---|
| `modelType` (every class) | per-kind | `'alias'` |
| `storageTypeId`, `storageNode` (alias only) | per-kind | the storage's kind id, and the storage node from `nodeByKindId` |
| `kind`, `kindEntry`, `seated`, `ownSurface`, `renamedFrom`, `splitFrom`, `variantOf`, `display`, `typeName`, `factoryName`, `hidden`, `irKey` (base) | per-kind | the alias's identity |
| `annotations` (base getter) | per-kind | the alias's own rule annotations |
| `ruleMetadata` (base getter) | per-kind | `undefined` |
| `typeKey`, `builderPath`, `builderPathAlternates` (base) | per-kind | `undefined`; ir-surface writes them per kind later |
| `userFacing`, `factoryInline`, `triviaInterior`, `foldsFixedWord`, `grammarRoot` (base) | per-kind | `true`, `false`, `false`, `false`, `false` |
| `externalRole` (base) | per-kind | `undefined` |
| `variantChildKinds` (compound) | per-kind | `[]`. Assemble refuses an alias with variant children (`alias-variant-parent`). |
| `kindId`, `surfaceHidden`, `rawFactoryName`, `configTypeName`, `fromInputTypeName`, `fromFunctionName` (base getters; enum overrides two of them over `typeName`) | derived | the alias's, through `this` |
| `unit` (base getter over `this.modelType`) | derived | `false` on every alias's node. A site asking `unit` of a node that may be an alias asks `storageNodeOf(x).unit` (R2). |
| `wordMatcher`, `endTerminals`, `leadingTerminals`, `parameterless`, `argumentOptional`, `storage`, `slots`, `stampExpression`, `diagnosticRule`, `transparent` (base) | shape | the storage's |
| `simplifiedRule`, `renderRule`, `fullForm`, `delimited`, `delimiterFacets`, `delimiterPreference`, `freeText`, `delimiterOf`, `configSlots`, `sittingBeside`, `soleSlot`, `keywordConstructibleText`, `innerSite`, `innerGaps` (compound) | shape | the storage's |
| `immediate`, `arms`, `aliasTypeId`, `tokenized`, `pattern`, `textPattern`, `fixedLiteralText`, `resolvedKind`, `resolvedKindId`, `text`, `unbuildable`, `resolvedKinds`, `resolvedKindIds`, `resolvedByText`, `literalMembers`, `values`, `members` (leaf, polymorph, supertype envelope, pattern, keyword, punctuation, enum) | shape | the storage's |
| `transitiveParseKinds`, `optionDefaultArm`, `subtypes`, `declared`, `subtypeNames`, `variantSubtypes`, `defaultVariantSubtype`, `optionDefaultSubtype`, `subtypeParseNames`, `subtypeRestampPairs` (supertype) | shape | the storage's (a supertype is never an alias's storage) |
| `elements`, `separatorRule`, `separatorTokenArms`, `leadingDelimiter`, `trailingDelimiter`, `resolvedDelimiterArm`, `resolvedSeparatorArm`, `separatorCandidateKindNames`, `nonEmpty`, `terminatedSeparator`, `singleElementNeedsTrailing`, `separator` (list) | shape | the storage's |

A.6's display-site facts:
- **Memberships:** kind-keyed on the supertype node and tables.
- **Variant parents:** `variantOf` and `variantChildKinds`, per-kind.
- **Supertype rows:** read the member by kind name.
- **Claims:** read `kindId`, which is derived from the own `kindEntry`.

## What still reads through the prototype

For the user's decision on `Object.create`:
- **No longer through it:** class tests ask `storageNodeOf(x)` (R3), and model-type comparisons and switches go through `modelType` and `storageNode` (R1, R2).
- **Still through it:** a read of a base shape member on a node that may be an alias, with no class test before it. The members are `slots`, `argumentOptional`, `parameterless`, `endTerminals`, `leadingTerminals`, `diagnosticRule`, `transparent`, `stampExpression`, `wordMatcher` and `storage`. These type-check on `AssembledNode` because `AssembledAlias<T>` carries `Omit<T, 'modelType'>`.
- **How many.** A name-based count on master finds about 243 such reads in 58 files: `slots` 228, `argumentOptional` 5, `parameterless` 4, `endTerminals` 2, `diagnosticRule` 2, `leadingTerminals` 1, `transparent` 1. That's an upper bound, not checked by type: some follow a class test (whose subject becomes the storage after R3), and some are on bindings model nodes, which aren't assembled nodes.
- **The exact count** is the number of TS2339 errors when `AssembledAlias<T>` carries no `Omit<T, …>`. If the user drops `Object.create`, that variant is the design, those errors become recipe R1-style sites (read through `storageNodeOf`), and `storageNode` can become the lazy getter.

## Recipes (the sweep)

`x` is an expression whose type includes `AssembledAlias` (any `AssembledNode`). The appendix lists the R3 sites; the compiler lists the R4 sites.

- **R1. A switch on `x.modelType`** (the 15 in § Decided sites):
  - The function takes `modelType: ModelType = x.modelType` as its last parameter and switches on it.
  - Add `case 'alias': return f(…same arguments…, (x as AssembledAlias).storageNode.modelType);`.
  - In each other case, bind `const n = x as Extract<StorageNode, { readonly modelType: '<that case>' }>;` and use `n` where the case used the narrowed `x`.
  - Replace a `default:` with the remaining model types written out, then `default: { const unreachable: never = modelType; throw new Error(\`${String(unreachable)}: no case\`); }`.

  This is the only dispatch on an alias in a switch.
- **R2. A comparison `x.modelType === '<m>'` or `!== '<m>'`, where `m` isn't `'alias'`, and any read of `x.unit`:** these become `storageNodeOf(x).modelType === '<m>'` and `storageNodeOf(x).unit`.
- **R3. An `instanceof` of a node class** (the appendix's 438 sites):
  - **A bare test,** whose narrowed value is not used after it: `x instanceof C` becomes `storageNodeOf(x) instanceof C`.
  - **A test whose narrowed value is used:** bind `const xStorage = storageNodeOf(x);` just before, named after `x` with the suffix `Storage`, and test `xStorage instanceof C`. Inside the narrowed region, shape reads use `xStorage`. Identity reads stay on `x`: `kind`, `kindId`, `kindEntry`, `typeName`, `irKey`, `factoryName`, `rawFactoryName`, `fromFunctionName`, `seated`, `display`, `renamedFrom`, `splitFrom`, `variantOf`, `hidden`, `surfaceHidden`, `annotations`.
  - **`x instanceof AssembledSupertypeEnvelope`** is unchanged: an alias's node is never one.
  - **Anything else** is Stop rule 2.
- **R4. A compile error from adding `AssembledAlias` to the union.** TS2339, TS2367, TS2322 or TS2345 naming `AssembledAlias` or `'alias'` at a site R1–R3 don't cover is Stop rule 1. Exception: a function parameter typed with one node class (for example `AssembledPattern`) that receives `storageNodeOf(x)` after R3 needs no change.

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
- **`renderTypedKindFn`:** it is called only for layout owners, so its `alias` case is `throw new Error(\`${x.kind}: an alias's node owns no layout\`)`.

## Dispatch removed (the work list)

Every line on master that branches on whether a node is an alias, or reaches its storage by an alias field or by name (tests excluded):

| site (master line) | today | after |
|---|---|---|
| `compiler/alias-envelopes.ts:71, 92, 93` (`linkAliasStorages`) | reads `node.aliasStorage`, stamps `aliasStorageNode` and `aliasDisplays` | deleted with the drift check. `linkAliases` builds each alias's node. |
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
| `bindings/routes.ts:908` | `claims = envelope?.storage.kind ?? node.aliasStorage ?? kind` | `claims = envelope?.storage.kind ?? kind` |
| `bindings/facts.ts:207`, `bindings/input.ts:61, 177` | `aliasStorage` on the resolved model node | deleted |
| `compiler/model/reserved-wordsets.ts` `wordLeafKinds` (source patch) | `word.aliasDisplays` | `[word.kind, ...(aliasesByStorage(nodeMap).get(word.kindId!) ?? []).map((alias) => alias.kind)]` |

- **The two bindings rows** can change what the bindings derive. Task 4 Step 5 checks that they don't. Any difference goes to brainstorm as an exception for the user (Stop rule 4).
- **The node-keyed maps and sets** key by node object: `render-module.ts` ~3617 and ~3670, `factories.ts` ~2127, `sub-factories.ts` ~238, `ir-surface.ts` ~575 (with `host !== node` at ~327), and `is.ts` ~108. The alias's node is its own object, so they keep it apart from its storage, as today's display node was kept. They don't change.

## Expected generated diff

- **The 8 identifier aliases become identifier-shaped leaves:** rust `type_identifier`, `field_identifier`, `shorthand_field_identifier`; typescript `type_identifier`, `property_identifier`, `statement_identifier`, `shorthand_property_identifier`, `shorthand_property_identifier_pattern`.
  - Their native struct is `identifier`'s with a `displays` list.
  - Their factory takes text, and their type has `$text` and no `content`.
  - Their `#[node(..., display, content = content)]` line is gone.
  - `test-fixtures.json` and `render-bodies.json` change for these kinds only.
- **The 3 aliases over a fixed-text leaf move in native:** rust `self_module` over `self` and `crate_visibility_modifier` over `crate`, typescript `this_type` over `this`. In `rust/crates/sittir-{rust,typescript}/src/render/*.rs`:
  - their own fixed-literal leaf is gone: its `AnyNode` variant, its `render_*` function, and its row in the fixed-literal table;
  - their kind ids join their storage token's accepted ids.

  Anything else these three move in native is listed in the PR body, and a hunk naming another kind is Stop rule 4. Their TypeScript surface (types, factories, `is`) stays byte-identical.
- **The other 7 flat displays are byte-identical** to `0e0f42e97` in every generated file except the two node-model files: rust `method_declaration`, `signature_method_declaration`; typescript `interface_body`; python `format_expression`, `method_declaration`, `names`; regex `unicode_property_name`.
- **The 2 supertype envelopes** keep their native `content =` route; only `wraps_hidden` leaves their attribute lines (python `as_pattern_target`, rust `closure_parameter`). Their node-model `modelType` becomes `'supertypeEnvelope'`.
- **In the two node-model files, each of the 18 aliases becomes** `{ kind, modelType: 'alias', aliasStorage, typeName, irKey, … }`, with only identity fields.
- **No `ir` key appears or goes for any of the 18.**
  - Check with python: for each grammar, the set of keys in `packages/<lang>/src/factories/build-table.ts` that name one of the 18 (camelCase) is the same at `0e0f42e97` and after.
  - Today typescript has `interfaceBody` and `thisType`, and none of the 8.
  - A gained key is an API change for the user: Stop rule 4.
- **`shownAs` is byte-identical.**
- **Every other kind is byte-identical** in every grammar, scm included.
- **`grammar-diagnostics.json`:** the typescript `identifier.label` unfit row keeps its count, with a new cause: the vocabulary's `SubKindOf<V.Identifier,'$value'>`.

```bash
git diff --stat 0e0f42e97 -- packages/{rust,typescript,python,regex,scm}/src rust/crates packages/*/.sittir
```

## Expected validation rows

Run `pnpm exec tsx packages/cli/src/cli.ts validate counts --node-storage object`, then the same with `--node-storage arena`, then `pnpm run validate:history`. The base is the latest recorded master run for each storage; name it in the PR body.
- No pass count falls.
- A row that rises for one of the 8 identifier aliases has the cause "reads `$text`, builds from text".
- A row that moves for one of the 3 fixed-text aliases is listed with its cause.
- Anything else is Stop rule 5.

---

### Task 0: Take the branch and apply the WIP (done)

- [x] `wt-implement` is on `fix/alias-identity` at `0e0f42e97`, with the source patch applied; `git write-tree` = `476532d608fbdcbe43100322cd0b7f26ad4b7929`.

### Task 1: The supertype envelope rename reaches every reader (done)

- [x] The `'alias'` model-type cases became `'supertypeEnvelope'`, plus the node-model union, the `bindings/routes.ts` sites, the two tools readers and the fixtures.
  - The `../typescript/src/portable/table.ts` `"placed"` error is stale generated output, which Task 5's regen removes.
  - Task 2 adds `'alias'` back to `ModelType` with its new meaning: an alias over a visible kind.

### Task 2: The types, the alias's node, link

**Files:** `compiler/model/node-map.ts`, `compiler/alias-envelopes.ts`, `compiler/assemble.ts`, `dsl/rule-metadata.ts`, `compiler/__tests__/alias-storages.test.ts`, `compiler/model/__tests__/alias-node.test-d.ts`.

- [ ] **Step 1: What stays from earlier versions.**
  - **Keep:**
    - the deletions in `alias-envelopes.ts` (`copyAliasEnvelopeBodies`, `literalBody`, `linkAliasStorages`, `formsShape`, `slotsShape`);
    - the normalize change and `SimplifiedGrammar.aliasStorages`, with its fixture;
    - `annotations` on `KindIdentity`, if it's already there.
  - **Delete,** if present: `alias-entry.test-d.ts`, the `alias` field, and the class form of `AssembledAlias`.
  - **Replace** `aliasViewOf`/`aliasNodeOf`, the guard types, `linkAliases`, `alias-storages.test.ts` and `alias-node.test-d.ts` with the steps below.

- [ ] **Step 2: Write the failing tests.** Write `alias-storages.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { grammarPackage } from '../../grammars.ts';
import { compileGrammar } from '../compile.ts';
import { aliasesByStorage, storageNodeOf } from '../model/node-map.ts';

const { nodeMap } = await compileGrammar({ package: grammarPackage('typescript') });

describe("an alias over a visible kind is the alias's node", () => {
	const aliasNode = nodeMap.nodes.get('interface_body')!;
	const storage = nodeMap.nodes.get('object_type')!;

	it('has model type alias and holds its storage node by type id', () => {
		expect(aliasNode.modelType).toBe('alias');
		if (aliasNode.modelType !== 'alias') return;
		expect(aliasNode.storageNode).toBe(storage);
		expect(aliasNode.storageTypeId).toBe(storage.kindId);
		expect(storageNodeOf(aliasNode)).toBe(storage);
		expect(aliasesByStorage(nodeMap).get(storage.kindId!)).toContain(aliasNode);
	});

	it('keeps its own kind, kind id, names and rule facts', () => {
		expect(aliasNode.kind).toBe('interface_body');
		expect(aliasNode.kindId).not.toBe(storage.kindId);
		expect(aliasNode.typeName).not.toBe(storage.typeName);
		expect(aliasNode.ruleMetadata).toBeUndefined();
		expect(aliasNode.annotations).toBe(nodeMap.normalizedRules!['interface_body']!.annotations);
	});

	it('shares its storage slot objects', () => {
		expect(aliasNode.slots).toBe(storage.slots);
	});

	it('makes the identifier aliases aliases of identifier, and this_type an alias of this', () => {
		const identifier = nodeMap.nodes.get('identifier')!;
		for (const kind of ['type_identifier', 'property_identifier', 'statement_identifier', 'shorthand_property_identifier', 'shorthand_property_identifier_pattern'])
			expect(storageNodeOf(nodeMap.nodes.get(kind)!)).toBe(identifier);
		expect(storageNodeOf(nodeMap.nodes.get('this_type')!)).toBe(nodeMap.nodes.get('this'));
	});
});
```

  Write `alias-node.test-d.ts`:

```ts
import type { AliasNodeOwn, AliasNodePerKindKey, AssembledAlias, AssembledBranch, AssembledNode, StorageNode } from '../node-map.ts';

declare const node: AssembledNode;
declare const alias: AssembledAlias<AssembledBranch>;
declare function takesStorage(node: StorageNode): void;

// @ts-expect-error an alias's node is not a storage node
takesStorage(alias);
if (node.modelType === 'alias') {
	const storage: StorageNode = node.storageNode;
	void storage;
}
const branchStorage: AssembledBranch = alias.storageNode;
void branchStorage;

type Grown = StorageNode | (AssembledBranch & { readonly addedFact: string });
type GrownPerKind = Exclude<Grown extends unknown ? keyof Grown : never, Exclude<keyof AssembledBranch, AliasNodePerKindKey> | 'storageTypeId' | 'storageNode'>;
declare const own: AliasNodeOwn;
// @ts-expect-error a node field no one classified is per-kind, and aliasNodeOf must set it
const grown: { readonly [K in GrownPerKind | 'modelType' | 'storageTypeId' | 'storageNode']: unknown } = own;
void grown;
```

  Run: `pnpm exec vitest run packages/codegen/src/compiler/__tests__/alias-storages.test.ts`. Expected: the file fails.

- [ ] **Step 3: Write § The decided shapes** in `node-map.ts`.
  - Rename today's `AssembledNode` union (its 11 classes) to `StorageNode`, and add `AssembledAlias<T>` and the new `AssembledNode`.
  - Add `'alias'` to `ModelType`.
  - Add the guard types with the two key unions from § Field classification, and `aliasNodeKeysExist`.
  - Add `storageNodeOf`, `aliasesByStorage` and `aliasNodeOf`:

```ts
export function aliasNodeOf(identity: KindIdentity, storageTypeId: number, storage: StorageNode): AssembledAlias {
	const { kind, kindEntry, seated, ownSurface, renamedFrom, splitFrom, variantOf, display, typeName, hidden, factoryName, irKey, annotations } = identity;
	const own = {
		modelType: 'alias' as const,
		storageTypeId,
		storageNode: storage,
		kind, kindEntry, seated, ownSurface, renamedFrom, splitFrom, variantOf, display, typeName, hidden, factoryName, irKey, annotations,
		ruleMetadata: undefined,
		typeKey: undefined,
		builderPath: undefined,
		builderPathAlternates: undefined,
		userFacing: true,
		factoryInline: false,
		triviaInterior: false,
		foldsFixedWord: false,
		grammarRoot: false,
		externalRole: undefined,
		variantChildKinds: []
	} satisfies AliasNodeOwn;
	const descriptors = Object.fromEntries(Object.entries(own).map(([key, value]) => [key, { value, writable: true, enumerable: true, configurable: true }]));
	return Object.create(storage, descriptors) as AssembledAlias;
}
```

  - Delete the fields `aliasStorageNode` and `aliasDisplays`, the `aliasStorage` getter, `layoutNodeOf` and `layoutDisplaysOf`.
  - Delete `aliasStorage` from `dsl/rule-metadata.ts`'s `RuleMetadataShape`, and delete `aliasStorageOf`.
  - Run `cd …/packages/codegen && npx tsrs --noEmit -p tsconfig.json 2>&1 | python3 -c "import sys;[print(l,end='') for l in sys.stdin if 'node-map.ts' in l or 'alias-node.test-d' in l]"`.
  - Expected: no error in `alias-node.test-d.ts`. Errors in `node-map.ts` come only from R1–R3 sites inside it, which Task 3 fixes. An error in the guard is Stop rule 8.

- [ ] **Step 4: Assemble and link.**
  - **`assemble.ts`, the main loop.** Before the loop, add `const aliasSites: { readonly identity: KindIdentity; readonly storageTypeId: number }[] = [];`. Make this the first statement in the loop:

```ts
		const aliasStorage = normalized.aliasStorages.get(kind);
		if (aliasStorage !== undefined) {
			if (aliasStorage.kindId === undefined)
				throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: kind, message: `alias '${kind}': its storage '${aliasStorage.name}' has no kind id`, details: { alias: kind, storage: aliasStorage.name } });
			if (variantChildrenByParent.has(kind))
				throw emitShapeFailure({ code: 'alias-variant-parent', ownerKind: kind, message: `alias '${kind}': an alias has no rule of its own, so it has no variant arms, but '${kind}' has variant children`, details: { alias: kind } });
			aliasSites.push({ identity: kindIdentityOf(kind, { ...facts, annotations: renderRule.annotations }), storageTypeId: aliasStorage.kindId });
			continue;
		}
```

    The id has one source. Link's `stampSymbolRefKindIds` stamps `kindId` on every `SYMBOL` with a kind entry. A probe of master's linked rules (`039d07599`) found it on all 18 aliases' storage refs (rust `type_identifier` → `identifier` 1, typescript `interface_body` → `object_type` 369, regex `unicode_property_name` → `unicode_property_value` 35, …). Nothing resolves it by name.
  - **`alias-envelopes.ts`:**

```ts
export function linkAliases(aliasSites: readonly { readonly identity: KindIdentity; readonly storageTypeId: number }[], nodes: Map<string, AssembledNode>, nodeByKindId: Map<number, AssembledNode>): void {
	const aliasIds = new Set(aliasSites.flatMap(({ identity }) => (identity.kindEntry === undefined ? [] : [identity.kindEntry.id])));
	for (const { identity, storageTypeId } of aliasSites) {
		if (aliasIds.has(storageTypeId))
			throw emitShapeFailure({ code: 'alias-storage-is-alias', ownerKind: identity.kind, message: `alias '${identity.kind}': its storage kind id ${storageTypeId} is another alias`, details: { alias: identity.kind, storageTypeId } });
		const storage = nodeByKindId.get(storageTypeId);
		if (storage === undefined || storage.modelType === 'alias')
			throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: identity.kind, message: `alias '${identity.kind}': no node has its storage kind id ${storageTypeId}`, details: { alias: identity.kind, storageTypeId } });
		const aliasNode = aliasNodeOf(identity, storageTypeId, storage);
		nodes.set(identity.kind, aliasNode);
		if (aliasNode.kindId !== undefined) nodeByKindId.set(aliasNode.kindId, aliasNode);
	}
}
```

  - **`assemble.ts`, after the loop that fills `nodeByKindId`:** call `linkAliases(aliasSites, nodes, nodeByKindId);`, then restore rule order:

```ts
	const ordered = [...Object.keys(normalized.normalizedRules).flatMap((kind) => (nodes.has(kind) ? [kind] : [])), ...[...nodes.keys()].filter((kind) => !Object.hasOwn(normalized.normalizedRules, kind))];
	const entries = ordered.map((kind) => [kind, nodes.get(kind)!] as const);
	nodes.clear();
	for (const [kind, node] of entries) nodes.set(kind, node);
```

    Delete the `linkAliasStorages` call.

- [ ] **Step 5: Check what runs before the aliases' nodes exist.** Python lists the statements in `assemble.ts` between the main loop's end and `linkAliases(...)` that name `nodes`. Expected: only the `nodeByKindId` loop. Any other is Stop rule 6: today a display node existed from the main loop on.

### Task 3: The sweep

- [ ] **Step 1: Split the work.**
  - **R1:** § Decided sites' 15 switches.
  - **R3:** the appendix's list, re-listed from the live tree with its python, since line numbers moved.
  - **R2:** python lists every `.modelType ===`/`!==` and `.unit` read in `packages/codegen/src` and `packages/tools/src` (tests excluded).
  - **§ Dispatch removed** rows: the first batch, which implement does itself.
  - **The rest:** group by file. Give each Haiku agent disjoint files, with § Recipes, § Decided sites and § Dispatch removed verbatim, and the rule "edit only your files".
- [ ] **Step 2: Run batches until clean.**
  - After each batch, implement reviews its diff against the recipes, then runs `npx tsrs --noEmit -p tsconfig.json` in `packages/codegen` and `packages/tools`.
  - Batches end when both report nothing but the `table.ts` `"placed"` line, and `pnpm run type-check:tests` is clean except for it.
- [ ] **Step 3: Check the sweep.** Python over the tree (tests excluded) finds no:
  - `instanceof Assembled*` or `instanceof AbstractAssembled*` whose left side isn't `storageNodeOf(…)` or an `…Storage` binding, except tests of `AssembledSupertypeEnvelope`;
  - `.modelType ===`/`!==` against a literal other than `'alias'` or `'supertypeEnvelope'` whose left side isn't `storageNodeOf(…)`, an `…Storage` binding, an R1 case binding `n`, or `node.storageNode`;
  - hit for `aliasStorageNode`, `aliasDisplays` or `layoutNodeOf`;
  - hit for `aliasStorage\b`, outside node-model's `SerializedAlias`, `NodeModelAlias` inside `resolvedModelNodes`, normalize's `aliasStorages`/`AliasStorage`, and `dsl/symbol-table.ts`'s local map.

  Each exception is Stop rule 2.

### Task 4: node-model.json5 and its readers

- [ ] **Step 1: Write the alias entry** in `node-model.ts`.
  - Delete `aliasStorage` from `SerializedNodeBase`, and its line in `serializeNode`.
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

function serializeAlias(node: AssembledAlias, storage: StorageNode): SerializedAlias {
	return {
		kind: node.kind,
		modelType: 'alias',
		aliasStorage: storage.kind,
		typeName: node.typeName,
		irKey: node.irKey!,
		...(node.seated ? { seated: true } : {}),
		...(node.renamedFrom === undefined ? {} : { renamedFrom: node.renamedFrom }),
		...(node.splitFrom === undefined ? {} : { splitFrom: node.splitFrom }),
		...(node.variantOf === undefined ? {} : { variantOf: node.variantOf })
	};
}
```

  - Add `| SerializedAlias` to `type SerializedNode`. `serializeNode`'s `alias` case (R1) returns `serializeAlias(n, n.storageNode)`.
  - `buildNodeModel` skips the factory-data fields for an alias entry: right after `serializeNode(...)`, write `if (serialized.modelType === 'alias') { nodes.push(serialized); continue; }`.
- [ ] **Step 2: The reader helper** in `bindings/input.ts`:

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

export function resolvedModelNodes<N extends { readonly kind: string; readonly modelType?: string }>(entries: readonly NodeModelEntry<N>[]): readonly N[] {
	const byKind = new Map(entries.flatMap((entry) => (entry.modelType === 'alias' ? [] : [[entry.kind, entry as N] as const])));
	return entries.map((entry) => {
		if (entry.modelType !== 'alias') return entry as N;
		const alias = entry as NodeModelAlias;
		const storage = byKind.get(alias.aliasStorage);
		if (storage === undefined) throw new Error(`node model: alias '${alias.kind}' names storage '${alias.aliasStorage}', which has no entry`);
		const { modelType: _alias, aliasStorage: _storage, ...identity } = alias;
		return { ...storage, renamedFrom: undefined, splitFrom: undefined, variantOf: undefined, seated: undefined, ...identity };
	});
}
```

  - `NodeModelRecord.nodes` holds `NodeModelEntry<NodeModelNode>`, and `nodesOf` returns `resolvedModelNodes(...)`.
  - Delete `aliasStorage` from `NodeModelNode`, from `ModelNode` (`facts.ts`) and from `slotModelOf`.
  - Export the three new names from `bindings/index.ts`.
- [ ] **Step 3: The tools loader.** In `tools/src/validate/common.ts`:
  - Name today's inline node type `ParsedModelNode`, and make the field `nodes?: ReadonlyArray<NodeModelEntry<ParsedModelNode>>`.
  - At the top of `parseNodeModel`, write `const nodes = resolvedModelNodes(model.nodes ?? []);`, and read `nodes` wherever it read `model.nodes`.
  - Do the same for any reader the compiler names, among them `inventory/index.ts`, `census/hoisted.ts` and `census/spelled-trivia.ts`.
- [ ] **Step 4: Type-check both packages.** Expected: clean except the `table.ts` line.
- [ ] **Step 5: The bindings derive the same.** Run `pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --check`.
  - Expected: it passes for every grammar. Task 5's regen then leaves every `packages/*/grammar.bindings.ts` and the vocabulary outputs byte-identical.
  - Any difference is Stop rule 4, sent to brainstorm as an exception for the user.

### Task 5: Regen, diff, audits, first commit

- [ ] **Step 1: Regen.** `pnpm run regen:all 2>&1 | tail -30`. Expected: every grammar regenerates and the native builds pass. A throw is Stop rule 1.
- [ ] **Step 2: Diff against § Expected generated diff.**
  - For each of the 7 flat displays that keep their output, python counts the hunks naming its kind or type name in every generated file except the two node-model files. Expected: 0.
  - List the 3 fixed-text aliases' hunks against that section's bullet.
  - Run the `build-table.ts` key-set check.
- [ ] **Step 3: Audits.**
  - Add this row to `alias-storages.test.ts`, and run it. Expected: it passes.

```ts
	it("reads every slot stamp the same through the alias's node and its storage", () => {
		for (const [display, node] of nodeMap.nodes) {
			if (node.modelType !== 'alias') continue;
			const held = node.storageNode;
			const stamps = (n: typeof held) => JSON.stringify(n.slots.map((s) => [s.storageInfo, s.effectiveWordsets, s.checksReserved, s.optionDefaultArm, s.optionDefaultKind, s.registeredOption, s.delimiterRole, s.splicedEnvelope]));
			expect(node.slots, display).toBe(held.slots);
			expect(stamps(node as unknown as typeof held), display).toBe(stamps(held));
		}
	});
```

  - **Why this row:** an alias's node shares its storage's slot objects, and these sites write onto them:
    - `emitters/shared.ts` ~589, ~652;
    - `emitters/render-module.ts` ~455–457;
    - `compiler/model/reserved-wordsets.ts`;
    - `compiler/model/site-preferences.ts` ~179, ~239–242;
    - `compiler/model/delimiter-facets.ts` ~62;
    - `compiler/model/spliced-envelopes.ts` ~8.
  - **Own-property readers** (`{ ...node }`, `Object.keys`/`entries`/`assign`) miss the inherited fields. None is applied to an `AssembledNode` in `codegen/src` today. One that reaches an alias's node is Stop rule 6.
- [ ] **Step 4: The first commit.** Commit by pathspec: the source patch, Tasks 1–5, the test files and every regenerated output. The message names each part and ends with the `Co-Authored-By` and `Claude-Session` trailers. Push. If the guard refuses, that's Stop rule 6.

### Task 6: Tests, rows, the fixed-text probes

- [ ] **Step 1: Run the suite.** `pnpm test > /tmp/alias-suite.txt 2>&1; tail -40 /tmp/alias-suite.txt`.
- [ ] **Step 2: Re-express each failure that pins `content()` on the 8.**
  - `x.content()` becomes `x.$text`.
  - `f.typeIdentifier({ content: f.identifier('a') })` becomes `f.typeIdentifier('a')`.
  - An expected kind `identifier` under the alias becomes the alias's own kind.
  - **The candidate files:**
    - `packages/rust/tests/identity.test.ts`, `whitespace-trivia.test.ts`;
    - `packages/typescript/tests/alias-envelope-identity.test.ts`, `alias-envelope-rebuilt-alone.test.ts`, `nested-child-options.test.ts`, `own-text-leaf-affix.test.ts`, `parsed-with.test.ts`;
    - `packages/codegen/src/emitters/__tests__/render-module-emit.test.ts`: its envelope cases around line 800 expect `envelope-holds-visible-kind`, and the `TypeIdentifierNode` case moves to `match_pattern`.
  - Fixtures that build node maps, or nodes typed `AssembledNode`, follow the recipes.
  - List every changed expectation in the PR body. Any other failure is Stop rule 3.
- [ ] **Step 3: Add the rows** in `packages/typescript/tests/alias-identity.test.ts` and `packages/rust/tests/alias-identity.test.ts`. Run each in both storages (`describe.each(['object', 'arena'])`, with the engine options `alias-envelope-identity.test.ts` uses).
  - **Each of the 8** reads `$text`, builds from text, and round-trips with the same kinds as its parse.
  - **The 3 fixed-text aliases:**
    - the inputs: `this_type` at a `this` type position the typescript corpus has; `self_module` in `use self::a;`; and `crate_visibility_modifier` in `crate fn f() {}`, or else the corpus entry that holds one.
    - Each reads with its own kind and its text, builds through its factory and renders its text, and round-trips with the same kinds.
    - A failure is Stop rule 9.
  - **Relaxed keyword (typescript):** `a.type` reads as `property_identifier` with `$text` `type`, and rebuilds the same.
  - **Reserved words at a site (typescript):**
    - `a.class` builds `member_expression` with property `class`;
    - `property_identifier('class')` at a `global` site is refused with the reserved-word error the neighbouring tests expect;
    - the bare builder `f.propertyIdentifier('class')` accepts.
  - **Flat display output:** for `interface_body` (typescript) and `method_declaration` (rust), the render of a parse equals the render of its storage kind's parse with only the kind name changed.
- [ ] **Step 4: Run the suite again.** Expected: all green. Isolate a new failure with a WIP commit and `git switch --detach 0e0f42e97`, never a stash.
- [ ] **Step 5: Commit** by pathspec, and push.

### Task 7: Native (`content =` kept, `wraps_hidden` gone)

- [ ] **Step 1:** Run `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace` and `cargo test --workspace --no-default-features`. Expected: all pass, including `query::tests::an_envelope_slot_is_the_hidden_rule_it_wraps`.
- [ ] **Step 2:** Python counts `content = content` in `rust/crates/sittir-python/src/render/node.rs` and `rust/crates/sittir-rust/src/render/node.rs` (expected ≥ 1 each), and `wraps_hidden` in `rust/crates` (expected 0). Commit only if a gate needed a fix.

### Task 8: Glossary, gates, Codex, PR

- [ ] **Step 1: Glossary,** through `mcp__infigraph__doc_entry` with `path` = the worktree and `apply=true`. Say "the alias's node".
  - `rekey` `AssembledAlias` → `AssembledSupertypeEnvelope`, and `replace` its body: "An alias over a hidden supertype (python `as_pattern_target`, rust `closure_parameter`). It is an envelope with one `content` slot holding the supertype; its model type is `supertypeEnvelope`."
  - `replace` `aliasEnvelopeStorages`: "Maps each alias over a visible kind to its one storage. An alias over a supertype is left out and stays an `AssembledSupertypeEnvelope`; an alias with several storages is the `alias-envelope-storage-count` diagnostic."
  - `create` entries:
    - `AssembledAlias` (the generic type): the alias's node, with model type `alias`, its identity and per-kind facts, and its storage node, found by type id at link;
    - `StorageNode`;
    - `storageNodeOf`: the storage node when the model type is `alias`, the node otherwise; every class test and model-type comparison asks it;
    - `aliasNodeOf`;
    - `aliasesByStorage`;
    - `AliasNodeShapeKey`, `AliasNodeDerivedKey`, `AliasNodePerKindKey` and `AliasNodeOwn`: every node field classified, so an unclassified field fails to compile;
    - `KindIdentity`, `KindIdentityCtx` and `kindIdentityOf`;
    - `linkAliases`;
    - `resolvedModelNodes`, `NodeModelAlias` and `NodeModelEntry`;
    - `wordLeafKinds`;
    - `refuseVisibleContent`.
  - `delete` each of these that has an entry: `layoutNodeOf`, `layoutDisplaysOf`, `copyAliasEnvelopeBodies`, `linkAliasStorages`, `aliasStorageOf`, `aliasPatternLeaf`, `placedAlias`, `UnreservedWordFactory`, `unreservedWordFactory`, `slotUnreservedAliases`, `refuseSharedRowContent`, `emitPlacedAliasFactory`, `emitUnreservedWordFactory`.
  - Search `scope="docs"` for each deleted name and edit the prose.
  - `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`. Expected: no rise.
  - Commit by pathspec and push.
- [ ] **Step 2: Gates on the final head:**
  - `pnpm run regen:all` (clean);
  - validate counts in both storages, and `pnpm run validate:history`;
  - `pnpm test`;
  - `pnpm run type-check`;
  - `pnpm run lint`;
  - Task 7's cargo gates.
- [ ] **Step 3: Codex once:** `/codex:adversarial-review --base 0e0f42e97`. The focus: "a class test or model-type comparison that reaches an alias's node without `storageNodeOf`; a switch whose `alias` case loses the alias's identity; the field classification; readers of node-model.json5 that skip `resolvedModelNodes`; the 3 fixed-text aliases in native". Fix what it confirms, rerun the covering gates, and commit.
- [ ] **Step 4: Push and open the PR.**
  - Run `gh pr list --head fix/alias-identity`, then `git push origin <full sha>:refs/heads/fix/alias-identity`, then check with `git ls-remote origin fix/alias-identity`.
  - Open the PR unarmed. Its body starts `Owner: sittir-implement` and ends with the generated-with line and the session link. It holds:
    - the example table: `property_identifier`, `method_declaration`, `this_type` and `as_pattern_target`, each with source → read → type → build;
    - **the API rows:**
      - the 8 lose `content()`, their builder takes text, and reads give `$text`;
      - `PortableCallShape` and `FactoryShape` lose `'placed'`;
      - in node-model.json5, an alias entry holds only its identity and `aliasStorage`, and resolved nodes carry no `aliasStorage`;
      - model type `'alias'` now means an alias over a visible kind, and `'supertypeEnvelope'` names the supertype envelopes;
    - § Dispatch removed, the sweep's batch sizes, and the field classification table;
    - the 3 fixed-text aliases' native move, with their probes;
    - the moved `identifier.label` unfit row;
    - each moved validation row with its cause, and the `validate history` diff;
    - the go, java and csharp inventory, as a note for engine-api's rebase:
      - go: `field_identifier`, `label_name`, `package_identifier`, `type_identifier` ← `identifier`; `type_constraint` ← hidden `_type`, also flat ← `type_elem`;
      - java: `type_identifier`;
      - csharp: `element_binding_expression`, an envelope over the list `arguments`, also flat ← `bracketed_argument_list`; `implicit_parameter`, a flat polymorph over `identifier`.
- [ ] **Step 5: Report** to sittir-brainstorm with the PR link, the head sha and the API rows. Tick this plan's steps and update its Status line on the branch.
