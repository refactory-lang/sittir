# The node model census

**Status:** taken 2026-12-08 by sittir-design, for the user's task "have design look at cleaning up node model? ideally anything on it should be on the assembledNode class and vice versa.... it should just be serialized version of the same (less ids/cycle guards)". The code was read at `feat/fold-one-kind-one-builder` `ae489ba44` (master plus the fold work; the one fact only that branch has is `templateLayout`), and the rule-tree reads at master `e64d4ea6b`. Governing text: the metadata spec's §1. The bag opens at `AssembledNode`; the record is the node's own state less its ids and cycle guards; a node is fully hydrated and holds no rule tree; the renderer alone builds templates from the node map's render table. The spec's §3–§5 are rewritten from this census.

## 1. Who reads the record

| reader | how it reads | files |
|---|---|---|
| the bindings derivation and the portable emit | `grammarInput` → `slotModelOf`, `resolvedModelNodes` (`bindings/input.ts`) over the record `generate.ts` has just built | `generate.ts` |
| the inventory | `readNodeModelFile`, then the same `grammarInput` | `tools/src/inventory/index.ts` |
| the tools' validators, probes, emit, exercise and censuses | `parseNodeModel` (`tools/src/validate/common.ts`) turns the record into `LoadedNodeModel`, about 40 tables; most callers take it through `loadNodeModel` | `validate/{from, factory-storage, gap-runs, portable-round-trip, read-render-parse, template-coverage}`, `emit/factory-source`, `exercise/roundtrip`, `probe/{kind, variant-derivation}`, `census/{hoisted, spelled-trivia}` |
| CI | `loadNodeModel` from the built tools | `scripts/ci/paired-refs/built-text.mjs` |
| the Rust parity tests | `serde_json` over the file: `kind`, `separator`, `separatorCandidates`, `shownAs`, `trailingDelimiter` | `rust/crates/sittir-parity-tests/tests/read_census.rs` |
| tests | `JSON.parse` of the file | 3 in `packages/rust/tests`, 1 in `packages/python/tests`, about 15 in `packages/tools/tests`, a few in codegen |

So outside codegen the record has three parse paths (`grammarInput`, `parseNodeModel`, the Rust test) and 15 non-test source files behind them. The readers share one module of helpers, `emitters/node-model-read.ts` (`valueNameOf`, `slotKindsOf`, `factorySlotMetaOf`), for facts the record leaves to be derived.

## 2. What the record holds, and where each fact is computed

### 2a. Written as the class holds it

| level | facts |
|---|---|
| node | `kind`, `modelType`, `typeName`, `seated`, `unit`, `renamedFrom`, `splitFrom`, `variantOf`, `foldedKinds` (kind names), `kindId` (only on a kind under a fold), `templateLayout`, `fullForm`, `delimiterOf`, `pattern`, `text`, `members`, `subtypes` (kind names), `defaultSubtype` (from `defaultVariantSubtype`), `nonEmpty`, `leadingDelimiter`, `trailingDelimiter`, `singleElementNeedsTrailing`, `separator`, `separatorCandidates` (from `separatorCandidateKindNames`), `unbuildable` |
| slot | `name`, `accessor` (`propertyName`), `delimiterRole`, `values` |
| value | `multiplicity`, `parseKind` (its name), `default`, `relaxedKeywords`, `reservedWordsets`, `value`, `canonical` (where it differs), `readOnly` |
| node map | `name`, `root`, `displayUnions`, `fixedNameLiterals` |

### 2b. Written through one model function over class facts

`required`, `multiple`, `nonEmpty` (`isRequired`, `isMultiple`, `isNonEmpty`); `storage` (`resolveFieldStorageInfo`, cached on the slot as `storageInfo`); a value's `name` (`storageKindOfValue`) and `unresolved` (`isUnresolvedRef`); a list's `elementKinds` (`valueParseKindsOf`); `preference` (`delimiterPreferenceOf`); `leafPattern` (`anchoredLeafRegexLiteral` over `textPattern`); an alias's `aliasStorage`. Each is one derivation the serializer calls. None is computed a second way.

### 2c. Held by no class field: computed in `buildNodeModel` or by an emitter function

These are the gaps on the record's side.

| fact | computed by | record readers |
|---|---|---|
| `irKey` | `exportedIrKeyOf` (`emitters/surface/`): the class's `irKey` is naming, the record's is the exported key or none | bindings, `parseNodeModel` (`irKeys`) |
| `builderPath`, `builderPathAlternates` | `surfaceOf`, the node bag `deriveSurface` writes | bindings, `parseNodeModel`, `census/hoisted` |
| `layout` | `layoutTokenKindsOf(nodeMap)` (`compiler/model/layout-kinds.ts`) | bindings |
| `factoryShape`, `forwardsTo`, `forwardsArguments`, `factoryFields`; a slot's `registered`, `valueSource`, `blank`, `optionDefault`, `separator` | `buildFactoryMap` (`emitters/factory-map.ts`) | `parseNodeModel` (`factorySlotMetaOf`), bindings (`registered`, `valueSource`), `emit/factory-source` |
| `bareAccepts` | `bareAcceptClosure` (`emitters/from.ts`) | `parseNodeModel`, `emit/factory-source` |
| `textLeavesThrough` | `transparentEnvelopeTextLeaves` (`emitters/from.ts`) | bindings, `parseNodeModel`, `emit/factory-source` |
| `shownAs` | `shownAsOf` (`emitters/node-model.ts`), over the display unions and the factory map's `fieldAliasMap` | bindings, the Rust test |
| `interiorPart` | `interiorOf` (`emitters/interior.ts`) | bindings |
| `defaultDelimiter` | `declaredDelimiterDefault` (`emitters/factories.ts`) | `parseNodeModel` (`listDefaults`) |
| a slot's `chain` | `wrapperChainOfSlot`, `chainReadsAsList` (`emitters/surface/wrapper-chain.ts`) | bindings |
| a value's `seat`, a list's `elementSeats` | `seatOf` (`emitters/surface/sub-factories.ts`) over the polymorph wires (`collectPolymorphWires`), then `spelledSeat` | `parseNodeModel` (`seats`), `census/hoisted`, `emit/factory-source` |
| `polymorphVariants`, `fieldAliasMap` (node map) | `buildFactoryMap` | `parseNodeModel` |
| `spelledTrivia` (node map) | `spelledTriviaTable` (`emitters/surface/trivia.ts`) | `census/spelled-trivia` |
| `reservedWordsets` (node map) | `reservedWordset` over the kind entries (`dsl/symbol-table.ts`) | bindings |

## 3. What the class holds that the record doesn't

### 3a. Left out of the record, or gone from the node

- **Ids:** `kindId` (except on a kind under a fold), `storageTypeId`, `aliasTypeId`, `resolvedKindId`, `resolvedKindIds`, a slot's `sourceRuleIds`, and a value's `storageKindId`, `parseKindId`, `resolvedKindId` and `separatorKindId`.
- **Cycle guards and caches:** `#computing`, `#beside`, `#table`, `#storageNode`, a slot's `storageInfo`.
- **Rule trees, gone from the node:** `rule`, `simplifiedRule`, `renderRule`, a list's `separatorRule` and `separatorTokenArms`. §7 gives the fact that replaces each read.
- **The bags:** `metadata` (node and slot), a slot's `ruleMetadata`, the node's `annotations` getter (the rule's bag, metadata spec §2). The node and map bags' facts become fields (spec §4); the passthroughs go with the trees.
- **Computations with arguments:** `argumentOptional`, `sittingBeside`, `with`. These are methods, not state.
- **Node references:** written as kind names (`foldedKinds`, `subtypes`, a value's `name`), so the record has no cycle.

### 3b. Facts computed from DSL metadata (§1 puts them on the node)

| fact | computed by today | read by |
|---|---|---|
| `variantChildKinds` (compound) | link's `deriveVariantChildren` (`variant-structural.ts`); assembly copies it | `factory-map.ts` (3 reads), `surface/ir-surface.ts`; the record has the factory map's `polymorphVariants` instead |
| `variantOf` (node) | link's `ownedVariants` → `KindIdentity.variantOf` | on the record |
| `userFacing` | assemble's `markUserFacing`, from the alias sources and the variant children | `emitters/shared.ts` (6 reads), `factories.ts`, `render-module.ts`, `surface/ir-surface.ts`; `accessor-classes.ts` and `alias-envelopes.ts` on the model side |
| `foldedInto` | `linkFold` (its kinds are not user-facing, and the record writes the display's `foldedKinds`) | 12 emitter files (`types.ts` 6 reads, `overlays/portable/grammar-map.ts` 3, the kind-id tables); `scc.ts` on the model side |
| a value's `variant`, `variantOf`, `definedBy`, `flattened` | `armFactsOf` (`node-map.ts`) from the arm's bag | emitters; the record writes only `default` |
| a supertype's `variantSubtypes`, `optionDefaultSubtype`, `optionDefaultArm` | node-map getters and site preferences | emitters; the record writes `defaultSubtype` only |
| builder paths | `deriveSurface` into the node bag | on the record (§2c) |

### 3c. Naming (§1: derived, on the model)

`factoryName`, `irKey` (the naming value), `typeKey`, `rawFactoryName`, `configTypeName`, `fromInputTypeName`, `fromFunctionName`; a slot's `paramName`, `storageName`, `storageKey`, `parseNames`, `isUnnamed`. All are getters over `kind`, `typeName` and the field name, except `factoryName`, `irKey` and `typeKey`, which assemble stamps.

### 3d. Structure facts the emitters read

| level | facts |
|---|---|
| node | `hidden`, `surfaceHidden`, `transparent`, `parameterless`, `storage`, `stampExpression`, `endTerminals`, `leadingTerminals`, `factoryInline`, `triviaInterior`, `foldsFixedWord`, `externalRole`, `grammarRoot`, `display`, `wordMatcher`, `kindEntry` |
| slot | `fieldName`, `inlinedFrom`, `hasTrailingDelimiter`, `hasLeadingDelimiter`, `trailingDelimiter`, `leadingDelimiter`, `coOptional`, `arms`, `optionDefaultArm`, `optionDefaultKind`, `registeredOption`, `contentLeaf`, `effectiveWordsets`, `reservedWords`, `arity` |
| compound | `delimited`, `delimiterFacets`, `delimiterPreference`, `freeText`, `configSlots`, `soleSlot`, `keywordConstructibleText`, `innerSite`, `innerGaps`; a lexed pattern's `immediate`; a polymorph's `arms` |
| leaf | `immediate`, `tokenized`, `freeText`; a pattern's `textPattern` and `fixedLiteralText` (the record's `text`); a keyword's or punctuation's `resolvedKind`; an enum's `resolvedKinds`, `resolvedByText`, `literalMembers`, `values` |
| supertype | `transparent`, `transitiveParseKinds`, `declared`, `subtypeNames`, `subtypeParseNames`, `subtypeRestampPairs` |
| list | `elements` (the record's `elementKinds`), `resolvedDelimiterArm`, `resolvedSeparatorArm`, `terminatedSeparator` |
| value | `storage`, `singleLine`, `interpolating`, `escape`, `pattern`, `resolvedKind`, `parseName`, `separator`, `trailing`, `leading`, `optionalElement`, `immediate`, `tokenized`, `copyOf`, `final` |

Many of these are getters, not stamped fields: of the compound's, `configSlots`, `soleSlot`, `keywordConstructibleText`, `innerSite`, `innerGaps`, `parameterless` and `templateLayout`; most of the slot's naming. Not checked per fact: which emitter reads each one.

## 4. Second derivations

1. **The tools rebuild class facts from the record.** `parseNodeModel` builds `flagTokens` from slots stored as `boolean` (the class's `keywordPresenceKind`), `delimiterFacets` (the compound's `delimiterFacets`), `slotDefaults` from the values' `default`, `relaxes` from `relaxedKeywords` and `fixedNameLiterals`, and `factorySlots` through `factorySlotMetaOf` (the factory map's `FactorySlotMeta`). `isLeafKind` re-derives leafness from `modelType` and `unit`.
2. **The record repeats a class fact under another name.** A slot's `registered` is the class's `registeredOption`; its `optionDefault` is `optionDefaultArm` resolved through the kind entries; the record's `irKey` is `exportedIrKeyOf`, not the class's `irKey`.
3. **The bindings derivation computes facts the model could hold.** `ModelNode.spells` comes from the evaluated rules (`spelledTokens`), not the record; `contextualKeywords` is `relaxedKeywords` less the global reserved set; `fixedTokens` marks an all-terminal slot.
4. **Emitters and the record compute the same table twice.** `buildFactoryMap` runs for the record and again for the emitters. Not checked: how many times one `generate` builds it.

## 5. The bags

- **The rule bag is plain data.** `RuleAnnotations` holds strings, booleans, string arrays, a spacing address and `coOptional` (`{ required }`). `RuleMetadataShape` holds strings, string arrays and `Placement` (three strings). Both already serialize into each grammar's `.sittir/src/grammar.json`.
- **The node and node-map bags are `Record<string, unknown>`.** The node's holds builder paths (string arrays). The map's holds the `ir` surface, the exported kinds and the spliced envelopes. Not checked: whether the `ir` surface holds anything JSON can't carry.
- **Per arm, the facts sit on slot values.** `armFactsOf` reads `variant`, `variantOf`, `definedBy`, `default` and `flattened` from an arm's bag. So a serializer writes four bag-derived facts per value beyond today's `default`, and per node `variantOf`, `variantChildKinds`, `userFacing` and the builder paths.

## 6. Against §1

§1's first paragraph, as amended, is the line. Three sentences below it still read the old line:

- "The rule passes (the DSL's evaluation, link, normalize and every other pass over rules) carry each rule's bag and never read it", against the layer list's "Enrich, wire and the transforms may read what the layer wrote". Enrich, wire and the transforms run inside the DSL's evaluation.
- The layer list's "**The compiler** is link through assemble, and the model they build (`compiler/`). It reads derived facts only", and the bullet "The compiler can't read its input, so the surface computes it". Under the first paragraph, assembly and the model read the bag.
- The layer list's "**The surface** computes what is downstream of the bag, from the compiled model and the bag. It is `emitters/surface/`". Under the first paragraph the node holds those facts, and spec §4 moves their computation into the model.

The rewritten §5 places the bag wall at link, normalize, simplify and their helpers, and leaves the DSL layer a reader, pending §1's wording.

## 7. Rule-tree reads, read by read

Taken at master `e64d4ea6b`. Each read gets the fact that replaces it, whether the model already holds that fact, and what is hard.

**Probe (typescript, rust, python):** for every node that holds a `renderRule` (238, 236 and 185 nodes), `node.renderRule` is the same object as `nodeMap.normalizedRules[kind]`, and the seamed table `resolveRenderRules` returns holds the kind. `spaceRenderRules` builds the renderer's table from `nodeMap.normalizedRules`, never from a node.

### 7a. Emitters (25 reads in 12 files)

| reads | where | replaced by | on the model today | hard |
|---|---|---|---|---|
| 10 | `separatorRule !== undefined`: `factories.ts:2887`, `2896`; `factory-map.ts:96`; `node-model.ts:352`; `node-projection.ts:283`, `555`; `render-module.ts:911`, `1323`, `3799`; `types.ts:668` | `separatorCandidateKindNames` is not empty | yes: assembly keeps a separator rule only when every arm is a token (`perInstanceSeparator`), and the arms' kind names are that list. Not checked that no kept separator has zero arms | nothing |
| 3 | `templates.ts:297`, `607`, `1116`: `ctx.rules[kind] ?? node.renderRule` | the fallback goes | dead: the probe above | nothing |
| 3 | `templates.ts:1090`, `1091`, `1109` (`emitSymbol`): an inlined helper's target has a render rule, and it is not a choice | the renderer's table, `ctx.rules[name]` | yes | nothing |
| 1 | `interior.ts:203` (`interiorTreeOf`) | the lexed pattern's interior; the record's `interiorPart` is computed from it | no | nothing: one walk of the node's own rule |
| 1 | `node-projection.ts:276` (`fixed`) | the node's fixed tokens | partly: `templateLayout` holds every literal, and no field lists them | nothing |
| 1 | `shared.ts:569` (`isAffixedLeaf`) | whether the rule is a sequence holding a literal outside any field | derivable from `templateLayout` | nothing |
| 1 | `shared.ts:1259` (`fieldTaggedLiterals`) | the literals each field tags | no | nothing |
| 2 | `test.ts:1000`, `1001` (`delimiterSamples`) | the kinds at a sequence's two ends | no: `templateLayout` drops a field's kind | nothing |
| 1 | `overlays/portable/build.ts:958` (`tokenText`) | a token's text, slot by delimiter role | derivable from `templateLayout` and the slots | nothing |
| 1 | `surface/wrapper-chain.ts:114` (`wrapperSlotOf`) | the slot a wrapper chain passes through; the record's `chain` | no | it reads other nodes, so it is stamped in the pass after every node exists |

### 7b. Tools (2 reads, and 2 of `diagnosticRule`)

`discover/assemble-shape-census.ts` (`simplifiedRule`, `diagnosticRule`), `discover/classify.ts` (`node.rule`) and `discover/separated-lists.ts:198` (`diagnosticRule`) compile through `codegen-surface`, so they read the compilation's tables by kind. Nothing is hard.

### 7c. The model (39 reads in `node-map.ts`, 15 in assembly passes)

Getters over the node's own trees. Each is a function of the kind's trees, so the constructor stamps it:
- base: `endTerminals`, `leadingTerminals`; the passthroughs `annotations`, `ruleMetadata` and `diagnosticRule`;
- compound: `configSlots` (cached in `#beside`), `keywordConstructibleText`, `innerGaps` and `innerSite`, a lexed pattern's `immediate`, a polymorph's `arms` (its one outside reader, `supertype-members.ts:67`, takes the arms' kind names);
- leaf: `immediate`, `tokenized`, a pattern's `pattern` and `fixedLiteralText`, a keyword's or punctuation's `text` and `stampExpression`;
- enum: `literalMembers` (read only inside `node-map.ts`) and `values`;
- supertype: `declared`, `subtypeParseNames`, `subtypeRestampPairs`;
- list: the separator's token arms and `separatorCandidateKindNames`, `nonEmpty`, `terminatedSeparator`, `separator`; a supertype envelope's `separatorRequired`;
- slot: `writtenWordOf`, over its owner's render rule.

The catalog's synthetic keyword and punctuation leaves (`assemble.ts` ~1060–1087) hold a string rule built from their own text and have no table entry. They need none: the leaf holds its text.

Assembly passes that reach other kinds' trees through nodes read the map's kind tables instead: `delimited.ts` (7), `delimiter-facets.ts` (2), `full-form.ts` (2), `site-preferences.ts` (2), `stampFixedWordFolds` (`assemble.ts:420`) and simplify's `assertUniversalShape`.

### 7d. What is hard

1. **The bag passthroughs.** `surface/ir-surface.ts:122` reads `node.annotations`. Under §1 assembly works that fact out, so the read becomes a node fact (spec §4).
2. **Construction order.** Not checked getter by getter: which getters read other nodes. Each that does is stamped in the pass after every node exists, not in the constructor. `configSlots`, and through it `soleSlot`, `innerGaps` and `innerSite`, read `registeredOption`. At `e64d4ea6b` the site preferences stamp it after compile. The rule-library branch moves that to compile (`registerOptions`, right after assembly), so those four are stamped after `registerOptions`.
3. **The renderer.** Template building takes from the seamed render rule what `templateLayout` doesn't hold: rule ids (join stamps), the seams the seaming pass adds (`spacing`, `staticSeamBefore`, whitespace arms with `default` and `origin`), `inline`, `immediate` and `tokenized`, an alias's `value` and `named`, a field's kind, a repeat's `separator`, and pattern values. So templates are built from the node map's table, as they are today (the user, 2026-12-08: "Keep the map's table").

## 8. Link's two bag readers

The bag opens at `AssembledNode`, so link may not read a rule's bag. Two of link's decisions read it on master. Both are settled without a bag read and without moving §1's line. Both were measured by instrumenting link on `feat/fold-one-kind-one-builder`, whose link code is master's; master's later commits touch `wire.ts` and python's grammar, which were not re-measured.

- **The scaffold push-down** (`applyOverridePolymorphs` → `pushAmbientScaffoldIntoVariantChildren`). Over typescript, rust, python, regex and scm, link attempts it 49 times and changes no rule. It never attempts typescript's `public_field_definition`, whose choice already holds its minted forms. The push goes. On a synthetic `optional(seq('(', choice(a, b), ')'))` with labelled forms, master moved the parentheses into each form's rule. The parser holds them on the parent, and the form's node spans only its own text, so the model now agrees with the parser. Link then holds no reader of "this parent declared variants", and assembly derives it once.
- **The canonical word arm** (`dedupeWordArms`). Link keeps the arm that references the word itself, the one without link's own `relaxedKeywords` stamp, and otherwise the first arm. Over 74 sites in typescript, rust and python, this keeps master's arm at all 6 sites where an arm has a bag. It differs at 4 typescript sites where no arm has one (`object_assignment_pattern` twice, `arrow_function`, `arrow_function_parameter`): the kept arm's rule id changes. The branch's regen showed those ids move no generated file.
  - The label is chosen by a write-side helper in the DSL layer, beside `carriedLabel`. It takes the label naming the word if any duplicate holds it; otherwise the first labelled arm's, in grammar order; otherwise the kept arm's own. It moves the label, its owner, `default` and provenance, and nothing else. This is master's preference, moved out of link.
  - The kept arm can't simply keep its own label. When every duplicate is a relaxed helper, the kept arm is the first by position, and its label would win by position alone. A synthetic probe showed it: reversing a `for` helper and an `identifier` helper changed the survivor, while master kept `identifier` both ways.
  - `mergeAnnotations` can't choose either, because it carries every key, a dropped arm's sources included.
  - `relaxedWord` carries the alias's bag, a label on its content included, onto the reference it builds. Master erased it.

## 9. The moves, measured

Taken 2026-12-10 at master `70489f2d3`. A script walked each root function or getter with the TypeScript 6 API over `packages/codegen/src`, following every value reference transitively (subclass overrides included) and skipping type positions. A call through a stored callback or an interface-typed table is not followed. A property read on a union of classes follows every member's getter, so reach can be over-reported.

### 9a. Findings for review

1. **`configSlots` and `soleSlot` read a stamp written after compile.** `configSlots` filters on `slot.delimiterRole` when `delimiterOf` is set. Assembly stamps `delimiterOf` (`stampDelimiterTokens`); `delimiterRole` is written only by `stampDelimiterFacets`, which `collectSitePreferences` calls from `emit()`. Measured over the eight grammars, two kinds answer differently before and after: python `string_start` and rust `raw_string_literal_start` have no config slot before and `prefix` after. Spec §4 stamps these after `registerOptions` only. `deriveSurface` reaches `configSlots`, and §4 runs it as compile's last step. Today `surfaceCompilation` derives the surface before `emit()`, so the surface reads the earlier answer and the emitters the later one. Not checked: whether any output depends on the difference.
   - `stampDelimiterFacets` takes only the node map, so it could run in `compileGrammar`. Not tried; its `delimiter-*` failures would move with it.
2. **The factory map and `defaultDelimiter` read site preferences.** `buildFactoryMap` reads `resolvedSeparatorArm`, and `declaredDelimiterDefault` reads `resolvedDelimiterArm`. Both arms come from `collectSitePreferences`, which needs the renderer's rules and the options block. Neither computation can run in compile's last pass, and `shownAs`, which takes the factory map's `fieldAliasMap`, follows them.
3. **The stamps `collectSitePreferences` writes** are more than the two §4 names: `resolvedDelimiterArm`, `resolvedSeparatorArm`, `delimiterFacets`, `delimiterPreference`, `freeText`, a slot's `delimiterRole` and `contentLeaf`. `delimiterOf` is assembly's; the walk's reads of it are not reads of a late stamp.
4. **`innerGaps` and `innerSite` don't read `registeredOption`** on this master, and are methods taking a context, not getters. `templateLayout` and `ruleMetadata` are no longer members of the node classes.

### 9b. Imports

Counts are the functions each computation reaches in an emitter module outside `emitters/surface/`. The walk is transitive, so moving those functions pulls in no further emitter value. None is a member of a class, so none needs an emitter instance.

| computation | reached in emitter modules | option registration | `collectSitePreferences` stamp | renderer's tables |
|---|---|---|---|---|
| `layout` | none | no | no | no |
| factory map | `factory-map` 7, `shared` 12, `interior` 36, `render-options-rs` 2 | `registeredOption`, `optionDefaultArm`, `optionDefaultKind` | `resolvedSeparatorArm`, `delimiterRole` | no |
| `bareAccepts`, `textLeavesThrough` | `from` 5, `shared` 17, `kind-discriminant` 2 | `registeredOption` | `delimiterRole` | no |
| `shownAs` (its own reads) | `node-model` 1 | no | no | no |
| `interiorPart` | `interior` 15, `shared` 1 | no | no | no |
| `defaultDelimiter` | `factories` 1 | no | `resolvedDelimiterArm` | no |
| a slot's `chain` | none | `registeredOption` | no | no |
| `seat`, `elementSeats` | `shared` 46, `factories` 37, `interior` 13, `overlays/polymorphs` 5, `kind-discriminant` 3, `refine-emit` 3, `node-model` 1 | `registeredOption` | `delimiterRole`, `delimiterPreference` | no |
| `spelledTrivia` | none | no | no | no |
| `reservedWordsets` | none | no | no | no |
| `deriveSurface`, `exportedIrKeyOf` | `shared` 14, `kind-discriminant` 6 | `registeredOption` | `delimiterRole` | no |

Modules of `emitters/surface/`:

| module | emitter modules its functions reach | registration | stamp |
|---|---|---|---|
| `surface`, `ir-surface` | `shared`, `kind-discriminant` | `registeredOption` | `delimiterRole` |
| `sub-factories` | `shared`, `kind-discriminant` | `registeredOption` | `delimiterRole` |
| `diagnostics` | `built-from-text`, `kind-discriminant`, `interior`, `shared`, `factories` | `registeredOption` | `delimiterRole` |
| `wrapper-chain` | none | `registeredOption` | no |
| `spliced-envelopes`, `trivia` | none | no | no |

### 9c. Construction order

Getters of census §7c, by what they read outside their own node. `separatorRequired` and `writtenWordOf` are functions.

| member | other nodes | cycle guard | option registration | stamp |
|---|---|---|---|---|
| `configSlots`, `soleSlot` | a value's node, `storageNodeOf` | no | `registeredOption` | `delimiterRole` |
| `parameterless` (compound) | a value's node, `storageNodeOf` | `#computing` | no | no |
| `innerGaps`, `innerSite` | a value's node | no | no | no |
| `writtenWordOf` | `storageNodeOf` | no | no | no |
| `separatorRequired` | no | no | no | `resolvedSeparatorArm` |

Every other one reads only its own node, so its constructor can stamp it: `endTerminals`, `leadingTerminals`, `annotations`, `diagnosticRule`, `stampExpression`, `parameterless` (base, keyword, punctuation, list), `keywordConstructibleText`, a lexed pattern's `immediate`, a polymorph's `arms`, a leaf's `immediate` and `tokenized`, a pattern's `pattern` and `fixedLiteralText`, `text`, an enum's `literalMembers`, `immediate` and `values`, a supertype's `declared`, `subtypeParseNames` and `subtypeRestampPairs`, and a list's `separatorCandidateKindNames`, `nonEmpty`, `terminatedSeparator` and `separator`.

### 9d. Separators

`separatorRule !== undefined` equals `separatorCandidateKindNames.length > 0` for every list in csharp (10), go (13), java (4), python (23), rust (19) and typescript (8). regex and scm have no list.
