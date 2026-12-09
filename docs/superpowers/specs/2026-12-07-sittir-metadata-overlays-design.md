# Sittir metadata and overlays — design

**Status:** Drafted 2026-12-07 by sittir-design from the user's rulings of that day: Option A, all four phases, a separate TS project, "Spec now, build now", and "the rules bag already exists". Amended the same day with four further rulings: provenance is the line, the bindings compiler leaves the compiler, one bag per object, and naming stays on the model. Plan: `docs/superpowers/plans/2026-12-07-sittir-metadata-overlays.md`.

## 1. The rule: provenance

**The bag opens at `AssembledNode`** (the user, 2026-12-08: "Rules have the DSL metadata, but it remains in the opaque bag. AssembledNode works out variants... etc..."). The rule passes (the DSL's evaluation, link, normalize and every other pass over rules) carry each rule's bag and never read it. `AssembledNode` is the model the emitters share. It is built from the rules and their bags, works out every fact computed from DSL metadata (variant parents and children, a label's owner and provenance, user-facing kinds, arm facts, builder paths) and holds them, so `node-model.json5`, its serialized form, holds them too. The record is the node's own state, less its ids and its cycle guards. A node is fully hydrated: its constructor, and a pass after every node exists for a fact that reads other nodes, stamp every fact the emitters read from its rule trees, and the node holds no rule tree and no reference to one (the user, 2026-12-08: "Unless it's simple enough to fully hydrate the assembled node with everything we need and can retire the rule references all together"; design's node-model census found it is, read by read). The record holds those facts (`templateLayout`, slots, fixed tokens, whether a list has a separator), never a tree. The one rule dependency left is the renderer's: it builds templates from the node map's render table (`nodeMap.normalizedRules`), as it does today (the user, 2026-12-08: "Keep the map's table", and earlier "with the exception of render rule dependency for the renderer emitters"). A pass over rules that reaches another kind's tree reads the map's kind tables, never a node. The wall stands between the rule passes and the bag's readers. The sections below are rewritten to this line with design's node-model census; where they still say "the compiler" cannot read the bag, read "the rule passes".

The user, 2026-12-07: "grammar derivable rules can go on the model/rule surface.... it's metadata provided by the sittir dsl that we put in the opaque bag".

- **A derived fact** is one the compiler computes from the grammar's structure. It may be an ordinary field on a rule or a node.
- **A DSL-provided fact** is sittir metadata. Either the grammar layer wrote it, or enrich, wire or the transforms stamped it. It goes in the object's opaque bag.
- **A fact computed from DSL-provided metadata** is downstream of the bag. The compiler can't read its input, so the surface computes it.

The layers:
- **The DSL layer** (`dsl/`) authors the grammar and writes the bag. Enrich, wire and the transforms may read what the layer wrote.
- **The compiler** is link through assemble, and the model they build (`compiler/`). It reads derived facts only. Its diagnostics may read the rule bag in order to report.
- **The surface** computes what is downstream of the bag, from the compiled model and the bag. It is `emitters/surface/`, and the bindings compiler (`bindings/`, §8).
- **The emitters** and tools' validators read the model and the surface.

Two facts are placed by ruling:
- **Naming is derived and stays on the model** (the user: "typeName, irKey and factoryName can stay, since they're derived facts"). The type name, builder name, `ir` key and type key, the collision renames and `preclaimSupertypeIrKeys` stay in assemble and node-map. A name exists only for the emitted API, but it is computed from a kind.
- **The bindings compiler is sittir-provided end to end** (the user: "Bindings should move out of the compiler, right?"). The bindings layer in `grammar.sittir.ts` is a different thing. It stays in the DSL (`dsl/bind.ts`): it is evaluated with the grammar, and its aliases reach the parser.

## 2. One bag per object

The user: "annotations can be the opaque bag as long as there is one bag". A bag's brand exposes no readable key. Its writer lives where the fact is made, and its reader lives in the layer allowed to read it.

| object | its one bag | brand | writers | readers | enforced by |
|---|---|---|---|---|---|
| rule | `RuleBase.annotations` | `RuleAnnotations` | the DSL layer | the DSL layer, compiler diagnostics, the surface | the layering gate |
| slot | `AssembledNonterminal.metadata` | `OpaqueFacts` | the compiler; tools' synthetic slots | tools' validators | the compiler's TS project (§5) |
| node | `AssembledNode.metadata` | `OpaqueFacts` | the surface pass, once | the surface | the compiler's TS project |
| node map | `NodeMap.metadata` | `OpaqueFacts` | the surface pass, once | the surface | the compiler's TS project |

**Why `annotations` is the rule's bag.** The other choice was to keep `metadata` as the bag and move the DSL keys into it. Making `annotations` the bag moves fewer keys:
- In each grammar's `.sittir/src/grammar.json`, `metadata` holds 358 keys (typescript), 366 (rust) and 262 (python), while `annotations` holds 673, 881 and 507.
- In codegen's source, `metadata`'s readers and writers are 90 lines in 21 files; `annotations`' are 167 lines in 31.
- In grammar.json, `annotations` already holds only DSL keys: `variant`, `variantOf`, `default`, `hoisted`, `tokenForm` and `flattened`.

The changes:
- `RuleAnnotations` becomes the brand, and the `RuleMetadata` brand's module becomes its module.
- The real shape (`RuleAnnotationsShape`) and its make, read and `with*` functions live in `dsl/annotations.ts`, which takes in `dsl/rule-metadata.ts`.
- `RuleBase.metadata` goes. `fieldSource`, `symbolSource`, `aliasSource` and `placement` join `annotations`.
- The derived keys leave `annotations` for ordinary fields (§3).

**Nodes and slots carry one bag each.**
- The node's `annotations` getter goes. A surface reader reads the rule's own bag where it lives, on `node.rule`.
- The slot's `ruleMetadata` passthrough goes too. It carried only reserved wordsets (`collect-slots.ts:304`, `withSlotReservedWordsets`), and those become a slot field (§3).

**Readers.**
- No third brand is minted. A node's bag holds nothing `OpaqueFacts` can't.
- `OpaqueFacts`' generic reader `readFacts` moves to `emitters/surface/`, so the compiler's project holds no reader of a node or slot bag. `opaqueFacts`, the writer, stays with the brand.
- The rule bag keeps its gate (`rule-metadata-layering.test.ts`, renamed for `annotations`). Its sanctioned readers (enrich, wire, the transforms and diagnostics) sit inside the compiler's TS project, so a project boundary can't separate them from link. The gate covers every export of the bag's module except the writers. Today it scans only `readRuleMetadata` and `RuleMetadataShape`, which lets `reservedWordsetsOf`, `isGroupLiftReference`, `groupLiftNames`, `isVisibleGroupAlias` and `placementOf` through.

## 3. Rule facts by provenance

| fact | writer (evidence) | provenance | end state |
|---|---|---|---|
| `fieldSource`, `symbolSource`, `aliasSource` | the DSL's field, symbol and alias edits; enrich (`'enriched'`, `'group-lift'`) | DSL | the bag |
| `placement` | `withPlacement` (DSL) | DSL | the bag |
| `reservedWordsets` | `withReservedWordsets`, from tree-sitter's `reserved` | derived: tree-sitter's own | a rule field, and a slot field |
| `variant`, `variantOf` | `variant()` (`transform.ts:106`); enrich's automatic variants (`enrich.ts:572`, `automatic-variants.ts:279–297`) | DSL | the bag |
| `default` on an arm | `arm.default` (`transform.ts:1197`, `transform-path.ts:481`); enrich's preferred automatic variant (`enrich.ts:572`) | DSL | the bag |
| `definedBy` | enrich, where it stamps an automatic variant's label: the arm's bag records that enrich made it, and the record is carried or erased with the label (`withoutAutomaticVariants`, `withAuthoredLabel`, `carriedLabel`). Today link's `stampLabelProvenance` matches the arm's key against the automatic-variants record instead. | DSL: which DSL step made a label | the bag, read by the surface. The record's key set goes: a key computed from the arm's shape does not survive link's shape changes (brainstorm, 2026-12-08, from implement's measurement: 19 of 294 labelled arms in python, 33 of 529 in rust and 22 of 396 in typescript stamp otherwise than their final key predicts) |
| `flattened` | `flatten()` (`transform.ts:1203`) | DSL | the bag |
| `tokenForm` | enrich's token forms (`enrich.ts:486`, `498`) | DSL | the bag |
| `emptyChoices` | the DSL's rewrites (`dsl/annotations.ts:30`, `71`) | DSL | the bag |
| `hoisted` | `group()` (`transform.ts:1200`); enrich's lifts (`withHoistedAnnotation`, `dsl/annotations.ts:75`); link's `applyGroupOverrides`, which applies the layer's `groups:` (`link.ts:2401`) | DSL | the bag, with §6 |
| `variantArms` | link's `classifyHiddenChoiceRule` (`link.ts:1993`): the supertype's alias-minted arms, read from the rules | derived | a rule field, as today |
| `coOptional` | `dsl/builders.ts`' `buildSeq`: an optional seq with two or more non-bare members | derived | a normalized-phase field |

Render-rules' facts are written by `whitespaceChoice` (`render-rules.ts:354`) inside `resolveRenderRules`. Only emitters call that, after compile (`emitters/emit.ts:113`, `render-module.ts`, `options.ts`).

| fact | what it is | provenance | end state |
|---|---|---|---|
| `spacing` | the seam or flank address: kind, side, token (`render-rules.ts:329`, `1055`) | derived | a render-rule field |
| `arm` | the layout arm a whitespace member stands for | derived | a render-rule field |
| `edgeLiterals` | the literal tokens at a seam's edges (`render-rules.ts:359`, `site-preferences.ts:139`) | derived | a render-rule field |
| `default`, `origin` on a whitespace arm | the seam's default arm and where it came from (`render-rules.ts:304–323`) | downstream when `origin` is `preference` or `cascade`, since those record the layer's `preference()` declarations (`dsl/primitives/preference.ts`, `dsl/wire/options-block.ts:40`, `site-addresses.ts:275`); derived for `literal-default`, `word-default` and `fallback` | surface facts (§9) |

Site-preferences' slot stamps (`optionDefaultArm`, `optionDefaultKind`, `registeredOption`) are computed from the same declarations, so they are downstream of the bag too (§9).

The compiler's reads of a variant label go as follows. Link's `variantArmOf` already takes a variant's child kind from structure (the symbol's name or the alias value), so only the label and its owner are metadata.

| compiler reader | what it does | end state |
|---|---|---|
| link `stampLabelProvenance` | writes `definedBy` | goes: the surface reads the bag's provenance, which enrich wrote with the label |
| link `deriveVariantChildren` → `applyOverridePolymorphs` | pushes the ambient scaffold into typescript's `public_field_definition` variant children | derived from the variant choice's minted-kind arms, or moved into wire so the parser sees it too |
| link `ownedVariants` → `provenance.variantOf` → `KindIdentity.variantOf` | each form's owner | a surface fact |
| link `renameOwner` | keeps the owner across renames | the surface applies link's rename record (`provenance.renamedFrom`) |
| link `dedupeWordArms` | keeps the labelled arm among identical word arms | keeps the first arm, and merges the bags with a write-side merge that reads nothing |
| assemble `hydrateValues` | throws on a label whose owner is absent | a diagnostics check |
| node-map `armFactsOf`, `variantSubtypes` | slot-value arm facts, supertype forms | surface facts, read from each arm's rule |

## 4. The surface

The surface holds what is computed from DSL-provided metadata: the facts the emitted API is wired by.
- **The `ir` surface**: arm routes and form routes, sub-factories, the `ir` plan (groups, members and variant parents), flattened variant parents and alias wires. All of these follow variant labels.
- **Builder paths**: each node's primary path and its alternates, from the owner routes.
- **Exportedness**: which kinds the `ir` plan exports, and the spliced envelopes that depend on it.
- **Wrapper chains**, which follow `hoisted`.
- **The bindings compiler** (§8), and the render seams and preferences (§9), each in its own phase.

`deriveSurface(compilation)` runs once, in `generate.ts`, after `compileGrammar` returns and before any emitter.
- It writes each node's bag (builder paths) and the node map's bag (the `ir` surface, the exported kinds and the spliced envelopes).
- `compileGrammar` ends at `hydrateSlotRefs` and `stampReservedWordsets`. `stampReservedWordsets` runs inside `stampIrSurface` today, but reserved words are tree-sitter's, so it stays in compile.

Readers:
- `surfaceOf(node)` returns a node's builder path and alternates.
- `irSurfaceOf(nodeMap)` returns the map's surface.
- `exportedIrKeyOf(node, nodeMap)` returns `node.irKey` when the plan exports the node, and `undefined` otherwise.

`AssembledNodeBase` loses `builderPath` and `builderPathAlternates`, and `NodeMap` loses `irSurface`. Naming stays (§1).

**No write-back.** Today `stampIrSurface` clears `irKey` on every node the plan doesn't export, and `stampSplicedEnvelopes` writes `slot.splicedEnvelope`. Once `irKey` is a compiler fact, the surface can't mutate it. So `irKey` keeps the compiler's value, the surface records exported kinds and spliced envelopes in the map's bag, and the slot field `splicedEnvelope` goes.

The readers that saw the cleared key:

| reader | what it reads today | end state |
|---|---|---|
| `resolveBuilderPaths` | a node's own path is `[irKey]` when the key is set | `exportedIrKeyOf` |
| `isMaterializedHiddenEnvelope` (spliced-envelopes) | `irKey !== undefined` | the exported set |
| `defaultTriviaForm`, `spelledTriviaTable` (trivia) | the node whose `irKey` is `'comment'` | `exportedIrKeyOf`; both move to `emitters/surface/trivia.ts` |
| `emitters/node-model.ts` (2 reads), `emitters/test.ts` (1) | `irKey` into emitted files | `exportedIrKeyOf` |
| `tools/src/validate/common.ts` (2), `tools/src/probe/stages.ts` (1) | `irKey`; both of `common.ts`'s reads test for `undefined` | `exportedIrKeyOf` |
| sub-factories `tupleSeatOf` | `group.irKey !== undefined`; it runs both inside the derivation, before the clear, and from emitters, after it | not checked: whether the two results differ. A probe decides first. If they're equal it reads `node.irKey`; if they differ, that's a stop for review |

- Every other `irKey` read is assemble's naming or node-map's construction, and both run before compile ends. So no compiler reader needs exportedness.
- `siblingLeads` reads builder paths, so it moves to `emitters/surface/trivia.ts`. `emptyForms` reads derived naming, so it stays in `compiler/model/trivia.ts`.
- `catalog-coverage` and `scc` may keep type names. scc's supertype sets are keyed by kind all the same, because `slotElementKinds` reached a kind through its type name: a round trip, not a boundary need.
- The render-as-entry check in `collectGrammarDiagnosticsForGrammar` asks which leaves the from-text emitter can't build (`textlessLeafKinds`, in `emitters/built-from-text.ts`), so it runs on the surface side. Its records keep their place in `grammar-diagnostics.json`.

## 5. Enforcement: the compiler's TS project

The compiler is its own TS project, `packages/codegen/tsconfig.compiler.json` (`composite: true`).
- **What it lists:** `src/`, minus `src/emitters/`, the tests and the files that run emission. Those are `src/index.ts`, `src/run-codegen.ts`, `src/generate.ts`, `src/trace.ts`, `src/validate/`, `src/scripts/emit-diff.ts`, `src/bindings/index.ts`, `src/bindings/input.ts`, and the pinned-reader files with `src/bootstrap/pinned.ts` (those have their own project). It also lists `packages/common/src` and `packages/types/src`, which the root `paths` resolve to.
- **After §8's phase,** the list drops `src/bindings/` and `src/scripts/generated-manifest.ts`.
- **How it runs:** codegen's `type-check` script runs `tsrs -p tsconfig.compiler.json`, so CI's workspace type-check fails when a compiler file imports a surface-side file.
- **The build:** `tsconfig.build.json` is unchanged. The compiler project is a check.

**The mechanism, verified.** A composite project that imports a file outside its file list fails with TS6307 ("is not listed within the file list of project"). On 2026-12-07 this held in a two-project probe under tsrs 0.20.1 (TypeScript 7.1.0-beta), with both `--build` and `-p --noEmit`. The real project at 95a63aef1 fails with 32 TS6307 errors, and every one names an emitter file.

**Why the wall stands at the compiler's edge.** TS6307 is raised in the importing project, so the list has to belong to the project that must not reach the surface. A wall around `emitters/surface/` alone would let a compiler file reach the surface through any emitter it imported.

**What the split takes.** An import census at 95a63aef1 finds 13 compiler-side files that import emitter modules. Once those edges are cut, the only files outside the project are the ones listed above; a simulated graph of the cuts confirms it.

| file | imports | cut |
|---|---|---|
| `compiler/assemble.ts` | `computeFieldStorageInfo`, `compareOrdinal` (`emitters/shared.ts`) | the helpers move to the compiler |
| `compiler/token-interior.ts` | `isValidIdent` (shared) | moves to `util/identifier-shape.ts` |
| `compiler/scc.ts` | `classifySlot`, `buildSupertypeNodeSet` (`emitters/node-common.ts`) | they move to the compiler |
| `compiler/model/accessor-classes.ts` | `isTextEnum`, `resolveFieldStorageInfo` (shared) | they move to the compiler |
| `compiler/model/reserved-wordsets.ts` | `KindEnumEntry` (`emitters/kind-discriminant.ts`); `expandAndDedupeContentTypes`, `slotKindNames` (shared) | the two helpers move to the compiler. `KindEnumEntry` is `GeneratedKindEntry` plus the enum member's name, and the module needs only `GeneratedKindEntry` |
| `compiler/model/render-rules.ts` | `slotElementKinds` (node-common) | moves to the compiler |
| `compiler/model/join-seams/file.ts` | `printRecordLines` (`emitters/record-lines.ts`), `compareOrdinal` | they move to `util/` |
| `transpile/conflict-resolutions-file.ts` | `printRecordLines`, `compareOrdinal` | the same |
| `compiler/diagnostics/grammar-diagnostics.ts` | `textlessLeafKinds`, `collectKindEntries`, `unresolvedEnumTextsOf` | the render-as-entry check goes to the surface side (§4); `unresolvedEnumTextsOf` moves to the compiler |
| `compiler/model/ir-surface.ts`, `compiler/model/sub-factories.ts` | shared, kind-discriminant | the modules move to `emitters/surface/` |
| `compiler/types.ts` | `IrSurface` (for `NodeMap.irSurface`) | the field goes (§4) |
| `compiler/compile.ts` | `stampIrSurface` | the call goes to `deriveSurface` (§4) |
| `bindings/read.ts` | `PortableEmitInput`, `PortableEmitOutput` (`emitters/overlays/portable/emit-input.ts`) | the protocol types move to `bindings/`, beside their producer |

- `compiler/model/wrapper-chain.ts` and `compiler/model/spliced-envelopes.ts` are imported only by emitters, so they move to `emitters/surface/`.
- `compiler/generate.ts` and `compiler/trace.ts` run emission, so they move to `src/`, beside `run-codegen.ts`.

**The fallback.** The brand-plus-gate fallback (the user's condition: only if codegen's tsconfig can't split) doesn't apply, because the split works.

## 6. Hoisted groups

`hoisted` (written by `group()`, by enrich's lifts and by link's `applyGroupOverrides`) decides model structure today. Normalize's `iterateInliningToFixedPoint` keeps a group un-inlined, so it seats as a node, and link reads it. The user's model is that the compiler inlines a group as tree-sitter does, and that groups are a surface view. Whether read or render need the seated group is not checked. That measurement comes first, and its result goes to the user before this phase's code. This section is completed from that ruling.

## 7. Overlays (Option A)

The emitted wiring moves out of `factories/build-table.ts` and `factories/combinators.ts` into `factories/overlays/`:
- `routes.ts`: the `Routes` interface and the route functions `combinators.ts` holds;
- `groups.ts`: the group namespaces `Ir` spells inline today;
- `ir.ts`: `Ir` and `buildTable`.

`factories/` keeps the plain builder tables: raw, loose, strict, records, objects and coerce.

The types name the wiring as overlay:
- a flat entry is `Table['buildX'] & Overlay.Routes<Table>['x']`;
- a group is `ir.declaration: Overlay.Group<Table, 'declaration'>`.

The overlays stay generic over `Table`, so one table per engine is kept.

| | today | after |
|---|---|---|
| export-default route | `ir.exportStatementDefaultDeclaration.class({…})` | unchanged |
| supertype group | `ir.declaration.class({…})` | unchanged |
| rust seat | `ir.expressionStatement.block({…})` | unchanged |
| emitted files | `factories/build-table.ts`, `factories/combinators.ts` | `factories/overlays/{routes,groups,ir}.ts` |

No call path changes, so there are no API rows (the user, 2026-12-07).

## 8. The bindings compiler

`src/bindings/` (routes, read, facts, grammar-bindings, input and the rest) reads the compiled model and the rule bag on the surface side. It stays where it is, and the compiler's project stops listing it.

The move, sized at 0ee8b04a3:
- **Compiler-side edges:** one. `compiler/compile.ts:45–46` calls `assertPackageBindingsFresh` (`bindings/module.ts`), guarded by `readsGrammarBindings`. `readsGrammarBindings` comes from `dsl/evaluate-package.ts` and stays in the DSL. The freshness check moves to `generate.ts`, before `compileGrammar`.
- **What leaves the list with it:** `src/scripts/generated-manifest.ts`, which imports `bindings/facts.ts` and `bindings/vocabulary.ts`.
- **Importers already on the surface side:** `generate.ts` (4 bindings modules), `emitters/node-model.ts`, and 12 files of `emitters/overlays/portable/`.
- **Its own imports:** `dsl` (28), `grammars.ts` (6), `types` (6), `util` (4), `bootstrap` (3), `emitters` (3), `compiler` (2) and `scripts` (1). All of these are allowed from the surface side.
- **The gate:** `bindings/**` joins the bag's allowed readers, in place of today's allowlist of `grammar-bindings.ts` and `input.ts`.
- **What the other callers lose:** callers of `compileGrammar` other than `generate.ts` (tools, test helpers) no longer assert bindings freshness. The generated-output check already refuses validators and probes on generated files that didn't come from the current source. Not checked: whether some tool compiles a grammar outside those checks.

## 9. Render seams and preferences

`resolveRenderRules`' seam resolution, `stampStaticSpacing` and `collectSitePreferences` run only from emitters. They live in `compiler/model/` and read the grammar's options block, which holds the layer's `preference()` declarations. They move to the surface side:
- the derived facts (`spacing`, `arm`, `edgeLiterals`) become fields of the render rules those passes produce;
- the facts downstream of preferences (the whitespace arm's `default` and `origin`; the slot stamps `optionDefaultArm`, `optionDefaultKind` and `registeredOption`) are surface facts.

The move is sized before it is planned.

## 10. Phases

Each phase is its own PR, and every phase leaves `validate history` unchanged.

1. **The node surface:** §4 and §5, with §2's node and node-map bags.
2. **The rule bag:** §2's rule bag, §3 and the gate. It starts after the rule-library branch merges.
3. **Hoisted groups:** §6, measurement first.
4. **The overlay files:** §7.
5. **The bindings compiler:** §8. It starts after the rule-library branch merges, which edits `bindings/routes.ts` and `emitters/overlays/portable/read-tests.ts` heavily.
6. **Render seams and preferences:** §9, sized first.

Gates:
- Phases 1, 3, 5 and 6 are gated on a byte-identical regen of every stable grammar.
- Phase 2 moves `fieldSource`, `symbolSource` and `aliasSource` from `metadata` into `annotations` in each grammar's `.sittir/src/grammar.json`. Its regen differs only by that move, and `parser.c` is byte-identical.
- Phase 4 moves emitted declarations between files by design. Its regen differs only by that move, which is checked declaration by declaration.
