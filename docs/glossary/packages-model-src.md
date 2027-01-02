# `packages/model/src` — Glossary

The facts codegen shares with the runtime. `@semmetree/common` forwards each one from the subpath the runtime and generated code import it from.

### `packages/model/src/arms.ts::armsDiffer`

Whether a choice's arms differ: some arm holds or needs a different set of keys than the first. It reads the arms as `[holds, needs]` pairs, as `armsRequireSlot` does, so the compiler's `stampArms` asks it over each arm's slot names and required names, to decide whether to stamp the choice, and codegen's `exclusiveArmsOf` asks it over each arm's keys other than flags and its needed keys, to decide whether a config can tell the arms apart. One rule then decides both.

### `packages/model/src/arms.ts::armsRequireSlot`

Whether a choice's arms require a slot: no node an arm admits with the slot filled is admitted by any arm once the slot is cleared. That holds unless some arm A holding the slot and some arm B, the same arm or another, have A's needs other than the slot within B's holds and B's needs within A's holds other than the slot; then A's node filled with both needs, cleared of the slot, is B's. A slot no arm holds is not required. It reads the arms as `[holds, needs]` pairs of any key, so codegen's `armRequiredSlot` asks it over the config keys `exclusiveArmsOf` reads, when it types a setter that takes no empty value, and a caller holding a structure row asks it over the row's `arms`. One rule then decides both.

### `packages/model/src/arms.ts::armAdmits`

Whether an arm admits a node that fills exactly the slots in `filled`: the slots the arm needs are all among them, and the arm holds each of them. The run-time arm check asks it (`armMisfit`).

### `packages/model/src/arms.ts::armsAfter`

The slots a node fills once a setter has set one of them. Emptying a slot takes that slot away. Filling one keeps, of the others, only those some arm holding the slot also holds, so setting a slot of another arm gives that arm. Codegen's `armCrossingClears` reads it for the slots a setter clears.

### `packages/model/src/blank-arm.ts::BLANK_KIND_ID`

The id the blank arm stores and crosses as: 0, which no parser kind holds. The builder, the wrap, the options table and the native slot enum all use it, and the render core's `KindId::BLANK` is the same number.

### `packages/model/src/delimiter.ts::Delimiter`

The bitflag encoding of a separated list's optional flanks: the wire's `_delimiter` key and a list factory's `delimiter` option. `Leading` and `Trailing` are one bit each, `Both` is their union and `None` is zero. Mandatory flanks are template text and never encoded, so a list slot admits exactly the members for the flanks its grammar makes optional. The values are the same for every grammar, so this is the only declaration: generated code, the codegen render-options emitter and tools all import it from `@semmetree/common/utils`. It is written as a `const` object with a type and a type-only namespace of the same name, so `Delimiter.None` works as a value and as a type without a TypeScript `enum`.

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

The shape of `.smtree/resolutions.json`: two `ResolutionSection`s. The top-level one holds the base sets, derived against the grammar without its bindings and named in base names. `bound` holds the sets only the bound grammar needs, derived against the bound grammar and named in bound names. One store keeps both, so a grammar imports one file and the driver writes through one writer.

### `packages/model/src/conflict-resolutions.ts::ResolutionSection`

One derived resolution list and its stamp. `grammarHash` is the hash of the evaluated grammar the list was derived for, as tree-sitter sees it and without its conflicts (`transpile/evaluate-for-derivation.ts::grammarHash`): the base grammar's for the base section, the bound grammar's for `bound`. It is the verified stamp: written only once the list has generated cleanly, so a section with a matching hash always held a list that built.

`withdrawn`, in a section above the first, lists the inherited sets that the section's own clean run reported unnecessary; the file holds them sorted (`transpile/conflict-resolutions-file.ts::sortedSection`). The key is absent when there are none (`resolutionSection`).

### `packages/model/src/node-model-members.ts::EnumMember`

One member of an enum kind as the assembled model stamps it: the member's kind, which a node of the enum is stored and read as, and the member's text.

### `packages/model/src/node-model-members.ts::ListDelimiter`

A list's delimiter: `mandatory`, `optional`, or `none`.

### `packages/model/src/node-model-members.ts::PolymorphVariantDescriptor`

`definedBy` is `'enrich'` when every arm of the descriptor's kind came from enrich's
automatic variant stamping, with no `variant()` override touching any of
them; `'override'` otherwise. `factory-map.ts`'s `collectVariantAdoptedBranches`
computes it by ANDing every one of the kind's `VariantChild.definedBy`
values.

`childKind` maps each child kind to the variant it stands for. The node map holds one descriptor per kind with variants (`polymorphVariants`), and `node-model.json5` carries the same map, where the validators read which child kinds a kind adopts (`read-render-parse.ts::loadVariantChildKindsByOwner` and `loadVariantAdoptedKinds`, `template-coverage.ts::computeChildDelegatedFields`).

### `packages/model/src/node-model-members.ts::DisplayUnionMember`

One storage under a display: the storage's name or literal text, and whether
it is a literal. Stamped by `collectDisplayUnions`, read by the minter, the
`display-union-mixed` guard and the serialized node model (`emitters/node-model.ts::buildNodeModel`).

### `packages/model/src/node-model-members.ts::DisplayUnions`

Display name → the storages tree-sitter shows under it (`DisplayUnionMember`),
carried from link through normalize to the node map.

### `packages/model/src/node-model-members.ts::FieldStorageKind`

How a slot's values are stored on the built node: `verbatim` (values as given), `boolean`/`count` (keyword presence collapsed: whether the keyword is there, how many times it occurs), `kindEnum` (every value is a literal arm — the slot stores kind ids), and `mixedEnum` (literal arms store their kind ids beside whole-node arms). Classified once in `emitters/shared.ts::classifyFieldStorageInfo` and cached on the slot; every storage-aware emitter reads the cached classification.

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

One side of a full form: the `texts` it may be spelled with (one for a fixed delimiter, several for a spelling choice), the `slot` (a field name) that records which was typed, when there is a choice, and `followedBy`, the pattern source of what has to come behind an opening for it to count (`StringRule`).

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

The repeated-character text a delimiter run is made of, when the delimiter is a run counted from the content. Absent for a run around content whose text can't hold the closer (`compiler/model/delimited.ts::textCanClose`): that one is written at its shortest.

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

What a slot holds that the record writes: its name and property name, whether it is required, multiple or non-empty, the fewest items it takes, its storage, registered fact, value source, blank arm and option default arm, its delimiter role, its values, its wrapper chain, its spellings, and the kinds that refuse a bare node (`refusesBare`). The slot class implements it. The class always gives `minimum`; the record writes it only where it is two, since `multiple` and `nonEmpty` tell none from one.

### `packages/model/src/node-model.ts::NodeShape`

What every node holds that the record writes: its kind, model type, type name, `ir` key and exportedness, its builder paths, whether it is seated, a unit, a layout kind, anonymous or a leaf, hidden, where it was renamed or split from and whether it is a clone, the kinds folded into it, its kind id, the variant it belongs to, and its factory facts.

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

A separated list's shape: its slots, whether it is non-empty, its leading and trailing delimiters, its default delimiter, whether one element alone still takes the trailing separator and the kinds whose lone element does not, its separator and the kind names of its separator candidates, its element kinds and seats, its template layout, flag tokens and slot defaults.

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

One step of a member's build path: a slot of an owning kind, narrowed to its first, last or only value, a node or a unit, or to every one after the first (`rest`), when the step is anchored (`slotAnchor`).

### `packages/model/src/node-model-portable.ts::ModelSlot`

A slot as the bindings read it and the portable node model writes it: the record's slot members the bindings keep (name, property name, required, multiple, minimum, chain) and the facts only the bindings derive: its storage under the portable file's own name (`storage`, the record's `storageInfo`: the two files keep two names until a part may change `node-model-portable.json5`), its kinds and terminals, contextual keywords, fixed tokens, the registered and value-source flags, mounts, flattens and tuples.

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

A slot route as the portable node model writes it, by route: `slot` (the slot's name and an except list), `kind`, `presence` (its token), `nested` (its parent and slot) or `delimiter` (its delimiter, and the step to its items with the kinds whose lone element writes no separator, where one element alone still writes it), each with its name and path, and a flag or spelled marker where the route has one.

### `packages/model/src/node-model.ts::DELIMITER_PREFERENCE_KEYS`

The key list of a delimiter preference's written form: the opening slot, the token and the facet slot.

### `packages/model/src/node-model.ts::VALUE_KEYS_COVER`

A compile-time proof that the two value variants' key lists together hold every member of `ValueShape`: a member added to the shape and listed in neither fails to compile here.

### `packages/model/src/kind-modifiers.ts::KindModifiers`

A kind's modifiers: the values its paths keep, by fact and then by name; the paths, each with the values it holds (`cases`); the wider values that no path has on its own and a narrower one needs (`unbuilt`, java's `protected` above `protected.internal`); and the names any path lists in `$modifiers` (`listed`).

### `packages/model/src/kind-modifiers.ts::PathValue`

A value a path keeps: its segment, its fact, and the wider value of that fact it stands beneath, as `restricted` beneath `public`.

### `packages/model/src/kind-modifiers.ts::PathCase`

One path of a kind with the values it holds, as their places in the kind's list, in the path's order. They are places and not the values themselves, because the pinned emitter gets them as JSON. `unlisted` names what the kind lists on other paths and not on this one, such as `static` on typescript's `property.definite`.

### `packages/model/src/kind-modifiers.ts::needsSteps`

Whether a kind's modifiers need steps of their own: it lists names, or its paths keep values of two facts. A kind with one fact alone (an enum's access level) has a single order, which its paths already give.

### `packages/model/src/kind-modifiers.ts::Leads`

For each path of a kind, the values that can be added to it, each with the path that then holds them all.

### `packages/model/src/kind-modifiers.ts::leadsOf`

Where each value leads from each path of a kind: to the path that holds one value more. Two values of one fact stand in no path together, so after a first access level no second one leads anywhere. The builders' types and the guards' are both written from it. The builders offer fewer paths (`isOffered`), since a language may read a path that it can't build.

### `packages/model/src/kind-modifiers.ts::keptValuesOf`

A kind's values as its guard's steps need them (`guardSteps`), one entry per fact: each value that stands directly beneath the kind, with the names of its narrower ones.

### `packages/model/src/kind-modifiers.ts::KeptValues`

One entry per fact of a kind: its values, each with its narrower ones.

### `packages/model/src/portable-seats.ts::readsWhole`

Whether a route that reads only the kinds `reads` lists keeps a seat's values whole. It does at a seat inside a container whose outer container the route reads, or whose outer container's kind isn't stamped (a hidden kind, or a container passed `through`), since the read can't tell that container apart. The read keeps a walked item when the route reads its own kind or the kind seated in it, and at a container seat the walked item is the outer container. The build's emitter asks it: it leaves such a seat whole and narrows every other seat to the kinds the route reads. Python's `statement.if` reads only `elif_clause` on one route of `alternative`, so that route's `else_clause` seats narrow away and a block given there is refused. Typescript's `clause.import.names` reads `named_imports`, its specifiers seat's outer container, so that seat stays whole.

### `packages/model/src/portable-seats.ts::wrapperSeats`

The seats a built wrapper takes. A seat is a wrapper's when its innermost container holds slots of its own (python's decorated definition, typescript's labeled statement, rust's attributed items) or sets a modifier on a kind the seat holds (typescript's ambient declaration, rust's inner attribute), under the same condition by which `modifierSeatsOf` builds that container at the root. Its chain is the seat's without that container, and its kind is the seat's holder (`at[0]`). Where one builder makes the container inside another node (`through`), the kind is that node's, the container's `holder`: rust's `a!();` built alone is the `expression_statement`, not the terminated form it holds. A list seat (`many`) is no wrapper. The build reads these only where it places a node already built, so a portable structure never reaches them.

### `packages/model/src/portable-seats.ts::kindsWithWrappers`

A set of kinds an arm test admits, with the wrappers of any of them: a built wrapper counts as what it wraps when a path picks its arm by the kinds in a slot.

### `packages/model/src/portable-seats.ts::seatsOfBuilt`

A slot's seats with its wrapper seats after them, for matching a built node: a kind the slot seats itself is taken where it sits, before any wrapper seat.

### `packages/model/src/portable-seats.ts::setsOn`

The modifiers a container sets on an element of `kind`: its `sets.modifiers`, unless its `sets.elements` names the kinds it sets them on and leaves `kind` out. The read lifts them onto the element it walks down to, and the build places an element that states them in a seat whose containers set them, through each seat's group of containers. The root takes its seats from `modifierSeatsOf`, which asks this same predicate.

### `packages/model/src/portable-seats.ts::modifierSeatsOf`

The seats that wrap a node of `kind` given on its own, so that it carries the modifiers its seats' containers set on it. For each seat that holds `kind`, the chain of containers runs from the outermost one that sets a modifier on `kind` (`setsOn`) inward, and each distinct chain (`containersKey`) is kept once, in the seat it was found in, narrowed to `kind`. The seat's own place (`at`) is kept because an arm may build its container itself (`mountHolderOf`). A chain whose outermost container is built only inside its holder is left out: one with no builder of its own, one mounted on the holder, or one flattened into it. A modifier only such a chain sets is therefore refused at the root, never built as something other than a node. The build takes its root placings from it (`emitPortableModule`), so a structure whose modifier the read lifted from a container builds back in that container: rust's `a!();` reads `expression.call.macro` with `terminated` and builds back as the statement that holds the call. It and `setsOn` import nothing: each parameter is typed by the members the function reads, and the seats it returns are the caller's own. The pinned emitter types its table input from the checkout's build table while a model module it imports resolves `@semmetree/types` to the pinned build, so a model function typed by `PortableSeat` would read the pin's older seat there and hand the emitter seats of the wrong type.

### `packages/model/src/portable-seats.ts::mountHolderOf`

Whether an arm that builds its holder through a mount (`PortableBuildArm::mounted`) builds what a seat puts around it. `'built'`: the seat's innermost container is that holder, so the arm's value is already wrapped in it and the container is left out. `'host'`: the seat is the holder's own slot, and the holder is being built around it. `undefined`: the arm has no mount, or the seat lies elsewhere. Typescript's `declare global {}` is the case with a modifier: its arm builds the ambient declaration, and that same declaration is the container that sets `ambient`. So the arm is built once with `ambient` stated, and the build refuses it without, naming the modifier. The build's emitter asks it for list seats and for a structure built on its own.

### `packages/model/src/portable-seats.ts::containersKey`

A chain of containers as one key, for telling two chains apart by what a build writes. A container's `kind` is left out: it says which kind the read passes through there, and two chains that differ only in it build the same node.

### `packages/model/src/portable-seats.ts::holdsList`

Whether a route holds a whole list in one place: the route is repeated (`multiple`), or one of its seats holds many nodes (`many`). A route of a list slot that holds none builds the list's only item (`buildsOnlyItem`). It, `buildsOnlyItem` and `reachApart` import nothing, for the reason `modifierSeatsOf` gives, so the table emitter and the pinned build emitter share one test.

### `packages/model/src/portable-seats.ts::buildsOnlyItem`

Whether a route builds a list slot's only item: the slot's declared arity is a list (`list`) and the route's form holds one node. A one-item list builds through the route its item's kind takes. Beside a route that holds the list, such a route seats only the kinds its bindings capture names (an `else` holding one `if`), and any other value builds through the list form. Where no route of the slot holds the list, a list of any other length has no form and is refused: rust's `else` holds one block or one `if`, and typescript's `catch` and a type parameter's bound are one node each. Where the slot is required and no container on the way to it may be left out, the list always holds its one item, so codegen stamps the route with a `minimum` of one and the build refuses `[]` by the slot's name, as it does for a list the grammar requires non-empty: typescript's `case x:` labels, go's type parameter bounds and java's method parameters. The build table's undecided-owner check and its `minimum` stamp, and the build's emitter, all read it here.

### `packages/model/src/portable-seats.ts::reachApart`

Whether two routes reach different grammar slots: their steps part at some key, so neither runs through the other's slot. Two routes one of which runs through the other reach the same slot, one deeper, and the read keeps the deeper. The read joins a list slot's routes, and the build splits a list across them, only where they reach apart. The table emitter asks it too: a list slot whose two routes one owner builds together, reaching apart and seating a kind in common, is divided by the holder's count (`PortableSlotRoute::split`).

### `packages/model/src/portable-unread.ts::SlotCondition`

One condition of a claim's test on the claimed node itself: a plan over the nodes its steps reach.

### `packages/model/src/portable-unread.ts::SlotClaim`

A readable claim of a kind: the path it names, the conditions that must all hold, and the indices of the kind's other claims that refine it, any of which reads the node in its place when it holds.

### `packages/model/src/portable-unread.ts::slotClaimsOf`

A kind's claims from its readable entries (`facts.ts::readableEntries`), with each entry's refinements stamped as indices. The generated reader's input and the read types take theirs from here.

### `packages/model/src/portable-unread.ts::onlyPathOf`

The one path a kind reads as, where its only readable entry has no test; `undefined` where a node of the kind has to be tested.

### `packages/model/src/portable-unread.ts::SeatFacts`

What the analysis of unread content asks of a grammar: its folds, its build arms, each kind's slots with what they can hold, each kind's claims, whether a node of a kind tells any text (a kind with one fixed text is stored as an id, a delimiter without meaning is spelled from its content, and a token that admits only white space has none to tell), and whether a container is read whole by its own reader.

### `packages/model/src/portable-unread.ts::slotFactsOf`

The slot questions of `SeatFacts`, answered from the build table's `slots`. `shownIn` gives the copy a public kind stands for in a slot (`PortableHeldSlot.shows`), or the kind itself: what a node there can hold beside what a route reads is what that copy can hold.

### `packages/model/src/portable-unread.ts::PendingSeat`

A seat with the containers still to open before its kinds are reached.

### `packages/model/src/portable-unread.ts::seatChainOf`

The containers a value passes to reach a seat, outermost first, each step of a container's `through` as a container of its own.

### `packages/model/src/portable-unread.ts::pendingSeatsOf`

A route's seats as a value enters the slot: each with its whole chain, and once more without the first container where a builder makes that container, since the slot may hold the element without it.

### `packages/model/src/portable-unread.ts::containerSeatsOf`

The seats a container reaches when it is read on its own: each seat from every place in its chain.

### `packages/model/src/portable-unread.ts::directSeatsOf`

The seats with no container left to open.

### `packages/model/src/portable-unread.ts::seatKeysOf`

The accessors the next container opens through, each once.

### `packages/model/src/portable-unread.ts::armReadsSlots`

The accessors of the arm's own node that its routes, presets and number read.

### `packages/model/src/portable-unread.ts::UnreadCheck`

What a reader tests at one accessor of a node to know that nothing is left unread there: `lost`, that no route reads the slot, so any meaning in it is dropped; `tokens`, the keywords no claim accounts for in a slot that holds other content too (`PortableBuildArm::unreadTokens`), by kind id; `several`, that a route which takes one value finds more than one item of the kinds it takes; or `within`, the cases to test on the nodes the slot holds, at the place its `anchor` names.

### `packages/model/src/portable-unread.ts::UnreadCase`

What to test on a passed node of one kind. A case without `checks` is a kind no route takes. `unlessClaimed` skips a node some path claims, since the reader then reads the node by that path.

### `packages/model/src/portable-unread.ts::SeatReads`

What `seatReadsOf` answers: whether a kind is held at a seat as it is, which accessors open it, the seats entered through one, whether a container is passed whole, the kinds steps can reach, and the unread checks of an arm, of a container read on its own, and of a container read whole beside its element. A kind a seat both holds and opens (`PortableSeat.refined`) is held only where a claim reads it. The kind a copy is shown as answers as the copy does: it is held as it is only where the seat names one of its kinds that it does not open.

### `packages/model/src/portable-unread.ts::seatReadsOf`

How values reach a grammar's seats, and what a read of an arm can leave unread. It follows an arm's routes over the kinds each slot can hold and names every slot of a passed node that no route reads, every kind no route takes, and every one-value route whose slot can hold several items. The generated reader writes these as its checks and the read types take the `unread` arm from the same answer, so the two never differ.

A claim's own test narrows what its slots hold, and so does the failure of a claim that refines it: python's `yield` read as `expression.yield.delegate` holds only a delegate, and one read as `expression.yield` holds none. A node a route opens unless some path claims it holds only what the kind's claims leave: python's `subscripts` with two items is a tuple, so one that is opened has a single item. A place no route takes is left to the claim: python's method reads its first parameter as `self` by its path. A route that takes a list's last item is refused at generation, since nothing yet checks the items before it.

### `packages/model/src/portable-forms.ts::modifierFormOf`

The flag that picks the form a route's steps build through, and the state the route needs it in. A flag's preset whose every step names a builder places that form, as rust's kind-tested `negative` places `impl_item_negative_clause` at an impl's `trait`; the last step's builder may stand on the preset itself, as go's `define` places `range_clause_define` at a `for`'s `clause`. A route whose steps start at the same keys through the same builders needs the flag `set`; one whose steps reach those keys through another builder needs it unset, since one step holds one form. A preset with a step that names no builder places a keyword, not a form, and decides nothing. It imports nothing: each parameter is typed by the members it reads, so each caller passes its own steps. The table emitter does not report two owners as undecided when a flag tells them apart (`portable-owner-undecided`).

### `packages/model/src/wire.ts::SemmetreeRuleFn`

```text
// LOOSE-INTERNAL / NARROW-PUBLIC split (Phase-4 resolution to the
// contravariance wall):
//
// `SemmetreeRuleFn` is the INTERNAL rules-map element type. wire's own builder
// fns — `makeDeferredContentFn`, `buildPatchedParentFn`, `wiredPatchedParent`,
// `patternReplacingRuleFn`, and auto-groups' `makeStaticRuleFn` — return
// semmetree's dual-runtime raw rule shapes (lowercase + semmetree-only variants,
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
// `WireContext.rules: Record<string, SemmetreeRuleFn>` without a cast; `$: any`
// lets them flow with zero cast. The internal machinery still consumes this
// loose type unchanged.
```

### `packages/model/src/transform.ts::ReplacingFn`

A replacing entry's function form, `($, member) => rule`: it receives the layer's `$` and the member at the path, so the replacement can keep the member.

### `packages/model/src/grammar-json.ts::SymbolRule`

```text
/** SYMBOL leaf — structurally mirrors tree-sitter's ambient `SymbolRule<Name>`
 *  (`{ type: 'SYMBOL'; name: Name }`). Defined as semmetree's OWN interface,
 *  not an alias of the ambient type: this module names its shapes
 *  `<X>Rule`, so a local alias called `SymbolRule` would shadow the ambient
 *  one and refer to itself. */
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
 * deriver and the path types operate on that form.
 *
 * READONLY, by necessity (documented deviation from "rule MUST extend Rule"):
 * `as const` produces readonly tuples, and positional path indexing
 * (`members[0]`) REQUIRES readonly. But a readonly-membered container is NOT assignable to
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

### `packages/model/src/multiplicity.ts::Multiplicity`

A rule's cardinality and optionality: `optional` (from `optional(X)`, `T | undefined`), `single` (no wrapper, `T`; a rule that carries no multiplicity is single), `array` (from `repeat(X)`, `readonly T[]`) and `nonEmptyArray` (from `repeat1(X)`, `NonEmptyArray<T>`). A slot value's multiplicity (codegen's `NodeRef.multiplicity`) takes the same values with the same meaning. When a wrapper is pushed down onto a rule, the rule's multiplicity records what the wrapper meant. Codegen re-exports it from `types/rule.ts`.

The module imports nothing. Codegen's pinned readers reach it through `types/rule.ts`, and the pinned-types guard (`check-pinned-types`) admits a workspace `@semmetree` file into their program only while it imports nothing. Tree-sitter's run of a grammar loads it too, through `types/rule.ts`, so `@semmetree/common/multiplicity` resolves to the source file, not `dist`.

### `packages/model/src/multiplicity.ts::isRepeatedMultiplicity`

Whether a multiplicity repeats: `array` or `nonEmptyArray`. `optional` and `single` hold at most one, so a seq that carries one of them is not a list. An optional group pushes `optional` onto each of its members, and collect-slots' nested-seq check must still see a fielded seq among them as a seq, not a list. It takes any value and narrows it, so a multiplicity typed loosely (a render rule read through a cast, a slot value typed `string`) is tested by it too. It is the one test of a repeating multiplicity in codegen and tools.

### `packages/model/src/multiplicity.ts::guaranteesOne`

Whether a multiplicity guarantees at least one: a single member (`undefined` or `single`) or a non-empty repetition. `optional` and `array` may hold none. It is the one test of "required": `buildSeq` stamps a member of an optional group required with it, collect-slots gives a part of a co-optional seq the seq's requirement only when the part guarantees one, `combineMultiplicity` keeps `nonEmptyArray` only when both sides do, and a slot is present when every one of its values guarantees one. A rule that does not guarantee one may render nothing, so the edge walkers give it no fixed edge: no left-immediacy, edge class `varies`, and no edge char set, except as a nullable seq member, which contributes its set and falls through to the next.

### `packages/model/src/multiplicity.ts::isSingle`

Whether a multiplicity is exactly one: `single`, or no multiplicity at all. `optional`, `array` and `nonEmptyArray` are not, so its negation is "carries a wrapper's multiplicity". It narrows, so a caller that indexes by the other three (`MULTIPLICITY_RANK` in the arm fold) reads them after it. It is the one test of exactly one: flatten seats a lone member and folds permutation arms by it, the fold of arm multiplicities skips it, and a rule that carries any other multiplicity has no subtypes to list.

### `packages/model/src/rule.ts::collectFieldNames`

```text
/**
 * Collect the set of field names referenced anywhere in a rule tree.
 * Returns names only — cheap one-pass walker with no AssembledField
 * allocation. Pre-assembly phases (classifier) that only need field-set equality call this
 * instead of constructing full AssembledField objects just to extract
 * names.
 */
```

```text
// ---------------------------------------------------------------------------
// Tree walkers — pure Rule-tree projections, no AssembledNode concepts
// ---------------------------------------------------------------------------
```

### `packages/model/src/rule.ts::sym`

The one symbol reference constructor: `{ type: SYMBOL, name }`, as tree-sitter's `dsl.js` builds a reference. A reference carries neither `hidden` nor `inline` when it is built: both are link's stamps (`stampParserVisibility`), `hidden` on top-level rules from the parser catalog, `inline` on each reference from the parser catalog, the inline array and the supertype names, forced false under an alias. So layer code reads a reference the same in both runtimes. Used wherever a rule needs a plain reference built from a name rather than through the DSL proxy: `createProxy`, `structuralBuilder.symbol`, pattern and external-reference rewriting.

### `packages/model/src/rule.ts::isIdentifierLike`

```text
/** Whether a string matches `/^[A-Za-z_]\w*$/` — a bare identifier, as
 *  opposed to arbitrary literal text. */
```

### `packages/model/src/diagnostics.ts::GrammarDiagnostic`

```text
/** Static, author-facing facts about the authored grammar; subject is a Rule. */
```

### `packages/model/src/rule.ts::PhaseName`

```text
/**
 * Pipeline phase names, in pipeline order. `Rule<Phase>` is that phase's
 * OUTPUT view of the IR: which rule variants can still appear, and which
 * stamped attributes are readable. Properties appear monotonically as the
 * stamping phase runs; wrapper/reference variants disappear once consumed.
 *
 *   'evaluate' — raw post-evaluate: all variants incl. alias/token/wrappers.
 *   'link'     — references resolved (alias/token survive only defensively);
 *                separator strings lifted onto repeat nodes.
 *   'normalize' — wrapper-free (flattenRules ran): optional/field/
 *                 repeat/repeat1/alias/token GONE; their meaning lives in the
 *                 stamped leaf attributes (fieldName/multiplicity/separator/
 *                 aliasedTo). This is the RenderRule shape.
 *   'simplify'  — same structure as 'normalize' plus the universal
 *                 seq-of-leaves invariant (see SimplifiedRule brand).
 */
```

### `packages/model/src/rule.ts::NormalizedPhase`

```text
/** Phases whose views are wrapper-free (at-or-after wrapper-deletion). */
```

### `packages/model/src/rule.ts::WrapperPhase`

```text
/** Phases where modifier wrappers + reference nodes still exist. */
```

### `packages/model/src/rule.ts::AnyRule`

```text
/**
 * The any-phase view — the union of every phase's Rule union. Phase-agnostic
 * utilities (tree walkers, guards, the transform DSL) accept this; phase
 * modules pin the precise view (`Rule<'link'>`, `RenderRule`, …).
 */
```

### `packages/model/src/rule.ts::LabelProvenance`

Where a variant label came from: `'enrich'` (automatic) or `'override'` (authored by `variant()`, `alias()` or a group).

### `packages/model/src/rule.ts::RuleBase`

```text
/**
 * Shared base every Rule type extends via the intersection on `Rule` below.
 *
 * - `id` is the existing identity tag.
 * - `fieldName` / `multiplicity` / `nonterminal` / `separator` are modifier
 *   attributes populated by enrich passes when a rule was originally wrapped
 *   by `field` / `optional` / `repeat` / `repeat1`. They let downstream
 *   consumers (the template emitter among them) read modifier facts
 *   directly from the inner rule.
 *
 * Vocabulary matches NodeOrTerminal (node-map.ts:117, 144) so values that
 * flow from rules to slots use identical field names. See
 * feedback_rule_slot_vocabulary_alignment.
 *
 * Per spec's universal-shape decision: NO `leading`/`trailing` `Rule[]` at
 * rule level. Flanking literals live as adjacent seq members. Separator
 * placement (`trailing`/`leading` booleans) lives NESTED inside the
 * structured `separator` object below (not as top-level siblings), so an
 * orphan trailing/leading-without-a-separator state is structurally
 * impossible.
 */
```

#### token interior

```text
`nonterminal` (a slot-promoted literal survives flatten) and `lexed` (a structured bare pattern) are carried at
every phase from link on; both are set by the token-interior pass, not by the DSL.
```

### `packages/model/src/rule.ts::RuleBase::inline`

```text
/**
	 * Per-ref inline decision. Stamped once, at link, by
	 * `stampParserVisibility` (compiler/link.ts):
	 * `inline = !boundary && (parser-hidden || name in the grammar's inline array)`,
	 * with one override — a symbol found under an ALIAS by
	 * `stampParserVisibility` is forced `inline:false`, because an alias confers a real visible CST kind
	 * that must materialize, not flatten. Link only ever CONSUMES this stamp
	 * (`resolveSymbolRoleOrPass`, `canonicalizeRuleLiterals`'s SYMBOL/SUPERTYPE
	 * cases, `rewriteRuleForStamp`) — it never re-derives inline-ness from the
	 * name. Normalize's `replaceSymbolRef` and `dsl/rule-transforms.ts`'s
	 * `inlineRefs` splice a reference only when `inline === true`, so an
	 * aliased reference always survives as its own node.
	 */
```

### `packages/model/src/rule.ts::RuleBase::hidden`

```text
/** Grammar-hidden fact: the parser's surface-hidden flag for every top-level
 *  rule, stamped once at link (`stampParserVisibility`) and never
 *  re-derived from the name downstream — `dsl/rule-patterns.ts`'s
 *  `isHiddenRule(name, rules)` reads this stamp. A rule-level fact only:
 *  never stamped on a SYMBOL reference (`sym`'s constructed reference
 *  carries `inline` alone), and it does not survive a splice — every
 *  inlining site (link's `inlineReferences`, normalize's
 *  `replaceSymbolRef`/`materializeInlinedBody`) drops the spliced-in
 *  body's own `hidden` before installing it at the occurrence site, since
 *  the stamp describes the SOURCE kind, not the host; flatten's
 *  `withKindFacts` re-carries the PRE-flatten rule's own `hidden` onto its
 *  flattened root, so a rule's OWN fact survives flattening even though a
 *  spliced-in body's does not. Link's
 *  `stampLinkMintedVisibility` back-fills `hidden` (from the name) on any
 *  rule link minted that has no raw-grammar counterpart. */
```

### `packages/model/src/rule.ts::RuleBase::inlinedFrom`

```text
/** The occurrence-site name of a reference whose target rule's body was
 *  spliced into that position — the ref's own name, not the target's.
 *  Two producers stamp it: link's `inlineReferences` (every
 *  `inline === true` ref, fixed-point) and normalize's
 *  `spliceFoldableRefs`/`materializeInlinedBody` (a narrower single-pass
 *  fold of GROUP/multi-inline targets, guarded against array multiplicity
 *  and an already-assigned `fieldName`). Storage source of a slot's
 *  fallback name: `node-map.ts`'s `projectSlotNaming` falls back to
 *  `inlinedFrom` (leading underscores stripped) before falling back to
 *  `'content'`, and `collect-slots.ts`'s `inlinedFromSlotName` /
 *  `diagnostics/slot-grouping.ts`'s `isContentSlot` read the same stamp
 *  to exclude an inlined-body slot from content-slot grouping.
 *  `withKindFacts` (`dsl/rule-attrs.ts`) carries it forward whenever a
 *  later phase rebuilds the stamped rule's shape, so a splice survives
 *  flatten/normalize/simplify without re-deriving it.
 */
```

### `packages/model/src/rule.ts::RuleBase::absorbedIds`

```text
/** Ids of nodes this rule absorbed when simplify reduced them into it:
 *  a nested CHOICE spliced into its parent choice, a wrapper choice
 *  collapsed onto its single surviving member, or the other branches'
 *  members at a position `mergeBranchesForChoice` folds into one. Stamped
 *  by `dsl/rule-attrs.ts::absorbIds` and carried forward by ordinary
 *  spread like every other attribute. `collect-slots.ts::buildSlot` reads
 *  it to resolve a slot's `sourceRuleIds` against ids the simplified tree
 *  no longer holds a node for — the simplified tree carries every
 *  absorbed id itself, so no second derivation over another rule view is
 *  needed to find them.
 */
```

### `packages/model/src/rule.ts::RuleBase::splicedBody`

```text
/**
	 * Declared structural flag: true when this `seq` is a hidden group's body SPLICED directly into a
	 * parent at what used to be an opaque `symbol(_x)` ref position
	 * (`compiler/normalize.ts`'s `materializeInlinedBody`, the fold-inline
	 * pass). Not provenance — it names a present-tense fact about the tree
	 * shape at this position ("this seq occupies a splice site"), set ONCE by
	 * the pass that performs the splice, read directly (no re-derivation, no
	 * stamp-then-reread through the opaque `metadata` bag). Consumed by
	 * `emitters/templates.ts`'s boundary walkers
	 * (`rightmostBoundary`/`leftmostBoundary`): a spliced seq must keep
	 * spacing like the opaque unit it replaced (`for await (`, not
	 * `for await(`) rather than exposing its own first/last literal at the
	 * outer boundary. Mirrors `inline`'s pattern (a per-ref declared
	 * construction stamp read directly off the rule) — see that field's doc
	 * comment above.
	 */
```

### `packages/model/src/rule.ts::RuleBase::variantArms`

```text
/**
	 * Declared structural fact: the variant-adoption CHOICE arms
	 * `classifyHiddenChoiceRule`
	 * (compiler/link.ts) ERASES when it flattens a hidden CHOICE into this
	 * `SupertypeRule`'s `subtypes: string[]`. Before the flatten, each
	 * qualifying arm is a bare ALIAS/SYMBOL ref that is alias-minted (no
	 * independent rule body elsewhere in the grammar — the same
	 * `isAliasMintedRef` test `compiler/variant-structural.ts`'s CHOICE-arm
	 * predicate uses, reapplied here at the exact moment the flatten destroys
	 * the linkage that predicate needs downstream). `variantArms` holds those
	 * arms' target kind names (the SAME name `collectSubtypeNames` records
	 * into `subtypes` for that arm — the hidden alias-mint name when present,
	 * else the visible name), in member order. Only ever set on a
	 * `SupertypeRule` produced by `classifyHiddenChoiceRule`; every other
	 * rule variant leaves it `undefined`. Not provenance — it names a
	 * present-tense fact about what this rule's pre-flatten CHOICE arms
	 * structurally were, stamped ONCE by the pass that performs the flatten,
	 * read directly (no re-derivation, no stamp-then-reread through the
	 * opaque `metadata` bag). Consumed by `compiler/assemble.ts`'s
	 * `variantChildKindsSet` construction in place of the former narrow
	 * wire-metadata read — see that call site's comment. Mirrors
	 * `splicedBody`'s pattern (a declared, once-stamped structural fact
	 * replacing a destroyed-then-reconstructed read) — see that field's doc
	 * comment above.
	 */
```

### `packages/model/src/rule.ts::Rule`

```text
/**
 * Discriminated union of every Rule shape visible in the `Phase` view. Each
 * member intersects {@link RuleBase}, so the phase-gated modifier attributes
 * are reachable on every variant without an intersection here.
 *
 * The bare-`Rule` default is `'normalize'` — the most permissive
 * attribute-wise (all stamped leaf attributes readable) and the strictest
 * variant-wise (no wrappers, no alias/token). Pre-normalize modules annotate
 * `Rule<'evaluate'>` / `Rule<'link'>` explicitly; phase-agnostic utilities
 * take {@link AnyRule}.
 */
```

#### body

```text
// Structural grouping — Normalize restructures these
```

#### body

```text
// Named patterns — clean wrappers, no derived metadata
```

#### body

```text
// EnumRule is now ChoiceRule: removed from union to avoid duplicate
```

#### body

```text
// TerminalRule removed: terminals classify by shape at Assemble
```

#### body

```text
// Terminals
```

#### body

```text
// Structural whitespace
```

#### body

```text
// References — symbol refs persist through every phase (they are the
// cross-rule reference mechanism all the way to emit)
```

#### body

```text
// Bounded-lifetime nodes — each collapses to `never` outside its phase
// window (see the per-type conditionals): alias is consumed by Link
// (surviving into the 'link' view only defensively);
// token/optional/field/repeat/repeat1 are consumed by Normalize's
// flattenRules. None appear in the wrapper-free views.
```

### `packages/model/src/rule.ts::EofRule`

tree-sitter's end-of-input rule, in every phase's union. It matches no text, takes no slot and has no child. Normalize lowers it to blank (`compiler/normalize.ts::blanksDropped`), so a simplified rule never holds one, and the render template gives it no text.

### `packages/model/src/rule.ts::RenderRule`

```text
/**
 * A Rule shape produced by `flattenRules` in normalize.ts. Modifier
 * wrappers (`optional` / `field` / `repeat` / `repeat1`) have been pushed
 * down to leaf attributes; structural rules (`seq` / `choice` / `variant` /
 * `group`) are preserved.
 *
 * Structurally a `Rule` minus the wrapper variants. Carries a phantom
 * `__renderRule` marker for readability at call sites, but the marker is
 * optional and never written, so it provides no assignability protection —
 * `Rule<'normalize'>` values are still structurally assignable to
 * `RenderRule` without going through `flattenRules`.
 */
```

### `packages/model/src/rule.ts::SimplifiedRule`

```text
/**
 * A Rule shape produced by `computeSimplifiedRules`, after
 * `canonicalizeSeqOfLeaves` and `assertUniversalShape` have run.
 *
 * Structurally a `RenderRule` (wrappers already pushed-down to leaf
 * attributes), additionally satisfying the universal seq-of-leaves
 * invariant: every branch/group/multi body is a `seq` /
 * `choice` / `repeat` / leaf-terminal (`enum` / `string` / `pattern`).
 *
 * Carries phantom `__renderRule` / `__simplifiedRule` markers for
 * readability at call sites, but both are optional and never written, so
 * they provide no assignability protection — `RenderRule` and
 * `SimplifiedRule` are mutually assignable (both resolve to the same
 * `NormalizedPhase` shape) despite the distinct brand names.
 */
```

### `packages/model/src/rule.ts::RuleSeparator`

```text
/** The separator fact, parameterized by the rule it holds rather than by
 *  phase: `{ value, trailing?, leading?, terminated? }` is the same shape
 *  on RepeatRule<'link'> and on RuleBase<'normalize'>, and declaring it
 *  once keeps that a fact instead of a coincidence. Parameterized by the
 *  rule (not the phase) so TypeScript compares two phases' separators
 *  structurally through their rules, as it does for every other rule
 *  position. */
```

Beside its flanks and `terminated`, it carries the kinds a list's positions add: `finalKinds` (only its last element takes them), `singleElementNoTrailingKinds` (a terminated list writes them alone) and `lastElementNoTrailingKinds` (no separator follows them at the end). They ride the separator because link's list lowering is where the recognizer's reading becomes a stamp every later phase carries.

### `packages/model/src/rule.ts::FieldRule`

```text
/**
 * Where a field came from is provenance, so it lives in `RuleBase.metadata`
 * as `fieldSource` (`dsl/rule-metadata.ts`'s `RuleMetadataShape.fieldSource`),
 * not on this type — write via `makeRuleMetadata`, read via `readRuleMetadata`
 * (dsl/enrich/wire/diagnostics only).
 */
```

```text
// ---------------------------------------------------------------------------
// Named patterns
// ---------------------------------------------------------------------------
```

### `packages/model/src/rule.ts::EnumRule`

```text
/**
 * EnumRule — a normalized choice-of-strings.
 *
 * A type alias for ChoiceRule: a rule is an enum by its shape
 * (`isEnumChoiceRule()`), and every member is a StringRule.
 */
```

### `packages/model/src/rule.ts::SupertypeRule`

```text
/**
 * A supertype's provenance lives in `metadata.source` (`dsl/rule-metadata.ts`),
 * not on this type: no consumer reads it as a structural discriminant, and
 * link.ts's classifier returns its classification as a value
 * (`classifyHiddenChoiceRule`) rather than stamping it here. Unlike
 * `PolymorphVariantDescriptor.definedBy` (polymorph-variant.ts — a genuine
 * structural discriminant of a tagged union), it is carried provenance with
 * no structural role.
 */
```

```text
/**
 * Normalize a closed literal set to the canonical rule shape.
 *
 * (debt) Relocated to `dsl/rule-metadata.ts` — it constructs the
 * `metadata.source` bag, and `types/` cannot import the dsl-owned
 * `makeRuleMetadata` write seam (layering: dsl → types ← compiler). See that
 * module for the implementation; re-exported here is NOT done deliberately —
 * callers (compiler/link.ts, dsl/enrich.ts) already import from
 * `dsl/`, so they import `normalizeEnumMembers` from its new home directly.
 */
```

### `packages/model/src/rule.ts::TransitiveSubtypeRef`

```text
One transitively-reachable subtype: its storage (render/source) identity
alongside its parse (`$type`) identity — the same two-sided reference shape
`compiler/model/node-map.ts`'s `NodeOrTerminal` uses for `.node`/`.parseKind`
plus `.storageKindId`/`.parseKindId`. Kept as this narrower pair here (not
`NodeOrTerminal` itself) because `types/` sits below `compiler/` in the
module layering and cannot import it; model-layer callers
(`compiler/supertype-closure.ts::stampSupertypeClosures`) build real
`NodeOrTerminal` entries from this where needed.
```

```text
// Narrower pair than `NodeOrTerminal` because `types/` sits below `compiler/`
// in the module layering and cannot import it — see glossary.
```

### `packages/model/src/rule.ts::transitiveParseKinds`

```text
Transitive parse-kind closure of a supertype's subtypes — recurses through
nested supertypes (e.g. python's `expression → primary_expression →
parenthesized_expression`) via `lookup`, so callers only supply how to
resolve a name to its `SupertypeRule` in whatever raw-rule representation
they hold (a rule bag pre-hydration; NOT a hydrated `NodeMap` — see
`compiler/model/node-map.ts::existingSupertypeClosureOf`, the pre-hydration
caller, and contrast with `compiler/supertype-closure.ts::stampSupertypeClosures`,
which walks the assemble-time-resolved `AssembledSupertype.subtypes` instead
and does NOT call this helper — `AssembledSupertype`'s own doc comment
explains why the two representations diverge and can't share one walk).
Keyed by parse name (what `$type` reports); values carry stamped ids, never
re-derived by name downstream.

Two-pass per supertype, matching declaration order: pass 1 records every
ALIASED arm's parse (display) identity unconditionally, regardless of
whether its storage side is itself a nested supertype; pass 2 recurses into
each subtype's own storage identity — a nested supertype expands to its
leaves only (never its own name), a plain leaf (aliased or not) lands in the
output under its bare storage name. Splitting into two passes (rather than
one pass per subtype) mirrors the order the previous implementation
(deleted `emitters/factory-map.ts::expandRuntimeDiscriminatorKinds` +
`pushAliasMintedArmParseNames`) produced — verified by diffing all 3
grammars' regenerated `wrap.ts` byte-for-byte against pre-refactor HEAD.
```

```text
// See glossary — full contract.
```

#### body

```text
// Pass 1: every ALIASED arm's parse (display) identity is reachable
// here regardless of whether its storage side is itself a nested
// supertype — in declaration order, before any recursion below.
```

#### body

```text
// Pass 2: recurse into every subtype's OWN storage identity, in
// declaration order — a nested supertype expands to its leaves
// (never its own name); a plain leaf (aliased or not) lands in the
// output under its bare storage name.
```

### `packages/model/src/rule.ts::SymbolRule`

```text
/**
 * Where a symbol ref came from is provenance, so it lives in
 * `RuleBase.metadata` as `symbolSource` (`dsl/rule-metadata.ts`'s
 * `RuleMetadataShape.symbolSource`), not on this type. A reader that must
 * inline a literal instead of emitting a slot reference
 * (`emitters/templates.ts`'s `emitSymbol` / `assertSlotPreservation`) reads
 * the STRUCTURAL `literal` field (present iff link synthesized the ref from a
 * string token).
 */
```

```text
// ---------------------------------------------------------------------------
// References. Symbol refs persist through EVERY phase (wrapper-deletion
// stamps fieldName/multiplicity/separator onto them as leaves — that is the
// core of the RenderRule design). alias/token are consumed by Link and only
// exist in the WrapperPhase views.
// ---------------------------------------------------------------------------
```

### `packages/model/src/rule.ts::literal`

```text
/** Original literal text when Link synthesized this ref from a string token. */
```

### `packages/model/src/rule.ts::aliasedTo`

```text
/**
	 * Alias provenance: `name`/`kindId` are the SOURCE (storage) kind — the
	 * rule whose shape the parse tree body follows; `aliasedTo` is the alias
	 * NAME, the parse kind tree-sitter's display tree labels the node with
	 * (the wire `$type`). Stamped by `dsl/builders.ts::attributeAlias` at
	 * wrapper-deletion for any content the `alias()` wrapper wraps, and by
	 * link's `collectSubtypeRefs`/`classifyHiddenChoiceRule` when a supertype
	 * or enum arm folds an ALIAS member into a `SymbolRule`. Preserved to feed
	 * the display-name -> storage-kind pairs (`subtypeRestampPairsOf`,
	 * `resolveSlotAliasPairs` -> node model `fieldAliasMap`) that the
	 * corpus validators use to normalize display names.
	 */
```

### `packages/model/src/rule.ts::isLinkSymbol`

```text
/**
 * (debt) Was `r.type === SYMBOL && r.source === 'link'`; `SymbolRule.source` is
 * deleted (relocated to `metadata.symbolSource`, dsl-owned + opaque). `literal` is
 * set ONLY by `compiler/link.ts`'s `canonicalizeRuleLiterals` — the same
 * (now-sole) writer that used to also stamp `source: 'link'` — so checking
 * `literal !== undefined` directly is the exact same condition structurally, not a
 * re-derivation: the one write site produced both facts together.
 */
```

### `packages/model/src/diagnostics.ts::Severity`

`'fail'` is reserved for the Assemble→Project gate in `emit-gate.ts`. No
emitter produces it today; the `'error'` / `'warning'` vocabulary plus the
`canProceed` blocking signal carry all current blocking behaviour.

### `packages/model/src/rule.ts::resolvedKindId`

```text
/** Parser-issued anon-token kindId for `value` — stamped once at link
 *  (`canonicalizeRuleLiterals`); the fact prepared for downstream phases to
 *  read instead of re-resolving the literal against the catalog (the
 *  consumer-side migration is a separate, later change). */
```

### `packages/model/src/rule.ts::resolvedKindId`

```text
/** Stamped at link for fixed-literal patterns only — see StringRule. */
```

### `packages/model/src/rule.ts::kindId`

```text
/** Parser-issued kindId of this occurrence's own name — stamped once at
 *  link (`canonicalizeRuleLiterals`). Absent = `name` has no parser symbol
 *  (phantom / inline / vaporized). */
```

### `packages/model/src/rule.ts::aliasedToId`

```text
/** Parser-issued kindId of `aliasedTo`'s own occurrence, present ONLY when
 *  `aliasedTo` is set. Stamped at wrapper-deletion by `attributeAlias`
 *  (from the alias target's `kindId`), and by link's `stampAliasTargetId`
 *  for a subtype symbol whose `aliasedTo` was set without a matching id —
 *  a catalog lookup by `aliasedTo` name, never a fallback onto `kindId`
 *  (that fallback is a consumer's job: `aliasedToId ?? kindId` for whoever
 *  needs the effective parse identity). */
```

### `packages/model/src/rule.ts::AliasRule::kindId`

```text
/** Parser-issued kindId of the ALIAS node's own occurrence (the alias
 *  NAME's mint), stamped by link's `canonicalizeRuleLiterals` ALIAS case —
 *  resolved by `rule.value` (the alias name), never by the wrapped
 *  content's identity. A missing entry (or an anonymous one) is reported
 *  by link, which throws, via
 *  `KindIdStampMisses.aliasTargets`. */
```

### `packages/model/src/rule-types.ts::SEQ`

```text
/**
 * compiler/rule-types.ts — Rule discriminant tag constants (SLATED FOR REMOVAL).
 *
 * Each constant is exactly its tag value (`SEQ === 'SEQ'`). The `Rule`
 * union in `rule.ts` derives its `type` fields from these via `typeof SEQ`.
 * (UPPERCASE: semmetree's IR uses tree-sitter's discriminant case.)
 *
 * DEPRECATED: this const-string layer violates `AGENTS.md` §"Rule type
 * discrimination" — the `Rule` union is meant to be the single source of truth,
 * with inline `rule.type === 'SEQ'` literals (type-safe via discriminated-union
 * narrowing) and the per-variant guards (`isSeq`, ...) in `rule.ts`. This layer
 * adds no errors over the union itself and is a second vocabulary that can drift.
 *
 * It is kept ONLY to avoid a ~5.8k-site / ~70-file codemod inside a feature
 * branch (the file is shared with that change). Removal is tracked as a
 * dedicated follow-up:
 * `docs/superpowers/plans/2026-06-05-rule-type-consts-codemod.md`. Do NOT add
 * new imports of these constants — use `rule.type` literals/guards.
 */
```

### `packages/model/src/rule.ts::RuleId`

```text
/**
 * compiler/rule.ts — Shared IR
 *
 * One type throughout the pipeline. Defined once, never extended.
 * Rule type presence varies by phase:
 *   - After Evaluate: symbol, alias, token, repeat1 present
 *   - After Link: symbol, alias, token gone; group, indent/dedent/newline added.
 *     `repeat1` is preserved so downstream field/child derivation can stamp the
 *     `nonEmpty` flag on the resulting slot for emitter tuple-type rendering.
 *   - After Normalize: variant added; structural grouping may be restructured
 *
 * @generated — do not add derived metadata (required, multiple, contentTypes, etc.)
 *              Those are derived from tree context at Assemble time.
 */
```

```text
// tokenToName is defined locally below to avoid a circular import with
// compiler/link.ts (which imports helpers from this file). A small map
// covering the common non-word optionals (`!`, `?`) is enough; bail to
// null for anything else and the caller falls back to existing behavior.
```

```text
// ---------------------------------------------------------------------------
// Rule — the shared intermediate representation
// ---------------------------------------------------------------------------
```

### `packages/model/src/rule.ts::RuleBase::tokenized`

```text
/**
	 * Lexical token facts — normalize-phase only, like every other attribute
	 * a wrapper turns into. A `token(...)` / `token.immediate(...)` wrapper
	 * survives link as a TokenRule (immediacy on the wrapper's own
	 * `immediate` field); `flatten` consumes it through
	 * `attributeBuilder.token` / `token.immediate`, which stamp these on the
	 * content node that replaces it (which may be composite — `token(seq(...))`
	 * stamps the rebuilt SEQ). A wrapper-phase rule never carries them.
	 * `tokenized` — this subtree lexes as ONE token. `immediate` — the
	 * grammar forbids whitespace before this token (`token.immediate`, or
	 * a declared-immediate external): its rendered text must never receive
	 * a seam space.
	 */
```

### `packages/model/src/rule.ts::RuleBase::fieldName`

```text
// All stamped attributes below are populated by
// `flattenRules` (Normalize) — the structured `separator`
// object included: `flatten` rebuilds the separator's own `value`
// bottom-up (`withSeparator`) and keeps the placement flags
// (`trailing` / `leading` / `terminated`) as the repeat wrapper
// carried them. None of them exist on evaluate/link views'
// RuleBase (they exist on the repeat/repeat1 wrapper nodes
// themselves pre-flatten).
```

### `packages/model/src/rule.ts::RuleBase.separator.terminated`

```text
// Comma-TERMINATED list family (`(x sep)+ x?`): every element
// trails its own separator, so a single element REQUIRES the
// trailing delimiter (rust `(1,)` vs parenthesized `(1)`).
```

### `packages/model/src/rule.ts::RuleBase::minimum`

The fewest items a repeated position takes when its rule needs two: 2 on a list a head element and a `repeat1` run of separator and element made, absent otherwise (one is `multiplicity: 'nonEmptyArray'`). Link stamps it where it lifts the list, and normalize carries it to the position with the separator.

### `packages/model/src/rule.ts::RuleBase::optionalElement`

```text
// The deleted wrapper was an optional at the ELEMENT POSITION of a
// separated repeat: individual list positions may be blank (array
// elision, `[a, , b]`). Storage for such a slot is
// `Array<X | undefined>` — a hole is a real position holding no
// element, distinct from absence of the position.
```

### `packages/model/src/rule.ts::RuleBase::prec`

```text
// Precedence vocabulary stamped by the `prec` rule builder. Link
// still consumes PREC/PREC_LEFT/PREC_RIGHT/PREC_DYNAMIC wrapper
// nodes directly this step, so this attribute is reachable on the
// normalized view but not yet populated by the pipeline.
```

### `packages/model/src/rule.ts::SeqRule`

```text
// ---------------------------------------------------------------------------
// Structural grouping
// ---------------------------------------------------------------------------
```

### `packages/model/src/rule.ts::RepeatRule.separator.terminated`

```text
/** See RuleBase.separator — comma-terminated list family. */
```

### `packages/model/src/rule.ts::Repeat1Rule.separator.terminated`

```text
/** See RuleBase.separator — comma-terminated list family. */
```

### `packages/model/src/rule.ts::SupertypeRule::declared`

`true` when the grammar's `supertypes` names this kind: upstream,
enrich-minted, or added in `grammar.smtree.ts`. Link stamps it where it
builds the rule (`classifyHiddenChoiceRule`); a hidden choice that is a
supertype only by shape has none.

### `packages/model/src/rule.ts::SupertypeRule::subtypes`

```text
// Each subtype is a real SymbolRule reference (or, for a bare STRING
// choice arm with no natural symbol, one synthesized from its catalog
// entry) — never a name string. This is the same convention every other
// rule-tree reference to another kind uses (SeqRule/ChoiceRule members),
// so subtype kindId/aliasedToId stamp inline on the ref itself
// (`kindId`, `aliasedTo`, `aliasedToId`) instead of a parallel
// name-keyed table — `name` is the storage kind, `aliasedTo` the parse kind.
```

### `packages/model/src/rule.ts::subtypeParseNamesOf`

```text
/**
 * Storage→parse name pairs for the aliased arms of a supertype's subtypes —
 * projected on demand from `SupertypeRule.subtypes` (single source of truth;
 * replaces the former separately-stored `subtypeParseNames` field).
 */
```

### `packages/model/src/rule.ts::aliasRestampRequired`

```text
/**
 * Whether an aliased reference's display (parse) name genuinely diverges
 * from its storage kind. tree-sitter merges a hidden rule that is referenced
 * ONLY through a single alias name into the alias symbol at generate time —
 * one parser id serves both spellings, the wire `$type` already IS the
 * storage kind, and a normalization pair would remap a node to itself.
 * Distinct stamped ids mean the parser kept two symbols (the alias is not
 * globally 1:1 with its source rule), so the display name genuinely differs
 * from the storage kind. Missing ids keep the pair — the merge cannot be
 * proven from an absent stamp.
 */
```

### `packages/model/src/rule.ts::subtypeRestampPairsOf`

```text
/**
 * `subtypeParseNamesOf` narrowed to the arms whose display (parse) name
 * genuinely differs from the storage kind on the wire (see
 * {@link aliasRestampRequired}), as `[parseName, storageName]` pairs.
 * Serialized into the node model's `fieldAliasMap` and consumed by the
 * corpus validators (`validate/factory-storage.ts`, `validate/from.ts`)
 * to normalize display names against storage kinds; the wire `$type` itself
 * is the grammar symbol stamped by the native read and needs no restamp.
 */
```

### `packages/model/src/rule.ts::StringRule`

A literal aliased to a named symbol carries `aliasedTo` and `aliasedToId`, the parser's name and kind id for the node it reads as. `followedBy` is the pattern source of the text that has to come next for the parser to give this token; it is no part of the token's text.

```text
// ---------------------------------------------------------------------------
// Terminals
// ---------------------------------------------------------------------------
```

### `packages/model/src/rule.ts::IndentRule`

```text
// ---------------------------------------------------------------------------
// Structural whitespace
// ---------------------------------------------------------------------------
```

### `packages/model/src/rule.ts::ImmediateTokenRule`

```text
// ImmediateTokenRule exists ONLY within the 'evaluate' phase view.
// `token.immediate()` constructs this real IMMEDIATE_TOKEN-tagged node
// (matching tree-sitter's own dsl.js shape, and grammar-shapes/grammar-json.ts's
// existing `ImmediateTokenRule` model of it) instead of folding straight into
// `TokenRule`'s `immediate: true` — so a dedup/equality check running during
// enrich (e.g. dsl/rule-patterns.ts's `rulesEqual`, which dispatches purely on
// `type`) sees the SAME distinct tag under both runtimes, matching tree-sitter's
// CLI-runtime `token.immediate()` which was never foldable to semmetree's shape in
// the first place. The compile boundary (`canonicalRuleTree`) folds every
// IMMEDIATE_TOKEN into `TokenRule` + `immediate: true`, matching what the
// compiler pipeline (Link onward) already expects — see docs/glossary/compiler-model.md's `NodeRef.immediate`.
```

### `packages/model/src/rule.ts::PrecRule`

```text
// Prec*Rule exist ONLY within the 'evaluate' phase view. `prec`/`prec.left`/
// `prec.right`/`prec.dynamic` construct these (mirroring the PREC/PREC_LEFT/
// PREC_RIGHT/PREC_DYNAMIC shape `grammar-shapes/grammar-json.ts` already
// models for tree-sitter's own dsl.js prec, and that `isPrecWrapper`
// — types/runtime-shapes.ts — already recognizes) so a choice arm's
// precedence wrapping is visible to enrich's minting decisions under BOTH
// runtimes identically. `enrich`'s existing `applyClauseHoist` already
// descends through this exact shape and threads `ambientPrec` — that path
// was previously dead on semmetree's own runtime because semmetree's `prec` never
// produced a shape it could match. Downstream phases (Link onward) never see
// these — every remaining Prec*Rule collapses back to its content once
// enrich's minting pass completes.
```

### `packages/model/src/rule.ts::isSeq`

```text
// ---------------------------------------------------------------------------
// Per-variant type guards
//
// Prefer these over inline `r.type === 'SEQ'` checks in `.filter()`,
// `.find()`, `.some()`, `.every()`, and standalone predicates — they
// narrow the rule type through the callback (no `as SeqRule` casts
// downstream). Inside a `switch (rule.type)` stay with literal case
// arms so TS exhaustiveness checking catches missing variants when
// new Rule types are added.
// ---------------------------------------------------------------------------
```

```text
// Phase-generic: each guard narrows WITHIN the caller's phase view (for a
// view where the variant cannot exist — e.g. isOptional on Rule<'normalize'>
// — the narrowed type is `never`, surfacing the dead check at compile time).
```

### `packages/model/src/rule.ts::isString`

```text
// isTerminal removed: TerminalRule deleted; terminals classify by shape
```

### `packages/model/src/rule.ts::SymbolRef`

```text
// ---------------------------------------------------------------------------
// Reference graph
// ---------------------------------------------------------------------------
```

### `packages/model/src/rule.ts::SymbolRef::position`

```text
// Link adds: index within parent's SEQ
```

### `packages/model/src/rule.ts::RuleBase::staticSeamBefore`

```text
/**
			 * The write seam immediately before this SEQ member, when the
			 * grammar decides it independent of any particular render: `glued`
			 * — the two sides never collide, no space is ever inserted;
			 * `spaced` — a space is always inserted. Stamped once by
			 * `stampStaticSpacing` (a template-emission dry run over the
			 * assembled tree, run between `assemble` and the real emitter) and
			 * consumed by every later template walk instead of recomputing —
			 * a stamped member never re-derives its own boundary. Absent means
			 * the boundary is residual: presence-conditional siblings (an
			 * adjacent optional/array) or a genuinely mixed first-set (a
			 * choice/supertype arm whose members disagree in word-class) make
			 * the outcome instance-varying, and the boundary stays a runtime
			 * `SpacingWriter` check.
			 */
```

Any consumer downstream of the template emitter (e.g. the render-module emitter's writer-choice decision) can read this stamp as already-final without re-running `stampStaticSpacing` itself. That guarantee comes from `emit.ts`'s `emitAll`: every emitter's per-node dispatch (`dispatchNodeMapByTaxonomy`) completes, then `jinjaTemplates = templateEmitter.finalize()` is computed and passed as an explicit argument into `renderModuleEmitterInst.finalize(jinjaTemplates)` — plain sequential code order guarantees the template emitter's full lifecycle (including every `staticSeamBefore` write, whether from the dedicated `stampStaticSpacing` pass or a template walk's own in-pass stamping) is complete before render-module's `finalize` runs. The ordering is not a property of stamp-write timing alone; it depends on `emitAll` continuing to compute `jinjaTemplates` before calling `renderModuleEmitterInst.finalize`, so a reorder of those two calls would need to re-establish it.

### `packages/model/src/rule.ts::aliasTargetOf`

The display name a ref carries (`aliasedTo`), or `undefined` when it has none.

### `packages/model/src/rule.ts::storageNameOf`

The ref's own storage identity: the rule, or literal symbol, that parsed it.

### `packages/model/src/rule.ts::BlankRule`

tree-sitter's empty rule, as `blank()` builds it (`dsl/builders.ts::structuralBuilder`). Only the evaluate phase holds one: the compile boundary lowers a bare `BLANK` to the empty choice that the compile phases read as their one blank (`compiler/canonical-rules.ts::canonicalRule`), and a choice with a blank arm becomes `OPTIONAL` there.

### `packages/model/src/spacing.ts::SpacingAddress`

Where a synthesized whitespace choice sits, the one fact every reader of a
spacing site reads. A separator gap (`at: 'separator'`) names the token it
flanks and its side; the single gap of an unseparated repeat has no side and
the token `empty`. A token seam (`at: 'seam'`) names its token (a catalog kind
name, a field, or the kind's own display for the kind's edge) and the side of
it the gap is on. An array flank (`at: 'flank'`) names the kind's display and
its start or end.

The render rules mint the address once, where they build the part
(`gapAddressesOf`, `seamChoice`, `DefaultResolver.resolveFlank`), stamp it on
every member of the choice (`RuleAnnotations.spacing`) and carry it on the
part, the site and the emitted row. `spacingLabelOf` spells it as the site's
label and `siteKey` as its key under a slot. Nothing reads a token or a side
back out of a spelled label: the one parser, `parseSpacingAddress`, serves
wire's check of authored `edits:` keys.

### `packages/model/src/spacing.ts::SeamAddress`

The seam member of `SpacingAddress`, for the code that builds or reads only
seams: `seamChoice`, `DefaultResolver.resolveSeam`, `seamPartOf`, and the
emitters' kind-edge and edge-arm rows.

### `packages/model/src/spacing.ts::SeparatorSide`

`before` or `after`: the side of a separator token, or of a seam's token, that
a gap sits on.

### `packages/model/src/spacing.ts::FlankSide`

`start` or `end`: the end of a flanked array a flank gap sits at.

### `packages/model/src/spacing.ts::SeamRole`

Where a seam key of the join-seams derivation sits: `before` a rule position, or `element`, before each element of a repeat. `forEachSeamKey` gives `element` to a repeat's content, the one place it adds a `content` segment to the key, and to the wrappers inside it, which share that key. `JoinFacts.tight` keeps each proven-tight rule id's roles, so a reader of the gaps between a list's elements (`elementsAdmitOnlyTight`) can tell them from the seam before the whole list. Collapsing the list folds both into one render rule.

### `packages/model/src/join-seams.ts::CommentSides`

The comment kinds that cannot stand before a kind (`leading`) and after it (`trailing`), by symbol name. Both are empty for a kind that takes every comment.

### `packages/model/src/rule.ts::SymbolRule::copyOf`

On a symbol naming a hidden copy, the kind the copy was made from: the copy's source, followed through any source that is itself a hidden copy (`copyBaseOf`). Link stamps it (`stampCopyRefs`); absent on a symbol naming any other kind.

### `packages/model/src/rule.ts::RuleBase::multiplicity`

The repetition shape of a normalized rule, a `Multiplicity` value that says how many elements the rule admits. Present only in the normalize and simplify phases; the link and evaluate phases do not carry it.

### `packages/model/src/rule.ts::RuleBase::immediate`

Set on a normalized rule that must match with no extras before it. Present only in the normalize and simplify phases.

### `packages/model/src/rule.ts::RuleBase::separator`

The separator a normalized repeat or list places between its elements, as a `RuleSeparator`. Present only in the normalize and simplify phases; the link and evaluate phases carry the separator on the repeat arm instead.

### `packages/model/src/rule.ts::AliasRule::content`

The rule the alias wraps. Its matched text is re-labelled as the alias `value`.

### `packages/model/src/rule.ts::AliasRule::type`

The `ALIAS` tag that identifies an alias rule in the discriminated union.

### `packages/model/src/rule.ts::AliasRule::named`

Whether the alias produces a named node (`true`) or an anonymous one (`false`).

### `packages/model/src/rule.ts::AliasRule::value`

The alias target name the content is re-labelled as.

### `packages/model/src/rule.ts::BlankRule::type`

The `'BLANK'` tag, the only arm of the evaluate-phase blank rule, which matches the empty alternative.

### `packages/model/src/rule.ts::FieldRule::_needsContent`

Placeholder flag on a field whose content is not yet filled in. The patch step replaces such a field before evaluation completes, and the post-evaluate invariant rejects one that survives.

### `packages/model/src/rule.ts::FieldRule::content`

The rule the field wraps. Its matched node is exposed under the field `name`.

### `packages/model/src/rule.ts::FieldRule::name`

The field name the wrapped child is exposed under in the node's accessors.

### `packages/model/src/rule.ts::FieldRule::type`

The `FIELD` tag that identifies a field rule in the discriminated union.

### `packages/model/src/rule.ts::ImmediateTokenRule::content`

The rule whose match must be immediate, with no extras before it.

### `packages/model/src/rule.ts::ImmediateTokenRule::type`

The `IMMEDIATE_TOKEN` tag that identifies an immediate-token rule in the discriminated union.

### `packages/model/src/rule.ts::OptionalRule::content`

The rule that may be absent. The enclosing sequence or choice matches with or without it.

### `packages/model/src/rule.ts::OptionalRule::type`

The `OPTIONAL` tag that identifies an optional rule in the discriminated union.

### `packages/model/src/rule.ts::PrecRule::content`

The rule the precedence applies to.

### `packages/model/src/rule.ts::PrecRule::type`

The `PREC` tag that identifies a precedence rule in the discriminated union.

### `packages/model/src/rule.ts::PrecRule::value`

The precedence level, a number or a name the parser resolves.

### `packages/model/src/rule.ts::PrecLeftRule::content`

The rule the left-associative precedence applies to.

### `packages/model/src/rule.ts::PrecLeftRule::type`

The `PREC_LEFT` tag that identifies a left-associative precedence rule in the discriminated union.

### `packages/model/src/rule.ts::PrecLeftRule::value`

The precedence level, a number or a name the parser resolves, applied with left associativity.

### `packages/model/src/rule.ts::PrecRightRule::content`

The rule the right-associative precedence applies to.

### `packages/model/src/rule.ts::PrecRightRule::type`

The `PREC_RIGHT` tag that identifies a right-associative precedence rule in the discriminated union.

### `packages/model/src/rule.ts::PrecRightRule::value`

The precedence level, a number or a name the parser resolves, applied with right associativity.

### `packages/model/src/rule.ts::PrecDynamicRule::content`

The rule the dynamic precedence applies to.

### `packages/model/src/rule.ts::PrecDynamicRule::type`

The `PREC_DYNAMIC` tag that identifies a dynamic-precedence rule in the discriminated union.

### `packages/model/src/rule.ts::PrecDynamicRule::value`

The numeric dynamic precedence the parser uses to resolve conflicts at run time. Unlike the other precedence arms, it is always a number.

### `packages/model/src/rule.ts::Repeat1Rule::leading`

Whether a separator is required before the first element: `mandatory` or `optional`. Set on the evaluate-phase arm only.

### `packages/model/src/rule.ts::Repeat1Rule::trailing`

Whether a separator is required after the last element: `mandatory` or `optional`. Set on the evaluate-phase arm only.

### `packages/model/src/rule.ts::RepeatRule::leading`

Whether a separator is required before the first element: `mandatory` or `optional`. Set on the evaluate-phase arm only.

### `packages/model/src/rule.ts::RepeatRule::trailing`

Whether a separator is required after the last element: `mandatory` or `optional`. Set on the evaluate-phase arm only.

### `packages/model/src/rule.ts::ReservedRule::content`

The rule matched within the reserved-word context named by `context_name`.

### `packages/model/src/rule.ts::ReservedRule::context_name`

The name of the reserved-word context the rule is checked against. The canonical rules attach it as the word-set name.

### `packages/model/src/rule.ts::ReservedRule::type`

The `RESERVED` tag that identifies a reserved-word rule in the discriminated union.

### `packages/model/src/rule.ts::TokenRule::content`

The rule the token wraps. Its matched text is one lexical token.

### `packages/model/src/rule.ts::TokenRule::type`

The `TOKEN` tag that identifies a token rule in the discriminated union.

### `packages/model/src/rule.ts::Repeat1Rule::content`

The element repeated one or more times.

### `packages/model/src/rule.ts::Repeat1Rule::separator`

The separator between elements. A `RuleSeparator` in the link phase and a plain string in the evaluate phase.

### `packages/model/src/rule.ts::Repeat1Rule::type`

The `REPEAT1` tag that identifies a one-or-more repeat in the discriminated union.

### `packages/model/src/rule.ts::RepeatRule::content`

The element repeated zero or more times.

### `packages/model/src/rule.ts::RepeatRule::separator`

The separator between elements. A `RuleSeparator` in the link phase and a plain string in the evaluate phase.

### `packages/model/src/rule.ts::RepeatRule::type`

The `REPEAT` tag that identifies a zero-or-more repeat in the discriminated union.

### `packages/model/src/rule.ts::TokenRule::immediate`

Whether the token must match with no extras before it. Required in the link phase and optional in the evaluate phase.

### `packages/model/src/rule.ts::StringRule::canonical`

The canonical spelling of the string, when it differs from its value.

### `packages/model/src/rule.ts::StringRule::escape`

The escape text of the string, when it has one.

### `packages/model/src/rule.ts::StringRule::interpolating`

`true` when the string's text interpolates rather than being literal.

### `packages/model/src/rule.ts::StringRule::readOnly`

`true` when the string is read but never built.

### `packages/model/src/rule.ts::StringRule::singleLine`

`true` when the string is confined to one line.

### `packages/model/src/rule.ts::RuleBase::spelledFields`

The fields simplify stripped from under the rule because each held one fixed word beside a slot, by the kind that spells each (java's `qualified_super`: `{ field: 'super' }`). The field is no slot of the kind, so this is the one record that the form spells it. It is set through `dsl/rule-attrs.ts::withSpelledFields` and read through `spelledFieldsWithin`.

### `packages/model/src/rule.ts::Placement`

The fact that a narrow placed this string or alias at a site through a supertype: the kind the narrow is reported on (`ownerKind`), the entry's name (`entry`) and the outermost supertype. It is kept in the rule's annotation bag, so it travels with the node and reaches `grammar.json`.

### `packages/model/src/rule.ts::RuleSeparator::finalKinds`

The kinds only a list's last element takes. Link stamps it from the recognizer (`SeparatedListBodyInfo::finalKinds`) on a list whose element rule is its last position's; slot derivation reads it into the element slot's final seat (`finalSeatValuesOf`).

### `packages/model/src/rule.ts::RuleSeparator::singleElementNeedsLeading`

Set on a separator whose lead is optional, where one item always takes it: `| A` beside `A | B`. A fold's display alone has it, from kinds that divide so (`alias-envelopes.ts::withOptionalLead`), and slot derivation reads it into `AssembledNonterminal.singleElementNeedsLeading`.

### `packages/model/src/rule.ts::RuleSeparator::singleElementNoTrailingKinds`

The kinds a terminated list writes alone, with no separator after a single element of one of them. Link stamps it from the recognizer (`SeparatedListBodyInfo::singleElementNoTrailingKinds`); `AssembledList::singleElementNoTrailingKinds` reads it.

### `packages/model/src/rule.ts::RuleSeparator::lastElementNoTrailingKinds`

The kinds that end a list with no separator after them, though the list may write one after any other last element. Link stamps it from the recognizer (`SeparatedListBodyInfo::lastElementNoTrailingKinds`); `AssembledList::lastElementNoTrailingKinds` reads it.

### `packages/model/src/rule-annotations-brand.ts::RuleAnnotations`

The opaque bag of the facts the DSL records on a rule. A rule pass carries it and never reads it; the only key a pass can read is `hoisted`, until the hoisted groups leave the bag. The shape is `RuleAnnotationsShape`, read through `readAnnotations` and written through `makeAnnotations`.

### `packages/model/src/hash.ts::REGENERATE_BINDINGS_COMMAND`

The command that writes every `grammar.bindings.ts`. The module's banner and the stale-bindings refusal both name it.

### `packages/model/src/grammar-diagnostics.ts::isExpectedDiagnostic`

Is `ownerKind` floor-listed for `code` in the grammar's own `expectDiagnostics:` block (threaded through
`RawGrammar.expectDiagnostics`)? A floor is per code and per owner: an owner listed for one code still blocks on
another. The gate (`blockedRecords`) is its one caller, so a floor applies in exactly one place; records carry
their code's intrinsic `canProceed`.

### `packages/model/src/grammar-diagnostics.ts::DiagnosticFloors`

A grammar's `expectDiagnostics` map, code to floor-listed owner kinds, as the gate reads it.

### `packages/model/src/grammar-diagnostics.ts::blockedRecords`

The gate's verdict: the records with `canProceed: false` whose code the caller does not allow and whose owner is
not floor-listed for that code (`isExpectedDiagnostic`). The one place a floor or an allowed code applies.

### `packages/model/src/pattern-automaton.ts::CodeRange`

An inclusive range of Unicode code points, `[lo, hi]`.

### `packages/model/src/pattern-automaton.ts::MAX_CODE_POINT`

The last Unicode code point, `0x10FFFF`: the top of every `CharSet`.

### `packages/model/src/pattern-automaton.ts::CharSet`

An exact set of code points held as sorted, disjoint, non-adjacent `CodeRange`s. The constructor is private, so every set is built normalised through `of`; `EMPTY` and `ALL` are the two bounds. Sets are exact rather than sampled, which is what lets the automaton answer questions such as "does this state accept every character of a line" with a proof instead of a probe.

### `packages/model/src/pattern-automaton.ts::DfaEdge`

A DFA transition: the set of code points it reads and the state it leads to.

### `packages/model/src/pattern-automaton.ts::DfaState`

A DFA state: whether it accepts, and its outgoing edges, whose sets are disjoint.

### `packages/model/src/pattern-automaton.ts::PatternDfa`

A deterministic automaton for a pattern, state 0 the start. It accepts exactly the texts that the pattern's anchored JavaScript regex (`anchoredLeafRegex`) accepts; a test checks this on every pattern of every grammar, both in `grammar.json` and in the node map's rules (render-only rules included). `[]` is empty and `[^]` is every code point, as in JavaScript.

### `packages/model/src/node-map.ts::storageKeyOf`

A slot's storage key: its storage name with a leading `_`. The slot's `storageKey` getter and the readers of `node-model.json5` (whose slot `name` is the storage name) both derive it here.

### `packages/model/src/pattern-automaton.ts::shortestAccepted`

The shortest text a pattern accepts, found breadth-first. The test emitter spells a delimiter leaf's sample with it, so a generated test pairs the shortest start with the shortest end (`"` with `"`, `r"` with `"`).

### `packages/model/src/upstream-file-types.ts::NO_FILE_TYPES`

The file types of a grammar built outside a grammar package (a test's synthetic grammar or fixture): none. A grammar package always declares its own, through `evaluatePackage`; an analysis of a real package that passed none would build a model that disagrees with the generator's about the language.

### `packages/model/src/rule-catalog.ts::ruleIdOwner`

The source kind a rule id was minted under, decoded; the other inverse of `createRuleId`.

### `packages/model/src/variant.ts::isBlankVariantName`

The one test for a blank variant name, the name of the default variant that has no name of its own. The ir namespace, the guards, the seats, the entry rows and the sub-factories skip a variant it holds for, while the parent still builds it.

### `packages/model/src/spacing.ts::INDENT_TEXT`

The literal text of the `indent` whitespace kind: the core writer's INDENT
mark (U+FDD0) followed by a newline — "go one level deeper, then break".
`indent()` in a grammar's `visibleExternals` is `string(INDENT_TEXT)`, so
`_indent` is a fixed-text token like every other whitespace kind, and the
render crate's `spacing_text` table carries the mark itself rather than a
core constant.

### `packages/model/src/spacing.ts::DEDENT_TEXT`

The literal text of the `dedent` whitespace kind: the DEDENT mark (U+FDD1)
and a newline. `dedent()` is `string(DEDENT_TEXT)`.

### `packages/model/src/node-model.ts::TokenInteriorShape`

The structure of a token's text: its anchored regular expression and the slots its groups fill, each with its property and whether it is a flag. It stands on each kind whose text carries fixed parts, flags or enums around its content, and the tools read it to compare two spellings of one token.

### `packages/model/src/node-model.ts::ReparseHostsShape`

A grammar's `reparseHosts` block with its defaults resolved: the host templates, the order in which supertypes are tried and the gated kinds. A grammar without the block has `null`. A python expression host is written `_ = (…)`, because python allows a line break inside an expression only within brackets: a fragment read inside brackets, such as a `concatenated_string` whose strings sit on separate lines, is valid only in a bracketed context, and the parentheses supply it while the reparsed node at the fragment's offset is still the fragment.

### `packages/model/src/reparse-hosts.ts::ReparseHostsConfig`

The grammar's `reparseHosts` block: a template per supertype or kind whose `$r` hole takes rendered text so it parses as a whole file, the priority order between reachable supertype hosts, and the kinds whose own host applies only when a variant is adopted. It passes through wire, evaluate and generate untouched and is emitted as data; the validator and the delimiter check both read it.

### `packages/model/src/reparse-hosts.ts::assertReparseHostKeys`

Every key in the `reparseHosts` block's `hosts`, `priority` and `gated` must name a kind of the grammar, or generation throws naming each unknown key and the list it sits in. A kind is a name in the node map or in the kind-id catalog, by its kind name or its parse (display) name, so a hidden supertype (`_simple_statement`) and an aliased kind (`lhs_expression`) both count. A host looked up by an unknown key never matches anything, so a misspelled key silently excluded every candidate that depended on it from the reparse lanes; the check makes that a generation error. The shared default `priority` is not checked: it lists names common to the grammars and a grammar that lacks one of them simply has no host reached through it.

### `packages/model/src/rule-patterns.ts::isParserHiddenName`

```text
/**
 * The parser's own hiddenness rule: a symbol name beginning with `_`. The
 * DSL-phase answer to "the parser hides this symbol", used where no parser
 * catalog exists yet (grammar.js runs before parser.c is generated):
 * `selfReferentialFoldOf` reads it on a self-reference's name, and
 * `parserHiddenOf` falls back to it for a name with no catalog row. Distinct from
 * `RuleBase.hidden` (semmetree's own PUBLISHED visibility fact, stamped by
 * link from the parser catalog): a
 * symbol occurrence is parser-hidden purely by its name, independent of
 * whatever visibility semmetree later publishes the rule under.
 */
```

### `packages/model/src/rule-patterns.ts::GrammarRecord`

A grammar, a rule or any grammar sub-record as untyped JSON-like data. The bind functions and the effect table take the evaluated grammar this way, since they run on what `grammar()` returned, before semmetree types any of it. The grammar bindings walk the base grammar as the same type.

### `packages/model/src/rule-patterns.ts::isRecord`

A grammar value that is a record (a rule, or a map of rules or names), not an array or a scalar. The bind functions, the effect table and the grammar bindings walk rules with it.

### `packages/model/src/rule-patterns.ts::fieldNames`

Every field name a rule uses, at any depth.

### `packages/model/src/rule-patterns.ts::ParserHiddenName`

A rule name the parser hides, as a template-literal type: one that begins with `_`. The type-level twin of `isParserHiddenName`. `grammar-shapes/path-type.ts::KindMatches` enters a rule a path reaches only when its name is one, as the walker enters hidden rules.

### `packages/model/src/symbol-table.ts::findEntryForKindName`

```text
/**
 * THE kind-name resolution chain — for callers holding a KIND / RULE NAME
 * (never a bare literal token text; those go through
 * {@link findEntryForLiteralText}).
 *
 * 1. Exact catalog key (the canonical case).
 * 2. `_`-prefixed key — visible variant-child kinds emitted from hidden
 *    alias sources (`closure_expression_expr` → `_closure_expression_expr`).
 * 3. ANON-scoped symbolName — anonymous tokens whose display string differs
 *    from their key (`anon_sym_PLUS` → key `plus`, symbolName `"+"`).
 *    Anon-scoping is load-bearing: a general symbolName match at this
 *    position caused the `_as_pattern` shadowing bug (hidden `_as_pattern`
 *    symbolName `"as_pattern"` shadowing the real `as_pattern` entry).
 * 4. Named symbolName — hidden NAMED compound tokens whose display string
 *    is not a valid key spelling (`sym__is_not` → key `_is_not`, symbolName
 *    `"is not"`). Ordered AFTER the anon step so an anon twin always wins
 *    for texts both could match; reachable only when steps 1-3 all miss.
 */
```

#### body

```text
An `alias_sym` row is never claimed by an exact parser-name match: its
parser name is `_<display>`, which collides with hidden rules and minted
content unions of that name. The row resolves only through its display name.
modelKindOfEntry (kind-discriminant.ts) is the inverse.

The exclusion covers the exact-name step only: the symbol-name steps (3, 4)
still return an alias row whose display string matches. A caller that must
never land on another kind's row resolves through `findOwnKindEntry`
(kind-discriminant.ts), which keeps this chain's answer only when its
`modelKindOfEntry` is the requested kind.
```

### `packages/model/src/symbol-table.ts::findAnonEntryForLiteralText`

```text
/**
 * The ANONYMOUS token whose verbatim literal text (`literalText`, never
 * `symbolName` — that is the parser's display name, which for an aliased
 * anon token differs from the text it lexes) is exactly this string, or
 * `undefined`. The strict half of the literal-text chain: it answers "does
 * the grammar already lex this text as an anonymous token?" and never falls
 * back to the kind-name chain.
 *
 * Callers deciding whether a literal-text spelling already HAS an identity
 * must use this rather than {@link findEntryForLiteralText} — the fallback
 * there matches named symbols too, so a scanner symbol whose name happens to
 * read as text (`_template_chars`) would answer yes and lose its own rule.
 */
```

### `packages/model/src/symbol-table.ts::findEntryForLiteralText`

```text
/**
 * THE literal-text resolution chain — for callers holding a LITERAL TOKEN
 * TEXT (a `STRING` rule's value / enum member text), matched against each
 * entry's `literalText` (its verbatim text, distinct from `symbolName`, the
 * parser's display name). The anon-scoped match runs FIRST: the caller holds
 * a literal, so the anonymous token is the correct identity even when a
 * NAMED rule shares the spelling (python's `'type'` keyword vs the `type`
 * rule). Falls back to the literal-rule chain for literals with no anon
 * twin — a named rule whose body is exactly a bare STRING or an unnamed
 * ALIAS (rust `'crate'`/`'self'`, python's `'is not'`/`'not in'`). The last
 * arm is the lexical fact: a terminal row carrying `literalText` is a string
 * token whatever its namedness, which catches a token every use aliases to a
 * named kind (regex `'\-'` under `alias('\-', $.identity_escape)`): tree-sitter
 * stamps it `.named`, so it has no `anon` and the first arm misses it.
 */
```

### `packages/model/src/symbol-table.ts::KindEntryLike`

```text
/**
 * Minimal structural shape shared by every catalog-entry type that the kind
 * resolution chain operates on (`GeneratedKindEntry` here, `KindEnumEntry`
 * in emitters/kind-discriminant.ts). There is exactly ONE resolution chain
 * pair in the codebase: two chains whose scopes disagree would resolve an
 * anonymous token and a same-spelled named rule to different kinds.
 */
```

`aliasedNonTerminal` is the parser's fact that some `alias()` shows the nonterminal under another name; `isAliasedHiddenStorage` reads it.

### `packages/model/src/symbol-table.ts::isRenamedEntry`

Whether a catalog row is a hidden rule the parser shows under another name: not an alias, anonymous or literal row, not declared in the grammar's `visibleExternals` (`visibleExternal`, so a declared whitespace external keeps its own kind), visible in the parser, not an alias fold (`parseId` unset, so its `symbolName` is its own symbol's), its `symbolName` differs from its grammar name, and every other visible row that carries that tree name (`visibleRowsNamed`) is a copy of it (`copyOf`). Such a row's model kind is its tree name. A copy shown under its source's shown name so leaves that name to the source, which is what lets the copy fold into it.

### `packages/model/src/symbol-table.ts::visibleRowsNamed`

The visible, named rows that show a tree name, grouped once per entry list (cached by list identity).

### `packages/model/src/symbol-table.ts::modelKindOfEntry`

The model kind a catalog row names: an alias row's display name, a renamed row's tree name (`isRenamedEntry`), otherwise its grammar name. The inverse of `findEntryForKindName`; the id → name tables and the `TSKindId` member names read it so both directions agree.

### `packages/model/src/symbol-table.ts::findOwnKindEntry`

The catalog row whose model kind is exactly `kind` (`findEntryForKindName`, then `modelKindOfEntry` must agree), or `undefined` for a name with no row. Whether any row owns `kind` is one lookup in a per-catalog `modelKind → row` index (`modelKindOwner`), so a rowless name returns without scanning the catalog. A kind that some row names as its model kind but that the resolution chain misses throws: a rowless fallback (the leading-underscore name rule) is only for synthetic grammars and semmetree mints, never for a kind the catalog owns.

### `packages/model/src/symbol-table.ts::modelKindOwner`

The first catalog row whose `modelKindOfEntry` is `kind`, from an index built once per catalog array and cached in a WeakMap keyed by that array (the same scheme as `visibleRowsNamed`).

### `packages/model/src/symbol-table.ts::treeNameOf`

The name a kind entry carries in the parse tree.

### `packages/model/src/annotations.ts::readAnnotations`

The rule's annotation bag, or `undefined` when it has none. The one read of the bag for every phase that may branch on a fact the DSL layer recorded.

### `packages/model/src/annotations.ts::RuleAnnotationsShape`

The facts the opaque rule bag holds, one key per fact: how a field, a symbol reference or an alias arose, where a narrow placed a node, a variant's label and owner, which step made the label, the default arm, the flattened parent, the token form, the empty-choice records and whether a group is hoisted. Only the DSL, diagnostics, assembly and the emitters read it.

### `packages/model/src/annotations.ts::AnnotatedRule`

What the annotation readers take: any view of a rule, by its `type` and `annotations`. A model node has neither, so passing one fails to type-check where a parameter typed `unknown` would answer `undefined`.

### `packages/model/src/render-body.ts::concat`

Flattens its inputs and merges adjacent literal text, so two bodies that
print the same compare equal node for node; every other node stays its own
node.

### `packages/model/src/from.ts::TextKindCheck`

One text kind's bare-text check: `values` for a fixed-text kind, `pattern` for a pattern, interior or alias-of-pattern kind. `buildLeafRegistryEntries` builds it and prints the registry row from it; the `text-kind-overlap` tool reads the same checks.

### `packages/model/src/from.ts::textCheckAccepts`

Whether a `TextKindCheck` accepts a text: membership in `values`, else a test of `pattern`. It is the build-time mirror of the emitted `_resolveBareText` row test.

### `packages/model/src/node-model-read.ts::valueNameOf`

A value's grammar kind: its `name`, or its `parseKind` where the record omits `name` because the two are equal (`serializeValue`).

### `packages/model/src/node-model-read.ts::slotKindsOf`

The kinds a slot holds: the distinct names (`valueNameOf`) of its node-reference values, in value order. The record stores no separate kind list.

### `packages/model/src/grammars.ts::BASE_ENTRY`

The per-package file that names the upstream grammar (`base.ts`). It is the
one place a grammar's upstream package is written down: `grammar.smtree.ts`
imports the base from it, and the shape emitter reads its `import raw from
'<upstream grammar.js>'` line to find the matching `src/grammar.json`, so a
grammar's runtime base and its type-level shape cannot name different sources.
`base.ts` is loaded by Node type stripping (through tree-sitter's grammar
run), so it holds only erasable syntax. It is a source input of the
generated manifest (`grammarSourceInputs`).

### `packages/model/src/grammars.ts::GRAMMAR_TSCONFIG`

Each grammar package's type-check config for its entry. It extends the root config of the same name, which turns on `erasableSyntaxOnly`, and includes only the entry, so the check covers exactly the files tree-sitter loads through Node's type stripping. The root config also turns `noUncheckedIndexedAccess` off: `$` is a proxy that answers every rule name, and some names exist only through `$` itself (alias targets and supertypes the config mints), so the DSL symbol types carry a string index fallback that the flag would type `| undefined`.

### `packages/model/src/grammars.ts::GRAMMAR_TYPECHECK_SCRIPT`

The package script that type-checks the entry with `GRAMMAR_TSCONFIG`. It stays out of `type-check`, because a grammar may carry errors up to its recorded ceiling.

### `packages/model/src/grammars.ts::GRAMMAR_TYPECHECK_CEILING`

Each grammar package's type-check ceiling: a file-to-maximum map in the same shape as `examples/generated-typecheck-ceiling.json`. An entry is a count, or a `{ max, issue }` pair for errors a tracking issue owns. The grammar type-check ratchet fails above a ceiling; a count below it lowers the ceiling in the same change.

### `packages/model/src/grammars.ts::upstreamPackage`

The dependency name a grammar package declares for its upstream tree-sitter grammar: `tree-sitter-<name>`. A grammar whose upstream publishes under another name (or not on npm) declares it under this name with an `npm:` alias or a git spec.

### `packages/model/src/grammars.ts::UPSTREAM_WASM`

The upstream judge's file name in a grammar's `.smtree` directory, shared by the regen that writes it and the validators that read it.

### `packages/model/src/grammars.ts::GRAMMAR_ENTRY`

The file name of a package's authored layer, layer 1, and the marker that makes a directory under `packages/` a grammar package (`grammarPackages`).

### `packages/model/src/grammars.ts::BINDINGS_MODULE`

The file name of a package's generated layer, beside its `grammar.smtree.ts`. `bindings-inventory --write` writes it from `bindings.scm` and the vocabulary (`bindings/module.ts::printBindingsModule`); where it exists it is the package's top layer.

### `packages/model/src/grammars.ts::GRAMMAR_LAYERS`

The layers a package's grammar is evaluated at: `semmetree`, the authored layer 1, and `top`, the layer tree-sitter and codegen build from. Each names one file (`layerPath`), so choosing a layer is choosing the file to import; nothing in the environment changes what a file evaluates to.

### `packages/model/src/grammars.ts::NATIVE_LOADER`

The loader's file name. It is CommonJS (`.cjs`) because the grammar package is an ES module package and napi's loader is written with `require`; `backend.ts` loads it through `createRequire`.

### `packages/model/src/grammars.ts::NATIVE_TARGETS`

The targets a release ships a binary for. One list feeds the crate manifest's `napi.targets` and the release pack check, so a target cannot be declared in one and forgotten in the other.

### `packages/model/src/grammars.ts::NODE_ENGINES`

The oldest Node every package declares in `engines.node`, the generated and bootstrapped manifests included.

### `packages/model/src/grammars.ts::BUN_ENGINES`

The oldest Bun every package declares in `engines.bun`, beside `NODE_ENGINES`: the oldest version semmetree is tested on.

### `packages/model/src/grammars.ts::grammarTypePrefix`

The prefix generated TypeScript type names take from a grammar's name: its first letter capitalized (`rust` → `Rust`, `typescript` → `Typescript`), as in `RustNode`, `RustAPI` and the upstream tree-sitter config's `camelcase`. Unlike `grammarDisplayName` it reads no manifest, so every type name stays stable whatever display name a package declares.

### `packages/model/src/grammars.ts::languageApiName`

The name of a grammar's language API type, `<Prefix>API` (`RustAPI`, `TypescriptAPI`), from the same type prefix as the grammar's node union (`RustNode`). The engine and index emitters declare and export it under this name; bootstrap's `LanguageApis` entry imports it by the same name.

### `packages/model/src/grammars.ts::PORTABLE_TABLE_FILE`

Where a grammar package keeps its portable build table, beside the generated build module: `portable/table.ts`. The build hook's loader, the tools' delimiter spellings and the grammar-internals module list read the table there.

### `packages/model/src/grammars.ts::PORTABLE_PROJECT_FILE`

Where a grammar package keeps its generated portable reader, beside the build module: `portable/project.ts`. It is written after the read table and the build table, which its input is made from, and a grammar with no portable table has none.

### `packages/model/src/portable-read-table.ts::PortableReadTable`

How a grammar's nodes read as vocabulary paths: the kinds of each path, each kind's read entries in read order, the facts its container spells, the text of each fixed kind, the literal kinds (whose text is a value and not a word of the language), the modifier plans of each kind and slot, and the plans of the values each kind's path keeps (`pathValues`). Codegen writes it to `.smtree/portable-read-table.json` beside the build table, emits the path, guard, query and reader modules from it, and tools and tests read it. Nothing a package ships reads it.

### `packages/model/src/portable-read-table.ts::PortablePath`

The kinds read at or under a path; the `$path`s of the structures its guard holds for (`structurePaths`, as `structurePathsAt` states them); whether the path is a namespace or an alias, which name no kind of their own; and what the aliases the language holds there reach.

### `packages/model/src/portable-read-table.ts::PortableReadEntry`

One claim on a kind: the path it reads as, the kinds that must enclose the node, nearest first (`null` for any), the conditions that must all hold, and the paths it refines.

### `packages/model/src/portable-read-table.ts::PortableCondition`

One condition of a read entry: `up` parents out from the node (0 is the node itself), the `via` steps reached from there, and the plan that must hold over what they reach.

### `packages/model/src/portable-read-table.ts::ModifierPlans`

The plan of each modifier a kind declares, `null` for one that depends on the node's context.

### `packages/model/src/portable-read-table.ts::SlotModifierTests`

How each slot of a kind, by accessor, tests each modifier the kinds it holds declare.

### `packages/model/src/grammars.ts::PORTABLE_IS_FILE`

Where a grammar package keeps its portable guards and kinds: `portable/is.ts`, which its descriptor imports.

### `packages/model/src/grammars.ts::PORTABLE_STRUCTURES_FILE`

Where a grammar package keeps the tests of structures its portable surface adds to its guards: `portable/structures.ts`. It is written with the guards module, from the same input, and a grammar with no portable table has none.

### `packages/model/src/grammars.ts::PORTABLE_QUERY_FILE`

Where a grammar package keeps what its queries ask of the vocabulary: `portable/query.ts`, which its `api.ts` imports.

### `packages/model/src/grammars.ts::PORTABLE_READ_TABLE_FILE`

The file in `.smtree` that holds a grammar's read table (`PortableReadTable`).

### `packages/model/src/grammars.ts::PORTABLE_PATHS_FILE`

Where a grammar package keeps the generated functions that name a node's vocabulary path: `portable/paths.ts`, which the generated reader and guards import.

### `packages/model/src/grammars.ts::GRAMMAR_SHAPE_EMIT_SCRIPT`

The script that writes a grammar's shape and upstream declaration, relative to the repository root. It takes grammar names as arguments (`shapePackages`).

### `packages/model/src/grammars.ts::REFUSED_WORDS_FILE`

The generated module of a grammar's refused words, relative to its package.

### `packages/model/src/native-binary-freshness.ts::NativeProfile`

The cargo profile a binary was built under: `release` (fat LTO; CI and publishing), `gate` (optimized without LTO; local generation and validation) or `dev` (debug).

### `packages/model/src/evaluate-for-derivation.ts::canonical`

```text
A value with every object's keys sorted and every Map and Set as sorted
entries, so its JSON depends only on content, not on insertion order.

It throws on a value that JSON would drop or turn into null: a function, a
bigint, a non-finite number, an object that is not plain (a Date, a RegExp,
a class instance), and an undefined element of an array, Map or Set. Two
values still read alike when one has an undefined member and the other
lacks it, or when one holds a Set or Map and the other holds the same
sorted entries in an array.
```

### `packages/model/src/evaluate-for-derivation.ts::canonicalElement`

```text
The canonical form of an element of an array, Map or Set. It throws on
undefined, which JSON would print as null.
```

### `packages/model/src/evaluate-for-derivation.ts::byJson`

```text
Orders two canonical values by their JSON text.
```

### `packages/model/src/evaluate-for-derivation.ts::unprintable`

Throws that the value has no canonical JSON form. `canonical()` calls it for a value that JSON would drop or turn into null (functions, bigints, non-finite numbers, non-plain objects, undefined array elements). Why: a snapshot or a conflict hash must not flatten such a value silently.

### `packages/model/src/rule-catalog.ts::RULE_ID_SCHEME`

The prefix of every rule id. The owner kind follows it, URI-encoded, up to the next `:`, so `ruleIdOwner` and the functions codegen builds and reads ids with slice at the same place.

### `packages/model/src/render-body.ts::armOf`

The join arm of a body node: `undefined` when neither side joins, so a node with no join carries no `join` key. `ends` are the last characters after which the `next` side applies. An arm without them applies after every token, and an arm without `next` drops them.

### `packages/model/src/render-body.ts::bothArms`

Two join arms as one: the sides of both and the `ends` of both. When one of them has `next` for every token, so has the result.

### `packages/model/src/pattern-automaton.ts::lowestCode`

The first code point of a set, the pick that makes `shortestPathFrom` answer the lowest of the shortest strings.

### `packages/model/src/pattern-automaton.ts::shortestPathFrom`

A shortest string that leads from `start` to an accepting state, found breadth first, or `undefined` when none is reachable. `pick` chooses the character written for each edge, so a caller can ask for the lowest code point or for a printable one.

### `packages/model/src/path-facts.ts::kindOfPath`

The part of a path that names its kind, as `pathHasFacts` reads it: the root segment, the namespaces after it and the segment that names the kind. What follows are facts.

### `packages/model/src/path-facts.ts::pathHasFacts`

Whether a read path names every fact in a guard path, given the vocabulary's namespaces: the guard's kind matches, that is its root segment, any namespaces after the root and the segment that names the kind, and each remaining whole segment occurs in order, allowing other refinement facts between them. So `declaration.member.signature` does not read `declaration.member.method.signature`, a namespace guard such as `declaration.member` reads every kind beneath it, and a path with several modifiers has the facts of each path holding some of them in order. A fact that is the second half of one of `nestedValues` counts only when the guard names the first half too: `.protected` doesn't read `.private.protected`, which is one access level. A claim's `refines` stamp leaves `nestedValues` out, since the claim of `private protected` tests everything the claim of `protected` tests. An absent read path matches nothing. Common's run time asks it over the generated `vocabularyNamespaces` (`portablePathHasFacts`); codegen's bindings ask it over `Vocabulary.namespaces` for a kind's read entries' `refines` stamp (`stampRefinements`) and a claim's base (`basePathOf`). It imports nothing, so the pinned reader and the pinned type program read it from the checkout.

### `packages/model/src/portable-table.ts::textBuilt`

Whether a build arm builds its kind as text, given the portable build table.

### `packages/model/src/portable-table.ts::takesTextValue`

Whether a build arm accepts a text value: the arm carries `content`, or the arm is text-built.

### `packages/model/src/portable-table.ts::readsEmptyWhenAbsent`

Whether an absent slot of a path builds as the empty list: every arm of the path routes the slot, every route of it is a list (`list`), and no arm keeps a missing container of it apart (`keptApart`). That is what the read gives such a slot, `[]` whether or not its container is there, so a build takes the absent slot as `[]`: the build's arm pick counts it as stated, and its slot function is given `[]` for it. The generated build reads the same slots from its emit input (`PortableEmitInput::readsEmptyWhenAbsent`): its presence tests don't require them, and neither build's refusal names them as needed (`noFormBuildsError`). Where some arm of the path has no route for the slot, absence picks that arm, as the read keeps rust's `mod m;` apart from `mod m {}`; where the container is kept apart, an absent slot leaves it out.

### `packages/model/src/portable-table.ts::keptApart`

Whether a read of a slot keeps a missing container apart from an empty one, over all the routes one arm has to it: some route is stamped `emptyContainer`, and no route without the stamp repeats its items. Where such a plain route stands beside the stamped one, the list is there whether or not the container is, so its absence is `[]`: java's enum reads its `members` from the constants and from the declarations after the `;`, and `enum E {}` and `enum E { ; }` both have none. A plain route that holds one item doesn't settle it: an `if` without an `else` has no `alternative`, though an `else if` reaches the slot by a route of its own.

### `packages/model/src/portable-table.ts::emptyListsKeptApart`

The list slots of one path whose `[]` this grammar tells apart from no slot, so that there `[]` says a part is written. A slot is named when one arm's routes to it are all lists, and either the arm keeps a missing container of it apart (`keptApart`), or the list can be written with no items (`emptiable`) and another arm is the same form without it: it routes the same other slots, holding kinds in common, and takes no text. That second case is python's `@cache` beside `@cache()`. Two arms that differ in more than the list are two forms, not one code with and without a part, so java's `this(x)`, which has `typeArguments`, says nothing about `f(x)`. A list a surrounding node holds (`heldSlots`) is not named by the second case, since the arm without a route reads it too.

### `packages/model/src/portable-table.ts::readableModifiers`

The flags a read can state on an arm's structure: those the arm builds (`builtFlags`), minus any whose step `carriesNode`. A node where one of those holds is kept whole, because its source text is part of its value. The read and the exact read types both take the set from here, so a kept node is always admitted at its seat.

### `packages/model/src/portable-table.ts::nameRefusedWords`

Names word lists. A list equal to a known one gets that one's name, a new one the next free `refusedWords<n>`. The strict builders, the loose builders and the portable table name their lists here, so a module holds each list once.

### `packages/model/src/portable-table.ts::builtSteps`

The steps of a route or a preset that a build fills: every step but a `flatten` one. A flattened step's kind has no builder, so its holder takes the next step's key in its own input. The build's frames descend through these steps, and the build table's route-conflict check compares them. The generated build's emitter keeps the same one-line filter for a preset's steps, since the pinned emitter imports nothing from `@semmetree/common`; the generated-build parity test holds the two equal.

### `packages/model/src/portable-table.ts::TextPick`

The pick test that chooses an arm by the text of one of its slots, `{ slot, texts }`.

### `packages/model/src/portable-table.ts::textPickOf`

An arm's text pick, or `undefined` for an arm chosen without one.

### `packages/model/src/portable-table.ts::PortableCallShape`

The shape of a builder's call: config, spread, text, constant, nullary, direct, elements, forwarded or placed. A `constant` entry is a value (a leaf's kind id); a `nullary` entry is a call that takes no arguments (a compound with no slots).

### `packages/model/src/portable-table.ts::PortableMountCall`

How a mount is called: none, holder, child, merge, keyed or keyedArgs.

### `packages/model/src/portable-table.ts::PortableKeyedMount`

A keyed mount: its call, its key, the shape of its seats, and an outer keyed mount it sits in.

### `packages/model/src/portable-table.ts::PortableKeyedMount::call`

The keyed call form.

### `packages/model/src/portable-table.ts::PortableKeyedMount::key`

The key the mount is stored under.

### `packages/model/src/portable-table.ts::PortableKeyedMount::seats`

The call shape of the mount's seats.

### `packages/model/src/portable-table.ts::PortableKeyedMount::outer`

The outer keyed mount, when this one sits in another.

### `packages/model/src/portable-table.ts::PortableMount`

A mount: a keyed call with its key and the outer keyed mount it sits in.

### `packages/model/src/portable-table.ts::PortableMount::call`

The keyed call form.

### `packages/model/src/portable-table.ts::PortableMount::key`

The key the mount is stored under.

### `packages/model/src/portable-table.ts::PortableMount::outer`

The outer keyed mount, when this one sits in another.

### `packages/model/src/portable-table.ts::PortableSlotStep`

One step into a slot: its key, its builder, whether it is optional, and any mount.

### `packages/model/src/portable-table.ts::PortableSlotStep::key`

The key of the step.

### `packages/model/src/portable-table.ts::PortableSlotStep::builder`

The builder the step uses.

### `packages/model/src/portable-table.ts::PortableSlotStep::optional`

Whether the step is optional.

### `packages/model/src/portable-table.ts::PortableSlotStep::mounted`

The mount the step carries.

### `packages/model/src/portable-table.ts::PortableContainer`

A container step: its builder, its kind where a read tests it, its key, optionality and mount.

### `packages/model/src/portable-table.ts::PortableContainer::builder`

The container's builder.

### `packages/model/src/portable-table.ts::PortableContainer::kind`

The container's kind, stamped only on the outer container of a seat on a route with `reads`, the one place a read tests it (`readsWhole`). The read keeps such a seat's values whole when the route reads this kind, and otherwise keeps only the values whose own kinds it reads. No other reader asks for a container's kind, so no other container carries it.

### `packages/model/src/portable-table.ts::PortableContainer::key`

The key the container is stored under.

### `packages/model/src/portable-table.ts::PortableContainer::optional`

Whether the container's element slot, the one at `key`, may be left out; it says nothing of the container itself, whose presence is decided by the link that holds it. On a container with another inside it, the element slot holds that inner container, so the inner container may be absent. On the innermost container, the element slot holds the value itself, so for a list it means the list may be empty.

### `packages/model/src/portable-table.ts::PortableContainer::mounted`

The mount the container carries.

### `packages/model/src/portable-table.ts::PortableContainer::terminated`

The container's kind writes nothing before its element and always writes something after it, so a comment leading or trailing the element belongs on the container.

### `packages/model/src/portable-table.ts::PortableSeat`

A seat: the holder and key it sits at, the kinds it takes, its leaf text, and whether it is repeated.

### `packages/model/src/portable-table.ts::PortableSeat::at`

The holder number and key the seat sits at.

### `packages/model/src/portable-table.ts::PortableSeat::kinds`

The kind ids the seat takes.

### `packages/model/src/portable-table.ts::PortableSeat::leaf`

The leaf text the seat takes, when it is a leaf.

### `packages/model/src/portable-table.ts::PortableSeat::within`

The enclosing holders the seat sits within, by number, or null.

### `packages/model/src/portable-table.ts::PortableSeat::many`

Whether the seat takes many values.

### `packages/model/src/portable-table.ts::PortableSlotText`

One test on the text a slot holds, or on the text of its first item (`first`): equal to `text`, or matching `pattern`.

### `packages/model/src/portable-table.ts::PortableReadTexts`

The slot texts that decide whether a node an arm builds reads as the arm's path. The bindings tell some paths of one kind apart only by a text: a Python assignment is `declaration.constant` when its name is in capitals and `declaration.variable` when it is not, and a method whose first parameter is `self` is no `declaration.function`. No type states that, so the build tests the texts and refuses. `own` holds the patterns of the arm's own claim; a text it compares whole picks the arm or is a preset, so it is not repeated here. `others` holds, for each claim that would be read before the arm's, the tests that must not all hold. A test that the arm's own claim makes too is left out, since its build always meets it. A claim of a path beneath the arm's is no other reading, unless that path spells a slot by a template: the text `__a` as the name of a Python method would read back as the name `a` of `declaration.member.method.private_name`.

### `packages/model/src/portable-table.ts::PortableSlotRoute`

One member step: its name, its slot steps, whether it is repeated, its seats and what it requires.

### `packages/model/src/portable-table.ts::PortableSlotRoute::name`

The member name.

### `packages/model/src/portable-table.ts::PortableSlotRoute::steps`

The slot steps the member takes.

### `packages/model/src/portable-table.ts::PortableSlotRoute::multiple`

Whether the member takes many values.

### `packages/model/src/portable-table.ts::PortableSlotRoute::seats`

The call shape of the member's seats.

### `packages/model/src/portable-table.ts::PortableSlotRoute::readsAsList`

The read gives this slot as an array, though the path declares it as one value or a list and `list` is therefore unset. The build still takes either, so only the reader's input turns it into `list` (`projection-input.ts::portableModuleInputsOf`). It is stamped where every route of the kind to the slot holds a list, whether or not the list's container may be left out, and where two routes of one node fill the list together.

### `packages/model/src/portable-table.ts::PortableSlotRoute::requires`

The member sets the member needs present, as lists of names. A build picks its arm by them. A read asks none of them: the node is already of the form that holds the slot, and a needed slot can be there and empty, as the parameters of typescript's `(): T => 1` are.

### `packages/model/src/portable-table.ts::PortablePreset`

A preset: the steps it takes, and its kind, text or builder.

### `packages/model/src/portable-table.ts::PortablePreset::steps`

The slot steps the preset takes.

### `packages/model/src/portable-table.ts::PortablePreset::kind`

The kind id the preset builds, when it has one.

### `packages/model/src/portable-table.ts::PortablePreset::text`

The text the preset builds, when it has one.

### `packages/model/src/portable-table.ts::PortablePreset::builder`

The builder the preset uses.

### `packages/model/src/portable-table.ts::PortableModifierStep`

A flag step: the presets it sets, and the presets it unsets.

### `packages/model/src/portable-table.ts::PortableModifierStep::presets`

The presets the step sets.

### `packages/model/src/portable-table.ts::PortableModifierStep::unset`

The presets the step unsets, when it unsets any.

### `packages/model/src/portable-table.ts::PortablePickTest`

A test that picks a build arm: absent, required, flag, set, member, kinds, text, literal, spelled, variant, value or default.

### `packages/model/src/portable-table.ts::PortablePickTest::absent`

The arm applies when the slot is absent.

### `packages/model/src/portable-table.ts::PortablePickTest::required`

The arm applies when the slot is required.

### `packages/model/src/portable-table.ts::PortablePickTest::modifier`

The arm applies when the flag is set.

### `packages/model/src/portable-table.ts::PortablePickTest::set`

The arm applies when the slot is set.

### `packages/model/src/portable-table.ts::PortablePickTest::slot`

The arm applies when the member is set.

### `packages/model/src/portable-table.ts::PortablePickTest::kinds`

The arm applies to the given kinds: those that any place the arm fills the slot from takes.

### `packages/model/src/portable-table.ts::PortablePickTest::text`

The arm applies to the given text.

### `packages/model/src/portable-table.ts::PortablePickTest::literal`

The arm applies when the structure's value is the arm's literal value, the one a binding declares for its kind: that boolean or number, or a bigint equal to the number.

### `packages/model/src/portable-table.ts::PortablePickTest::variant`

The arm applies to a variant.

### `packages/model/src/portable-table.ts::PortablePickTest::value`

The arm applies to the given value. In a `spelled` test the value is the arm's own: no other arm of the path builds a structure whose `spelled` slot holds it (java's qualified super claims `property: "super"`).

### `packages/model/src/portable-table.ts::PortablePickTest::default`

The arm is the default when no other test applies.

### `packages/model/src/portable-table.ts::PortableBuildArm`

One build arm: the builder or kind it builds, the test that picks it, and the members and flags it sets.

### `packages/model/src/portable-table.ts::PortableBuildArm::kind`

The kind id the arm builds.

### `packages/model/src/portable-table.ts::PortableBuildArm::builder`

The builder the arm uses.

### `packages/model/src/portable-table.ts::PortableBuildArm::mounted`

The mount the arm carries.

### `packages/model/src/portable-table.ts::PortableBuildArm::seated`

The call shape of the arm's seat.

### `packages/model/src/portable-table.ts::PortableBuildArm::scalar`

The scalar type of a number arm.

### `packages/model/src/portable-table.ts::PortableBuildArm::exact`

The claim's `exact`: the reader takes the float by its exact value.

### `packages/model/src/portable-table.ts::PortableBuildArm::numeric`

The numeric text or decimal parts of a number arm. With a base prefix in its own slot, the list is the prefix slot and then the digits. An empty list means no slot spells the number: the arm takes no `$value`, and a read keeps its node.

### `packages/model/src/portable-table.ts::PortableBuildArm::when`

The tests that pick the arm.

### `packages/model/src/portable-table.ts::PortableBuildArm::holders`

The holders the arm builds into, by number and key. An arm without them is the path's own at the root. Where no test tells a path's arms apart and one of them is what a list holds before its last item, that arm has none: rust's match arm on its own is built in the form that ends with its comma, which a match with more arms holds too.

### `packages/model/src/portable-table.ts::PortableBuildArm::slots`

The member steps the arm takes.

### `packages/model/src/portable-table.ts::PortableBuildArm::presets`

The presets the arm takes.

### `packages/model/src/portable-table.ts::PortableBuildArm::modifiers`

The modifiers the arm builds, each with the step that sets it. A modifier every node of the arm's kind has is listed with no preset, so the read states it and the build takes it: rust's `pub static X: i32 = 1;` is a static item, which is always `static`. An arm that builds from a text or a number lists none of these, and neither does one that a pick test already tells by that modifier.

### `packages/model/src/portable-table.ts::PortableBuildArm::template`

A template the arm fills: its member, its pattern and its holes.

### `packages/model/src/portable-table.ts::PortableBuildPath`

A path of build arms, with whether it is the root.

### `packages/model/src/portable-table.ts::builtSlots`

The slots an arm places when it builds: its own, and the slot a path's `$value` fills when the arm builds its text through one (`PortableBuildArm::content`).

### `packages/model/src/portable-table.ts::builtModifiers`

The modifiers an arm can write: those it sets by a preset or a step, those its tests ask for, and those a fact its container spells stands for.

### `packages/model/src/portable-table.ts::writtenModifiers`

The modifiers an arm writes when they are stated: those it has a step for, those a test of its own needs set, and those a fact its container spells stands for. Unlike `builtModifiers` it leaves out a modifier the arm's tests need unset. The build refuses a stated modifier outside this set, and the generation refuses a claim whose modifier no arm of its kind writes (`portable-modifier-unwritten`).

### `packages/model/src/portable-table.ts::nullaryBuilt`

Whether an arm takes nothing: it fills no slot, and its builder is one that takes no argument.

### `packages/model/src/portable-table.ts::HoledSeat`

A list argument that takes holes: its holder's kind id and the key the holder's builder takes it by.

### `packages/model/src/portable-table.ts::holeTakerOf`

Whether a slot route seats a list that takes holes, given the grammar's holed seats. The exact sets ask it for a slot's type and the build emitter for its slot function, so both admit `null` at the same slots.

### `packages/model/src/portable-table.ts::tableSeats`

Every seat of every slot in a build table, of slots a read alone fills too.

### `packages/model/src/portable-table.ts::readsList`

Whether a slot that is absent reads as the empty list by this route alone: the route reads as a list, by its declared arity (`list`) or else by its own shape (`multiple`), and doesn't keep a missing container apart (`keptApart`). The reader asks it of what a container holds, and `containerLists` gives the build and the map the same answer.

### `packages/model/src/portable-table.ts::containerLists`

For each kind, the lists (`readsList`) a container holds for a node of that kind: rust's `attributes`, python's decorators. The build and the grammar map ask it over all the kinds of a path, since a list the path declares reads `[]` also at a kind no container ever holds, such as rust's closure parameter without a type. There the build counts `[]` as left out when it picks a form, and the map types the slot as an empty list.

### `packages/model/src/portable-table.ts::containerSetModifiers`

The modifiers a container sets on the node it holds, by the node's kind: rust's `pub` is written by the item, but python's `static` by the decorator around a method. A build gives such a modifier to the seat, and the arm it places is built without it.

### `packages/model/src/portable-table.ts::modifiersByPath`

The modifiers each path's build takes in `$modifiers`: those its arms write, and those the containers around its kinds set. They are what the grammar map lists for the path, and fewer than the vocabulary declares for it, since a language may have no form for one. Paths and names are sorted, so the output is stable across runs.

### `packages/model/src/portable-table.ts::containerSlots`

The slots whose seats place a node of a kind inside a container, by that kind.

### `packages/model/src/portable-table.ts::RefusedWords`

One distinct list of words a slot refuses, each with why, under the name of the function that tests for them.

### `packages/model/src/portable-table.ts::refusedWordsOf`

The refused words of each of a table's slot word lists, by the list's position, `undefined` for a list that refuses none. Lists with the same words share one entry, so the generated module has one function for them.

### `packages/model/src/portable-table.ts::PortableTemplate`

A slot whose text spells a modifier around the slots it is made of: the slot, the pattern it is written by, the holes in it by the slots they stand for, and the expression that finds them in a text. python's `privateName` writes a name as `__` and the name.

### `packages/model/src/portable-table.ts::PortablePlace`

Where a fact stood among the items of its container's slot, and the spelling it had when it isn't the first one the grammar would write. A read records it under `$at`, so a build writes the fact back where it was.

### `packages/model/src/portable-table.ts::PortableSpelledFact`

A fact a container spells beside the node it holds: its name, the modifier it stands for when it is one, the container's slot it is an item of, and each way to spell it.

### `packages/model/src/portable-table.ts::PortableSpelling`

One way to spell a fact: the item as a structure, the slot paths that fill its holes, and its text split where the holes sit.

### `packages/model/src/portable-table.ts::PortableBuildPath::scalar`

Set on a path some arm of which reads its `$value` as a number (`PortableBuildArm::scalar`). The portable reader keeps a node there raw, carried as `scalar`, when none of its arms reads a number from it: a number spelling an arm's read refuses, or a kind whose arm has no number shape (`portable-value-unshaped`), such as java's `0`. Stamped once, where the build table writes the path's arms, so the reader and the map's raw arms (`exactSlotsOf`) read the same fact.

### `packages/model/src/portable-table.ts::PortableBuildPath::heldSlots`

The path's slots that a container of its node holds, not the node itself: rust's `attributes`, held by the node that wraps an attributed item, or python's decorators, read as `attributes`. A read adds what the container holds only to a path that states its slots (`withHeld`); any other path in such a container keeps the container whole when it holds something (`keptWhole`), so nothing written there is dropped without a report. A list among them reads `[]` in every form of the path, whether the container holds no items or the node stands without one: rust's parameter of a closure, typescript's method in an object literal, python's undecorated function. The path's own build function, which builds no container, takes that `[]` and refuses a list with items.

### `packages/model/src/portable-table.ts::PortableBuildPath::root`

Whether the path builds at the root, with no holder: true when one of its arms is no holder slot's own, the arm a root build takes. A path whose every arm is built only at its holders' slots (python's suites, `*x`) has no path function, and a root build of it is refused naming the holder slots it builds in.

### `packages/model/src/portable-table.ts::PortableBuildPath::arms`

The arms the path takes.

### `packages/model/src/portable-table.ts::PortableStructure`

A portable structure: the path, flag and value entries a builder reads.

### `packages/model/src/portable-table.ts::PortableStructure::$path`

The path entry of the structure.

### `packages/model/src/portable-table.ts::PortableStructure::$modifiers`

The flags entry of the structure.

### `packages/model/src/portable-table.ts::PortableStructure::$value`

The value entry of the structure.

### `packages/model/src/portable-table.ts::PortableValueBuild`

The paths a path no kind reads as builds its value as: one for an integer, a float, `true` and `false`, and one for a text.

### `packages/model/src/portable-table.ts::PortableValueBuild::integer`

The integer text.

### `packages/model/src/portable-table.ts::PortableValueBuild::float`

The float text.

### `packages/model/src/portable-table.ts::PortableValueBuild::true`

The text of `true`.

### `packages/model/src/portable-table.ts::PortableValueBuild::false`

The text of `false`.

### `packages/model/src/portable-table.ts::PortableValueBuild::text`

The path that builds a text: the default form the vocabulary names right under this one (`vocabulary.ts::headOf`), where it builds at the root. `identifier` builds `'x'` as `identifier.simple`.

### `packages/model/src/portable-table.ts::FoldedKinds`

What a table's `folds` says about kinds, asked in both directions: the kinds a display stands for, itself first (`membersOf`); the displays of some kinds, each kind that no display stands for as itself (`displaysOf`); and whether a kind, or one it stands for, is among some kinds (`isAmong`).

### `packages/model/src/portable-table.ts::foldedKindsOf`

Derives `FoldedKinds` from a table's `folds`. The reader's seats (`portable-unread.ts::seatReadsOf`), the read emitter and the build emitter all ask it, so what counts as a kind among kinds is derived once.

### `packages/model/src/portable-table.ts::PortableBuildTable`

The portable build table: builders, paths and values.

### `packages/model/src/portable-table.ts::PortableBuildTable::builders`

The call shape of each builder.

### `packages/model/src/portable-table.ts::PortableBuildTable::paths`

The build path for each path.

### `packages/model/src/portable-table.ts::PortableBuildTable::values`

How each value is built, by name.

### `packages/model/src/portable-table.ts::PortableSlotStep::flatten`

Whether the step flattens its slot.

### `packages/model/src/portable-table.ts::PortableSlotStep::seated`

The call shape of the step's seat.

### `packages/model/src/portable-table.ts::PortableSlotStep::many`

Whether the step takes many values. On a preset's last step it says that the preset is one item of a list, so it joins the items a slot or another preset puts there.

### `packages/model/src/portable-table.ts::PortableSlotStep::order`

On the last step of a route or a preset that fills a list: the place its kinds have among the kinds the grammar's slot names, the first of them where it has several. Parts that fill one list are written in this order, so a flag's word, a preset and a slot's items stand where the grammar puts them. A step with none fills a slot of one value, or holds no kind the slot names.

### `packages/model/src/portable-table.ts::PortableContainer::flatten`

Whether the container flattens its slot.

### `packages/model/src/portable-table.ts::PortableContainer::through`

The keys the container passes through.

### `packages/model/src/portable-table.ts::PortableContainer::holder`

The kind of the node the builder returns, on a container it makes inside that node (`through`): `expressionStatement.terminated` returns an `expression_statement`. `wrapperSeats` reads it to seat such a node once built.

### `packages/model/src/portable-table.ts::PortableSeat::texts`

The text kinds the seat takes.

### `packages/model/src/portable-table.ts::PortableSeat::pattern`

The pattern the seat matches, as its source and flags.

### `packages/model/src/portable-table.ts::PortableSlotRoute::reads`

The kinds the member reads, absent when it reads every kind its slot admits. A walked item is read when its own kind is listed, or the kind seated in it is (`seatedIn`), so two members can split one list by the kinds their items' seats hold: the table emitter lists a member's seated kinds when its route `holds` kinds or excepts kinds its items' seats hold, and narrows its seats to them.

### `packages/model/src/portable-table.ts::PortableBuildTable::options`

The options each builder takes, by name.

### `packages/model/src/portable-table.ts::PortableContainer::slots`

The container's member steps, each naming a member and the slot steps it takes.

### `packages/model/src/portable-table.ts::PortableBuildArm::content`

The content slot's name. A `content` arm builds a lexed identifier from the text of this slot and passes that text to its builder.

### `packages/model/src/portable-table.ts::PortableBuildArm::sole`

The member a `sole` arm builds its list from, and the delimiter that makes one item a list.

### `packages/model/src/portable-table.ts::PortableBuildTable::delimiters`

By delimiter token kind id, the facets of each delimiter token that carry meaning. A delimiter's other facets are spelled from its content, so reading none of them loses nothing.

### `packages/model/src/portable-table.ts::PortableBuildTable::tokens`

By kind id, the kinds whose read can be kept whole as `opaque`. A lexed token the external scanner makes from no rule of the grammar's own, its interior authored under `renderAs` (`AssembledLexedPattern::renderOnly`), is listed with no accessors: its text can fail that interior, and then it reads verbatim. Each holder of such a token that never reads by itself is listed with the accessors of the slots that can hold one: python's `string`, whose `string_start` the scanner reads with a prefix like `bf` outside the prefix enum, and rust's `raw_string_literal`. A token with a claim of its own, as rust's float literal, lists no holder: it is kept whole by itself, and the node around it still reads. A token the grammar writes as its own rule is never listed, even when the externals list holds it, as typescript's `escape_sequence` is: no scanner emits one, so its rule is its interior and its text cannot fail it. The portable reader keeps a listed kind's node raw when it, or an item at one of its accessors, reads verbatim, and throws on a verbatim token of a kind not listed (`emitPortableProjection`); a kind listed here gains the `opaque` raw arm in its read type.

### `packages/model/src/portable-table.ts::PortableNameParts`

How `build.identifier` builds a qualified name from several names: the `path` it builds and that path's two members, the path of a plain name and its kinds, and `most` where only that many names fit. The slots read it too, to turn a name of plain parts into the kind they hold. `fold` is there where one builder builds several kinds of the grammar: its own names of the two slots, from which the return type is worked out, and `alone` where a plain name on the left is a qualified name of one part.

### `packages/model/src/portable-table.ts::takingLoneNames`

The build table with one more seat where a qualifier holds a qualified name but no plain one, which is python's `dotted_name`. A text or a plain name given there is put into a qualified name of one part, so `{ qualifier: 'A', name: 'B' }` builds in python as in the other languages. The form that stands for the name alone is one whose only needed slot is the name. Only the build gets the seat: the table that a read is generated from stays as it is, and a read still returns the qualifier as the tree has it. `taking` lists the forms that got it, whose input types then name the plain path too.

### `packages/model/src/portable-table.ts::fillsWithout`

Whether a seat can be filled by one value on its own: none of the containers past `skip` has a slot that needs a value.

### `packages/model/src/portable-table.ts::leafChoicesOf`

The leaves a text may become at a slot, in the order the build tries them: each one with a pattern before the first without, and that one last. Without one, a text that no pattern matches becomes the first leaf, whose builder then refuses it. The build functions and the types' refused words (`refused-texts.ts::refusedTextsOf`) read the same order.

### `packages/model/src/portable-table.ts::PortableDelimiterToken`

A delimiter token's facets that carry meaning: its meaning, and where present its content facet, its spellings, and its read-only members.

### `packages/model/src/portable-table.ts::PortableDelimiterToken::content`

The delimiter's content facet: its facet name, and the kind of the content leaf that reads its text.

### `packages/model/src/portable-table.ts::PortableDelimiterToken::meaning`

The facets of the delimiter token that carry meaning. One whose pattern admits only the grammar's whitespace carries none: C#'s `interpolation_close_brace` holds the blanks before its `}`, so `$"{ a }"` reads as `$"{a}"` does.

### `packages/model/src/portable-table.ts::PortableDelimiterToken::readOnly`

By spelled facet, the canonical members that are read and never built.

### `packages/model/src/portable-table.ts::PortableDelimiterToken::spellings`

By spelled facet, each spelling that is not its own canonical member, mapped to that member.

### `packages/model/src/portable-table.ts::PortableModifierStep::delimiter`

The delimiter token kind a flag step reads through, when the flag sits on a delimiter.

### `packages/model/src/portable-table.ts::PortableModifierStep::list`

The slot steps that reach the list a flag step tests, when the flag sits on a list.

### `packages/model/src/portable-table.ts::PortablePickTest::empty`

A pick test that holds when every listed slot is empty.

### `packages/model/src/portable-table.ts::PortablePreset::among`

The kinds a preset is chosen among, when the preset names a set of kinds rather than one.

### `packages/model/src/portable-table.ts::PortablePreset::amongKinds`

The other kinds a read finds in the place of the kind a preset builds, where the path has two spellings and a build writes one. Rust's `pub(crate)` and `pub(in crate)` are both `declaration.function.public.internal`: the build writes the first, and a read of either is that path's own node.

### `packages/model/src/portable-table.ts::PortableSeat::contents`

The text of each content index of a seat that is read as text, keyed by its index.

### `packages/model/src/portable-table.ts::PortableSeat::final`

`true` on the seat that is the final one of its sequence.

### `packages/model/src/portable-table.ts::PortableSeat::text`

`true` on a seat that holds text rather than a node.

### `packages/model/src/portable-table.ts::PortablePreset::presence`

Set on a keyword preset whose slot is a presence slot: the keyword alone in that slot, which the slot's builder takes as `true`, not as the keyword's kind id.

### `packages/model/src/portable-table.ts::PortableSlotRoute::emptyContainer`

Set where the route reaches its list through a container that may be left out and the list may be empty there, or through a grammar slot with another form that holds no route of this list, so a missing container and an empty one are different values: typescript's `namespace M {}` and `declare module "m";`, `new Foo()` beside `new Foo`, and a lambda's `() => {}` beside `x => x + 1`. The read leaves the slot absent when the container is absent and reads `[]` when it is present and empty, instead of reading every absent list as `[]`; the build makes the empty container for `[]` and leaves it out for an absent slot. Where the arm cannot leave the container out, it refuses an absent slot: typescript's `expression.call.construct` needs its `arguments`, and `new Foo` is the bare path. A list the grammar requires non-empty is stamped only where a container further out may stand empty: the list's own container and one around it may both be left out, and the innermost kind that is there and empty has a path of its own. Go's `else { }` holds a `statement.block` with no statement list in it, so it reads `[]` and an `if` without an `else` has no `alternative`; an empty list then leaves out the inner container alone (`leftOutWhenEmpty`). A container with no path is only the place where its list stands, and an empty one means the same as none: go's `func f() () {}`, rust's `where {}` and python's `class A():` read `[]` with or without it and are built without it. Elsewhere a present container of such a list always holds an element. A slot with another route that repeats its items without the stamp reads `[]` all the same (`keptApart`). An unstamped list reads `[]` when absent and leaves the container out for `[]`. Codegen stamps it in the walk that stamps `minimum` (`build.ts::emitPortableBuild`).

### `packages/model/src/portable-table.ts::PortableSlotRoute::emptiable`

Stamped on a list route when a node the list is written in, on the way to it, can be written with nothing in it (`standsEmpty`): `()`, `{}`, `<>`. Without it, `[]` from a read of this route only ever means that the list was not written, as typescript's `typeArguments` is, whose `<>` is not a form.

### `packages/model/src/portable-table.ts::leftOutWhenEmpty`

The index of the step an empty list leaves out while the container around it stays: the innermost container step that may be left out, on a route stamped `emptyContainer` with another such step before it. The read answers `[]` where the node before that step is there and the step finds nothing; the build writes the steps before it and stops. `undefined` where an empty list builds its own container empty, or the route isn't stamped.

### `packages/model/src/portable-table.ts::PortableBuildArm::readOnly`

The member steps the read takes beside `slots` and no build takes: a form of a list slot that holds one node, such as a loop's bare statement beside the block it builds; a form with no place for a slot the arm requires, where the other forms hold all its slots, such as rust's parameter list without a receiver on a method; and a form that holds a list but loses every tie to its grammar slot's default subtype, which takes every list it takes, such as python's inline suite beside the indented block.

### `packages/model/src/portable-table.ts::PortableBuildArm::unreadTokens`

The keywords a node of the arm can hold beside other content that nothing of its path reads, tests or drops (`routes.ts::unreadTokens`). A read that meets one keeps the node whole, so java's `interface I { private int X = 1; }` stays a node, and the read type of the path takes the `unread` arm. The build doesn't use it.

### `packages/model/src/portable-table.ts::PortableUnreadTokens`

One entry of `PortableBuildArm::unreadTokens`: the steps from the arm's node to the slot, and the kind ids of the keywords.

### `packages/model/src/portable-table.ts::PortableSlotStep::kinds`

The kind ids of the form a step enters, where its grammar slot holds other kinds too. A read takes only a node of these kinds at the step and refuses the route for any other, and where the step holds a list it keeps only the items of these kinds. A step into a copy that another kind displays names the copy; the read tests the display's kind id as well, which is the one a parse gives (java's parameter list without a receiver shows as `formal_parameters`). So the read takes the route of the form that is present by the form's kind, a stamped fact, not by which keys the present node happens to have: python's `with (a):` holds a parenthesized expression where the value's route through `as_pattern` steps, and the parenthesized expression's own `expression` is not read as the item's value. A step whose grammar slot holds only the kind it enters has no `kinds`.

### `packages/model/src/portable-table.ts::PortableSlotStep::empty`

The builder of the form of a step's grammar slot that holds nothing (every read entry of its kind is stamped `empty`), beside the form the step enters. It is stamped only where the step has `kinds` and exactly one such form exists. A list routed through the step that is empty, or absent where absence reads as empty, builds that form at the step and nothing past it; an optional step before it, or the step itself being optional, leaves the list out instead, and a route whose empty list builds its empty container keeps doing so. The build takes it: python's `def f():`, `if x:` and every other holder of `_suite` build `suite_empty` for no statements, and `suite_block` only around at least one. A form that writes a keyword or a terminator, such as typescript's `debugger;`, holds something, so `statement_block` steps carry no `empty`.

### `packages/model/src/portable-table.ts::PortableBuildArm::carriesNode`

Stamped on an arm whose slot admits a value an earlier arm of the path also takes, spelled with different fixed text. A read of that arm keeps the parsed node, because a read may normalize a value's spelling but never the value.

### `packages/model/src/portable-table.ts::PortableBuildArm::text`

The whole text of every node the arm reads, where the vocabulary declares the path as text and the claim fixes it: python's `type` node around `str` is `type.primitive.string`. The reader answers with this text and not with a structure, the type map gives the path this literal, and the path's guard takes it.

### `packages/model/src/portable-table.ts::PortableBuildArm::fixedText`

The one text of an arm whose kind is a fixed token at a path that declares a `$value`: `self` for rust's `identifier.receiver`. The build refuses any other `$value` there (`refuseOtherValue`). It is apart from `literal`, which marks the value a read gives and tells the arms of one path apart by it.

### `packages/model/src/portable-table.ts::PortableModifierStep::carriesNode`

Marks a flag whose presence makes the node's source text part of its value. Python's `f"{a+b=}"` prints `a+b=` followed by the result, so respacing the expression changes the string. A read keeps such a node instead of a structure, and a build from a structure still sets the flag, since a new node has no source text to preserve.

### `packages/model/src/portable-table.ts::PortableSeat::count`

`true` on a seat that holds a count: how many times its slot repeats one fixed token. It is read and built as a number, never a list; the builder's count check refuses one below the slot's least.

### `packages/model/src/portable-table.ts::PortableSeat::presence`

Set where the seat's slot only says whether one fixed text stands there (a presence slot) and a list holds that text as an item. The builder takes `true` for it, not the token's kind id, and the read turns `true` into that id, so the item reads as its text like any token: java's `case null, default` reads its labels as the null literal and `'default'`.

### `packages/model/src/portable-table.ts::PortablePickTest::spelled`

The arm applies when this member holds its `value`, the one word the arm's kind spells in its own form. A read of the kind states the member with that text, as a one-item list where the test is stamped `list`, and a build of it writes nothing for it: java's qualified super `A.super` is an `expression.member` whose `property` is `'super'`, and typescript's `default:` a `clause.case.switch` whose `labels` are `['default']`.

### `packages/model/src/portable-table.ts::PortablePickTest::list`

In a `spelled` test, that the path declares the member a list: the arm's word is then stated as a one-item list (`spelledValueOf`), so typescript's `default:` is `labels: ['default']`, and the arm's form types the member `readonly ['default']`. Codegen stamps it from the spelled route's declared arity.

### `packages/model/src/portable-table.ts::PortableBranch`

The build table stamps it under the builder's key (`PortableBuildTable::branches`). The table writes it from the same `coOptionalBranchOf` that types the builder's rows as `CoOptionalRows`, so the generated build's split and the type it must satisfy read one answer. The generated build calls such a builder twice over, on whether the needed slot is stated: absent, with every branch key and option it names as `undefined`, after refusing a stated branch slot (`statement.exec: locals needs globals`); present, with the needed slot unguarded, since the test narrows it. Both calls pass one config shape, and each path runs the comparisons the unsplit call ran. A float's exponent is a branch too, spelled from `decimalSpelling`'s parts rather than stated, so its split tests the needed part and refuses nothing.

### `packages/model/src/portable-table.ts::PortableBuildTable::branches`

The optional branch of each builder whose config holds one (`PortableBranch`), by name.

### `packages/model/src/portable-table.ts::PortableHeldSlot`

What one slot of a kind can hold: its number among the kind's slots (`SlotSubject`), the kinds of its values as they are stored, and `many` where it can hold more than one. `shows` maps a public kind that stands in `kinds` only as the name of one folded copy to that copy: typescript's constructor type holds `formal_parameters` there, but only the copy without a receiver. A kind the slot holds itself, or that names two of its copies, is not in it.

### `packages/model/src/portable-table.ts::PortableBuildTable::slots`

By kind id, each slot of the kind under its accessor. Nodes that share a kind id share the entry, which holds what any of them can. The reader's emitter and the read types learn from it what a passed node can hold beside what a route reads (`seatReadsOf`).

### `packages/model/src/portable-table.ts::PortableBuildTable::admitsOnlyWhitespace`

The kind ids of the tokens whose text is always white space, such as what follows the opening quotes of java's text block. Such a token tells nothing, so a node whose only unread slot holds one still reads as a structure (`SeatFacts`).

### `packages/model/src/portable-table.ts::PortableSlotStep::anchor`

The anchor a binding pins on a step that holds a list: `first`, `last` or `only`, or `rest`, every item after the first. The walk takes those items of the list (`anchored`, none for `only` unless the list holds exactly one) before the step's `kinds` filter, so python's `doc` reads the string that opens a body: `def f():⏎    "s"⏎    x` reads `doc: "s"`, and `def f():⏎    x⏎    "s"` reads none, because the first statement is not a string and the filter does not look past it. The table stamps `first`, `last` and `only` on a `many` step that another step follows, and `rest` also on the step that ends its route: python's setter reads its `parameter` from the items after `self`. Any other step that ends its route reads the whole list. Where an anchored route takes the first item of a list route of the same arm, that list route is `anchored` (`PortableSlotRoute::anchored`).

### `packages/model/src/portable-table.ts::PortableSlotRoute::anchored`

The slot of the same arm whose anchored route reads this list route's first item, decided when the table is emitted: the other route walks this route's steps and anchors `first` at the step where this route ends, and every later list step it passes anchors `first` or `only`. Python's function, method, property and class bodies carry it on `statements` or `members`, naming `doc`. The read leaves the list's first item out when the named slot read a value, so a docstring is read once, as `doc`. The build writes the named slot's item first and the list's items after it in one list, and passes it as the list builder's first argument when the slot is given. The two routes share an owner (`conflicts` does not separate them), so a structure states both together. An anchored route that takes any other item of a list route fails the table emitter.

### `packages/model/src/portable-table.ts::PortableSlotRoute::split`

The holder slot whose count divides this route's list slot, decided when the table is emitted: the slot has two routes that one owner of an arm builds together, that reach apart (`reachApart`) and that seat a kind in common, so an item's kind does not tell its place, and this route is the second. The vocabulary declares the count as the path's `split` slot, as rustc_ast keeps a type alias's where clauses (`TyAliasWhereClauses.split`), and a path that declares none fails the table emitter. The read writes the count, the number of items read before this route, when this route reads an item. The build puts the first `split` items through the other route and the rest through this one; with no count stated, the whole list builds through the other route, the place every context accepts.

### `packages/model/src/portable-table.ts::PortableSeat::part`

The vocabulary path whose part a text seat's text reads as, stamped where the bindings say so of the captured kind (`#set! part`). The read gives the seat's text as `{ $path: part, $value: text }`. The build takes only that structure there, its `$value` spelled by the seat's pattern, and refuses bare text. So an arm with a part seat and an arm with a plain text seat of one slot never take each other's values, even where their patterns overlap.

### `packages/model/src/portable-table.ts::PortableCommentText`

What a comment kind's content holds beside the comment's text, under one comment path: a doc path's `mark`, which a read strips and a build writes back, `lineEnd` for a kind that ends at a line break, which a read strips, `docStarts`, where a plain comment's text would read as a doc comment of the same kind, and beside them `close`, the mark that ends the kind, which a doc rule reads with the text: `/***/` is no doc comment in Rust or C#, though its text `*` alone would start one.

### `packages/model/src/portable-table.ts::DocOpening`

One way a doc comment starts: with `opens`, and with none of `unless`. The openings of a kind are whole comments (`///`, not `////`); as `PortableCommentText.docStarts` they are what follows the kind's own mark (`/`, not `//`).

### `packages/model/src/portable-table.ts::PortableSlotLayouts`

What a language's portable build moves carried comments by: the slot names written one item per line, those between the holder's brackets and those whose values bring their own, on every path, the ones that differ by path with the path labels that settle them, whether a line comment is taken only in front of an item, whether a line end between brackets means nothing, and the kinds that start a line wherever they are placed.

### `packages/model/src/plan-holds.ts::holds`

The JavaScript evaluation of a plan over what its `PlanSubjects` read: the texts, the node types for an `is` leaf, and the child subjects for a `child` step. A presence leaf (`present`) holds when the slot holds any item, by the caller's `count`, or by its texts for a caller that counts none. An absence leaf (`absent`) holds when a reached node has the slot and the slot holds nothing, so on a node without the slot both fail. A `child` step takes the nodes and units its slot holds, narrows them by its anchor (`anchoredValues`), and holds when its condition holds on one of them, evaluated with that child as the node, and when that child and the node agree in the two texts the step compares, if it does (`SameText`). A hole of a list keeps its place among them, and no condition holds on it; an anchor skips it, as tree-sitter's names a node. It is the oracle the native evaluator is tested against. The classifier runs a portable read test's plans, whose subject may be the node itself, through it; the reader codegen generates for a grammar evaluates the same plans in its own code.

### `packages/model/src/plan-holds.ts::PlanSubjects`

What a caller of `holds` reads for a node: the texts a subject holds, the node types (`$type`) it holds, and the subjects of the values a slot holds, nodes and units, `undefined` for a hole of a list. A caller that reads no types or no children leaves them out, and an `is` leaf or a `child` step is refused there (`NO_TYPES`, `NO_CHILDREN`).

### `packages/model/src/plan-holds.ts::NO_TYPES`

The node-type reader of a caller that reads none: an `is` plan is refused there rather than read as holding nowhere.

### `packages/model/src/plan-holds.ts::NO_CHILDREN`

The child reader of a caller that reads none: a `child` step is refused there rather than read as holding nowhere.

### `packages/model/src/plan-holds.ts::PlanSubjects::empty`

Whether a node the plan reaches has the subject's slot and holds nothing there. A caller that can't tell a slot that holds nothing from one the node doesn't have leaves it out, and an `absent` leaf is refused there.

### `packages/model/src/plan-holds.ts::PlanSubjects::count`

How many values a slot holds, over the reached nodes that have it, or `undefined` when none of them has it: a `count` leaf fails there, whatever its bounds.

### `packages/model/src/plan-holds.ts::PlanSubjects::delimiters`

The delimiter subjects a query plan reads through.

### `packages/model/src/plan-holds.ts::PlanItems`

How a caller of `planSubjects` reads the items a plan reaches: which items are nodes, which a `child` step reaches (`isChild`: a node or a unit, and not the part of a token), a node's items in the slot a subject numbers for its kind (`undefined` where the kind has no such slot, which an `absent` leaf tells from a slot that holds nothing), an item's text, its node types, and its delimiter flags. The path of a bare kind id (`id-paths.ts::idPathOf`) reads the id alone through it, and the family coverage check (`covered.ts::familyCoverageOf`) reads the cases a kind's slots allow through it, and its readers throw for a text, a type or a delimiter the grammar does not fix, so such a case is never taken as decided.

### `packages/model/src/plan-holds.ts::anchoredValues`

A slot's values as an anchored step reads them: the first, the last, every one after the first (`rest`), the one value when it holds exactly one (`only`, none otherwise), or all of them. A unit takes a place as a node does: the bare `/` of `def m(self, /)` is a second parameter, so `self` is not the only one. The portable read tests' `via` steps and the `child` step of `holds` both narrow by it, as the native child step does.

### `packages/model/src/plan-holds.ts::sameText`

Whether two text lists each hold one text and it is the same. The `child` step that compares two texts and the generated readers both use it.

### `packages/model/src/plan-holds.ts::itemsAt`

A slot's values as a text comparison at a place reads them (`ItemPlace`): the one at that place, none past either end, and all of them without one.

### `packages/model/src/plan-holds.ts::planSubjects`

The `PlanSubjects` of reached items, read through `PlanItems`: a subject reads the items themselves (`self`) or the items of the slot it numbers on each reached node, and from those their texts, their node types, the subjects of each node or unit a `child` step reaches, and how many there are, over the reached nodes that have the slot; a `child` step does not reach the part of a token (`PlanItems.isChild`), which `eq`, `match` and `present` read, and a hole of a list (`null`) counts as an item and keeps its place, with no text, no type and no subject; the delimiter flags are the reached items' own.

A query over a built or changed node reads the stored data through it (`query.ts::storedItems`), and the portable tools read a node through its rows.

### `packages/model/src/slot-rows.ts::SlotRow`

One slot of a kind with its facts together: its accessor, its number, its keyword where it holds that keyword's presence, the key a node stores it under, the keyword's kind id where its storage stamps one, and `true` where it is an optional preference whose blank arm its accessor reads as `null`.

### `packages/model/src/slot-rows.ts::SlotTable`

Every kind's slots as rows, by kind id. Only the generator, the tools and the tests hold one; an engine asks the language's slot functions.

### `packages/model/src/slot-rows.ts::slotRowsOf`

The slots of a kind as rows (`SlotRow`), collected from the language's slot functions (`LanguageSlots`), for the generator, the tools and the tests, which want all facts of a slot together. An engine asks the functions themselves.

### `packages/model/src/slot-rows.ts::slotTableOf`

`slotRowsOf` for every kind that has slots, by kind id. It asks each id there can be, a kind id being 16 bits: no list of a language's kinds names them all, since neither the node model nor `KIND_NAMES` has the copies the generator makes of some kinds.
