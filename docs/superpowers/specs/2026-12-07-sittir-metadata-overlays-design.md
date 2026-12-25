# Sittir metadata and overlays — design

**Status:** Drafted 2026-12-07 by sittir-design from the user's rulings of that day: Option A, all four phases, a separate TS project, "Spec now, build now", and "the rules bag already exists". Amended the same day with four further rulings: provenance is the line, the bindings compiler leaves the compiler, one bag per object, and naming stays on the model. Plan: `docs/archive/superpowers/plans/2026-12-07-sittir-metadata-overlays.md`.

## 1. The rule: provenance

**The bag opens at `AssembledNode`** (the user, 2026-12-08: "Rules have the DSL metadata, but it remains in the opaque bag. AssembledNode works out variants... etc..."). The rule passes after evaluation (link, normalize, simplify and their helpers) carry each rule's bag and never read it. The DSL layer (enrich, wire and the transforms) reads what it wrote (§5). `AssembledNode` is the model the emitters share. It is built from the rules and their bags, works out every fact computed from DSL metadata (variant parents and children, a label's owner and provenance, user-facing kinds, arm facts, builder paths) and holds them, so `node-model.json5`, its serialized form, holds them too. The record is the node's own state, less its ids and its cycle guards. A node is fully hydrated: its constructor, and a pass after every node exists for a fact that reads other nodes, stamp every fact the emitters read from its rule trees, and the node holds no rule tree and no reference to one (the user, 2026-12-08: "Unless it's simple enough to fully hydrate the assembled node with everything we need and can retire the rule references all together"; design's node-model census found it is, read by read). The record holds those facts (`templateLayout`, slots, fixed tokens, whether a list has a separator), never a tree. The one rule dependency left is the renderer's: it builds templates from the node map's render table (`nodeMap.normalizedRules`), as it does today (the user, 2026-12-08: "Keep the map's table", and earlier "with the exception of render rule dependency for the renderer emitters"). A pass over rules that reaches another kind's tree reads the map's kind tables, never a node. The wall stands between the rule passes and the bag's readers. The sections below are rewritten to this line with design's node-model census; where they still say "the compiler" cannot read the bag, read "the rule passes".

The user, 2026-12-07: "grammar derivable rules can go on the model/rule surface.... it's metadata provided by the sittir dsl that we put in the opaque bag".

- **A derived fact** is one the compiler computes from the grammar's structure. It may be an ordinary field on a rule or a node.
- **A DSL-provided fact** is sittir metadata. Either the grammar layer wrote it, or enrich, wire or the transforms stamped it. It goes in the object's opaque bag.
- **A fact computed from DSL-provided metadata** is downstream of the bag. Assembly and the model compute it, and the node holds it.

The layers:
- **The DSL layer** (`dsl/`) authors the grammar and writes the bag. Enrich, wire and the transforms may read what the layer wrote.
- **The rule passes** are link, normalize, simplify and their helpers (`compiler/`). They read derived facts only. The compiler's diagnostics may read the rule bag in order to report.
- **Assembly and the model** (`compiler/assemble.ts`, `compiler/model/`) read the bag and work out every fact computed from it, the `ir` surface and builder paths included (§4).
- **The bindings compiler** (`bindings/`, §8) runs after compile, from the model and the rule bag.
- **The emitters** and tools' validators read the model.

Two facts are placed by ruling:
- **Naming is derived and stays on the model** (the user: "typeName, irKey and factoryName can stay, since they're derived facts"). The type name, builder name, `ir` key and type key, the collision renames and `preclaimSupertypeIrKeys` stay in assemble and node-map. A name exists only for the emitted API, but it is computed from a kind.
- **The bindings compiler is sittir-provided end to end** (the user: "Bindings should move out of the compiler, right?"). The bindings layer in `grammar.sittir.ts` is a different thing. It stays in the DSL (`dsl/bind.ts`): it is evaluated with the grammar, and its aliases reach the parser.

## 2. One bag per object

The user: "annotations can be the opaque bag as long as there is one bag". A bag's brand exposes no readable key. Its writer lives where the fact is made, and its reader lives in the layer allowed to read it.

| object | its one bag | brand | writers | readers | enforced by |
|---|---|---|---|---|---|
| rule | `RuleBase.annotations` | `RuleAnnotations` | the DSL layer | the DSL layer, compiler diagnostics, assembly and the model, the bindings compiler (§8) | the layering gate |
| slot | `AssembledNonterminal.metadata` | `OpaqueFacts` | the compiler; tools' synthetic slots | tools' validators | the compiler's TS project (§5) |
| node | none: its facts are typed fields (§4) | | | | |
| node map | none: its facts are typed fields (§4) | | | | |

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
- The node's `annotations` getter goes. Assembly works out the facts the rule's bag holds, and the node holds them (§4).
- The slot's `ruleMetadata` passthrough goes too. It carried only reserved wordsets (`collect-slots.ts:304`, `withSlotReservedWordsets`), and those become a slot field (§3).

**Readers.**
- No third brand is minted.
- `OpaqueFacts` and its reader `readFacts` stay only while the slot's bag does (§4). `opaqueFacts`, the writer, stays with the brand.
- The rule bag keeps its gate (`rule-metadata-layering.test.ts`, renamed for `annotations`). Its sanctioned readers (enrich, wire, the transforms, diagnostics, assembly and the model) sit inside the compiler's TS project, so a project boundary can't separate them from link. The gate covers every export of the bag's module except the writers. Today it scans only `readRuleMetadata` and `RuleMetadataShape`, which lets `reservedWordsetsOf`, `isGroupLiftReference`, `groupLiftNames`, `isVisibleGroupAlias` and `placementOf` through.

## 3. Rule facts by provenance

| fact | writer (evidence) | provenance | end state |
|---|---|---|---|
| `fieldSource`, `symbolSource`, `aliasSource` | the DSL's field, symbol and alias edits; enrich (`'enriched'`, `'group-lift'`) | DSL | the bag |
| `placement` | `withPlacement` (DSL) | DSL | the bag |
| `reservedWordsets` | `withReservedWordsets`, from tree-sitter's `reserved` | derived: tree-sitter's own | a rule field, and a slot field |
| `variant`, `variantOf` | `variant()` (`transform.ts:106`); enrich's automatic variants (`enrich.ts:572`, `automatic-variants.ts:279–297`) | DSL | the bag |
| `default` on an arm | `arm.default` (`transform.ts:1197`, `transform-path.ts:481`); enrich's preferred automatic variant (`enrich.ts:572`) | DSL | the bag |
| `definedBy` | enrich, where it stamps an automatic variant's label: the arm's bag records that enrich made it, and the record is carried or erased with the label (`withoutAutomaticVariants`, `withAuthoredLabel`, `carriedLabel`). Today link's `stampLabelProvenance` matches the arm's key against the automatic-variants record instead. | DSL: which DSL step made a label | the bag, read by the model. The record's key set goes: a key computed from the arm's shape does not survive link's shape changes (brainstorm, 2026-12-08, from implement's measurement: 19 of 294 labelled arms in python, 33 of 529 in rust and 22 of 396 in typescript stamp otherwise than their final key predicts) |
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
| `default`, `origin` on a whitespace arm | the seam's default arm and where it came from (`render-rules.ts:304–323`) | downstream when `origin` is `preference` or `cascade`, since those record the layer's `preference()` declarations (`dsl/primitives/preference.ts`, `dsl/wire/options-block.ts:40`, `site-addresses.ts:275`); derived for `literal-default`, `word-default` and `fallback` | render-rule fields (§9) |

The option stamps (`optionDefaultArm`, `optionDefaultKind`, `registeredOption`) are computed from the same declarations. `registerOptions` stamps them on the model at compile (§9).

The rule passes' reads of a variant label go as follows. Link's `variantArmOf` already takes a variant's child kind from structure (the symbol's name or the alias value), so only the label and its owner are metadata. Assembly and the model read the bag, so their readers stay where they are.

| reader | what it does | end state |
|---|---|---|
| link `stampLabelProvenance` | writes `definedBy` | goes: the model reads the bag's provenance, which enrich wrote with the label |
| link `deriveVariantChildren` → `LinkedGrammar.variantChildren` | each parent's variant children, carried through normalize to assembly | assembly derives them, once, from the bag |
| link `deriveVariantChildren` → `applyOverridePolymorphs` | pushes a parent's ambient scaffold into its variant children | goes: over the five grammars link attempts it 49 times and changes no rule (node-model census §8). Where it would fire, the parser holds the delimiters on the parent, and the push moved them into the children's rules. Link then holds no reader of "this parent declared variants" |
| link `ownedVariants` → `provenance.variantOf` → `KindIdentity.variantOf` | each form's owner | a model fact, worked out in assembly |
| link `renameOwner` | keeps the owner across renames | assembly applies link's rename record (`provenance.renamedFrom`) |
| link `dedupeWordArms` | keeps one arm among identical word arms | keeps the arm without link's own `relaxedKeywords` stamp (the one that referenced the word itself), else the first. Its label is chosen by a write-side helper in the DSL layer, beside `carriedLabel`: the label naming the word, if any duplicate holds it; otherwise the first labelled arm's, in grammar order; otherwise the kept arm's own. The helper chooses, not the kept arm, because when every duplicate is a relaxed helper the kept arm is the first by position, and its own label would win by position alone. The helper moves the label, its owner, `default` and provenance, and nothing else. Its reserved wordset is the one the parser's state takes: of the duplicates' wordsets, the one declared last in the grammar's `reserved` block, since tree-sitter reserves the set with the highest id and ids follow declaration order. Link reads no bag. `relaxedWord` carries the alias's bag onto the reference it builds (census §8) |
| assemble `hydrateValues` | throws on a label whose owner is absent | stays: assembly reads the bag |
| node-map `armFactsOf`, `variantSubtypes` | slot-value arm facts, supertype forms | stay on the model, stamped at hydration (§4) |

## 4. The hydrated node and its record

The model works out every fact computed from DSL-provided metadata and holds it on the node, the slot or the node map (§1):
- assembly works out variant parents and children, a label's owner and provenance, user-facing kinds, arm facts and supertype forms;
- `deriveSurface` works out, over the whole map, the `ir` surface (arm and form routes, sub-factories, the `ir` plan, flattened variant parents, alias wires), builder paths, exportedness, spliced envelopes and wrapper chains;
- the same pass computes the record's facts an emitter computes today (the table below).

**Hydration.** A node's constructor takes its kind's trees, stamps every fact read from them, and keeps none. The node-model census (`docs/superpowers/notes/2026-12-08-node-model-census.md`, §7) gives each read's fact. A fact that reads other nodes is stamped in one pass after every node exists. A fact that reads an option registration or a delimiter facet is stamped after both, at compile (§9): `configSlots`, and through it `soleSlot`, read `registeredOption`, `delimiterOf` and `delimiterRole`. A pass that reaches another kind's tree reads it from a kind table, never through a node:
- render rules from the node map's `normalizedRules`;
- simplified rules from the compilation's `normalized.rules`, which assembly already passes as `simplifiedRules`.

The renderer alone builds templates, from `nodeMap.normalizedRules`, as it does today. The table always holds the kind, so `templates.ts`' three fallbacks to `node.renderRule` go. Tools and diagnostics that compile read the compilation's tables. The catalog's synthetic keyword and punctuation leaves need no table entry: each holds its text.

**The model's last pass.** `deriveSurface` moves out of `emitters/surface/` into the model, with the modules it calls. It runs as `compileGrammar`'s last step, after `hydrateSlotRefs` and `stampReservedWordsets`, so the node map `compileGrammar` returns is whole. It writes typed fields:
- on the node: `builderPath`, `builderPathAlternates` and `exported`;
- on the node map: `irSurface` (the `ir` plan, the exported kinds and the spliced envelopes), and the map's facts in the table below.

The node's bag and the node map's bag go, and with them `surfaceOf`, `irSurfaceOf` and `readFacts`. Readers read the fields. Each field the pass writes is a getter over a write-once private slot: a read before the pass throws, and so does a second write.

**No write-back.** The pass adds facts. It never rewrites one that assembly stamped. `irKey` keeps its naming value, and `exportedIrKeyOf(node)` returns `node.irKey` when `node.exported` holds and `undefined` otherwise. It reads the class and the record alike.

**The record's facts an emitter computes today** (census §2c) are computed in the last pass, onto the object that holds them:

| fact | computed today by | held by |
|---|---|---|
| `layout` | `layoutTokenKindsOf` (`compiler/model/layout-kinds.ts`) | the node map |
| `factoryShape`, `forwardsTo`, `forwardsArguments`, `factoryFields`; a slot's `valueSource`, `blank`, `separator`; `polymorphVariants`, `fieldAliasMap` | `buildFactoryMap` (`emitters/factory-map.ts`) | the node, the slot, the node map |
| `bareAccepts`, `textLeavesThrough` | `bareAcceptClosure`, `transparentEnvelopeTextLeaves` (`emitters/from.ts`) | the node |
| `shownAs` | `shownAsOf` (`emitters/node-model.ts`) | the node |
| `interiorPart` | `interiorOf` (`emitters/interior.ts`) | the node |
| `defaultDelimiter` | `declaredDelimiterDefault` (`emitters/factories.ts`) | the list |
| a slot's `chain` | `wrapperChainOfSlot`, `chainReadsAsList` | the slot |
| a value's `seat`, a list's `elementSeats` | `seatOf`, `spelledSeat` (sub-factories) | the value, the list |
| `spelledTrivia` | `spelledTriviaTable` | the node map |
| `reservedWordsets` | `reservedWordset` over the kind entries | the node map |

Emitters read these facts from the model, and the factory map is built once, by the last pass (census §4, item 4).
- A slot's `registered` and `optionDefault` are class facts already: `registeredOption` and `optionDefaultArm`, which `registerOptions` stamps at compile (§9).
- `collectSitePreferences` reads the renderer's rules, so it runs after compile. It stamps nothing on the model: a list's delimiter and separator arms are registrations (§9), and the delimiter facets are stamped at compile.
- The emitter functions each computation reaches move with it (census §9b): none is a member of a class, and none pulls in a further emitter value.
- The `seat` row is the one exception. Its walk reaches the TypeScript type printer, because `resolveFactorySurface` (`emitters/factories.ts`) both decides a factory's shape and writes that shape's type text. That function splits first, in a commit that changes no generated output: the decision moves with the row, and the type text stays with the emitters. The row's walk then runs again, and its function list is reported before the move (brainstorm, 2026-12-11).

**Superseded (the user, 2026-12-11):** the record and its readers now follow the model package spec (`specs/2026-12-11-model-package-design.md`, "The node model and the record"). The record is the node model's declared shapes written out, and the serializer writes only the shapes' members. That replaces three things below: "every field, and every getter that takes no argument", the exclusions list beside the serializer, and its test that every class member is written or listed. The sentences stay below as the design they replaced.

**The record.** `node-model.json5` is the serialized node map. One serializer writes the map, each node, each slot and each value: every field, and every getter that takes no argument. It leaves out the ids and cycle guards (§1). It writes a reference to another node as that node's kind name, so the record has no cycle.
- The ids it leaves out are named in one list beside the serializer. A test fails when a member of a model class is neither written nor in that list.
- The record's keys are the class's member names. Where the record holds a class fact under another name (census §4, item 2), it takes the class's name.
- `serializeNode`, `serializeSlot` and `serializeValue` go, and so do `buildNodeModel`'s hand-built fields.

**The record's readers** read the class's names. They are `grammarInput`, `parseNodeModel`, the Rust parity test, CI's `built-text.mjs` and the tests.
- `parseNodeModel`'s rebuilt facts (`flagTokens`, `delimiterFacets`, `slotDefaults`, `relaxes`, `factorySlots`, `isLeafKind`; census §4, item 1) read the record's fields instead of deriving them again.
- The bindings derivation's `spells`, `contextualKeywords` and `fixedTokens` (census §4, item 3) are outside this change. Not checked: whether the model can hold them.

The render-as-entry check in `collectGrammarDiagnosticsForGrammar` asks which leaves the from-text emitter can't build (`textlessLeafKinds`, in `emitters/built-from-text.ts`), so it stays with the emitters. Its records keep their place in `grammar-diagnostics.json`.

## 5. Enforcement

Two walls hold the line.
- **The bag wall** stands between the rule passes and the bag's readers (§1). The annotations gate (§2) fails when a file outside its reader list reads a rule's bag. The readers are the DSL layer, compiler diagnostics, assembly (`compiler/assemble.ts`), the model (`compiler/model/`) and the bindings compiler (`bindings/`, §8). Link, normalize, simplify and their helpers are outside the list.
- **The compiler's TS project** keeps the compiler, which is the rule passes and the model, from importing an emitter.

### The compiler's TS project

The compiler is its own TS project, `packages/codegen/tsconfig.compiler.json` (`composite: true`).
- **What it lists:** `src/`, minus `src/emitters/`, the tests and the files that run emission. Those are `src/index.ts`, `src/run-codegen.ts`, `src/generate.ts`, `src/trace.ts`, `src/validate/`, `src/scripts/emit-diff.ts`, `src/bindings/index.ts`, `src/bindings/input.ts`, and the pinned-reader files with `src/bootstrap/pinned.ts` (those have their own project). It also lists `packages/common/src` and `packages/types/src`, which the root `paths` resolve to.
- **After §8's phase,** the list drops `src/bindings/` and `src/scripts/generated-manifest.ts`.
- **After §4's hydration,** the list holds the model's last pass, with the modules that moved in from `emitters/surface/`.
- **How it runs:** codegen's `type-check` script runs `tsrs -p tsconfig.compiler.json`, so CI's workspace type-check fails when a compiler file imports a surface-side file.
- **The build:** `tsconfig.build.json` is unchanged. The compiler project is a check.

**The mechanism, verified.** A composite project that imports a file outside its file list fails with TS6307 ("is not listed within the file list of project"). On 2026-12-07 this held in a two-project probe under tsrs 0.20.1 (TypeScript 7.1.0-beta), with both `--build` and `-p --noEmit`. The real project at 95a63aef1 fails with 32 TS6307 errors, and every one names an emitter file.

**Why the wall stands at the compiler's edge.** TS6307 is raised in the importing project, so the list has to belong to the project that must not reach the emitters. A wall around the emitters alone would let a compiler file reach one through any module the wall left out.

**What the split took.** An import census at 95a63aef1 found 13 compiler-side files that imported emitter modules. Once those edges were cut, the only files outside the project were the ones listed above; a simulated graph of the cuts confirmed it.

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

`hoisted` (written by `group()`, by enrich's lifts and by link's `applyGroupOverrides`) decides model structure today. Normalize's `iterateInliningToFixedPoint` keeps a group un-inlined, so it seats as a node, and link reads it. The user's model is that the compiler inlines a group as tree-sitter does, and that groups are a surface view. Measured (`docs/superpowers/probes/2026-12-08-hoisted-groups-measurement.md`): every hoisted group on master is a node tree-sitter makes, a visible rule or a visible alias over a hidden symbol (python 42, rust 83, typescript 75 of 76, scm 8, regex 8). The one hidden group, typescript's `_formal_parameters_elements_set_accessor_signature`, goes with the setter change. Inlining the hidden hoisted groups as tree-sitter does moves no generated file and no validation row. So the compiler already inlines as tree-sitter does: a seated group is a node the parser makes. Hoisted groups stay seated (the user, 2026-12-08: "Settled: keep hoisting"). Hoisting is informed by two facts (the user, same day: "Hoisting is determine structurally", then "I think it was both hoisting is informed by whether a rule was inserted by enrich in order to disambiguate a choice etc"):
- **Structure.** A group seats because the grammar the parser read holds it as a visible rule or a visible alias, and a hidden rule inlines as tree-sitter inlines it. No rule pass decides seating from a flag: normalize's exemption for `hoisted` and link's reads of it go, and removing the exemption moved nothing in the measurement. For normalize's and simplify's group inlining, a group is, structurally, a hidden rule whose body is a sequence or a repeat. A hidden rule that forwards to one symbol, an external scanner token's included, is not a group, and keeps its slot as on master. Every inlining path checks the cycle stamp first.
- **A cycle.** A hidden rule whose reference sits in a cycle keeps a group, and the group seats, whether enrich made the cycle (enrich inserted the rule to tell a choice's arms apart) or the grammar did. The case: a recursive hidden `_chain` whose optional clause refers back to it, where enrich inserts `__chain_optional1` and link keeps its reference because it sits in the cycle. The cycle is a structural fact, found once and read by link, normalize and assembly alike. No rule pass reads enrich's provenance for it (the user, 2026-12-08: "We should probably insert a group structurally - whenever there is a cycle - sittir induced or otherwise"). One member seats per cycle: the one enrich's own insertion rule picks, the cycle's first optional slot, whether or not enrich ran on that grammar. One predicate, enrich's, serves both cases, and the cycle's other members inline (the user, 2026-12-08: "The first optional slot? Same rule that enrich uses to insert it?"). A cycle with no optional way out, where the way out is a repeat or a choice arm, holds every member: none inlines and none seats (the user, 2026-12-09: "Protect all, seat none"). On master both shapes stop at simplify's 16-pass limit.
  - **Cycles that share members are cut together,** on the rules as they stand after overlays, so a member that an overlay takes out of every cycle keeps its authored group. First each cycle with no optional way out holds its members, and a held member cuts every cycle through it. Then the fewest seats that cut every cycle left seat, each at an optional slot. Where several sets are equally few, the set whose members enrich's predicate reaches first, in the order the grammar declares its rules, seats. So the seats and holds follow from the cycles, never from the order a search meets them: a cycle a hold already cuts seats nothing, and a member every remaining cycle passes through is the only seat. A search that meets more than 20,000 cycles in one group, or tries more than 20,000 sets of seats, holds every member of the group instead, with a warning. No shipped grammar has cycles that share members (a census of all eight, 2026-12-09).
  - **An `inline:` entry that reaches itself through the `inline:` list is refused** with a blocking diagnostic, and the entry holds. Tree-sitter refuses an inlined rule that refers to itself (`Rule _a cannot be inlined because it contains a reference to itself`), and its generator panics on two entries that reach each other. So link reads the bodies the parser reads and counts only references from one listed rule to another. A rule outside the list stays a rule to the parser, so a cycle through it is ordinary recursion there, and the cut above handles it in the compiler's inlining.

A visible group that `group()` wrote seats as a compound under its parent, with no top-level factory of its own, routed through its parent's sub-factories. That surface view comes from the authored mark: assembly and the model read `hoisted` as `group()`'s mark in the bag, as §1 lets them, and no rule pass reads it (the user, 2026-12-08: "Assembly reads the authored mark").

The phase's census lists every writer and reader of `hoisted` against these facts. The DSL layer's own readers (enrich, its automatic variants, the rule patterns) may keep reading what it wrote (§1). A function the DSL layer defines but a rule pass calls is a rule-pass read. A rule-pass or model use that is none of these is named for a ruling. Not checked: a hidden group reached other than through a `_`-named rule.

## 7. Overlays (Option A)

The emitted wiring moves out of `factories/build-table.ts` and `factories/combinators.ts` into `factories/overlays/`:
- `routes.ts`: the `Routes` interface and the route functions `combinators.ts` holds;
- `groups.ts`: the group namespaces `Ir` spells inline today;
- `ir.ts`: `Ir` and `builderNamespace`, which builds an engine's builder namespace over its builder module.

`factories/` keeps the builder modules: raw, loose, strict, records, objects and coerce.

The types name the wiring as overlay:
- a flat entry is `Builders['buildX'] & Overlay.Routes<Builders>['x']`;
- a group is `ir.expression: Overlay.Group<Builders, 'expression'>`. Typescript's groups are `expression`, `primaryExpression`, `type`, `primaryType` and `layout`; `ir.declaration` is a `Routes` entry.

The overlays stay generic over `Builders`, so each engine keeps its one builder module.

| | today | after |
|---|---|---|
| export-default route | `ir.exportStatementDefaultDeclaration.class({…})` | unchanged |
| supertype group | `ir.expression.await({…})` | unchanged |
| rust seat | `ir.expressionStatement.block({…})` | unchanged |
| emitted files | `factories/build-table.ts`, `factories/combinators.ts` | `factories/overlays/{routes,groups,ir}.ts` |

No call path changes, so there are no API rows (the user, 2026-12-07).

**Names** (the user, 2026-12-10: "I just don't want there to be the misinterpretation that there are tables being read at run time"). The `ir` object an engine's `build` exposes is its builder namespace ("builder namespace"), and the flat per-mode modules are builder modules ("builder modules"). No name calls either one a table.
- Codegen's emitter of the namespace is `emitters/overlays/builder-namespace.ts`, and codegen's `IrNamespace` is `BuilderNamespace`.
- The generated `builderNamespace(builders)` builds the namespace, and `ir.ts` and `ir-strict.ts` import their module as `* as builders`.
- The builder modules' types are `LooseBuilders`, `StrictBuilders` and `AnyBuilders`. The overlays' generic parameter is `Builders`, and codegen's list of engine modes is `BUILDER_MODES`.
- `LanguageHooks.namespaces` loads an engine's builder namespace, and common's `loadNamespace` calls it. This is an API row in `@sittir/types`.
- The errors read "failed to load the <mode> builder namespace of <language>" and "the builder namespace of an engine is read-only".
- A table that code reads at run time keeps its name: the portable build table, wrap's `_wrapTable` and `_viewTable`, and the native seat tables.

## 8. The bindings compiler

`src/bindings/` (routes, read, facts, grammar-bindings, input and the rest) reads the compiled model and the rule bag after compile. It stays where it is, and the compiler's project stops listing it.

The move, sized at 0ee8b04a3:
- **Compiler-side edges:** one. `compiler/compile.ts:45–46` calls `assertPackageBindingsFresh` (`bindings/module.ts`), guarded by `readsGrammarBindings`. `readsGrammarBindings` comes from `dsl/evaluate-package.ts` and stays in the DSL. The freshness check moves to `generate.ts`, before `compileGrammar`.
- **What leaves the list with it:** `src/scripts/generated-manifest.ts`, which imports `bindings/facts.ts` and `bindings/vocabulary.ts`.
- **Importers already outside the compiler's project:** `generate.ts` (4 bindings modules), `emitters/node-model.ts`, and 12 files of `emitters/overlays/portable/`.
- **Its own imports:** `dsl` (28), `grammars.ts` (6), `types` (6), `util` (4), `bootstrap` (3), `emitters` (3), `compiler` (2) and `scripts` (1). All of these are allowed from outside the compiler's project.
- **The gate:** `bindings/**` joins the bag's allowed readers, in place of today's allowlist of `grammar-bindings.ts` and `input.ts`.
- **What the other callers lose:** callers of `compileGrammar` other than `generate.ts` (tools, test helpers) no longer assert bindings freshness. The generated-output check already refuses validators and probes on generated files that didn't come from the current source. Not checked: whether some tool compiles a grammar outside those checks.

## 9. Render seams and preferences

**Option registration is the model's.**
- `registerOptions` runs at compile, right after assembly. It reads the grammar's options block, which holds the layer's `preference()` declarations, and matches them against the choice candidates and the delimiter and separator sites.
- It stamps `registeredOption`, `optionDefaultArm` and `optionDefaultKind` on slots, `optionDefaultArm` on supertypes, and a list's declared arms, `resolvedDelimiterArm` and `resolvedSeparatorArm`. A separator site with no declared arm stamps nothing, so its list's separator is required (`separatorRequired`).
- An option is registered before spacing sites exist. So a declaration that names both a candidate and a spacing site is refused (`option-declaration-candidate-and-spacing-site`).
- Compile resolves the options block without the render rules' spacing sites. Where a pair ranks differently once every site is seen, the pass that sees every site refuses it (`option-address-invalid`).

**Seam resolution is the renderer's.** `resolveRenderRules`, `stampStaticSpacing` and `collectSitePreferences` run from the emitters, over the node map's render table.
- The derived facts (`spacing`, `arm`, `edgeLiterals`) and a whitespace arm's `default` and `origin` are fields of the render rules those passes produce.
- `collectSitePreferences` registers and stamps nothing. It resolves every site, the spacing sites included, for the options emitter. `stampDelimiterFacets` runs at compile, after `registerOptions`.

The modules stay in `compiler/model/`, inside the compiler's TS project, so they import no emitter. Not checked: whether any of them reads a rule's bag. The annotations gate (§5) answers that.

## 10. Phases

Each phase is its own PR, and every phase leaves `validate history` unchanged.

1. **The node surface:** §4 and §5, with §2's node and node-map bags.
2. **The rule bag:** §2's rule bag, §3 and the gate. It starts after the rule-library branch merges.
3. **Hoisted groups:** §6, measurement first.
4. **The overlay files:** §7.
5. **The bindings compiler:** §8. It starts after the rule-library branch merges, which edits `bindings/routes.ts` and `emitters/overlays/portable/read-tests.ts` heavily.
6. **Render seams and preferences:** §9, sized first.
7. **The hydrated node:** §4. It starts after Phase 2 and the rule-library branch merge.

Gates:
- Phases 1, 3, 5 and 6 are gated on a byte-identical regen of every stable grammar.
- Phase 2 moves `fieldSource`, `symbolSource` and `aliasSource` from `metadata` into `annotations` in each grammar's `.sittir/src/grammar.json`. Its regen differs only by that move, and `parser.c` is byte-identical.
- Phase 4 moves emitted declarations between files by design. Its regen differs only by that move, which is checked declaration by declaration.
- Phase 7's regen is byte-identical, except the task that writes the record with one serializer: its regen differs only in each grammar's `.sittir/node-model.json5`, where keys take the class's names and the class's facts are added.
