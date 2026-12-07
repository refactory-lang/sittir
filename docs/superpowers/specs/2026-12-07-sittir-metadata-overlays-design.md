# Sittir metadata and overlays — design

**Status:** Drafted 2026-12-07 by sittir-design from the user's rulings of that day: Option A, all four phases, a separate TS project, "Spec now, build now", and "the rules bag already exists". Plan: `docs/superpowers/plans/2026-12-07-sittir-metadata-overlays.md`.

## 1. The rule

Tree-sitter's grammar defines kinds, fields, aliases, supertypes, precedence, conflicts, externals, extras, reserved words and the word token. Every other fact on a rule or a node is one sittir introduces. Examples are a variant label and its owner, a form, a type name, a builder name, an `ir` key, a builder path, a route, a sub-factory, a group and an overlay. These facts are **sittir metadata** (the user, 2026-12-07: "keep sittir-provided metadata hidden from the main compiler and only accessible to the emitters"; "put everything sittir introduced into a metadata: {} block").

- **The DSL layer** (`dsl/`) authors the grammar and writes sittir metadata on rules. Enrich, wire and the transforms may read what the layer wrote.
- **The compiler** is link through assemble and the model they build (`compiler/`). It never reads sittir metadata. Its diagnostics may read the rule bag in order to report, as they do today.
- **The surface** (`emitters/surface/`) derives the overlay facts from the compiled model and the metadata.
- **The emitters** and tools' validators read the surface.

## 2. One bag pattern

Sittir metadata sits in an opaque bag on the object it describes. A bag's brand exposes no readable key. Its writer lives where the fact is made, and its reader lives in the layer allowed to read it.

| object | bag | brand | writers | readers | enforced by |
|---|---|---|---|---|---|
| rule | `RuleBase.metadata` | `RuleMetadata` (`types/rule-metadata-brand.ts`) | the DSL layer, through `dsl/rule-metadata.ts`'s `make*` and `with*` | the DSL layer, compiler diagnostics and the surface, through that module's reading exports | the layering gate, `dsl/__tests__/rule-metadata-layering.test.ts` |
| slot | `AssembledNonterminal.metadata` | `OpaqueFacts` (`compiler/opaque-facts.ts`) | the compiler; tools' synthetic slots | tools' validators | the compiler's TS project (§5) |
| node | `AssembledNode.metadata` | `OpaqueFacts` | the surface pass, once | the surface | the compiler's TS project |
| node map | `NodeMap.metadata` | `OpaqueFacts` | the surface pass, once | the surface | the compiler's TS project |

- No third brand is minted. A node's bag needs nothing `OpaqueFacts` lacks: like the slot's bag, it holds facts the compiler never reads.
- `OpaqueFacts`' generic reader, `readFacts`, moves to `emitters/surface/`. That leaves no reader of a node or slot bag inside the compiler's project, and tools load it from its new place. `opaqueFacts`, the writer, stays with the brand.
- The rule bag keeps its gate. Its sanctioned readers (enrich, wire, the transforms and diagnostics) sit inside the compiler's TS project, so a project boundary can't separate them from link. The gate names who may read. It covers every export of `dsl/rule-metadata.ts` except the `make*` and `with*` writers. Today it scans only `readRuleMetadata` and `RuleMetadataShape`, which lets `reservedWordsetsOf`, `isGroupLiftReference`, `groupLiftNames`, `isVisibleGroupAlias` and `placementOf` through.

## 3. Rule metadata

`RuleMetadataShape` holds:

- the facts it holds today: `fieldSource`, `symbolSource`, `aliasSource` and `placement`;
- the variant facts: `variant`, `variantOf`, `definedBy`, `default` (an arm's `arm.default`) and `variantArms`;
- the surface facts: `flattened` and `tokenForm`;
- the reporting fact `emptyChoices`, which diagnostics read.

Each moves from `RuleAnnotations` or `RuleBase` into the bag. Once `arm.default` is in the bag, the renderer's own `default` on whitespace arms keeps its name in `annotations` with no collision.

- `reservedWordsets` leaves the bag for a rule field. It is tree-sitter's own `reserved`, so the compiler may read it by right.
- `coOptional` is the compiler's own fact (normalize's `buildSeq` writes it). It moves off `annotations` to a normalized-phase field.
- `hoisted` is §6's.
- `spacing`, `arm`, `origin` and `edgeLiterals` are render-rules' facts. Whether render-rules belongs to the surface isn't decided here, so they stay in `annotations`.

The compiler's reads of a variant label go as follows. Link's `variantArmOf` already takes a variant's child kind from structure (the symbol's name or the alias value), so only the label and its owner are metadata.

| compiler reader | what it does | end state |
|---|---|---|
| link `stampLabelProvenance` | writes `definedBy` | the surface computes `definedBy` from the automatic-variants record |
| link `deriveVariantChildren` → `applyOverridePolymorphs` | pushes the ambient scaffold into typescript's `public_field_definition` variant children | derived from the variant choice's minted-kind arms, or moved into wire so the parser sees it too |
| link `ownedVariants` → `provenance.variantOf` → `KindIdentity.variantOf` | each form's owner | a surface fact |
| link `renameOwner` | keeps the owner across renames | the surface applies link's rename record (`provenance.renamedFrom`) to the bag |
| link `dedupeWordArms` | keeps the labelled arm among identical word arms | keeps the first arm and merges the bags with a write-side `mergeRuleMetadata` that reads nothing |
| assemble `hydrateValues` | throws on a label whose owner is absent | a diagnostics check |
| node-map `armFactsOf`, `variantSubtypes` | slot-value arm facts, supertype forms | surface facts; arms carry the bag through node-map's `ruleMetadata` passthrough |

## 4. The surface

`emitters/surface/` holds every fact the emitted API is named and wired by:
- naming: the type name, the builder name, the `ir` key and the type key, with the collision renames and their naming events;
- builder paths, routes and form routes, and sub-factories;
- the `ir` plan (groups, members and variant parents), flattened variant parents and alias wires;
- wrapper chains and spliced envelopes;
- the leaf classifiers that ask whether a leaf has a builder (`isBuilderTextLeaf`, `isBuilderlessPunctuationLeaf`).

`deriveSurface(compilation)` runs once, in `generate.ts`, after `compileGrammar` returns and before any emitter. It writes each node's bag and the node map's bag. `compileGrammar` ends at `hydrateSlotRefs`, so `stampIrSurface` leaves compile.

Readers:
- `surfaceOf(node)` gives a node's naming and paths.
- `irSurfaceOf(nodeMap)` gives the map's bundles, own-text nodes, flattened parents, arm routes, form routes and plan.

`AssembledNodeBase` has no `typeName`, `factoryName`, `irKey`, `typeKey`, `builderPath` or `builderPathAlternates`, and `NodeMap` has no `irSurface`. `KindIdentity` keeps the compiler's facts (`kind`, `kindEntry`, `seated`, `ownSurface`, `renamedFrom`, `splitFrom`, `display`, `hidden`), and its naming goes to the surface. `variantOf` goes with §3.

A compiler fact the surface needs is a field of the model. A surface fact the compiler needs is a mistake in the boundary: re-express the compiler's decision on compiler facts. These compiler-side sites read a name today:
- `compiler/scc.ts` keys supertypes by type name. It keys them by kind.
- `compiler/model/trivia.ts`'s exports that read the emitted `ir` go to `emitters/surface/trivia.ts`. These are the comment lookup by `ir.comment` (`COMMENT_IR_KEY`), `defaultTriviaForm`, `spelledTriviaTable`, `siblingLeads` (its `ir.<path>` builder strings) and `emptyForms` (its `Empty<Type>` names). Only `generate.ts` and the emitters call them. Trivia's other exports stay in the compiler.
- `compiler/diagnostics/catalog-coverage.ts` names a hidden public arm `<kind> as <type name>`. It names it by kind instead. Only the catalog-coverage ratchet reads that list, and it holds the list empty.
- The render-as-entry check in `collectGrammarDiagnosticsForGrammar` asks which leaves the from-text emitter can't build (`textlessLeafKinds`). It runs on the surface side, and its records keep their place in `grammar-diagnostics.json`.

## 5. Enforcement: the compiler's TS project

The compiler is its own TS project, `packages/codegen/tsconfig.compiler.json` (`composite: true`).
- **What it lists:** `src/`, minus `src/emitters/`, the tests, and the files that run emission. Those are `src/index.ts`, `src/run-codegen.ts`, `src/generate.ts`, `src/trace.ts`, `src/validate/`, `src/scripts/emit-diff.ts`, `src/bindings/index.ts` and `src/bindings/input.ts`.
- **How it runs:** codegen's `type-check` script runs `tsrs -p tsconfig.compiler.json --noEmit`, so CI's workspace type-check fails when a compiler file imports any emitter file.
- **The build:** `tsconfig.build.json` is unchanged. The compiler project is a check.

**The mechanism, verified.** A composite project that imports a file outside its file list fails with TS6307 ("is not listed within the file list of project"). The check was a two-project probe on 2026-12-07, under tsrs 0.20.1 (TypeScript 7.1.0-beta), with both `--build` and `-p --noEmit`.

**Why the wall stands at the compiler's edge.** TS6307 is raised in the importing project, so the list has to belong to the project that must not reach the surface. A wall around `emitters/surface/` alone would leave a hole: a compiler file that imported any emitter could reach the surface through it. So the list leaves out all of `src/emitters/`.

**What the split takes.** An import census at 95a63aef1 finds 13 compiler-side files that import emitter modules. Once those edges are cut, the only files outside the project are the ones listed above; a simulated graph of the cuts confirms it.

| file | imports | cut |
|---|---|---|
| `compiler/assemble.ts` | `computeFieldStorageInfo`, `compareOrdinal` (`emitters/shared.ts`) | the helpers move to the compiler |
| `compiler/token-interior.ts` | `isValidIdent` (shared) | moves to `util/identifier-shape.ts` |
| `compiler/scc.ts` | `classifySlot`, `buildSupertypeNodeSet` (`emitters/node-common.ts`) | they move to the compiler, keyed by kind |
| `compiler/model/accessor-classes.ts` | `isTextEnum`, `resolveFieldStorageInfo` (shared) | they move to the compiler |
| `compiler/model/reserved-wordsets.ts` | `KindEnumEntry` (`emitters/kind-discriminant.ts`); `expandAndDedupeContentTypes`, `slotKindNames` (shared) | the two helpers move to the compiler. `KindEnumEntry` is `GeneratedKindEntry` plus the enum member's name, a surface fact, so the module takes `GeneratedKindEntry` |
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

`hoisted` (written by `group()` and by enrich's lifts) decides model structure today. Normalize's `iterateInliningToFixedPoint` keeps a group un-inlined, so it seats as a node, and link reads it. The user's model is that the compiler inlines a group as tree-sitter does, and that groups are a surface view. Whether read or render need the seated group is not checked. That measurement comes first, and its result goes to the user before this phase's code. This section is completed from that ruling.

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

## 8. Phases

Each phase is its own PR, and every phase leaves `validate history` unchanged.
- Phases 1 and 3 are gated on a byte-identical regen of every stable grammar.
- Phase 2 moves keys between two blocks that each grammar's `.sittir/src/grammar.json` already carries (`annotations`, `metadata`). Its regen differs only by that move, and `parser.c` is byte-identical.
- Phase 4 moves emitted declarations between files by design. Its regen differs only by that move, which is checked declaration by declaration.

1. **The node surface:** §2's node and node-map bags, §4 and §5.
2. **The rule bag:** §3 and the gate in §2.
3. **Hoisted groups:** §6, measurement first.
4. **The overlay files:** §7.

The rule-library branch touches files every phase moves. The plan names them per task.
