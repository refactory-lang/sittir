# `packages/model/src` — Glossary

The facts codegen shares with the runtime. `@sittir/common` forwards each one from the subpath the runtime and generated code import it from.

### `packages/model/src/arms.ts::armsDiffer`

Whether a choice's arms differ: some arm holds or needs a different set of keys than the first. It reads the arms as `[holds, needs]` pairs, as `armsRequireSlot` does, so the compiler's `stampArms` asks it over each arm's slot names and required names, to decide whether to stamp the choice, and codegen's `exclusiveArmsOf` asks it over each arm's keys other than flags and its needed keys, to decide whether a config can tell the arms apart. One rule then decides both.

### `packages/model/src/arms.ts::armsRequireSlot`

Whether a choice's arms require a slot: no node an arm admits with the slot filled is admitted by any arm once the slot is cleared. That holds unless some arm A holding the slot and some arm B, the same arm or another, have A's needs other than the slot within B's holds and B's needs within A's holds other than the slot; then A's node filled with both needs, cleared of the slot, is B's. A slot no arm holds is not required. It reads the arms as `[holds, needs]` pairs of any key, so codegen's `armRequiredSlot` asks it over the config keys `exclusiveArmsOf` reads, when it types a setter that takes no empty value, and a caller holding a structure row asks it over the row's `arms`. One rule then decides both.

### `packages/model/src/blank-arm.ts::BLANK_KIND_ID`

The id the blank arm stores and crosses as: 0, which no parser kind holds. The builder, the wrap, the options table and the native slot enum all use it, and the render core's `KindId::BLANK` is the same number.

### `packages/model/src/delimiter.ts::Delimiter`

The bitflag encoding of a separated list's optional flanks: the wire's `_delimiter` key and a list factory's `delimiter` option. `Leading` and `Trailing` are one bit each, `Both` is their union and `None` is zero. Mandatory flanks are template text and never encoded, so a list slot admits exactly the members for the flanks its grammar makes optional. The values are the same for every grammar, so this is the only declaration: generated code, the codegen render-options emitter and tools all import it from `@sittir/common/utils`. It is written as a `const` object with a type and a type-only namespace of the same name, so `Delimiter.None` works as a value and as a type without a TypeScript `enum`.

### `packages/model/src/error-kind.ts::ERROR_KIND_ID`

tree-sitter's builtin `ERROR` symbol: the kind of the node error recovery wraps unparsable source in. tree-sitter issues it, not a grammar, so every grammar's kind table carries it under this id and name.

### `packages/model/src/error-kind.ts::ERROR_KIND_NAME`

The name every grammar's kind table carries for `ERROR_KIND_ID`.

### `packages/model/src/render-body.ts::Body`

`text` is literal token text; adjacent texts merge in `concat`. `indent`
and `dedent` are a NEWLINE-carrying depth move — an INDENT/DEDENT rule, or
the fixed text of a hidden kind that is exactly the depth arms' stamped
identity (`isDepthText`) — printed as `w.indent()`/`w.dedent()` sink calls,
never as text; `printStatements`'s payload rule folds a following literal's
leading whitespace into the call. `tokenSeam` is the fixed text of a
hidden kind that is nothing but whitespace and not depth text (the newline
external): printed as `w.token_seam(...)`, which coalesces like a seam but
is never dropped, since it is a token the source holds. None of the three
merge with `text`, and all read as an expression at a seam.
`slot` references a slot by storage name. `space` is a statically resolved
spaced seam. `adjacent` prints as `w.adjacent()` before the next sink call,
which reads it as "no seam space here". `seam` names a token seam site
(`lparen_before`) whose whitespace is a node field resolved at render
time; it prints directly as `w.site(node.<field>.unwrap_or(0))` — no local
is bound for it — and, like `slot`, reads as an expression at a seam. `if`
tests its arms for presence in order and takes the literal `fallback` when
none holds.

### `packages/model/src/render-body.ts::SeamNode`

A token seam site in a body, named by its node field
(`lparen_before`); `seam()` builds one. It carries no text of its own:
`printStatements` prints it directly as `w.site(node.<field>.unwrap_or(0))`,
resolved from the node field at render time — no local is ever bound
for it.

### `packages/model/src/render-body.ts::WordSeamNode`

A seam whose payload is one space, written as a plain (non-token) seam: it
coalesces with its neighbours like a site's space arm and drops at the render's
edges, so a keyword that opens a standalone render gets no leading space.

### `packages/model/src/render-body.ts::IfArm::or`

Further slots whose presence also opens the arm, for a test on a choice of slots: the arm is taken when its `test` or any of these is present, printed as one `||` of `is_present()` calls. Absent unless set, and never set with `kinds`. An arm with `or` is not a bare slot gate, so the readers that fold or lift a single-slot gate (`isBareSlotGate`, `liftGates`, `selfGatedBody`, `selfGatedSlotUnits`) leave it as it is.

### `packages/model/src/render-body.ts::IfArm::requires`

The slots the arm's own form requires that the node holds only optionally, named where a choice's partition chain lowers it (`ChoicePartition`'s `required`, less the slots the node requires anyway). The arm writes them ungated, and the boundary walk takes them as present on the arm's path, so a coordinate at the node's edge reads the arm as the grammar derives it. Absent unless the chain names one; a built node that omits such a slot is malformed text and renders without it.

### `packages/model/src/render-body.ts::IfNode::fallbackRequires`

`IfArm::requires` for the arm a chain leaves as its fallback, which has no test of its own.

### `packages/model/src/render-body.ts::RepeatNode`

A render body node that writes `body` once for each occurrence the count slot `test` holds: a counted keyword with the seams around it (`gateOptionalSlotSeams` folds the slot's before and after seams into the body). The native render module prints it as a `for` loop over the slot's value. A boundary walk reads it as a gate on the slot, since zero occurrences write nothing.

### `packages/model/src/render-body.ts::IfArm::kinds`

When present, the arm also asks that the slot's value be one of these kinds (a supertype names its members): a literal that only some arms of a choice put beside the slot is printed under such a gate.

### `packages/model/src/render-body.ts::IfNode::padded`

The gate holds a padding seam beside its slot, so it also stays open for inner trivia at the slot's gap.

### `packages/model/src/conflict-resolutions.ts::PolicyStep`

Whether a derived conflict is one upstream declared: `upstream-declared` when the conflict's rules, each mapped to its upstream source and deduplicated, are exactly a set upstream listed in its own `conflicts`; otherwise `default`. Every conflict is resolved with AddConflict either way; the step is a record, not a choice between resolutions.

### `packages/model/src/conflict-resolutions.ts::ConflictResolutionRecord`

One entry of `resolutions.json` as the JSON reads: `DerivedResolution` with the resolution kind and the policy step widened to strings, the type a grammar's import infers. The diagnostics read these.

### `packages/model/src/conflict-resolutions.ts::DerivedResolution`

One entry of `resolutions.json` as the derivation writes it: the AddConflict set, the policy step, the conflict it resolved (symbol sequence, lookahead, and the rules of each interpretation), and `sourceChains`, for each rule of the set the chain from its name to its upstream source (`dsl/conflict-resolutions.ts::sourceChain`), so a reviewer can see why a set counted as declared upstream.

### `packages/model/src/conflict-resolutions.ts::ConflictResolutionsFile`

The shape of `.sittir/resolutions.json`: two `ResolutionSection`s. The top-level one holds the base sets, derived against the grammar without its bindings and named in base names. `bound` holds the sets only the bound grammar needs, derived against the bound grammar and named in bound names. One store keeps both, so a grammar imports one file and the driver writes through one writer.

### `packages/model/src/conflict-resolutions.ts::ResolutionSection`

One derived resolution list and its stamp. `grammarHash` is the hash of the evaluated grammar the list was derived for, as tree-sitter sees it and without its conflicts (`transpile/evaluate-for-derivation.ts::grammarHash`): the base grammar's for the base section, the bound grammar's for `bound`. It is the verified stamp: written only once the list has generated cleanly, so a section with a matching hash always held a list that built.

`withdrawn`, in a section above the first, lists the inherited sets that the section's own clean run reported unnecessary; the file holds them sorted (`transpile/conflict-resolutions-file.ts::sortedSection`). The key is absent when there are none (`resolutionSection`).

### `packages/model/src/node-model-members.ts::EnumMember`

One member of an enum kind as the assembled model stamps it: the member's kind, which a node of the enum is stored and read as, and the member's text.

### `packages/model/src/node-model-members.ts::ListDelimiter`

A list's delimiter: `mandatory`, `optional`, or `none`.

### `packages/model/src/node-model-members.ts::PolymorphVariantDescriptor`

```text
/**
 * (source-homonym resolution, decision 6 outcome revision — renamed, not
 * removed.) This field is the descriptor's OWN discriminated-union tag
 * (structurally identical in role to `rule.type`), not the authorship/
 * provenance homonym decision 6 targets: its two values name which of the
 * two shapes below is present. It drives live variant dispatch —
 * `packages/tools/src/validate/common.ts`'s `inferOverrideHelperVariant` /
 * `inferPolymorphVariant` (`switch (desc.definedBy)`) and
 * `read-render-parse.ts`'s `if (desc.definedBy !== 'override') continue` —
 * and the JSON serialized into node-model.json5 is this union's wire
 * format, so there is no compile-time narrowing once round-tripped.
 * Renamed from `source` → `definedBy` (decision 7 small cleanup b) so the
 * stem no longer collides with the provenance vocabulary.
 */
```

`'enrich'` when every arm of the descriptor's kind came from enrich's
automatic variant stamping, with no `variant()` override touching any of
them; `'override'` otherwise. `factory-map.ts`'s `collectVariantAdoptedBranches`
computes it by ANDing every one of the kind's `VariantChild.definedBy`
values.

```text
/**
 * Descriptor telling validators how to stamp `$variant` on a derived
 * polymorph config when the caller didn't supply it (read-derived
 * shapes, `.from()` Loose wrappers). Serialized into node-model.json5's
 * `polymorphVariants` section; consumed by `nodeToConfig` via
 * `validate/common.ts`.
 *
 * Lives in codegen — not `@sittir/types` — because the descriptor is
 * codegen/validator-internal. Consumers of `@sittir/types` should never
 * see it.
 */
```

### `packages/model/src/node-model-members.ts::DisplayUnionMember`

One storage under a display: the storage's name or literal text, and whether
it is a literal. Stamped by `collectDisplayUnions`, read by the minter, the
`display-union-mixed` guard and the serialized node model (`emitters/node-model.ts::buildNodeModel`).

### `packages/model/src/node-model-members.ts::DisplayUnions`

Display name → the storages tree-sitter shows under it (`DisplayUnionMember`),
carried from link through normalize to the node map.

### `packages/model/src/node-model-members.ts::FieldStorageKind`

How a slot's values are stored on the built node: `verbatim` (values as given), `boolean`/`count`/`bitflag` (keyword presence collapsed: whether the keyword is there, how many times it occurs, which of several occur), `kindEnum` (every value is a literal arm — the slot stores kind ids), and `mixedEnum` (literal arms store their kind ids beside whole-node arms). Classified once in `emitters/shared.ts::classifyFieldStorageInfo` and cached on the slot; every storage-aware emitter reads the cached classification.

### `packages/model/src/node-model-members.ts::UnresolvedRef`

```text
/**
 * Unresolved kind reference — used during derivation, before the
 * `resolveSlotRefs` pass replaces it with the actual AssembledNode.
 * Kept in the `NodeRef.node` union so diagnostic / serialization paths
 * can surface dangling references as typed values.
 */
```

```text
// ============================================================================
// 2. Slot model & derivation
// ============================================================================
```

### `packages/model/src/node-model-members.ts::ModelType`

```text
/** Every shape an assembled node can take: `'envelope'` (single-symbol
 *  passthrough body), `'branch'` (a seq/choice of members), `'polymorph'`
 *  (a choice of leaf-shaped members — a node holding one union slot),
 *  `'supertype'` (`AssembledSupertype`: a collection of subtypes with no
 *  slot; never a polymorph), `'enum'` (closed set of literals),
 *  `'token'` (a single fixed literal — `AssembledKeyword`/`AssembledPunctuation`
 *  share this discriminant, distinguished by their `word` getter), `'pattern'`
 *  (open regex/text-shaped leaf), `'list'` (a repeated element with genuine
 *  per-instance separator variability). A closed
 *  union so a switch over it can be exhaustive: a new shape then fails to
 *  compile at each site that has to say something about it, rather than
 *  falling into a `default` that quietly answers for it. See
 *  `compoundModelTypeFor`/`branchClassFor` for how a rule's shape maps to
 *  `'envelope'`/`'branch'`/`'polymorph'` and its constructing class. */
```

### `packages/model/src/node-model-members.ts::FullForm`

The literal delimiters a kind's text carries around its one text content: `open` and `close`, each a `FullFormAffix`. A builder that takes the content also takes the whole text (`fullForm`).

### `packages/model/src/node-model-members.ts::FullFormAffix`

One side of a full form: the `texts` it may be spelled with (one for a fixed delimiter, several for a spelling choice), and the `slot` (a field name) that records which was typed, when there is a choice.

### `packages/model/src/node-model-members.ts::DelimiterFacetRole`

The role a slot plays in a delimiter: `input`, `preferred`, `run`, `mirror`, or `content`.

### `packages/model/src/node-model-members.ts::DelimiterArm`

One text a delimiter accepts as an arm: its text and whether it is confined to one line.

### `packages/model/src/node-model-members.ts::DelimiterArm::singleLine`

Whether the arm's text is confined to one line.

### `packages/model/src/node-model-members.ts::DelimiterArm::text`

The arm's delimiter text.

### `packages/model/src/node-model-members.ts::DelimiterFacets`

The facets of one delimiter: its open and close text, the arms it accepts, and its optional run, close-lead and escape spellings. The delimiter facets stamp one on a compound.

### `packages/model/src/node-model-members.ts::DelimiterFacets::arms`

The arms the delimiter accepts (`DelimiterArm`).

### `packages/model/src/node-model-members.ts::DelimiterFacets::close`

The closing text of the delimiter.

### `packages/model/src/node-model-members.ts::DelimiterFacets::closeLead`

The text that leads into the close, read before the close token.

### `packages/model/src/node-model-members.ts::DelimiterFacets::escape`

The escape text that keeps a delimiter character inside a literal, when the delimiter has one.

### `packages/model/src/node-model-members.ts::DelimiterFacets::open`

The opening text of the delimiter.

### `packages/model/src/node-model-members.ts::DelimiterFacets::run`

The repeated-character text a delimiter run is made of, when the delimiter is a run.

### `packages/model/src/node-model-members.ts::Seat`

A seat of a node: a slot a sub-factory fills.

### `packages/model/src/node-model-members.ts::Seat::call`

The mount call the seat makes, when it has one.

### `packages/model/src/node-model-members.ts::Seat::nested`

The nested arms of the seat, from the seat's direct hosts.

### `packages/model/src/node-model-members.ts::Seat::always`

`true` on a flatten seat that always merges its group's members into the parent rather than nesting them under the key.

### `packages/model/src/node-model-members.ts::SlotChain`

How a hoisted slot's value is stored through its wrappers: the wrappers' storage keys and slot names in order, and `list` when the chain reads as a list.

### `packages/model/src/node-model-members.ts::ClassifiedFactoryShape`

The shape of a node's factory the compiler classifies it as: config, spread, text, constant, nullary, direct, elements or forwarded.

### `packages/model/src/node-model-members.ts::FactoryShape`

A node's factory shape, as the classifier decides it and the record writes it.

### `packages/model/src/node-model-members.ts::PolymorphVariantMap`

A polymorph's variants by kind, each described by `PolymorphVariantDescriptor`.

### `packages/model/src/node-model-members.ts::SpelledTriviaForm`

One trivia form a grammar spells: the kind it is, and the texts that open and close it.

### `packages/model/src/node-model-members.ts::SpelledTriviaTable`

The grammar's spelled trivia: its forms, or the reason it has none.

### `packages/model/src/node-model-members.ts::FlagTokens`

The tokens a node's flag slots hold: the anonymous texts and the named kinds whose presence sets a flag.

### `packages/model/src/node-model.ts::NodeReference`

A reference to another node. The written form replaces it with the node's kind name.

### `packages/model/src/node-model.ts::SlotReference`

A reference to a slot. The written form replaces it with the slot's name.

### `packages/model/src/node-model.ts::ValueReference`

A value that refers to a node. The written form replaces it with the node's kind name, or with the name an unresolved reference holds.

### `packages/model/src/node-model.ts::StorageKind`

A slot's storage. The written form replaces it with its kind.

### `packages/model/src/node-model.ts::DelimiterPreferenceShape`

A compound's delimiter preference: the slot that opens the delimited run, the token that spells it and the facet slot that holds the choice. The written form names the opening slot and the token, and writes the facet slot whole: the facet is no slot of the node, so its property name and option default are held there once.

### `packages/model/src/node-model.ts::Written`

A shape in its written form, the form the record holds. A reference to a node is its kind name, an unresolved reference is its name, a `Set` is an array, a `Map` whose values carry their key is an array of the written values, any other `Map` is an object, and a `RegExp` is its source. What has no order of its own is written sorted: a `Set` as an array sorted by its written values, a `Map` as an object with sorted keys (or, when its values carry their key, as an array sorted by key), and a collection of node references as sorted kind names. A member whose shape marks it optional is absent when its value is false, undefined or empty, and a flag that is present is `true`.

### `packages/model/src/node-model.ts::NodeMapShape`

What the node map holds that the record writes: its name, root, the polymorph variants, the field alias map, the display unions, the spelled trivia, the fixed name literals, the reserved word sets, the relaxed keywords by word, and its nodes. The compiler's `NodeMap` extends it.

### `packages/model/src/node-model.ts::ValueShape`

What a slot's value holds that the record writes: its multiplicity, the storage kind name when it differs from the parse kind's, the parse kind, a terminal's text and canonical spelling, whether it is read-only, its seat, whether it is the default, and the keywords it relaxes and the word sets it reserves. A node reference implements it.

### `packages/model/src/node-model.ts::SlotShape`

What a slot holds that the record writes: its name and property name, whether it is required, multiple or non-empty, its storage, registered fact, value source, blank arm and option default arm, its delimiter role, its values, its wrapper chain and its spellings. The slot class implements it.

### `packages/model/src/node-model.ts::NodeShape`

What every node holds that the record writes: its kind, model type, type name, `ir` key and exportedness, its builder paths, whether it is seated, a unit, a layout kind, anonymous or a leaf, where it was renamed or split from, the kinds folded into it, its kind id, the variant it belongs to, and its factory facts.

### `packages/model/src/node-model.ts::CompoundShape`

A compound node's shape: its slots, full form, interior part, delimiter owner, spelled fields, delimiter preference, template layout, flag tokens and slot defaults.

### `packages/model/src/node-model.ts::PatternShape`

A pattern leaf's shape: its pattern, its anchored leaf pattern and its fixed literal text.

### `packages/model/src/node-model.ts::KeywordShape`

A keyword leaf's shape: its text.

### `packages/model/src/node-model.ts::PunctuationShape`

A punctuation leaf's shape: its text and whether it is unbuildable.

### `packages/model/src/node-model.ts::EnumShape`

An enum leaf's shape: its members, each a kind and its text.

### `packages/model/src/node-model.ts::SupertypeShape`

A supertype's shape: its subtypes, node references only, in declaration order (the written form sorts them), and its default variant subtype.

### `packages/model/src/node-model.ts::ListShape`

A separated list's shape: its slots, whether it is non-empty, its leading and trailing delimiters, its default delimiter, its separator and the kind names of its separator candidates, its element kinds and seats, its template layout, flag tokens and slot defaults.

### `packages/model/src/node-model.ts::AliasShape`

An alias entry's shape: its identity facts and the kind of the node that stores it.

### `packages/model/src/node-model.ts::NodeEntryShape`

A node map entry: a node of any model type, or an alias.

### `packages/model/src/node-model.ts::NodeModelRecord`

The record `node-model.json5` holds: the node map's shape written out.

### `packages/model/src/node-model.ts::NodeModelNode`

One non-alias node of the record: the written form of its shape, told apart from the others by `modelType`.

### `packages/model/src/node-model.ts::NodeModelAlias`

An alias entry of the record: `AliasShape` written out.

### `packages/model/src/node-model.ts::NodeModelSlot`

A slot of the record: `SlotShape` written out.

### `packages/model/src/node-model.ts::NodeModelEntry`

An entry of the record's nodes: a node or an alias.

### `packages/model/src/node-model.ts::NodeModelValue`

A slot value of the record. It carries the tag `kind`, `node-ref` or `terminal`, which says which of the two written forms it is.

### `packages/model/src/node-model.ts::keysOf`

Builds a shape's key list from the keys it is given, and refuses at compile time a list that lacks a key of the shape or names one the shape lacks.

### `packages/model/src/node-model.ts::NODE_MAP_KEYS`

The keys of `NodeMapShape`.

### `packages/model/src/node-model.ts::SLOT_KEYS`

The keys of `SlotShape`.

### `packages/model/src/node-model.ts::NODE_KEYS`

The keys of `NodeShape`.

### `packages/model/src/node-model.ts::COMPOUND_KEYS`

The keys of `CompoundShape`.

### `packages/model/src/node-model.ts::PATTERN_KEYS`

The keys of `PatternShape`.

### `packages/model/src/node-model.ts::KEYWORD_KEYS`

The keys of `KeywordShape`.

### `packages/model/src/node-model.ts::PUNCTUATION_KEYS`

The keys of `PunctuationShape`.

### `packages/model/src/node-model.ts::ENUM_KEYS`

The keys of `EnumShape`.

### `packages/model/src/node-model.ts::SUPERTYPE_KEYS`

The keys of `SupertypeShape`.

### `packages/model/src/node-model.ts::LIST_KEYS`

The keys of `ListShape`.

### `packages/model/src/node-model.ts::ALIAS_KEYS`

The keys of `AliasShape`.

### `packages/model/src/node-model.ts::KeyList`

The keys a shape's written form holds: those every written entry carries (`required`) and those it carries only when the node holds the fact (`optional`). `keysOf` checks both lists against the shape at compile time, so a member added to a shape fails to compile until it is listed.

### `packages/model/src/node-model.ts::NodeRefValueShape`

The value shape of a slot value that refers to a node: the `ValueShape` members a node reference holds. Its written form is the `node-ref` arm of `NodeModelValue`.

### `packages/model/src/node-model.ts::TerminalValueShape`

The value shape of a slot value that is terminal text: the `ValueShape` members a terminal holds. Its written form is the `terminal` arm of `NodeModelValue`.

### `packages/model/src/node-model.ts::NODE_REF_VALUE_KEYS`

The key list of a node-reference value's written form.

### `packages/model/src/node-model.ts::TERMINAL_VALUE_KEYS`

The key list of a terminal value's written form.

### `packages/model/src/node-model-portable.ts::SlotSelector`

How a captured node finds its slot in a model node: by its field when it has one, otherwise by its named kind, otherwise (a wildcard or a grouping) by position: the first slot that holds nodes after the slot of the nearest node pattern before it in the same parent (`after`), or the first such slot when nothing precedes it. A token before it holds no slot and does not count, so `(unary_expression "-" (_) @argument)` names the operand and `(index_expression (_) @object (_) @index)` names both slots in order. `anchor` is the edge of its parent's named children the pattern pins the child to (`(block . (x))`, `(block (x) .)`, both for `(block . (x) .)`), and `adjacent` names the neighbours an anchor between siblings joins it to (`(a) . (b)`), each by the selector that finds its slot. Neither chooses the slot; `routes.ts::slotAnchor` reads them against the model as the step's narrowing to its slot's first, last or only node.

### `packages/model/src/node-model-portable.ts::Adjacent`

The siblings an anchor between them joins a child to: the one immediately before (`previous`) and after (`next`), each the selector that finds its slot, without anchors of its own.

### `packages/model/src/node-model-portable.ts::Pin`

A literal a claim fixes in a slot: a field literal, or a token the claim names that a slot's terminals hold. It is named by the slot's member, so a refinement and its build agree with the member a capture renamed.

### `packages/model/src/node-model-portable.ts::ContainerUnwrap`

How a container reads as its element: the element slot's kinds and terminals, and whether it holds many.

### `packages/model/src/node-model-portable.ts::SlotStep`

One step of a member's build path: a slot of an owning kind, narrowed to its first, last or only node when the step is anchored (`slotAnchor`).

### `packages/model/src/node-model-portable.ts::ModelSlot`

A slot as the bindings read it and the portable node model writes it: the record's slot members the bindings keep (name, property name, required, multiple, chain) and the facts only the bindings derive: its storage under the portable file's own name (`storage`, the record's `storageInfo`: the two files keep two names until a part may change `node-model-portable.json5`), its kinds and terminals, contextual keywords, fixed tokens, the registered and value-source flags, mounts, flattens and tuples.

### `packages/model/src/node-model-portable.ts::ModelSlot::mounts`

The mounts a slot carries, by name.

### `packages/model/src/node-model-portable.ts::ModelMount`

A mount a slot carries: the mount name, its call, and any nested calls.

### `packages/model/src/node-model-portable.ts::ModelMount::mount`

The mount name.

### `packages/model/src/node-model-portable.ts::ModelMount::call`

The portable call the mount makes.

### `packages/model/src/node-model-portable.ts::ModelMount::nested`

The nested calls of the mount, by name.

### `packages/model/src/node-model-portable.ts::ContainerUnwrap::slot`

The slot a container unwraps through.

### `packages/model/src/node-model-portable.ts::ContainerUnwrap::slots`

The container members the unwrap reads, one per capture, each with its name and slot.

### `packages/model/src/node-model-portable.ts::ContainerDataSlot`

A member of a container: its name, the model slot it reads, and whether it is a list.

### `packages/model/src/node-model-portable.ts::ContainerDataSlot::list`

Whether the member is a list.

### `packages/model/src/node-model-portable.ts::ContainerDataSlot::name`

The member's name.

### `packages/model/src/node-model-portable.ts::ContainerDataSlot::slot`

The model slot the member reads.

### `packages/model/src/node-model-portable.ts::ModelSlot::flattens`

The slot's flattened member names, when it flattens.

### `packages/model/src/node-model-portable.ts::ModelSlot::tuples`

The slot's tuple member names, when it has tuples.

### `packages/model/src/node-model-portable.ts::ModelSlot::contextualKeywords`

Per word kind the slot refers to, the keywords it relaxes that the grammar's global wordset does not reserve. `slotModelOf` takes both from the node model: the relaxed keywords on the slot's word references and the global wordset's words.

### `packages/model/src/effects.ts::LeadWithin`

A lead match's restriction: the field it restricts (`null` for an unfielded child) and the matches it admits there.

### `packages/model/src/effects.ts::LeadMatch`

One kind a lead admits: the kind, its restriction (`within`), when it narrows the kind, and the name of the variant the narrowing mints (`as`), when a claim names it.

### `packages/model/src/effects.ts::LeadMatch::as`

The name the matched kind is bound as.

### `packages/model/src/effects.ts::LeadMatch::kind`

The kind an admit matches.

### `packages/model/src/effects.ts::LeadMatch::within`

The narrowing of the admit's enclosing kind, if any.

### `packages/model/src/effects.ts::LeadWithin::admits`

The nested admits under the enclosing kind.

### `packages/model/src/effects.ts::LeadWithin::field`

The field the enclosing kind is matched under, or `null` for any field.

### `packages/model/src/node-model-portable.ts::NamespaceLevel`

The namespace counts at one depth: its paths, the kinds read at them, and the refinements among them.

### `packages/model/src/node-model-portable.ts::PortableNodeModel`

The type of `node-model-portable.json5`, declared once: the grammar's name, each kind's portable record (`kinds`) and the namespace levels (`namespaces`). `emitPortableNodeModel` builds its value with this type, and the files that read the JSON parse it as this type.

### `packages/model/src/node-model-portable.ts::PortableKind`

What the portable node model records of one kind: its vocabulary path, its read entries, the families it covers, its slot routes and its container.

### `packages/model/src/node-model-portable.ts::PortableRead`

One read entry as the portable node model writes it: the vocabulary path, whether the claim is top-level, the kinds it sits within, the pins, the read test as portable conditions and, for a template claim, the target, template and holes.

### `packages/model/src/node-model-portable.ts::PortableCovered`

One family a kind covers, as written: its path, the cases the family allows, the paths that refine it and, when the kind is also read through another family, the kinds it overlaps.

### `packages/model/src/node-model-portable.ts::PortableSlotRoute`

A slot route as the portable node model writes it, by route: `slot` (the slot's name and an except list), `kind`, `presence` (its token), `nested` (its parent and slot) or `delimiter`, each with its name and path, and a flag or spelled marker where the route has one.

### `packages/model/src/node-model.ts::DELIMITER_PREFERENCE_KEYS`

The key list of a delimiter preference's written form: the opening slot, the token and the facet slot.

### `packages/model/src/node-model.ts::VALUE_KEYS_COVER`

A compile-time proof that the two value variants' key lists together hold every member of `ValueShape`: a member added to the shape and listed in neither fails to compile here.

### `packages/model/src/portable-seats.ts::readsWhole`

Whether a route that reads only the kinds `reads` lists keeps a seat's values whole. It does at a seat inside a container whose outer container the route reads, or whose outer container's kind isn't stamped (a hidden kind, or a container passed `through`), since the read can't tell that container apart. The read keeps a walked item when the route reads its own kind or the kind seated in it, and at a container seat the walked item is the outer container. Both builds ask it. The interpreter admits a value whose kind such a seat holds, and the generated build leaves such a seat whole and narrows every other seat to the kinds the route reads. Python's `statement.if` reads only `elif_clause` on one route of `alternative`, so that route's `else_clause` seats narrow away and a block given there is refused. Typescript's `clause.import.names` reads `named_imports`, its specifiers seat's outer container, so that seat stays whole.

### `packages/model/src/portable-seats.ts::setsOn`

The flags a container sets on an element of `kind`: its `sets.flags`, unless its `sets.elements` names the kinds it sets them on and leaves `kind` out. The read lifts them onto the element it walks down to, and both builds place an element that states them in a seat whose containers set them: the interpreter through `seatSets`, the generated build through each seat's group of containers. The root takes its containers from `flagContainersOf`, which asks this same predicate.

### `packages/model/src/portable-seats.ts::flagContainersOf`

The containers that wrap a node of `kind` given on its own, so that it carries the flags its seats' containers set on it. For each seat that holds `kind`, the chain runs from the outermost container that sets a flag on `kind` (`setsOn`) inward, and each distinct chain is kept once. A chain whose outermost container is built only inside its holder is left out: one with no builder of its own, one mounted on the holder, or one flattened into it. A flag only such a chain sets is therefore refused at the root, never built as something other than a node. Both builds take their root choices from it, the interpreter's root seats (`portableBuilder`) and the generated build's root groups (`emitPortableModule`), so a structure whose flag the read lifted from a container builds back in that container whichever build runs it: rust's `a!();` reads `expression.call.macro` with `terminated` and builds back as the statement that holds the call. It and `setsOn` import nothing: each parameter is typed by the members the function reads, and the chains it returns are the caller's own containers. The pinned emitter types its table input from the checkout's build table while a model module it imports resolves `@sittir/types` to the pinned build, so a model function typed by `PortableContainer` would read the pin's older container there and hand the emitter containers of the wrong type.

### `packages/model/src/portable-seats.ts::holdsList`

Whether a route holds a whole list in one place: the route is repeated (`multiple`), or one of its seats holds many nodes (`many`). A route of a list slot that holds none builds the list's only item (`buildsOnlyItem`). It, `buildsOnlyItem` and `reachApart` import nothing, for the reason `flagContainersOf` gives, so the table emitter, the interpreter and the pinned generated build's emitter share one test.

### `packages/model/src/portable-seats.ts::buildsOnlyItem`

Whether a route builds a list slot's only item: the slot's declared arity is a list (`list`) and the route's form holds one node. A one-item list builds through the route its item's kind takes. Beside a route that holds the list, such a route seats only the kinds its bindings capture names (an `else` holding one `if`), and any other value builds through the list form. Where no route of the slot holds the list, a list of any other length has no form and is refused: rust's `else` holds one block or one `if`, and typescript's `catch` and a type parameter's bound are one node each. Where the slot is required and no container on the way to it may be left out, the list always holds its one item, so codegen stamps the route `nonEmpty` and the interpreter refuses `[]` by the slot's name, as it does for a list the grammar requires non-empty: typescript's `case x:` labels, go's type parameter bounds and java's method parameters. The interpreter's owner choice, the build table's undecided-owner check and its `nonEmpty` stamp, and the generated build's emitter all read it here.

### `packages/model/src/portable-seats.ts::reachApart`

Whether two routes reach different grammar slots: their steps part at some key, so neither runs through the other's slot. Two routes one of which runs through the other reach the same slot, one deeper, and the read keeps the deeper. The read joins a list slot's routes, and the build splits a list across them, only where they reach apart. The table emitter asks it too: a list slot whose two routes one owner builds together, reaching apart and seating a kind in common, is divided by the holder's count (`PortableSlotRoute::split`).

### `packages/model/src/portable-forms.ts::flagFormOf`

The flag that picks the form a route's steps build through, and the state the route needs it in. A flag's preset whose every step names a builder places that form, as rust's kind-tested `negative` places `impl_item_negative_clause` at an impl's `trait`. A route whose steps start at the same keys through the same builders needs the flag `set`; one whose steps reach those keys through another builder needs it unset, since one step holds one form. A preset with a step that names no builder places a keyword, not a form, and decides nothing. It imports nothing: each parameter is typed by the members it reads, so the interpreter and the table emitter pass their own steps. The interpreter's owner choice (`portableBuilder`) takes a route only where the structure's flags agree with it, and the table emitter does not report two owners as undecided when a flag tells them apart (`portable-owner-undecided`).

### `packages/model/src/wire.ts::SittirRuleFn`

```text
// LOOSE-INTERNAL / NARROW-PUBLIC split (Phase-4 resolution to the
// contravariance wall):
//
// `SittirRuleFn` is the INTERNAL rules-map element type. wire's own builder
// fns — `makeDeferredContentFn`, `buildPatchedParentFn`, `wiredPatchedParent`,
// `patternReplacingRuleFn`, and auto-groups' `makeStaticRuleFn` — return
// sittir's dual-runtime raw rule shapes (lowercase + sittir-only variants,
// heterogeneous literals, typed `unknown`/`RuntimeRule`), BROADER than
// tree-sitter's `RuleOrLiteral`, so the return MUST stay `unknown`.
//
// The PARAMS are `any`, NOT `unknown` — this is load-bearing. The PUBLIC
// authoring callbacks `WireConfig.rules` exposes are narrow
// (`($: GrammarSymbols<…>) => unknown`). A narrow `$: GrammarSymbols` fn is
// assignable to a loose `$: any` param (any is bivariant-compatible) but NOT
// to `$: unknown` (function params are contravariant — `unknown` demands the
// fn accept anything, which a `GrammarSymbols`-typed `$` does not). With
// `$: unknown` the narrow public fns wouldn't flow into
// `WireContext.rules: Record<string, SittirRuleFn>` without a cast; `$: any`
// lets them flow with zero cast. The internal machinery still consumes this
// loose type unchanged.
```

### `packages/model/src/transform.ts::ReplacingFn`

A replacing entry's function form, `($, member) => rule`: it receives the layer's `$` and the member at the path, so the replacement can keep the member.

### `packages/model/src/enrich-type.ts::RustSupertypes`

```text
/** tree-sitter-rust declared supertypes (from grammar.json `supertypes`). */
```

### `packages/model/src/enrich-type.ts::RewrapPrec`

```text
/** Wrap `Inner` back in the prec rule `P`'s shape (preserve value+type). */
```

### `packages/model/src/enrich-type.ts::OptionalInner`

```text
/** If `C` is `CHOICE(X, BLANK)`, yields `X`; else `never`. */
```

### `packages/model/src/enrich-type.ts::BaseFieldName`

```text
/** Base field name for a symbol name (supertype prefix stripped). */
```

### `packages/model/src/enrich-type.ts::Shape3Symbol`

```text
/** Shape 3: SEQ whose members are exactly one SYMBOL + anon (STRING/PATTERN). */
```

```text
// ---------------------------------------------------------------------------
// Per-member symbol target detection (mirrors detectSymbolTarget).
// Returns the wrapped symbol NAME (string) eligible for fielding, or never.
// Applies the `_`-prefix gate: `_`-names only via Shape 1 + supertype.
// ---------------------------------------------------------------------------
```

### `packages/model/src/enrich-type.ts::MemberWrapName`

```text
/**
 * The symbol NAME a member would wrap (eligibility), or `never`.
 * `_`-prefixed names: only Shape 1 + supertype (else never).
 */
```

```text
// Shape 1 (bare symbol): `_`-names only if supertype.
```

```text
// Shape 2 (optional symbol): `_`-names NEVER (gate).
```

```text
// Shape 3 (optional seq with lone symbol): `_`-names NEVER.
```

### `packages/model/src/enrich-type.ts::FieldNameFor`

```text
/** Field name to emit: base name if unique among siblings, else `string`. */
```

### `packages/model/src/enrich-type.ts::ReplaceOptionalMembers`

```text
/**
 * Rebuild a CHOICE(X,BLANK) members tuple with the non-BLANK member replaced
 * by NewX. Maps over a CLEAN tuple param `M` (not an intersection's indexed
 * access) so classic TS keeps tuple-ness — an intersection-sourced
 * `[K in keyof (C & ChoiceRule)['members']]` collapses to a numeric-keyed
 * object under tsserver/vue-tsc (the engine editors run) and breaks the
 * downstream constraints, cascading every EnrichRule<> result to `never`.
 */
```

### `packages/model/src/enrich-type.ts::WrapShape3Members`

```text
/** Rebuild a Shape-3 SEQ members tuple with its lone SYMBOL FIELD-wrapped. */
```

### `packages/model/src/enrich-type.ts::EnrichMember`

```text
/**
 * Rewrite a single seq member, inserting a FIELD if it is a wrap target.
 * `AllMembers` is the sibling tuple (for the uniqueness/name decision).
 */
```

```text
/* never-guard FIRST: a non-wrap member yields `WName = never`, and a
		     bare `WName extends string` DISTRIBUTES over never -> never (the
		     `: N` fallback is unreachable), collapsing every non-wrapped member.
		     `[never] extends [string]` is `true`, so the never test must precede. */
```

```text
// not a wrap target -> unchanged
```

```text
// Shape 1
```

```text
// Shape 3
```

### `packages/model/src/enrich-type.ts::EnrichSeqMembers`

```text
/** Map every member of a top-level seq through EnrichMember. */
```

### `packages/model/src/grammar-json.ts::SymbolRule`

```text
/** SYMBOL leaf — structurally mirrors tree-sitter's ambient `SymbolRule<Name>`
 *  (`{ type: 'SYMBOL'; name: Name }`). Defined as sittir's OWN interface,
 *  not an alias of the ambient type: this module renames its authoring
 *  shapes to the `<X>Rule` form (decision 5), so a local `SymbolRule` alias
 *  would shadow — and self-reference — the ambient `SymbolRule` it used to
 *  point to. Kept byte-identical in shape; only the definition strategy
 *  changed. */
```

### `packages/model/src/grammar-json.ts::GrammarRule`

```text
/** Union of every compiled-grammar.json rule shape (loose any-rule alias). */
```

### `packages/model/src/grammar-json.ts::EofRule`

The `EOF` node tree-sitter's grammar.json holds for `eof()`.

### `packages/model/src/grammar-json.ts::GrammarJson`

```text
/** Top-level compiled grammar.json shape (the subset we type off). */
```

### `packages/model/src/grammar-json.ts::supertypes`

```text
/** Compiled supertype-name array, under the key grammar.json and
	 *  tree-sitter's normalized grammar both use. */
```

### `packages/model/src/grammar-json.ts::PrecRuleUnion`

```text
/** PREC wrappers are transparent to path addressing (skip a segment). */
```

### `packages/model/src/grammar-json.ts::SingleContentWrapper`

```text
/** Single-content wrappers that CONSUME a path segment (index 0 / -1). */
```

### `packages/model/src/enrich-type.ts::module`

```text
/**
 * enrich-type.ts — type-level mirror of `dsl/enrich.ts`'s STRUCTURAL field
 * insertion, for one rule body.
 *
 * WHY this is the linchpin: enrich is NOT path-transparent — it INSERTS
 * `FIELD(...)` rules into the rule tree. A transform path that crosses a
 * wrapped position gains a level. So `Enrich<>` must reproduce enrich's
 * insertion sites exactly, or every typed path is confidently wrong.
 *
 * EMPIRICAL CONTRACT (verified against runtime `enrich()` on all 182
 * tree-sitter-rust rules — see enrich-fidelity.test.ts):
 *
 *  - Structure is FULLY LOCALLY DECIDABLE on rust: there are ZERO
 *    structural skips. Every top-level seq member matching Shape 1/2/3
 *    (after the `_`-prefix + supertype gate) becomes a FIELD at the SAME
 *    index. No nested-repeat disqualification or claimed-name collision
 *    causes a structural divergence on rust. So `Enrich<>` needs NO
 *    cross-tuple counting for the STRUCTURE — only local shape checks.
 *
 *  - Insertion sites are SHALLOW: only direct top-level seq members (after
 *    peeling PREC), plus one `REPEAT(seq(...))` / `REPEAT1(seq(...))`
 *    level. enrich does NOT wrap symbols buried deeper in nested
 *    choices/seqs. Below an insertion site the structure equals raw.
 *
 *  - The three shapes (mirroring `detectSymbolTarget`):
 *      Shape 1: bare `SYMBOL`                          -> FIELD wraps it
 *      Shape 2: `CHOICE(SYMBOL, BLANK)` (= optional)   -> FIELD wraps inner SYMBOL
 *      Shape 3: `CHOICE(SEQ(SYMBOL, anon...), BLANK)`  -> FIELD wraps the SYMBOL in the seq
 *    (compiled grammar.json has NO OPTIONAL rule; optionals are
 *    CHOICE(_, BLANK).)
 *
 *  - The `_`-prefix gate (mirroring applySymbolToField): a symbol whose
 *    name starts with `_` only wraps when it is Shape 1 AND its name is a
 *    declared supertype; then the field name is the name with `_` stripped.
 *    `_`-prefixed Shape 2/3 are LEFT UNWRAPPED (e.g. break_expression's
 *    `optional($._expression)` stays raw; reference_type's
 *    `optional($.lifetime)` wraps because `lifetime` is non-`_`).
 *
 *  - The optional-keyword pass does NOT fire on compiled
 *    grammar.json: `walkOptionalKeyword` matches CHOICE before peeling, so
 *    a compiled `CHOICE(STRING,BLANK)` is never seen as an optional. (The
 *    keyword-named fields in the generated grammar are AUTHOR overrides, not
 *    enrich output.) So `Enrich<>` does NOT model it. NOTE: this is
 *    input-form-dependent — sittir's `{type:'OPTIONAL'}` form WOULD fire
 *    pass 3; correct here only because we type off compiled grammar.json.
 *
 * SOUNDNESS: field NAMES for numbered duplicates (e.g. index_expression's
 * `expression1`/`expression2`) need cross-tuple counting. Per the soundness
 * rule (degrade NAME, never STRUCTURE), when a wrapped symbol's name is not
 * provably unique among its siblings we widen the inserted FIELD's `name`
 * to `string` rather than guess. The FIELD still lands at the right index,
 * so PATHS stay correct; only the displayed name degrades. (On rust this
 * affects only `type_item` and `index_expression`.)
 */
```

### `packages/model/src/enrich-type.ts::IsPrec`

```text
// ---------------------------------------------------------------------------
// PREC transparency — peel/rebuild a single layer at a time.
// ---------------------------------------------------------------------------
```

### `packages/model/src/enrich-type.ts::IsBlank`

```text
// ---------------------------------------------------------------------------
// optional detection: CHOICE(X, BLANK) (order-insensitive, exactly 2 members)
// ---------------------------------------------------------------------------
```

### `packages/model/src/enrich-type.ts::StripUnderscore`

```text
// ---------------------------------------------------------------------------
// Field-name decision for a wrapped symbol.
// ---------------------------------------------------------------------------
```

```text
/* Soundness: numbered-duplicate names need cross-tuple counting, which we do
   NOT attempt structurally. The base name is the symbol name (supertype:
   strip leading `_`). When the same base name occurs more than once among the
   seq's wrap-eligible members, the runtime numbers them — so we widen to
   `string` (degrade NAME, keep STRUCTURE). Uniqueness is decided by
   CountBaseName over the members tuple. */
```

### `packages/model/src/enrich-type.ts::ExtractLoneSymbol`

```text
// >1 SYMBOL -> too complex
```

```text
// non-anon, non-symbol -> too complex
```

### `packages/model/src/enrich-type.ts::CountBase`

```text
// Count how many members share a given base field name (for uniqueness).
```

### `packages/model/src/enrich-type.ts::WrapShape1`

```text
// ---------------------------------------------------------------------------
// Member rewrite: insert FIELD at the wrap site, preserving structure.
// ---------------------------------------------------------------------------
```

### `packages/model/src/enrich-type.ts::EnrichMember.type`

```text
// Shape 2
```

### `packages/model/src/enrich-type.ts::EnrichRepeatContent`

```text
// ---------------------------------------------------------------------------
// Repeat(seq(...)) one-level descent (mirrors promoteInsideRepeatMembers /
// tryPromoteInRepeatSeq). We field-promote bare symbols inside a
// REPEAT/REPEAT1 whose content is a SEQ, at one level only.
// ---------------------------------------------------------------------------
```

### `packages/model/src/enrich-type.ts::EnrichRule`

```text
// ---------------------------------------------------------------------------
// Top-level entry: Enrich one rule body.
//   - PREC: peel transparently, enrich inner, rewrap.
//   - SEQ:  enrich each member.
//   - REPEAT/REPEAT1 of SEQ: enrich the inner seq members.
//   - anything else (bare CHOICE of symbols, single SYMBOL, token, etc.):
//     unchanged (enrich only wraps within a top-level SEQ context).
// ---------------------------------------------------------------------------
```

### `packages/model/src/enrich-type.ts::EnrichRule::members`

The enriched members of a `SEQ` arm. Each member is enriched against its own sequence.

### `packages/model/src/enrich-type.ts::EnrichRule::type`

The discriminant of the enriched rule: `SEQ`, `REPEAT` or `REPEAT1` for the three rule arms. Any other rule keeps its own type.

### `packages/model/src/enrich-type.ts::EnrichRule::content`

The enriched content of a `REPEAT` or `REPEAT1` arm. A repeat of a sequence has its members enriched in turn.

### `packages/model/src/grammar-json.ts::SeqRule`

```text
/**
 * grammar-json.ts — tuple-precise REFINEMENT of tree-sitter's ambient `Rule`
 * vocabulary (from `tree-sitter-cli/dsl.d.ts`, in tsconfig `types`).
 *
 * tree-sitter's `Rule` is shapeless for our purpose: `SeqRule = { type:'SEQ';
 * members: Rule[] }` collapses every member to the `Rule` union, so there is
 * no positional information for path addressing. We ADD the recursion by
 * PARAMETERIZING each rule over its content:
 *
 *   SeqRule<M>       ChoiceRule<M>      — M extends readonly GrammarRule[] (tuple-precise)
 *   FieldRule<N,C>   RepeatRule<C> …    — C extends GrammarRule (single content slot)
 *   SymbolRule<N>    mirrors tree-sitter's ambient SymbolRule<N> shape (a leaf)
 *   StringRule<V>  PatternRule<V>  BlankRule — leaves
 *
 * SINGLE VOCABULARY: these are tree-sitter's discriminants, refined. Leaves
 * mirror tree-sitter's shapes structurally (`SymbolRule<N>`). The `as const`
 * grammar.json emit instantiates these with concrete READONLY tuples; the
 * deriver / Enrich<> / path types operate on that form.
 *
 * READONLY, by necessity (documented deviation from "rule MUST extend Rule"):
 * `as const` produces readonly tuples, and positional path indexing
 * (`members[0]`) + `EnrichRule<>`'s `N extends SeqRule<…>` matching both REQUIRE
 * readonly. But a readonly-membered container is NOT assignable to
 * tree-sitter's mutable `Rule` (`{ members: Rule[] }`) — empirically proven.
 * The two requirements (readonly-for-paths vs rule⊑Rule) are mutually
 * exclusive under one variance. Resolution:
 *   - bound containers over `readonly GrammarRule[]` (our union), NOT
 *     `readonly Rule[]` (which would demand GrammarRule ⊑ Rule → false).
 *   - the `$` proxy returns `SymbolRule<R>` (a leaf, IS RuleOrLiteral) so
 *     `$.r` still composes in seq()/choice(); it does NOT return the
 *     readonly recursive shape (which wouldn't compose, and isn't what
 *     tree-sitter returns at runtime anyway).
 *   - the ladder to tree-sitter's normalized grammar (`GrammarSchema<string>
 *     ['grammar']`) is proven via a `MutableDeep<>` bridge (below), not by
 *     making rules literally ⊑ Rule.
 *
 * NOTE: compiled grammar.json has NO `OPTIONAL` rule — tree-sitter lowers
 * `optional(x)` to `CHOICE(x, BLANK)`. The Enrich<> + path machinery match
 * on `CHOICE(_, BLANK)`, never a phantom OPTIONAL.
 *
 * `supertypes` is the compiled `string[]`, the same key and type as the
 * normalized grammar's. Nothing depends on the typed field (the runtime
 * cross-check reads the raw `require`; the type-level supertype set is the
 * hardcoded `RustSupertypes`).
 */
```
