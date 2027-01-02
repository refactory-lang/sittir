# `packages/codegen/src/compiler/model` — Function Glossary

Per-function reference for `packages/codegen/src/compiler/model/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---




### `packages/codegen/src/compiler/model/node-map.ts::storesNodes`

Whether a slot's storage can hold a node: every storage kind but `kindEnum` and those that collapse a repeat into one value (`collapsesMultiplicity`: `boolean`, `count`), which hold a kind id, a flag or a number. A slot that stores nodes can store a coordinate past a read's depth, so its readers hydrate (a kind's shared accessors, `storedAccessor`; a wrap's native readers, `slotReadExpr`).

### `packages/codegen/src/compiler/model/node-map.ts::concreteKindsOf`

A kind expanded to the concrete kinds it can stand for: itself when it is not
a supertype, otherwise the union over its subtypes, transitively. Shared with
the node emitters, which need the same closure to decide what a slot's
element type can hold — one derivation, so the sites addressed against a
generated enum and the enum's own variants cannot disagree.

### `packages/codegen/src/compiler/model/node-map.ts::isNodeRef`

```text
/** True when this entry is a node reference (carries a `node`). */
```

### `packages/codegen/src/compiler/model/node-map.ts::isTerminalValue`

```text
/** True when this entry is an inline string literal (carries a `value`). */
```

### `packages/codegen/src/compiler/model/node-map.ts::isRequired`

```text
/**
 * True when the slot is guaranteed to be present: every value is `single`
 * or `nonEmptyArray`, the slot's last position always holds an item
 * (`endsWithOne`), or the fold that built the slot stamped it `required`
 * (`foldedRequired`).
 *
 * Plain `array` slots are optional at the native node and render surface: a
 * repeated field with zero occurrences is emitted as a missing slot, not
 * a present-empty collection.
 */
```

```text
// ---------------------------------------------------------------------------
// Derived slot-level helpers (DRY: one derivation, not stored flags)
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/compiler/model/node-map.ts::isMultiple`

```text
/**
 * True when ANY value has multiplicity `array` or `nonEmptyArray`.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::isNonEmpty`

```text
/**
 * True for a list slot (at least one multi-valued value) that cannot be
 * empty: every multi-valued value is `nonEmptyArray`, its last position
 * always holds an item (`endsWithOne`), or a fold stamped the slot
 * `required`. Otherwise a mixed `array` + `nonEmptyArray` slot returns
 * `false`, since the `array` form allows empty.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::snakeToCamel`

```text
/**
 * Convert a snake_case name to camelCase for config keys and accessors, over
 * the words of `casingWords`: the first word is kept verbatim (case and all,
 * so `MISSING_keyword` → `MISSINGKeyword`), every later word gets its first
 * letter upper-cased, and each extra underscore stays one `_`
 * (`future___keyword` → `future__Keyword`).
 *
 * Appends a trailing underscore when the camelCased result collides with a
 * reserved `Object.prototype` member name (see `RESERVED_ACCESSOR_NAMES`) —
 * the underlying `_`-prefixed storage name is unaffected, only the public
 * accessor.
 */
```

#### body

```text
// Digit segments fold too ('elements_2' → 'elements2') — the type-level
// key mapping (type-fest CamelCase) folds them, and the runtime config
// key must spell exactly what the Config type declares.
```

### `packages/codegen/src/compiler/model/node-map.ts::pluralize`

```text
/**
 * Pluralize a camelCase property name for array/nonEmptyArray slots.
 * Only `propertyName` and `paramName` get pluralized — `storageName`
 * stays singular (tree-sitter facing).
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::_deriveSlotsInternal`

The fields-side walk over the simplified rule, as `computeSimplifiedRules` produced it; the exported surface is
`deriveSlots`. It does not re-flatten: collect-slots reports a shape it has no model for as `unclassifiable-shape`. Each collection of slots, the first and the one re-derived with union routing off, folds same-named fields (`mergeSlotsByName`) and then same-named, same-kind slots of exclusive arms (`mergeExclusiveSlots`).

#### body

```text
// Nonterminal-driven collection (collect-slots.ts's collectSlots /
// resolveMember): one slot per `nonterminal` node; a non-structural choice
// is one union slot, a structural choice distributes into its arms instead,
// and a seq distributes into its members. Same-name slots that appear in
// multiple positions (e.g. python `if_statement`'s `alternative` in both a
// repeat and an optional) are folded into one AssembledNonterminal by
// `mergeSlotsByName`.
```

#### body

```text
// Gate (a) of the union-slot design: a synthesized union slot's projected
// storageName (usually 'content', or the single member kind) must be
// unclaimed by every sibling slot of the rule. This is the
// consumer-visible collision that would otherwise surface as a
// storagename-collision warning; on collision, union routing is disabled
// for the rule and the status-quo distribution is re-derived.
```

### `packages/codegen/src/compiler/model/node-map.ts::mergeSlotsByName`

```text
/**
 * Fold slots with the same grammar name into a single AssembledNonterminal whose
 * `values` is the union of the contributing slots' values. Tree-sitter allows
 * the same field name to appear multiple times in a rule (e.g. Python's
 * `if_statement` has `field('alternative', $.elif_clause)` inside a repeat AND
 * `field('alternative', $.else_clause)` inside an optional, producing a single
 * `alternative` slot at runtime whose values span both kinds). Emitters that
 * iterate `node.slots` — the types emitter, the factory emitter,
 * the from-emitter — must see ONE slot per name, not the raw unmerged list.
 *
 * @remarks
 * We keep the first occurrence's `propertyName` / `paramName` / `source`
 * (none of them vary per-occurrence for the same name in practice — the
 * name determines them). The referenced kind set is no longer cached on
 * the slot — consumers derive it via `kindsOf(slot)` from the merged
 * `values`.
 */
```

#### body

```text
// Positional/kind-derived name: never silently merge with anything else
// sharing that name — mirrors collect-slots.ts's mergeByName (same bug
// class, a different location in the pipeline). Two unnamed slots
// sharing a kind-derived name are genuinely distinct positions, not
// "the same field appearing twice" (this function's actual documented
// purpose — see the if_statement.alternative example above).
```

### `packages/codegen/src/compiler/model/node-map.ts::storageKindOfRef`

```text
/**
 * Storage/render kind name of a ref target — THE single derivation of the
 * `UnresolvedRef.name` vs `AssembledNode.kind` fork (the ~20 inline
 * ternary copies across emitters/compiler consolidated here).
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::extractSeparatorString`

```text
/**
 * Extract a separator string from a `RuleBase<'normalize'>['separator']`
 * value (the stamped leaf form `flattenRules` produces — this
 * function only ever sees post-Normalize separators, never the `link`-phase
 * `RepeatRule.separator` — which shares this same nested shape).
 * Returns undefined when the separator is absent, non-literal, or empty.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::deriveSlots`

```text
/**
 * Single-walk slot derivation over the simplified rule — returns every slot
 * on a kind in declared rule order. The simplified tree is the one view that
 * answers "what is a slot": wrappers are already attributes, literals beside
 * slots are already stripped, so most of the walk is one nonterminal → one
 * slot; a structural choice or a list-less nested seq is resolved by
 * `collect-slots.ts`'s recursion exceptions instead of that direct mapping.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::literalArmDisplayOf`

The display a literal arm is named from. A keyword kind (its catalog row
carries `keyword`, stamped where the `<text>_keyword` name is minted) is
displayed by its source text, so `choice('and', 'or')` gives arms `and` and
`or`, not `andKeyword`/`orKeyword`: the suffix is there for the parser's name
space, not as a name. Every other literal kind is displayed by its own kind
address (`undisplayedKindAddress(resolvedKind)`), so `'||'` stays
`pipe_pipe`. The text is read from the stamped row, never recovered by
stripping `_keyword` from the name. A keyword arm whose text equals another
arm's name reaches the same ambiguous-name diagnostic as any other clash.

### `packages/codegen/src/compiler/model/node-map.ts::deriveValuesForRule`

```text
/**
 * Unified walker that produces `NodeOrTerminal[]` directly from a
 * normalize-view rule. Each entry carries its own per-value `multiplicity`,
 * so a mixed choice such as `choice('const', $.mutable_specifier)` yields
 * `[TerminalValue('const'), NodeRef('mutable_specifier')]` rather than
 * collapsing to one side.
 *
 * `multiplicity` is the caller's: the slot's multiplicity is decided by the
 * caller (`buildSlot` from the slot node's own attributes, the separated
 * list from its element's) and threaded down unchanged through seq /
 * choice / variant / group. A choice with a blank arm relaxes the arms
 * (`single` → `optional`, `nonEmptyArray` → `array`).
 *
 * A `choice` produces MULTIPLE entries — one per arm (with deduplication).
 *
 * A SYMBOL value, and each subtype of a SUPERTYPE, carries the arm rule's annotations (variant, declared
 * default, preference label) through onto the slot value, so an author's
 * declared arm name reaches the emitters as data instead of being
 * reconstructed from the parent's and child's kind names. A literal (STRING / PATTERN) arm carries
 * the same facts: a `;` declared the default terminator is a terminal value
 * with `default: true`, which the options catalog reads.
 */
```

A literal below a tokenized rule is a lexeme fragment: the walk sets
`lexical` on the ctx it recurses with, and under it a STRING or enum member
skips the text-to-kind lookup, so the value stores as text with no kind (the
parser emits no node inside a token). The tokenized rule itself keeps its
lookup, because a tokenized STRING is the token.

#### body

```text
// Link-synthesized operator literal: `canonicalizeRuleLiterals` rewrites a
// field-wrapped operator literal (`'<'`) into
// `symbol{ name: 'lt', literal: '<' }`. The `name` is the alias-target kind
// (the runtime `$type`) and `literal` is the original source string. Emit a
// TERMINAL of the source string — `value` is what the renderer emits (`<`),
// `resolvedKind` is the alias-target kindId read-time matching keys on
// (`lt`). `literal` is set only by `canonicalizeRuleLiterals`, so
// `literal !== undefined` is the exact discriminator.
```

#### token interior

```text
A field-named PATTERN yields a value with `pattern` and no `value`: it is free text constrained by that pattern,
not a literal. Everything downstream that reads `value` as a literal (literal types, keyword presence, enum arms)
sees no literal there; the slot types as `string` and its guard is the pattern.
```

### `packages/codegen/src/compiler/model/node-map.ts::dedupeValues`

```text
/**
 * Compute the merged `values: NodeOrTerminal[]` for an AssembledNonterminal or
 * AssembledNonterminal. Deduplicates by (kind+name/value, multiplicity) pair so
 * that two choice arms referencing the same kind with the same multiplicity
 * produce a single entry.
 *
 * The merge strategy for name-conflicts: if the same node name appears with
 * different multiplicities in different choice arms, keep BOTH entries — the
 * per-value shape is the point.
 *
 * Two entries that are one here may still differ in how many items they take: the
 * one kept takes the fewest and the most of either, and no maximum where either
 * has none, so the order they come in doesn't matter.
 */
```

#### body

```text
// `parseName` is a SEPARATE routing key from `parseKind` — two
// degenerate arms of the same kind but different field labels are
// distinct entries (tree-sitter routes them by field, not by kind), so
// it must ride in the dedup key too. A value with no parse name keys
// it as `''`, and dedups by kind alone.
```

### `packages/codegen/src/compiler/model/node-map.ts::prepareKindForPascalCase`

```text
/**
 * Strip the leading underscore (hidden-rule marker) from a normalized kind string
 * and collapse internal double-underscores into `_U_` so they survive PascalCase
 * flattening.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::nameNode`

Derives `typeName` (`kindTypeName`), `irKey` (`irKeyOfTypeName` of the type
name) and `factoryName` (the ir key, suffixed `_` when it is a reserved word)
from a kind key, so the `AssembledNodeBase` constructor names every node the
same way: the ir key is always read off the type name, never cased from the
kind separately. `irKeyOfTypeName` strips the type name's leading underscores
and lower-cases its first letter, so a collision-renamed hidden kind keeps its
underscore in the type name but not in the key (`_identifier` has type name
`_Identifier` and ir key `identifier`). A key whose Pascal form starts with a digit is prefixed
`Tok_`/`tok_`. The derivations are not injective (C's
`_alignof_keyword` and `_Alignof_keyword` both give `AlignofKeyword`); assemble's
type-name renames resolve that as a naming event.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::kindEntry`

```text
/**
 * The generated kind-catalog row for this node — `{ kind, id, parseId?,
 * symbolName?, anon? }` — resolved once from `opts.kindEntries` at
 * construction (`findOwnKindEntry`, the row whose model kind is this node's
 * kind) and read as a stamp thereafter: display stamping and `surfaceHidden`
 * both read it.
 *
 * Absent exactly where the grammar issues no parser symbol for the kind:
 * `AssembledSupertype` (a union declaration, never a CST node) and the
 * text-stored `AssembledEnum` kinds. An absent entry on any other class is
 * a phantom kind — a name codegen minted that the parser never issues.
 *
 * Every node the parser can produce carries one, so a consumer needing the
 * kind's numeric identity reads it here rather than re-resolving a name
 * against the catalog, and a slot value's stamped `storageKindId` agrees
 * with its target node's `kindId` by construction.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::kindId`

```text
/**
 * This kind's numeric id, read off `kindEntry`. Undefined exactly when
 * `kindEntry` is — see there for which classes legitimately lack one.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::parameterless`

True when this kind requires no user-supplied argument to construct. Keywords and single-literal tokens return `true`; pattern tokens and lists return `false`. A compound is parameterless when every slot fills itself (`fillsItself`): each is required, single, and holds one value that is either a literal or a reference to a parameterless kind. A compound with no slots qualifies vacuously. A kind that has a slot it merely does not require is not parameterless — an optional fixed-text slot is a presence choice — which is what `argumentOptional` answers instead.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::argumentOptional`

```text
/**
 * True when this kind's factory can be called with no argument at all.
 *
 * Distinct from `parameterless`, which is narrower: `parameterless` marks a
 * kind that takes no arguments because it has no constructible content (a
 * single-literal keyword or token). `argumentOptional` marks a kind that
 * accepts arguments but requires none of them.
 *
 * Decided from slot multiplicity alone:
 *
 * - Every slot omittable — multiplicity `optional` or `array`, i.e.
 *   `!isRequired(slot)` — makes the node argument-optional. A
 *   `nonEmptyArray` slot is required, so a separated list declared
 *   `repeat1` is excluded: an empty one is not a legal node.
 * - Otherwise a sole required slot is still omittable when the forwarding
 *   wrapper defaults it. The factory forwards to that slot's single
 *   target, so the node is argument-optional exactly when the target is,
 *   and the walk follows that chain. A `seen` set breaks cycles
 *   conservatively, returning `false`.
 *
 * A slot value does not hold a resolved node (`NodeRef.node` may be an
 * `UnresolvedRef`), so each hop resolves through the ctx the
 * caller passes in, keyed on the value's stamped `storageKindId` rather
 * than on a name. A hop whose target carries no kind id — a supertype,
 * which is a union declaration rather than a constructible kind — does
 * not resolve, and a required slot that cannot be defaulted correctly
 * yields `false`.
 *
 * This is the single source for "needs no argument". Emitters consume it;
 * inspecting an emitted parameter list instead classifies spellings
 * (`x?: T` against `x: T = {}` against `NonEmptyArray<`) rather than
 * multiplicities, and the two disagree.
 */
```

A required slot that holds fixed text (`holdsFixedText`) needs no argument: its builder fills the text, so it is left out of the required count before the rules above apply. A slot referencing a parameterless compound is not excluded this way; it still forwards through the ctx lookup, since that target's own answer decides it.

#### body

```text
// Optional sibling slots (e.g. a keyword-presence flag alongside a
// required body) never block a zero-argument call on their own — only
// the ONE required slot's own forwarding decides it. `soleSlot`
// (exactly one slot total) undercounts this: a node can have several
// slots and still take no argument as long as all but one are
// optional and that one forwards to an argument-optional target.
```

### `packages/codegen/src/compiler/model/node-map.ts::ArgumentOptionalCtx`

```text
/**
 * What `argumentOptional` needs to walk: the id-keyed node index it resolves
 * a slot's target through, and the `seen` set that terminates a cycle.
 *
 * Structural rather than the `NodeMap` type itself, so the model layer stays
 * free of an import back into the compiler's own types; `NodeMap.nodeByKindId`
 * satisfies it and a caller passes the map directly.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::stampExpression`

```text
/**
	 * Code-gen stamp expression for this parameterless kind — **field
	 * context**. Used when a parent stamps this kind into its
	 * `$fields` slot. Defined iff `parameterless` is true. Two shapes:
	 *
	 * - **Keyword / terminal**: JSON-encoded literal with `as const`
	 *   (e.g. `'"break" as const'`). Matches the interface's field type
	 *   (`readonly op: "break"`) and the render pipeline's acceptance
	 *   of plain string values in `$fields`.
	 * - **Parameterless compound**: factory-call string
	 *   (e.g. `"breakExpression()"`). Returns the full UntypedNode.
	 *
	 * Overridden by `AssembledKeyword`, `AssembledPunctuation` (constructors set
	 * a backing field); compounds derive from `rawFactoryName`.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::hidden`

Whether the kind is not a named node, as the grammar says at construction: a
literal that is not `named`, a supertype, a synthetic keyword. It is stored,
so stamping a builder later (`stampWhitespaceBuilders`) never flips it, and
the facts derived from it (node-model `hidden`, the `consts` keyword and
operator tables, the `$named` stamp) stay the grammar's. Whether the kind has
a builder is `factoryName !== undefined`; whether it is hidden on the
generated surface is `surfaceHidden`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::surfaceHidden`

Whether this kind is hidden on the generated surface: `surfaceHiddenOf` over
the node's catalog row, i.e. parser-hidden (never a visible CST node of its
own) and not a supertype. A supertype is invisible to the parser but stays
the user-facing polymorph parent. The parser-hidden part has three cases:

- a plain row: the row's `hidden`;
- an alias row (`{ kind: '_x', symbolName: 'x', alias: true, hidden: true }`):
  not hidden. The row's `hidden` is the storage symbol's metadata (`sym__x`
  is invisible), while the node the model builds for the row is the display
  `x`, which the parser issues through the alias and always shows;
- no row (a symbol-less supertype or a phantom): the canonical name rule
  `isParserHiddenName`, the same rule `displayOfParserName` applies to a
  rowless node.

Distinct from `hidden`, which means "has no factory".

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::rawFactoryName`

```text
/**
	 * Factory function name to emit in factories.ts — `build${typeName}`,
	 * unconditionally. The `build` prefix never collides with a JS reserved
	 * word (PascalCase typeName can't start a keyword), so no per-name
	 * escaping is needed. Returns `undefined` for hidden nodes.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::configTypeName`

```text
/** Config type alias: `${typeName}Config`. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::fromInputTypeName`

```text
/** Loose-input type alias: `Loose${typeName}` — the camelCase
	 *  bag shape accepted by `from()` for programmatic construction. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::fromFunctionName`

```text
/** `from()` resolver function name: `coerceTo${typeName}` for non-hidden nodes. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::isUnnamed`

```text
/**
	 * True when the slot has no declared grammar `fieldName` (a positional
	 * slot named from structure — e.g. a bare symbol ref or an unnamed
	 * choice's `content` catch-all). This is the ONLY source of the former
	 * `source: 'grammar' | 'inferred'` distinction (debt: source-homonym
	 * resolution, decision 6) — `source` was a stored copy of exactly this
	 * derivation and has been deleted. Named vs positional: derive from
	 * `fieldName` presence directly, here or via this getter.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::arity`

```text
/** Multiplicity: 'many' when any value has array/nonEmptyArray multiplicity, 'one' otherwise. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::storageKey`

```text
/** Canonical `_<storageName>` storage key (single source of truth for the `_` prefix convention). */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::with`

```text
/** Return a new instance with the given fields overridden; naming recomputed. */
```

### `packages/codegen/src/compiler/model/node-map.ts::kindsOf`

```text
/**
 * Derive the slot's referenced kind names from its `values[]`.
 *
 * Replaces the prior `slot.projection.kinds` parallel cache (the kinds
 * were a cache of a derivation from `values`, redundant by construction
 * per DRY — one source, one derivation). The
 * comment at the prior construction site (`Compute projection.kinds
 * from node-ref values only (for backwards-compat with emitters that
 * call projection.kinds)`) was the smoking gun: emitters were already
 * computing this on demand because the cache was a post-hoc convenience.
 *
 * Walks node-ref entries only (terminals contribute no kinds); resolves
 * each `node` field as either an `UnresolvedRef` (use its `name`) or an
 * `AssembledNode` (use its `kind`). Deduplicates while preserving
 * declaration order.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::storageKindIdByNameOf`

```text
/**
 * Id-carrying companion to {@link kindsOf}: distinct storage kind name →
 * mint-stamped `storageKindId` for the slot's node-ref values. First-wins
 * per name (mirrors `kindsOf`'s dedupe); names whose values carry no stamp
 * are ABSENT — the name remains the identity, ids are stamped facts
 * consumers may use for equality where present.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::valueParseKindsOf`

```text
/**
 * Distinct per-value parse-kind names from a slot's `values[]`.
 *
 * Unlike {@link projectSlotNaming}.parseNames, this excludes the field-name
 * projection used for fielded slots and returns only the underlying
 * value-carried CST / alias-target kinds.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::valueParseNamesOf`

```text
/**
 * Per-value routing-name projection for an UNNAMED slot (union-slot design §5): prefers the
 * field-label routing key (`parseName`, stamped only on a union slot's degenerate arms —
 * {@link DeriveCtx.stampArmFieldNamesAsParseName}) over the plain CST kind
 * (`parseKind.name`). The union slot's routing keys become `fieldLabels ∪ kinds` — for
 * every other slot (no value carries `parseName`) this is identical to
 * {@link valueParseKindsOf}.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::valueParseLabelsOf`

The distinct field labels (`NodeRef::parseName`) of a slot's values: the fields its children arrive under. A label stays unexpanded, because it is a field name and not a kind: expanding it through the supertype tree would replace the field with subtype kinds that never match. `queryRoutesOf` takes a slot's fields from it.

### `packages/codegen/src/compiler/model/node-map.ts::aliasTargetToSourceMapOf`

```text
/**
 * Derive the alias-target -> canonical-source map for a slot from per-value
 * `parseKind` metadata.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::acceptedIdPairsByKindOf`

```text
/**
 * Per-storage-kind accepted wire ids for a slot, read from the ids stamped
 * on each node-ref at link time (never re-resolved by name here): for each
 * node-ref value, the union of
 * `storageKindId` (the modeled storage kind) and `parseKindId` (the wire
 * `$type` tree-sitter actually stamps — the alias TARGET at aliased
 * reference sites). For value-backed kinds this subsumes the name-keyed
 * `aliasTargetToSourceMapOf` redirect — per-slot, since alias facts are
 * per-reference-site. Kinds whose
 * values carry no ids (enrich-synthesized markers, IR-only enum kinds,
 * erased hidden supertypes, hand-built test values) are ABSENT from the
 * map — callers keep the name-based fallback for those.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::projectSlotNaming`

```text
/**
 * Project a slot's names from its `values` + `fieldName`, as a pure function.
 * PROJECTIONS, not stored fields: `parseNames` is the live set of CST
 * kinds tree-sitter emits (per-value `parseKind.name`, underscore RETAINED), so
 * it can't go stale across `mergeSlotsByName`'s value-union. The leading `_` is
 * trimmed ONLY in `storageName` (the TS-facing identity). camelCase projections
 * derive from `storageName`, never from the identity.
 */
```

#### body

```text
// parseNames = the names tree-sitter routes this slot's children by. A FIELDED
// slot routes by its field name (`childByFieldName('body')`) — so the field
// name IS the parse name. An UNNAMED slot routes by child kind — so the parse
// names are the distinct value parse-as (CST / alias-target) kinds.
```

#### body

```text
// storageName derives from the STORAGE / render-source kind (`value.node` —
// the kind the value is stored and typed under), NOT `parseKind`. The two
// projections are parallel and must NOT cross: storageKind→storageName,
// parseKind→parseNames. `distinctStorageKinds` mirrors `kindsOf` (node-ref
// values' source kind). A slot whose values share ONE storage kind is named
// after it; a multi-storage-kind slot — e.g. `_suite`'s
// `{_simple_statements, block, _newline}` (all `parseKind=block`) — falls back
// to the generic `content` (the parseName `block` is NOT its storage name).
// Storage kinds from node-ref values (the render-source kind via `value.node`).
```

#### body

```text
// When a slot is PURELY inline literals (no node-refs), its storage kind is
// the literal's resolved catalog kind — so a slot holding a single resolved
// literal is named after that kind instead of the generic `content`
// (`content` is reserved for genuinely-anonymous multi-kind unions).
// A MIXED ref+literal slot keeps its ref-based naming (the literal is
// incidental punctuation, not the storage identity) — e.g. `splat_pattern`'s
// `{identifier, _}` stays `identifier`, not `content`. Unresolved literals
// (regex / residual, no resolvedKind) contribute nothing AND trip
// `hasUnnamedValue` → `content`.
```

#### body

```text
// A value with no parseKind is a literal / anonymous token (e.g.
// splat_pattern's `_`). Its presence means the slot is NOT a single named
// kind, so storageName falls back to the generic `content` — even when
// exactly one NAMED storage kind is present. Without this guard a 2-value
// slot (named ref + literal) is mis-read as single-kind and named after the
// lone ref (`splat_pattern.content` → `identifier`).
```

#### body

```text
// A slot backed by more than one distinct storage kind (or an unnamed
// value) has no single kind name to fall back on — try `slot.inlinedFrom`
// (leading underscores stripped, same trim as the single-storage-kind
// branch) before giving up to the generic `content`. `inlinedFrom` is set
// only when this slot's whole content was spliced in from another rule's
// body (link's `inlineReferences`, normalize's `spliceFoldableRefs`), so
// the fallback names the slot after the rule it was inlined from rather
// than the uninformative `content`.
```

### `packages/codegen/src/compiler/model/node-map.ts::foldParseKindDuplicateSingularSlots`

Folds a singular unnamed slot into the repeated unnamed slot of the same name when the repeated slot already reads every parse kind the singular slot holds. The singular slot is dropped and its `sourceRuleIds` move to the repeated slot, so `slotByRuleId` still resolves each occurrence.

Slots with different names never fold, because a slot's name is its identity: `seq(repeat(match_arm), optional(alias(last_match_arm, match_arm)))` keeps both `match_arm` and `last_match_arm`. A position that means something different from the repeated slot gets its own name in the grammar layer, as C's `_Generic` controlling expression does.

#### body

```text
// Build a map from parseKind → array slot(s) that already cover it.
```

```text
// arraySlotName → values
```

#### body

```text
// Only consider unnamed singular slots as candidates for folding.
```

#### body

```text
// A singular slot is foldable when ALL its parseKinds are covered by an array slot.
```

#### body

```text
// Find the array slot that covers this slot's first parseKind.
```

#### body

```text
// Drop this slot — values are already covered by the array slot.
// Nothing to merge since the parseKinds are identical and the array
// slot already accepts them at the native reader level.
```

#### body

```text
// Intentionally not pushing to out — this slot is folded away.
```

```text
// suppress unused-var lint: map is populated below if needed
```

### `packages/codegen/src/compiler/model/node-map.ts::expandSlotWithVisibleAliasSources`

```text
/**
 * Augment an unnamed slot's values with the concrete parse-surface children
 * of any visible rules aliased TO the owning kind via a visible→visible alias.
 *
 * Example: `token_tree.content` slot has parseKinds `{token_tree_paren, ...}`.
 * `visibleAliasTargets` contains `token_tree → [delim_token_tree]`. The
 * `delim_token_tree` rule's simplified form has children `delim_token_tree_paren/
 * bracket/brace`. This function adds those as additional values so the wrap
 * accept-set covers macro invocations where the `token_tree` field holds a
 * `delim_token_tree_*` node.
 *
 * The lookup key is the OWNING KIND name (e.g. `token_tree`), not a slot value's
 * parseKind. When `owningKind` appears as a target in `visibleAliasTargets`, each
 * listed source kind's simplified rule is expanded into values and added to the
 * slot's value set (deduped by parseKind).
 *
 * Only runs for UNNAMED slots (kind-named routing, not field-name routing).
 * Named (field-named) slots route by field name at the CST level; the native reader
 * uses field names, not kind IDs, for those — no expansion needed.
 */
```

#### body

```text
// Only expand unnamed (kind-routed) slots.
```

#### body

```text
// Look up the owning kind as a VISIBLE ALIAS TARGET.
// `token_tree → [delim_token_tree]` means `delim_token_tree` is aliased TO `token_tree`.
// We need to derive the concrete children of each source kind and add them as extra values.
```

#### body

```text
// Use the dominant multiplicity of this slot's values for the expansion.
```

#### body

```text
// Guards against re-widening a collision this expansion already erased once — see glossary.
```

#### body

```text
// Only expand when the source kind's rule is a top-level CHOICE or
// a sequence of wrappers around a choice — i.e., the source kind IS
// itself a choice of sub-kinds (like `delim_token_tree` which is a
// choice of `delim_token_tree_paren/bracket/brace`). SEQ-bodied kinds
// (like `last_match_arm`) are NOT expanded here — their alias relationship
// is handled by the `foldParseKindDuplicateSingularSlots` pass instead.
// This prevents spuriously injecting all of `last_match_arm`'s fields
// (attributes, pattern, body) into `match_arm.content`.
```

#### body

```text
// Derive values from the source kind's simplified rule.
```

#### body

```text
// Only add if this parseKind is not already present, directly OR
// through an existing value's supertype erasure closure.
```

### `packages/codegen/src/compiler/model/node-map.ts::existingSupertypeClosureOf`

```text
A slot value referencing a declared supertype (e.g. `expression`) is stored
as ONE opaque entry — the supertype's own parse name — with the per-arm
names it actually erases to (potentially several levels down, e.g.
`expression → primary_expression → parenthesized_expression`) not directly
visible in `slot.values` at all. Without expanding through that closure, a
source kind whose alias target is ALREADY reachable this way (python's
`parenthesized_list_splat`, self-aliased to `parenthesized_expression`,
which `expression` already reaches) looks "not present" to
`expandSlotWithVisibleAliasSources`'s `alreadyPresent` guard and gets
unioned in anyway — reintroducing, inside this one slot, exactly the
parsekind-noninjective collision that expansion exists to avoid.

Computed once per slot, from its EXISTING values only (not the caller's
`extraValues` — those are new arms from a possibly different source kind
the same call is still assembling, not yet part of the slot). Delegates the
recursive closure walk to `types/rule.ts::transitiveParseKinds`, over
`ctx.simplifiedRules` (the raw, pre-hydration rule bag — the only
representation available at this point in the pipeline; `AssembledNode`
objects for other kinds may not exist yet during this same construction
pass). Contrast with `compiler/supertype-closure.ts::stampSupertypeClosures`,
a late-assemble pass that walks the assemble-time-resolved node map
instead and does not share this walk — see that entry for why the two
can't be unified.
```

```text
// See glossary — full rationale.
```

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::constructor`

```text
/**
 * Derives the frozen slot array for a compound (unless `opts.slots`
 * supplies it directly). Walks `deriveSlots(simplifiedRule, ctx)` over
 * the simplified rule — the one derivation of what is a slot — resolves
 * parse-kind collisions, then dedupes by slot name (last wins, first
 * position kept). Order = declared rule order.
 *
 * Slots derive from the simplified rule only; there is no second
 * derivation over a render rule and no `renderRule` parameter. An inlined
 * reference already keeps its own id (`inlineRefs`), a discarded wrapper's
 * id lands on its survivor (`flatten`, `withAttrsFrom`), and a choice arm
 * that simplify merges or splices away (`'+' field rhs` / `'-' field rhs`
 * → one `rhs`; rust `_let_chain.left`) carries its id forward as
 * `absorbedIds` on the surviving node — so `buildSlot`'s `sourceRuleIds`
 * resolves every merged-away id straight from the simplified tree.
 */
```

#### body

```text
// Fold singular slots whose every parseKind is already covered by a sibling
// array slot into that array slot. This handles the visible→visible alias case
// where `alias($.last_match_arm, $.match_arm)` mints a separate `last_match_arm`
// singular slot with parseKind `match_arm` — identical to the existing array slot.
// At parse time there IS no `last_match_arm` kind; all nodes appear as `match_arm`.
// Keeping a separate singular slot causes the native reader to route ALL match_arm
// nodes (including the repeated ones) into it → "received N values; got array".
```

#### body

```text
// Augment slot values with the concrete parse-surface children of any visible
// rule aliased TO the owning kind. Example: `alias($.delim_token_tree, $.token_tree)`
// means the `token_tree.content` slot must also accept `delim_token_tree_paren/
```

#### body

```text
// rule typed as Rule<'link'> — a hoisted compound can carry GroupRule<'link'>
// (pre-unwrap), SeqRule<'link'>/ChoiceRule<'link'> after
// unwrapGroupRuleAndSimplified(), or any Rule<'link'> when constructed as
// polymorph forms (form.content can be any Rule<'link'> type).
```

#### body

```text
// Hoisted compounds always derive a factoryName — hidden hoisted kinds emit
// fragment factories for composition (hidden-group-factories). Polymorph
// form compounds still use the explicitly provided factoryName so their
// emitted name matches the form name (e.g. `rangePatternUFormLeftWithRight`),
// not the raw kind.
//
// Hidden hoisted kinds (kind starts with `_`) need the leading `_` preserved
// in the factory name so the emitted function is `_fooBar`, not `fooBar`.
// `nameNode` strips leading underscores via `prepareKindForPascalCase`; we
// re-derive and prefix here when no explicit factoryName was provided. A
// non-hoisted compound never hits this branch — `hoisted` is `undefined`
// for an ordinary branch/envelope/polymorph, and factoryName derivation
// falls through to `AssembledNodeBase`'s own `nameNode`-derived default.
```

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::parameterless`

A compound with a factory whose every slot fills itself takes no arguments: python's `match_block_empty` holds only the `_newline` layout token, regex's `lazy` only the literal `?`. The getter is guarded against re-entrancy, so a reference cycle reads as `false`. The result is not memoized: slot values are still `UnresolvedRef` before `hydrateSlotRefs` runs, so a cached `false` would outlive the hydration. The node map is attached by `assemble()` once every node exists; test fixtures leave it unset and resolve to `false`. Determined content is what makes a kind take arguments: with none, an all-optional kind is configurable, not parameterless. Before pruning, or in a test fixture, determined slots still sit in the record and are classified in place.

### `packages/codegen/src/compiler/model/node-map.ts::soleRequiredValue`

The one value of a slot that is required, single, and has exactly one value; `undefined` for any other slot. A slot with several values offers a choice, so it never has a sole value even when only one of them is a node reference.

### `packages/codegen/src/compiler/model/node-map.ts::holdsFixedText`

True when a slot's sole required value is fixed text: a literal terminal, or a reference to a fixed-text leaf (`isFixedTextLeaf`). Such a slot takes no argument — its builder fills the text — so `argumentOptional` leaves it out of the required count, and the factories emitter makes a direct parameter for it optional. A slot that pairs a literal arm with a kind reference (`'.'` beside `optional_chain`) has several values, so it offers a choice and does not hold fixed text; it gets no default.

### `packages/codegen/src/compiler/model/node-map.ts::fillsItself`

True when a slot's sole required value needs no input: a literal terminal, or a reference to a parameterless kind. Every slot of a parameterless compound fills itself. It reads the hydrated `value.node` rather than resolving through a ctx, because `parameterless` is a getter with no ctx to pass.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound.stampExpression`

```text
/**
	 * Compound stamp: factory call with no arguments, e.g. `"breakExpression()"`.
	 * Only defined when `parameterless` is true.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPattern::pattern`

```text
/** The leaf's regex pattern value when the rule is a PatternRule<'link'>; undefined otherwise. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledKeyword::text`

```text
/** The literal text this keyword produces (read from the StringRule<'link'>). */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledKeyword::parameterless`

```text
/** Keywords are always parameterless — they produce a fixed single text value. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledKeyword::stampExpression`

```text
/** Field-context stamp: JSON literal with `as const`. */
```

### `packages/codegen/src/compiler/model/node-map.ts::parameterless`

```text
/**
	 * Single-literal tokens (StringRule<'link'>) are parameterless — they stamp to
	 * the literal (as const) the same way keywords do. Pattern-based tokens
	 * (TokenRule) carry no single user-visible string and stay
	 * non-parameterless.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPunctuation::stampExpression`

```text
/**
	 * Field-context stamp: JSON literal with `as const`.
	 * Only defined when the rule is a string (parameterless case).
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPunctuation::text`

```text
/**
	 * The literal text this token produces when its rule body is a
	 * single string (post-normalize inline of `token(string)` or
	 * `prec(n, string)` wrappers around a bare literal). Returns
	 * `undefined` when the body is a `TokenRule` wrapping pattern-based
	 * content — those don't have a single user-visible string.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::immediate`

```text
/**
	 * True when the underlying rule is a `token.immediate(...)` wrapper
	 * (tree-sitter `IMMEDIATE_TOKEN`). Render contexts use this to emit
	 * the literal adjacent to the preceding token. Plain string-rule
	 * tokens and non-immediate `token(...)` wrappers return false.
	 *
	 * NOTE: distinct from the `keyword` / `punctuation` classification —
	 * an `AssembledKeyword` or `AssembledPunctuation` exists for every classified literal kind whether
	 * or not its rule was wrapped in a `TokenRule`. This getter reports
	 * the wrapper status, not the model classification.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::tokenized`

```text
/**
	 * True when the underlying rule is wrapped in a `TokenRule` (either
	 * `token(...)` or `token.immediate(...)`). Used to distinguish bare
	 * string tokens from lexer-hint tokens (e.g. rust's `TOKEN(prec(1,
	 * '<'))` in `type_arguments`). See {@link immediate} for the
	 * adjacency-specific flag.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum::values`

```text
/** The enum member strings (e.g. `['u8', 'u16', 'usize']`). */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::subtypes`

The resolved subtype list: hidden names are expanded to their concrete kinds. This differs from `rule.subtypes`, which carries the raw names as the grammar declares them, so `subtypes` is not replaced with `rule.subtypes`. Each entry's `.node` starts as an `UnresolvedRef`, because a subtype's own node may not exist yet during the single forward-referencing pass in `assemble.ts`. `hydrateSlotRefs` hydrates it to the real node once the full node map exists, the same two-pass pattern branch and group slots use. `storageKindId` is read off each `SubtypeRef`; `assemble.ts` stamps it once, at discovery, and this constructor never re-derives it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::holdAlso`

Adds one more kind of a fold to the subtypes, after those already held under the fold's name (`alias-envelopes.ts::holdDifferingFoldKinds`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::subtypeParseNames`

```text
/** Storage→parse name pairs for aliased subtype arms — see
	 * `SupertypeRule.subtypeParseNames` (types/rule.ts). Keys are storage
	 * kind names as they appear in `subtypes`; only present when the link
	 * flatten saw aliased arms. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::nonEmpty`

```text
/** `true` when the source rule is `repeat1` (at least one element);
	 * `false` for plain `repeat` (zero-or-more). */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::separator`

The text between the list's items: its elements slot's separator (`canonicalSeparatedListField`, `AssembledNonterminal.separator`), which the slot takes from the list rule's separator. `undefined` for a nonterminal separator (`separatorRule` makes the same distinction) or one that is not a fixed literal. A list's `rule` is always its raw REPEAT or REPEAT1 rule, since that is what classifies it as a list. Other compounds have no node-wide separator.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::slots`

```text
/**
	 * Every slot of the node, in derivation order — the single structural
	 * view. The base returns `[]`: leaf kinds (pattern/keyword/token/enum/
	 * supertype) have no structural surface, so any `AssembledNode` can be
	 * asked uniformly. `AbstractAssembledCompound` overrides this with its
	 * real slot array.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::slots`

```text
/**
	 * All slots — both field-named (origin='field') and kind-named
	 * (origin='kind'): every slot has a name and `_<name>` storage key
	 * either way, so consumers never branch on origin. Shared by
	 * `AssembledBranch`, `AssembledEnvelope`, `AssembledPolymorph`, and
	 * `AssembledList` alike. Stored as an array, derived in the
	 * constructor (deriveSlots → collision resolution → name dedup).
	 * The one name-keyed consumer (templates.ts
	 * `ownerSlotNames`) derives its own local set from this array.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef`

```text
/**
 * A single entry inside a slot's `values` array. It is EITHER a node
 * reference (`node` set, `value` absent) OR an inline string literal (`value`
 * set, `node` absent) — discriminated structurally by presence, via
 * {@link isNodeRef} / {@link isTerminalValue}, NOT by a `kind` tag.
 *
 * folded the former two interfaces (`NodeRef` + `TerminalValue`) into this
 * one: a literal is now a `NodeRef` carrying `value` (and the literal-only
 * `immediate` / `tokenized` token-wrapper flags) instead of a `node`. The
 * value union is `NodeRef[]`.
 *
 * `immediate` is set when the literal's rule was wrapped in a `TokenRule` with
 * `immediate: true` (`token.immediate(...)` / tree-sitter `IMMEDIATE_TOKEN`);
 * render emits the literal adjacent to the preceding token (no leading
 * whitespace). `tokenized` is set when wrapped in any `TokenRule`. Absent /
 * false → default field-spacing rules.
 *
 * `variant` / `variantOf` carry the arm's declared variant name and the kind
 * that declared it, copied from the arm rule's annotations. They describe the
 * parent-to-arm edge rather than the kind being referenced, which is why they
 * live on the value: one child kind is reachable from many parents, each free
 * to declare its own name for it.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeOrTerminal`

```text
/**
 * The slot-value type. Formerly a `NodeRef | TerminalValue` union; now a
 * single `NodeRef` (literals fold in as `value`-bearing refs). Alias retained
 * so the many `NodeOrTerminal[]` annotations need not all change at once.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::DeriveCtx`

```text
/**
 * Grammar-wide inputs threaded through node-map's slot derivation
 * (cross-node state lives on the phase ctx). Every field is optional because the derivation
 * entry points accept partial context (test fixtures pass none); per-kind
 * record builders narrow with {@link KindedDeriveCtx}. Recursion-LOCAL
 * traversal state (e.g. `multiplicity` in `deriveValuesForRule`) stays an
 * explicit parameter — never ctx.
 */
```

`lexical` marks a derivation scope below a tokenized compound, where
literals are lexeme fragments and take no kind.

### `packages/codegen/src/compiler/model/node-map.ts::kindEntries`

```text
/** Generated kind-id table — resolves anonymous-token kinds. */
```

### `packages/codegen/src/compiler/model/node-map.ts::kindName`

```text
/** Owning kind under derivation — audit + diagnostics attribution. */
```

### `packages/codegen/src/compiler/model/node-map.ts::collision`

```text
/** Canonical rule signatures for parse-kind collision resolution. */
```

### `packages/codegen/src/compiler/model/node-map.ts::visibleAliasTargets`

```text
/** Visible alias target → source kinds (alias-source slot expansion). */
```

### `packages/codegen/src/compiler/model/node-map.ts::simplifiedRules`

```text
/** Post-simplify rules, for alias-source value derivation. */
```

### `packages/codegen/src/compiler/model/node-map.ts::nodes`

```text
/** Assembled node table — resolves UnresolvedRef in the parameterless cascade. */
```

### `packages/codegen/src/compiler/model/node-map.ts::DeriveCtx::stampArmFieldNamesAsParseName`

```text
/**
	 * Union-slot design §5: when deriving values for the SANCTIONED
	 * union-routing choice only (`collect-slots.ts` restricts a choice's
	 * members to its `unionArms ∪ degenerateNamedArms` and calls `buildSlot`
	 * with `sanctionedUnion = true`), stamp each degenerate arm's OWN
	 * `fieldName` onto its derived values as `parseName`. Scoped to this ctx
	 * flag (rather than firing on any fieldName-carrying CHOICE member) so the
	 * pre-existing shared-arm-fieldName choice (operator enums — `buildSlot`
	 * called on the WHOLE original choice, `sanctionedUnion` false) keeps
	 * deriving `parseNames` from kinds only; only the restricted union-slot
	 * choice's arms are eligible for label-routing.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::KindedDeriveCtx`

```text
/** {@link DeriveCtx} with the owning kind bound — per-kind record builders. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminalInit`

```text
/** Stored (non-computed) constructor inputs for {@link AssembledNonterminal}. */
```

```text
/**
 * Unified slot descriptor — covers both named grammar-field slots
 * (source != 'inferred') and inferred positional slots (source == 'inferred').
 * Produced by `deriveSlots` and stored in every `AbstractAssembledCompound`
 * subclass's `.slots`. The `source` discriminant replaces the old
 * `AssembledField` / `AssembledChild` split.
 *
 * `AssembledField` and `AssembledChild` have been removed; all consumers
 * use `AssembledNonterminal` directly.
 */
```

```text
// ============================================================================
// 3. AssembledNonterminal & naming projection
// ============================================================================
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminalInit::sourceRuleIds`

```text
/**
	 * Ids of every simplified-rule position that produced this slot —
	 * see `AssembledNonterminal.sourceRuleIds`.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal`

```text
/**
 * A fully-resolved slot produced by the collect-slots / assemble pipeline.
 *
 * Naming properties (`storageName`, `name`, `propertyName`,
 * `paramName`, `parseNames`) are computed getters derived from `values` +
 * `fieldName` via {@link projectSlotNaming}. They are never stored or spread
 * — use `.with(overrides)` to create a modified copy.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeSurface`

What the surface pass writes on a node: its builder routes (`SurfaceFacts`) and `exported`, whether the `ir` plan exports the kind.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode`

The base of every node class, an alias included. `builderPath`, `builderPathAlternates` and `exported` read what the surface pass wrote and throw before it: an undefined `builderPath` means no builder exists, so it cannot also mean not derived yet. `stampSurface` writes once.

### `packages/codegen/src/compiler/model/node-map.ts::PASS_FACTS`

The node map facts the surface pass writes: `irSurface`, and the record's map facts `layout` (the whitespace and depth token kinds a layout holds), `spelledTrivia` (how the comment forms are spelled, or why none is) and `reservedWordsets` (the literal words of each reserved wordset).

### `packages/codegen/src/compiler/model/node-map.ts::PassFacts`

The `NodeMap` members named by `PASS_FACTS`.

### `packages/codegen/src/compiler/model/node-map.ts::unwrittenPassFacts`

Gives a node map the `PASS_FACTS` members as getters that throw until the surface pass writes them. The throwing properties are not enumerable, so a spread or a key walk over an unsurfaced map does not read them; a spread of one also drops them, so a caller overriding a field before the pass assigns onto the map instead.

### `packages/codegen/src/compiler/model/node-map.ts::SlotNamingInputs`

```text
/** The slot-naming inputs a projection needs (the only stored facts). */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPattern`

```text
/**
 * Open-text non-branch kind whose surface form is matched by a regex
 * (PatternRule<'link'>) or is a pure-text structural rule (terminal-shape, no
 * fields, no symbol refs). Examples: `identifier`, `integer_literal`,
 * `string_content`.
 *
 * widened from `PatternRule<'link'> | TerminalRule` to `Rule<'link'>` because TerminalRule
 * was deleted — terminal-shape kinds now arrive with their original unwrapped rule (may be
 * SeqRule<'link'>, ChoiceRule<'link'>, etc.).
 *
 * Renamed from the original `AssembledLeaf` class. The `modelType`
 * discriminant is `'pattern'` (renamed from `'leaf'` during the
 * taxonomy-driven emitter dispatch refactor). The new `AssembledLeaf`
 * is now an abstract base (above); `AssembledPattern` is one of its
 * four concrete subclasses.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPattern::textPattern`

The regex source the kind's whole text must match: the pattern composed from the linked token, with its affixes, when one exists, otherwise the bare pattern of a pattern-only rule, otherwise `undefined`. `pattern` is the unwrapped pattern value; consumers that validate or match a leaf's text use `textPattern`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList`

```text
/** An envelope whose sole slot is a separated list: the element values,
 *  the separator rule, and the leading/trailing delimiter facts. */
```

### `packages/codegen/src/compiler/model/node-map.ts::RESERVED_ACCESSOR_NAMES`

```text
/**
 * `Object.prototype` members that, if a grammar field name camelCases onto
 * one of them, produce a public accessor that shadows a special JS/TS
 * meaning rather than a plain data property — most visibly `constructor`
 * (TypeScript's `new_expression` grammar field), which trips
 * `no-misused-new` on the emitted interface and, worse, overwrites
 * `Object.prototype.constructor` on every wrapped node instance.
 */
```

```text
// ---------------------------------------------------------------------------
// Derivation helpers — walk a Rule<'link'> to produce fields, children, content types
// ---------------------------------------------------------------------------
```

---

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::keywordConstructibleText`

```text
/**
 * The compound's fixed leading keyword text, when the node is
 * KEYWORD-CONSTRUCTIBLE: its rule opens with a STRING literal (a SEQ's
 * first member, or the whole rule) and every slot is optional — an empty
 * build renders the keyword alone. Drives from()'s string→branch coercion
 * (`'pub'` → the pub arm) and the config-input literal widening; consumed
 * instead of re-deriving from rule shape. Shared by every
 * `AbstractAssembledCompound` subclass (branch, envelope, polymorph, list).
 */
```

```text
// An empty build renders the keyword alone — drives from()'s
// string→branch coercion. See glossary.
```

### `packages/codegen/src/compiler/model/node-map.ts::module`

```text
/**
 * compiler/model/node-map.ts — the AssembledNode model: the assembled-node
 * class hierarchy plus the slot derivation and naming projection that build it.
 *
 * Split from the Rule<'link'> IR file (now `types/rule.ts`). The classes here
 * represent what an assembled grammar node looks like after the full pipeline has
 * classified and enriched the Rule<'link'> — each subclass corresponds to one
 * ModelType (`envelope`, `branch`, `polymorph`, `supertype`, `enum`, `keyword`,
 * `punctuation`, `pattern`, `list`), and each value spells its class.
 * `container` was merged into `branch`
 * (slot-surface distinctions derived from `slotClass`).
 *
 * Organized in place (follow-up — reorg decision 1: a large module is
 * structured with internal sections, not split into a second file). The
 * `AssembledNonterminal` slot class and the derivation/naming it computes
 * (`projectSlotNaming`, `nameNode`) are mutually coupled, so they stay
 * co-located rather than forming a cyclic two-file pair. Major sections are
 * delimited by `// ===` banners:
 *
 *   1. Diagnostics — the parse-kind, assemble-warning and naming-event
 *      collectors.
 *   2. Slot model & derivation — `NodeRef`/`NodeOrTerminal`/`FieldStorageInfo`
 *      content types, cardinality (`deriveSlotCardinality`…), value guards,
 *      naming utilities (`snakeToCamel`/`pluralize`), and the Rule<'link'> →
 *      slots/values derivation (`deriveSlots`, `deriveValuesForRule`,
 *      `dedupeValues`, separators, `nameNode`) over the simplified view.
 *      General rule-shape predicates live in `dsl/` — this module holds the
 *      assembled-node data model.
 *   3. AssembledNonterminal & naming projection — the slot class + `kindsOf`/
 *      `valueParseKindsOf` + the `projectSlotNaming` projection.
 *   4. AssembledNode class hierarchy — `AssembledBranch`/`Polymorph`/`Pattern`/
 *      `Keyword`/`Token`/`Enum`/`Supertype`/`Multi`/`Group` + the `AssembledNode` union.
 *   5. Slot view — the `.slots` getter on the class hierarchy (base `[]`).
 *
 * `isSyntheticFieldWrapper` is a classification hint used by template-walker.ts.
 * Backward compatibility: `rule.ts` re-exports everything from this file.
 */
```

```text
/**
 * Per-value multiplicity tag. Each entry in a slot's `values` array carries
 * its own multiplicity derived from the grammar rule that produced it.
 *
 * - `optional`      → `T | undefined`        (field: `readonly x?: T`)
 * - `single`        → `T`                    (field: `readonly x: T`)
 * - `array`         → `readonly T[]`          (field: `readonly x: readonly T[]`)
 * - `nonEmptyArray` → `NonEmptyArray<T>`      (field: `readonly x: NonEmptyArray<T>`)
 *
 * Defined in `./rule.ts` so RuleBase can reference it without circularity
 * (rule.ts → node-map.ts is the layering direction). Re-exported here for
 * existing consumers; new code may import from either location.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::NamingEvent`

An automatic type-name rename assemble applied to resolve a collision: `kind` was renamed from `from` to `to`, and
`message` names the siblings it collided with. A naming event is codegen output, not a grammar diagnostic:
`generate()` prints it in the gen log (`formatNamingEvents`). Deduped per kind and new name
(`namingEventKey`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembleDiagnosticsCollector`

```text
The assemble phase's record streams (parse-kind collisions, assemble
warnings, naming events) live on one collector per
`assemble()` call, never at module scope, so two grammars compiling in one
process cannot see each other's. One `AssembleDiagnosticsCollector`
instance is born with each `AssembleCtx` (`ctx.assembleDiagnostics`) and
threaded down through `CompoundOpts.assembleDiagnostics` →
`DeriveCtx.diagnostics` — the same `ctx: KindedDeriveCtx` object
`AbstractAssembledCompound`'s constructor already builds for `deriveSlots`/
`resolveParseKindCollisions` — reaching collect-slots.ts's `resolveMember`/
`buildSlot`/`recordUnclassifiableShape` and node-map.ts's own
`resolveParseKindCollisionsInSlot` call sites.

`AssembledList` is the one class that does NOT forward this transparently:
its constructor builds its OWN opts object for the `super()` call into
`AbstractAssembledCompound` rather than passing its incoming `opts` through
verbatim, so `assembleDiagnostics` must be re-added there explicitly
(`assembleDiagnostics: ctx?.diagnostics`) — omitting it silently drops every
assemble-time diagnostic for list-classified kinds (list elements are
choice-shaped as often as branch/envelope kinds are, so this is not a
theoretical case; a real grammar's `enum_body_elements` list caught it).

`DedupedCollector<T>` is the shared generic underneath: a keyed
record-once-then-push. `record()` returns whether the item was newly
added (not already deduped), which the slot-grouping caller
(`simplify.ts`'s `computeSimplifiedRules`) uses to gate a one-time
`ctx.diagnostics.info()` emission per distinct diagnostic.

The slot-grouping accumulator (`simplify.ts`, a different phase/file)
follows the same shape but is NOT part of `AssembleDiagnosticsCollector` —
it must survive across two separate top-level calls in one compile
(`normalizeGrammar` populates it, `collectGrammarDiagnosticsForGrammar`
reads it back out after `assemble()` runs), so its owner is
`collectGrammarDiagnosticsForGrammar` itself, threaded down through
`NormalizeCtx.slotGroupingCollector` → `SimplifyCtx.slotGroupingCollector`.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembleWarning`

```text
// ---------------------------------------------------------------------------
// Assemble warning accumulator — mirrors parseKindCollisions pattern.
// Records compiler-phase conditions discovered during the assemble pass
// (typeName collisions, storageName collisions, unresolved slot refs) as
// structured diagnostic payloads so they surface through the grammar-diagnostics
// preflight rather than being silently swallowed when SMTREE_QUIET is set.
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/compiler/model/node-map.ts::FieldStorageInfo::enumKindsById`

```text
/**
	 * Stamped catalog id per `enumKinds` member, keyed by kind name — same
	 * stamped-fact discipline as `NodeRef.resolvedKindId`; absent only for a
	 * kind with no catalog entry. Consumers that need a numeric id for one
	 * of these kinds (node dispatch, `$other` reclamation) read this
	 * instead of re-deriving one via a fresh name-keyed catalog scan.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::node`

```text
// Node-reference target. Present for true references; absent for inline
// literals (which carry `value` instead). Mutually exclusive with `value`.
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::storageKindId`

```text
// Parser kind id of the storage/render kind (`node`'s name), stamped at
// mint through the shared name chain.
// Absent for id-less targets by design: enrich-synthesized markers,
// IR-only enum kinds, tree-sitter-erased hidden supertypes. Ids are
// stamped FACTS, never identity — node identity stays the name, and
// serialization (node-model.json5) never carries ids.
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::storage`

```text
// The value's storage kind — `node`, `kindId`, or `literal` — stamped once
// by `classifyValueStorage` in the field-storage pass and read verbatim by
// every emitter. Mutable for the same reason `AssembledNonterminal.storageInfo`
// is: it is a post-construction stamp, not an identity. A slot's values can
// carry different storage from one another; that per-value granularity is
// the point, since a per-slot verdict cannot say that a mixed slot's node
// arms store nodes while its token arm stores an id.
```

### `packages/codegen/src/compiler/model/node-map.ts::ValueStorage`

```text
// What a slot value stores at runtime, as a discriminated union on `via`.
// Exactly three representations exist — a built node, a kind id, or raw
// text. `kindId` always names its kind: a reference to a kind whose
// storage is its id and an inline literal that resolved to a kind both
// store identity alone, and nothing downstream distinguishes which way
// the grammar wrote the arm. A reference to an enum-of-literals is the
// `kindId` arm that carries `members` instead of one `text`/`kindId`: the
// slot stores one of the members' ids, and every consumer expands the set
// through `textStoragesOf`. `literal` is a genuinely anonymous inline
// terminal; a node reference either resolves to a kind (`kindId`) or to a
// type (`node`), never to anonymous text. `immediate` is an inline
// terminal's `token.immediate` fact.
```

### `packages/codegen/src/compiler/model/node-map.ts::TextValueStorage`

```text
// The storage variants that carry text: `kindId` and `literal`. A value arm
// is exactly a value with this storage; `node` storage composes a child
// factory instead.
```

### `packages/codegen/src/compiler/model/node-map.ts::EnumMemberStorage`

```text
// One member of an enum-of-literals as a slot stores it: the member's
// catalog kind, its wire id and its text — the row `AssembledEnum.members`
// derives from `resolvedByText`, carried on the reference's storage stamp.
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeValueStorage`

```text
// The `node` arm alone; with `TextValueStorage` it covers every storage a
// single type component projects from.
```

### `packages/codegen/src/compiler/model/node-map.ts::isTextStorage`

```text
/** Narrows to the arms that carry one text (`kindId` with `text`, and
 *  `literal`), excluding the member-set arm. Every reader of
 *  `storage.text` goes through this, never through `via !== 'node'`. */
```

### `packages/codegen/src/compiler/model/node-map.ts::textStoragesOf`

```text
/** A storage stamp as the text storages it stands for: itself when it
 *  carries one text, one `kindId` storage per member for an enum
 *  reference, nothing for a `node`. The one place the member set is
 *  expanded, so type unions, factory unions and tables agree. */
```

Each expanded member records the enum it came through as `enumKind`: a
member arm reached through an enum reference takes that enum's token seams
(`literalSeamsOf`), not the seams of the slot's owner.

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::value`

```text
// Inline string literal text (e.g. `'const'`, `'pub'`, an enum member /
// pattern-matched anonymous token). Mutually exclusive with `node`.
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::resolvedKind`

```text
// For a literal: the resolved CST kind name the literal text maps to (a
// catalog anon/hidden kind), when one exists. Absent for genuinely-kindless
// literals (regex patterns / residual). Carried for the native node and its typing;
// render still emits from `value`.
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::resolvedKindId`

```text
// Parser kind id alongside `resolvedKind`, resolved through the LITERAL
// (anon-scoped) chain at mint — the anon token wins over a same-spelled
// NAMED rule. Same stamped-fact semantics as
// `storageKindId`.
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::parseKind`

```text
// Parse-as kind ref: the CST kind this value
// surfaces under — the alias TARGET when aliased (`rule.aliasedTo`), else
// the own kind. Differs from `node` (render/source = always `rule.name`,
// the storage kind) only for aliased/variant values. `storageName`/
// `parseNames` project this.
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::parseKindId`

```text
// Parser kind id of the wire `$type` (`parseKind`'s name). Same stamped-
// fact semantics as `storageKindId`.
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::parseName`

The field a parsed child of this value arrives under, stamped where the value is made: `buildSlot` stamps a fielded occurrence's field on every value it derives, and a sanctioned union's arm stamps its own field on its values (`DeriveCtx::stampArmFieldNamesAsParseName`). A value without one arrives untagged and is read by its kind. `queryRoutesOf` takes a slot's routes from it, so a slot's `fieldName` names the slot and does not route it.

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::optionalElement`

```text
// Separated-list positions may be individually blank (array elision,
// `[a, , b]`): storage is `Array<X | undefined>`, holes are `undefined`
// entries. Projected from the rule-level `optionalElement` stamp
// (wrapper-deletion) exactly as `separator` is; only meaningful on
// array/nonEmptyArray multiplicities.
```

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::immediate`

```text
// Literal-only token-wrapper flags (see interface doc).
```

### `packages/codegen/src/compiler/model/node-map.ts::SubtypeRef`

```text
// A subtype name paired with its OWN storage-side kindId, stamped once at
// the point assemble.ts's supertype-resolution helpers discover the name
// (a direct SymbolRule ref, a nested supertype arm, or a catalog lookup for
// a structurally-discovered alias member with no ref at all) — never
// re-derived downstream. `storageKindId` is legitimately absent for names
// with no catalog entry (typed absence, not a bug).
```

A subtype that is a variant arm also carries its arm facts (`armOf` of
the arm's rule), stamped where the ref is first built and copied onto the
supertype's subtype `NodeRef`s, so consumers read `variant` / `variantOf`
from the model instead of recovering them from the subtype's name.

A subtype also carries its parse kind id (`dsl/symbol-table.ts::parseKindIdOf`) and, for a copy, the source it copies (`copyOf`, which link's `stampCopyRefs` stamps on a supertype's subtypes as on any reference), as a slot's reference does, so `alias-envelopes.ts::shownCopiesOf` weighs a copy a supertype lists as one a slot holds.

### `packages/codegen/src/compiler/model/node-map.ts::NodeBackedRef`

```text
// A NodeRef that actually targets a node — the non-literal arm of the
// node/value mutual exclusion documented on NodeRef.
```

### `packages/codegen/src/compiler/model/node-map.ts::hasOptionalElements`

```text
/** Separated-list slot whose positions may be individually blank (array
 *  elision, `[a, , b]`): storage is `Array<X | undefined>`, holes are
 *  `undefined` entries. See `NodeRef.optionalElement`. */
```

### `packages/codegen/src/compiler/model/node-map.ts::RenderTemplateSlot::trailingDelimiter`

```text
/** See `AssembledNonterminalInit.trailingDelimiter`'s doc comment. */
```

### `packages/codegen/src/compiler/model/node-map.ts::RenderTemplateSlot::leadingDelimiter`

```text
/** See `AssembledNonterminalInit.leadingDelimiter`'s doc comment. */
```

### `packages/codegen/src/compiler/model/node-map.ts::TS_RESERVED`

```text
// TypeScript reserved words that must be avoided as parameter names.
```

### `packages/codegen/src/compiler/model/node-map.ts::mergeDelimiterMode`

```text
/**
 * Merge a same-named slot's flank mode across two occurrences of the same
 * field within one rule (e.g. python `if_statement`'s `alternative` in both
 * a repeat and an optional). Widen to `'optional'` on any disagreement: the
 * merged field's actual flank presence then genuinely varies depending on
 * which occurrence a real parse reached — picking either single
 * occurrence's fixed mode would be wrong for a parse that reached the
 * other. Defined here (not `collect-slots.ts`, its other call site) since
 * `collect-slots.ts` already imports `AssembledNonterminal` from this file
 * — the reverse import would cycle.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::resolveParseKindCollisionsInSlot`

#### body

```text
// Mint stamps as collision-free identities — terminals carry theirs on
// resolvedKindId (the literal-chain stamp), node refs on storageKindId.
// Unstamped values resolve through the catalog: the collision check
// decides WIRE-identity injectivity (the grammar symbol the read stamps
// as `$type`), so an id must be recovered wherever one exists — a
// name-only fallback would conservatively re-flag arms the wire
// actually tells apart.
```

### `packages/codegen/src/compiler/model/node-map.ts::extractSeparatorKindId`

The public-symbol kind id link stamped on a list's separator string, or `undefined` when the separator is not a string or carries no stamp. It rides on each separated value as `separatorKindId` beside `separator`, so the reader reads the id and never resolves the text.

### `packages/codegen/src/compiler/model/node-map.ts::stampListFactsOnValues`

```text
/**
 * Stamp separated-list facts (separator literal, per-position elidability)
 * onto array/nonEmptyArray multiplicity values. Single-value slots are left
 * unchanged.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::FACTORY_NAME_RESERVED`

```text
// ---------------------------------------------------------------------------
// Assembled node types — class hierarchy
//
// Abstract base + concrete subclasses per model type.
// Shape matches the previous interfaces exactly; methods/getters will be added
// as we collapse logic into the classes.
// ---------------------------------------------------------------------------
```

```text
// Reserved or restricted identifiers that cannot be top-level function names
// in strict-mode TypeScript (or would shadow globals in problematic ways).
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::typeName`

```text
// typeName / factoryName are writable so assemble()'s post-pass
// (resolveCollidingNames) can rename hidden kinds that clashed with
// a visible sibling — same pattern as `irKey`.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::irKey`

```text
/**
	 * Short key for the ir namespace (`ir.x`). Populated by assemble()
	 * via resolveIrKeys() AFTER every node is constructed so that the
	 * collision-resolution pass sees the whole NodeMap at once. Emitters
	 * should read this rather than recomputing their own shortening.
	 *
	 * Writable (not readonly) so assemble's post-pass can install the
	 * resolved key — the rest of the pipeline should treat it as
	 * effectively immutable.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::typeKey`

The kind's key in the engine's kind-type map (`TypeKeyOf`, `engine.types`), stamped by `resolveIrKeys` for every node. It is the key `irKey` resolved to before the plan narrowed `irKey` to exported builders, so a kind with a parser id keeps its type key whether or not `ir` builds it.

### `packages/codegen/src/compiler/model/node-map.ts::KindFacts`

The grammar-wide facts every node constructor reads about its kind: the parser's kind entries, the direct arms of the supertypes (`supertypeArmsOf`), the kind's provenance and the inline-cycle members and which of them seats (`cycleSeats`). `assemble` builds one per grammar and hands the same object to each construction, so a fact added here reaches every node without another parameter at each site.

### `packages/codegen/src/compiler/model/node-map.ts::provenanceOf`

The kind's `renamedFrom`, `splitFrom`, whether it is a clone (listed in `clones`, and only with a `splitFrom`) and `variantOf`, read from the construction's `KindFacts.provenance` as own keys, so a kind named like an `Object.prototype` member is never mistaken for one.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::renamedFrom`

The base kind grammar bindings renamed into this kind, or `undefined`. It is read from `KindFacts.provenance` once, when the node is built, and is the node model's only record of the rename.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::splitFrom`

The kind a split copied this kind from, by a path's copy or by `copy()`, or `undefined`. A split copy mints its own rule ids, so the split never reaches the rule catalog; the node carries it instead, read from `KindFacts.provenance` once when the node is built.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::variantOf`

The kind this kind is an owned variant of (`ownedVariants`), or `undefined`, read from `KindFacts.provenance` once when the node is built.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::seated`

Whether the node seats on its parent: `seatedOf` its rule's annotations, its
own kind entry and whether its kind is in `KindFacts.cycleSeats`, computed once when the node is built. It is the only
representation of seating downstream of the rule. Its readers are the
overlays (seating), wrap and the node model, which serializes it for the
tools. The surface exclusions read `ownSurface`, which follows it for every
node but a direct supertype arm.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::ownSurface`

Whether the node has entries of its own on the generated surface: a bundle entry, an `ir` key, an `is` guard, generated tests and a key from the `irKey` phases. A node that does not seat has one. A seated node has none, being built through its parent, unless it is a direct arm of a supertype, declared by the grammar or made by link of a hidden choice (`KindFacts.supertypeArms`): such an arm keeps its seat and its parent route and also gets its own entries, so the low-level surface reaches it two ways. Stamped once in the constructor; the surface readers read it, and the seating readers (overlays, node model, wrap) read `seated`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::userFacing`

```text
/**
	 * User-facing eligibility: set at assemble time after alias-source
	 * analysis completes. Determines whether template, factory, type,
	 * and IR emitters should produce output for this node.
	 *
	 * Rules:
	 * - Visible kinds (not `_`-prefixed) — always user-facing UNLESS the
	 *   node is an `AssembledPunctuation` (anonymous single-literal delimiter
	 *   with no API surface), and even then only when it is a
	 *   variant-child kind. A hidden tree-sitter-inlined repeat helper is,
	 *   by construction, `_`-prefixed — it falls out through the
	 *   hidden-kind branch below rather than a modelType check; `classifyNode`
	 *   does not force-classify such a kind to a dedicated shape at all.
	 * - Hidden kinds (`_`-prefixed) — user-facing ONLY when the kind
	 *   is an alias source (some symbol ref elsewhere points at it by
	 *   its storage `.name`, meaning factories stamp this kind as
	 *   `$type` per the source-kind identity model). Otherwise hidden
	 *   kinds are inlined / never surface at runtime.
	 *
	 * Populated by `assemble()`'s `markUserFacing` pass. Defaults to
	 * `true` so hand-constructed test fixtures that bypass assemble
	 * still have their nodes appear in emitter output.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::KindStorage`

```text
/** How a value of this kind is stored in a slot: `node` — the built node
 *  object (anything with structure, or text a factory takes); `kindId` —
 *  identity only, the kind's id is the value (a keyword or fixed-text
 *  token: a fixed body to render, nothing to build). A property of the
 *  KIND, decided once by its class; a reference's storage is projected
 *  from its target's (`classifyValueStorage`), never decided per
 *  reference. Multiplicity is orthogonal (an array of ids, an array of
 *  nodes), and so is slot-level presence storage (boolean / count),
 *  which the slot's own shape decides. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::storage`

```text
/** The kind's {@link KindStorage}. Defaults to `node`; the fixed-text leaf
 *  classes override it. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::factoryInline`

```text
/**
	 * No top-level `ir.*` builder: this kind is constructed only through
	 * nested config on the slot(s) that reference it, and its `build*`
	 * function is called by the referencing parent's factory. Reading a
	 * parsed tree is unaffected — the `is.*` guard and the node interface
	 * stay.
	 *
	 * Declared by the grammar's `factoryInline` section and stamped by
	 * assemble()'s post-pass, which also proves every listed kind has a slot
	 * to nest in. Writable so that post-pass can install it; the rest of the
	 * pipeline treats it as immutable. Defaults to `false` so hand-built test
	 * fixtures that bypass assemble keep their top-level builders.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::constructor`

#### body

```text
// `hidden: true` suppresses factoryName derivation (node has no factory).
// `factoryName: string` overrides the derived name.
// Default: use the derived factoryName.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminalInit::trailingDelimiter`

```text
/**
	 * Tri-state flank mode backing `hasTrailingDelimiter`/`hasLeadingDelimiter`'s boolean
	 * presence check, when the producer has it — `AssembledList`'s
	 * `trailingDelimiter`/`leadingDelimiter` counterpart, for a per-*slot* (not
	 * per-kind) array field. Optional so every existing constructor caller
	 * (test fixtures, merge helpers that only ever OR the booleans) keeps
	 * working unchanged; `collect-slots.ts::buildSlot` — the sole real
	 * derivation site — stamps it from the same `sep` it already reads to
	 * compute `hasTrailingDelimiter`/`hasLeadingDelimiter`, so the two facts can't disagree at
	 * the point of truth. Defaults to `hasTrailingDelimiter ? 'mandatory' : 'none'`
	 * when omitted, matching today's collapsed-boolean behavior exactly.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminalInit::leadingDelimiter`

```text
/** See `trailingDelimiter`'s doc comment — same rationale, `leading` side. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::trailingDelimiter`

```text
/** See `AssembledNonterminalInit.trailingDelimiter`'s doc comment. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::leadingDelimiter`

```text
/** See `AssembledNonterminalInit.leadingDelimiter`'s doc comment. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::sourceRuleIds`

```text
/**
	 * Ids of every simplified-rule position that produced this slot: the
	 * rule's own id, its `absorbedIds`, and — for a CHOICE slot — every
	 * member's id and `absorbedIds`. Used by `NodeMap.slotByRuleId` to
	 * back-pointer from a simplified-rule id to the owning slot without
	 * owner traversal. Empty when the source rules carry no ids
	 * (hand-constructed test fixtures that bypass `buildRuleCatalog`). See
	 * feedback_ruleid_backpointer / FOLD-1.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::SlotAliasPairsCtx`

```text
/**
 * Resolve every {parseName -> storageName} pair a slot's runtime value can
 * present — the display (parse) names that diverge from the storage kind.
 * Serialized as the node model's `fieldAliasMap` and consumed by the corpus
 * validators to normalize display names against storage kinds (the wire
 * `$type` is the grammar symbol stamped by the native read, so no runtime
 * restamp exists). Two sources, unioned:
 *
 * 1. The slot's own values, where a NodeRef's stamped parse-kind differs
 *    from its storage kind (a directly-aliased arm, e.g. a polymorphic
 *    choice where several arms each alias onto their own shared canonical
 *    name).
 * 2. A slot whose value is a single opaque reference to a hidden
 *    supertype-modeled node (e.g. `_tuple_type_member`) rather than
 *    expanding directly into concrete arm NodeRefs — the per-arm alias
 *    info there lives one level down, in that node's own
 *    `subtypeRestampPairs` projection, which already records exactly
 *    which arms diverge (e.g. `tuple_parameter` -> `required_parameter`).
 *
 * Both sources admit only aliases the parser kept two symbols for
 * ({@link aliasRestampRequired}): a hidden rule merged into its sole alias
 * name arrives on the wire ALREADY under the storage kind's id, so a
 * pair for it would remap every occurrence to itself.
 *
 * `ctx.nodes` is duck-typed against `NodeMap['nodes']` rather than
 * importing the `NodeMap` type directly — `NodeMap` (in
 * `compiler/types.ts`) references `AssembledNode`, which is defined in
 * THIS module, so a direct import here would be circular.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::fixedTextOfKind`

```text
/** The constant text a leaf kind renders as — the text of a fixed-text
 *  leaf (`isFixedTextLeaf`: a keyword, or a token whose body is a single
 *  string) — else `undefined`; an enum stores as an id too but has no one
 *  text. The one text source for a
 *  reference stamped `nonterminal: false` (template emitter) — a compound
 *  target is never fixed text: its render is its own template. */
```

### `packages/codegen/src/compiler/model/node-map.ts::isDepthLeaf`

Whether a fixed-text leaf's text is a depth mark (`isDepthText`): the `indent` and `dedent` kinds a grammar exposes from its depth externals. Such a kind is readable and tested for on a layout run, but is a layout op, not something a caller builds: `kindIdText` gives it no text (a bare kind id does not render it) and the `ir` plan gives it no key, as the hidden `_indent`/`_dedent` members of the grammars that mint them have none.

Depth-ness has one source: `isDepthText`, keyed by `INDENT_TEXT` and `DEDENT_TEXT`, the two marks the `_indent`/`_dedent` whitespace members carry as their bodies and that `indent()`/`dedent()` bodies in `visibleExternals` stamp. The engine's render body, the whitespace enrichment and `kindIdText` read the same predicate, so a leaf is a depth leaf exactly when it carries a mark that renders as a depth move, whichever grammar minted it.

### `packages/codegen/src/compiler/model/node-map.ts::kindIdText`

The text a kind renders as when it is given only its kind id, or
`undefined` when the id does not determine one: a fixed-text leaf's own
text, or a pattern's single fixed literal (`_semicolon` → ";").
Content-bearing patterns (identifier, number, …) have none. A depth token
(`isDepthText`) has none either: its render never reads text — the sink
dispatches on the kind id (`w.indent()` / `w.dedent(seam)` through
`fixedWrites`). A spacing sentinel (Tight) has no text at all. How the
kind is stored does not enter into it. The fact types `engine.render`'s
kind-id argument (the `FixedTextKindId` union, `emitTypes`) and a pattern
leaf's kind-id arm (`renderLeafNodeNapiImpls`). A fixed-text leaf
renders from its kind id whatever its text (its unit, `collectFixedLiterals`),
so the runtime also renders a depth token or a spacing sentinel given its id
(nothing, on its own); the union leaves those out because no text stands
for them.

### `packages/codegen/src/compiler/model/node-map.ts::NodesCtx`

```text
/** The smallest context a kind-level lookup needs: the assembled node map
 *  by kind. `NodeMap` satisfies it structurally; richer contexts
 *  (`SlotArmsCtx`) extend it. */
```

### `packages/codegen/src/compiler/model/node-map.ts::storageTargetOf`

```text
/** The kind whose storage a reference to `node` takes: `node` itself,
 *  or — through a transparent single-subtype supertype chain
 *  (`_semicolon` → `_automatic_semicolon`) — the leaf the chain ends in.
 *  A reference's storage is its target's storage; a one-arm supertype
 *  is a pure alias and contributes nothing of its own. */
```

### `packages/codegen/src/compiler/model/node-map.ts::isKindIdStored`

```text
/** Narrows on the stamped `storage` attribute: a keyword, a token, or an
 *  enum-of-literals — the kinds a slot stores as a kind id rather than as a
 *  built node. A consumer that needs one fixed text narrows further with
 *  `isFixedTextLeaf`. */
```

### `packages/codegen/src/compiler/model/node-map.ts::isBuilderTextLeaf`

A fixed-text leaf that has a builder (`factoryName` set): a visible kind, or
a `_layout` member, which is hidden but gets a builder. The class answers
only whether the text is word-shaped. Emitters that produce a leaf's builder,
coercer, type, `ir` member, wrap entry or keyword test ask this, never
`hidden`.

### `packages/codegen/src/compiler/model/node-map.ts::isBuilderlessPunctuationLeaf`

A non-word fixed-text leaf with no builder: an anonymous or `_`-prefixed
delimiter. Emitters that skip factories and types for delimiters ask this, so
neither a visible non-word literal nor a `_layout` member is skipped with
them.

### `packages/codegen/src/compiler/model/node-map.ts::isWordOrBuilderTextLeaf`

A fixed-text leaf that gets a text factory shape or a keyword type row: a
word-shaped keyword of either visibility, or a non-word token with a builder.
It is the complement of `isBuilderlessPunctuationLeaf` within the fixed-text
leaves. `classifyFactoryShape` and the type tables (`types`) ask it.

### `packages/codegen/src/compiler/model/node-map.ts::isVisiblePunctuationLeaf`

A non-word fixed-text leaf that is not hidden: a named parser kind whose
whole body is punctuation, such as typescript `optional_chain` (`?.`) or
rust `unit_expression`. A grammar-wide `_` literal row addresses punctuation
faces, and a keyword resolves its face through the word default instead, so
the rule that seats a token seam for a node arm of a choice asks this class
and not `isBuilderTextLeaf`.

### `packages/codegen/src/compiler/model/node-map.ts::isHiddenPunctuationLeaf`

A non-word fixed-text leaf the grammar hides: `hidden`, not builder presence.
The `consts` operator table and `markUserFacing` ask it, so a `_layout`
member with a builder is still an operator, not a keyword.

### `packages/codegen/src/compiler/model/node-map.ts::isWordOrVisibleTextLeaf`

A word-shaped keyword of either visibility, or a non-word token the grammar
shows: the complement of `isHiddenPunctuationLeaf` within the fixed-text
leaves. The `consts` keyword table and the edge classes and edge char sets of
a kind ask it; they read the grammar, so a builder never changes them.

### `packages/codegen/src/compiler/model/node-map.ts::isHiddenPresenceMarker`

A surface-hidden keyword: the `_kw_*` presence markers, whose builders exist but are stored as a flag on their parent, so no top-level factory is emitted for them.

### `packages/codegen/src/compiler/model/node-map.ts::isTerminalNode`

Whether a kind is a terminal of the model: a pattern leaf, or a kind stored as its kind id (a keyword, a punctuation or an enum). A terminal has text but no children; every other model type (branch, envelope, polymorph, alias, supertype, list) holds child items. The render module's leaf nodes and the grammar-root check read it.

### `packages/codegen/src/compiler/model/node-map.ts::isFixedTextLeaf`

```text
/** The id-stored kinds that render one constant text (`text`,
 *  `resolvedKindId`): a keyword or a token. An enum is id-stored but has a
 *  member set, so readers of a single text use this guard. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound`

```text
// ============================================================================
// 4. AssembledNode class hierarchy
// ============================================================================
```

```text
/**
 * Abstract slot-bearing base for every compound (non-leaf) node kind —
 * `AssembledBranch`, `AssembledEnvelope`, `AssembledPolymorph`, and
 * `AssembledList` all extend this directly and share its whole slot
 * machinery (`simplifiedRule`/`renderRule`, `slots`/`fields`,
 * `slotClass`, determined-slot pruning, `parameterless`,
 * `keywordConstructibleText`). `AssembledSupertype` is NOT one of these —
 * it is `modelType: 'polymorph'` too (a hidden choice-of-symbols dispatch
 * point) but has no slots of its own and does not extend this class.
 *
 * The `hoisted`/`detectToken`/`name`/`parentKind`/`overridePassthrough`
 * getters read the `enrichment.hoisted` sidecar (`NodeEnrichment`,
 * `HoistedFacts`) — set only when this kind was minted by hoisting a
 * sub-shape out of its parent.
 * `hoisted` is TRANSITIONAL: a later enrichment step that dissolves
 * hoisted kinds back into nested shapes removes the sidecar and these
 * getters collapse to their non-hoisted defaults (`false`/`undefined`/the
 * plain `kind`).
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::variantChildKinds`

```text
/**
	 * Visible variant children — each the child's kind paired with the name
	 * the arm is addressed by — registered via `variant()` adoption in
	 * grammar.smtree.ts (empty on non-override-polymorph parents). Populated
	 * for parents whose variant children live deep in the rule and were
	 * handled by Link's push-down path — they classify as branches
	 * rather than polymorphs but still need the metadata for `.from()`
	 * dispatch and from.ts generation. Pure metadata; template emission
	 * doesn't consult it.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::_slots`

```text
/**
	 * The unified slot Record — every constituent of this compound keyed
	 * by its grammar field name (for `field()`-derived slots) or its
	 * kind-derived positional name (for inferred slots). Insertion order
	 * matches the order produced by `deriveSlots`. Frozen at construction.
	 *
	 * Canonical slot surface; the per-class `fields` / `children` getters
	 * below are convenience views.
	 *
	 * Two pieces of the locked design are NOT yet enforced here:
	 *   - Key remap to `'child'` / `'children'` for unnamed (`isUnnamed`)
	 *     slots is deferred until grammar overrides explicitly name every
	 *     unnamed positional position (Owner A migration). Today, unnamed
	 *     slots keep their kind-derived name to preserve byte-identity.
	 *   - Eager validation (collision throw, >1 unnamed throw, mixed-arity
	 *     warn) is deferred to the same future sub-phase. With kind-derived
	 *     keys retained, collisions don't naturally occur in the current
	 *     grammars.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledBranch`

```text
/** `modelType: 'branch'` — a seq or choice of members classified by
 *  `compoundModelTypeFor` (neither a single-symbol envelope body nor a
 *  choice of leaf-shaped members). No members of its own beyond the
 *  `modelType` discriminant; everything else is inherited from
 *  `AbstractAssembledCompound`. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnvelope`

```text
/**
 * A compound with zero or one slot. `AssembledPolymorph` (the slot is a
 * union chosen once per instance) and `AssembledList` (the slot is
 * repeated, with separator/delimiter facts) extend it — what sets them
 * apart is variant/form handling and list facts, not slot structure, so
 * every envelope consumer (`soleSlot`, the factory-surface helpers) covers
 * all three. `M` is the `modelType` label each subclass narrows to, kept
 * as a type parameter so `modelType` still discriminates the
 * `AssembledNode` union.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPolymorph`

```text
/** An envelope whose sole slot is a choice of leaf-shaped arms — the
 *  variant/form dispatch surface until the enrichment overlays lift it. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPolymorph::arms`

```text
/** The choice's member rules — one per polymorph arm. `[]` if the
 *  (structural-passthrough-peeled) body isn't a CHOICE. */
```

### `packages/codegen/src/compiler/model/node-map.ts::isLeafShapedMember`

```text
/**
 * A choice member shape that keeps a compound classified as `'polymorph'`
 * rather than `'branch'` — SYMBOL, SUPERTYPE, STRING, PATTERN, INDENT,
 * DEDENT, NEWLINE. Anything else (a nested SEQ/CHOICE arm) forces the
 * whole compound to `'branch'` instead, since a polymorph's arms must
 * each resolve to a single referenceable kind, not a sub-structure of
 * their own.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::CompoundClass`

```text
/** The three constructible non-supertype compound classes —
 *  `AssembledBranch`, `AssembledEnvelope`, `AssembledPolymorph` — as a
 *  type, for `branchClassFor`'s return and `COMPOUND_CLASS_BY_MODEL_TYPE`'s
 *  value type. `AssembledSupertype` and `AssembledList` are constructed
 *  separately in `assemble.ts` (a supertype needs its resolved subtype
 *  list; a list needs its separator/element derivation), so neither is
 *  reached through this lookup. */
```

### `packages/codegen/src/compiler/model/node-map.ts::CompoundModelType`

```text
/** The subset of `ModelType` a `compoundModelTypeFor`/`branchClassFor`
 *  call can return — excludes `'enum'`, `'token'`, `'pattern'`, `'list'`,
 *  none of which a compositional (non-leaf, non-list) rule can classify
 *  as. */
```

### `packages/codegen/src/compiler/model/node-map.ts::compoundModelTypeFor`

```text
/**
 * The single predicate deciding whether a compositional rule classifies
 * as `'envelope'`, `'polymorph'`, or `'branch'`: peel structural
 * passthroughs (`variant`/`group` wrappers) first, then — one symbol, or
 * an empty seq (every reference stripped as fixed text), or a choice under
 * array multiplicity (one list slot, exactly like a repeated symbol) →
 * `'envelope'`; a non-empty single-cardinality choice whose every member is
 * leaf-shaped
 * (`isLeafShapedMember`) → `'polymorph'`; anything else → `'branch'`.
 * `classifyNode` (assemble.ts) calls this for any rule shape that isn't
 * already resolved to `'enum'`/`'token'`/`'pattern'`/`'list'` earlier in
 * its own dispatch. `branchClassFor` looks up the constructing class for
 * whatever this returns.
 */
```

#### body

```text
A SYMBOL body is 'alias' when the kind is an alias display
(isAliasEnvelopeKind, which is why the kind is a parameter); otherwise
'envelope'. Classification is structural — never keyed on which phase minted
the rule.
```

A fielded leaf-shaped choice is a `'branch'` unless its kind is a registered
variant parent (`ctx.variantParents`): only an unfielded choice, or one whose
arms are registered variants, is a polymorph. A fielded choice without
variants is one slot of a container (rust `else_clause`, typescript
`template_type`).

A leaf-shaped choice over hidden storage that the parser shows under an alias
(`isAliasedHiddenStorage`: typescript `_lhs_expression`, python
`_simple_pattern`) is an `'envelope'`, not a `'polymorph'`: the parser issues a
node for the display, so the kind is a real container whose one slot is the
choice, and a built value nests the same way a read one does. A copy has no alias of its own, so it asks the question of its root source (`ctx.copyBase`): a copy of such a choice is an envelope like its source.

### `packages/codegen/src/compiler/model/node-map.ts::CompoundModelTypeCtx`

What `compoundModelTypeFor` reads besides the rule: the kind table (alias
displays and hidden storage) and `variantParents`, the kinds whose arms are
registered variants, which keeps a fielded leaf-shaped choice a polymorph, and `folds`, the displays a `merge` declares, which are never alias envelopes.

### `packages/codegen/src/compiler/model/node-map.ts::branchClassFor`

```text
/** The constructing class (`AssembledBranch`/`AssembledEnvelope`/
 *  `AssembledPolymorph`/`AssembledAlias`) for a compositional rule's `compoundModelTypeFor`
 *  classification — `assemble.ts` calls this once it has already ruled
 *  out the SUPERTYPE-body and list-shaped cases, which construct
 *  `AssembledSupertype`/`AssembledList` directly instead. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound.hoisted`

True for a form of its parent (assemble copies it from `hoistedKinds`). It
decides the factory name prefix, keeps the kind off `bundleEntries` and the
`ir` surface, and gates the wrap-children table; it is never re-derived from
the rule shape.

```text
/**
 * Sidecar for facts semmetree decided rather than facts the parser stamped —
 * currently only `hoisted`. Threaded through `CompoundOpts.hoisted` at
 * construction and read back via `AbstractAssembledCompound`'s
 * `hoisted`/`detectToken`/`name`/`parentKind`/`overridePassthrough`
 * getters. Kept as its own sidecar (not spread directly onto the node)
 * so the transitional hoisted-dissolution pass can drop it wholesale
 * without touching any other field.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::CompoundOpts`

```text
/**
 * Constructor options shared by every `AbstractAssembledCompound`
 * subclass. `hoisted`, when present (even `{}`), marks the kind as
 * hoisted (`NodeEnrichment.hoisted` is populated, `AbstractAssembledCompound.hoisted`
 * returns `true`) and its fields become the `HoistedFacts` sidecar
 * content. `visibleAliasTargets`/`simplifiedRules` feed
 * `expandSlotWithVisibleAliasSources` during slot derivation.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledLeaf`

```text
/**
 * Abstract base for non-branch ("leaf") kinds — those that have no
 * constituent slots and render as `$text`. Concrete subtypes:
 *
 *   - `AssembledPattern` — open text, optionally regex-validated
 *     (e.g. `identifier`, `integer_literal`)
 *   - `AssembledKeyword` — single fixed named string (e.g. `"fn"`)
 *   - `AssembledPunctuation` — single fixed anonymous delimiter (e.g. `"{"`)
 *   - `AssembledEnum` — closed set of literals (e.g. `"u8" | "u16"`)
 *
 * The base intentionally has no `modelType` of its own — each concrete
 * subclass declares its own discriminant string: `'pattern'` for
 * `AssembledPattern`, `'enum'` for `AssembledEnum`, and `'token'` for
 * BOTH `AssembledKeyword` and `AssembledPunctuation` — a named single literal
 * and an anonymous single literal are not distinguished by modelType,
 * only by the `word` getter (`true` on Keyword, `false` on Token, both
 * overriding the base's `false` default).
 *
 * Introduced alongside the rename of the previous
 * open-text `AssembledLeaf` class to `AssembledPattern`.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledLeaf::immediate`

```text
/**
	 * Grammar-declared immediacy: this kind's token forbids preceding
	 * whitespace, so its rendered text must never receive a seam space.
	 * A `token.immediate(...)` wrapper never survives link — the
	 * `tokenImmediate` builder stamps the fact on the leaf that replaces
	 * it; declared-immediate synthetic externals are stamped at creation.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledLeaf::tokenized`

```text
/** This kind's rule lexes as one token (a consumed `token(...)`
	 * wrapper's stamp, or an external scanner symbol). */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPattern::fixedLiteralText`

```text
/**
 * A PATTERN leaf's rule is always content-bearing (a regex, not a fixed
 * string) so this short-circuits before delegating to simplify's
 * `collectFixedLiteral` — the single derivation of a literal-only body's
 * text — for every other pattern shape.
 */
```

A pattern whose sole realisation is a single fixed anonymous literal, such as `_semicolon` where every non-blank, non-symbol leaf collapses to `;`, reports that string, so callers read it like a keyword or token when they deserialise a node. A content-bearing pattern (an identifier, a number, an external scanner symbol) reports nothing. The node-model emitter attaches the string as the serialized pattern's `text` field, and the render module's default text literal reads it to enable the u16 acceptance branch in the generated `FromNapiValue` impls. The node is assembled under the word matcher `assemble` hands in from the normalized grammar, the same matcher the flatten and simplify joins use.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledKeyword::resolvedKindId`

```text
/** Catalog id of `resolvedKind` — stamped once here, at construction, from
	 *  the same literal-text lookup; consumers dispatch on this id instead of
	 *  re-deriving one from the keyword's text later. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledKeyword::constructor`

#### body

```text
// Stamped leaf: `rule.resolvedKindId` was already resolved through the
// literal chain at link time — look the catalog entry up BY that id
// (unambiguous) to recover the display kind name, instead of re-matching
// `rule.value` against the catalog.
```

#### body

```text
// SYNTHESIZED StringRule (e.g. assemble's anonymous-node collection
// builds `{ type: STRING, value }` fresh, never reaching link-time
// stamping) — the literal-text lookup genuinely still fires here.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPunctuation::resolvedKindId`

```text
/** Catalog id of `resolvedKind` — stamped at construction; see AssembledKeyword. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPunctuation::constructor`

A fixed-text leaf whose text is not word-shaped. `hidden` defaults to true
(an anonymous or `_`-prefixed delimiter); `assemble` passes `hidden: false`
for a named non-word literal kind so it keeps its factory and type.

#### body

```text
// SYNTHESIZED StringRule (never link-stamped) — literal-text lookup.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPunctuation::parameterless`

```text
// No emitFactory — tokens are always hidden, no factoryName.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPunctuation::storage`

```text
/** A token is always fixed text: identity is the value. Whether it is a
 *  visible kind (a named non-word literal such as rust `unit_expression`
 *  `()` or typescript `optional_chain` `?.`) or a hidden one (an anonymous
 *  or `_`-prefixed delimiter) is its `hidden` attribute, set at
 *  construction. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledKeyword::storage`

```text
/** Transitional form: `kindId` when the keyword has no factory OR its
 *  name is grammar-hidden (`_`-prefixed). The `_` half is required because
 *  `assemble` derives a `factoryName` for every grammar keyword, including
 *  `_kw_*` marker kinds whose factory is later dropped by
 *  `classifyFactoryEmission` — so "has a factory name" over-approximates
 *  "has a factory", and those references must still store as ids. The
 *  end state is unconditional `kindId` for every keyword (a keyword kind
 *  has no node to build; its factory returns the id), at which point this
 *  condition and the `_` check go. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum::resolvedKindIds`

```text
/**
	 * Catalog id per `resolvedKinds` entry, same index, same construction
	 * pass — the id counterpart consumers should read instead of re-deriving
	 * one from `resolvedKinds`' member name via a fresh catalog scan.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum::resolvedByText`

```text
/**
	 * Per-member-TEXT catalog resolution, derived ONCE at construction
	 * through the literal chain. Key = member text; value = the resolved
	 * catalog kind + parser id. First-wins on duplicate texts (mirrors
	 * the `values` getter's Set dedupe). Emitters read this instead of
	 * re-running `findKindEntryForLiteral` per site — the same
	 * stamped-fact discipline as `NodeRef.resolvedKindId` (spec §2.3),
	 * carried node-level because enum members are not NodeRefs.
	 */
```

The id is the one the parser shows for the member: a multi-token member such as typescript `unique symbol` is an alias, and each of its tokens displays the alias's id (143). A read enum node is folded onto its member by that id, so two members resolving to one id could not be told apart on a read: construction throws, naming the enum and both members.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum::storage`

```text
/** An enum-of-literals stores as a kind id: its value set is its members'
 *  ids and nothing else, so a slot holding one — directly or through a
 *  supertype — types as the member-id union, the wrap projects a read
 *  member node to its id, and the native node decodes the bare id. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum::rawFactoryName`

```text
/** No build function: a caller spells the member id (`TSKindId.Comma`)
 *  itself. Every factory-bearing site gates on this being undefined. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum::fromFunctionName`

```text
/** No coercer either — the loose surface accepts the member text through
 *  the slot's kind-enum text table, not through a per-kind function. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum::members`

```text
/** The member set as storage rows (`EnumMemberStorage`), in
 *  `resolvedByText` order — what a reference to this enum stamps. */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum::immediate`

Whether the enum forbids preceding whitespace: true when it has members and every member token carries the grammar's `immediate` stamp. A choice has no stamp of its own, so a leaf enum the grammar wrote as one immediate token over a spelling choice and one the distribution turned into a choice of immediate tokens answer alike, and a slot whose only scalar source is the enum keeps its adjacency flag.

### `packages/codegen/src/compiler/model/node-map.ts::enumLiteralMembersOf`

The literal members of a choice as `AssembledEnum` reads them: nested choices flattened, one member per arm.

### `packages/codegen/src/compiler/model/node-map.ts::enumValuesOf`

The distinct literal texts of a choice's members (`enumLiteralMembersOf`), the one derivation of an enum's values. Assemble counts them before it builds an `AssembledEnum`, and records `single-literal-choice` when there are fewer than two, so the constructor's own check is an invariant no grammar reaches.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum::constructor`

#### body

```text
// members are StringRule<'link'> (pre-link) or LINK-SYMBOL (post-link); use
// literalTextOf for both forms. ONE literal-chain pass feeds both the legacy
// resolvedKinds list (duplicates preserved) and the per-text map.
```

#### body

```text
// Literal-first chain (an anonymous token shadows a same-spelled named
// rule, so literal discriminants come first); literal-carrying SYMBOL members whose
// text is a RENDER literal with no anon-token row (aliased fixed-
// text externals — `automatic_semicolon`'s '\n') resolve through
// their own KIND entry instead: the parser emits the kind, so its
// id is the wire tag the enum dispatches on.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype`

```text
/**
 * `modelType: 'supertype'`, `transparent: true` — a hidden choice-of-symbols
 * dispatch point (e.g. python's `expression`, rust's `pattern`): parsing
 * always yields one of `subtypeNames`, never a node of this kind's own
 * type. NOT an `AbstractAssembledCompound` — a supertype has no slots of
 * its own; it dispatches straight through to whichever subtype matched.
 * Always hidden (no factory, no factoryName) — supertypes are dispatch
 * points, not user-constructable nodes.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::declared`

Whether the grammar declares this supertype, read from the rule's
link-stamped `declared`. A declared supertype gets an ir namespace; an
undeclared hidden choice that assembles as a supertype does not (see
`emitters/ir.ts::module`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::transitiveParseKinds`

```text
// Transitive parse-kind closure through nested supertypes — e.g. python's
// `expression → primary_expression → parenthesized_expression`. Stamped
// once, at the end of assemble (`stampSupertypeClosures`), since a nested
// supertype's own subtypes aren't resolvable until every kind's node
// exists. `undefined` before that pass runs. Each
// entry is a plain `NodeOrTerminal` — `.parseKind.name`/`.node`'s name
// carry the parse (`$type`) and storage identity respectively, the same
// shape `.subtypes` already uses, so downstream readers don't need a
// second reference vocabulary for the same kind of fact. No stamped ids
// (`storageKindId`/`parseKindId` absent) — this closure only needs to
// answer "is this parse kind reachable here", by name.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::optionDefaultArm`

```text
The arm an `options:` choice at the supertype's variant site names as default. A slot holding the supertype falls
back to it when the slot has no default of its own.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::display`

The node's display and why it has it (`DisplayStamp`), stamped at
construction by `stampDisplay` from the catalog the node is built with.
Every address, site name and option key reads it; none strips a kind name.
A subclass that knows why it may have no row says so (`rowless`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::constructor`

Takes the catalog like every node, so a supertype carries its own row and
display. A supertype with no row is stamped `supertype`.

#### body

```text
// Supertypes are always hidden — they're dispatch points, not user-constructable nodes.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::minimum`

The fewest items the list takes: its elements slot's (`slotMinimum` of `canonicalSeparatedListField`). Read from the slot, not the rule, since a fold's display slot takes the fewest any kind under it does (`alias-envelopes.ts::withHeldSlots`) while its rule is the first kind's.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::separatorCandidateKindNames`

The kind name each token arm resolves by: a string arm's text, a symbol
arm's name.

### `packages/codegen/src/compiler/model/node-map.ts::separatorArmsOf`

Splits a separator rule into its token arms (STRING and SYMBOL leaves,
through CHOICE) and every other arm (a PATTERN, or any other shape). The
one walk over a separator's arms: assemble reports the non-token arms as
`separator-pattern`, and the list stamps the token arms.

### `packages/codegen/src/compiler/model/node-map.ts::SeparatorArms`

`separatorArmsOf`'s result: the token arms and the other arms.

### `packages/codegen/src/compiler/model/node-map.ts::SeparatorTokenArm`

A separator arm a kind can name: a STRING or a SYMBOL rule.

### `packages/codegen/src/compiler/model/node-map.ts::isAuthoredCompound`

A compound that is not a list: `AssembledBranch`, `AssembledEnvelope` or
`AssembledPolymorph`, hoisted or not. Hoisting seats a kind on its parent; it
does not make the kind unnameable to the from() coercer, whose keyword and
string routes build through the raw factory — `ir.visibilityModifier('pub')`
routes by the text `pub` into the hoisted `_visibility_modifier_public` arm, and
would otherwise fall through to the in-path arm and render `pub(in pub)`.
emitters/shared.ts re-exports it for the emitters.

### `packages/codegen/src/compiler/model/node-map.ts::optionalFlankSlots`

The slots of an authored compound (never a list) that carry an optional
leading or trailing delimiter. A field factory has no control for such a
flank, so each one is a blocking `field-optional-delimiter` record.

### `packages/codegen/src/compiler/model/node-map.ts::separatorRequired`

Whether a list's separator must be passed at construction: it has a
separator site (`separatorRule`) and `registerOptions` stamped no default arm
(`resolvedSeparatorArm`), which is the case for an undeclared separator
floored as `separator-default-undeclared`. The factory's options type, its
runtime throw, the loose coercer's rest parameter and the polymorph seat
all read it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::leadingDelimiter`

```text
/**
	 * Leading/trailing flank state — the elements slot's
	 * (`canonicalSeparatedListField`) `leadingDelimiter`/`trailingDelimiter`,
	 * which the slot takes from `RuleBase.separator`'s own `leading`/`trailing`
	 * (`DelimiterMode`, types/rule.ts): `'mandatory'`/`'optional'` when link.ts's
	 * `liftSeq` absorbed a bare vs.
	 * `optional(sepLit)`-wrapped flank member into the repeat, `'none'` when
	 * the field is absent (no flank at all). `'mandatory'` and `'none'` are
	 * identical from wrap/factory/from's point of view (neither needs
	 * runtime capture or a factory option — both are compile-time known);
	 * they differ only at render time, where `'mandatory'` must always emit
	 * the separator and `'none'` must never emit it — see
	 * `render-module.ts`'s list view.
	 * `isSeparatedListShape` (assemble.ts) only routes a rule here for a
	 * literal separator when at least one flank is genuinely `'optional'`
	 * (a nonterminal separator routes here regardless of flank state) — a
	 * literal separator with ONLY `'mandatory'`/`'none'` flanks stays
	 * classified as `'branch'`/`'envelope'`/`'polymorph'` (whichever
	 * `compoundModelTypeFor` resolves), rendered by the pre-existing
	 * `hasTrailingDelimiter`/`hasLeadingDelimiter` boolean mechanism instead. So a
	 * literal-separator kind reaching this class always has at least one
	 * `'optional'` flank; `'mandatory'` is only reachable here in
	 * combination with a nonterminal separator or the OTHER flank being
	 * `'optional'`.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::constructor`

The list's items are its slot's values (`AssembledList::elements`), derived once with the slot; the constructor reads only the separator and multiplicity facts off the element rule, which `assemble` peels out of the same simplified rule the slot comes from.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::elements`

The values of the list's items: those of its one slot (`canonicalSeparatedListField`), so every stamp the slot's values carry (the field they arrive under, the separator, a seat, a final seat) is on them, and a fold linked into the slot is in them.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::terminatedSeparator`

```text
/**
	 * Comma-TERMINATED list family (the lift's mandatory-head suffix window,
	 * `x sep (x sep)* x?`): every element trails its own separator, so a
	 * SINGLE element requires the trailing delimiter — the undelimited
	 * one-element form belongs to a different construct (rust `(1,)` vs
	 * parenthesized `(1)`). The render module enforces it
	 * (`singleElementNeedsTrailing`); the factory accepts one element.
	 */
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::singleElementNeedsLeading`

Whether one item always writes the list's leading separator: the elements slot's `AssembledNonterminal.singleElementNeedsLeading` (`canonicalSeparatedListField`). The builder then refuses `Delimiter.None` for one item and drops one an edit down to one item carries, as it does for `singleElementNeedsTrailing`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::singleElementNeedsTrailing`

A terminated list whose trailing delimiter is optional: the grammar puts a
required separator after the first element, so one element is that kind only
with its trailing separator (`(x,)` is a tuple, `(x)` is not). The render
module compiles it into the list's trailing condition: exactly one element
renders the separator whatever the `delimiter` option says, for a built list
and for a parsed one cut down to one element alike, unless that element is of
a kind the list writes alone (`singleElementNoTrailingKinds`). With more
elements the option decides. The factory accepts one element without the
option, and the bindings give a trailing-separator flag on such a list its
items, so the flag reads the separator only from two elements on.

### `packages/codegen/src/compiler/model/node-map.ts::startsImmediateWhenPresent`

Whether a rule's leftmost terminal is immediate whatever its multiplicity: the
present case of `leftmostTerminalImmediate`, which answers false for a member
that may be absent. A choice is immediate when every arm is.

### `packages/codegen/src/compiler/model/node-map.ts::leftmostTerminalImmediate`

#### body

```text
// Fork the cycle guard per arm: `visiting` is an ancestor-path set,
// and sibling arms are separate paths — a shared set would make a
// symbol resolved in one arm look recursive in the next, an
// order-dependent false negative (and a missing mark is a missed
// immediacy suppression, not just census noise).
```

#### body

```text
// Unstamped terminals and compound forms with no single leftmost
// path (nullable multiplicity already decided false above).
```

### `packages/codegen/src/compiler/model/node-map.ts::SeamEdgeClass`

```text
// ---------------------------------------------------------------------------
// Seam edge classes — static-seam-resolution's class-derivable inputs
// ---------------------------------------------------------------------------
```

```text
/** Boundary character class of a kind's rendered edge: `word`/`not-word`
 *  when every instance's edge character has that class under the grammar's
 *  `wordMatcher`, `varies` when the class differs per instance or cannot be
 *  established (nullable edges, unparsed pattern tails, unresolved refs). */
```

### `packages/codegen/src/compiler/model/node-map.ts::EdgeClassCtx`

```text
/** Duck-typed against `NodeMap`, which `compiler/types.ts` defines over
 *  this module's `AssembledNode`, so importing it here would be circular;
 *  plus the word predicate the classes are relative to. */
```

### `packages/codegen/src/compiler/model/node-map.ts::REGEX_CONTROL_ESCAPES`

```text
/** Control escapes decoded to the character they match — classifying by
 *  the escape LETTER gives the wrong class (`\r` is not word-class 'r'). */
```

### `packages/codegen/src/compiler/model/node-map.ts::patternLeadingEdgeClass`

```text
/**
 * Leading character class of a regex source, or `varies` when the leading
 * atom is not one of the shapes this understands (a positive character
 * class, an escape class, or a literal character). A negated class or an
 * alternation/group head bails to `varies` — conservative, never wrong.
 */
```

#### body

```text
// Decode control escapes to the character they MATCH — the
// escape letter itself has the wrong class ('r' is word,
// '\r' is not). Other letter escapes stay the letter:
// escaped punctuation ('\.', '\[') matches itself.
```

### `packages/codegen/src/compiler/model/node-map.ts::edgeClassesOfKind`

```text
/**
 * Edge character classes of a kind's rendered text. Leaves answer from
 * their own literal text (keyword), literal value set (enum), or pattern
 * source (leading atom only — a pattern's trailing class is `varies` in
 * this cut); structural kinds walk their normalized (render-view) rule to
 * the leftmost/rightmost terminal, with nullable edges (optional/array
 * multiplicity) and cycles deciding `varies`.
 * `varies` never causes a wrong static decision — only a boundary left to
 * the runtime writer.
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::ruleEdgeClass`

#### body

```text
// Per-arm cycle-guard fork — see leftmostTerminalImmediate's CHOICE case.
```

#### body

```text
// Forms with no single terminal on this side (nullable
// multiplicity already decided `varies` above).
```

### `packages/codegen/src/compiler/model/node-map.ts::KindEdgeCharSets`

```text
/** Concrete edge character sets of a kind's rendered text — `undefined`
 *  side = not statically enumerable (patterns, nullable edges, cycles).
 *  These are the inputs the static seam law quantifies over; the edge
 *  CLASSES above are their projection. */
```

### `packages/codegen/src/compiler/model/node-map.ts::ruleEdgeCharSet`

#### body

```text
// A nullable edge member (optional/array multiplicity) contributes
// its own edge chars AND falls through to the next member inward —
// both are possible edges depending on presence.
```

#### body

```text
// Each explored member is its own recursion path — fork the
// cycle guard (see leftmostTerminalImmediate's CHOICE case).
```

#### body

```text
// Per-arm cycle-guard fork — see leftmostTerminalImmediate's CHOICE case.
```

#### body

```text
// PATTERN (not enumerable) and forms with no single terminal on
// this side (nullable multiplicity already decided undefined above).
```

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::soleSlot`

```text
/** The one slot of a one-slot compound (an envelope's body, a polymorph's
 *  union), `undefined` for zero or two-plus. The factory surface reads
 *  this — the class is the surface. */
```

### `packages/codegen/src/compiler/model/node-map.ts::atomEndingAt`

```text
/**
 * Identifies the single atom (bracket class, escape code, or literal char)
 * ending exactly at `end`, refusing (returns undefined) whenever that
 * position is itself inside a quantifier — the caller decides whether a
 * quantifier boundary here is the subject atom (already stripped before
 * calling) or a stop condition (the atom immediately preceding a stripped
 * one, which this function never chains through).
 */
```

### `packages/codegen/src/compiler/model/node-map.ts::patternTrailingEdgeClass`

#### body

```text
// A zero-permitting quantifier makes the atom itself absent-or-present; the
// trailing edge is provable only if what precedes it, when the quantified
// atom is absent, would end in the SAME class — sound because both outcomes
// then agree regardless of which one actually rendered.
```

### `packages/codegen/src/compiler/model/node-map.ts::delimiterMembersFor`

```text
/** The `delimiter` bitflag members the grammar permits a caller to select
 *  (leading = 1, trailing = 2, both = 3); empty when neither flank is
 *  optional. ONE derivation for the factory option's union type, the
 *  from() coercer's runtime narrowing guard and the render option's type. */
```

`Delimiter.None` is a member whenever any flank is optional: a parsed node
carries it as a fact, a caller may name it, and a render option may set it
over a declared `Trailing` default.

### `packages/codegen/src/compiler/model/render-rules.ts::RenderRules`

The render rules, and the option arms they were resolved against. An ordinary
site carries its declared arm inside the rule it is read back from, so the map
is redundant for those; a seated site is minted from the rules rather than
baked into one, and reads its declaration here. Absent until
`resolveRenderRules` has an `options:` block to resolve.

### `packages/codegen/src/compiler/model/render-rules.ts::SeatedChild`

The child a seated site belongs to: the kind that occupies the position and
its display name. The edge the site decides is the child's own trailing edge,
which the site carries as its address (`spacing`). A seated site writes no
field of its own — the parent fills the child's.

### `packages/codegen/src/compiler/model/render-rules.ts::seatedSites`

The kind edges scoped to a seat. A kind's trailing edge is global to that
kind, so an attribute takes the same gap after it among statements as among
parameters; a seated site narrows it to one (parent kind, slot, child kind)
so the two can differ. One per admitted child kind of every heterogeneous
repeat slot, addressed `(<parent>)/<slot>:/(<child>)/after` and born with
that path stamped rather than spelled flat for `pathOf` to decompose. Its
address is the child's edge, keyed under the slot (`siteKey`).

Seats are grouped by (kind, slot) and their admitted kinds unioned, because
more than one render rule can reach the same slot. The admitted kinds come
from `slotElementKinds`, the same derivation the element enum is emitted
from, so every seated site has a variant to seat it. A child with no
trailing edge of its own — a pattern leaf — takes none; a fixed-text unit
the list holds is seated from the edge part `RenderRules.unitEdges` records
for it (`seatedUnitKinds`).
A slot admitting one child kind seats that child like any other, so every
sibling gap in the grammar has an address.

An admitted kind is expanded to what renders in its place before it is
seated: a supertype to its concrete members, and a polymorph with no trailing
edge of its own to the element kinds of its slot, recursively. The slot, not
the polymorph's arm list, is what is expanded: arms are named by their
public alias while nodes are keyed by their storage kind, and the slot is the
same derivation the emitter drills when it seats the arm. A supertype never has an edge
and a body-less polymorph parent has none either — nothing renders them — so
the child the renderer sees in the slot is the member or the arm, which is
the kind the site is looked up by. A polymorph that does render, such as a
decorator with its `@` token, keeps its own edge and is seated as itself. Without the expansion a `statements` slot whose union holds a
`declaration` supertype or an `export_statement` polymorph had no site for
anything under them, and a top-level gap rule reached only the union's leaf
members.

Each seated site takes the arm its child's global edge already resolves to.
The parent fills unconditionally, so a seated site always decides the edge
inside its slot; inheriting the arm is what lets the whole space be minted
without moving a rendered byte.

A declaration on a seated address overrides that inheritance. An ordinary site
carries its declared arm because the arm is baked into the render rule the site
is read back from; a seated site has no rule of its own, so the arms
`resolveRenderRules` resolved ride with the rules (`RenderRules.declared`) and
the minting reads them there.

### `packages/codegen/src/compiler/model/site-preferences.ts::withDeclaredArms`

The `options:` block resolved against every site, not only the ones the render
rules hold. A delimiter, a separator's token, a quote style and a statement
terminator are declared options with defaults like any other; they are simply
collected here rather than injected into a rule, so this is the pass that can
see them.

A site whose arms do not admit a declared value is passed over, so one broad
address may span sites of different arm spaces without failing on the ones it
does not fit. An address that names sites and is admitted by none of them is
refused — the arm is wrong, not merely inapplicable.

`requireHit` is false for `registerOptions` and `undeclaredSeparatorSites`,
which run before any render rules exist: their site set lacks the spacing
sites, so an address naming none of its sites is skipped rather than
refused, since it may name a spacing site. Every other caller refuses an
address that names no site.

It registers nothing: it returns the sites with their arms and, beside
them, the candidates the declarations resolve to with their arms and modes,
which `registerOptions` stamps. An address that names both a candidate and
a spacing site is refused (`OPTION_DECLARATION_CANDIDATE_AND_SPACING_SITE`),
every such address in one halt.

### `packages/codegen/src/compiler/model/supertype-members.ts::buildSupertypeMembersMap`

```text
/**
 * Supertype kind name to its transitive member set, each member beside its
 * display (the name the parser types it by): the wrap emitter's
 * `SUPERTYPE_MEMBERS` table, which drives read-time drilling through
 * transparent supertypes, so only true supertypes belong here.
 * `supertypeMembersByDisplayName` is the wider union map the options
 * emitter uses.
 */
```

### `packages/codegen/src/compiler/model/site-preferences.ts::SitePreference`

```text
/**
 * One preference at one site: the kind and slot that own it, the label that
 * is its option key, the arms a user may pick (each a kind, or bitflag text
 * for the delimiter), the arm that applies when nothing is set, where it
 * came from — declared by `preference()`, synthesized for a separator's
 * spacing, or synthesized for a list's optional flank — and for synthesized
 * spacing the address of the gap it governs (`spacing`).
 */
```

`origin` is the `SeamOrigin` `withDeclaredArms` recorded when a declaration
reached the site; an undeclared site has none and plans as the fallback.
`edgeLiterals` rides through from the `RuleSpacingSite` so the cascade paths can
be built here as well as in `render-rules.ts`. `outward` rides through the same
way: the options table lowers an outward site's literal default to cascade
strength, and leaves a keyword's word default or an explicit preference
declared, since those state what the grammar's author wants at that gap.

### `packages/codegen/src/compiler/model/site-preferences.ts::collectSitePreferences`

```text
/**
 * Every preference at every site, real and synthesized, in one list the
 * options emitter can group without knowing which is which. Declared
 * preferences come from slot arms carrying a label. Separator spacing is
 * read from the render rules after `spaceRenderRules` has written the
 * whitespace choice into each separator (spacingSitesOf), so a site is
 * wherever the multiplicity-bearing rule lives: a list kind owns its own
 * spacing however many owners share it. The `delimiter` preference is one
 * per separated-list kind with an optional flank, on the list kind itself.
 */
```

A separated list whose separator is a choice of literal tokens is a
`separator` site on the list kind (`<slot>_separator`, label
`separator`): its arms are the choice's literal kinds
(`separatorArmKinds`) and its default is the one the `options:` block
declares at `<kind>/<slot>:/separator/kind`. A separator site with no
declared default is not an option site: it is left out of the returned
sites and no default is stamped, so the list's factory takes the
separator as a required input. The grammar reports it as a blocking
`separator-default-undeclared` record from `undeclaredSeparatorSites`,
the same resolution. A declared arm no site admits is a build error
(`withDeclaredArms`).

It registers no option and stamps nothing: it returns the sites. The model
must already be registered (`registerOptions`). Compile resolves the block
without the render rules' spacing sites, so a pair of addresses that only
those sites rank can give a list delimiter, a separator or a choice site a
different arm here. Such a site is refused with `option-address-invalid`,
naming both addresses: one address must extend the other, which ranks the
same in both. A model that was never registered is refused the same way
wherever the block gives a site an arm, and at every delimiter site.

### `packages/codegen/src/compiler/model/site-preferences.ts::resolveSitePreferences`

Every site with its resolved default, before undeclared separator sites
are set apart, and the option registrations the declarations resolve to:
the one resolution `registerOptions`, `collectSitePreferences` and
`undeclaredSeparatorSites` read. `requireHit` is passed through to
`withDeclaredArms`. Spacing sites are among the sites only when the config
carries render rules.

### `packages/codegen/src/compiler/model/site-preferences.ts::undeclaredSeparatorSites`

The separator sites no `options:` entry gives a default. The
`separator-default-undeclared` check reports these; the emitter leaves
them out of the option sites.

### `packages/codegen/src/compiler/model/site-preferences.ts::isUndeclaredSeparator`

A separator site whose default is still the undeclared arm.

### `packages/codegen/src/compiler/model/site-preferences.ts::PreferenceSource`

Where a site preference comes from: `declared` (a labelled slot arm),
`spacing` (a separator gap or flank written by `spaceRenderRules`),
`delimiter` (a list's optional flank), or `separator` (a list's choice of
literal separator tokens). The options emitter groups by it: `delimiter`
and `separator` sites are per-kind keys with no top-level label.

### `packages/codegen/src/compiler/model/site-preferences.ts::separatorArmKind`

The catalog kind of one of a list's separator token arms (`AssembledList.separatorTokenArms`): a string arm's token kind, or a symbol arm's display name. A token with no catalog kind is a build error naming the list.

### `packages/codegen/src/compiler/model/site-preferences.ts::SitePreferencesConfig::renderRules`

```text
// The spaced render rules the synthesized spacing sites are read from;
// absent (fixture node maps without a kind catalog) means no spacing sites.
```

### `packages/codegen/src/compiler/model/render-rules.ts::spaceRenderRules`

```text
/**
 * The render-side injection of whitespace choices, applied to every render
 * rule and read by nothing but the options and render emitters. Every rule
 * with array multiplicity that the slot table knows, and whose content
 * admits extras, gets the whitespace choice written into its separator:
 * `seq(choice(_tight, _space, _newline), token, choice(...))` for a token
 * separator, the choice alone for an unseparated repeat. Where the grammar
 * renders indentation, the one unseparated array of a kind is further
 * wrapped as `seq(start, array, end)` with `indent` and `dedent` among the
 * flank arms. Every choice's arms carry the preference label and the
 * resolved default exactly as a declared choice does, so sites, node
 * fields, the native fill and the list view are all reads of the rule. A
 * grammar whose `_layout` supertype is empty gets its rules back
 * unchanged; the arms of every separator gap are that supertype's members
 * less `indent`/`dedent` (`whitespaceKindsOf`), the arms of a flank all of them
 * (`layoutKindsOf`).
 * A list whose content admits no extras gets no choice. Its rule id and its
 * slot's source rule ids are stamped as `noExtrasLists`, which the seam pass
 * and the render's join facts read.
 * Assemble and the factory surface never see the injected choices. The
 * declared defaults are not validated here: `seamRenderRules`, the pass
 * that follows the seam-stamping dry run, validates them once over every
 * site of the finished rules.
 */
```

### `packages/codegen/src/compiler/model/render-rules.ts::spacedSeparatorOf`

```text
/** The three parts of a spaced separator — the choice before the token, the
 *  token, the choice after — or the single gap choice of an unseparated
 *  repeat under `after`; undefined for a separator the pass left alone. */
```

### `packages/codegen/src/compiler/model/render-rules.ts::spacingSitesOf`

Every synthesized spacing site the render rules hold, in rule order: for a
separator or flank the kind whose rule carries the multiplicity, the slot
the rule id maps to, the address (`spacing`) and its label, and the resolved
default; for a token seam the kind whose seq holds the choice, the token's
kind name as the slot, and the field name (`<token>_<side>`) as the key. Each
site carries the address its part was minted with; nothing parses one back.
A site is `outward` only when every occurrence of it is. A seam whose token is the kind's own
display is the kind's edge, and its site is stamped `kindEdge` here, where
that is known. Rule order is what the depth walk
(`validateIndentDepth`, `DEPTH_SITES`) relies on: a flank's start precedes
its array's sites and its end follows them. One entry per kind × node
field; two seams of one token in one kind resolving to different defaults
is an error, since they share one node field.

A kind edge that opens or closes with a choice of two or more tokens
(`edgeLiterals`), where the member beside the seam is a slot with no
multiplicity, also gets one arm site per token: address `<token>_<side>`, the
edge's own arms and default, its own seam address (the arm token, on the
edge's side), and `edgeArm` carrying the token's kind id (stamped where the render rules
recorded the arm's default from the token's catalog entry). A face on one token then resolves that arm alone, and the
edge's own address reaches the edge and every arm. An edge whose first or last
member is optional or a run has no slot to read an arm from and keeps its single
site.

After the walk it appends the seated sites (`seatedSites`), which carry no
node field of the kind that holds them.

### `packages/codegen/src/compiler/model/render-rules.ts::seamRenderRules`

The token-seam pass, run on the spaced rules after the template emitter's
seam-stamping dry run. In every seq of every rule, a boundary whose left
or right member is a punctuation literal gets a `choice(_tight, _space,
_newline)` on the token's side: `<token>_after` after a left token,
`<token>_before` before a right token, both when two tokens meet. The
choice's field name and label are that key; its default arm is the
resolver's answer for the kind, falling back to the right member's
`staticSeamBefore` stamp so every default reproduces the current bytes.
Boundaries touching a whitespace choice (a separator's, a flank's) and
flank wrappers are left alone; so are rules some other rule references
with `inline: true`, since an inlined body prints into the referencing
kind's node, which holds no field for it. A kind the model holds as a
text leaf (a pattern leaf or a lexed pattern, `isTextLeafKind`) is not walked
at all: it renders as its own text, so a layout site inside it could not
change a byte, though the boundaries around the kind do get theirs. Finishes by validating the
declared defaults over every site of the result. Then every compound kind
that owns its edges (`ownsKindEdges`) gets its kind edge seams
(`withKindEdges`), except on a side `tightKindEdgesOf` finds tight; a
seated unit whose after side is tight gets no unit edge either. Each
kind's tight sides (`tightEdgeSides`) are computed once and carried in
the result as `tightSides`: `withKindEdges` reads a kind's own, and the
kind flag table reads the grammar root's, which keeps its edges on those
sides. A grammar
with no layout kinds gets the spaced rules back untouched.

#### token interior

```text
A lexed kind is skipped by the interior seam pass: template text inside a token is written by the kind's own
render function, so no address inside it can carry a preference. The kind still sits among its neighbours; that
spacing comes from the parent's seams.
```

The same holds for a trivia kind's token interior (`triviaInterior`): no interior seams, and a kind inside it owns
no edges; the trivia kind's own edges stay.

### `packages/codegen/src/compiler/model/render-rules.ts::withKindEdges`

A kind's edge seams: when the kind's rule is a seq, a whitespace choice
labelled `<kind>_before` becomes its first member and one labelled
`<kind>_after` its last, both default `tight` unless the grammar declares
otherwise, with the grammar's seam arms (`SeamArms`), so a group such as
`match_block_arms` can indent its whole content from its edges when its
braces belong to a parent. When the kind's rule is a flank wrapper (a
list kind whose array is flanked), the edges go around the wrapper, which
must stay a three-member seq to be read as flanks. The bracket that opens a kind is that rule's
first member, so no seq boundary holds the seam before it; these two
choices are where it lives, and naming them by the kind reaches keyword
edges (`else_clause_before`) as well. A side where the kind meets its
neighbour tight (`tightEdgeSides`) gets no edge choice and records no
arms, except on the grammar root: the file's start and end are gaps of
their own, so the root keeps both edge choices to classify and write its
source flanks, and its tight sides become flanks only (its entry in `tightSides`). A rule that is not a seq holds no literal of its own and
is returned unchanged.

The kind's edge terminal cascades onto the edge: when the seq opens (or
closes) with a literal token, or with a choice whose every arm is a token,
`edgeLiteralsOf` names them as a set and the edge's `SpacingPart` carries it as
`edgeLiterals`, so the site answers to those tokens'
grammar-wide face as well as to `<kind>_before`/`_after` (see
`site-addresses.ts::addressSites`). `arguments` opening with `(` takes the
`_`-scope `"("/before` arm as its before-edge default without a row of its
own; a kind row still overrides it, and a kind whose edge is a slot cascades
nothing.

The grammar root always owns its edges, whatever its rule's shape: a root rule that is not a seq (python's `module`, regex's `pattern`) is wrapped in one to hold them. Its edges are the render's own flanks, not seams between neighbours, so their defaults come from `rootEdgeKinds` and the writer writes them at the start and the end of a render instead of dropping them there: the root's generated render writes them through `RenderSink::root_edge`. A parsed root keeps its source flanks: rendered untouched, its slice already holds them; rebuilt through `$with`, its prepare classifies the tree bytes before its first and after its last coordinate item into these sites (`rootEdgeStamp`), and an item that was rebuilt leaves the edge to the options and the default.

The after edge of a line-terminated kind (`lineTerminatedKinds`) is the exception to the `space` fallback: its arms are `lineBreakingKinds` and its default is the first of them, so `line_comment_after` is `newline`. A kind with no seq rule, such as python's pattern-leaf `comment` or typescript's lexed `hash_bang_line`, owns no edges; the runtime still breaks after it, from the line-terminated fact itself, which reaches the runtime as `KindFlags::LINE_TERMINATED` in the grammar's `KIND_FLAGS` table.

### `packages/codegen/src/compiler/model/render-rules.ts::seatedUnitKinds`

The fixed-text kinds (`isFixedTextLeaf`) that a seated list renders as
elements: typescript's `empty_statement` among statements, `true` and `this`
among array elements and arguments. A list gap is the earlier element's
`after` edge, so a unit a list holds gets a seat like a node; without one the
gap after it had no address, and a built, edited or snapshot list wrote
nothing after it (`;x;`). The expansion is `seatedElementKinds` over the same
seats `spacingSitesOf` finds (`seatsOf`), stopping at a kind that owns its
edges; it runs on the spaced rules, ahead of the seam pass that mints them.

A seated unit gets a seat and nothing else: its rule is not wrapped in edges,
so it mints no kind-edge site and no edge row, and nothing that spaces it
outside a list moves. `seamRenderRules` records the part its `after` edge
would have (`kindEdgeSeam`) in `RenderRules.unitEdges`, and `seatedSites`
seats it from that part as it seats a node from its edge site. At render the
unit writes only the arm a list gap stamped on it (`render_edged`).

### `packages/codegen/src/compiler/model/render-rules.ts::kindEdgeSeam`

One edge seam of a kind: the whitespace choice labelled `<kind>_<side>`,
with the arms and default `edgeSeamArms` gives that side and the edge
literals the rule opens or closes with. `withKindEdges` wraps a rule in two;
a seated unit's `after` part comes from one that no rule holds.

### `packages/codegen/src/compiler/model/render-rules.ts::edgeSeamArms`

The arms and default of a kind's edge on one side: the root's edges default
to `rootEdgeKinds`, a line-terminated kind's after edge admits only line
breaks and defaults to a newline (`lineBreakingKinds`), and every other edge
takes the grammar's seam arms.

### `packages/codegen/src/compiler/model/render-rules.ts::seatsOf`

Every seated list of the render rules: a repeat with a spaced separator, as
(kind, slot, rule id), in the rule walk's post-order. `spacingSitesOf` mints
the seated sites from them and `seatedUnitKinds` finds the units they hold.

### `packages/codegen/src/compiler/model/render-rules.ts::slotOf`

The name of the slot a repeat writes (`slotWrittenAt`). A spaced separator
outside any slot fails codegen.

### `packages/codegen/src/compiler/model/render-rules.ts::renderedElementKinds`

What renders in place of an element kind, stopping at a kind `edged`
answers: a supertype's concrete members, and a polymorph's slot element
kinds, recursively.

### `packages/codegen/src/compiler/model/render-rules.ts::seatedElementKinds`

The rendered element kinds of each seated list, grouped by (kind, slot) and
unioned over the rules that reach the slot (`renderedElementKinds`).

### `packages/codegen/src/compiler/model/render-rules.ts::ownsKindEdges`

Whether a kind gets edge seams: it is a compound node, and it is either
visible or a hidden kind with no visible twin of the same public name,
since the two would claim the same `<kind>_before` key.

#### token interior

```text
A lexed kind owns no edges: a token that reads as one text spaces against its neighbours through the parent's
seams, exactly as a text leaf does.
```

### `packages/codegen/src/compiler/model/trivia.ts::lineTerminatedKinds`

The kinds whose text ends only at a line break (`lineTerminated`) and that are not the end of another such kind: the outermost of each chain of line-ending kinds. A kind reached through the end edge (`lineEnds`) of a line-terminated kind is its tail, so the break belongs after the enclosing kind, not twice. rust `line_comment` is in the set and its `line_comment_regular`, `line_comment_doc_*`, `line_comment_extra_slashes` and `doc_comment` tails are not; typescript has `comment_line`, `hash_bang_line` and `html_comment`; python and scm have `comment`. Trivia and non-trivia kinds are one set: a `hash_bang_line` ends its line exactly as a comment does. Memoised per node map.

Such a kind's after edge admits only the line-breaking arms and defaults to the narrowest of them. Anything written after it on its row would be read as its text.

At render time the same fact guarantees the break, whether or not the kind owns an after edge. python's `comment` and typescript's `hash_bang_line` are lexed leaves and own none. After any node of a line-terminated kind, whether a native node, a source coordinate or detached trivia text (`RenderSink::end_line_after`), the writer holds at least one line break at trivia strength (`RenderSink::hold_line_end` with `LineHold::Terminated`). The hold is a floor, not an override: a mark without a line break never replaces it, and a wider break widens it whatever its strength, so a blank line declared after the kind or kept from the source gap survives. It also survives the end of a render, where other held seams are dropped. An entry whose span includes its own terminator, such as a rust `//!` doc comment or a python `\` continuation, has already written that break. So one break comes off whatever would follow it: its after edge, a join, a deferred run's end seam, or the owner's seam restored after its own-line trailing run.

An owner's after edge belongs after its trailing entries, so the sink sets it aside while an own-line trailing run renders (`RenderSink::take_seam`) and merges it back after the run (`restore_seam`). Two line breaks merge by width whatever their strengths: the wider wins, and a break is never narrowed or added to. A blank-line separator after `fn g() {}` therefore still follows a trailing `// t`, as `fn g() {}\n// t\n\nfn h() {}`.

### `packages/codegen/src/compiler/model/render-rules.ts::withArmEdgeSeams`

A choice whose arms end (or start) in a token gets that token's seam inside
each such arm, since the token meets the member beside the choice only when
its arm renders: `for (init; cond; inc)` seats `semi/after` in the
initializer's expression arm and nowhere else, so `for (let i = 0; i < 3; …)`
spaces after its `;` while `for (;;)` stays tight. A bare token arm is
wrapped in a sequence to hold the seam; a sequence arm takes it at its edge.
An arm's token is its literal (`literalTokenOf`), for a reference to a
visible punctuation kind that kind's text (`punctuationReferenceTokenOf`),
or for a keyword slot its slot name (`keywordSlotOf`), so
`choice(static, abstract)` seats `static_after` and `abstract_after` each in
its own arm.
A choice that is itself one seam site (a token set or an enum slot, which
`seamNameOf` names as a whole) is left to the boundary's own token seams.
An arm that is itself a choice is walked the same way, so a terminator of
`choice(choice(automatic, ';'), ',')` seats `semi/before` and `comma/before`
each in its own arm, as `choice(automatic, ';', ',')` does.
Runs from `withTokenSeams` on both neighbours of every boundary, before
those seams are placed.

### `packages/codegen/src/compiler/model/render-rules.ts::withTokenSeams`

One seq's members with the seam choices inserted; any other rule, a flank
wrapper, or a seq with one member is returned as is. A neighbour that is
itself a nested seq contributes its edge member: the seam then goes inside
the group, first for a `_before`, last for an `_after`, so an optional
clause such as `optional(seq('=', value))` carries `eq_before` and renders
it only when the clause does. The default arm is still the parent
boundary's stamp. A boundary `admitsNoSeam` answers yes for gets no seam,
on the members or on their choice arms, and its right member is stamped
glued (`gluedBefore`), so the emitter never falls back to spacing two
literals there. A boundary where the right member is tight only after the
left one (`tightAfter`) gets the same stamp when the left member is
required; when the left member is optional, the right token's before seam
goes in the absent branch (`inAbsentBranch`), rendering only when the left
member is absent; a left member of any other multiplicity fails generation
(`tight-boundary-shape`). A right token's before seam is stamped `outward`
when the token can be its kind's first: the seq is at the rule's left edge
(`leftEdgeSeqIdsOf`) and every member before the token can be absent
(`opensRule`). Such a token faces whatever precedes the node, as a kind edge
does, so its literal default is written at cascade strength.

### `packages/codegen/src/compiler/model/render-rules.ts::writesNothing`

The emptiness reader `opensRule` passes to the shared law (`realizesEmpty`):
whether a render rule can write nothing at all. A multiplicity that doesn't
guarantee one settles it as empty, and a rule with no children writes its
text. A seq is then empty when every member is and a choice when any arm is.
It differs from `slotEmptiness`, which asks whether a rule realises with no
slot value and so counts a literal as empty.

### `packages/codegen/src/compiler/model/render-rules.ts::opensRule`

Whether what follows these members can be the first thing their seq writes:
each is a whitespace choice or can write nothing.

### `packages/codegen/src/compiler/model/render-rules.ts::leftEdgeSeqIdsOf`

The ids of the seqs whose first written thing can be the rule's first: the
rule itself, a choice's arms, and any seq reached over members that can all be
absent. A seq that is itself optional is left out. Its members are written
only together, and its `optional` is pushed down onto them, so a member's own
multiplicity can't say whether it is absent alone: the `:` of
`optional(seq(label, ':'))` never opens its node. The seams of a choice's
punctuation arms (`withArmSeams`, `withArmEdgeSeams`) are not stamped
`outward`.

### `packages/codegen/src/compiler/model/render-rules.ts::edgeMember`

The first or last member of a nested seq that is not a flank wrapper; the
member a parent boundary reads the group's edge token from.

### `packages/codegen/src/compiler/model/render-rules.ts::withEdgeSeam`

A nested seq with a seam choice prepended or appended.

### `packages/codegen/src/compiler/model/render-rules.ts::tokenNameOfText`

The token name a literal's text answers to: the public catalog kind name of
the entry that literal text resolves to, or nothing for whitespace-only text
or a text with no catalog entry. It is the one derivation of "literal text
to seam token", called by the seam pass when it mints a site and by the
per-slot enum emitter when it pairs a site to a literal arm, so the two
never disagree on a name.

### `packages/codegen/src/compiler/model/render-rules.ts::punctuationTokenOfNode`

The token name a model node answers to when it is a visible punctuation leaf
(`isVisiblePunctuationLeaf`): the name of its text through `tokenNameOfText`.
Nothing for any other node, so a keyword, a hidden delimiter and a compound
name no token. The one place that turns a punctuation kind into a token
identity, read by the rule-side reader below and by the template emitter's
slot lookup.

### `packages/codegen/src/compiler/model/render-rules.ts::slotPunctuationTokenOfNode`

The token name a slot's value answers to when seams are gated into its presence
branch: `punctuationTokenOfNode`, else the name of the text of any fixed-text
leaf that is not word-shaped. The fallback covers a hidden keyword leaf whose
text is punctuation (an optional comma held as a keyword-presence slot), which
no visible-punctuation test accepts, so its `<token>_before` seam still finds
the slot that owns it.

### `packages/codegen/src/compiler/model/render-rules.ts::punctuationReferenceTokenOf`

The token name of a rule that is a reference to a visible punctuation kind,
wherever it sits: a choice arm, or a member of a seq, optional or not. A
member `choice('.', field(optional_chain))` has a string arm and a symbol
arm, and `seq(object, optional(field(optional_chain)), '[', …)` holds the
reference in the seq itself; neither is a literal to `literalTokenOf`, and
this gives the reference the same token identity as a bare `?.` written
elsewhere, so a `_` row for `?.` reaches all of them. A reference is a
token however it is fielded; a keyword reference is not one, because a
keyword face resolves through the word default.

### `packages/codegen/src/compiler/model/render-rules.ts::literalTokenOf`

The catalog kind name of a member that renders as a fixed literal, keyword
or punctuation: a non-optional STRING that is not a scalar slot, or a
SYMBOL carrying a `literal` and no field. Whitespace-only text is not a
token, and a literal with no catalog kind gets no site. A keyword seam is
what reaches `from 'x'`, which the lexical rule leaves tight.

### `packages/codegen/src/compiler/model/render-rules.ts::isDisplayedLiteral`

A literal member shown under another kind's name: a string, or a symbol carrying `literal`, with an `aliasedTo`
display (a contextual keyword distributed as `alias('default', $.identifier)`). It renders as that display, so it
names no seam of its own: `literalTokenOf`, `punctuationReferenceTokenOf` and `armSeamName` pass over it, and its
spacing is addressed through the display like any other member of that kind.

### `packages/codegen/src/compiler/model/render-rules.ts::literalSlotOf`

The slot name of a member that renders a literal chosen per node: a
fielded literal that is a slot (a `nonterminal` string, or a linked symbol
carrying `literal`), or a choice whose leaves are all literals under one
field name, the field read from the leaf or inherited from the nearest
enclosing choice (an operator choice nests one choice per precedence
group). A slot of keywords only (`and` / `or`, an `in` operator) is a slot
too, so the keyword's word-default face exists beside a cascaded opener;
the exception is an all-keyword slot that is optional (`isOptionalRule`),
which stays unseamed because a seam beside such a marker would break the
emitter's collapse of modifier-ordering arms into one gate per marker.
Such a member joins a seam like a punctuation literal, named by the slot
instead of the token. A fielded string that renders as plain text is a
token, not a slot, and keeps its token seam.

A slot registered as a choice (`registeredOption === 'choice'`) with one literal
spelling is named by that literal's token kind, not by its field: the arms it
chooses between write the token's own `<token>_before` sites, so the member
joins the token seam and the field name stays free of any collision with a
token's. A registered slot of several spellings is named by its field, as an
unregistered one is, so its spacing sites are `x:/before` and `x:/after`; the
bare field address names the option (`matchAddress`).

### `packages/codegen/src/compiler/model/render-rules.ts::armSeamName`

The seam name a single literal arm of an enum contributes: its own anonymous
token's catalog kind. Word-shaped arms name nothing unless `includeWords`
asks for them: `withArmSeams` asks only for a choice that also has a
punctuation arm, so `typeof` and `void` beside `!` get their own seams
while an all-keyword choice keeps its slot seam. The resolver is the
anon-only one, because this asks which token identity a text already has,
not which rule answers to that name.

### `packages/codegen/src/compiler/model/render-rules.ts::withArmSeams`

An enum's choice with each punctuation arm wrapped in its own seam pair, so
one enum spaces `,` and `::` differently in the same position — a single
site on the enum could only say one thing for all its arms. An arm that
names nothing is left bare rather than vetoing its siblings; a choice where
no arm names anything is returned as is.

### `packages/codegen/src/compiler/model/render-rules.ts::seamNameOf`

The name a member contributes to a seam beside it: its literal token's
catalog kind, else the token of a reference to a visible punctuation kind
(`punctuationReferenceTokenOf`), else its literal slot, else its enum slot, else its keyword
slot, else nothing.

### `packages/codegen/src/compiler/model/render-rules.ts::keywordSlotOf`

The slot name, the field name as the model spells it (case kept, like the key it may derive from), of a member that is a field referencing a keyword node
(`AssembledKeyword` with the `word` flag), such as an arrow function's
`async`. It names a seam like an enum slot does, so a cascaded
opener after the marker meets the keyword's face instead of nothing. An arm
of a choice that holds one slot's alternatives
(`RenderRulesConfig.choiceArmNodes`) is left alone, since that choice is one
site. A member of an arm's sequence, and an arm of a choice of different
slots, name their seams as in a flat sequence: the emitter folds a slot's
own seams into its presence gate, so the modifier-ordering arms of
`public_field_definition` still fold into one gate per marker, each with its
sites.

### `packages/codegen/src/compiler/model/render-rules.ts::choiceArmNodesOf`

The arms of each choice in a kind's rule that holds one slot's alternatives,
by identity. A choice each of whose arms is a field, each a different one,
holds different slots, and none of its arms is marked; nothing inside an
arm is marked either. The seam pass computes it once per kind and hands it
down as `RenderRulesConfig.choiceArmNodes`; leaves keep their identity
through the rebuild, so `keywordSlotOf` can ask whether a member is such an
arm.

### `packages/codegen/src/compiler/model/render-rules.ts::isOptionalRule`

Whether a member, or any arm of a choice member, is optional.

### `packages/codegen/src/compiler/model/render-rules.ts::keywordKindOfLiteral`

The model kind of a literal when that kind is a keyword the grammar's `word`
rule claims — the catalog entry's node is an `AssembledKeyword` — and
undefined otherwise. A keyword is a word-shaped literal by construction
(`assemble` builds one only when the text matches the grammar's word
matcher), so the class test is the whole answer; no text is matched against
a pattern here. The template emitter reads the kind to gate a mixed slot's
seams on its keyword values.

### `packages/codegen/src/compiler/model/render-rules.ts::isKeywordText`

Whether a literal's kind is a keyword: `keywordKindOfLiteral` finds one.

### `packages/codegen/src/compiler/model/render-rules.ts::isKeywordSeam`

Whether the members a seam names are all keywords: a literal token, a
literal slot or choice whose leaves are all keywords, an enum whose values
all are, or a keyword-typed field. It feeds the `wordShaped` flag of
`seamChoice`.

### `packages/codegen/src/compiler/model/render-rules.ts::literalTextOf`

The fixed text a member prints, or undefined when it prints a slot, nothing
(an optional literal), or something decided at render time.

### `packages/codegen/src/compiler/model/render-rules.ts::inlinedRuleNames`

Every rule name some rule references with `inline: true`; their bodies
print inside the referencing kind, so they own no seam sites.

### `packages/codegen/src/compiler/model/render-rules.ts::seamChoice`

The whitespace choice of one seam, token or kind edge: its address
(`SeamAddress`), field name that address's label `<token>_<side>`, the
resolved default arm, and the grammar's seam arms (`SeamArms`). `resolveSeam`'s
`origin` rides along on the `SpacingPart` into `whitespaceChoice`, which
stamps it beside `default: true` on the resolved arm's member — the one
place this fact is decided; nothing downstream re-derives it.

### `packages/codegen/src/compiler/model/render-rules.ts::SeamArms`

The arms every seam of a grammar admits and the symbols that spell them:
the whitespace kinds, or every layout kind when the grammar
renders indentation, on both sides of every token, since an indent may
open after a token or before one (`lbrace_after`, a method chain's
`dot_before`) and its dedent close wherever the kind's depth walk pairs
it.

A site whose arms are narrower than the grammar's (a line-terminated after edge) carries its own `defaultArm`, which `resolveSeam` takes in place of the grammar default when no declaration reaches the site.

### `packages/codegen/src/compiler/model/render-rules.ts::isSeamChoice`

A whitespace choice whose members carry a seam address, which is how the
template emitter and `spacingSitesOf` tell a seam choice from a separator's or
a flank's.

### `packages/codegen/src/compiler/model/render-rules.ts::seamPartOf`

The `SpacingPart` of a seam choice, its address typed as a `SeamAddress`; a
choice that is not a seam is an error.

### `packages/codegen/src/compiler/model/render-rules.ts::seamChoiceDefault`

Reads back everything a seam choice's resolved default arm was stamped
with, in one scan of its members — the label (member 0's address,
spelled by `spacingLabelOf`), the `origin` (`undefined` for a
separator gap's whitespace choice, which `resolver.resolveSeparator`
builds without one), and the arm itself, read off the default member's
`annotations.arm`, which `whitespaceChoice` stamps as it builds the
member. The template emitter's `seamChoiceBetween` is the one
caller — it reads both facts off a single found node rather than scanning
twice, and never reads a member's address itself to guess either
one.

### `packages/codegen/src/compiler/model/render-rules.ts::isAnyWhitespaceChoice`

A separator spacing choice or a five-arm whitespace choice (a flank, a
kind edge or a token seam of an indenting grammar): the members a seam is
never injected beside.

### `packages/codegen/src/compiler/model/render-rules.ts::validateIndentDepth`

Indent and dedent pair within one kind: walking the kind's sites in rule
order (`spacingSitesOf`), a `dedent` default with no open indent before it
is a build error naming the site, and a kind that ends with an indent
still open is a build error naming the kind. Any site may carry either
arm: an array flank, a kind edge, or a token seam such as `lbrace_after`
closed by `rbrace_before`, all fields of one node written by one
render function. The generated resolver runs the same walk over a user's
options (`DEPTH_SITES`) and the writer asserts its depth at the end of a
render. The walk is flat: sites in different arms of one choice count
together, which the writer's assertion covers.

### `packages/codegen/src/compiler/model/render-rules.ts::admitsDepth`

Whether a site's arms include `indent` or `dedent`, the sites the depth
walk visits.

### `packages/codegen/src/compiler/model/render-rules.ts::siteAt`

The user-facing address of a site: `<kind>.<slot>_<side>` for a flank,
`<kind>.<address>` otherwise.

### `packages/codegen/src/compiler/model/render-rules.ts::admitsNoExtras`

```text
/** Whether a repeat forbids whitespace between its elements. A separated
 *  repeat admits it unless the rule itself is tokenized or its elements
 *  admit only a tight join (`elementsAdmitOnlyTight`: immediate, or proven
 *  tight before each element by the join-seams derivation; a seam proven
 *  tight only before the whole list does not glue its elements), or its
 *  separator token admits only one (`admitsOnlyTight`): the elements are separate nodes
 *  whatever kinds they may be, so a choice element that may be a token
 *  (a typescript enum member may be a `number`) does not glue the list.
 *  An unseparated repeat is glued when the rule or anything beneath its
 *  content is tokenized or immediate, or names a lexical kind
 *  (`isLexicalSymbol`: string and template fragments, python string
 *  content). With `plainTokens` false, a `token(...)` that is not immediate
 *  does not count: extras can't split such a token, but they can sit
 *  between two of them. `collectGaps` writes no gap choice for a repeat
 *  this answers true for with `plainTokens` true, and stamps it in
 *  `noExtrasLists` only when the rule is itself tokenized, the grammar's
 *  extras admit no space (regex's class atoms), or it also answers true
 *  with `plainTokens` false. */
```

### `packages/codegen/src/compiler/model/render-rules.ts::isLexicalSymbol`

A kind no extra can split: an external scanner token, or a kind whose rule is
lexical all the way down (`isLexicalRule`). Python's `string_content` is one
(a repeat of an external, two immediate tokens and a supertype of immediate
escapes), so the pieces of a string's content admit no whitespace between
them. A kind with any non-lexical leaf is not, so a statement that merely
contains a `_newline` external does not glue its list.

This answers "can extras occur inside this node", not "does the parser issue
this as a token" (the catalog's `terminal` fact). The two
differ both ways: a nonterminal made only of lexical leaves (`string_content`)
admits no extras, and so does a `token(...)` rule the parser files as a
nonterminal because it is used more than once. It reads the facts the render
rules already carry (the `tokenized` / `immediate` stamps and the externals),
never a rule's shape.

### `packages/codegen/src/compiler/model/render-rules.ts::isLexicalRule`

Every leaf of the rule is tokenized, immediate or a lexical kind; a choice or
supertype is lexical when all its members are. A bare literal or pattern is
not: keywords in a repeat stay separable. With `plainTokens` false, a tokenized leaf that is not immediate does not count either.

### `packages/codegen/src/compiler/model/render-rules.ts::armOf`

The whitespace arm a choice member stands for, as `whitespaceChoice` stamped
it. A member without one is not a whitespace choice's and fails.

### `packages/codegen/src/compiler/model/render-rules.ts::anonTokenNameOfText`

The display of the anonymous token with this text: the name an arm seam is
labelled by (`armSeamName`), and the key `armSeamPairsOf` finds that seam
under, so the two can never name it differently.

### `packages/codegen/src/compiler/model/render-rules.ts::gapOf`

```text
/** What sits between two elements: a literal separator token named by its
 *  catalog kind, a choice of literal tokens named by the list kind (no one
 *  token names it, so its labels read `<kind>_separator_space_before` /
 *  `_after`), or nothing. A token with no catalog kind is a build
 *  error. */
```

### `packages/codegen/src/compiler/model/render-rules.ts::DefaultResolver`

Resolves each site's default: the arm the `options:` block declares for it
(`declaredOptionArms`, keyed by kind and address, with supertype and
wildcard declarations already matched to the sites they reach), otherwise
the grammar's default arm, derived once in the constructor
(`defaultWhitespaceKindOf`) and the same for a separator gap, a flank and a
seam. A site's label is its address; a seam's resolved arm must be one its
site admits.

`declaredOptionArms`'s map values are `DeclaredArm` (`{ arm, origin }`),
`origin` being `PreferenceOrigin` (`site-addresses.ts`, `Exclude<SeamOrigin,
'fallback'>`) — `'preference'` for a kind- or supertype-scoped declaration,
`'literal-default'` for a wildcard (`_`-scope) one, decided once in
`resolveLabels` from the winning entry's address (a leading `_` segment
vs. a named one) and never re-derived downstream. `#resolve` adds the
third state, `'fallback'`, when no declaration reaches the site at all —
the full three-value type, `SeamOrigin`, is defined once at the types
layer (`types/rule.ts`, alongside `RuleAnnotations.origin`) since it needs
to be nameable there without importing back up from this module.
`resolveSeam` is the only caller that surfaces the fallback state;
`resolveSeparator`/`resolveFlank` only need the arm and discard origin —
separator gaps and flanks are outside the seam census's origin tracking.

A `'word-default'` origin marks a seam on a keyword that no row reaches:
`resolveSeam` gives it the grammar's default arm but at the declared
strength, so a keyword never loses its space to a cascaded tight — `return
(x)`, `typeof (x)`, `case (1)` — while a declared tight (`return;`,
`pub(crate)`) still wins by rank. It applies to token seams, literal and
keyword slots, enum slots, and the keyword arms of a mixed operator choice;
kind edges never carry it, because a kind edge whose first token is a
keyword takes its space from the fallback. `spacingSitesOf` and `partOf`
carry the origin for this state only, since it is a fact of the rule and
not of any declaration.

A fourth origin, `'cascade'`, marks a site whose arm came from its edge
token's `_`-scope face through the cascade path rather than from a row
naming the site; `resolveLabels` decides it, and `render-options-rs.ts::seamStrength`
turns it into the middle strength tier the writer honours.

A seam site that states its own default (`SeamArms.defaultArm`) uses it instead of the grammar's. There is no positional fallback: a site whose arms exclude the grammar default and that states none stops codegen with the address and its arms.

### `packages/codegen/src/compiler/model/display-name.ts::DisplaySource`

Why a node has the display it has. `catalog`: its own catalog row names it
(the parser's symbol for the kind). `supertype`: a supertype tree-sitter issues no symbol for,
legitimately rowless. `phantom`: any other rowless node, either a kind semmetree
mints that the parser never sees (the operator enums) or a grammar rule whose
every use aliases it away (python `keyword_identifier`). The rowless sources
share one naming rule but stay distinguishable: a phantom is debt the
phantom-kind ratchet counts, a symbol-less supertype is not.

### `packages/codegen/src/compiler/model/display-name.ts::stampDisplay`

The display a node is constructed with, decided from the catalog row the
node resolved once (`kindEntry`, via `findOwnKindEntry`): the row's display when there is one (`catalog`),
else its own kind through `displayOfParserName`, labelled with why it has no
row. Nothing downstream
derives a display from a kind name.

### `packages/codegen/src/compiler/model/display-name.ts::displayNameOfEntry`

The display of a catalog row: the parser's own symbol for it (the alias
fold's `parseName`, else `symbolName`, or the kind of an anonymous row)
through `displayOfParserName`. A hidden rule
whose parser symbol is its own spelling (typescript `_ternary_qmark`, shown
as `"?"`) is shown as that anonymous token, so it displays as the anonymous
row carrying the same literal (`qmark`), or by its own kind when there is no
such row (python `_not_in`). A spelling never answers as a display. Sites
that hold a literal's row rather than a node read this directly: an
anonymous token has no node.

### `packages/codegen/src/compiler/model/display-name.ts::displayOfParserName`

The one naming rule for a name the parser does not show: a hidden-prefixed
parser name (rust `_let_chain`, `_token_keywords`; python
`_simple_statements`) addresses as `undisplayedKindAddress`, and any other
parser name is its own display.

### `packages/codegen/src/compiler/model/display-name.ts::displayNameOf`

The display of a kind of this grammar, read off its node's stamp. A name
that is not a node is a codegen error; a site that holds a second display for
a kind (a `parseKind`, an alias target) carries it itself
(`displayNameOfRef`).

### `packages/codegen/src/compiler/model/display-name.ts::ownsItsDisplay`

Whether a kind's display is its own name. Where two kinds share one display,
which happens when a symbol-less supertype shares the name of a visible kind
(typescript `_identifier` and `identifier`), the one that owns the display
holds the options hint home (`emitOptionsHints`), and any other collision
fails at codegen. A hidden storage aliased to one name is a single node:
assemble mints no second node under the alias name, so the storage itself
carries the display (typescript `_lhs_expression`, typed `LhsExpression`).

### `packages/codegen/src/compiler/model/display-name.ts::displayedKinds`

The display of every node: the names an `options:` block may use as kinds
(`readOptionsBlock`), and the set `hintEmitterOf` tells kinds from labels by.

### `packages/codegen/src/compiler/model/display-name.ts::displayNameOfRef`

The display at one reference site: the alias target when the reference is
aliased, else its storage name.

### `packages/codegen/src/compiler/model/render-rules.ts::SpacingPart`

One whitespace choice of a spaced separator, flank or seam: the node
field it becomes (the site key), its address (`spacing`, which its label is
spelled from), its default arm and the arms it admits, read from the choice's
own members.

`edgeLiterals` is set only on a kind edge whose seq opens or closes with a
literal token or a choice of tokens: the public names of those tokens (one
element in the single-token case), stamped on the whitespace
choice's own annotations by `whitespaceChoice` and read back by `partOf`, so
`spacingSitesOf` can carry it onto the `RuleSpacingSite`.

### `packages/codegen/src/compiler/model/render-rules.ts::flanksOf`

The start choice, the array rule and the end choice of a flanked array, a
three-member seq without a rule id whose outer members are five-arm
whitespace choices, or undefined for any other rule. A list kind's edge
seams wrap its flank wrapper in the same shape with the same arm set; their
addresses tell them apart: a flank's outer choices both carry flank addresses.

### `packages/codegen/src/compiler/model/render-rules.ts::flankedSlots`

```text
/** The one spaceable array of each kind that has exactly one, separated or
 *  not: the array the kind's `<kind>_start` / `<kind>_end` flanks wrap. A
 *  kind holding several arrays gets none, since a flank address names the
 *  kind alone. A comma-separated body indents like a block this way
 *  (`field_declaration_list_elements_start: indent`). */
```

### `packages/codegen/src/compiler/model/render-rules.ts::whitespaceTextOf`

The render text of each member of the grammar's `_layout` supertype
(`layoutSymbolsOf`), keyed by arm, for each member symbol
`visibleExternals` declares as a `string(...)`:
`_tight` is `''`, python's `_double_blankline` is `'\n\n\n'`, and `_indent` /
`_dedent` carry the writer's depth marks (`INDENT_TEXT`, `DEDENT_TEXT`,
which `indent()` and `dedent()` stand for). Every whitespace kind is a
literal. A visible external outside the supertype is not whitespace and is
skipped. Flanks are injected only when both indentation kinds are declared.

### `packages/codegen/src/compiler/model/render-rules.ts::RuleSpacingSite::padding`

Set on a token seam (never a kind's own edge) whose default is `space` and whose origin is a kind row's `preference`: the face pads the content between two tokens, as rust's `{` after and `}` before around an initializer list. The template emitter reads it to fold such a seam into the presence gate of the optional slot beside it.

### `packages/codegen/src/compiler/model/render-rules.ts::RuleSpacingSite::address`

```text
// The option key of the site: the slot site key under its kind for
// separator spacing, `<kind>_start` / `<kind>_end` at the top level for an
// array flank.
```

### `packages/codegen/src/compiler/model/site-addresses.ts::addressSites`

Every site with its canonical path, sorted. A site's index in the result is its
site number, which is what makes a prefix-scoped declaration a contiguous range
rather than a scan.

A site that names `edgeLiterals` (a kind edge whose kind opens or closes
with those literals) also gets one `cascadePaths` entry per token:
`[kind, literal, side]`, the path that token's own seam would have inside that
kind. `cascadePathsOf` builds them; the primary `path` stays `[kind, side]`, so `options.ts` keys and
kind rows are unchanged.

An arm site of such an edge (`edgeArm`) has the token's path `[kind, literal,
side]` and a `parentPath` of `[kind, side]`: an address that names the edge
(`matchAddressWith`) reaches the arm through its parent path as well as its
own. The edge itself still takes the unanimous face of its tokens through the
cascade, since a coordinate of that kind is written from the edge's own site.

### `packages/codegen/src/compiler/model/site-addresses.ts::pathOf`

A site's address decomposed into path segments, read from the address a
spacing site carries (`spacing`), and from the key and label of a declared
preference. No spelled seam, separator or flank key is parsed here.

A seam is named after one of three things, and each takes its own segment. A
seam whose name is the rule's own kind is that kind's edge, and takes no
segment beyond the side. A seam named after an anonymous token becomes a
literal segment carrying the token's TEXT rather than its catalog name, because
an address names a token the way an author writes it — `"{"`, not `lbrace`; the
two are joined through the catalog, which the only caller already holds. Every
other seam is named after a field, and takes a field segment.

The catalog is in hand wherever it is consulted, because a seam's token name is
minted from it — a site can carry one only if the catalog existed when the site
was made. So the absence of an entry is not a phase that ran too early; it means
the seam names a field, which is the remaining case.

A separator is named by its address rather than by its key, because a gap
with no token keys as `<slot>_separator_space`, which reads as a token named
after the slot. The address says which it is: a token separator
carries the token's text as a literal segment and a side; the empty gap
carries neither, so it addresses as `<slot>:/separator` — one place, whether
or not a token sits in it.

A side is a bare name segment. That is what the canonical order recognises, so
a kind's own edges sort after everything nested beneath them and each subtree
stays contiguous.

A site that was born knowing its path returns it unchanged. No decomposition
branch produces a kind-match in the middle of a path, so a seated site could
only be spelled flat to be parsed back — the address exists to be read.

A declared preference is named by its label, which its address already spells
as `<slot>_<label>` — a delimiter, a quote style, a statement terminator. Each
addresses as `<slot>:/<label>`, so `content_quote_style` reads
`content:/quote_style`. The separator is the one with children: the spacing
around it nests as `<slot>:/separator/before` and `/after`, so the token it
chooses takes the terminal `kind` rather than sitting where its own sides
live.

### `packages/codegen/src/compiler/model/site-addresses.ts::matchAddress`

The sites an address names: itself and everything beneath it. A wildcard
matches any segment and `(_)` any kind, so an address with an interior wildcard
is a scan while a concrete prefix is a range. A kind-match segment naming a
supertype matches every site whose segment names one of its members, through
`membersOf` (`supertypeMembersByPublicName`), so `(statement)/after` reaches
the members' sites the way the flat `Members` fan-out did; a site path itself
always names the concrete kind.

An address that ends at a field names, on a kind whose field is a slot registered as an option (`optionSlot`, from `optionSlotsOf`), that option alone: the spacing sites beneath the field are reached only through `x:/before` and `x:/after`, so no one declaration names both an option and its own spacing sites. A caller that passes no predicate, such as a test over hand-built sites, matches by prefix alone.

`matchAddressWith` is the form that says how each hit was reached: through
the site's own path, or through one of its `cascadePaths` (the hit then names
the token index). Only an address whose
head is the wildcard (`_`-scope) may cascade: a kind-scoped literal row names
the token's interior seam in that kind and must never reach the exterior
edge of a kind that closes with the literal it opened with (closure pipes,
quotes, backticks). `matchAddress` is the same match with the flag dropped.

An edge over a set of tokens takes a cascaded face only when every token has
one and they are the same arm: `resolveLabels` records, per cascaded site,
the arm each token's most specific cascading row gave it, and applies the
face only if all tokens are covered and agree. A disagreeing or partly
undeclared set takes no cascade and stays at its fallback. The rows of one
set overlap on the site by construction, so the nesting check ignores
cascade hits on a token-set site; the one-token edge is the one-element case
of the same path.

### `packages/codegen/src/compiler/model/site-addresses.ts::isWildcardHead`

Only a grammar-wide (`_`-scope) token face cascades onto a kind edge: a
kind-scoped literal row names the token's interior seam in that kind, and
must not reach the exterior edge of a kind that closes with the same
literal it opened with.

### `packages/codegen/src/compiler/model/supertype-members.ts::unionMemberNames`

The direct member names of a union node, or `null` for a node that is not one: a supertype's subtype names, a polymorph parent's symbol arms. The membership predicate `supertypeMembersByDisplayName` hands to `buildMembersMap`.

### `packages/codegen/src/compiler/model/supertype-members.ts::buildMembersMap`

The one expansion behind both maps: keys are the nodes `directMembers` recognises, values their transitive members by kind, enums expanded to their resolved kinds (`memberKindsOf`). The two public maps differ only in the predicate they pass.

### `packages/codegen/src/compiler/model/supertype-members.ts::memberKindsOf`

The kinds a read stamps for a value of one kind: an enum's resolved member kinds (`AssembledEnum.resolvedKinds`), since a read stores the member's own kind id and never the enum's; any other kind, or an enum none of whose members resolved, stands for itself.

A polymorph's arms are its own membership, full stop: an "is a"
relationship. Chasing each arm's own union too would fold a sibling
grouping's members into this one's ("contains", never "is a"): a polymorph
grouping is-a its path-carrying arm, but that arm's own union (its `path`
field's admitted kinds, including `scoped_identifier`) is not also the
grouping's membership. Only a true supertype's subtype chain expands
transitively: that is the parser's own "is a" hierarchy.

### `packages/codegen/src/compiler/model/supertype-members.ts::supertypeMembersByDisplayName`

The union map keyed and valued by displays (`displayNameOf`): the form an
address spells, so a `(supertype)` segment is compared with a site's concrete
kind by the same name on both sides. A union here is a
supertype (members = its subtypes) or a polymorph parent (members = the symbol
arms of its pure choice), so an address naming a variant parent reaches the
sites on its variants exactly as one naming `_expression` reaches expressions;
a polymorph parent is not transparent at read, which is why it is absent from
`buildSupertypeMembersMap`. Built once per caller and threaded into
`matchAddress` and `resolveLabels` rather than derived inside them, so the
membership has one source.

### `packages/codegen/src/compiler/model/layout-kinds.ts::LayoutKindsMember`

The names of the `LayoutKinds` constants a generated file names.

### `packages/codegen/src/compiler/model/layout-kinds.ts::LayoutKindsRef`

A set of layout kinds as a fact: a named constant, or its bits. An emitter builds it from this; `rustLayoutKinds` spells it for the writers that still write Rust text.

### `packages/codegen/src/compiler/model/layout-kinds.ts::rustLayoutKinds`

The Rust path or `from_bits` call of a `LayoutKindsRef`.

### `packages/codegen/src/compiler/model/layout-kinds.ts::layoutKindsRefOfText`

The layout kind a whitespace text writes: tight, space, tab, or a newline, blank line or double blank line by its break count.

### `packages/codegen/src/compiler/model/layout-kinds.ts::breakingKindsRefOfText`

The bit set of every breaking layout kind with at least as many line breaks as the text, one at the least.

### `packages/codegen/src/compiler/model/layout-kinds.ts::layoutSymbolsOf`

The layout kinds a grammar renders, in declaration order, as arm to
member symbol: the members of its `_layout` supertype
(`LAYOUT_SUPERTYPE`), each armed by its parse name or its display
(`tight`, `space`, `newline`, `blankline`, `indent`, `dedent`, python's
`double_blankline`). A grammar without the supertype is an error: nothing in
codegen lists layout kinds by name, so every spacing site, `options.ts`
union, whitespace text and choice member symbol is read from here.

### `packages/codegen/src/compiler/model/layout-kinds.ts::declaresWhitespace`

Whether the grammar has a `_layout` supertype. Every real grammar does; a unit-test grammar may not, and the model passes that read the vocabulary during assembly skip it there.

### `packages/codegen/src/compiler/model/layout-kinds.ts::layoutKindsOf`

The layout kinds, in declaration order: the arms of `layoutSymbolsOf`, every
`_layout` member, the depth movers among them where the grammar has them. A flank, a kind edge or a
token seam of an indenting grammar chooses among them.

### `packages/codegen/src/compiler/model/layout-kinds.ts::defaultWhitespaceKindOf`

The arm every site falls back to when no declaration reaches it: the arm of
`_space` when the grammar's `_layout` supertype lists it, otherwise the
arm of `_tight`. Enrich admits `_space` only when the grammar's extras accept
a space, so a grammar that cannot lex one between tokens (regex) renders
tight by default instead of emitting text its parser rejects. `_tight` is
always a member; a supertype listing neither is an error.

### `packages/codegen/src/compiler/model/layout-kinds.ts::whitespaceKindsOf`

The whitespace kinds: `layoutKindsOf` less the depth movers (`DEPTH_KINDS`),
the members that write a whitespace run. They are what a separator gap
admits, where moving depth has no meaning.

### `packages/codegen/src/compiler/model/layout-kinds.ts::DepthDeclarations`

Every node that declares each depth move, `indent` and `dedent`, in node-map order; empty where the grammar declares none.

### `packages/codegen/src/compiler/model/layout-kinds.ts::depthDeclarationsOf`

Each depth move's declarations, found by the stamped fact, never by spelling: a kind an external's declared role names (`externalRole`, python's scanner tokens), and a fixed-text kind whose text is the depth mark (`INDENT_TEXT`/`DEDENT_TEXT`, the members `enrichWhitespace` mints). It keeps every match, so a check over them (`planRenderOptions`) sees a conflicting declaration whatever the node order.

### `packages/codegen/src/compiler/model/layout-kinds.ts::DepthMembers`

The kinds that move indentation depth by one level, `indent` and `dedent`, each absent where the grammar has none.

### `packages/codegen/src/compiler/model/layout-kinds.ts::depthMembersOf`

The grammar's depth pair: the first declaration of each depth move that `depthDeclarationsOf` finds. The template's structural depth and a layout run's excess both use this one pair. A grammar whose declarations of one move name more than one kind never reaches them: `planRenderOptions` refuses it (`depth-move-declared-twice`).

### `packages/codegen/src/compiler/model/layout-kinds.ts::RootEdgeKinds`

The default layout kinds of the grammar root's two edges.

### `packages/codegen/src/compiler/model/layout-kinds.ts::rootEdgeKinds`

The grammar root's edge defaults: `tight` before; after, a line break when the grammar declares file types (`NodeMap.fileTypes`), else `tight`. A grammar with file types has a file surface, and a file ends in a line break; a grammar without them (regex) has no file surface, so its root's render ends where its content does. rust, typescript, python and scm end in a line break; regex does not. A grammar that declares file types but whose whitespace vocabulary lists no line break is a compile error. The sites still admit every arm the vocabulary does, so options can set either edge (force or strip a final newline), and a parsed tree's own flanks outrank the default (`withKindEdges`).

### `packages/codegen/src/compiler/model/layout-kinds.ts::lineBreakingKinds`

The seam arms of a site that admits only line breaks, the after edge of a line-terminated trivia kind: the spacing arms whose whitespace kind's literal text contains a line break (read from the `_layout` members' own text, never from the arm names), and the site's stated default, the arm spelled by `_newline` (`NEWLINE_MEMBER`). A grammar that lists no `_newline` stops codegen, since such a site would have no default.

### `packages/codegen/src/compiler/model/layout-kinds.ts::LAYOUT_KIND_BITS`

The bit each gap kind takes in a `LayoutKinds` set (`_tight` 1, `_space` 2, `_tab` 4, `_newline` 8, `_blankline` 16, `_double_blankline` 32). The runtime's `LayoutKinds` constants spell the same positions, with bit 64 held for a line continuation. `indent` and `dedent` move depth and have no bit.

### `packages/codegen/src/compiler/model/layout-kinds.ts::LeafEdges`

The two sets a leaf kind is stamped with: `leading`, the gap kinds that may stand before its text, and `trailing`, those that may stand after it, each as `LAYOUT_KIND_BITS` bits.

### `packages/codegen/src/compiler/model/layout-kinds.ts::leafEdgesOf`

A leaf's `LeafEdges`, or nothing when both edges take every gap kind the grammar admits. A gap kind is refused at an edge when its text is not empty and every character of it is one the pattern can begin (or end) with: written there, the lexer would read the text as part of the leaf. `_tight` has no characters and is always taken. A `token.immediate` leaf takes only `_tight` before it. A leaf of fixed text begins and ends with that text's own characters: beside go's `line_break`, whose text is one line break, the lexer reads further line breaks into the leaf, since `\s` is an extra there. A leaf an external scanner gives, whose reach the scanner decides, or a pattern the automaton cannot read, takes every kind at the edge it cannot decide. A grammar that declares no whitespace has no sets.

### `packages/codegen/src/compiler/model/layout-kinds.ts::indentChars`

The characters a render's `indent` unit may be made of: the literal texts of the `INDENT_MEMBERS` (`_space`, `_tab`) the grammar's `_layout` supertype lists, in that order. rust, typescript, python and scm give `' '` and `'\t'`; regex, which admits neither, gives none and has no `indent` option. A node map with no `_layout` supertype (`declaresWhitespace`) admits no member, so none either. The one fact behind the `IndentChar` type in `options.ts` (`renderOptionsModule`) and the runtime's `OptionTables.indent_chars` (`planRenderOptions`), so the type and the runtime check cannot disagree.

### `packages/codegen/src/compiler/model/layout-kinds.ts::newlineArms`

The spellings of one line break a render may take: `NEWLINE_ARMS` when the grammar's `_layout` supertype lists `_newline`, none otherwise (a node map with no `_layout` supertype admits no member, so none either; regex lists `_newline` and so has the option, though it has no `layout.indent`). The one fact behind the `LineEnding` type in `options.ts` and the runtime's `OptionTables.newline_arms`, so the type and the runtime check cannot disagree.

### `packages/codegen/src/compiler/model/layout-kinds.ts::PREFERRED_NEWLINE`

The line ending a render spells breaks with when none is set: `_newline`'s canonical text, the preferred arm of its choice. The generated `defaults()` takes it from here.

### `packages/codegen/src/compiler/model/layout-kinds.ts::indentUnitOf`

The grammar's declared render indent unit, checked against `indentChars`. A grammar with indent characters must declare `indent` in its `options:` block, and a missing declaration throws naming the grammar; the unit must be non-empty and made only of those characters. A grammar with none (regex) must not declare one, and gets the empty unit. The unit is the one source of the render default: `renderOptionsInput` emits it into `defaults()`, and the runtime's format extractor compares parsed sources against it.

### `packages/codegen/src/compiler/model/layout-kinds.ts::layoutTokenKindsOf`

The kinds of the layout tokens in the node map, as a set.

### `packages/codegen/src/compiler/model/layout-kinds.ts::terminatorOnlyKinds`

The list item kinds that spell nothing but their list's terminator: a fixed-text leaf (`isFixedTextLeaf`) that is an item of some list slot, whose text is a fixed token another item of the same slot ends with as its own (`ownEndTextsOf`). A list slot is a compound's slot with a repeated value (`isRepeatedMultiplicity`: `array` or `nonEmptyArray`) that carries no separator: in a separated list the separator delimits the items, so an item's own last token is never the list's terminator (rust's `..` beside a range pattern, java's `this` beside `qualified_this`, in comma lists). Its items are that value's kinds with each supertype expanded to its subtypes (`itemKindsOf`). rust has `empty_statement` (its `source_file`, `block` and declaration lists, where `const_item` and `expression_statement_terminated` end with `;`); typescript has `empty_statement` (statement lists and switch bodies, where statements end with `semi`) and `empty_member` (class bodies); csharp has `empty_statement` (blocks, switch sections and its preprocessor top-level lists); java has `semi` (program, block, constructor and switch statement lists); python, go, scm and regex have none. Memoised per node map.

The emitter stamps the kinds as `KIND_TERMINATOR_ONLY` (`kindFlagsOf`). At render time no line break goes before such a kind, whatever the options' arm for the list's gaps (`RenderSink::stay_on_line`). The writer keeps the gap's kinds that do not break the line and writes it tight when none remains. It keeps the break where a line end is held, so a `;` after a line comment still starts the next line; at a line start or a block body's start; and at a list's flank, so a block's first item is unaffected.

### `packages/codegen/src/compiler/model/layout-kinds.ts::itemKindsOf`

The kinds a list slot's item of `kind` can be: the kind itself, or for a supertype each of its subtypes, expanded again where a subtype is a supertype. `seen` stops a cycle; a kind the node map lacks gives nothing. `terminatorOnlyKinds` compares one item against the others of the same slot through it.

### `packages/codegen/src/compiler/model/layout-kinds.ts::ownEndTextsOf`

The fixed tokens a kind ends with as its own: each literal at its end edge (`endTerminals`), and the text of each fixed-text leaf named there, such as typescript's `semi` or the empty `_automatic_semicolon`. Content named at the end edge is not followed, so a kind whose last slot can hold an expression does not end with that expression's tokens: rust `()` ends a `type_cast_expression` only as its type, and is no terminator of `_let_chain`.

### `packages/codegen/src/compiler/model/site-addresses.ts::resolveLabels`

Each site's arm, with the narrowest address that reaches it winning.
Specificity is the site set rather than the path length, because two addresses
can reach one site from different roots with neither a prefix of the other. Two
addresses whose sets overlap without one containing the other are a conflict,
reported before anything is written, so an ambiguous pair fails rather than
resolving by declaration order.

Two declarations can reach the identical set of the sites one resolution sees
while one address extends the other. The longer one wins: its sites lie within
the shorter's in every resolution, so a resolution that sees fewer sites ranks
the pair as one that sees all of them does. The shorter one can then win no site,
so it is applied before every other entry and no other pair changes order.

A site one address only reaches through the cascade of a token face is not part of that overlap when the other address names it directly: the direct row refines the cascaded one, so a kind row may span its members (a kind and the variants nested under it) even though the grammar-wide face cascades onto the kind's own edge. The cascade never overwrites a site a direct row reaches, whichever order the entries are resolved in.

Declarations and bindings are resolved together, because both are an address
with an arm: a binding takes its arm from the label it names, a declaration
carries its own. Where the two reach the identical set the declaration wins, so
a site bound to a label may still default to something else — the binding then
decides only which key moves it, not what it starts as.

An address naming no site is an error, so a typo cannot resolve to a silent
no-op. The exception is a declaration that some binding names as its label: a
label is a virtual kind and matches no site by construction.

`requireHit` is what lets one block be resolved twice against different site
sets. The render-rule pass sees only the sites the rules hold, so an address
naming a delimiter or a separator token is passed over rather than refused;
the pass that sees every site is the one that refuses an address naming
nothing.

A site an entry reached only through its cascade path resolves with origin
`'cascade'` rather than the entry's own origin: the arm is the token's
grammar-wide face inherited by the kind edge, which the writer ranks below a
declared arm and above the fallback.

### `packages/codegen/src/compiler/model/site-addresses.ts::addressSegments`

A written path read as an address. The first segment is the kind, so a bare
name at the head is the kind it names — that is how a declaration keyed by its
kind in the `options:` block and an address written `(kind)/…` reach the same
site. Parsing stays literal, because a label's head is virtual and must not be
resolved against the grammar.

### `packages/codegen/src/compiler/model/site-addresses.ts::resolveLabels`

Each site's arm, with the narrowest binding that reaches it winning (see
`addressSegments` above for the head-segment normalization specificity
sorts on). The map's value also carries `origin: PreferenceOrigin` —
`'literal-default'` when the winning entry's address has a wildcard head
(a bare `_`), `'preference'` otherwise — decided once here, from the
address text, at the one place a site's winning declaration is chosen.
Every other reader of a resolved arm (`declaredOptionArms`,
`DefaultResolver`, the seam census) consumes this stamp; none re-parses
an address to guess it. `withDeclaredArms` (`site-preferences.ts`), the
other caller, reads `address`, the winning entry's address, for the refusal
that names it.

### `packages/codegen/src/compiler/model/render-rules.ts::declaredOptionArms`

Each site's arm as the `options:` block declares it, keyed by kind and address —
the form the default resolver already looks sites up by. The map's value is
`DeclaredArm` (`{ arm, origin }`), `origin` carried through unchanged from
`resolveLabels`.

It runs between the two render-rule passes, because that is the first point
where the sites an address names exist: they are read off the built rules, not
off the model. `resolveRenderRules` builds both phases once to enumerate the
sites, resolves the block against them, and builds both again with the arms in
hand. Both phases, not just the seam one — a separator's arm is resolved while
spacing, so a pass that reseamed alone would leave every separator on its
fallback.

The second build is safe because rule structure comes from the grammar's shape
and never from a default's value; only the arm a site carries differs. Static
spacing is stamped before each seam pass rather than once, since a declared
separator arm can move the stamp and seam fallbacks read it.

A grammar declaring nothing skips the resolution and the second build.

The block is carried unread from `wire()` through `RawGrammar` to here rather
than being read where it is written. Reading it needs the real kind set, to
reject a virtual label that shadows a kind the grammar has, and wire has only
rule names.

### `packages/codegen/src/compiler/model/site-addresses.ts::pathOf` — the separator's token

A separator gap names the token it flanks:
`(arguments_elements)/element:/separator/","/before`. The token is read from the
site's separator address, which records it with the side; the slot comes from
the site.

Without it a grammar-wide fact has nowhere to live. A comma's leading gap is one
rule across every comma-separated list in a grammar, and every list has a
different kind and slot, so the token is the only thing they share. With the
token in the path, `_/_/separator/","/before` is that rule and a longer path
under one kind is an exception to it, ranked by the ordinary subset test.

### `packages/codegen/src/compiler/model/site-addresses.ts::optionTargetOf`

The model object a choice site's registration stamps, found through the kind's storage node: the supertype itself for a variant choice, otherwise the compound's slot the site names. `registerOptions` stamps it (`registerSlot`), and `optionSlotsOf` reads the stamp back.

### `packages/codegen/src/compiler/model/site-addresses.ts::OptionSlot`

Whether a kind's field is a slot registered as an option. `matchAddress` takes it so that a bare field address on such a slot names the option alone.

### `packages/codegen/src/compiler/model/site-addresses.ts::optionSlotsOf`

The `OptionSlot` a node map answers: a field whose slot carries `registeredOption`, the stamp `registerOptions` writes (`optionTargetOf`). A supertype's variant choice is not a field and never answers true. Every production resolution passes it: `resolveSitePreferences`, the render rules' `declaredOptionArms` and the options emitter's `deriveAddressTables`. Each of these sees a different set of sites, and the stamp is the one fact all of them read, so a bare field address names the same thing in each.

### `packages/codegen/src/compiler/model/site-preferences.ts::SiteCandidate`

A choice slot that could be a site, with the arms its members admit and the
address it would answer to. It becomes a `SitePreference` only where the
options block names it, so the site space holds what a grammar addresses and
not every choice in the model.

It carries its own `path`: the address a candidate answers to is decided where
the candidate is made, and the emitters read that stamp rather than deriving a
path a second time from the address string.

### `packages/codegen/src/compiler/model/site-preferences.ts::choiceCandidate`

The candidate a slot offers when it holds more than one value and every value
names an arm. Arms come from the slot's own members, the way a separated
list's arms come from its separator rule.

An optional slot whose arms are all tokens (each names a kind) also offers a `blank` arm (`BLANK_ARM`): leaving the token out is one of the choices, so a slot with a single token and a blank is a two-arm choice. A spelling slot gets no blank arm, since leaving its token out changes the content, not its spelling.

### `packages/codegen/src/compiler/model/site-preferences.ts::BLANK_ARM`

The name of the arm a registered optional choice slot takes when it holds no token, as a declaration spells it (`preference('blank')`). It is `blank`, not `none`, because a grammar may have a kind named `none` (python's `None`).

### `packages/codegen/src/compiler/model/site-preferences.ts::hasBlankArm`

Whether a slot has a blank arm: it is registered as a choice preference and optional. Builders, the wrap, the options types and the render module all ask here.

### `packages/codegen/src/compiler/model/site-preferences.ts::admitsArm`

Whether a site has an arm of the given value. A declaration registers only the sites that admit its arm, and a label's options entry reaches only those sites, so setting a label never names an arm a site lacks.

### `packages/codegen/src/compiler/model/site-preferences.ts::variantChoiceCandidate`

```text
The options site of a supertype's choice between its variants, addressed `<kind>/variant` and labelled
`VARIANT_LABEL`. It lets a binding pick a default variant at the kind itself (typescript `string/variant` →
quote style) rather than at each slot that holds it.
```

### `packages/codegen/src/compiler/model/site-preferences.ts::armValue`

The option value one arm reports: a terminal value's own text always wins
(a literal IS its text, whatever label it might also carry); otherwise the
arm's stamped `variant` name, falling back to its resolved `kind`.

### `packages/codegen/src/compiler/model/site-preferences.ts::armsOf`

```text
The arms of a choice site with the kind each resolves to, shared by slot choices and supertype variant choices.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::registeredOption`

Whether an `options:` declaration registered this slot as a spelling site: a slot whose values are literal text with no kind ids, such as `0x` and `0X`. A registered slot is no longer part of the configuration a caller supplies; its value is an option that defaults to `optionDefaultArm`.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::configSlots`

The slots a caller supplies, which is every slot except the ones registered as an option. The sole-slot classification reads this list, so a node with one real slot and one registered spelling takes that value directly.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::optionDefaultArm`

The arm an option declared for this slot, stamped once resolution has run.
The factory consults it to pick among arms a bare input fits, so the value it
bakes in is the one the options block chose rather than a second declaration
beside it. Undefined on a slot no option addressed.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::optionDefaultKind`

The kind of the arm `optionDefaultArm` names, stamped beside it from the site's
own arm list. Undefined for a spelling arm (text, no kind) and for the blank
arm. The factory map resolves it to the default's kind id with the same
`armIdOf` the native options table uses.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::resolvedDelimiterArm`

The delimiter member an option declared for this list, stamped by
`registerOptions`. Absent when nothing addressed it, which the factory reads
as `Delimiter.None`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::resolvedSeparatorArm`

The separator token an option declared for this list, stamped by
`registerOptions`. A list that chooses its separator per instance and has no stamp is a
build error naming the arms it admits.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::innerSite`

The gap the kind's one inner side renders at: the last of its `innerGaps`. A node has one inner side, so a kind with several gaps (tree-sitter-go's `expression_switch_statement`, an initializer then a body) renders the side once, at the gap of its body.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::innerGaps`

Where an inner comment can sit in an empty node of this kind: one `InnerGap` per optional or repeat slot, keyed by the slot name, with `precedingTokens` counting the kind's unconditional literal tokens before it in render order.

- A kind has gaps only when its render rule can realise with no slot value (`realizesEmpty` over `slotEmptiness`). A filled required slot, a required choice between slots, or a repeat1 gives every comment a named neighbour, so leading or trailing always holds it.
- A trivia-interior kind (`triviaInterior`) has no gaps: it is lexically one unit.
- A literal token is a text rule or a non-slot symbol of a fixed-text kind (`nonterminal: false`). A grammar that exposes a zero-width scanner token as a named kind (python's `indent` / `dedent`) keeps it as that symbol instead of inlining its text, and it counts in `precedingTokens` as the inlined text did, so exposing it does not remove the kind's empty form.
- A gap whose closing token admits only a tight join is not a gap: tree-sitter lexes no extra there. The token is authored immediate, or the join seams in the caller's context prove it tight (`admitsOnlyTight`), so the answer depends on the run's seams and the gaps are asked for with that context. The same holds for the slotless `interior` gap's second token.
- Tokens under an optional or repeat member, or inside a choice, are conditional and not counted: they are absent from an empty node.
- A slot is found where a rule writes it (`slotWrittenAt`), never at the rule root.
- When several slots share a span, only the first in render order keys it, and the gap's `slots` lists all of them (by storage key, `storageKeyOf`). A slot outside the span, such as typescript's automatic-semicolon terminator after `}`, is not in it. The root gap's `slots` are every slot with no token before it, plus the slot that keys it.
- A kind with several gaps still has one inner side (`innerSite`).
- A gap before the kind's first token or after its last is not inner: tree-sitter gives an extra outside a node's own tokens to the parent. A kind with no unconditional token is the exception only when it is the grammar root (`grammarRoot`), since only the root can hold an extra there (rust `source_file`, python `module`, typescript `program`). Its one gap is its first repeat slot in render order, or the root's own rule when that is the repeat slot (scm `program`), because `inner` carries the comments of an empty repeat: a comment-only file is a root whose statements are empty. A root none of whose slots repeats holds its statements in one list node, the last slot, which keys the gap (go `source_file`). An optional single slot before it (`shebang`, `hash_bang_line`, `package`) never owns the gap.
- A compound with no slots and at least two tokens has the one gap `interior` after its first token.

Slotless leaves carry no gaps. A merged literal such as rust `unit_expression` `()` no longer records its token split, so an inner comment there is a read diagnostic and a count in the trivia validation row.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::flagGap`

The slot before which the inner trivia renders in a node whose only children are its flags' keywords (C#'s `class ?` constraint, rust's variadic `mut ...`). Such a node has no child that holds sides, so the parser gives it the comment between its tokens as inner trivia, though the kind with its flags unset has no gap of its own. A flag's keyword counts as a token here: the gap is the first slot with a token or a flag before it and a flag or a token after it that admits more than a tight join. A kind with a named token of its own (rust's `self`) has none, since that token holds the comment.

### `packages/codegen/src/compiler/model/node-map.ts::FlagGapCtx`

The context of `flagGap`: that of `innerGaps`, and whether a slot is a flag, which only the node map's storage answers (`keywordPresenceKind`).

### `packages/codegen/src/compiler/model/node-map.ts::GapWalk`

What the one walk that `innerGaps` and `flagGap` read finds in a kind that can realize empty and is not lexically one unit: the kind's rule and its slots by rule id, its slot occurrences, and its unconditional tokens, each marked tight when it admits no extra before it. A token is `named` when the parser names it in its tree.

### `packages/codegen/src/compiler/model/node-map.ts::InnerGap`

One inner-comment position of a kind: the empty slot that keys it (or `interior`), the number of the kind's unconditional literal tokens before it, and `slots`, the storage keys of every slot that shares its span between the tokens that flank it. A built node of the kind is empty when nothing that owns sides is stored in those slots (`innerRegions`).

### `packages/codegen/src/compiler/model/node-map.ts::EdgeTerminal`

What a rule can begin or end with: a `literal`, a `pattern`, another kind (`symbol`), or nothing (`empty`, which an empty literal also reads as).

### `packages/codegen/src/compiler/model/node-map.ts::EdgeCtx`

Which end of a rule `ruleEdgeTerminals` reads: `start` or `end`.

### `packages/codegen/src/compiler/model/node-map.ts::ruleEdgeTerminals`

The one walk over a rule's edge. A sequence reads its outermost member on that edge, falling inward through members that can be empty; a choice reads each of its arms; an optional or repeated rule adds `empty`. `lineEnds` classifies the `end` terminals and `leadingTerminals` returns the `start` ones, so both edges share one reading of the rule.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::leadingTerminals`

How this kind's text can begin, read from its own rule by `ruleEdgeTerminals`. Symbols are left for the caller to resolve through the node map, as `lineTerminated` does for the end edge.

### `packages/codegen/src/compiler/model/node-map.ts::slotEmptiness`

The emptiness reader `innerGaps` passes to the shared law (`realizesEmpty`): whether a render rule can realise with no slot value. Optional, repeat and optional-element rules can; a slot occurrence (a rule that writes a slot, `slotWrittenAt`) cannot; a rule with no children (a token, a non-slot symbol) can. A root that writes a slot, which is never a sequence, is a slot occurrence only when its slot is required, because a kind's sole slot also carries the root's id while the root is the whole body around it.

### `packages/codegen/src/compiler/model/node-map.ts::GapWalkCtx`

Whether the `innerGaps` walk is under an optional, repeat or choice member, where tokens are conditional.

### `packages/codegen/src/compiler/model/node-map.ts::seqEdgeTerminals`

A sequence's terminals on one edge, given its members ordered from that edge inward: the first member's, plus the next member's when the first can be empty.

### `packages/codegen/src/compiler/model/trivia.ts::triviaKinds`

The single predicate for which kinds can be trivia entries: the kinds the grammar lists in `extras`, the whitespace kinds its lexical extras match (`whitespaceTriviaKinds`), every subtype of a supertype listed there, transitively, and every supertype whose members are all trivia (`extrasClosure`, which wire's `extraRuleNames` shares). Memoised per node map. The TriviaEntry type union, the runtime's accepted entry kinds, loose classification and the trivia native node read it. No trivia flag is stored on nodes and no scm role decides it.

The depth members (`depthTriviaKinds`) are trivia kinds too: a layout run read from a parsed tree carries its excess indentation as indent and dedent entries.

### `packages/codegen/src/compiler/model/trivia.ts::triviaWithoutFullForm`

The kind ids of the trivia kinds with slots, and of the kinds with slots that only trivia is made of (`triviaInterior`), that have no full form (`fullForm`), so whose slots do not hold all of their text. A comment is one token, its content between the fixed texts it opens and closes with, so its parts spell it. C#'s preprocessor directives are several tokens, and the blanks between those and a comment behind them are in no slot; two of them have parts of several tokens, as `#line`'s `(1, 2) - (3, 4)` is. The kind flag table marks them `KindFlags::KEEPS_TEXT` (`kindFlagsOf`), so a parsed one keeps its text beside its slots and prints that until one of them changes.

### `packages/codegen/src/compiler/model/trivia.ts::namedExtras`

Whether the grammar has trivia that isn't whitespace: an extra with a kind of its own (`ruleListParts` of `extras` names one), such as a comment or python's line continuation. Regex, whose only extra is a line-break pattern, has none. Emitted as `SurfaceKinds::named_extras`; the work that exists only for a placed entry (placing extras at parse, finding a list's edge item) runs only for a grammar where it is true, or a tree that holds an `ERROR`. It errs only toward true: a named extra the parser never produces costs the gated work and changes no answer.

### `packages/codegen/src/compiler/model/trivia.ts::depthTriviaKinds`

The grammar's depth pair (`depthMembersOf`) as trivia kinds, when the grammar reads whitespace as trivia at all (`whitespaceTriviaKinds` is not empty): the members a layout run spells its excess indentation with.

### `packages/codegen/src/compiler/model/trivia.ts::lexicalExtrasRun`

A text made of one or more of the grammar's node-less extras: the `nodelessExtrasRun` link stamped on the node map, over the PATTERN and STRING extras and the SYMBOL extras naming hidden rules. A visible extra such as a comment is a node, never part of the run. Undefined for a grammar with no lexical extra.

### `packages/codegen/src/compiler/model/trivia.ts::whitespaceTriviaKinds`

The `_layout` members a side can hold as entries: those the member table admits (`admitsWhitespaceMember`), the ones whose literal text `lexicalExtrasRun` accepts whole, since tree-sitter skips a run of extras, and the member it declares always admitted, `tight`. An empty text is no run, so `tight` is never parsed as an extra; it is trivia so that a gap the source keeps tight where the options break stores that deviation. The depth marks are excluded (`isDepthText`); `depthTriviaKinds` adds them on their own. This is where the trivia kinds stop being extras alone. The builders of the rest still exist; a trivia position refuses them.

### `packages/codegen/src/compiler/model/trivia.ts::WhitespaceTrivia`

The runtime's reading of loose whitespace text: `run`, the lexical-extras regex, and `kindIdByText`, each whitespace trivia kind's literal to its kind id.

### `packages/codegen/src/compiler/model/trivia.ts::whitespaceTrivia`

`WhitespaceTrivia` for a grammar, undefined when it has no lexical extra. Text the run accepts names the kind whose literal it is exactly; there is no nearest match.

### `packages/codegen/src/compiler/model/trivia.ts::lineTerminated`

Whether a kind's text always ends its line, so the next token must start on a new line: `true` when every arm ends in an open pattern (`lineEnds`, with symbol arms resolved through the node map), `false` when any arm ends in a literal, a closed pattern or nothing, and `undefined` when an arm ends in a kind with no rule to read. An external token is read through its render-only rule. Examples: rust `line_comment` reaches `_line_doc_content` (`.*\n?`) through its doc arms and is true, and so is typescript's `html_comment`, which its scanner reads to the end of the line whether or not a `-->` closes it. Block comments and both python line continuations are false. Memoised per node map and kind. An undetermined trivia kind is the `trivia-line-end-undetermined` grammar diagnostic.

### `packages/codegen/src/compiler/model/trivia.ts::lineBreakTerminated`

Whether every way a kind's text can end reaches a line break outside its span: the kind is one whose node carries the `newline` or `dedent` role (`AssembledNodeBase.externalRole`), or every one of its `lineEnds` is the `dedent` marker or a symbol that is. Closing an indentation level always ends the line, so a kind ending in its dedent holds as one ending in the newline token does, whether or not the parse exposes the dedent as a node. Any other literal, a pattern or an empty end is false; `lineTerminated` reads a `dedent` end as `closed`. It is a different fact from `lineTerminated`: the token lies outside the span of the kind that ends in it (python's `_simple_statements` ends in `_newline`, and its span stops before the line break), so a source slice of the kind never ends its line. Only python declares a newline role: its `_simple_statements`, `decorator`, `suite_inline`, `suite_empty` and, through the dedent, `block` and `suite_block` hold. In rust, typescript and scm only the dedent member kind does, and no regex kind does.

### `packages/codegen/src/compiler/model/trivia.ts::lineBreakTerminatedKinds`

The outermost kinds that hold `lineBreakTerminated` (`outermostEnds`). They reach the runtime as `KindFlags::LINE_BREAK_TERMINATED` in the grammar's `KIND_FLAGS`. After a node of such a kind the writer holds its line end as a `LineHold::Break`: the same floor as a line-terminated kind's, but not written at the end of a render, because the break is not part of the node's span. A render of a node ending in one reproduces its span without the break, so a splice lands before the source's own newline. Their after edges keep their arms: `lineBreakingKinds` reads only `lineTerminatedKinds`. Memoised per node map.

### `packages/codegen/src/compiler/model/trivia.ts::outermostEnds`

The kinds a predicate holds for that are not reached through the end edge (`lineEnds`) of another kind it holds for: the outermost of each chain, so a line end is held once, after the enclosing kind. `lineTerminatedKinds` and `lineBreakTerminatedKinds` both select through it.

### `packages/codegen/src/compiler/model/trivia.ts::emptyForms`

The kinds a builder can make with nothing in them, keyed by kind: every compound with a factory and an inner side (`innerKinds`). Having an inner gap already means the kind realizes empty, so no emitter checks emptiness again. Each gets an `Empty<TypeName>` form, and it throws when another kind already names that type. The result is cached per node map and tight seams (`InnerSideCtx`) because five emitters read it. A kind under a fold is named by the fold (`surfaceNodeOf`), so the fold's builder and each of its kinds name one form, and `emitters/types.ts::surfacedEmptyForms` writes it once.

### `packages/codegen/src/compiler/model/trivia.ts::innerKinds`

The kinds whose template renders an inner side (`innerSite`), cached per node map and tight seams (`InnerSideCtx`), since a run with join seams can close a gap a run without them keeps. The emitted `INNER_SITES` and `emptyForms` read it, so the surface, the facts and the render agree on which kinds take `inner`.

### `packages/codegen/src/compiler/model/trivia.ts::EmptyForm`

One kind's empty form: the emitted type name (`Empty<TypeName>`).

### `packages/codegen/src/compiler/model/node-map.ts::isPatternValue`

```text
True for a slot value that is free text constrained by a pattern rather than a literal.
```

### `packages/codegen/src/compiler/model/render-rules.ts::isLexedKind`

```text
True for a kind whose slot structure is a token interior; such a kind is skipped by the interior seam pass and owns no edges.
```

### `packages/codegen/src/compiler/model/trivia.ts::stampTriviaInterior`

The token-interior rule applied to trivia kinds. A trivia kind (`triviaKinds`)
is lexically one unit: a comment body or a line continuation has no seam a
space could go in without changing what it reads as (`/*!*/` spaced reads as a
doc comment with a space of content; `\ ` before a newline is not a
continuation). The token interior of a trivia kind covers the kinds reachable
only through it, found as a fixpoint over the grammar's normalized rules' references, a
supertype's to its subtypes among them (the doc-comment variants and their markers, and a
C# directive's argument, but not a string literal, which stands in a directive and as an
expression). Those own no seams; the trivia kind's
own edges stay, since it still sits among its neighbours. Stamped once at the end of assemble as `AssembledNodeBase.triviaInterior`; render-rules and `innerGaps` read the stamp.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::grammarRoot`

Whether the kind is the grammar's root rule, stamped once in assemble (`stampGrammarRoot`) from the root link records. Only the root holds extras outside its own tokens.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::externalRole`

The structural-whitespace role (`indent`, `dedent` or `newline`) the grammar declares for this external kind with `role()`, stamped by assemble (`stampExternalRoles`). `lineBreakTerminated` reads the `newline` role. Undefined for every kind without a declaration.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::triviaInterior`

Whether the kind is a trivia kind or reachable only through one (`stampTriviaInterior`): lexically one unit, with no interior seam and no inner gap.

### `packages/codegen/src/compiler/model/render-rules.ts::isImmediateArm`

Whether a choice arm starts immediate: the choice does (a `token.immediate(choice(…))` puts the stamp on the choice, not on its arms), or the arm itself does. `withArmSeams` and `withArmEdgeSeams` write no before seam on such an arm. A before seam defaults to a space, and the writer flushes a held seam past an adjacency mark, so a before site on an immediate token would put back the whitespace the grammar forbids there.

### `packages/codegen/src/compiler/model/render-rules.ts::isImmediateWhenPresent`

Whether the boundary before a seq member is immediate: the member, when it is
present, starts with an immediate token or with a rule the join-seams
derivation proves tight (`startsImmediateWhenPresent` over the config's
`tight` ids, `admitsOnlyTight`). Such a boundary is not a site:
`withTokenSeams` writes neither the left token's after face nor the member's
before face there, and stamps the member glued (`gluedBefore`). When a nullable member is absent, the
member after it keeps its own before face, so the absent case is never left
without a seam of its own.

### `packages/codegen/src/compiler/model/render-rules.ts::gapAddressesOf`

The addresses of a repeat's separator gaps: before and after its separator
token, or the single gap of an unseparated repeat under the `empty` token.
`withSpacedSeparator` builds one whitespace choice for each.

### `packages/codegen/src/compiler/model/render-rules.ts::resolveRenderRules`

Both render-rule passes, with the `options:` block resolved between them.
`stamp` runs on the spaced rules before each seam pass: seam fallbacks read
the static-spacing stamp, and a declared separator arm can move it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertypeEnvelope::aliasTypeId`

```text
Required: the parser's
alias type id, which is the node's identity (`$type`) in place of its
content's grammar id. The reader ships it as `$displayType` beside the
grammar symbol, and the wrap layer's `_ALIAS_ENVELOPES` set (these ids)
makes `_kindOf` dispatch the node to the envelope.
```

### `packages/codegen/src/compiler/model/node-map.ts::CompoundOpts::renderOnly`

The kinds assemble stamps render-only: the externals list's tokens whose body evaluate supplied from `renderAs` (`SimplifiedGrammar::evaluateSynthesized`). Read by the `AssembledLexedPattern` constructor.

### `packages/codegen/src/compiler/model/node-map.ts::CompoundOpts::aliasTypeId`

```text
The alias type id, set by assemble for a kind classified 'alias'. The
AssembledAlias constructor throws without it, since a display with no alias
row could never be dispatched from a read.
```

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertypeEnvelope`

An alias over a hidden supertype (python `as_pattern_target`, rust `closure_parameter`). It is an envelope with one `content` slot holding the supertype; its model type is `supertypeEnvelope`.

### `packages/codegen/src/compiler/model/node-map.ts::isAliasEnvelopeKind`

```text
A display kind the parser only ever issues under an alias symbol, whose node
is either the storage node itself or a container of it: its simplified body
is a single SYMBOL, its catalog row is an `alias_sym`, and its storage is not
surface-hidden (`surfaceHiddenOf`: a supertype storage such as python
`expression` counts as visible, an alias row is never hidden). The per-node choice between storage
and container is made by the reader from the node's grammar symbol.
```

A display a `merge` declares as a fold (`CompoundModelTypeCtx.folds`) is not an alias envelope: it is a node of its own over several kinds. Neither is a display over several tokens: each token stays a leaf of its own, shown under the one name, as C#'s two raw string quotes are under `interpolation_quote`.

### `packages/codegen/src/compiler/model/node-map.ts::displayRefOf`

What a reference an alias shows records of the node it is shown as, or `undefined` when no such node exists and the reference resolves to its storage kind. Slot values and supertype members at such a site resolve to the display, so types, nodes and factories agree with what the read delivers. At an alias envelope the stored id is the alias's (`aliasedToId`). At a fold's display it is the reference's own kind id, the kind under the fold the site holds (`foldedKindOf` reads it back), and a copy's source goes with it (`copyOf`), so a copy shown as a merged kind is still found as that kind's copy.

### `packages/codegen/src/compiler/model/node-map.ts::resolveSlotAliasPairs`

The name-keyed display → storage redirects a slot needs when a node arrives under its display name: from the slot's
aliased values whose parse id differs from their storage id, and from the restamp pairs of any supertype the slot
holds. A redirect is kept only when it is unambiguous — the display has exactly one storage in the slot and is not
itself a storage there. `identifier` over a dozen keyword storages beside `identifier` itself redirects nowhere; the
read's own storage id decides.

### `packages/codegen/src/compiler/model/node-map.ts::surfaceHiddenOfRef`

Whether a slot value's node is hidden on the surface: the node's own `surfaceHidden`, or for an unresolved reference `surfaceHiddenOf` by name.

### `packages/codegen/src/compiler/model/node-map.ts::isSurfaceHiddenIn`

Whether a kind is hidden on the surface, read from its node in the map (`surfaceHidden`), or by name through `surfaceHiddenOf` when the map has no node for it. Emitters ask this instead of testing a name's leading underscore.

### `packages/codegen/src/compiler/model/leaf-pattern.ts::anchoredLeafRegex`

The compiled whole-text regex of a leaf pattern: `^(?:<pattern>)$` with useless escapes stripped, compiled with the `u` flag and then without it. `anchoredLeafRegexLiteral` prints it as the module constant, and the leaf guard emitter tests it against the empty string to decide whether the non-empty check applies, so the constant and the check read one compilation.

### `packages/codegen/src/compiler/model/leaf-pattern.ts::leadingRegex`

A pattern compiled to match at the start of a text only (`^(?:<pattern>)`), with the same escape stripping, flags and error as `anchoredLeafRegex` (`compiledLeafRegex` serves both).

### `packages/codegen/src/compiler/model/leaf-pattern.ts::compiledLeafRegex`

The shared compile behind `anchoredLeafRegex` and `leadingRegex`: strips useless escapes, anchors the whole text or its start, and stops codegen with the kind and pattern when neither flag compiles it.

### `packages/codegen/src/compiler/model/leaf-pattern.ts::anchoredLeafRegexLiteral`

The one derivation of a text leaf's whole-text guard: the kind's `textPattern` with useless escapes stripped, wrapped as `^(?:…)$`, compiled (flag `u` first, then none) and returned as a regex literal built from the compiled regex's own `source`. It returns `undefined` for a kind with no pattern and stops codegen naming the kind when the pattern compiles under neither flag. The factory guards (`buildLeafReConsts`) and the loose coercer's leaf registry both consume it, so a bare string is routed to the kind whose guard it satisfies.

### `packages/codegen/src/compiler/model/leaf-pattern.ts::stripUselessEscapes`

```text
/**
 * Strip ESLint-flagged useless escapes that occur inside tree-sitter
 * grammar regex patterns. These cases appear in real grammars and
 * are safe to strip:
 *
 *   - `\[` inside a character class — `[` has no special meaning inside
 *     `[...]`, so the backslash is decorative.
 *   - `\-` at the end of a character class — a literal `-` after a prior
 *     character set needs no escape when it's the last char in the class.
 *   - `\^` anywhere in a class except its first character — `^` negates
 *     only directly after `[`, so `[\^a]` keeps its escape while
 *     `[^\^$]` becomes `[^^$]`.
 *
 * The stripped pattern must still compile as a RegExp. If it doesn't
 * (some grammar regex we didn't anticipate), fall back to the original
 * pattern so semantics stay identical. Full set-equivalence cannot be
 * checked at codegen time without running both regexes against a corpus
 * — the two specific transformations above are provably safe by the
 * JavaScript regex grammar, so compile-success is the strongest static
 * check we can offer.
 */
```

```text
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
```

#### body

```text
// Inside character class.
```

#### body

```text
// `\[` inside a class → `[`
```

#### body

```text
// `\-` at end of class (next-next is `]`) → `-`
```

#### body

```text
// Otherwise keep the escape verbatim.
```

#### body

```text
// If the stripped pattern fails to compile, the transformation broke
// something — fall back to the original (which we know compiled;
// otherwise this function wouldn't have been called).
```

An escaped character outside a class is copied whole, so an escaped `[` (a literal bracket in a composed token pattern) does not open a class. Inside a class it also drops the escape from a character that is literal there (`+ . * ? ( ) { } | $ / "`), keeping `\\`, `\]`, `\^` and `\-` and every escape that changes meaning.

### `packages/model/src/pattern-automaton.ts::CharSet::of`

A set from any ranges: drops empty ones, sorts, and merges overlapping or touching ranges.

### `packages/model/src/pattern-automaton.ts::CharSet::chars`

The set of the code points in a text.

### `packages/model/src/pattern-automaton.ts::CharSet::union`

The code points in either set.

### `packages/model/src/pattern-automaton.ts::CharSet::complement`

The code points from 0 to `MAX_CODE_POINT` not in the set.

### `packages/model/src/pattern-automaton.ts::CharSet::minus`

The code points in this set and not the other, as the complement of (complement ∪ other).

### `packages/model/src/pattern-automaton.ts::CharSet::has`

Whether a code point is in the set.

### `packages/model/src/pattern-automaton.ts::CharSet::covers`

Whether every code point of the other set is in this one.

### `packages/model/src/pattern-automaton.ts::CharSet::isEmpty`

Whether the set has no code points.

### `packages/model/src/pattern-automaton.ts::CharSet::size`

The number of code points in the set.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::propertySets`

The cache of `unicodeProperty` sets by property body, so each `\p{…}` is enumerated once per process.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::unicodeProperty`

The exact set of a `\p{…}` property body, enumerated by testing every non-surrogate code point against the JavaScript engine's own `\p{…}`. The engine is the source of the property tables, so the automaton reads a property exactly as the leaf guards do.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::Node`

The parsed pattern: a character `set`, a `seq` of items, an `alt` of arms, or a `repeat` of an item between `min` and `max` times (`max` undefined for unbounded).

### `packages/codegen/src/compiler/model/pattern-automaton.ts::UnsupportedPattern`

The parser's signal for syntax the automaton does not read (lookaround, backreferences, word boundaries, anchors, a dangling quantifier, or an unclosed group or class). `patternDfa` catches only this error and returns `undefined`; any other error propagates.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::PatternParser`

A recursive-descent parser of tree-sitter's pattern dialect into a `Node`: alternation, sequence, groups (`(?:…)` and named `(?<n>…)`, which match as plain groups), character classes with ranges and negation, escapes (`\d \D \w \W \s \S \n \r \t \v \f \0`, `\xHH`, `\uHHHH`, `\u{…}`, `\p{…}`, `\P{…}`, and identity escapes), and the quantifiers `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}`, each optionally lazy. Laziness does not change which texts match, so it is read and dropped.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::PatternParser::parse`

The whole pattern as one `Node`; text left over after the top alternation is unsupported.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::NfaBuilder`

Builds a Thompson NFA from a `Node`: each node is wired between a start and an end state. A bounded repeat is unrolled `max` times with an exit after each copy past `min`; an unbounded one loops on one state.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::NfaBuilder::state`

Adds an empty state and returns its index.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::NfaBuilder::fragment`

A fresh start and end state with the node wired between them.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::dfaByPattern`

The cache of `patternDfa` results by pattern text, including the `undefined` of an unsupported pattern.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::patternDfa`

The automaton for a pattern, or `undefined` when it uses syntax the parser does not read. Cached per pattern text. Callers that need an answer turn `undefined` into an error naming the kind (`ruleLineEnds`).

### `packages/codegen/src/compiler/model/pattern-automaton.ts::determinize`

Subset construction from the Thompson NFA. The alphabet is first cut into the atoms that no NFA edge set splits (every range boundary of every edge), so each DFA state tries one representative per atom and groups the atoms by target into one edge set. A DFA state accepts when its NFA subset contains the NFA end state.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::dfaAccepts`

Whether the automaton accepts a whole text.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::reachableFrom`

The states reachable from the seeds along edges whose set the `keep` predicate admits.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::coaccessible`

The states from which some accepting state can be reached: the only states on a path to an accepted text.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::absorbsRestOfLine`

Whether some reachable accepting state loops on itself over every character of `rest`, the grammar's characters that do not end a line, so a match can take in the rest of any line.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::opensLineEnd`

Whether a pattern ends its line: it absorbs the rest of a line (`absorbsRestOfLine`) and never continues past a line break (`armsThrough`). `.*`, `[^\r\n\u2028\u2029]*`, `#!(?<content>.*)` and `.*\n?` open a line end; `[^"\\\r\n]+`, `a.*b` and `[\s\S]*` do not. `undefined` when the pattern is unsupported. `ruleLineEnds` reads it for every pattern end terminal.

### `packages/codegen/src/compiler/model/node-map.ts::seamNeedsSpace`

```text
/**
 * The SpacingWriter's word-seam law over edge CLASSES: a space is owed
 * exactly where word-class text meets word-class text. The one seam
 * decision shared by every static bake — fixed×fixed (classes of the
 * concrete chars) and tag boundaries (classes derived per kind) — so a
 * baked outcome can never disagree with the runtime writer's.
 * Punctuation merge-hazard pairs are decided from concrete characters
 * (the join pair table), never from classes, and are layered on by the
 * caller where characters are known.
 */
```

The template emitter's static seams and the full-form stamp (`stampFullForms`) both apply it, so whether a delimiter is separated from its content is the render's own law.

### `packages/codegen/src/compiler/model/node-map.ts::wordCharPredicate`

The grammar's word-class test for one character: the ASCII table (`wordCharAsciiTable`) over the word matcher, with a Unicode letter-or-number fallback above ASCII, and `\w` when the grammar has no word matcher. The template emitter's `isWordChar` and the full-form stamp's edge context are both this predicate.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::fullForm`

The kind's full form, stamped by `stampFullForms`; undefined when the kind's text is not literal delimiters around one text content.

### `packages/codegen/src/compiler/model/full-form.ts::stampFullForms`

Stamps `fullForm` on every compound whose render SEQ is literal runs around exactly one text content. Text content is a pattern, a pattern leaf, or a choice of the polymorph's own arms that are each a pattern or a kind with a full form (rust `line_comment`, `block_comment`). A kind whose delimiter can be separated from its content by a word seam (`isSeparated`) has none: `global x` or `* as x` hold a space, so they are source text, not the spelling of one token, and those kinds take only their content. Kinds around node content (`parenthesized_expression`) or a fragment list (every `string`) have no full form, and neither does one whose delimiter is an optional flag (rust `char_literal`'s `b`). A kind that holds a text with a `followedBy` must have a full form that opens with it, since only its content can be tested: any other shape stops generation with `followed-text-untested`.

### `packages/codegen/src/compiler/model/full-form.ts::holdsFollowedText`

Whether a rule holds a literal that counts only before certain text.

### `packages/codegen/src/compiler/model/full-form.ts::affixOf`

A render member as a literal delimiter: a STRING, a reference to a fixed-text leaf (its text; rust `outer_line_doc_comment_marker` is `/`), or a field over a choice of strings (a spelling slot, its alternatives). A member with a multiplicity is an optional slot, never a delimiter.

### `packages/codegen/src/compiler/model/full-form.ts::contentEdges`

The edge classes the content starts and ends with: a pattern's leading and trailing classes, a leaf kind's (`edgeClassesOfKind`), or the classes a choice's arms agree on, each arm a kind or a string (its first and last character).

### `packages/codegen/src/compiler/model/full-form.ts::enumContentAsText`

Takes the enum that is a token's whole content out of the affix list, so the
run search sees it as the content between the delimiters. Applies only when
every member is an affix and exactly one carries a slot.

### `packages/codegen/src/compiler/model/full-form.ts::isEnumContent`

A field over a choice of strings: the shape an enum takes when it is a
token's content.

### `packages/codegen/src/compiler/model/full-form.ts::affixEdge`

The edge class a delimiter meets its content with: the class of the last character of the open side, or the first of the close side, uniform across spelling alternatives; none when that side is empty.

### `packages/codegen/src/compiler/model/full-form.ts::isSeparated`

Whether the render can put a word seam between a delimiter and the content (`maySpace`). A token interior (`lexedInterior`) never has one, so number and escape prefixes stay glued.

### `packages/codegen/src/compiler/model/full-form.ts::maySpace`

`seamNeedsSpace` over every concrete class an edge can take: a `varies` edge is word or not-word, so a delimiter ending in a word character before a content that can start with one is separated (typescript `* as` before an identifier).

### `packages/codegen/src/compiler/model/full-form.ts::joinRun`

One side's literal members as one affix: empty when there are none, the member itself when there is one, and the concatenation of fixed texts otherwise. A spelling slot beside other literals has no single text to record, so that run has no full form.

### `packages/codegen/src/compiler/model/full-form.ts::isTextContent`

Whether the one non-literal member between the runs is text: an inline pattern, a reference to a pattern leaf, an enum that is the whole content (`isEnumContent`), or a choice of the polymorph's own arms, each of which is text (`FullForms.isText`).

### `packages/codegen/src/compiler/model/full-form.ts::fullFormOf`

One compound's full form: find the literal runs at each end, require exactly one member between them that is text content and no word-shaped literal, and join each run. When every member reads as an affix, the one enum that is the whole content (`isSoleEnumContent`) is taken out of the runs first: Go's rune escape `'\\' (a|b|…) '\''` stamps open `'\\` and close `'`.

### `packages/codegen/src/compiler/model/full-form.ts::FullForms`

The memo `stampFullForms` walks with: each compound's full form computed once, so a polymorph can ask whether its arms have one in any order. A kind is marked undefined while it is being computed, so a cycle reads as no full form. It carries the edge context (`edges`) the separation check reads.

### `packages/codegen/src/compiler/model/casing.ts::casingWords`

The one word-splitter behind every casing a kind key, field name or label is
turned into: splits on `_`, whitespace and `-`, then at a lower-to-upper
boundary, and treats a run of capitals as one word (`MISSING_keyword` →
`MISSING`, `keyword`; `JSXElement` → `JSX`, `Element`). Case is kept; each
casing decides what to fold.

### `packages/codegen/src/compiler/model/casing.ts::kindTypeName`

A kind's type name: `lowerCamelCase` with its first letter upper-cased, so a
first word that is a run of capitals reads like any other word
(`MISSING_keyword` → `MissingKeyword`). Every derivation of a type name from a
kind key goes through it: `nameNode`, and the emitters' fallbacks for a
catalog kind with no model node (`kindIdMemberName`, the supertype enums, the
enum value types).

### `packages/codegen/src/compiler/model/casing.ts::irKeyOfTypeName`

A type name's ir key: the name without its leading underscores, first letter
lower-cased. `nameNode` and assemble's type-name collision renames both read
it, so a node's ir key never takes a casing rule of its own.

### `packages/codegen/src/compiler/model/casing.ts::pascalCase`

Every word of `casingWords` with its first letter upper-cased, joined:
`MISSING_keyword` → `MISSINGKeyword`, `_field_identifier` → `FieldIdentifier`.

### `packages/codegen/src/compiler/model/casing.ts::lowerCamelCase`

`pascalCase` with the first word lowered: a first word that is a run of
capitals lowers whole (`MISSING_keyword` → `missingKeyword`), any other only its
first letter (`AlignofKeyword2` → `alignofKeyword2`).

### `packages/codegen/src/compiler/model/casing.ts::screamingSnakeCase`

Every word of `casingWords` upper-cased, joined with `_`: `MISSINGKeyword` →
`MISSING_KEYWORD`.

### `packages/codegen/src/compiler/model/casing.ts::toScreamingSnakeCase`

The rust const name for a kind: `screamingSnakeCase` of its PascalCase member
name, re-attaching exactly the leading underscores the raw kind carries
(`FieldIdentifier` for `_field_identifier` → `_FIELD_IDENTIFIER`). The member
name's own leading underscores are dropped first so they never double up, and a
member name with no lower-case letter is already screaming and passes through.

### `packages/codegen/src/compiler/model/casing.ts::distinctNamer`

A namer for one generated Rust namespace. Each call returns the name it is given, or, when that name is already taken in this namer, the name with the lowest free ordinal from 2 (`Inline`, `Inline2`, `Inline3`). Casing can collapse distinct tokens to one identifier, such as `inline` and `__inline`, or `u'` and `U'`. A namespace with no such collapse keeps every name unchanged, so its output does not move.

### `packages/codegen/src/compiler/model/node-map.ts::slotFilledWhenOmitted`

Whether a slot needs no value from the caller. An optional slot, and a required slot holding fixed text, always qualify. A required slot qualifies when it holds exactly one value, that value is a reference to a kind that has a factory, and that kind can itself be built with no argument (`argumentOptional`). A required array slot, or a slot with several alternatives (a reference beside a literal), never qualifies: a node-reference-plus-terminal choice has no single default to build. Nothing recurses through a forwarded target on its own; the target's own `argumentOptional` is the only question asked of it. `argumentOptional` and `emptyDefaultOf` both read this one predicate, so "this slot is filled when omitted" has one derivation.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::argumentOptional`

A compound can be built with no argument when every config slot (the slots no registered option carries) is filled when omitted.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::argumentOptional`

A list that must hold at least one element is never built with no argument, whatever its element slot's multiplicity says; otherwise the compound rule applies.

### `packages/codegen/src/compiler/model/trivia.ts::layoutTriviaKinds`

The trivia kinds that spell layout rather than content: the whitespace
members (`whitespaceTriviaKinds`), the depth members (`depthTriviaKinds`)
and the line continuations (`continuationTriviaKinds`). A comment is
content and is never one.

### `packages/codegen/src/compiler/model/trivia.ts::continuationTriviaKinds`

The trivia kinds that are a line continuation. A kind is one when its default arm is a pattern whose every text ends at a line break (`endsWithLineBreak`) and cannot be all space (`requiresNonSpace`), and then every arm of that kind is one: python's `line_continuation` is layout in both arms, `newline` (`\` then a line break) and `nul` (`\` then NUL). Both facts are read off the pattern's automaton, so no kind name or text is matched. Whitespace trivia is merged into its gap as a seam; a continuation is the same kind of fact (layout the source carried between two tokens) with a backslash in it, so the render module answers its text as a seam too; the writer then extends the held trivia seam with it (several continuations in a row, or one after a space entry, keep all of their text), and a root edge leaves a held continuation standing since it already ends the line. Without that, an own-line trailing entry was joined by a line break written before its backslash, which ended the statement.

### `packages/codegen/src/compiler/model/trivia.ts::renderedInnerGap`

The slot before which a kind's render function writes its inner trivia: its `innerSite`, or else its `flagGap`. A kind with only a `flagGap` is not among `innerKinds`: without its flags it has no place for a comment, so it has no empty form and a builder gives it no inner side.

### `packages/codegen/src/compiler/model/trivia.ts::isLineBreakText`

Whether a text is line breaks and nothing else: one or more characters, each one that the grammar's line endings break a line with (`lineEndingsOf(nodeMap).breaks`). `kindFlagsOf` asks it of a kind entry's literal too: java's `_line_terminator`, the `"\n"` after a text block's opening delimiter, has no node of its own in the node map and is known only by its entry's literal.

### `packages/codegen/src/compiler/model/trivia.ts::layoutBreakKinds`

The kinds whose text ends in layout: the run of line breaks that ends it takes the newline option, where any other line break in a token or a comment keeps its bytes.

- the layout trivia kinds (`layoutTriviaKinds`), python's `newline` token among them;
- a token each of whose texts is line breaks or holds none, read off its pattern's automaton (`breaksStandAlone`) or an enum's values: go's statement terminator `source_file_text` and its `import_spec_list_arm` (`\n+`, `;` or the end of the file), C#'s `preproc_if_text2`. A character class that holds line breaks among other characters is content, so regex's `class_character` is none;
- a token whose own last piece is a literal line break (`endTerminals`), which its render body writes as a seam: rust's `shebang`. An immediate token continues the token before it, so its break is content: python's `escape_sequence_line_break` stands inside a string;
- a kind whose text ends only at a line break (`lineTerminated`), at any level: a line comment and each part of it that runs to the end of the line. The break that ends such a text is its line's, whether it is the `\r` the text swallows of the `\r\n` after it or the break rust's doc comment content ends with. A lone `\r` further inside is a byte of the comment;
- a part of a comment or directive (`triviaInterior`) whose text swallows the `\r` of its line's break (`carriageReturnKinds`), though it may also stop earlier: C#'s `preproc_arg`, which ends at the line break or before a `/*`. A text of its own has no `\n` after it to tell that its last `\r` is half of a break, so its kind says it.

An entry of a side ends in layout whatever its kind, which the engine knows from its place (`Kid::ends_in_layout`, `TriviaText::write`): C#'s directives are extras of several tokens, the last one their line's break. The fact is stamped once, as `KindFlags::LAYOUT_BREAKS` (`kindFlagsOf`). The writer never reads it from a text. Cached per node map.

### `packages/codegen/src/compiler/model/trivia.ts::carriageReturnKinds`

The kinds whose text can take the `\r` of a `\r\n` that is no part of it: a line-terminated kind (`lineTerminated`), at any level, and a token whose pattern stops at a line feed and not at the carriage return before it (`carriageReturnsOf`), such as C#'s `preproc_arg` or the string contents of C#, go and scm, which hold no `\n`. A `\r` that ends such a text, with a `\n` after it in the source, belongs to the line break after the text, so a slice of the text leaves it to that break.

A token that takes either character there keeps its `\r`, as an escape does. A pattern can have places of both sorts. Then the kind's own place decides: inside an extra (`triviaInterior`) the break is the line's, and anywhere else the character stays. C#'s `preproc_arg` is the one such pattern, since its `/` takes any character but `*` after it.

The fact is stamped once, as `KindFlags::SWALLOWS_CR` (`kindFlagsOf`). Cached per node map.

### `packages/codegen/src/compiler/model/trivia.ts::innerRegions`

The slots inside each kind's inner gap, keyed by kind id: the `slots` of its `innerSite`, sorted by kind id. Emitted as `TriviaFacts.innerRegions` (`emitTriviaFacts`). A built node is empty when nothing that owns sides is stored there (`storesNothingIn`), the stored counterpart of the parsed rule that no child holds sides. So a slot outside the gap, such as a terminator after the closing brace, never makes a node non-empty. Nor does a slot stored as a count or as flags: it holds words the parser doesn't name, which own no sides, and its number is no kind id. `inner-region-parity.test.ts` holds the two rules to the same answer over every corpus.

### `packages/codegen/src/compiler/model/trivia.ts::InnerSideCtx`

What the inner-side facts read (`innerKinds`, `innerRegions`, `emptyForms`, and through them `triviaPositionsOf`, `withEmptyOverload`, `seatFunction` and `seatDeclaration`): the node map and the run's tight join seams (`AdmitsOnlyTightCtx`), which `innerGaps` reads to decide whether a closing token leaves room for an inner comment. Each emitter's config extends it and `emitAll` sets `tight` from the join facts once, so every emitter answers the inner side from the same seams; the kind-id emitter gets the same map from `generate`. Without `tight` only authored immediates count as tight.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::endsWithLineBreak`

Whether every text the pattern accepts ends with a line terminator: the start state does not accept and every edge into an accepting state is in `breaks`, the grammar's line-break characters. An accepting state may have edges out (`(?:x\n)+`): it is only entered by a line terminator, so every accepted text still ends in one.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::breaksStandAlone`

Whether each text the pattern accepts is line breaks or holds none, `breaks` the grammar's line-break characters, and at least one text is line breaks: `\n+`, `(?:\n+)|;|\0`, and a class of single characters that has a line break among them. False for a pattern that accepts a line break beside another character (`\\\r?\n`). `layoutBreakKinds` asks it of a token's pattern.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::CarriageReturns`

What a pattern does with a `\r` where its text can stop before the `\n` after it (`carriageReturnsOf`): `swallowed`, that a text that could end takes it and takes no `\n` there; `held`, that a text takes a `\n` there too.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::carriageReturnsOf`

How the pattern takes a `\r` where its text can stop between it and a `\n`: the state after the `\r` accepts and takes no `\n`. Where the state before it accepts and takes no `\n` either, the `\r` is swallowed: in a source that spells its line breaks `\n` the same text ends there (`//[^\n]*`). Where that state takes a `\n` too, the `\r` is held: the character is the token's own, whichever it is (`\\[^xu]`). A state that neither accepts nor takes a `\n` tells neither (`\\.`). `carriageReturnKinds` reads both answers.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::requiresNonSpace`

Whether every text the pattern accepts holds a character that is not whitespace: no accepting state is reachable along edges in `whitespace`, the grammar's whitespace characters, alone.

### `packages/codegen/src/compiler/model/delimited.ts::stampDelimited`

Stamps `delimited` on every compound whose render sequence opens and closes with a token (a literal or a leaf) around free text that can hold the closing delimiter: python `string`, rust `raw_string_literal` and `block_comment`, typescript `comment_block`. An alias is skipped: the verdict is a fact of its storage's rule, stamped at the storage's own visit. A content arm is hazardous when it is variable text (it reaches a pattern leaf, no node reference) and can start with a character that starts the closing delimiter. A kind with no hazardous arm gets nothing, so a composite around node content (`parenthesized_expression`) or one whose arms cannot hold the delimiter (rust `string_literal`, whose content pattern rejects `"`) is not checked. A closing delimiter that can start with a word character (`for`, an identifier) is skipped: a word delimiter is separated by a seam, so content cannot glue to it. Every skipped composite is judged leaf by leaf (`delimitedLeafVerdicts`).

`excluded` is the closing delimiter's leading characters, the leading characters of every arm that is not hazardous (python's `{`, `}` and `\` for the escape and interpolation arms), and the line terminators. Content free of them cannot end the composite or open another arm. `excludedEnds` are the texts that open another composite with the closer behind them (`reopeningEnds`), where a scanner reads the content: a scanner can count nested openings, as rust's does in `/*x/*/`, and a regular token can't, so there a text may end that way. `varying` is true when either end is a leaf, so its text differs between builds and the pair must be confirmed by a parse. `nodeKinds` are the node arms a parse-back may legitimately show among the children.

It also stamps `delimiterSlots`, the slots that hold an opening or the closing token of such a kind (rust `string_literal`'s `string_open`). Every fixed token before the content is an opening one, and the last of them is the one the closing token pairs with: C#'s raw interpolated string opens with `$` and then its quotes. It stamps them on every compound, whether or not its content can end it early.

### `packages/codegen/src/compiler/model/delimited.ts::reopeningEnds`

The ends of a text that spell the opener together with the start of the closer: the opener without its last characters, for each number of characters the closer starts with and the opener ends with. `/` for `/*` and `*/`; none for two equal quotes.

### `packages/codegen/src/compiler/model/delimited.ts::delimitedLeafVerdicts`

One verdict per text leaf of every delimited composite the stamp skips (it opens and closes with a token around free text, and no arm is hazardous or the closer is word-shaped). A composite is judged by its free-text arms only: an arm that holds node content is left to that node, while a referenced compound that is wholly text counts as the composite's own text, so its leaves are judged here as well as at that compound if it is itself delimited. The verdict says why the skipped composite is safe for that leaf, in this order:

* `guard-excludes-closer`: the leaf's pattern cannot hold the closer inside a longer text (`admitsInside` is false).
* `reserved-word`: the closer is word-shaped, the leaf is the grammar's word token, and the grammar's `global` reserved set holds the closer (contextual sets do not apply to every use of the leaf), so the lexer never produces the closer as the leaf.
* `regular-token`: the leaf is a regular lexer token: the lexer does not stop it at an interior closer, so the closer cannot end the composite early.
* `unguarded`: none of the above, so the leaf is an external (scanner) token whose guard admits the closer. Assembly records `delimited-closer-unguarded` on the composite for each; the code is blocking and its ceiling is zero.

A closer that is a leaf rather than a literal has no closer text, so only the last two reasons apply to it. The census below is derived: `delimited-census.test.ts` recomputes each row and requires it in this table, so a row that moves fails the test until the table is regenerated from the verdicts.

| grammar | guard-excludes-closer | reserved-word | regular-token | unguarded |
| --- | --- | --- | --- | --- |
| python | 5 | 0 | 0 | 0 |
| regex | 16 | 0 | 0 | 0 |
| rust | 24 | 0 | 1 | 0 |
| scm | 7 | 0 | 1 | 0 |
| typescript | 13 | 0 | 2 | 0 |

### `packages/codegen/src/compiler/model/delimited.ts::DelimitedGrammarFacts`

The grammar-wide facts a leaf verdict reads beyond the node map: the `word` rule's name, the `global` reserved set, and the names of the grammar's externals.

### `packages/codegen/src/compiler/model/delimited.ts::contentLeavesOf`

The content leaves of a delimited compound: the leaves its pattern reads as content, given the node map.

### `packages/codegen/src/compiler/model/delimited.ts::textCanClose`

Whether the content between a compound's two delimiter tokens holds variable text that can begin with a character its closer begins with, as a raw string's content can hold quotes. Only then is a delimiter's run counted from the content. C#'s `interpolation` holds code between its braces, so the braces in that code say nothing about its own: `$"{f(new A { X = 1 })}"` keeps one on each side.

### `packages/codegen/src/compiler/model/delimited.ts::freeTextOf`

The free-text facet of a delimited compound, derived from its content and escape text, or undefined when it has none.

### `packages/codegen/src/compiler/assemble.ts::recordUnguardedDelimiters`

Records `delimited-closer-unguarded` on a skipped delimited composite for each `unguarded` leaf verdict, naming the leaf and the closer.

### `packages/codegen/src/compiler/model/node-map.ts::Delimited`

The stamped delimited fact: `open` and `close` (a literal `text` or the `slot` holding the leaf), `excluded` code point ranges, `excludedEnds`, the text ends that open another composite with the closer, `nodeKinds` and `varying`. Derived once at assembly from the render rules and the leaf patterns, and consumed by the factory emitter and the test emitter, never re-derived.

### `packages/codegen/src/compiler/model/node-map.ts::slotPropertyName`

A slot's property name: its camel-cased storage name, pluralized when any value is an array. `projectSlotNaming` names every slot by it, and the readers of `node-model.json5` derive a written slot's property name by it (`slotModelOf`, `factorySlotMetaOf`, the tools' `parseNodeModel`), so the record stores no property or parameter name. It is the slot's one name: the accessor reads by it and a config builds by it.

### `packages/codegen/src/compiler/model/node-map.ts::isPatternLeaf`

A leaf whose text the parse carries: a pattern node, stored as its text (`$text`) and never as a kind id, so its parsed node has no slots and no wrap through the slot-bearing compounds. It is the one text-leaf fact: the set a view function shows as leaves (`viewedKinds`) and the set the node-JSON census counts. It is not the set of kinds a bare string can build (`leafTextChecks`): that set also holds lexed compounds and aliases of a pattern leaf, which have wraps, and leaves out a pattern with no text pattern of its own (an external scanner token). A fixed-text keyword or punctuation (`isFixedTextLeaf`) is stored as its kind id and is not a text leaf.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::leadingChars`

The characters a pattern's accepted texts can start with: the live edges out of the start state.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::trailingChars`

The characters a pattern's accepted texts can end with: the edges into an accepting state that a match can still stop after. The mirror of `leadingChars`; `leafEdgesOf` reads the two to decide which layout a leaf's pattern would swallow at each edge.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::admitsInside`

Whether some text the pattern accepts holds the literal with more text after it.

### `packages/model/src/pattern-automaton.ts::CharSet::meets`

Whether this character set shares a character with another.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::includesNonEmpty`

Whether the inner pattern admits some non-empty text that the outer pattern also admits.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::LineBreaks`

The grammar's line breaks as three character sets: `arms` are the newline spellings that end a line, `chars` the characters they are written with, and `rest` every other character a line can hold, the complement of `chars` and the unwritten characters.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::lineBreaksOf`

Builds the `LineBreaks` of a list of newline spellings: `chars` is the characters of those spellings, and `rest` is the complement of `chars` and the unwritten characters.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::armsThrough`

The line-break arms a pattern can match and then continue past: an arm whose characters lead to a state from which the pattern still accepts through a live edge that is not a line break. A pattern that stops at a break does not arm through it.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::edgeChars`

The characters that label some edge of the automaton, as one set.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::patternsMeet`

Whether some text, the empty text included, is accepted by both patterns. It searches the pairs of states the two automata reach on a shared character.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::uniqueShortestAccepted`

The shortest text a pattern's DFA accepts (`shortestAccepted`), returned only when exactly one string has that length. Otherwise nothing. It counts the accepted strings of that length by walking the DFA one length step at a time: each edge multiplies by its character set's size, and the count is capped at two. Because the automaton is deterministic, distinct paths are distinct strings. `\n+` and `\r?\n` give a newline; `[\r\n]+` and `\s+` give nothing. A separator kind that is a pattern takes its text from here (`node-map.ts::separatorTextOfArm`).

### `packages/codegen/src/compiler/model/pattern-automaton.ts::shortestEndings`

For each printable character that a text of the pattern can end in, the shortest text that ends in it, found breadth-first over the DFA with the codes of `PREFERRED_CODES` tried first. It gives nothing for a pattern no printable text matches. The join derivation tries a token with these texts (`GrammarView.joiningTexts`): the writer's join table holds pairs of characters, so one text for each last character covers every pair the token can start. A longer text with the same last character can still join where the shortest doesn't, as rust's `macro_rules` does before a `!`; no number of any grammar has such a text.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledEnum`

A node that is an enum over its values.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledKeyword`

A node that is a keyword: its text is a word.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPunctuation`

A node that is punctuation: a single anonymous literal token. A token whose
text holds a NUL byte (python's line continuation that ends the source) is
`unbuildable`: it has no factory, so no builder, coercion or route writes it,
while a parse still reads it, `is` still guards it and a render writes its
source bytes.

### `packages/codegen/src/compiler/model/node-map.ts::KindEdgeClasses`

The classes of the edges between kinds.

### `packages/codegen/src/compiler/model/node-map.ts::LeftmostWalkCtx`

The context of a walk that finds the leftmost node: the normalized rules a symbol resolves through, the symbols on the current path, and, from `AdmitsOnlyTightCtx`, `tight`, the rule ids the join-seams derivation proves tight. A rule holding one of those ids starts tight the way an immediate token does (`admitsOnlyTight`).

### `packages/codegen/src/compiler/model/node-map.ts::ListSlotFactsCtx`

The context in which a list slot's facts are read: its separator and that separator's kind id, whether its last element may be elided, its minimum item count when its rule needs two, and its maximum when it is a copy's list held to fewer items than its source's.

### `packages/codegen/src/compiler/model/node-map.ts::slotMinimum`

The fewest items a list slot takes: 0 when it may be empty, 1 when it is never empty, 2 when every repeated value of it comes from a rule that needs two items (a head element followed by a `repeat1` run of separator and element). It is read off the values' stamped `minimum` beside `isNonEmpty`, and every low-level type of the list (builder rows, setters, reads, the one-array form) takes the number from here.

### `packages/codegen/src/compiler/model/node-map.ts::withoutMinimum`

A slot's values without their stamped `minimum`, so `slotMinimum` reads the list as needing one item. A fold whose kinds differ in how many items they need takes it: its display slot (`alias-envelopes.ts::withHeldSlots`) and the comparison of a kind's reads with the display's (`emitters/types.ts::foldNarrowingsOf`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::minimum`

The slot's `slotMinimum`.

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::copyOf`

On a reference to a hidden copy, the kind the copy was made from: the copy's source, followed through any source that is itself a hidden copy (`copyBaseOf`). Absent on a reference to any other kind. Carried from the linked rule's `SymbolRule::copyOf`.

### `packages/codegen/src/compiler/model/node-map.ts::RenderTemplateSlot`

One slot of a render template.

### `packages/codegen/src/compiler/model/node-map.ts::RenderTemplateSurface`

The surface a render template exposes.

### `packages/codegen/src/compiler/model/node-map.ts::separatorCandidateTexts`

Each separator arm of a list with the text it writes (`separatorTextOfArm`), keyed by the arm's kind name, or by the value for a string arm. The render module's separator match and boundary rows read it, and so does the kind-literal table in `types.ts`.

### `packages/codegen/src/compiler/model/node-map.ts::SeparatorTextCtx`

The context in which a separator's text is read.

### `packages/codegen/src/compiler/model/node-map.ts::SlotCardinality`

How many values a slot holds.

### `packages/codegen/src/compiler/model/node-map.ts::sourceKindOfRef`

The kind a reference was written against.

### `packages/codegen/src/compiler/model/render-rules.ts::DeclaredArm`

An arm the render rules declare.

### `packages/codegen/src/compiler/model/render-rules.ts::EdgeArmDefault`

The default arm for an edge.

### `packages/codegen/src/compiler/model/render-rules.ts::Flanks`

The flanks of a separator: the text on each side.

### `packages/codegen/src/compiler/model/render-rules.ts::RuleSpacingSite`

A site where a rule spaces its tokens.

### `packages/codegen/src/compiler/model/render-rules.ts::SpacedSeparator`

A separator that is spaced by its render rule.

### `packages/codegen/src/compiler/model/site-preferences.ts::PreferenceArm`

One arm of a site preference. A separator site's arm carries `separatorArm`, the list's separator token arm it stands for. The arm's text is not stamped here: the diagnostics pass builds these sites before `stampIrSurface` stamps `renderAs` texts. At emit, `render-options-rs.ts::planRenderOptions` gets the default arm's text from `separatorArm` through `node-map.ts::separatorTextOfArm`.

### `packages/codegen/src/compiler/model/site-preferences.ts::SitePreferencesConfig`

The configuration of the site preferences.

### `packages/codegen/src/compiler/model/site-preferences.ts::separatorArms`

The arms of a list's separator site: for each separator token arm, its catalog kind (`separatorArmKind`) as value and kind, plus the token arm itself as `separatorArm` (`PreferenceArm`).

### `packages/codegen/src/compiler/model/site-preferences.ts::registerOptions`

Stamps the options a grammar declares onto its model, once per compile, right after assemble. Each choice candidate an `options:` declaration or label resolves to, with an arm its arms admit, becomes a registered option: the slot gets `registeredOption` (`'choice'` when its arms are kinds, `'spelling'` when they are only texts), `optionDefaultArm` and `optionDefaultKind`, and a supertype's variant choice gets its `optionDefaultArm`. Before stamping, it refuses a `'choice'` registration on a slot whose arms include one that holds content (`OPTION_ARM_HOLDS_CONTENT`). It also stamps each list delimiter and separator site's resolved arm onto the list (`resolvedDelimiterArm`, `resolvedSeparatorArm`); an undeclared separator gets none. `stampDelimiterFacets` runs right after it, so a compiled model answers `configSlots` one way. A registered choice drops the slot's cached storage class (`storageInfo`): a registered choice is stored as a kind id, never as a presence flag (`keywordPresenceKind`), and the class may have been computed before registration.

It resolves over the sites that exist before render rules: the choice candidates, the list delimiter sites and the separator sites. Spacing sites need the render rules, which the emitter builds from the join seams and the whitespace texts, so an address naming only spacing sites is skipped here (`requireHit` false). The emitter's own resolution sees every site and registers nothing; a declaration that names both a candidate and a spacing site is refused there (`OPTION_DECLARATION_CANDIDATE_AND_SPACING_SITE`). Two addresses that rank differently once the spacing sites are seen are refused there too (`collectSitePreferences`).

Everything after assemble reads this stamp: the grammar diagnostics, the render rules' literal-slot seams (`render-rules.ts::literalSlotOf`), the surface and every emitter.

### `packages/codegen/src/compiler/model/site-preferences.ts::OPTION_DECLARATION_CANDIDATE_AND_SPACING_SITE`

The code of the emit-time refusal of an `options:` declaration or label whose address names both a choice candidate and a spacing site. The candidate's registration was resolved at compile time without the spacing sites (`registerOptions`); the emitter's resolution ranks declarations by how many sites each names, spacing sites included, so a declaration that names both could rank differently in the two and leave the registration and the emitter's choice site with different arms. One record per such declaration, all in one halt, owned by the candidate's kind; the fix is two declarations, one naming only the option and one the spacing site.

A bare field address never reaches the spacing sites of a slot registered as an option (`matchAddress`), so the refusal is met only where the spacing site belongs to another slot, such as another kind's field under a wildcard.

A declaration whose arm is a candidate's arm and that names a spacing site is usually refused earlier, by the render rules (`option-arm-invalid`), since a candidate's arm is never a layout. It reaches this refusal only when more specific declarations take every spacing site it names.

### `packages/codegen/src/compiler/model/site-preferences.ts::OPTION_ARM_HOLDS_CONTENT`

The code of `registerOptions`' refusal of an option whose slot chooses among arms one of which holds content: a node-ref value whose node is not a fixed-text leaf (`isFixedTextLeaf`), such as a type annotation that holds a type. An option chooses among equal forms, its spellings; a node that holds content has no default the build or the native fill could write, so a declaration over such a slot fails as a grammar diagnostic, owned by the slot's kind and naming the option and the arm, instead of as a factory that takes content through its options or a native trait error. A supertype's variant choice is not checked: its arms are forms by design.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::unit`

Whether the node is a unit, read from its classification.

### `packages/codegen/src/compiler/model/leaf-pattern.ts::regexLiteral`

Renders a regular expression as source: its literal when its source is ASCII (`isAscii`), else `new RegExp` over its source and flags written by `asciiJson`, which matches alike and has the same `source`. Every emitter that writes a regular expression as text goes through it: leaf guards, slot guards, sibling leads and the trivia run. The portable build emitter, which builds nodes rather than text, makes the same choice in `regexOf`.

### `packages/codegen/src/compiler/model/node-map.ts::isFixedTextValue`

Whether a node or terminal value is fixed text.

### `packages/codegen/src/compiler/model/node-map.ts::suppliesNoContent`

Whether a built node has no content to supply: a compound with no slots, or a builder text leaf. Such a kind's factory takes no argument.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::delimiterFacets`

The delimiter facts stamped on this compound (`DelimiterFacets`), or undefined when none were derived. `stampDelimiterFacets` sets it; the render's delimiter fill reads it.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::delimiterOf`

The delimiter token this compound is the body of, or undefined. The delimiter-facets claim sets it, and the node model and the claim both read it.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::delimiterPreference`

The delimiter preference derived for this compound (`DelimiterPreference`): which open token and facet the delimiter is preferred to render with. Undefined when no preference was derived.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::freeText`

The free-text facet (`FreeText`) on this compound: the leaves whose text is free-form inside the delimiter, with the gate that opens them. Undefined when the compound has none.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledLeaf::freeText`

`true` on a leaf whose text is free-form inside a delimiter, which the delimiter facets then gate. Undefined on every other leaf.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledLexedPattern`

A compound whose kind is a lexed pattern: one token read from the source as a whole, such as a string or a number literal. Its model type is `lexedPattern`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledLexedPattern::renderOnly`

Whether the external scanner makes the token from no rule of the grammar's own, so its interior is the one `renderAs` authors (`CompoundOpts::renderOnly`). Its text can then fail that interior: python's scanner reads `bf"` as a `string_start` outside the prefix enum. A token the grammar writes as its own rule is never render-only, even when the externals list holds it: typescript's `escape_sequence` and python's `comment` have rules, and no scanner emits either, so the rule is the interior and the text cannot fail it. Render-only tokens and their holders are what the portable build table lists under `tokens` (`PortableBuildTable::tokens`), the kinds whose read can be kept whole as `opaque`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledLexedPattern::immediate`

Whether the pattern must match with no extras before it. Read from the render rule's `immediate` flag.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledLexedPattern::modelType`

The model type tag `'lexedPattern'` that identifies this compound class in the discriminated union.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::contentLeaf`

The leaf text of a nonterminal's content when the content is a single literal leaf, or undefined otherwise. The delimiter stamping and the portable build read it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::delimiterRole`

The role (`DelimiterFacetRole`) this slot plays in a delimiter, as the delimiter facets assign it. Undefined for a slot that plays none.

### `packages/codegen/src/compiler/model/node-map.ts::FreeText`

The free-text facet of a compound: the leaves it covers, the index ranges it excludes, the opening texts, and an optional gate.

### `packages/codegen/src/compiler/model/node-map.ts::FreeText::excluded`

Index pairs marking the text the free-text facet excludes.

### `packages/codegen/src/compiler/model/node-map.ts::FreeText::gate`

The gate that opens the free text (`FreeTextGate`), when the compound has one.

### `packages/codegen/src/compiler/model/node-map.ts::DelimiterPreference`

The delimiter a compound prefers to render with: its open slot, its lexed token, and its facet slot.

### `packages/codegen/src/compiler/model/node-map.ts::DelimiterPreference::facet`

The facet slot the preference names.

### `packages/codegen/src/compiler/model/node-map.ts::DelimiterPreference::open`

The open slot the preference names.

### `packages/codegen/src/compiler/model/node-map.ts::DelimiterPreference::token`

The lexed-pattern token the preference names.

### `packages/codegen/src/compiler/model/node-map.ts::delimiterPreferenceOf`

A node's delimiter preference, or undefined when the node is not a compound or has none.

### `packages/codegen/src/compiler/model/node-map.ts::isDelimiterToken`

Whether a node is a lexed pattern marked as a delimiter's token (`delimiterOf` is set).

### `packages/codegen/src/compiler/model/node-map.ts::isLexedRule`

Whether a rule is read as one lexed text: its `tokenized` or `lexed` flag is set. It takes any rule that carries the two flags, so the classifier's text walk (`isAllTextShape`, `isCountedLiteral`) asks it of a rule from any phase.

### `packages/codegen/src/compiler/model/node-map.ts::isLexicalToken`

Whether a node is one of the two lexical forms: a leaf or a lexed pattern.

### `packages/codegen/src/compiler/model/node-map.ts::memberOf`

A terminal's member spelling: its canonical spelling when it has one, otherwise its value.

### `packages/codegen/src/compiler/model/node-map.ts::buildableMembersOf`

The members of a spelled slot a builder may take: its members that are not read-only.

### `packages/codegen/src/compiler/model/node-map.ts::spelledReadOf`

The spelled read of a slot: its members and the spelling of each member that differs from its value. Undefined when the slot has no members or no differing spelling.

### `packages/codegen/src/compiler/model/node-map.ts::SpelledRead`

A slot's read of its members: the member values, and the spelling each member is read under when that differs from its value.

### `packages/codegen/src/compiler/model/node-map.ts::SpelledRead::members`

The member values read from the slot.

### `packages/codegen/src/compiler/model/node-map.ts::SpelledRead::spellings`

The spelling each member is read under, keyed by its value.

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::canonical`

The canonical spelling of a terminal, when it differs from the value.

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::escape`

The escape text of a terminal, when it has one.

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::interpolating`

`true` on a terminal whose text is interpolated rather than literal.

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::readOnly`

`true` on a member that can be read but not built.

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::singleLine`

`true` on a terminal confined to one line.

### `packages/codegen/src/compiler/model/node-map.ts::FreeText::leaves`

The leaf texts the free-text facet covers.

### `packages/codegen/src/compiler/model/node-map.ts::FreeText::opened`

The opening texts of the free-text region.

### `packages/codegen/src/compiler/model/node-map.ts::FreeTextGate`

The gate that opens free text: the token and facet it is keyed on, and the spellings it admits.

### `packages/codegen/src/compiler/model/node-map.ts::FreeTextGate::facet`

The facet the gate is keyed on.

### `packages/codegen/src/compiler/model/node-map.ts::FreeTextGate::spellings`

The spellings the gate admits.

### `packages/codegen/src/compiler/model/node-map.ts::FreeTextGate::token`

The token the gate is keyed on.

### `packages/codegen/src/compiler/model/node-map.ts::literalLeafText`

The fixed text of a literal leaf whatever its field: a non-optional string
or a symbol carrying `literal`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::separator`

The text between the slot's items: the separator stamped on the first repeated value (`array` or `nonEmptyArray`) that carries one. `undefined` for a slot that is not a separated list. The render module's list views (`listDelimitersOf`), the template's list seam (`emitListSlot`) and a list kind's own `AssembledList.separator` read it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::trailingDelimiter`

Whether the list's separator also comes after its last item: the elements slot's (`canonicalSeparatedListField`) `trailingDelimiter`. The trailing side of `leadingDelimiter`, which says what each mode means.

### `packages/codegen/src/compiler/model/node-map.ts::mergedSlot`

One slot from two of the same name: the values sequenced and deduplicated by kind, the delimiter flags joined, the source rule ids and the arm stamps merged (`mergeArmsHeld`). The named one of the two is the merged slot's identity, whichever comes first. `mergeSlotsByName` folds same-named fields with it, and `mergeExclusiveSlots` folds same-named slots of exclusive arms.

### `packages/codegen/src/compiler/model/node-map.ts::ruleChildren`

The rules directly under a simplified rule: a SEQ's or CHOICE's members, a wrapper's content, nothing for a leaf.

### `packages/codegen/src/compiler/model/node-map.ts::slotKindsKey`

A slot's kinds as one comparable key: the storage kind of each value, deduplicated and sorted.

### `packages/codegen/src/compiler/model/node-map.ts::mergeExclusiveSlots`

Folds slots that share a storage name and hold the same kinds (`slotKindsKey`), and that come from different arms of one choice, into one slot, the way a field of one name across arms is one slot: a node takes one arm, so the two never stand side by side. Two slots sit in different arms when the deepest rule holding both (by `ruleIdsUnder`) is a CHOICE that is neither slot's own rule. When a SEQ is the deepest rule holding both, the slots stand in sequence. Two slots with identical source rule ids are copies of one occurrence that fan-out placed in each branch, and they fold too: since a rule id names one source occurrence, no walk can tell the copies' branches apart. A named slot and an unnamed one fold under the named one (`mergedSlot`), and each value keeps the field it is read under. It runs on every collection of slots in `_deriveSlotsInternal`, before the union-slot collision check. Union slots of one name with different kinds, or in sequence, still collide there, and union routing stays disabled for that rule.

### `packages/codegen/src/compiler/model/node-map.ts::ruleIdsUnder`

For each rule in a simplified rule's tree, the rule ids it or any rule under it carries. The tree is indexed once, so `mergeExclusiveSlots` can ask whether a rule holds a slot (one of the slot's source rule ids) without walking its subtree each time.

### `packages/codegen/src/compiler/model/node-map.ts::SlotMergeCtx`

What `mergeExclusiveSlots` reads besides the slots: the rule whose slots are being derived, which places each slot in its arm.

### `packages/codegen/src/compiler/model/node-map.ts::foldedRequired`

The `required` stamp for a slot folded from two parts. Positions in sequence are all written, so one required part makes the slot required. Arms of a choice are exclusive, so every arm must require it. The stamp is set only when the folded values no longer say so themselves, as for python's `comprehension_clauses.content` (one `for` clause beside any number of `for` and `if` clauses) and rust's `match_block_arms.arms` (`repeat` beside a required last arm).

### `packages/codegen/src/compiler/model/node-map.ts::everyValuePresent`

Whether a slot's values alone guarantee it is present: at least one value, and each is `single` or `nonEmptyArray`.

### `packages/codegen/src/compiler/model/node-map.ts::endsWithOne`

Whether a list's last position always holds an item: a value marked `final` that is present exactly once or more. Such a list is never empty although the items before it may be absent, so `isRequired` and `isNonEmpty` both read it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::required`

Whether the slot is required: the rule says so (`declaredRequired`) or every value is present.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminalInit::declaredRequired`

The slot's `declaredRequired` stamp (`AssembledNonterminal.declaredRequired`), passed through `with`.

### `packages/codegen/src/compiler/model/node-map.ts::SlotFoldCtx`

What a slot fold reads besides its parts: whether they stand in sequence or are arms of a choice, which decides `foldedRequired`.

### `packages/codegen/src/compiler/model/node-map.ts::SlotFoldCtx::inSequence`

True when the folded parts are positions of one sequence, so all are written. False when they are arms of a choice, so a node takes one.

### `packages/codegen/src/compiler/model/node-map.ts::SlotCoOptional`

The slot's part in an optional branch that binds several slots and has no group
node to seat them (the four float kinds, where the branch sits inside a token):
`branch` is the rule id of the optional sequence that is the branch, `required`
whether the slot was required inside it. A slot with the fact is present with
its branch or absent with it; a required one is what makes the branch present.
`collectSlots` sets `branch` from the nearest enclosing optional sequence; a
branch nested in another stamped branch records an `unclassifiable-shape`
diagnostic (`nested-optional-branch`), which blocks.

### `packages/codegen/src/compiler/model/node-map.ts::SlotArms`

Which arms of one required choice hold a slot, and whether each arm requires it. `choice` is the rule id of the choice whose arms the slot came from; `armCount` is how many arms that choice has, counting an arm that holds no slot (a method's bodiless `;`), which admits a build that fills none; `held` lists, per arm index, whether the slot is required inside that arm. A slot every arm holds carries an entry for each arm. Only a choice whose arms hold different slots is stamped, so a choice whose arms hold the same slots leaves its slots without one. The stamp is set where the arms merge, carried through every fold of same-named slots (`mergeArmsHeld`), and read by the factory emitter, which types the builder's config as one config per arm.

### `packages/codegen/src/compiler/model/node-map.ts::mergeArmsHeld`

Joins the arm stamps of two same-named slots that merge into one, whether `mergeChoiceArms` merges them across a choice's arms or `mergedSlot` folds them: the merged slot holds every arm either held, an arm held by both keeping the first's requiredness. A slot with no stamp takes the other's.

### `packages/codegen/src/compiler/model/node-map.ts::separatorTextOfArm`

The text semmetree writes for one separator arm of a list. A string arm writes its value. A fixed-text kind writes its literal (`fixedTextOfKind`). A pattern kind writes the one shortest text its pattern admits (`pattern-automaton.ts::uniqueShortestAccepted`, read from the pattern's DFA), so Go's statement terminator `\n+` writes a newline. Any other separator kind halts emit with `separator-without-text`, naming the kind and its owner. This is the only derivation of a separator's text. `separatorCandidateTexts` maps a list's arms through it, and `planRenderOptions` runs the separator site's default arm (`site-preferences.ts::PreferenceArm`) through it. It is called at emit, after `stampIrSurface` has stamped `renderAs` texts: TypeScript's `_automatic_semicolon` has its text (`'\n'`) only from `renderAs`.

### `packages/codegen/src/compiler/model/node-map.ts::admitsOnlyTight`

Whether a rule admits only a tight join before it: it is an immediate token, or one of its own ids (`ownRuleIds`, so a lowered literal answers for the rules it absorbed) is in `tight`, the ids the join-seams derivation proves tight, with either role (`SeamRole`). The leftmost walks (`LeftmostWalkCtx`) and `admitsNoExtras` read it, so a derived tight seam and an authored `token.immediate` decide a boundary the same way. The gaps between a list's elements read `elementsAdmitOnlyTight` instead, since a list rule also holds the id of the seam before the whole list.

### `packages/codegen/src/compiler/model/node-map.ts::AdmitsOnlyTightCtx`

The context `admitsOnlyTight` and `elementsAdmitOnlyTight` read: `tight`, each rule id the join-seams derivation proves tight with its roles (`SeamRole`), absent when the caller has no join facts. `LeftmostWalkCtx` and `SlotArmsCtx` extend it, so the leftmost walks and the per-slot arms pass their own context, and `admitsNoExtras` passes just the map.

### `packages/codegen/src/compiler/model/node-map.ts::elementsAdmitOnlyTight`

Whether each element of a list rule admits only a tight join before it: the rule is immediate, or one of its own ids is proven tight with the `element` role (`SeamRole`). A list's render rule holds the repeat's id beside its element's ids, so `admitsOnlyTight`, which reads either role, would also answer for the seam before the whole list. Python's `string_content`, a prec around a repeat, is one rule holding the ids of the prec, the repeat and the element, and only the element's id is proven tight with the `element` role. A list whose start alone is proven tight keeps the gaps between its elements. `admitsNoExtras` reads it for the list rule itself, and `tightSlotArmsOf` for a list slot's position.

### `packages/codegen/src/compiler/model/node-map.ts::SlotArmsCtx`

The context `tightSlotArmsOf` reads: the node map's nodes, which a supertype member is expanded through (`concreteKindsOf`); the normalized rules, in which a slot's positions and a child kind's leftmost walk are read; the node map's `slotByRuleId`, whose owner entry says which rules write the slot (`slotWrittenAt`); and, from `AdmitsOnlyTightCtx`, `tight`.

### `packages/codegen/src/compiler/model/node-map.ts::tightSlotArmsOf`

For a slot of an owner kind, which arms of its per-slot child enum start tight (`TightSlotArms`), so that the arm writes a tight seam before its value (`emitPerSlotChildEnum`). The gap before a slot's value has an address in the owner and one in the child, and it is tight when either is:

- the slot's position in the owner's normalized rule: for a list slot its elements (`elementsAdmitOnlyTight`), for a holder the position itself (`admitsOnlyTight`);
- the arm's member of that position (`admitsOnlyTight`): the symbol referencing the child kind or a supertype holding it, or, for a literal, the string with its text or the symbol of its kind;
- for a kind arm, the child kind's own leftmost token: a lexical token that is `immediate`, or a leftmost walk of the kind's rule that reads the derived tight facts (`leftmostTerminalImmediate`).

A verbatim arm has only the slot's position. A slot's positions are the outermost rules of the owner that write it (`slotWrittenAt`), so a sequence whose id the slot also holds is looked through to the list or holder inside it, the rule the template emitter writes the slot at. An arm is judged at the positions whose rule references it (at every position when none does). One arm writes every position, so an arm tight at all of them starts tight, one tight at none does not, and one tight at some and free at others fails codegen (`slot-tight-positions-disagree`) naming the slot, the arm and both sets of positions. Kind-level edge facts (`tightKindEdgesOf`, `tightSides`) are not read: they decide only whether a kind's edge site survives, and a kind tight before it in one list may be spaced in another.

### `packages/codegen/src/compiler/model/node-map.ts::TightSlotArms`

What `tightSlotArmsOf` answers for one slot, per kind of arm: `kind` for an arm holding a node or a fixed-text kind, `literal` for a literal the slot stores (its kind, text and hidden enum kind, as `NodeLiteral` carries them), and `verbatim` for the arm holding text with no kind. Each is asked lazily, so a slot fails on disagreeing positions only for an arm it has.

### `packages/codegen/src/compiler/model/node-map.ts::slotWrittenAt`

The slot a rule of an owner kind writes: the slot its own id maps to among the owner's slots (`OwnedSlotsCtx`). A sequence writes no slot of its own, since its members write theirs, even when its id is among a slot's `sourceRuleIds`; neither does a rule with no id. This is the one answer to which slot a rule holds, so the template emitter writes a slot reference where it says (`lookupSlot`) and every other reader that maps a rule to a slot asks it rather than looking a rule id up itself: the render rules, the choice partitions, the per-slot arms, a minimal build, a wrapper chain, the inner gaps and the emptiness they read, the slots beside each other, and the dropped-literal check.

### `packages/codegen/src/compiler/model/node-map.ts::OwnedSlotsCtx`

What `slotWrittenAt` reads: the owner kind's slots by source rule id (`ownedSlotsOf`), or nothing when there is no owner. The map is scoped to its owner because kinds that share a hidden rule's body hold the same rule ids in slots of their own.

### `packages/codegen/src/compiler/model/node-map.ts::ownedSlotsOf`

A kind's slots by source rule id: each of a slot's `sourceRuleIds` maps to that slot, and when two slots hold one id the later one keeps it. Assemble stores it per kind as `NodeMap.slotByRuleId`; a model fact computed from a node's own slots (`innerGaps`, `slotsBesideEachOther`) and an emitter holding only a node build it here, so every reader of `slotWrittenAt` reads one map built one way.

### `packages/codegen/src/compiler/model/node-map.ts::storageCollapsesMultiplicity`

Whether a storage kind holds a repeated slot as one value: `boolean` (present or not) and `count` (how many). The classifier stamps `FieldStorageInfo.collapsesMultiplicity` from it, and the readers of a written node-model record ask it of the record's storage name (`isWrittenListStorage`), so a repeated slot is a list on both sides exactly when its storage doesn't collapse it.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::spelledFields`

The fields the compound's form spells as one fixed word, by the kind that spells each: `dsl/rule-attrs.ts::spelledFieldsWithin` of its simplified rule. The node model writes it when there are any, and the bindings read it as `ModelNode.spelledFields`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledAlias`

An alias over a visible kind. It holds its identity (kind, type name, factory and `ir` names, provenance), model type `alias`, its storage kind id, and the per-kind facts it declares, among them `foldedInto` and `foldedKinds`, always undefined, since `merge` folds only rules; it holds no shape and redeclares no fact derived from its storage's rule or shape. Every such read goes to its storage node.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledAlias::storageNode`

Looks the storage up in the grammar's kind-id table on first read and keeps it. Throws `alias-storage-missing` when no node has the id, and `alias-storage-is-alias` when the id names another alias.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledAlias::kindId`

The alias's own kind id (`kindIdOf`), never its storage's.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledAlias::surfaceHidden`

Whether the alias is hidden on the generated surface, from its own identity (`surfaceHiddenOfIdentity`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledAlias::rawFactoryName`

The alias's raw builder name (`rawFactoryNameOf`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledAlias::configTypeName`

The alias's config type name (`configTypeNameOf`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledAlias::fromInputTypeName`

The alias's loose-input type name (`fromInputTypeNameOf`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledAlias::fromFunctionName`

The alias's `from` function name (`fromFunctionNameOf`).

### `packages/codegen/src/compiler/model/node-map.ts::StorageNode`

Every assembled node class that holds a shape: all of `AssembledNode` but `AssembledAlias`.

### `packages/codegen/src/compiler/model/node-map.ts::storageNodeOf`

The storage node when the node's model type is `alias`, the node otherwise. Every class test, model-type comparison and shape read on a node that may be an alias asks it.

### `packages/codegen/src/compiler/model/node-map.ts::aliasesByStorage`

The node map's aliases, grouped by their storage kind id.

### `packages/codegen/src/compiler/model/node-map.ts::DisplayIdsCtx`

What `displayIdsOf` reads: the node map's nodes.

### `packages/codegen/src/compiler/model/node-map.ts::displayIdsOf`

The kind ids of the aliases over a storage kind.

### `packages/codegen/src/compiler/model/node-map.ts::KindIdentity`

The facts that name a kind and carry no shape: kind and catalog row, seating and provenance, display stamp, type, factory and `ir` names, hiddenness and annotations. A node class and an `AssembledAlias` hold the same ones.

### `packages/codegen/src/compiler/model/node-map.ts::KindIdentityCtx`

What `kindIdentityOf` derives an identity from.

### `packages/codegen/src/compiler/model/node-map.ts::kindIdentityOf`

Derives a kind's identity, for a node class and an alias alike, so the two cannot name a kind differently.

### `packages/codegen/src/compiler/model/node-map.ts::kindIdOf`

The id of a kind's catalog row.

### `packages/codegen/src/compiler/model/node-map.ts::surfaceHiddenOfIdentity`

`surfaceHiddenOf` over an identity's catalog row and kind.

### `packages/codegen/src/compiler/model/node-map.ts::rawFactoryNameOf`

`build<TypeName>`, when the kind has a factory.

### `packages/codegen/src/compiler/model/node-map.ts::configTypeNameOf`

`<TypeName>Config`.

### `packages/codegen/src/compiler/model/node-map.ts::fromInputTypeNameOf`

`Loose<TypeName>`, the loose-input type.

### `packages/codegen/src/compiler/model/node-map.ts::fromFunctionNameOf`

`coerceTo<TypeName>`, when the kind has a factory.

### `packages/codegen/src/compiler/model/node-map.ts::surfaceNodeOf`

The node a kind is built and typed as on the surface: the fold a kind is under (`foldedInto`), else the kind itself. An alias is never under a fold, so it is its own surface node.

### `packages/codegen/src/compiler/model/node-map.ts::layoutNodeOf`

The node whose rule lays a kind out: an alias's storage (`storageNodeOf`), the fold a folded kind is under (`surfaceNodeOf`), else the kind itself, followed until it settles, so an alias whose storage is under a fold lays out as the fold. A kind owns its layout when this is the kind: the render module emits its typed render function, struct and token tables, render rules give it kind edges, and site preferences address it. A folded kind and an alias render through the node it returns.

### `packages/codegen/src/compiler/model/node-map.ts::nodeOfRef`

The node a reference names. A reference not resolved yet (a separated list's elements name their kinds by name)
is found in the node map of the caller's context (`NodesCtx`), and names no node without one. It is the one
resolution `foldedKindOf`, `emitters/types.ts::foldPositionsOf` and `emitters/factories.ts::foldHoldingsOf` read,
so a fold's type and its run-time placement are found the same way.

### `packages/codegen/src/compiler/model/node-map.ts::isReadAsItsFold`

Whether every parse of a kind is read as the kind it folds into, so nothing the readers return holds the kind itself. A copy's or an external's fold is read that way; a member of a `merge` is not, since the merge's display stands for its members and each is still read as itself (`isMergeDisplay`). Such a kind gets no guard of its own (`emitters/is.ts`): one would never hold.

### `packages/codegen/src/compiler/model/node-map.ts::isMergeDisplay`

Whether a node is the display of a `merge`: it stands for its folded kinds and is none of them. A copy fold's display is its own source, so it is one of them. Every position holds one of its kinds, never the display alone, so it counts as no holder of a slot (`portableBuildTable`), and its kinds are compared with each other, not with it (`linkFolds`).

### `packages/codegen/src/compiler/model/shared.ts::isHiddenStructuralFactoryKind`

Whether a kind hidden from the public surface still gets a factory the generated code calls: a hidden kind with structure, or a hidden text leaf a builder writes (`isBuilderTextLeaf`). A folded kind never does, since it is built as the kind it folds into.

### `packages/codegen/src/compiler/model/node-map.ts::foldedKindOf`

The kind under a fold that a slot value holds: the fold's kind whose kind id is the value's `storageKindId` (`storedFoldKindOf`), or that kind's source when it is a copy that folds whole (`AssembledNodeBase::foldsWhole`). A value that holds a fold at a position holds one of its kinds, and that kind is what the position narrows the fold to; a copy that admits just what its source does narrows nothing, so its place holds the source. Undefined for a value that holds no fold. A value whose reference is not resolved yet finds its display through `nodeOfRef`, and holds no fold without a node map.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::templateLayout`

The structure of the compound's template: its render rule's fixed tokens, slot multiplicities and list delimiters, a separator with its leading and trailing modes (`layoutOf`). The fold check compares it between a fold's kinds, the node model writes it on each compound's record, and the bindings derivation reads it from the record of the grammar compiled without its bindings to choose which kinds to merge, so all three read one derivation.

### `packages/codegen/src/compiler/model/render-rules.ts::hasArmEdgeSeams`

Whether a render rule has a seam at the first or last edge of its arms.

### `packages/codegen/src/compiler/model/render-rules.ts::admitsNoSeam`

The seam pass's one question about a boundary: the right member starts immediate, or either member is, or ends at that side in, a list that admits no extras. A boundary answering yes gets no seam and so no option addresses it, because a space there would be content or a parse error. A nested group counts by its edge member, a choice counts if any arm does.

### `packages/codegen/src/compiler/model/render-rules.ts::edgeChoicesOf`

The choices a seam on this side of a rule would sit beside: walking through wrappers and each group's edge member, every choice reached, including one nested in another's arm. A repeated rule ends the walk, since it is a list rather than a choice of arms.

### `packages/codegen/src/compiler/model/render-rules.ts::mixedSeamChoices`

The kind and side of every seam boundary whose neighbour is a choice with some arms holding a list that admits no extras and some not. `admitsNoSeam` answers such a choice for all its arms, so the other arm would lose its seam and could fuse with its neighbour's tokens, and neither answer is right for both. No grammar has this shape, and a test over every grammar fails if one gains it. Normalized rules hold no blank arm, because an optional is a multiplicity on the member, so every arm of a choice counts.

### `packages/codegen/src/compiler/model/render-rules.ts::TightKindEdges`

Per side, each kind with the positions where it meets its neighbour with no seam: `before` keys a kind whose first token is on the right of a tight boundary, `after` a kind whose last token is on the left of one. A position is `<owner>:<member id>`, or `<owner>:<id> repeated` for the gap between iterations of a list that admits no extras.

### `packages/codegen/src/compiler/model/render-rules.ts::tightKindEdgesOf`

Every tight boundary of the render rules, by the kinds on each side of it. A boundary between two members of a `SEQ` is tight when it admits no seam or the right member is tight after the left one (`tightAfter`); the gap between iterations of a list in `noExtrasLists` is tight too. The kinds that end the left side and start the right side are found through nullable members and through symbols that own no kind edges, then a fixpoint carries each kind's tight positions down to the kinds that start or end it. `withKindEdges` drops a kind's edge on a side when the kind has any tight position on that side.

### `packages/codegen/src/compiler/model/render-rules.ts::gluedBefore`

The member `rule` stamped `staticSeamBefore: 'glued'`. `withTokenSeams` stamps the member after a boundary that admits no seam, or that is tight after the required member before it, so the template emitter reads the gap from the stamp before any character test and no boundary between two literals falls through to the spaced default.

### `packages/codegen/src/compiler/model/render-rules.ts::tightEdgeSides`

The sides on which `kind` meets its neighbours tight: before, when its rule starts immediate or `tightKindEdgesOf` lists it there; after, when `tightKindEdgesOf` does. `withKindEdges` drops the edge site on those sides for every kind but the grammar root, whose edges are the render's flanks; `seamRenderRules` computes them once per kind and carries them as `tightSides`, where `withKindEdges` reads them and the render options plan takes the grammar root's (`rootFlanksOf`). They decide only a kind's edge sites; the gap before a slot's value is decided at its own position (`tightSlotArmsOf`).

### `packages/codegen/src/compiler/model/accessor-classes.ts::accessorValueClassOf`

The value class a slot's low-level accessor belongs to: `boolean` for a boolean slot, `list` for a multiple slot, `choice` for a kind enum or text enum, and `single` otherwise.

### `packages/codegen/src/compiler/model/accessor-classes.ts::accessorClassClashes`

The accessor names that hold more than one value class across the user-facing nodes, each with its classes and the kinds that hold each class. A list, and a single slot that only wraps a list, under one name are the one sanctioned pair, so `isNodePair` leaves that name out. A wrapper may hold a keyword or a setting beside its list: typescript's `attributes` is a list on a class and one `import_attribute` on an import, whose `with` or `assert` is a choice beside its list. A wrapper that holds another node beside its list still clashes. A name whose every slot reads as text is no clash either, whether the grammar lists the texts or leaves them free: rust's `suffix` is one of a few on an integer and any on a float.

### `packages/codegen/src/compiler/model/accessor-classes.ts::accessorClassDiagnostics`

One `accessor-class-clash` warning per clashing accessor name, with the classes and the kinds that hold them, for the grammar's emit diagnostics. It is a warning, not an error, so an upstream grammar still emits.

### `packages/codegen/src/compiler/model/accessor-classes.ts::AccessorValueClass`

The value classes an accessor can hold: `boolean`, `flags`, `choice`, `single` and `list`.

### `packages/codegen/src/compiler/model/accessor-classes.ts::AccessorClassClash`

An accessor name that holds more than one value class, with each class and the kinds that hold it.

### `packages/codegen/src/compiler/model/accessor-classes.ts::AccessorClassClash::name`

The accessor name that holds more than one value class.

### `packages/codegen/src/compiler/model/accessor-classes.ts::AccessorClassClash::classes`

The value classes the name holds, each with the kinds that hold it.

### `packages/codegen/src/compiler/model/accessor-classes.ts::listItemsOf`

The item kinds a list kind holds, read through its lead: a kind led to another list reads that list's items, and a cycle stops at the kinds already seen. A list's items come from its multiple slots' parse kinds. A compound whose one slot that holds nodes is a list, or a single node that is itself a list kind, holds that list's items; its slots that hold only a keyword or a setting (`holdsNodes`) don't count. Any other compound has none, and the result is undefined.

### `packages/codegen/src/compiler/model/accessor-classes.ts::holdsNodes`

True when a slot's value class is `single` or `list`: it holds nodes. A `boolean`, `count`, `flags` or `choice` slot holds only a keyword or a setting.

### `packages/codegen/src/compiler/model/accessor-classes.ts::holdsAContainer`

True when a slot has value kinds and each one either reads as a list or is an item of one of the value kinds' lists. Used to tell a slot that stores a container from one that stores items directly.

### `packages/codegen/src/compiler/model/delimiter-facets.ts::delimiterOwners`

The kinds that own a delimiter: the set of node kinds a delimiter token is attached to.

### `packages/codegen/src/compiler/model/delimiter-facets.ts::stampDelimiterFacets`

Stamps each compound of the node map with its delimiter facets, free-text facet and preference, and each delimiter token's slots with their `delimiterRole`. It runs at compile, right after `registerOptions`; `configSlots` of a delimiter token reads the roles.

### `packages/codegen/src/compiler/model/delimiter-facets.ts::stampDelimiterTokens`

Marks each delimiter token with the compound it is the body of (`delimiterOf`).

### `packages/codegen/src/compiler/model/line-endings.ts::LineEndings`

A grammar's admitted line endings: `arms` are the newline spellings its lexer does not swallow and its parser reads back as the preferred newline, `breaks` their `LineBreaks`, and `whitespace` the characters of the grammar's extras.

### `packages/codegen/src/compiler/model/line-endings.ts::lineEndingsOf`

Returns the `LineEndings` a node map carries. It throws when the node map carries none, so a consumer that reads line endings without them fails loudly.

### `packages/codegen/src/compiler/model/line-endings.ts::admittedLineEndings`

Derives a grammar's admitted line endings from its layout, its whitespace and its extras. A declared newline arm is admitted when no lexed pattern swallows it and, when a parser probe is given, the parser reads it back the same as the preferred newline; with no admitted arm the preferred newline stands in. A `null` parser skips the probe.

### `packages/codegen/src/compiler/model/line-endings.ts::admitsOnlyWhitespace`

Whether every text a pattern admits is the grammar's whitespace: every character on its DFA's edges lies in the whitespace set (`LineEndings.whitespace`, from the extras). The pattern is the rule tree-sitter sees. The node model stamps such a pattern leaf `admitsOnlyWhitespace` (`emitters/node-model.ts`). The validator's comparison then reads two runs of that token as one: Go's statement terminator `\n+` holds a blank line as `"\n\n"`, while a built list writes `"\n"`. A grammar with no whitespace extras admits no such pattern. Only Go's `source_file_text` and C#'s `preproc_if_text2` are stamped today.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::ConcreteSeam::sightings`

The sightings the closure records for one concrete seam pair, as a readonly list of `ConcreteSighting` values, one per place the pair is observed.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::ConcreteSighting`

One place a concrete seam pair is observed: the scope and continuation it is seen from, and the lex state it is entered in (`NO_ENTRY` when it is not seen at a scope's entry). It is a `JoinedLead`, so its cost and witness are those of its head and tail: the head a witness or a lead whose witness comes first, the tail the lead that follows it. `sightingsOf` records every sighting of a pair and most are never built into an instance, so a sighting keeps its witness's parts and no closure: a large grammar records millions of them.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::ConcreteSighting::constructor`

Takes the sighting's place (`scope`, `cont`, `entry`) and passes the rest to `JoinedLead`: its `cost`, the walk whose witness store builds the witness, the `head`, an optional `tail`, and the `join` (`prepend` unless given). The cost is the caller's, computed from the parts' costs when the sighting is offered.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::EndPrev`

The previous pairs that can end a scope: its own (`localPrev`) and those of every scope its through edges reach, cycles included. Asking for a seam's pairs walks this graph once per seam, and most seams reach most of it, so the graph is indexed once: scopes and pairs are numbered, each scope's callees and pairs are `Int32Array`s, and a walk marks what it has visited with its own round number instead of building sets. `into` adds the pairs reached from the given scopes to a set the caller holds. A pair read through a callee's entry is not here; `resolveEntry` gives those.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::JoinedLead::witness`

Builds the witness from the head's and the tail's on the first call and returns the same witness on every later one. A sighting is built into an instance several times (alternative contexts, respellings), and a seed's witness is read by every lead whose steps end in it; building again would add a new copy of the witness to the store each time.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::JoinedLead`

A lead whose witness joins two witnesses: a head's (a witness, or a lead's) and, when there is one, a tail lead's. `join` puts them together: `prepend` puts the tail's witness after the head's, `insertBeforeLast` puts it before the head's last item. With no tail the head's witness is the whole witness. It says nothing about any one seam; "join" here is two witnesses becoming one. The cost is given, not computed, because the caller has already summed the parts' costs to choose among leads. A sighting, a step's seed built from a head and a tail, and a context lead are each one.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::SeamClosure::firstsBefore`

The first members that can hold the token before a seam, `symbol` read in `state`: the ones of the scopes where that token opens the scope, directly or as the only token of the rule it was read in, and that are entered in that state. A first member is no seam, since the gap before it belongs to the rule that enters the scope, so its states are its scope's (`entryLex`). A seam is asked once for each state it is read in, so everything but the state test is kept per seam and symbol.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::SeamClosure::contextLead`

The cheapest lead that puts the parser in `state` in a context: a witness the context holds for that state itself, or one of its references followed by that scope's lex lead. On equal costs the first one found stays, the state's own witness before any reference and the references in the context's order.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::SeamClosure::lexLead`

The cheapest lead from a scope's start to an end in which the next token is read in `state`, or `undefined` when the scope has none. Following a reference never changes the state, so each state is solved alone, for all scopes at once, the first time it is asked for: a derivation asks for a small part of the parser's states.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::SeamClosure::prevLead`

The cheapest lead from a scope's start to its last token, where that token is the pair's symbol read in the pair's state, or `undefined` when the scope can't end so. A pair stays the same along the through edges, so each pair is solved alone, for all scopes at once, the first time it is asked for. For a pair whose token opens the scope (`ENTRY`) only the edges whose context holds the entry are followed.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::Steps`

A solved step table with the slot of each scope that has a lead. `solveSteps` makes one by a shortest-path search from the seeds, and `lexLead` and `prevLead` differ only in the seeds and edges they give it. A scope keeps its cheapest lead, and among leads of equal cost the one found first: the seeds are found before the search, in the order given, and the search then takes the scopes by cost, at equal cost in the order they reached it. So the choice depends on the grammar alone and not on how the search stores its queue.

### `packages/codegen/src/compiler/model/join-seams/closure.ts::StepLead`

A lead read from a solved step table: the table and the slot of its step, nothing else. Its cost is the step's; its witness is the table's `witness(slot)`, which follows each step's via (the slot of the step it continues) down to a seed and prepends the steps' bases. Leads are made only from a table already solved, so reading the cost when asked gives what reading it at creation would. A lead keeps no witness: each `witness()` call builds one, and the `JoinedLead` that holds the lead keeps the result.

### `packages/codegen/src/compiler/model/join-seams/sorted.ts::SortedMap`

An immutable map from integer to integer, held as two parallel `Int32Array`s in key order. It is for lookups that are built once and only read afterwards, where the entries of a `Map` would dominate the memory of the derivation.

### `packages/codegen/src/compiler/model/choice-partition.ts::ArmTest`

One test of a partition tree: a slot, or a choice of slots, whose presence opens the arm, or one slot restricted to the kinds an arm admits there. It becomes an `IfArm`: `test` and `or` for presence, `test` and `kinds` for a kind test.

### `packages/codegen/src/compiler/model/choice-partition.ts::PartitionTree`

How a node's slots select one arm of a choice. A leaf is a group of arm indices that render the same body. An inner node holds an `ArmTest` and the trees for the arms on its present and absent sides.

### `packages/codegen/src/compiler/model/choice-partition.ts::ChoicePartition`

The stamped lowering of a choice whose arms share a slot, or whose arms share none but one of them would otherwise be told apart by a slot it does not require: a list that may be empty, or a slot only optional on the node (C#'s interpolated string, whose arms each hold their own start and contents, would be tested on its contents and render nothing from a start alone). `flat`: every arm is a run of slots in an order they all agree with, so each slot is written once; only arms that share a slot take it. `chain`: a `PartitionTree` selects one arm, and `required` names, by member index, the slots each arm requires (its group's, so arms of one group render alike), which the emitter writes ungated inside that arm. `refused`: neither presence nor kind tells two arms apart, and it holds the `shared-slot-choice` failure; arms that share no slot and can't be split keep the unpartitioned lowering instead.

### `packages/codegen/src/compiler/model/choice-partition.ts::ChoicePartitionInput`

What `choicePartitionsOf` reads: the assembled nodes, the normalized rules, and the owner-scoped `slotByRuleId`.

### `packages/codegen/src/compiler/model/choice-partition.ts::choicePartitionsOf`

Stamps a `ChoicePartition` for each choice that no slot of its kind claims and whose arms share a slot, per owner kind. It reads rules before seams are added, so arm groups compare the rules with each reference resolved to its slot name. Assemble records a `refused` partition's failure as a blocking diagnostic that no `expectDiagnostics` entry can floor. A choice a slot claims is judged by `slotChoiceTextFailuresOf` instead.

### `packages/codegen/src/compiler/model/choice-partition.ts::partitionOfChoice`

The partition of one choice, or `undefined` when no two arms hold one slot. A later arm that holds at least one slot, every slot a keyword (one slot, not a list, every kind of which is a fixed-text leaf: a flag, or a unit holding one of several fixed words), writes no fixed text an earlier arm does not also write, and admits no set of slots that earlier arm refuses is the source's other order of that arm: it takes no part in the partition, so a build renders the earliest such arm, and a choice that drops one is always partitioned so the dropped arm never renders. Arms made only of slots whose orders parse are `flat`. Otherwise arms with the same shape form one group, which holds the slots and kinds of each and requires only the parts all of them require. A part is a slot, or a choice of slots of which a node holds one, that every node of the arm holds. The kinds at a slot are its symbols' concrete kinds, and a slot that also takes text is never tested by kind.

### `packages/codegen/src/compiler/model/choice-partition.ts::partitionTree`

Splits arm groups into tests a node passes for exactly one group. In turn it tests a required part that only one remaining group holds, by presence and then restricted to that group's kinds at the slot. When no such part exists, it splits on a part some groups require and the rest don't hold, a group that holds it optionally going to both sides. When nothing separates the groups it returns them, and the choice is refused.

### `packages/codegen/src/compiler/model/choice-partition.ts::slotNameInBody`

The name a slot takes in a render body: its storage name without leading underscores, or `children` when that leaves nothing. The partition and `emitSlotReference` both name a slot through it.

### `packages/codegen/src/compiler/model/choice-partition.ts::flatOrderParses`

Whether a flat order is safe: each arm's slots, in that order, must be a subsequence of some arm's own order, so writing the slots in that order still parses as one of the arms.

### `packages/codegen/src/compiler/model/choice-partition.ts::slotChoiceTextFailure`

The `slot-choice-text-lost` failure of a choice one slot claims, or `undefined` when its render keeps every arm's fixed text. A single-literal arm is slot content. An arm holding a symbol, or several fixed tokens, has fixed text. Arms that write the same text need nothing. Otherwise the slot must hold one value, every arm must admit at least one concrete kind, and no kind may be admitted by two arms that write different text, because the render tells arms apart by testing that one value's kind. A many slot fails because a token belonging to each item cannot be gated once on the whole list. A bare literal arm admits no kind, so a choice that keeps one in its slot beside an arm with text fails. One lone literal beside one arm with text never reaches this check: it is stamped `literalArmIsText`, the slot does not claim the choice, and C#'s `yield break` is written when `expression` is absent. When every arm with text is fixed tokens alone in a one-value slot, as layerless Go's `channel_type` is, the message says only what is known: the template would write the value whole, and nothing shows a read joins those tokens into it.

### `packages/codegen/src/compiler/model/choice-partition.ts::fixedTextsOf`

The text of the fixed tokens a rule writes (`isFixedToken`), in order, through seqs and choices. A fielded token is one of them: link makes it a reference to the token's kind, and its text is the one that kind writes. A token that is slot content and a seam choice write none.

### `packages/codegen/src/compiler/model/choice-partition.ts::symbolNamesOf`

The names of the symbols a rule references through seqs and choices, skipping seam choices. Names may repeat. A fixed token beside other members of a seq is text and not a kind the slot holds, so it is skipped; an arm that is one such token is named by it.

### `packages/codegen/src/compiler/model/choice-partition.ts::slotChoiceTextFailuresOf`

The `slotChoiceTextFailure` of every slot-claimed choice, by owner kind. Assemble stamps the result on the node map and does not record it as a compile diagnostic, so a grammar with such a choice still compiles and its model can be read. `emitStages` halts on the stamp, unless the run's `allowDiagnostics` names `slot-choice-text-lost`. No `expectDiagnostics` entry can floor it.

### `packages/codegen/src/compiler/model/join-seams/walk.ts::Call`

How one scope calls another: the cheapest witness up to the call and its continuation (`cur`, `cont`), and the cheapest witness of each source the call can be read from (`lex`). Most calls see one set of entries, so a call holds the very map it was recorded with and copies it into `own` only when a later record has a source it lacks or a cheaper witness. Never write to `lex`: other calls and positions hold the same map.

### `packages/codegen/src/compiler/model/join-seams/walk.ts::SeamWalk::firsts`

The members of each scope that no token of the scope comes before, by seam key: the ones `seams` leaves out.

### `packages/codegen/src/compiler/model/join-seams/walk.ts::SeamWalk::wholeTokens`

The symbols that can be a rule's whole text: what the walk shifted for a token, whatever the grammar wraps or renames it with, and for a compound the ones a member can be alone while the others are empty. Rust's `..` is a whole expression, so an expression slot has it.

### `packages/codegen/src/compiler/model/join-seams/index.ts::joinsOutsideLists`

The join facts a render reads: `joinsNext` and `joinsPrevious` without the rule ids of the lists that admit no extras. A space inside such a list is content, so the join guard must not write one there even when two items' characters would lex as one token. Python's `f"a {{{b}"` holds `{{` then `{b}`, and a separating space would change the string's value. The pairs, kinds and seam ids are unchanged, and the facts come back as given when no lists are stamped. The unreached-seam check keeps reading the full facts, since a seam inside such a list is still held by its rule.

### `packages/codegen/src/compiler/model/join-seams/index.ts::slotJoinArm`

The marks of a slot's write: those of its position and of every alternative the position can hold. A slot is written once, whichever of them it holds. The alternatives keep places of their own where normalizing folds several sequences into one: `seq('-', x) | seq('!', x)` becomes one sequence whose first member is a choice of `-` and `!`, and the mark on `-` is still the mark of the first sequence's member.

### `packages/codegen/src/compiler/model/join-seams/index.ts::JoinInputs`

The parts of a `JoinSeamInput` other than the parser that the derivation reads: the external roles and bodies, the word matcher, the whitespace, the line-ended kinds, the corpus sources, the token rules and the generated kind entries, which name the model kind each parser symbol is read as. `joinInputsHash` hashes them into the stamp beside the parser record, so a change to any of them re-derives the facts. The derivation's own code is not in the stamp; the fresh-derive test catches a code change that moves the facts.

### `packages/codegen/src/compiler/model/join-seams/index.ts::tokenRulesOf`

The grammar rule each terminal symbol id stands for, read from the generated kind entries: a `SYMBOL` rule for a token that is a grammar rule or an external, a `STRING` rule for a literal with text. `GrammarView.symbolDfa` reads a token's pattern through it, and `GrammarView.nodeTypesOf` maps a rule name back to its ids.

### `packages/codegen/src/compiler/model/join-seams/index.ts::tightSeamsOf`

The tight and disagreeing records of every witnessed seam. A seam with no inseparable witness records nothing. One whose witnesses are all inseparable gets one record for the whole seam, without `after`. Otherwise each member before the seam that an inseparable witness names (`after`, or none) is weighed alone: tight when no spaced witness at the same member, or one that names no member, contradicts it; disagreeing, with both witnesses, when one does.

### `packages/codegen/src/compiler/model/join-seams/index.ts::corpusSourcesOf`

The corpus sources the derivation's witnesses read for `grammar` (`loadCorpusEntries`). A grammar with no corpus directory (`corpusDir`) gets none, and generation says so in one warning naming the grammar and the path, so a wrong path is visible. The empty corpus is still an input in the join stamp, so adding a corpus re-derives the facts. The validators keep throwing on a grammar with no corpus entries.

### `packages/codegen/src/compiler/model/join-seams/index.ts::kindsJoiningNext`

The model kinds whose last token can join the token written after them, the facts' `joinsNextKinds`. Three routes, each keyed by `modelKindOfEntry`:

- **By symbol.** Every kind entry whose id is in `joining`, the symbols of the kept checks: a token with a kind of its own, as a whole number has before a `.`.
- **By spelling.** Every kind entry spelled with the stamped token text (`literalText`) of an anonymous symbol in `joining`, the symbols of the kept checks. Joining is lexical, so a twin that a lexical state keeps under its own symbol (rust's `slash2` beside `slash`) joins as the analysed one does, though no seam of its own was checked.
- **By name.** Every entry whose kind, symbol or parse name is one of these, its last punctuation literal lexing as a joining symbol:
  - a non-lexical rule ending in such a literal;
  - the value of an alias over such a rule.

A rule or alias that no entry carries, such as a helper with no kind id, keys nothing.

### `packages/codegen/src/compiler/model/join-seams/index.ts::JoinSeamInput`

What `deriveJoinSeams` reads, built by `joinSeamInputOf`: the built parser, the evaluated rules, the `JoinInputs` (external roles and bodies, word matcher, whitespace, line-ended kinds, corpus sources, token rules, generated kind entries) and `spliced`, which answers whether a rule name has no node of its own in the model.

### `packages/codegen/src/compiler/model/join-seams/index.ts::joinSeamInputOf`

Builds a grammar's `JoinSeamInput` from its node map, evaluated grammar and id tables. It throws when the id tables hold no built parser. What it collects:

- the external roles, those the grammar declares and those of its nodes. A `sentinel` the scanner emits without text has no node, and only its role says that it writes nothing;
- the evaluated bodies of the parser's symbol externals;
- the model's word matcher, whitespace and line-terminated kinds;
- the corpus sources: none, with a warning, when the grammar has no corpus;
- the generated kind entries, and the token rules read from them (`tokenRulesOf`).

### `packages/codegen/src/compiler/model/join-seams/index.ts::joinInputsHash`

The sha256 of the `JoinInputs` in canonical form (`canonical`), so the order in which their maps and sets were filled in does not move it. It is the stamp's `inputs` part (`joinStampOf`).

### `packages/codegen/src/compiler/model/join-seams/file.ts::WitnessKind`

Where a seam witness came from: `built`, an instance the builder made from the grammar, or `corpus`, a corpus source the parser read. Tight and disagreeing records carry it, so a reader can tell a fact proven on built text from one that rests on the corpus alone.

### `packages/codegen/src/compiler/model/join-seams/file.ts::JoinSeamRecord`

One marked member, by its seam key. `previous` says that its first token can join the token before it into a third one. `next` says that the first token written for it can join the token after that one. The mark is on the member and not on the token, since it is the place that decides: a member is marked where a token it can start with is read in a state in which a check joined it with what follows. Rust's `&` can start both the value after `return` and the value of a `let`, but `&&` is a token only after `return`, so only that value has the mark. A rule's own first token has no place of its own to go by, since its rule can stand anywhere. It has `next` only where every state the rule is entered in needs the space, as for the minus of a unary operator before another minus, so that a node written alone keeps the space too. `ends` goes with `next`: the last characters of the tokens a check joined with what follows. A member that can hold more than one thing may end in a token no check joined, and the writer puts no space after that one. Rust's `f(..)` needs one before a `=`, while the `&` that starts `&&a` in the same place must stay beside the next. They are punctuation only: the first write takes the mark, and that can be a name inside what stands at the place. A token that joins with a text that ends in a word character has a record of its own (`JoinTokenRecord`). A mark is `proven` where a check's tight and spaced texts parsed differently, and `unproven` where no check of it could be built.

### `packages/codegen/src/compiler/model/join-seams/file.ts::JoinTokenRecord`

A token that joins the token after it with some of its texts, by its model kind. A whole number joins the `.` after it; `1.5` and `0x1` are tokens of other kinds, which don't. The place before the `.` can't carry this, since a name that ends in a digit can stand there too, so the token's own render function says it (`RenderSink::joins_next`, from `JoinFacts.joinsNextTokens`), and a slice asks the kind of its last token (`KindFlags::JOINS_NEXT`). Rust's `float_literal` has a record because its scanner reads `1...2.` as `1`, `...` and `2.`. It is `proven` where a check with one of the token's texts parsed differently tight and spaced, and `unproven` where no check of it could be built.

### `packages/codegen/src/compiler/model/join-seams/file.ts::TightSeamRecord`

A seam that admits no space: a space inserted there lexes into a token beside it, or is a parse error (`reason`), shown on the witness's `previous` and `next` texts. Without `after` the record holds for the whole seam, and the render drops the seam's site. With `after` it holds only when the token before the seam comes from that member of the same owner (`owner:members.i`): the render makes the boundary between the two members tight (`JoinFacts.tightAfter`), and keeps the site where another member comes before. A seam with no spaced witness at all gets one record without `after`, unless its comment trials differ: where no comment reads behind one member and some comment reads behind another, only the first is tight. A scanner can take a space into the next token at a place that still holds an extra, as C#'s does before the brace of an interpolation.

### `packages/codegen/src/compiler/model/join-seams/file.ts::CommentTrialRecord`

What a tight seam does with a comment: `reads` lists the comment kinds that, written at the seam, read back as a comment with the rest of the tree unchanged. A form that is missing there became text of a token, or broke the parse. `after` names the member before the seam that the trial was made behind, where the witness gave it. The kinds that were tried are the file's `commentKinds`.

### `packages/codegen/src/compiler/model/join-seams/file.ts::SpacedWitness`

One witness that a seam takes a space: the tokens beside it, whether the spaced text parsed to the same tree (`same`) or another (`differs`), where the witness came from, and the member before the seam when the witness aligned to its owner (`after`). A disagreeing record holds one beside the tight witness it contradicts.

### `packages/codegen/src/compiler/model/join-seams/file.ts::DisagreeingSeamRecord`

A seam, or a seam after one member (`tight.after`), with both a tight witness and a spaced one whose `after` is the same or unknown. Both are recorded instead of one being picked; nothing tight is derived from it, so the seam keeps its site.

### `packages/codegen/src/compiler/model/join-seams/file.ts::BlockedJoinCheck`

One evidence gap: a seam and a joined character pair (`pair`, the previous token's last character and the next token's first) that only unbuildable checks reach, behind an arm or pair they leave unproven. `states` lists every parse state a check was tried in, `reasons` why each could not be built. A seam and pair that some buildable check decides records nothing, however many of its other checks failed. The join seam ratchet counts these records.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::SpaceRead`

What a token's pattern says about a space at a seam (`GrammarView.readsSpace`): `space`, the pattern accepts some text that goes on with the space after the given prefix; `other`, it accepts none, or the symbol is a nonterminal, the end of input or an external with a layout role; `unknown`, the token comes from the external scanner and has no pattern to ask. One predicate serves both sides of a seam: the next token with an empty prefix, the previous token with its own text as the prefix.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::GrammarView::literalIds`

The parser's token ids for a literal text in a rule. Another token can have the same name in the parser: typescript's conditional has a `?` of its own, the external `_ternary_qmark`, which the grammar shows as `?`. A literal is never that token, so an id that belongs to a rule's token (`tokenRules`) is left out wherever the literal has one of its own. Otherwise a check of the conditional's `?` would count for every optional mark whose state takes both.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::GrammarView::tokenIdsOf`

The parser's token ids for a grammar rule: those under the rule's name, and those `tokenRules` stamps for it where the parser names the token by its alias.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::GrammarView::nodeTypesOf`

The names a parse tree can give a token of grammar rule `name`: the rule name, then the parser's node type for each token id the generated kind entries stamp for that rule (`tokenRules`). tree-sitter renames a token that is aliased the same way at every use, so the tree shows the alias where the rule is named: C#'s `interpolation_start_quote` is `"`, typescript's `_template_chars` is `string_fragment`. The corpus witnesses index seams by these names; matching on the rule name alone never reaches such a token's seams.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::GrammarView::nullable`

Whether a rule can match the empty text, by the same walk that finds its first tokens.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::GrammarView::auxTokensOf`

The parser's auxiliary token ids for a token rule's body: the `<owner>_token<n>` symbols named after the body's first owner (`tokenBodyOwners`), since tree-sitter extracts a body several rules share once, under the first rule's name. Empty when the body has none.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::GrammarView::readsSpace`

What `symbol`'s pattern says about a space after `prefix` (`SpaceRead`), memoized per symbol and prefix: `other` for a nonterminal, the end of input (`END_SYMBOL`) or an external with a layout role; `unknown` when `symbolDfa` has no pattern for the symbol, as for a scanner token; otherwise `space` when the pattern accepts some text that starts with `prefix` and `SEAM_SPACE`, and `other` when it accepts none.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::JoiningText`

A text of a token that can go on into a longer token, with the ids of the tokens it can become (`into`): `1` goes on into a floating point number with a `.` after it. It joins only in a parse state that admits one of them.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::GrammarView::joiningTexts`

The texts of `symbol`'s token that go on into another token's text when `next` is written right after them, each with the tokens whose pattern reads on past it. The texts tried are the shortest for each character the token's pattern can end in (`shortestEndings`); the derivation has the parser read each of them, since one can join where another doesn't. The other tokens are the grammar rules with a pattern that some parse state admits beside `symbol`. A token with no pattern, as a scanner's, gives none; its one known text is judged by the punctuation it ends in.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::GrammarView::joinsPunctuation`

Whether some text of `symbol`'s token joins some token that opens with punctuation. The walk keeps such a token before a seam even though its known text ends in a word character; any other token spelled like a word is left out there, because the writer already puts a space between two words.

### `packages/codegen/src/compiler/model/join-seams/grammar-view.ts::GrammarView::isImmediate`

Whether the rule `name` is an immediate token (`token.immediate`), which takes no space before it. The walk marks a reference to such a rule immediate, as it does the token written in place.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::LexEvent`

One token the parser lexed, read from its debug log: the byte span from where lexing began (`offset`, before any skipped whitespace) to the token's end (`end`), the parse state it was lexed in, and the symbol name the log prints.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::absorbedAt`

Whether the space inserted at `seam` ended up inside a token: when a leaf of the reparse covers the seam, the reason (into the next token when the leaf starts at the seam, into the previous one otherwise); undefined when none does. Any covering leaf counts as content, whatever kind of token it is.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::unwrapped`

A rule with its single-content wrappers (precedence, token) taken off, stopping at a repeat, a field or an alias: the shapes `memberBefore` aligns tree children on.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::matchesMember`

Whether `child` of an owner node can be the parse of one member of the owner's rule: a field by the child's field name, a string by an anonymous child with that text, a symbol by the child's grammar type or type, an alias by its type, and a choice or repeat when one of its arms matches.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::nullableMember`

Whether a member of an owner's rule can match no child at all, so the alignment in `memberBefore` may pass over it.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::ownerNode`

The nearest ancestor of `next` whose grammar type is the owner the seam key names, or null when there is none. A corpus witness counts for a seam only when that owner is above the leaf; an owner the tree never shows (a hidden rule) is exempt, since no node can be found for it.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::memberBefore`

The member of the seam's owner that holds the token before the seam, as `owner:members.i`. It finds the owner node above `next` and aligns its children with the owner rule's `SEQ` members (`membersBeside`). The result is the member holding `previous`, when `next` starts the member the seam key names and the previous member comes before it. A seam key that is not a member of a `SEQ` root, or children that do not align, give undefined: the witness then counts for the whole seam.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::standsAtSeam`

Whether two neighbouring leaves of a parsed text meet at the seam the key names: the lowest node that holds both is the seam's owner, and `next` begins the member of the owner's `SEQ` the key names (its first index, where the key goes on into that member). An owner higher up is not enough. In `a .. (.. ..)` the last two `..` stand under a bounded range, but they meet in the range nested in it, and say nothing about the bounded range's own operator. Where the tree can't show the place, the answer is no: an owner that is a hidden rule, a rule that is a choice at its top, and children that a hidden rule inside the owner spreads over several members. Such a check stays undecided, which costs a proof and never a wrong one: the seam keeps its space unless another state proves it can go.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::membersBeside`

The members of the owner's `SEQ` that hold `previous` and begin with `next`, found by walking the node's children against the members in order: a field by name, a literal by text, a symbol or alias by type, passing over nullable members, a repeat taking a run of children. Undefined when the rule is no `SEQ` or its children do not align.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::parsesAsBuilt`

Whether a built instance's tight text parsed as it was built: no error, and the two leaves that meet at the seam carry the `previous` and `next` texts.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::lexStatesOf`

The parse states the log shows a token lexed in: those of the events ending at `end`, narrowed to the ones that began at `offset` and to `symbol` when either is given.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::lookaheadsBefore`

The `lookahead` externals the log shows read, with no width, where the token that ends at `end` begins.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::TokenRead`

What `statesReading` asks about one token of a built text: where it ends, its symbol, the state of the check that asks, the states in which the walk has that symbol at the check's seam (`seamStates`), whether the two tokens meet at that seam in the parsed text (`atSeam`), the grammar's `lookahead` externals, and whether one of them is valid in a state.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::statesReading`

The parse states that read a token of a built text: those the log shows lexing it, and the asking check's own state where a `lookahead` stood before the token. A scanner emits a `lookahead` from the text ahead alone, wherever the token is valid, so the same text gets it in every state that takes it, and the token is read right after it. Rust's `break || b` reads `_before_operand` in the state after `break` and the first `|` in the next one. The same holds for a state the parser only passes by reductions, which the log never shows lexing: after `if a {}` as a statement, `|| b` gets the `lookahead` in the block's last state, and the state after the `if` takes it as well.

The check's state counts only where the token was read at the check's seam: in a state the walk gives the seam for that symbol, and with the two tokens meeting at the seam in the parsed text (`standsAtSeam`). A text with a parse error at the seam credits no state this way, since its tree can't show where the tokens meet. After `return`, the text `& &a` reads two borrows, and it says nothing about a binary `&` before a borrow, which the walk also has in the state after `return`. The text `return .. ..` reads `..` in a state the walk gives a lower-bounded range, but it parses as an upper-bounded range, so it says nothing about the lower-bounded one. Such a check stays unbuildable, and the seam keeps the mark its other states prove.

Without the first rule, every check in a state where a `lookahead` is valid stays unbuildable, and a seam that no other state proves keeps an unproven arm.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::readsToken`

Whether the log shows a token read that starts at or before `offset` and ends at `end`, in a state that is not the one of error recovery. A check that reached its state and finds no such token for `next` is `unread`: the parser takes another token there whatever stands around it, so the two texts never meet and need no space. Rust's `..` followed by `...` is one, since the dots take whatever follows them as the range's end.

A check is `unread` too when every text built for it that reached its state was refused at the seam: TypeScript's `readonly` takes a `-` for a negative number, and no second one after it. Such an answer holds for the seam's other states, when no text built for the same two tokens reads the second one.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::spaceIsPadding`

Whether the space inserted at `seam` was skipped as layout: the log shows the next token lexed from the seam, so the lexer passed over the space before it. When no event begins there, a hidden token took the space.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::SEAM_SPACE`

The one character a witness inserts at a seam to test whether the seam takes a space, and the character `GrammarView.readsSpace` asks a token's pattern about. The built and the corpus witnesses insert the same text, so their verdicts compare.

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::SPACE_IS_PARSE_ERROR`

The reason a tight record gives when the text with `SEAM_SPACE` inserted at the seam fails to parse there (`errorNear` the seam).

### `packages/codegen/src/compiler/model/join-seams/oracle.ts::SPACE_IN_HIDDEN_TOKEN`

The reason a tight record gives when the inserted space was neither skipped as layout nor taken into a visible leaf: the next token was not lexed from right after it (`spaceIsPadding`), so a hidden token took it.

### `packages/codegen/src/compiler/model/join-seams/comment-trial.ts::CommentSample`

One comment form of a grammar as the trials write it: the kind, and a text of it.

### `packages/codegen/src/compiler/model/join-seams/comment-trial.ts::commentSamplesOf`

A text for each named extra of the grammar, built from its token's pattern, else the first one the corpus holds. A form that ends its line gets a line break, since what follows would otherwise be part of it. A form with neither gets no sample and is not tried.

### `packages/codegen/src/compiler/model/join-seams/comment-trial.ts::commentsReadAt`

The comment kinds that can stand at a place of a source: each sample is written there and parsed, and counts when the parse has no error, holds an extra of that kind right there, and is otherwise the same tree.

### `packages/codegen/src/compiler/model/join-seams/comment-sides.ts::commentSidesOf`

For each kind, the comment kinds that cannot stand before and after it. It walks every rule the start rule reaches and asks of each gap between two members what the trials found (`CommentTrialRecord`). A gap that is not tight refuses nothing; a tight one refuses the forms that did not read there; a gap before an immediate token without a trial refuses all, as no extra can stand there. A trial counts for the member it was made behind. It refuses its forms there also where the seam is tight only behind another member. A gap that has trials only behind other members takes theirs, since the corpus may be unable to hold it: C#'s parser takes no empty interpolated string.

A kind at the edge of a visible kind also stands where that kind stands. A side refuses a form only where every place the kind stands in refuses it, so a kind that stands both inside a string and outside takes the comment everywhere. Where no form that was tried can stand, the forms without a sample are refused too. An aliased node answers under its alias and under the rule it is made from.

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::SpacedVerdict`

What a space inserted at a seam did to the parse: the `same` tree, a tree that `differs`, or `inseparable`, when the space lexed into a token or was a parse error at the seam.

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::SeamWitness`

One witness for a seam, built or from the corpus: the seam key, the token texts beside it, the verdict with its reason, the member before the seam when the witness aligned to its owner (`after`), and where it came from. `tightSeamsOf` turns the witnesses into the tight and disagreeing records.

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::MergeWitness`

A seam a corpus source spelled with spaces or tabs between its tokens, tested by removing the gap: a `SeamWitness` plus the lex state and symbol of the token before the gap, so a removal that changes the parse becomes a join check for that pair.

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::CorpusWitnesses`

The corpus witnesses of one derivation: `spaced`, seams found with the tokens touching and tested by inserting a space; `merged`, seams found with a gap and tested by removing it.

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::corpusWitnesses`

Reads each error-free corpus source as a witness for seams the built instances cannot reach. A leaf that touches the leaf before it is matched to a spaced seam (`spaceSeams`: its tokens can read a space, or a scanner token can't be asked) when the leaf's names index the seam (`firstNames`), the leaf was lexed in one of the seam's states, a token ending at the leaf's start forms one of the seam's pairs, and the seam's owner is above the leaf (`ownerNode`). A space is then inserted and `spacedOutcome` gives the verdict. A leaf with spaces or tabs before it is matched to any seam the same way, and each matched pair is tested by removing the gap (`mergedOutcome`). A seam is witnessed once for each member before it and verdict; a removal once for each pair and the two characters it joins.

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::spacedOutcome`

Inserts `SEAM_SPACE` at `at` and reparses. `inseparable` when a leaf covers the space (`absorbedAt`), when the reparse has an error at the seam, or when the next token was not lexed from right after the space (a hidden token took it); no outcome when the only error lies elsewhere; otherwise `same` or `differs` by comparing the trees.

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::witnessesBehindOthers`

Tries each seam that some witness found inseparable behind every other member that stands before it in the corpus. What decides a gap can be the member before it: a space before the brace that closes an interpolation is text of a format specifier, and layout after an expression. The other witnesses reach only places whose tokens can take in a space, so a name before the brace is none of them. Here a place is found by its position in the tree (`memberBefore`), once for each member, and gets the space (`spacedOutcome`) and, where that is inseparable, the comments (`commentsReadAt`).

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::mergedOutcome`

Removes the gap from `from` to `to` and reparses: `differs` when that is a parse error or changes the tree, `same` otherwise.

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::byFirstName`

An index from leaf names to the seams whose first token can carry that name (`firstNames`). A leaf looks up both its type and its grammar type, since an alias gives a token a type its rule name does not show.

### `packages/codegen/src/compiler/model/join-seams/corpus-witness.ts::Outcome`

A spaced or merge test's verdict with its reason.

### `packages/codegen/src/compiler/model/join-seams/parser-tables.ts::END_SYMBOL`

The symbol id tree-sitter gives the end of input (`ts_builtin_sym_end`), always 0. It is a terminal with no text, so no space can lex into it (`GrammarView.readsSpace` answers `other`).

### `packages/codegen/src/compiler/model/reserved-wordsets.ts::wordLeafKinds`

The kinds whose text is the grammar's word: the word rule and the aliases over it.

### `packages/codegen/src/compiler/model/reserved-wordsets.ts::relaxedKeywordsOf`

Every keyword some slot value relaxes into the word.

### `packages/codegen/src/compiler/model/reserved-wordsets.ts::relaxedTokensOf`

The pattern tokens the grammar shows as its word, from every slot that holds the word (`relaxedTokens`), as `relaxedKeywordsOf` lists its keywords. C# has one, `_interface_identifier`.

### `packages/codegen/src/compiler/model/reserved-wordsets.ts::relaxedWordTexts`

The texts a keyword token read as the word may have: the relaxed keywords of the slots and the names the grammar fixes on the word.

### `packages/codegen/src/compiler/model/reserved-wordsets.ts::reservedPatternOf`

The pattern of a token a reserved wordset names, anchored to the whole text, or `undefined` for a name that is no pattern token. A slot of that wordset refuses every text the token matches (`AssembledNonterminal::reservedTokens`): the lexer prefers the token, so the text would be read into another slot. C#'s `extends` names `_interface_identifier`, since `class A : IFoo` reads `IFoo` as an interface.

### `packages/codegen/src/compiler/model/slot-kinds.ts::expandAndDedupeContentTypes`

```text
/**
 * Expands supertype references in a field's content types to their concrete
 * subtypes, deduplicating the result.
 *
 * @remarks
 * A content entry whose kind is a supertype in the NodeMap expands to that
 * supertype's declared subtypes — the resolver works at the concrete kind
 * layer, so dispatching through a supertype literal would never match
 * anything. Expansion also lets the interner reach for the named `_super_<name>`
 * dedup entry since the interner keys on the full subtype set.
 *
 * Deduplication is applied after expansion: contentTypes may legitimately
 * contain a supertype AND one of its concrete subtypes (e.g. `_expression`
 * and `range_expression` can both appear on the same field), and the
 * expansion would otherwise surface the concrete kind twice.
 *
 * @param contentTypes - The raw content types from the field.
 * @param nodeMap - The assembled node map (used to look up supertype subtypes).
 * @returns Deduplicated list of concrete kind strings.
 */
```

#### body

```text
// dedupe by the mint-stamped id where the slot's values carry one —
// same-id kinds are one runtime identity even under different names.
// Name key for stamp-less kinds (incl. supertype expansions).
```

### `packages/codegen/src/compiler/model/slot-kinds.ts::expandAndDedupeContentTypes`

The supertype expansion `from.ts` documents under the same name, shared so the factory emitter's alias admission (`slotAliases`, `slotStoredIds`) expands a slot's kinds exactly as the loose resolver does.

### `packages/codegen/src/compiler/model/slot-kinds.ts::classifySlotForEmit`

```text
/**
 * Classify a slot for emit purposes — same as `classifySlot` but also:
 * - resolves `concrete` using the assembled typeName (PascalCase)
 * - downgrades `concrete` to `heterogeneous` when the single kind maps to a
 *   multi node (no native node struct) or polymorph (no ToNapiValue)
 * - classifies multi-kind slots as `supertype` when they match an assembled
 *   supertype's subtypes
 *
 * @param kinds - the kind set for this slot
 * @param nodeMap - for modelType lookup + supertype map construction
 */
```

```text
// ----------------------------------------------------------------------
// Slot classification — single source for slot type width
// ----------------------------------------------------------------------
```

```text
// unknown kind — no node struct, use bare AnyNode
```

#### body

```text
// Multi nodes have no native node struct — fall back to bare AnyNode.
```

#### body

```text
// A single-kind slot whose kind IS a supertype: classify as supertype
// (the concrete kind IS the supertype itself). Use its typeName.
// Skip when the enum name is reserved (e.g. 'LiteralNode').
```

#### body

```text
// Concrete node: use the assembled typeName (PascalCase, leading-underscore-
// stripped by the assemble phase). This ensures the render fn name and
// struct type name match what renderTypedLeafFn / renderTypedBranchFn emit
// (both use node.typeName). Hidden kinds like `_kw_abstract` have
// typeName `KwAbstract` — using kind would produce double-underscore
// render fn names that don't match.
```

#### body

```text
// `supertype`: downgrade to heterogeneous when enum name is reserved.
// `heterogeneous`: pass through unchanged.
```

### `packages/codegen/src/compiler/model/slot-kinds.ts::slotKindNames`

The kinds a slot stores, each once, in the order its values name them. A value that is a fixed text is no kind and gives nothing. Two values that store one kind count once: where a slot holds two copies of one list, each shown as that list, both store the list, so the slot has one kind and its builder forwards to that kind's builder (`shared.ts::forwardedTargetKind`).

### `packages/codegen/src/compiler/model/field-storage.ts::classifyValueStorage`

```text
/**
 * The one producer of a value's storage kind. Every entry in a slot's
 * `values` maps to exactly one of:
 *
 * - `node`   — a reference to a kind with a real factory; the built node
 *              is stored. A kind missing from the map still gets `node`
 *              storage under a synthesized PascalCase type name, flagged
 *              `missing` so types.ts can emit its stub.
 * - `kindId` — identity only: a reference whose storage target — the
 *              kind itself, or the leaf a transparent single-subtype
 *              supertype chain ends in (`storageTargetOf`) — carries
 *              `storage: 'kindId'` (`isKindIdStored`), or an inline
 *              literal that resolved to a kind. An enum target stamps its
 *              member set (`members`) instead of one text and id: the
 *              slot stores one of the members' ids. The text is carried for
 *              the verbatim-slot and fallback paths; the id is the
 *              reference's wire identity (`keywordRefWireIdentity` — the
 *              grammar type id a parse surfaces the arm under), the same
 *              derivation the slot-level tables use, so type, table and
 *              node never disagree on which id a slot stores.
 * - `literal` — an inline literal with no kind at all.
 *
 * Whether the value arrived as a node reference or an inline terminal is
 * not recorded: a `kindId` value carries its kind either way, and the
 * node keys a fixed-text arm by that kind whichever way it was
 * written in the grammar. `immediate` is a fact of an inline terminal
 * only (a `token.immediate` wrapper) and is carried as such.
 *
 * Resolved once per value in `computeFieldStorageInfo`, read verbatim by
 * every consumer, never re-derived from a slot-level verdict.
 */
```

### `packages/codegen/src/compiler/model/field-storage.ts::valueStorageOf`

```text
/** A value's storage stamp, classifying and stamping it on first use when
 *  the eager pass in `computeFieldStorageInfo` has not reached it. */
```

### `packages/codegen/src/compiler/model/field-storage.ts::resolveEntryLiteral`

```text
/**
 * The fixed text a slot value carries, or `undefined` when it carries a
 * node. Reads the stamped value storage: a `kindId` or `literal` value has
 * exactly one text (a keyword / token kind is a single string rule; an
 * inline literal is one text), a `node` value has none. This is the
 * presence classifier's only input — it never asks whether the kind is
 * hidden, visible, or `_`-prefixed.
 */
```

```text
// ---------------------------------------------------------------------------
// Keyword-presence classifier
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/compiler/model/field-storage.ts::keywordPresenceKind`

Classifies a slot's keyword presence from its values and their multiplicity. `'boolean'`: every value is optional and together they spell one literal (is the keyword there?). `'count'`: every value is a repeat (`array` or `nonEmptyArray`) of one and the same literal (how many times does it occur?). `null` otherwise: a value that is not a literal, a repeat over two or more literals (a list, since their order counts), a required or mixed multiplicity, or a slot registered as a choice option. Boolean and count slots are presence slots: a keyword with no cell, held as a bit or a word.

#### body

```text
// Single optional entry → boolean when the entry resolves to a literal.
```

#### body

```text
// Every entry must resolve to a literal and be array / nonEmptyArray
// for the repeat-of-literals cases.
```

```text
// degenerate repeat(single-literal)
```

A slot registered as a choice preference is never a presence flag: its token and its blank are two arms of one choice, stored as kind ids.

### `packages/codegen/src/compiler/model/field-storage.ts::keywordPresenceValue`

```text
/**
 * The single literal for a boolean-keyword field. Returns `undefined` if
 * the field is not a boolean-keyword field.
 */
```

#### body

```text
// For single-entry optional: the entry's literal. For degenerate
// repeat(single-literal): the one distinct literal.
```

### `packages/codegen/src/compiler/model/field-storage.ts::resolveFieldStorageInfo`

```text
/**
 * Shared classification for the public field-storage contract emitted by the
 * generator.
 */
```

### `packages/codegen/src/compiler/model/slot-kinds.ts::classifySlot`

```text
/**
 * Classify a slot's kind set against the supertype registry.
 *
 * Single source of derivation for slot class — all emitters (field type,
 * children type, render call, list buffer) MUST call this. DRY constraint.
 *
 * Tiebreak when multiple supertypes cover the kinds: the narrower supertype
 * (smallest `subtypes.size`) wins. If tied, Map insertion order (grammar order)
 * is the tiebreak — deterministic across runs.
 *
 * @param kinds - the kind set for this slot (projection.kinds for fields;
 *   the children slot's node-ref kinds for children)
 * @param supertypeMap - result of `buildSupertypeNodeSet(nodeMap)`; when
 *   absent (test path / no nodeMap) multi-kind slots fall back to `heterogeneous`.
 */
```

### `packages/codegen/src/compiler/model/slot-kinds.ts::buildSupertypeNodeSet`

```text
/**
 * Build a registry of supertype typeName → resolved concrete subtype set
 * from the assembled node map.
 *
 * @param nodeMap - the assembled node map for the grammar
 */
```

### `packages/codegen/src/compiler/model/slot-kinds.ts::slotElementKinds`

The child kinds a repeat slot's element type actually carries as variants.
A per-slot enum flattens a supertype to its concrete kinds; a supertype enum
stops at any subtype holding its own node type, so `Declaration` stays
one variant rather than the fourteen declarations under it. Read by the enum
emitters and by the model that mints seated sites, so an address always has
a variant behind it.

A slot whose element type is a single concrete kind yields that kind, so a
homogeneous repeat can seat its one child like any other.

### `packages/codegen/src/compiler/model/slot-kinds.ts::supertypeNodeKinds`

The walk behind a supertype's node enum: its subtypes in declaration
order, with a reserved supertype flattened through rather than kept as a
variant, plus the kinds that flattening suppressed and the parse names the
subtypes carry. `collectEffectiveSupertypeNodeShape` maps the result to
nodes and names the variants; `slotElementKinds` reads the kinds alone.

### `packages/codegen/src/compiler/model/slot-kinds.ts::SlotClass`

```text
/**
 * Classification of a node slot by its type width.
 *
 * - `concrete`      — exactly one known kind; emit `<Kind>Node` directly.
 *                     `typeName` is the assembled node's typeName (PascalCase,
 *                     leading-underscore-stripped) used to derive the Rust
 *                     struct name and render fn name. Falls back to the kind
 *                     string when nodeMap is unavailable (test / exported path).
 * - `supertype`     — kind set is a subset of a known assembled supertype's
 *                     resolved subtypes; emit `<Supertype>Node` enum.
 *                     `supertypeName` is the supertype's `typeName` (PascalCase).
 * - `heterogeneous` — no grammar-bound type (theoretically unreachable in
 *                     semmetree's pipeline; retained as a compile-safety escape).
 */
```

### `packages/codegen/src/compiler/model/slot-kinds.ts::RESERVED_SUPERTYPE_ENUM_NAMES`

```text
/**
 * Per-supertype node enum names that collide with pre-existing
 * generated items and must be skipped during supertype-enum emission.  The `_literal` supertype has `typeName = 'Literal'` which
 * would produce `pub enum LiteralNode`.  Keep reserved so the
 * supertype enum is not emitted; slots fall back to `Box<AnyNode>`
 * (`heterogeneous`).
 */
```

### `packages/codegen/src/compiler/model/slot-kinds.ts::coversExactly`

A slot only collapses onto a supertype node when its kind set EQUALS the
supertype's full resolved subtype set — a proper subset is not enough.

A subset match would collapse the slot onto a wider supertype node than it
actually ranges over, and when that supertype is large and self-recursive the
result is a native stack overflow: rust's `match_arm` slot
`{attribute_item, inner_attribute_item}` is a 2-of-21 subset of
`declaration_statement`, which transitively references `match_arm` again, so
the generated `FromNapiValue` recurses through the whole statement graph.
Subset slots instead fall through to `heterogeneous`, which emits a per-slot
enum of exactly their kinds.

### `packages/codegen/src/compiler/model/field-storage.ts::enumArmsOf`

```text
/**
 * The one walk over a slot's arms that seats id-stored members: an
 * enum-of-literals arm contributes the member set its storage stamp
 * carries (`seatMembers`, reading `valueStorageOf`), a keyword or token
 * arm contributes its wire identity, and a transparent supertype arm is
 * looked through to its subtypes, recursively, so `_delim_tokens` →
 * `_non_special_token` → `token_tree_punctuation` seats `TSKindId.Comma`
 * exactly as a direct enum arm does. A subtype the supertype aliases into
 * another public kind (`subtypeParseNames`) is a node arm, as is any
 * pattern or compound. `verbatim` marks a direct arm that cannot be
 * seated as an id at all (an enum with no resolved members, a keyword
 * with no wire identity, a non-terminal value); the classifier then falls
 * back to text for the whole slot. `classifyFieldStorageInfo` and
 * `kindEnumTextIdPairs` both read this walk; neither re-derives it.
 */
```

#### own symbol

```text
Seating an enum arm also records the enum's own parser symbol (`ownSymbolIds`): the reference's stamped storage
symbol, for an enum that is not hidden. A parse surfaces such an enum as one node of that symbol carrying the member
text (`{ $type: 346, $text: 'object' }`), not as the member's own id, so the symbol is what identifies a read enum
leaf. A hidden enum is never issued by the parser and records nothing.
```

### `packages/codegen/src/compiler/model/field-storage.ts::classifyFieldStorageInfo`

One encoding per slot, derived from `enumArmsOf`. Presence slots come first (`keywordPresenceKind`: boolean / count). Otherwise: a slot whose arms are all fixed-text members (directly or through a supertype) classifies `kindEnum` (whole-slot id storage); a slot mixing those with node arms classifies `mixedEnum` — `kindId` arms seat as ids, `node` arms as nodes, and a genuinely anonymous `literal` arm (no kind at all) seats as its quoted text: it contributes to `texts` but not `enumKinds`, so no kind id stands for it and a build stores the text unchanged. `enumKinds` / `texts` / `enumKindsById` describe only the fixed-text arms. `verbatim` survives only for a slot with no kind-bearing arm at all (nothing to seat as an id), an enum arm with no resolved members, and a keyword reference with no wire identity. There is no longer an escape from `mixedEnum` back to text for layout literals, visible keyword references, or named-owner terminals: a keyword kind stores as its id everywhere, and the two ambiguities that escape used to dodge — an identifier spelled like a soft keyword (`type`), and whitespace-only layout tokens beside nodes — are answered by the coercion table (a string matching a fixed-text arm IS that arm) and measured by `validate:native`, not by a second encoding.

#### body

```text
// Prefer this reference SITE's own stamped id/name over the
// shared node's `resolvedKind`/`resolvedKindId` — the latter is
// derived once from the rule's own catalog-text/name lookup and
// has no way to know this occurrence is an alias (e.g. rust's
// `_pointer_type_immutable`, aliased to visible `pointer_type_immutable`
// at link time — its correct wire id lives on `value.parseKind`/
// `value.parseKindId`, stamped per-occurrence, not on the
// canonical AssembledKeyword instance shared across all sites).
```

### `packages/codegen/src/compiler/model/field-storage.ts::keywordRefWireIdentity`

```text
/**
 * The wire identity a keyword/token REFERENCE surfaces under in a real
 * parse. An ALIASED occurrence surfaces as its alias target — the
 * per-occurrence `parseKind`/`parseKindId` stamps (e.g. rust's
 * `_pointer_type_immutable` aliased to visible `pointer_type_immutable`). An
 * UNALIASED reference to a HIDDEN keyword/token rule surfaces as the rule's
 * CONTENT — hidden rules are inlined, so the parse yields the anon token,
 * whose identity is the node's literal-chain stamp (`resolvedKind`/
 * `resolvedKindId`, anon-wins): stamping the rule's own id there compares a
 * kind no parse can produce (typescript `_kw_static` id vs the anon
 * `'static'` token the tree actually holds). A visible unaliased rule
 * surfaces as itself. Single preference derivation — every enum/keyword
 * storage emitter consumes this instead of ordering the stamps locally.
 */
```

### `packages/codegen/src/compiler/model/field-storage.ts::EnumArm`

One arm of an enum: its kind and its name. The name is absent for a layout kind, which has no text of its own.

### `packages/codegen/src/compiler/model/field-storage.ts::EnumArms`

The arms of an enum.

The enum member texts among its `texts` are its `memberTexts`, kept apart from the texts of keyword arms.

### `packages/codegen/src/compiler/model/field-storage.ts::keywordPresenceStorage`

The storage of a keyword-presence field, when it has one.

### `packages/codegen/src/compiler/model/field-storage.ts::optionalChoiceTexts`

The keyword texts of an optional choice field: every value of the field must store text, and the result is the set of those texts. A field with a value that stores no text yields undefined.

### `packages/codegen/src/compiler/model/field-storage.ts::countLeastOf`

A count slot's least count: 1 when its keyword repeats at least once (`keywordPresenceIsNonEmptyRepeat`), else 0. The factories' `countStorage` call and the native slot attribute's `least` (`slotAttr`) both take it from here, so a build and the native decode of a snapshot refuse the same counts.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::NfaState`

One state of the pattern's Thompson-style automaton before it is made deterministic: its edges, each a character set and a target, and its empty moves.

### `packages/codegen/src/compiler/model/pattern-ambiguity.ts::backtracksExponentially`

Whether a backtracking matcher takes time exponential in the text for some text: some state of a Thompson automaton built from the parsed pattern can return to itself on one text by two different ways. It is a conservative policy on the pattern, not a claim about one run: a loop whose continuation accepts every remainder never reaches the exponential case but is flagged, and a finite count of an ambiguous body (`(?:a|aa){64}`) is not flagged, since its cost is a constant. The automaton gives every repetition its own start and end for the body, so a repetition inside a repetition stays two loops (the automaton `patternDfa` determinizes shares them, and cannot answer this). Each state lists the edges reachable through its empty moves once per way of reaching them; a loop's back edge is taken at most once from a state, and never to a loop head the walk already passed, which is the rule that an iteration matching nothing does not count, so `(?:a?)*` is one way and `(?:a*)*` is two. The check then searches the product of the automaton with itself for a loop through a pair of equal states that takes two different edges at some step. A loop that two ways of reading share only polynomially (`a*a*`) is not flagged. The pattern is read without one leading `^` and one trailing `$`. `undefined` when the pattern uses syntax the parser does not read, has a repetition count past 64 (braces in a class or a code point escape are not counts), or the machine, the walk through the empty moves or the product pass a fixed size: the answer is not known, and `usesUnboundedLoop` says whether that matters.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::PatternNode`

The parsed form of a pattern the automaton reads: a character set, a sequence, an alternation, or a repetition with its bounds. `patternDfa` builds its automaton from it, and `backtracksExponentially` builds its own.

### `packages/codegen/src/compiler/model/pattern-automaton.ts::parsePattern`

The parse of a pattern, or `undefined` when it uses syntax the parser does not read (an anchor, a lookaround, a backreference, a word boundary). Not cached.

### `packages/codegen/src/compiler/model/pattern-ambiguity.ts::usesUnboundedLoop`

Whether a pattern repeats anything without bound, read from the text alone, so it answers for a pattern the automaton cannot read.

### `packages/codegen/src/compiler/model/node-map.ts::armOf`

The arm facts of a value built from an arm, worked out once from the arm's bag where the model hydrates the value: its label (named by the arm or, for a literal arm, by its token), the label's owner read through the collapse renames, where the label came from (`definedBy`, `override` unless enrich stamped it), and the default and flattened flags. An arm with no bag has none.

### `packages/codegen/src/compiler/model/variant-children.ts::VariantChildrenSource`

What the variant-children derivation reads from a grammar: its link-time rules and the split and collapse provenance.

### `packages/codegen/src/compiler/model/variant-children.ts::collapseRenamesOf`

The collapse renames of a grammar, keyed by the owner as written.

### `packages/codegen/src/compiler/model/variant-children.ts::variantChildrenOfGrammar`

The variant children of every parent in a grammar, with owners read through its collapse and split provenance. Assembly and the variant probe both call it.

### `packages/codegen/src/compiler/model/node-map.ts::OwnerRenamesCtx`

The collapse renames, keyed by the kind each rename produced, that `registerOwnerRenames` records.

### `packages/codegen/src/compiler/model/node-map.ts::registerOwnerRenames`

Records the collapse renames for the rules a grammar assembles from, so each value's arm source can map its owner.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::variantOwner`

The kind whose variants this supertype lists: itself, or the rule it copies.

### `packages/codegen/src/compiler/model/node-map.ts::ArmFacts`

The facts an arm's bag gives its value: `variant`, `variantOf`, `definedBy`, `default` and `flattened`. `NodeRef` and `SubtypeRef` carry them as their own fields.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::variantSubtypes`

The supertype's subtype refs when they are the variants of its owner: at least two, each labelled and owned by `variantOwner`; `undefined` otherwise.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::defaultVariantSubtype`

The variant subtype its author flagged `default`, or `undefined`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledSupertype::optionDefaultSubtype`

The variant subtype named by `optionDefaultArm`, or `undefined`.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::tokenForm`

Whether the node's rule is a token form of another node, stamped from its bag when the node is built.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledAlias::tokenForm`

Whether the alias's rule is a token form, stamped from its bag when the alias is built.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPolymorph::defaultArms`

The arms of the polymorph their author flagged `default`, read once from their bags.

### `packages/codegen/src/compiler/model/node-map.ts::admittedIdsOf`

The ids the read admits a kind's node by: an envelope's display id (`aliasTypeId`); for any other kind, its own id (`ownId`, from its kind entry; a kind the parser issues no symbol for has none and admits nothing) and its display ids (`displayIdsOf`). The render module admits each struct by them (`admit`), and the kind flag table flags a kind holding its own text under every one of them (`ownTextIdsOf`), so the read and the flag go by one list.

### `packages/codegen/src/compiler/model/node-map.ts::isFoldedCopy`

Whether a node is a copy folded into its own source: stamped `foldedCopyOf`, as `compiler/alias-envelopes.ts::linkCopyFolds` stamps a copy shown under its source's name, or under the display a `merge` gives that source. Such a copy has no name of its own anywhere in the generated code: its narrowing is written inline at each position (`emitters/types.ts::foldMemberTypeText`), the structure table names it by what it holds (`emitters/factories.ts::narrowingNameOf`), and its kind row is left out of the kind names (`emitters/kind-discriminant.ts::isUncarriedCopyEntry`).

### `packages/codegen/src/compiler/model/node-map.ts::storageKindOfValue`

The kind a slot value is stored as. A node reference holding a fold is stored as the kind under the fold it holds (`storedFoldKindOf`, which needs the caller's context, a `NodesCtx`, while the reference is not resolved yet), a copy that folds whole included, since its own rule is what the parser runs there; any other node reference as its storage kind (`storageKindOfRef`). A terminal is stored as the kind it resolved to, else its value. Only a terminal can give `undefined`, so a node reference always has a storage kind.


### `packages/codegen/src/compiler/model/delimited.ts::RenderTable`

The render rule of every kind, keyed by kind name: the node map's normalized rule table. A pass that needs another kind's rule reads it here rather than from that kind's node.

### `packages/codegen/src/compiler/model/delimited.ts::ModelTrees`

The nodes and their `RenderTable` together, which the delimiter, delimited-content and full-form passes take. They run during assembly, before the node map exists.

### `packages/codegen/src/compiler/model/node-map.ts::taggedLiteralsOf`

The literals a compound's render rule places directly under each field, keyed by field name: a `STRING` reached through `CHOICE`/`SEQ` inside `field(name, …)`, each with its text and its stamped kind id (the aliased id when the site aliases it). Tree-sitter tags such a token with the field (the `;` in typescript's `for_statement.condition`), so the reader puts it in the field's storage beside the field's real content. The token is punctuation the render template already emits, so `slotDropKindIds` adds these literals' kind ids to the slot's drop set, and the generated reader leaves them out of the field's storage, for singular slots as well as `many` ones. Lexed-interior compounds are skipped: their interior is one token, not fields.

### `packages/codegen/src/compiler/model/node-map.ts::TaggedLiteral`

A literal carrying a tag that names its kind.

### `packages/codegen/src/compiler/model/node-map.ts::InteriorMember`

One member of a lexed kind's template as its interior needs it: a literal, a nested sequence, a field with the shape that fills it, or a member that is none of these, kept by type so the refusal can name it.

### `packages/codegen/src/compiler/model/node-map.ts::InteriorTree`

The members of a lexed kind's template, or the root's type when the root is not a sequence.

### `packages/codegen/src/compiler/model/node-map.ts::interiorMembersOf`

Records each member of a sequence as an `InteriorMember`. A nested sequence is an optional group: the token-interior pass splices every nested sequence that names a part or holds no pattern and composes the rest into slots (`compiler/token-interior.ts::flattenSeqs`), so one that survives is the arm of an optional group.

### `packages/codegen/src/compiler/model/node-map.ts::interiorTreeOf`

The `InteriorTree` of a render rule.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledLexedPattern::interiorTree`

The kind's template as `InteriorMember`s, recorded when the node is built. It holds names and texts and no rule; the emitter joins it to the slots.

### `packages/codegen/src/compiler/model/node-map.ts::TemplateToken`

One string or terminal symbol of a compound's template, with its grammar id when link stamped one. `within` names the fields it sits under, so a reader that gives a slot those fields can leave the token out. `optional` marks a token the template writes only beside something that may be left out, as the `.` of python's `dotted_name`.

### `packages/codegen/src/compiler/model/node-map.ts::collectTemplateTokens`

Walks a render rule's members and content, collecting its `TemplateToken`s under the fields met on the way.

### `packages/codegen/src/compiler/model/node-map.ts::templateTokensOf`

The `TemplateToken`s of a render rule, in the order it writes them.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::templateTokens`

Every string and terminal symbol the compound's template writes, recorded when the node is built. Which of them are fixed tokens depends on the slots a record prints, so `emitters/node-projection.ts::layoutTokens` decides that.

### `packages/codegen/src/compiler/model/node-map.ts::SeparatorCandidate`

One arm of a per-instance separator: a literal's text, or a token kind's name and grammar id.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::separatorCandidates`

The arms of a per-instance separator, recorded when the list is built; empty when the separator is one literal. Every reader of the arms reads this, so none walks the separator's rule or meets a non-token arm.

### `packages/codegen/src/compiler/model/node-map.ts::InnerGapCtx`

The context of `innerGaps`: the tight seams, and the node map's rule table, where the compound's own template is read.

### `packages/codegen/src/compiler/model/node-map.ts::keywordConstructibleTextOf`

The leading literal of a template whose slots are all optional, which is the text a bare keyword construction writes; `undefined` for any other template.

### `packages/codegen/src/compiler/model/node-map.ts::ConfigFacts`

What `stampConfigFacts` records on a compound: its `configSlots`, its `soleSlot` and whether it is `parameterless`.

### `packages/codegen/src/compiler/model/node-map.ts::stampConfigFacts`

Records `configSlots`, `soleSlot` and `parameterless` on every compound. It runs after slot references are resolved, since a slot holding fixed text and a slot that fills itself both read as neither while unresolved, and after options and delimiter facets are stamped. A node met again while its own `parameterless` is computing reads as not parameterless.

### `packages/codegen/src/compiler/model/node-map.ts::ParameterlessCtx`

The compounds whose `parameterless` is being computed, so a cycle ends.

### `packages/codegen/src/compiler/model/node-map.ts::parameterlessOf`

Whether a kind is built with no argument: for a compound, it has a factory and every slot fills itself.

### `packages/codegen/src/compiler/model/node-map.ts::configSlotsOf`

The slots a factory takes as input: a delimiter token's input slots, otherwise the slots no registered option fills. When that leaves none, it is every slot, unless each slot holds only fixed text.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::stamps`

The compound's `ConfigFacts`, absent until `stampConfigFacts` runs. Reading one before then throws, naming the kind and the fact.

### `packages/codegen/src/compiler/model/shared.ts::classifyFactoryEmission`

Whether a kind gets a top-level factory, and the skip reason when it does not. A copy that gets no generated name (`isNamelessCopy`) is skipped as `skip-nameless-copy`, before the parser-symbol check. A presence marker (`isHiddenPresenceMarker`) is skipped as a hidden keyword literal; `buildFactoryMapEntries` skips the same kinds, and both read that one model predicate.

Hidden punctuation with an explicitly assigned builder, including layout arms
stamped by assemble, passes the surface gate. Ordinary punctuation without a
builder remains omitted. IR and factory emission therefore honor the same
model-level builder decision.

### `packages/codegen/src/compiler/model/kind-discriminant.ts::kindIdMemberName`

```text
/**
 * Map a kind name to its `TSKindId.X` member name. Prefers the
 * AssembledNode's `typeName` when available (so `_function_item`
 * becomes `FunctionItem`), falls back to PascalCase of the raw kind.
 *
 * For catalog kinds NOT in `nodeMap.nodes` (children-only named kinds
 * like `empty_statement`, anonymous tokens like `PLUS`), the PascalCase
 * fallback applied to the catalog `parserName` produces a valid TS
 * identifier — `EmptyStatement`, `PLUS` (already-uppercase
 * passes-through). This is exactly what we want.
 */
```

The rule is one fact, whether the model has a node for the kind: a kind
with a node names its member by the node's `typeName`, so `TSKindId.X` and
type `X` agree; a nodeless row keeps its grammar spelling, leading
underscore included (`_ImportListRepeat1`). Nothing reads the row's `anon`
flag, so a literal rule gains the underscore-free name exactly when
assemble mints a node for it.

#### body

```text
/* toPascal strips leading underscores (`_literal` → `Literal`). For
	   hidden kinds this creates member-name collisions with visible kinds
	   that have the same base name (`literal` → `Literal`). Preserve the
	   leading underscore so hidden kinds get a distinct member: `_literal` →
	   `_Literal`, `_primitive_type` → `_PrimitiveType`. */
```

### `packages/codegen/src/compiler/model/kind-discriminant.ts::collectKindEntries`

The `TSKindId` rows of the id tables' kind catalog: every catalog row with an id, in catalog order, sorted by id at the end. It is the one derivation every emitter and the `ir` surface read their kind entries through, given the tables they are handed; no emitter takes the entries in as a separate input.

A row's member is named from its model kind (`modelKindOfEntry`, so a renamed row and an alias row take their tree name). The rows are collected first, because a row's model kind depends on the whole list. Two kinds that name one member are a codegen error. A row no node carries (`isUncarriedCopyEntry`) and a copy `node-map.ts::isNamelessCopy` names are marked `nameless`.

#### body

```text
A row's member is named from its model kind (`modelKindOfEntry`, so a renamed row and an alias row take their tree name). The rows are collected first, because a row's model kind depends on the whole list. Two kinds that name one member are a codegen error.
```

### `packages/codegen/src/compiler/model/kind-discriminant.ts::findKindEntry`

```text
/**
 * Find the catalog entry for a given kind name, matching on either
 * `entry.kind` (the catalog key, e.g. `_expression_statement_tuple`) or
 * `entry.symbolName` (the symbol name, e.g. `expression_statement_tuple`).
 *
 * Some grammar kinds appear in node-types.json under their symbol name
 * (no leading underscore) while the parser.c symbol has a hidden prefix
 * (`sym__expression_statement_tuple` → catalog key `_expression_statement_tuple`,
 * symbol name `expression_statement_tuple`). Anonymous tokens are similar:
 * catalog key `rparen`, symbol name `)`. Both spellings must resolve to the
 * same catalog entry so emission-point guards can match the nodeMap kind name.
 *
 * @param kindEntries - The catalog entries from `collectKindEntries`.
 * @param kind - The nodeMap kind name to look up.
 * @returns The matching entry, or `undefined` if the kind has no parser symbol.
 */
```

#### body

```text
/* Delegates to the shared kind-name chain — see KindEntryLike in
	   compiler/generated-metadata.ts for the full step documentation,
	   including why step 3 is anon-scoped: the `_as_pattern` shadowing bug.
	   A step 4 (named-symbolName fallback for hidden compound tokens like
	   `_is_not` ← `"is not"`) is reachable only when steps 1-3 all miss. */
```

### `packages/codegen/src/compiler/model/kind-discriminant.ts::aliasIdsOf`

The second id of each kind a parse may report under another id than its own (`parseId`). An id that is some kind's own is left out.

### `packages/codegen/src/compiler/model/kind-discriminant.ts::kindNamesById`

Every kind id with the model's name for it, the second ids included.

### `packages/codegen/src/compiler/model/kind-discriminant.ts::hasCatalogEntry`

```text
/**
 * Return true when a kind has a parser symbol in the catalog — matches on
 * the catalog key (`entry.kind`) only, NOT on `entry.symbolName`.
 *
 * Using `entry.kind` only prevents phantom kinds (TSGrammar-only inlined
 * rules) from being treated as real kinds via a coincidental symbolName
 * match. Node alternative lists must only include kinds that have a
 * parser symbol so `kindIdFromName` is always safe to call at runtime.
 *
 * @param kindEntries - The catalog entries from `collectKindEntries`.
 * @param kind - The nodeMap kind name to check.
 */
```

### `packages/codegen/src/compiler/model/shared.ts::isSlotBearingCompound`

```text
/**
 * `node instanceof AbstractAssembledCompound` — true for `AssembledBranch`,
 * `AssembledEnvelope`, `AssembledPolymorph`, AND `AssembledList` alike,
 * since all four extend that base directly and genuinely share its
 * `.slots` surface (not a widened special case: `AssembledList`
 * is a real subclass, not a byte-identity workaround pretending to be one).
 * `AssembledSupertype` is NOT included — despite also being
 * `modelType: 'polymorph'`, it has no slots of its own and does not extend
 * `AbstractAssembledCompound`. Centralizes the check so the several call
 * sites that need "does this node have a generic slot surface" stay in
 * sync on one predicate rather than each re-deriving it from `modelType`.
 */
```

### `packages/codegen/src/compiler/model/shared.ts::slotLiteralValues`

```text
/**
 * Extract the terminal literal values from a slot's `values` array.
 */
```

### `packages/codegen/src/compiler/model/shared.ts::resolveSingleFieldFactorySlot`

```text
/** The slot a kind's factory takes as its one positional value: the
 *  compound's structural sole slot (`AbstractAssembledCompound.soleSlot`)
 *  when it is singular; never for a hidden, non-user-facing kind, and
 *  never for a keyword-presence slot (a boolean or count marker), which
 *  is a flag in the config object (`{ lazy: true }`), not a value. The
 *  class is the surface — no derived "user slot" filtering. */
```

### `packages/codegen/src/compiler/model/shared.ts::soleSlotOf`

The one slot of a compound, or `undefined` when it has none, several, or is no compound.

### `packages/codegen/src/compiler/model/shared.ts::classifyFactoryShape`

```text
/**
 * The factory surface, read from the model's class. A kind with no content
 * to supply (`suppliesNoContent`) takes its shape from what it stores: a
 * fixed-text leaf with a builder is `constant` (its build entry is its kind
 * id, not a call), and a compound with no slots is `nullary` (a call that
 * takes nothing and builds the node). Other leaves are `text`, a
 * list is `elements`, a compound with a sole repeated slot is `spread`,
 * with a sole singular slot `direct` (or `forwarded` when that slot names
 * one kind with its own factory), anything else — two-plus slots, a hidden
 * non-user-facing kind — is `config`. A hoisted form is
 * `direct`/`forwarded`/`config`/`nullary` by the same test.
 */
```

Hoisting does not enter the shape: a hoisted compound with a multiple sole
slot is `spread` like any other (rust's token trees, typescript's string
forms, python's `_except_clause_list` and `_match_block_block`). The seat the
overlay derives from that shape is the kind's own builder passed through
the parent's.

"Repeated" means the slot stores a list (`isListStorage`): a sole slot whose encoding collapses the repeat into one value, as a count does (python's `import_prefix`, C#'s `type_argument_list_unbound`), builds from a config.

Registered slots do not enter the shape either: a sole repeated slot is
`spread` whether or not the node has registered slots. Since a rest
parameter must come last, those slots' options argument leads the children
(`leadingOptionsOf`), as a list's options do, so there is one rule for where
options go: after a direct value or a config, before spread items.

### `packages/codegen/src/compiler/model/shared.ts::ConfigFactoryShape`

The shapes a builder of config slots can have: `spread`, `config`, `forwarded` or `direct`, each as `classifyFactoryShape` defines it.

### `packages/codegen/src/compiler/model/shared.ts::configFactoryShape`

The shape of a builder that takes the given config slots of a kind. `classifyFactoryShape` asks it with all of a compound's config slots and `formArgumentsOf` with the ones a form leaves, so a kind and a form that leave the same slot are called the same way.

### `packages/codegen/src/compiler/model/kind-discriminant.ts::KindEnumEntry::member`

The kind's generated enum member name, as `kindIdMemberName` derives it: the node map's `typeName` when set, else the kind's type name with its leading underscores kept as a prefix. Discriminant expressions name it as `TSKindId.<member>`.

### `packages/codegen/src/compiler/model/shared.ts::isTextLeaf`

```text
/** The three model types whose factory is a text leaf (`factory.leaf`): a
 *  fixed-text keyword, a free-text pattern, a literal-union enum. Together
 *  with `isSlotBearingCompound` this is every kind that has a factory of its
 *  own — a supertype does not. */
```

### `packages/codegen/src/compiler/model/shared.ts::resolveDirectFactorySlot`

```text
/** Same as `resolveSingleFieldFactorySlot`: with the class read from the
 *  model a sole slot is by definition the only slot. Kept as the name the
 *  factory/from/ir emitters ask by. */
```

### `packages/codegen/src/compiler/model/shared.ts::forwardedTargetKind`

```text
/** The kind a direct factory forwards to: the sole singular slot names
 *  exactly one kind (no literal values, no optional delimiter on any slot)
 *  that has a factory of its own. `null` for a refine-form kind. */
```

#### body

```text
An envelope's content can reference an AssembledEnum kind; its rawFactoryName
builds a scalar kind-enum value, not a node, so it is never a forwarding
target — the kind-enum value path (kindEnumTextIdPairs) builds that slot.

An AssembledAlias never forwards: its input surface is its single content
value (`direct`), so a parent can take the content bare and the envelope's
own builder wraps it.
```

### `packages/codegen/src/compiler/model/shared.ts::classifyFromEmission`

The single gate for the coerce surface: which kinds get a `coerceTo*` and, through it, a bundle entry, an `ir` key, and coerce flavors on overlay wires. The from-surface is a strict subset of the factory-surface — a coercer wraps a raw builder, so `classifyFactoryEmission !== 'emit'` is `skip-no-raw-factory` (this is what keeps a name-only `rawFactoryName` getter from minting references to builders that were never emitted). A hidden kind passes only when `userFacing` (the stamped model attribute — alias-faced, variant-adopted, or slot-reachable), which is how aliased-hidden kinds join the surface under their visible identity. Hoisted forms are NOT withheld: a form is an arm a caller can name, so it gets its own coercer, its `_fromMap` row and the `coerce` half of its overlay wire; `bundleEntries` is what keeps it off the top-level bundle. Every consumer (from.ts dispatch, `bundleEntries`, the overlay's `coerceEmitted`, the test emitter through the wire SSOT) reads this one classification; none re-derives it.

### `packages/codegen/src/compiler/model/shared.ts::ownTextLeaf`

The facts of a lexed kind that is nothing but its own text between two fixed affixes, or `undefined` for any other kind: the content slot, the opening and closing text, and the template-literal type of the text spelled in full (`\`<open>${string}<close>\``). The kind qualifies when it has a lexed content slot, that slot is its only slot, and it has a full form. A kind whose affix is a spelled slot or a choice of texts has no single spelled type and is a compile-time error here, so the classification cannot drift from what the builder can type.

Such a kind is a leaf. Its builder takes text only and has one surface. It never reads the text to decide whether the affixes are present: detection lives only on a coercion surface, and a leaf has none. The caller says which it gave, with the `affix` argument. A slot that holds the kind keeps its coercer, which still detects either form (`spelledInterior`); a kind with a second slot, and a polymorph parent, keep their coercing entry and its detection.

### `packages/codegen/src/compiler/model/shared.ts::isListStorage`

Whether a slot stores a list: a repeated slot whose encoding doesn't collapse the repeat into one value, as `boolean` and `count` do.

### `packages/codegen/src/compiler/model/shared.ts::lexedContentSlot`

```text
The sole required text slot of a lexed kind, or undefined. A lone value stands for it where `bareTextSlot` says so.
```

### `packages/codegen/src/compiler/model/shared.ts::FactoryDispatchContext`

The context a factory dispatch runs in.

### `packages/codegen/src/compiler/model/shared.ts::FromDispatchContext`

The context a from-dispatch runs in.

### `packages/codegen/src/compiler/model/shared.ts::bareTextSlot`

The slot of a lexed kind that a lone text fills: its content (`lexedContentSlot`), when every other part it needs has a declared preference. Python's long integer takes `'5'` and writes its preferred `L`. Java's suffixed float has none, since `f` and `d` are different types, so it takes its config only.

### `packages/codegen/src/compiler/model/shared.ts::OwnTextLeaf`

A node's own text leaf: the text it carries as its own content.

### `packages/codegen/src/compiler/model/shared.ts::ParserSymbolDispatchContext`

The context for dispatching on a parser symbol.

### `packages/codegen/src/compiler/model/kind-discriminant.ts::KindEnumEntry`

One entry of the kind discriminant enum. `member` names it in `TSKindId` and in the Rust kind constants. `nameless` is set on a copy that gets no generated TypeScript name: a row no node carries (`isUncarriedCopyEntry`), or a copy `node-map.ts::isNamelessCopy` names. Such an entry has no `TSKindId` member, and `kindIdRef` spells its id as a bare number; the Rust constants still take `member`.

### `packages/codegen/src/compiler/model/kind-discriminant.ts::isHiddenCopyEntry`

Whether a kind row names a copy no node carries: a row stamped `copyOf` (`dsl/symbol-table.ts::stampCopies`) that the parser marks `hidden`. That is a supertype copy, a copy of a hidden rule that tree-sitter keeps transparent, or a repeat helper of either. No parse carries its id, so it is one of the rows `isUncarriedCopyEntry` names: its entry is `nameless`, and the lookup rows leave it out. A copy shown under its source's name or another visible name is not hidden: unless it folds into its source, nodes carry its id, and it keeps its lookup rows, a nameless one under its bare id.

### `packages/codegen/src/compiler/model/kind-discriminant.ts::isUncarriedCopyEntry`

Whether a kind row names a copy no node carries: a hidden copy (`isHiddenCopyEntry`), or a copy folded into its source (`compiler/model/node-map.ts::isFoldedCopy`), whose id the read decides as the source's. Its entry is `nameless` (`collectKindEntries`), and `KIND_NAMES`, `KIND_DISPLAY_NAMES` and `kindIdFromName` leave the row out.

### `packages/codegen/src/compiler/model/ir-surface.ts::isFlatLeafOrKeyword`

```text
/** Does this keyword / pattern kind get a flat `ir.<irKey>` entry —
 *  no copy that gets no generated name (`node-map.ts::isNamelessCopy`),
 *  user-facing (the assemble-time fact: visible, or hidden but an alias
 *  source or a variant child; semmetree's own layout kinds are not), not
 *  inlined, with a factory, a legal identifier key and a catalog id?
 *  A hidden pattern whose key keeps its underscore because the bare name
 *  is taken (python's `_string_content` beside `string_content`) still
 *  gets its entry: a strict slot takes only built leaves, so every leaf
 *  a slot stores needs a builder on `ir`. A hidden keyword gets no entry: its value is its kind
 *  id, so a slot takes `TSKindId.<Kind>` and there is nothing to build;
 *  an enum of literals gets none for the same reason, per member. One
 *  predicate for ir's flat-key set, its two emission loops, and the flat
 *  leaf keys `flattenedVariantParents` checks its parent keys against. */
```

### `packages/codegen/src/compiler/model/ir-surface.ts::hasOneSurface`

```text
A kind with one builder and no strict/coerce pair: a pattern leaf, whose builder takes its text, a
lexed kind whose one slot is its own text (`ownTextLeaf`), whose builder takes that text, or a
kind stored as its id (a keyword or fixed-text token), whose entry is the constant. Every place such a
kind is exposed uses the same raw entry — at the top of `ir`, in a supertype group, and under a parent
as a variant route — so the kind has one entry form wherever it is reached.
```

### `packages/codegen/src/compiler/model/ir-surface.ts::hasFlatEntry`

```text
Does this leaf or keyword get its own flat `ir.<irKey>` entry: `isFlatLeafOrKeyword`, and not a
token form. The predicate of ir's two flat emission loops.
```

### `packages/codegen/src/compiler/model/ir-surface.ts::containersOf`

Every node's containing referrers: each slot-bearing compound against the storage kind of each node-ref slot value. A supertype's edge to its member is classification, not containment, so it is not counted.

### `packages/codegen/src/compiler/model/ir-surface.ts::addReferrer`

Records `parent` as a referrer of `child` in a referrer map.

### `packages/codegen/src/compiler/model/ir-surface.ts::isSoleContainer`

Whether `parent` is the one containing referrer of `child`.

### `packages/codegen/src/compiler/model/ir-surface.ts::deriveFlattenedVariantParents`

The supertypes that stand in for a flattened polymorph parent, each with its variant routes, so `ir.<parent>.<variant>` survives the parent losing its own node. A supertype qualifies when the grammar declares it (an undeclared hidden choice gets no ir namespace; see `ir.ts::module`), it has at least two subtypes, every subtype ref carries the `variant` / `variantOf` arm facts naming this supertype, and its ir key is a valid identifier not already taken. Each subtype must resolve to a kind with a raw factory, to another qualifying flattened parent (a nested parent routes to that parent's own route object, `ir.exportStatement.declaration.from`), or — when it has no factory at all — to a kind-id-stored leaf (a keyword/punctuation kind, not an enum), which gets `leaf: true` instead of a `child`-factory route. A subtype that resolves to none of these (and isn't a pending flattened parent) disqualifies the whole parent. Parents are accepted in rounds until nothing changes, so a nested parent is always listed, and emitted, before the parent that routes to it. The route name is the stamped `variant`, never a suffix recovered from the subtype's name. A route also carries `default` when the arm was declared with `arm.default` — at most one per parent, checked here (a second throws). A nested parent's default only propagates when the nested parent itself resolved a default; an undeclared default at any hop in the chain simply leaves the outer parent with none.

Every route is the child's declared route (`ownerRoutesOf`): the subtype's stamped `variantOf` names this parent, the same fact that admits the parent.


A parent key that is also a flat leaf's key throws, whether or not the
leaf is one of the parent's arms: `ir.<key>` names one thing, and a
parent's key never stands for one of its arms.

### `packages/codegen/src/compiler/model/ir-surface.ts::flatLeafKindByKey`

Each flat leaf's ir key mapped to its kind, by `isFlatLeafOrKeyword`.

### `packages/codegen/src/compiler/model/ir-surface.ts::FlattenedVariantRoute`

One variant route of a flattened parent: its name, the child kind, whether it
is `arm.default`, whether it is `leaf` (the child has
no factory of its own; `emitPolymorphsOverlay` spells the route as the
child's kind-id expression instead of a factory reference), whether it is
`unbuildable` (the child's text holds a NUL byte, so the builders skip the
route and the guards keep it), and — when the child is itself a flattened
parent — that parent's route key.

### `packages/codegen/src/compiler/model/ir-surface.ts::isHoistedCompound`

A non-list compound the model seats on its parent. Decides two things in
this emitter: the kind gets a private wiring key (`collectPolymorphWires`)
and its wiring const is not exported (`emitPolymorphsOverlay`). A list is
excluded whatever its annotation says — a group-lifted list carries
`hoisted` but is bundled and bound on `ir` like any list, so its wiring
const must be the export `ir` reaches (its elements seat lives there).

### `packages/codegen/src/compiler/model/sub-factories.ts::ValueArm`

A sub-factory arm that seats a value directly into the parent's choice slot instead of composing a child factory. Two shapes reach it: a literal branch of the slot (`op: choice('and', 'or')` yields one per string), and a reference to a factoryless value kind, an `AssembledKeyword` or `AssembledPunctuation` whose whole body is a fixed literal, which owns a kind identity but has no factory to call. The arm carries the value's stamped `storage`: its text and, for a value that resolved to a kind, that kind and its id. What the emitter seats is read from the stamp by `valueStorageExpr`; the arm never re-derives it. `variantOf` is the owner the labelled value names, as on `NodeArm`, so a value arm is a form of its host exactly when it names the host.

### `packages/codegen/src/compiler/model/sub-factories.ts::NodeArm`

A sub-factory arm backed by a child kind reachable through one of the
parent's own non-multiple slots. `child` is always the *direct* child under
that slot, even for a nested entry reached through the child's own arms;
`path` is empty for a direct arm and otherwise holds exactly one name — the
child's own sub-factory entry the arm forwards to (`nestedArmsOf`), itself
nested when the arm reaches more than one hop down.
`leaf` is the deepest kind the entry ultimately builds (undefined when
`child` is the leaf); outer levels name their nested entries from it, so
`visibility_modifier` calls the in-path form `path` even though the arm's
direct child is the `public` form.
`variantOf` is the owner the labelled slot value names (a direct arm only), the stamp `hostRoutesOf` reads to tell a form of the host from an arm a container only carries.

### `packages/codegen/src/compiler/model/sub-factories.ts::SubFactory`

One named narrowing of a parent's factory: `residual` is every parent field
except the chosen `slot` — the slot whose labelled value (`armValuesOf`)
the arm narrows, kept on every entry (direct and nested alike) so a caller
can tell which field the sub-factory narrows without re-deriving it. `depth`
is `DIRECT` (0) for a value arm or a direct kind arm straight off a slot's
labelled value, and one more than the inner entry's depth for an arm
reached through a direct arm's child (`nestedArmsOf`); a name clash is checked only among `DIRECT`
arms (`settle`), since a nested arm's `<host>$<inner>` name is already
namespaced under the host it nests within. `merges` is whether the arm's
wrapper merges its child's config keys into the parent's config: stamped
once by `settle` (`sharedKeysOf`), read by `armConfigKeys`, the polymorphs
overlay's wrapper shape, the test emitter's call spelling and `seatOf`, so
the keys a caller may pass, the wrapper that partitions them and the
validator's spelling cannot disagree.

### `packages/codegen/src/compiler/model/sub-factories.ts::SubFactoryDiagnostic`

```text
/** What the derivation could not settle silently. `ambiguous` is recorded
 *  instead of an entry: two or more DIRECT arms of one parent land on the
 *  same name — a name clash among NESTED arms cannot happen, since a
 *  nested arm's name is namespaced under the host arm it nests within.
 *  `shared-key` is recorded beside an entry that is kept: a config-shaped
 *  arm whose merged keys (`keys`) are also slots of the parent, so its
 *  wrapper takes the child's config whole under the slot key instead of
 *  merging — the regen log names every such arm. `claimants` lists what
 *  the diagnostic is about — `'<literal>'` for a value arm, `<kind>` for a
 *  direct node arm, `<child>.<path>` for a nested one. */
```

### `packages/codegen/src/compiler/model/sub-factories.ts::SubFactorySet`

```text
/** The complete result of deriving sub-factories for one node: the
 *  survivors in `entries`, everything dropped (and why) in `diagnostics`. */
```

### `packages/codegen/src/compiler/model/sub-factories.ts::derive`

The per-kind derivation behind `subFactoriesOf`. Walks every one of the
parent's non-multiple slots — not one chosen slot — and, within each,
every labelled value (`armValuesOf`, the values carrying a stamped
`variant`): the arm follows the slot's stored representation. A value
the slot stores as text or a kind id (`textStorageOf`) becomes a value
arm that seats that id, whether or not its kind has a factory of its
own; otherwise a node-backed value whose child has its own emitted
factory becomes a direct `DIRECT` node arm, and anything else is
skipped. Choosing by factory presence instead would flip an arm's
signature whenever a kind gains a factory while its slot still stores
an id. Each direct node arm then
contributes every arm of its child's own set, nested ones included
(`nestedArmsOf`), and `settle` resolves the collected direct and nested
arms into the final wire set. A node with no labelled value in any slot
derives nothing: a sub-factory arm exists exactly where a variant label
sits at the end of wire, nowhere else.

### `packages/codegen/src/compiler/model/sub-factories.ts::isCallableArm`

Whether a mounted child can be a node arm. A supertype qualifies when it is variant-bearing (`variantSubtypes`): its callable is its flattened-parent const, reached through `keyByKind`, the same way a nested polymorph is. Any other child needs its own raw factory, emitted, on a slot-bearing compound or a text leaf.

### `packages/codegen/src/compiler/model/sub-factories.ts::armValuesOf`

The values `derive` walks for one slot. A flag slot (`storageInfo` of kind
`boolean`) has none: a flag is a modifier of the node, not a form of it, even
where it is one of several words a choice names (rust's `safe` and `unsafe`
before a `static`). In any other slot a value mounts one of two ways: a
labelled value (`isLabelled`) mounts unless it is a node-backed member of the
supertype its label names (`isInlinedMember` — an inlined supertype member
is that supertype's own arm, not a second arm of the slot holding the
reference to it) or fails `seatsInlinedLabel` (a label minted by an inline
rule only seats through an unnamed slot; a fielded slot already addresses
inline content by its field name); an UNlabelled value mounts only when its
child is a supertype (`AssembledSupertype.variantSubtypes`) and the slot is
unnamed — a named slot with no label of its own names nothing to walk. A
mounted value whose child is a supertype expands into that supertype's own
labelled subtypes, each carrying the slot value's multiplicity, in place of
the original value — so a flattened parent's variants surface as ordinary
arms of whatever slot holds it; a mounted labelled value with no such child
is pushed as itself.

### `packages/codegen/src/compiler/model/sub-factories.ts::kindOfValue`

The kind a value resolves to for identity comparisons: a node ref's
storage kind, or a terminal's `resolvedKind`.

### `packages/codegen/src/compiler/model/sub-factories.ts::isInlinedMember`

Whether a labelled node-backed value is one of the very supertype's own
subtypes that its label names (`owner = nodeMap.nodes.get(value.variantOf)`,
matched by `kindOfValue` against `owner.subtypes`). `armValuesOf` skips such
a value: it is the supertype's own arm, surfaced when the supertype itself
is walked, not a second arm of the parent slot holding the reference to it.
A terminal value is never one: a fixed token has no builder of its own, so
its value arm is the only route that seats it at the slot.

### `packages/codegen/src/compiler/model/sub-factories.ts::seatsInlinedLabel`

Whether a labelled value minted by an inline rule (no model node for its
`variantOf` owner) still seats at this slot: only when the slot is unnamed
(`isUnnamed`) — a fielded slot already addresses inline content by its
field name, so the label adds nothing there. A labelled value whose owner
DOES have a node (a real, named rule) always seats, since there the label
means an actual arm that rule declares.

### `packages/codegen/src/compiler/model/sub-factories.ts::NESTED`

The depth increment for an arm nested one level under its host: a nested
arm's own `depth` is its inner entry's `depth` plus `NESTED` (`nestedArmsOf`'s
`depth: inner.depth + NESTED`), so a doubly-nested arm accumulates two.
Paired with `DIRECT` (0), the depth a directly-reached arm carries.

### `packages/codegen/src/compiler/model/sub-factories.ts::nestedArmsOf`

The arms a direct node arm's child contributes under it (`innerArmsOf`), renamed `<host>$<inner>` and nested under the host's own `slot`/`residual`, with `path` naming the child's entry and `depth` one more than the inner entry's. A compound child's nested entries carry its own children's arms, so nesting reaches every depth with no cap. The only stop is the kind-keyed cycle guard: a child already on the derivation path contributes nothing, which cuts a kind arming itself (`ambient_declaration`, `parenthesized_list_splat`). `leaf` is the deepest kind the entry builds (`leafOf`). `settle` keeps a host's nested arms only when the host itself made it into the parent's final entries.

### `packages/codegen/src/compiler/model/sub-factories.ts::innerArmsOf`

The inner arms of a node arm's child: a compound's own sub-factory set (`subFactoriesInternal`), direct and nested alike, or a variant-bearing supertype's variants (`variantArmsOf`), each with that variant's kind as its leaf.

### `packages/codegen/src/compiler/model/sub-factories.ts::variantArmsOf`

A variant-bearing supertype's arms as sub-factory names: each variant subtype with its variant name in lower camel case. The one source for those names in the overlay: the nested-arm derivation and the wire filter's presence check both read it.

### `packages/codegen/src/compiler/model/sub-factories.ts::leafOf`

The `leaf` a nested entry records for an inner entry: the inner arm's own
`leaf` when it is itself nested, its child when it is a direct node arm,
nothing for a value arm.

### `packages/codegen/src/compiler/model/sub-factories.ts::configTupleSeatsOf`

The tuple seats (`tupleSeatOf`) that a config builder fills: an array given at such a slot is handed to the seated kind's builder as its arguments. A builder that forwards to its one child has none.

### `packages/codegen/src/compiler/model/sub-factories.ts::configTupleKindAt`

The kind whose arguments a kind's config takes in place of a slot's node (`configTupleSeatsOf`), `undefined` where the slot has no such seat or no user can reach the kind's builder. It may be a wrapper around the slot's list: a setter then takes in an array what the wrapper's builder takes in one, as the config does.

### `packages/codegen/src/compiler/model/sub-factories.ts::tupleSeatOf`

The shape-4 seat. A singular slot whose one value is a hoisted kind whose OWN
factory surface takes rest parameters (`spread`, or a separated list's
`elements`, which also carries an options bag) has nothing to flatten and no
choice to name, so the slot takes the child's whole argument list as a tuple
and the parent builds it: `ir.structPattern.strict({ type, fields: [a, b] })`.
Only a config-shaped parent needs one. A parent that takes its sole slot
positionally already spreads the child's arguments into its own call, and its
bundle overloads already declare them.

### `packages/codegen/src/compiler/model/sub-factories.ts::prefixedKey`

The name a flattened group field takes on the parent when its own name collides with another of the parent's slots: the seat's name followed by the field's, capitalised (`binaryIn` + `left` = `binaryInLeft`). The config key and the node-surface member are both named by it, from the seat's config key and accessor respectively.

### `packages/codegen/src/compiler/model/sub-factories.ts::flattenSeatsOf`

The shape-2 seats: each non-multiple slot of the parent whose value set is
exactly one hoisted, config-shaped kind — excluding a labelled value
(`value.variant !== undefined`), since a labelled value already mounts as
an arm elsewhere (`ir.exceptClause.exception.named`, `…exception.list`);
splicing it too would flatten its one key onto the parent and leave the
arm with no spelling to reach it by. Such an (unlabelled) group is not an
arm — there is nothing to choose between — and has no name a caller would
type; its keys are flattened onto the parent's `strict` by the overlay
(`flattenShape`), present as a whole or absent as a whole: a group binds co-optional slots, all of them with the group or none, and a config gives either the group under its seat or its keys, never both. A parent may seat several such groups, and every one flattens. The seat lists its keys, each as the parent's config key (`key`) for a group field (`field`). A group field that collides with another slot of the parent, or with a field of another group the parent seats, is flattened under `prefixedKey` of its own seat's config key and the field (the group's `left` in seat `binaryIn` is `binaryInLeft`; two groups that both have `step` flatten it once per seat, each under its own seat's prefix), so no two keys meet; a prefixed key that still collides fails the emit, naming both. A key that spells the seat's own slot is not a collision, since the group's value is what that slot reads. A direct-shaped group (one slot, taken positionally by its factory) is a
flatten with one key: the seat records `directKey` and `flattenShape` builds
the group from that key's value alone (python `slice.step`, `except_clause.exception`,
typescript `_import_clause_default_import.import_clause_group`). A forwarded
group is not a seat: the parent's own builder already takes it whole.

#### declared visible wrappers

A group is flattenable when its kind is `seated` (a hidden group) or the reference to it carries `annotations.flattened` (a visible wrapper the grammar declares, `isHoistedAt`). A declared seat is never inferred: only `flatten()` in `grammar.smtree.ts` puts the annotation on a reference.

### `packages/codegen/src/compiler/model/sub-factories.ts::elementsSeatOf`

The shape-3 seats: every multiple slot — a compound's list slot or a list
kind's own elements — among whose values one is a hoisted,
config-shaped compound (python `comparison_operator.comparators` holding
`_comparison_operator_comparator`; rust's `_type_arguments_elements` holding
`_type_argument` beside the bare types it also admits), or several are, each
with a config key no other has (`keyedApart`: go `source_file.elements`
holding `source_file_arm1`, with `statement`, and `source_file_arm2`, with
`topLevelDeclaration`). Each such group is a seat of its own. When one group's keys
cover another's, a config of the second is also a config of the first, so
neither is seated. A repeated group
cannot flatten, so the slot takes the group's configs among its elements and
the overlay builds each one (`elementsShape`); an element that is not a
config of that group — a built node, a kind id — passes through. A parent
may have several; each gets its own wire, composed in slot order.

### `packages/codegen/src/compiler/model/sub-factories.ts::seatsConfigChild`

Whether a sub-factory's wrapper takes its child's config whole under the
slot key: a direct (path-empty) node arm whose child is config-shaped and
that does not merge (`merges` false — a key it would merge is also the
parent's). The one predicate behind the config-seat wrapper shape, the
test emitter's call spelling and the seat stamp the node model carries for
the validator, so all three spell the same call.

```text
/**
 * True when the child's own factory takes the seated value as ONE argument
 * — a config object (`'config'`), a thin single-positional-param wrapper
 * (`'direct'`), or one forwarded to another kind's own single-value factory
 * (`'forwarded'`, provided that target isn't itself variadic —
 * `forwardsToSpreadTarget`). `'spread'` (a `repeat`-sourced slot) and
 * `'elements'` (a separated list) are the only genuinely multi-valued
 * shapes here: `ArgsOf<CF>[0]` on a union of overload tuples would collapse
 * a variadic arm into a bare element type, so those (and forwards that
 * chase down to one) keep spreading a whole argument list instead of
 * seating bare.
 */
```

### `packages/codegen/src/compiler/model/sub-factories.ts::configKeysOf`

A compound's config keys, the one list both the config-shaped arm merge
(`armConfigKeys`) and the flatten seat partition by.

### `packages/codegen/src/compiler/model/sub-factories.ts::seatOf`

The one derivation of how a hoisted slot value is seated on its parent,
serialized into `node-model.json5` for the tools. Two kinds of seat come out
of it. A wire-backed seat is read from the parent's emitted wire set
(`SeatSource`: the `PolymorphWireSet` the overlay actually prints, after its
own emission and collision filters), never a fresh `subFactoriesOf`, so it is
by construction a route the overlay exports: `arm` with the mount name when the wire set carries a sub-factory
for that value (a node arm on the child, or a value arm on the leaf's
text — marked `seated` when the arm's child is config-shaped but the
wrapper takes its config whole under the slot key rather than merging its
keys (`seatsConfigChild`), which is how the validator knows to spell the
call), `flatten` when the slot
is one of the wire set's flatten seats, `elements` when the slot is one of its
elements seats. A `forwarded` seat is not wire-backed and names no overlay
route: when no wire-backed seat reaches a group whose own builder forwards to
another kind's builder (`classifyFactoryShape` is `forwarded`), the parent's
own builder takes that group whole under the slot key, so the stamp is read
from the group's factory shape and holds whether or not the parent has a wire
set. `undefined` for a value that is not a hoisted kind, or that no
seating reaches. The validators' `ir-storage` and the example emitter consume
the stamp rather than re-deriving it; the census reports every hoisted kind
no seat names.

#### declared visible wrappers

The gate that a seated child be hoisted reads `isHoistedAt`, so a visible wrapper whose reference is stamped `flattened` gets its `flatten` seat recorded in the node model like a hidden group.

### `packages/codegen/src/compiler/model/sub-factories.ts::textStorageOf`

```text
/** The value's stamped storage when it seats text or a kind id, or
 *  `undefined` when it stores a node — a node-storage value composes a
 *  child factory (a NodeArm) and is never a value arm. Factoryless
 *  AssembledKeyword / AssembledPunctuation references arrive here already
 *  stamped `kindId` by `classifyValueStorage`; everything else that lacks
 *  a factory — supertypes above all — has no value to seat and stays
 *  skipped by the caller's own test. */
```

### `packages/codegen/src/compiler/model/sub-factories.ts::settle`

Resolves a parent's collected direct and nested arms into its wire set.
Ambiguity is checked only among the `DIRECT` arms: entries sharing a name
are grouped, and a name two or more direct arms claim becomes an
`ambiguous` diagnostic instead of an entry — no declared/derived
fallback-name tie-break survives it, since each labelled value's `variant`
is already its final, owner-relative name (stamped once, at the point it
was labelled), not something `settle` re-derives per consuming parent. A
surviving direct node arm is checked for config-shape key sharing
(`sharedKeysOf`) and, when its child is config-shaped and shares no key
with the parent, marked `merges`; its child is recorded as a `host`. Every
nested (`NESTED`) arm is kept once its host node made it into the settled
direct entries — unconditionally, with no name-clash check of its own,
since a `<host>$<inner>` name is already namespaced by the host it nests
under.

### `packages/codegen/src/compiler/model/sub-factories.ts::subFactoriesInternal`

The cached derivation behind `subFactoriesOf` and every internal re-entry
(`nestedArmsOf`, `armIsConfigShaped`, `mergedKeysOf`, `armConfigKeys`):
looks up a cached `SubFactorySet` per (nodeMap, `isEmitted` predicate,
kind), but ONLY for a top-level call (an empty `visiting` set) — a nested
derivation always recomputes, since ambiguity and nesting are
context-sensitive (the same kind derived through two different ancestor
chains can settle its arms differently), and a context-free result cached
from one caller must never leak into another's context. A per-(nodeMap,
predicate) in-progress set breaks a true cycle by returning `EMPTY` for a
kind already being derived on the current call stack, rather than caching
that empty result.

### `packages/codegen/src/compiler/model/sub-factories.ts::subFactoriesOf`

Top-level entry: derives the sub-factory set for a kind with an empty
visiting context (`subFactoriesInternal`), so every nested derivation
reached transitively starts its own ancestor-chain tracking fresh from
this call.

### `packages/codegen/src/compiler/model/sub-factories.ts::sharedKeysOf`

The keys a config-shaped arm would merge (`mergedKeysOf`) that are also
residual keys of the parent; `undefined` when the arm is not config-shaped
(`armIsConfigShaped`) and so never merges. An empty list means the arm
merges its child's config keys into the parent's config
(`ir.callExpression.unaryExpression({ operator, operand, arguments })`); a
non-empty one means the wrapper takes the child's config whole under the
slot key instead
(`ir.callExpression.macroInvocation({ function: { macro, arguments }, arguments })`),
since a merged config could not say which of the two owners a shared key
fills. `settle` stamps the answer on the entry as `merges` and
records the non-empty case as a `shared-key` diagnostic.

### `packages/codegen/src/compiler/model/sub-factories.ts::mergedKeysOf`

The keys a node arm would merge into the parent's config if it merged: a
direct arm's child config keys, or for a flattened arm the nested entry's
residual keys unioned with what the nested step contributes
(`armConfigKeys` recursed). Computed without asking whether the arm merges,
so `sharedKeysOf` can test those keys against the residual.

### `packages/codegen/src/compiler/model/sub-factories.ts::armIsConfigShaped`

Whether an arm's call takes a config object. It does for a direct node arm
whose child is `config`-shaped. For a nested arm, the answer is the answer
for the child's entry it forwards to, recursed to whatever depth that entry
reaches. A value arm never does.

### `packages/codegen/src/compiler/model/sub-factories.ts::armConfigKeys`

```text
/** The config keys a sub-factory's arm accepts as a config object; empty
 *  when the arm's call takes its residual fields positionally instead —
 *  callers read the entry's `merges` themselves to tell the two
 *  apart, this function never re-derives or reports the calling
 *  convention. A value arm always returns `[]` — a seated value has no child
 *  to read config keys from. A direct node arm (empty `path`) returns
 *  `[]` when it does not merge (`merges`: not config-shaped, or a
 *  key shared with the parent's residual); otherwise it returns the child's own field config keys. A
 *  flattened arm (non-empty `path`) looks up the child's sub-factory named
 *  `path[0]` (threading `opts` through the lookup so it agrees with
 *  whatever `isEmitted` the caller resolved the arm under — a mismatched
 *  default here would let the nested lookup diverge from the entry the
 *  caller actually built) and returns that sub-factory's residual keys
 *  unioned with what the nested step itself contributes: when the nested
 *  arm's own child is `config`-shaped, that's `armConfigKeys` recursed
 *  one level deeper (the nested sub-factory destructures its child's
 *  fields individually, so the merged config needs each of those fields
 *  by name); otherwise — a nested value arm, or a node arm whose child
 *  is `text`/`direct`/`forwarded`/`spread`/`elements`-shaped — the nested
 *  sub-factory calls its own child wholesale (`C(k)` / `C(...k)`, never
 *  destructured), so the merged config needs the nested arm's own slot
 *  key as one explicit prop instead (empty contribution for a value arm,
 *  which needs nothing beyond its residual). When that sub-factory is
 *  itself nested (non-empty `path`), its own keys (`armConfigKeys`
 *  recursed) are appended, so a deeper arm accepts every key along its
 *  path. `visiting` guards this
 *  recursion against the mutual cycle `derive → armConfigKeys →
 *  subFactoriesOf → derive → …` can otherwise walk into: a flattened
 *  step's own `subFactoriesOf` call always starts a fresh (empty)
 *  `visiting` set, so without a caller-supplied one a cycle spanning
 *  several distinct kinds is invisible to any single call's local
 *  tracking — `derive`'s call site seeds it with its own ancestor chain
 *  for exactly this reason. */
```

### `packages/codegen/src/compiler/model/sub-factories.ts::claimantOf`

```text
/** Renders one `SubFactory` as the diagnostic-facing string that names it
 *  in `SubFactoryDiagnostic.claimants` — the single formatter every
 *  diagnostic builds from, so no two ever disagree on how a claimant reads. A
 *  value arm renders as `'<literal>'`; a node arm renders as
 *  `<child.kind>` joined by `.` with every name in `path` — `<child>` for
 *  a direct arm (empty `path`), `<child>.<path…>` for a flattened one, so
 *  a claimant several levels deep still names the full chain instead of
 *  just its first hop. */
```

### `packages/codegen/src/compiler/model/sub-factories.ts::tokenFormOf`

The form a route named after a token is, or `undefined` for any other route. A route is one when the kind builds from a config and the token is not its only slot; an option route on a builder that takes its value or items by position keeps that builder's own arguments instead. A token a declared form sets has no such route, so a form has one name.

### `packages/codegen/src/compiler/model/sub-factories.ts::emittedElementsSeats`

The elements seats of a kind (`elementsSeatOf`) whose group has an emitted factory. It is the one answer to "which config-shaped groups does this list seat as elements": the overlay emitter wires a seat for each, and `listBuiltTypeSurface` adds each group's config to the list's argument rows, so the entry and its types cannot disagree.

### `packages/codegen/src/compiler/model/sub-factories.ts::forwardsToSpreadTarget`

```text
/**
 * True when the forwarded target itself accepts a `repeat`-sourced spread
 * (chasing through a chain of forwards, since a forward can target another
 * forward). Mirrors the `targetOverloads` wrapper in factories.ts: every
 * forwarded factory re-exposes its target's own constructor surface as
 * extra overloads, so a node forwarding to a `'spread'` target inherits
 * that target's variadic overload (the `buildSuiteBlock`-style "bare
 * `Block` or `...children`" pair) even though its own slot is single-valued.
 */
```

### `packages/codegen/src/compiler/model/ir-surface.ts::KindEntries`

The catalog's kind entries as the derivations read them: absent when the grammar has no generated id tables, in which case no kind is filtered by catalog entry.

### `packages/codegen/src/compiler/model/ir-surface.ts::IrKeyedNode`

A kind `ir` exports under a key of its own: `key` is the `ir` property key; `exportName` is the module-level export identifier, `key` suffixed with `_` when the key is a reserved identifier (e.g. `arguments`), since a reserved word is legal as an object property but not as a top-level export.

### `packages/codegen/src/compiler/model/ir-surface.ts::irKeyedNodes`

The single derivation of which compound and list kinds `ir` keys, and under what names. A kind qualifies with both a raw factory and a coercer, compound or list class, not factoryInline, and a catalog entry. A non-list compound without a surface of its own (`ownSurface` false: a seated form) is excluded here rather than at `classifyFromEmission`: a form has a coercer and belongs on its parent's wire, but never gets a top-level `ir` key of its own. Lists are exempt because a hoisted separated list owns a public surface. An AssembledAlias is excluded: it is a transparent wrapper, so every position that holds one takes its content and builds the alias through its raw factory (`aliasContentAdmission`).

### `packages/codegen/src/compiler/model/ir-surface.ts::bundleKeyedNodes`

The keyed kinds that get a bundle: those without one surface (`hasOneSurface`), as stamped on the node map.

### `packages/codegen/src/compiler/model/ir-surface.ts::ownTextKeyedNodes`

The keyed kinds that have one surface, the complement of `bundleKeyedNodes` over the same derivation (`irKeyedNodes`), as stamped on the node map. They have a raw factory, a coercer for the slots that hold them, and a catalog entry.

### `packages/codegen/src/compiler/model/ir-surface.ts::ArmRouteSet`

One parent's arm routes: its key (`parentKey`), every sub-factory `subFactoriesOf` derived for it (`candidates`), those that route (`subs`), its alias wires (`aliases`), and what was dropped and why — the sub-factory diagnostics and the context-mismatched nested arms (`mismatched`) — for the emitter to report.

### `packages/codegen/src/compiler/model/ir-surface.ts::ArmRoutes`

The arm routes of every keyed parent (`byKind`), with the facts they were settled against: the key map (`keyByKind`), the bundled kinds, the flattened variant parents by kind, the emission predicate and the kind entries.

### `packages/codegen/src/compiler/model/ir-surface.ts::deriveArmRoutes`

The single derivation of which sub-factories and alias forms route under a parent — the route part of the polymorph wires, so the overlay's wires (`collectPolymorphWires`) and the model's builder paths read one fact.

`keyByKind` gives each parent its key: its bundle export name; for a hoisted compound with no bundle key, its `factoryName` (`_visibilityModifierPublic`) — a private key, never exported, that exists so a parent's arm routed two hops down through the hoisted form (`visibilityModifier.inPath`) has a child to reference; and for each flattened variant parent, its const's key, so an arm whose child is a variant-bearing supertype resolves to that const.

A parent's children are visited first (DFS post-order). A value arm and a direct node arm always route, except an arm that only names other forms (`isNamespaceArm`): where its child has no key, none of those forms routes and there is nothing to name. A nested arm (path through its child) routes when the child has a key and the child's own settled arms carry the referenced step: the child's context-sensitive derivation under this parent can name entries the child's own top-level set resolved away. A child with no arms of its own falls back to its variants (`variantArmsOf`) when it is a variant-bearing supertype; any other child is a context mismatch. Alias wires (`variantAliasWires`) are settled against the routed subs.

### `packages/codegen/src/compiler/model/ir-surface.ts::memberKeyFor`

`memberKind`'s short key within `supertypeKind`'s group namespace:
`dsl/arm-names.ts`'s `supertypeMemberName`, camelCased. A
member that reduces to the empty string or to the supertype's own name
falls back to the bare kind before camelCasing, so no member key is ever
empty or a stutter of its group's name.

### `packages/codegen/src/compiler/model/ir-surface.ts::flattenedVariantParents`

The flattened variant parents, as stamped on the node map (`deriveFlattenedVariantParents`).

### `packages/codegen/src/compiler/model/ir-surface.ts::otherFormsOf`

The forms of a choice that its builder doesn't build: every form, those of a choice nested in it included, but the default one the builder goes to. A form stored as its kind id has no node and is left out. The choice's route takes a node of any of them as its own (`choiceBuilder`).

### `packages/codegen/src/compiler/model/ir-surface.ts::armRoutesOf`

The arm routes, as stamped on the node map (`deriveArmRoutes`).

### `packages/codegen/src/compiler/model/ir-surface.ts::IrMember`

One entry of an `ir` table: its key, the kind it builds and the factory export it is (`F.<factory>`).

### `packages/codegen/src/compiler/model/ir-surface.ts::IrGroup`

A supertype's group namespace (`ir.<key>`): the supertype and its members, each re-keyed by its supertype-stripped short name (`memberKeyFor`).

### `packages/codegen/src/compiler/model/ir-surface.ts::IrVariantParent`

A flattened variant parent placed on `ir` under its key, on the same path as every other bundle.

### `packages/codegen/src/compiler/model/ir-surface.ts::IrPlan`

Everything `ir` exposes, in emission order: the supertype groups, the variant parents, and the flat members — bundled node factories, keyword factories, own-text leaves and leaf node factories.

### `packages/codegen/src/compiler/model/ir-surface.ts::irPlanOf`

The `ir` plan, as stamped on the node map (`deriveIrPlan`).

### `packages/codegen/src/compiler/model/ir-surface.ts::deriveIrPlan`

The single derivation of what `ir` exposes. Only a declared supertype gets a group, and a flattened parent gets none: a group would name members by subtype suffix and shadow the parent's variant routes. A flattened parent that is a member of another supertype's group appears there as its route object (`ir.statement.impl` is `ir.implItem`).

A group lists a surface-hidden member only when it is a punctuation leaf with a builder (`isBuilderTextLeaf`), which gives `ir.layout` its members; any other surface-hidden member stays out of the group. A member's factory is the flattened parent's const, the member's own raw factory when it has one surface, or its bundle export.

A group whose name is a flat key throws, as does a flattened parent whose key is a flat leaf's key (`deriveFlattenedVariantParents`): two surfaces never share one `ir` key. A flat member whose key a group took stays off the flat table.

The flat node-factory members come from the same keyed nodes the bundle module and the overlay wires consume (`irKeyedNodes`), so `ir`, the bundles and the wires' key map can never disagree on which kinds are surfaced or under what key. Keyword and leaf members are the flat leaves (`hasFlatEntry`): leaves have no coercers, so no bundle entry exists for them.

### `packages/codegen/src/compiler/model/ir-surface.ts::OwnerRoute`

One step of a builder path: the node that builds a child and the name the child takes under it.

### `packages/codegen/src/compiler/model/ir-surface.ts::OwnerRoutes`

A node's routes to its builders, each list in grammar declaration order (node-map order, never the order a walk visits them). `all` holds every route an `ir` path takes to the child's own builder: the declared routes, the contained route, every alias wire and every supertype-group membership; the alternates are composed from it. `declared` holds the routes through an owner that declares the child as its own form. `contained` holds the one route through the child's sole containing referrer, and `grouped` the one supertype group the child is a member of, when there is only one.

### `packages/codegen/src/compiler/model/ir-surface.ts::ownerRoutesOf`

Collects `OwnerRoutes`. A flattened parent declares each of its variant routes. Every host's arms and alias wires come from `hostRoutesOf`. A value arm builds its host around a stored value, not a child, so it routes nothing; each other form declares its child. Only seated children are declared or contained through arms. An arm whose host is the child's sole containing referrer (`isSoleContainer`) is also the child's contained route; a child with more than one such route has none. An alias wire's value is the child's own builder whether or not the child is seated, so every alias wire is in `all`; an arm that is neither declared nor contained builds its host around the child and is not a route. Each member of a supertype group is routed through the group under its member key.

### `packages/codegen/src/compiler/model/ir-surface.ts::soleRoutes`

The kinds with exactly one candidate route, each with that route.

### `packages/codegen/src/compiler/model/ir-surface.ts::isNamespaceArm`

Whether a direct arm is a namespace with no call of its own: its child is a variant-bearing supertype with no default variant. Such an arm is emitted as an object holding only its nested arms, the shape the flattened-parent const of a defaultless supertype has, so the arm is never a call through a `.strict` that does not exist. It is never an owner route.

### `packages/codegen/src/compiler/model/ir-surface.ts::FormRoute`

A form of a host: the member name `ir` and `is` both nest it under (`name`), the child kind it builds and tests (`child`), and, when the route seats the child in one of the host's arms instead of building the child's own node, that arm's property name (`seat`), which the host's form guard reads, and the forms nested under it (`forms`, `nestedFormsOf`). An alias wire builds its own node and has no seat.

### `packages/codegen/src/compiler/model/ir-surface.ts::HostRoute`

One entry of `hostRoutesOf`: a `FormRoute`, what reaches it (`via`: a direct node arm, an alias wire or a value arm), and whether it is a form of its host (`form`).

### `packages/codegen/src/compiler/model/ir-surface.ts::hostRoutesOf`

A host's direct routes, in sub-factory order and then its alias wires: its direct node arms (no path, not a namespace arm) and the value arms that are forms of it. Whether an arm is a form is `armIsForm`. The child's own `variantOf` need not name the host: an unseated child keeps its own (python's `class_pattern` under `_simple_pattern`). A value arm that names another kind was inlined from that kind and is no form of where it sits (python `keyword_pattern.true`, which names `_simple_pattern`). A value form's child is the node of the kind its storage holds (`valueKindOf`). Node and value arms carry the property name of the slot they sit in (`seat`). An alias wire is a variant child of its host that no slot arm claims (`variantAliasWires`), so it is always a form; it builds its own node and has no seat. `ownerRoutesOf` declares the seated forms, and `deriveFormRoutes` keeps every form, so the routes `ir` declares and the guards `is` nests are read from one list.

### `packages/codegen/src/compiler/model/ir-surface.ts::deriveFormRoutes`

Each host's forms from `hostRoutesOf`, keyed by host kind, each with its `seat` when it has one and the forms nested under it (`formRouteOf`); a host with none is absent. The nesting is a tree per host, read from the host's own settled entries, so `is` builds a guard per route from it, not one shared guard per kind.

### `packages/codegen/src/compiler/model/ir-surface.ts::formRoutesOf`

The form routes, as stamped on the node map (`deriveFormRoutes`). The `is` emitter nests `is.<kind>.<form>` from them, beside `ir.<kind>.<form>`, and `seatedFormKinds` walks them.

### `packages/codegen/src/compiler/model/ir-surface.ts::valueKindOf`

The node of the kind a value form stores, which the form's guard expects in its seat. A value form's stored kind has a catalog row (`armIsForm`), so a form whose kind has no node is an inconsistent model, and it throws rather than leave the form without a guard.

### `packages/codegen/src/compiler/model/ir-surface.ts::armIsForm`

Whether a host's arm is one of its forms: its stamped `variantOf` names the host, and a value arm stores a named kind, read from the stored kind's catalog row (`findOwnKindEntry`). A value arm that stores an anonymous token (its row says `anon`) is an enum value of its host, not a form: its `ir` route stays a shortcut that builds the token, and it has no guard. A value arm with no row (a bare literal, or a node map stamped without id tables) is no form either, since a guard would have no kind id to test. `hostRoutesOf` asks it of every arm, and a census of the guards asks the same function.

### `packages/codegen/src/compiler/model/ir-surface.ts::seatedFormKinds`

The kinds whose builder path passes through a seat. Walking a kind's path from its root, each hop is a flattened parent's variant, an alias wire, or a form route that seats its child in one of the host's arms (`FormRoute.seat`). The first two build the child's own node; a seated hop builds the host. When some hop is seated, what the route at the kind's builder path builds is a host, and its guard tests that host, so the `is` emitter gives the kind its one self-test flat at its type key instead. A path no route reaches, or one that ends at another kind, throws.

### `packages/codegen/src/compiler/model/ir-surface.ts::AliasWire`

A form wire with no seat: the child is a variant of the parent that no slot arm claims (`variantAliasWires`), so the wire is the child's own factory pair exposed under the parent, not a transformation method. It builds the child's node, not the parent's.

### `packages/codegen/src/compiler/model/ir-surface.ts::variantAliasWires`

A parent's variant children that no slot arm claims. A parent's `variantChildKinds` can name a kind that `derive`'s per-slot walk (`armValuesOf`) never labels: regex `term_group` and scm `escape_sequence` are the elements `term` and `string_content` repeat, and a multiple slot carries no arms. Each resolves to its node (visible key, else `_`-prefixed), takes the name the variant child already carries, and wires as the child's own factory pair. The route builds the child's own node, not the parent, so it has no seat, and no route that seats the parent chains through it (`innerArmsOf` reads the child's own sub-factories only). Arms already claimed by a sub-factory (same child kind or same name) are skipped: when the arms sit in a real choice slot (rust `token_tree`), the seated path owns them.

### `packages/codegen/src/compiler/model/ir-surface.ts::buildsHost`

Whether a form route builds its host rather than the form's own node: a route with a seat builds the host with the form in that seat, and one without (an alias wire) builds the form's node. `seatedFormKinds` reads it to tell a seated hop on a builder path. What continues under a seat is read from the host's entries (`nestedFormsOf`), which are all seated.

### `packages/codegen/src/compiler/model/ir-surface.ts::hostRouteOf`

One sub-factory of a host as a route: a value arm whose value is a form (`armIsForm`), with the node of the kind its storage holds as its child (`valueKindOf`), or a direct node arm (no path, not a namespace arm). Both carry the property name of the slot they sit in (`seat`). Anything else is no route of the host.

### `packages/codegen/src/compiler/model/ir-surface.ts::nestedFormsOf`

The forms a seated route reaches inside its child, read from the host's own settled entries: a direct child sub-factory (a value arm, or a node arm with no path; read from the arm, never from the name, since a rule name may itself hold `$`) is a nested form when the host carries the entry `<prefix>$<name>` for it and the sub is a form of the child (`armIsForm`). These are the entries `ir` emits under the route, and they stop where `nestedArmsOf` stops at a kind already on the derivation path, so a recursive form (`group` inside `group`) nests once and `ir` and `is` reach the same paths. The child's alias wires are never entries, so nothing nests through an alias wire.

### `packages/codegen/src/compiler/model/ir-surface.ts::formRouteOf`

A route as a `FormRoute`: its name, child and seat, and, for a direct node arm, the forms nested under it (`nestedFormsOf`, keyed by the route's entry name).

### `packages/codegen/src/compiler/model/ir-surface.ts::FlattenedVariantParent`

A variant's parent after its flattening.

### `packages/codegen/src/compiler/model/sub-factories.ts::FlattenedSeat`

A seat after its flattening.

### `packages/codegen/src/compiler/model/sub-factories.ts::FlattenKey`

The key a flattened seat is named by.

### `packages/codegen/src/compiler/model/sub-factories.ts::FlattenSeat`

The function that flattens a seat.

### `packages/codegen/src/compiler/model/sub-factories.ts::SeatSource`

Where a seat's value comes from.

### `packages/codegen/src/compiler/model/spliced-envelopes.ts::splicedEnvelopeOf`

The spliced envelope of a nonterminal slot, or undefined when the slot has none.

### `packages/codegen/src/compiler/model/sub-factories.ts::mountCallOf`

The portable mount call a sub-factory makes.

### `packages/codegen/src/compiler/model/sub-factories.ts::FlattenedSeat::always`

`true` on a flattened seat whose members always merge into the parent rather than nesting under the key.

### `packages/codegen/src/compiler/model/widest-arms.ts::widestArms`

The same choice among arms, written with as few arms as say it. An arm is the keys it holds and the keys it needs, and it admits a config that fills every needed key and only held ones. Each arm is widened by one key at a time, either a key it doesn't hold yet or a needed key it could do without, as long as every config the wider arm admits is admitted by some arm already. That question is split on a key only where an arm that could answer it disagrees with what is asked, so the work follows the arms and not the number of optional keys. An arm another arm then covers is dropped. No config is admitted or refused that wasn't before, so a choice whose arms together admit everything becomes one arm, and the kind's config needs no arms at all. `exclusiveArmsOf` and `stampArms` both ask it, so a kind has arms in its types exactly when it has them in its stamps.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::WrapperChain`

One holder slot's wrapper chain: the holder kind, the slot, the accessor that reads it, the wrappers it passes through by display kind (`wrappers`) and by stored kind (`storage`), and each wrapper's one slot (`slots`), as the kind held at that place has it: where a copy is held, the copy's slot, which narrows its source's (`chainHeldBy`). The single stamp every hoisted surface reads: types, getters, `$with` setters, factories, loose `from`, the validators' config reconstruction and the `is` guards.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::wrapperChainOf`

The chain a holder slot hoists through, or `undefined` when the slot reads as its own wrapper: each wrapper holds one slot of nodes only and the slot holds one wrapper kind, the chain stops where a list sits in a list, and a hidden or leaf-holding wrapper is not hoisted. A wrapper spells only fixed tokens besides its slot, except an optional trailing separator written right after the slot (`isTrailingSeparator`), which it keeps.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::wrapperChainsOf`

Every holder slot's chain in a node map, in node order: the census of the hoisted surface.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::wrapperChainFor`

The chain of the slot named `slotName` of the kind `holder`, from a table built once per node map.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::wrapperChainOfSlot`

The chain of a slot object, from the same per-node-map table as `wrapperChainFor`.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::chainWrapExpr`

The arrow expression that wraps a hoisted value in its chain, innermost first: a list wrapper takes the items spread, a single wrapper takes the value, and a value read as a list wraps each item. When the chain can be empty, an empty value builds the emptied chain, or nothing for an optional holder. `from` starts the wrap at a later hop, for a value that is already the wrapper above it. `given` is the expression the innermost wrapper is built from, so a setter can place the value or its items there first. A value that is already the node of a later hop (`wholeHops`) is taken as it is and only the wrappers above it are built, so a list keeps its own options.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::wholeHops`

The hops after `from` whose node can stand for the whole value given to a chain: each one down to the first list. Past a list, a hop's node is one of its items, not the value.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::hoistedCardinality`

The required, multiple and non-empty facts of a hoisted slot: required when the holder slot and every wrapper slot are (`alwaysHeld`), multiple when the slot or any hop holds a list, non-empty when it is required and the list, which is the slot itself or the chain's last slot, is. An optional wrapper around a list that is never empty is a list that may be empty, as `combineMultiplicity` folds an optional over a non-empty repeat inside one rule.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::alwaysHeld`

Whether the holder slot and every wrapper slot on the chain is required, so that the chain's list stands in every node of the holder. Where it is not, a list the chain holds reads as the empty list, its read type and its input type admit an empty array, and a strict builder that forwards to it takes one.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::isListHop`

Whether hop `hop` of a chain is a list or holds one: its wrapper is a list node or the wrapper's slot is multiple. The one per-hop list fact: `chainWrapExpr` spreads items at such a hop, `hoistedCardinality` makes the hoisted slot multiple, and `chainReadsAsList` reads the slot as a list.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::writtenSlotOf`

The wrapper's slot that `rule` writes: the slot its field names, else the slot its rule id names (`slotWrittenAt`). The wrapper walk's one answer to which slot a member writes, read by `isTheSlot` and `isTrailingSeparator`.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::isTrailingSeparator`

Whether `rule` is an optional trailing separator: an optional member that writes an option (a slot bound to a preference) whose every value is a fixed punctuation token (`compiler/model/node-map.ts::AssembledPunctuation`). An optional keyword option there (`async`) is no separator: a rebuild through the value would take the option's blank default and drop the keyword, so it stops the chain. The wrapper walk passes over one written right after the wrapper's one slot, as a list's optional trailing separator is passed over: the separator stays on the wrapper, a set through the wrapper keeps it, and a new build's options decide it. Typescript's `setter_parameters` holds its one parameter and an optional trailing comma this way, so the setters read their `SetterParameter` through it. An option anywhere else in the wrapper still stops the chain.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::chainHeldBy`

A wrapper chain as a slot that holds copies reads through it: the same wrappers, each with the slot of the kind the place before it holds (`heldSlotOf`). A copy of a kind reads through its source's accessors, so its reads follow its source's chain and only the slots narrow. A place that holds a copy of a type whose own list is a copy held to one item reads one item there, through the accessor that reads any number elsewhere. A slot that holds no copy gives the chain back with the slots it has.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::heldSlotsOf`

The slots named as `inner` on what `holder` holds, one for each different copy, each with the kinds and the count that copy admits; `inner` itself, alone, where any value holds the whole kind. The types a slot takes read a list from here, one list type for each copy, so a slot holding a copy of one word and a copy of any numbers takes neither two words nor a mix.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::heldSlotOf`

`heldSlotsOf` as one slot, for what a slot reads as: where the holder holds different copies, the values of all of them, each read with the widest count of any (`node-map.ts::dedupeValues`), whichever copy comes first.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::needsMoreWhenHeld`

Whether the slot `holder` holds a copy of the kind that needs something the kind itself can do without. java's `type_arguments` can be empty, and the copy a method call holds needs a type. What a kind can be built without is then not true of it in this slot.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::canBeEmpty`

Whether a node can be built with nothing in the slot: the slot is optional, or it holds a list that needs no item.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::onlyNodeKind`

The one kind of a slot that holds nodes of one kind and nothing else. `undefined` when it has other kinds, or a token beside the nodes.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::heldListItems`

The list a chain ends at and its item slot, where the chain's last slot holds one list kind that is no wrapper itself, or `undefined`. The slot then reads as that list's items.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::readThroughSlots`

The slots a read passes through, from the slot itself to the one whose values the accessor returns: the chain's slots as that slot holds them (`chainHeldBy`), then the item slot of a list the chain ends at (`heldListItems`), where the chain the accessor was made for ends at a list too: a slot that holds a narrower copy is read by the same accessor, which gives the list node where the kind may hold another node there. The read is present only when every one of them is required, and at most one of them is a list.

### `packages/codegen/src/compiler/model/wrapper-chain.ts::chainStepsOf`

The nodes an accessor reads through, outermost first, each with its own slot on the way, from the slot's stamped chain. The chain is taken from the holder's `surfaceNodeOf`, because two rules can parse to one kind id (python's `lambda` and `lambda_expression`) and the accessor is that node's.

### `packages/codegen/src/compiler/model/surface.ts::SurfaceFacts`

The builder routes of a node, as `resolveBuilderPaths` computes them.
`builderPath`: the path from `ir` to the builder for this kind (`ir.lineComment.docOuter` is `['lineComment', 'docOuter']`), undefined when no builder exists.
`builderPathAlternates`: every other `ir` path that builds this kind, present only when there is one: each owner route composed through each of the owner's own paths, and every supertype group the kind is a member of. A kind two owners declare (python `parenthesized_import_list`, under `futureImportStatement` and `importFromStatement`) lists both, and through each of them the `simpleStatement` group path to that owner. Paths under `strict`, `coerce` and the `synonym` role map are not routes.
A reader takes both from the node (`SurfacedNode`) rather than resolving a path from names.

### `packages/codegen/src/compiler/model/surface.ts::exportedIrKeyOf`

The node's `irKey` when the `ir` plan exports the node, undefined otherwise. The key stays on the model, naming the kind whether or not an `ir` member exists; the surface decides which of them do.

### `packages/codegen/src/compiler/model/surface.ts::deriveSurface`

The model's last pass: it writes each node's surface (`SurfacedNode::stampSurface`) and the node map's `PASS_FACTS`, once each, as enumerable, read-only properties. The record facts are computed after the surface is written, because some read it. `completeNodeMap` ends with it, so a compiled node map always carries its surface. A second call on the same node map throws.

### `packages/codegen/src/compiler/model/surface.ts::IrSurface`

What the model decided about `ir`: the keyed kinds (bundled and own-text), the flattened variant parents, the arm routes, the form routes, the plan, the kinds the plan exports and the spliced envelopes each slot takes.

### `packages/codegen/src/compiler/model/ir-surface.ts::deriveIrSurface`

Derives the `ir` surface from a compiled node map. The derivations read hydrated slot values (the sub-factory walk's merge and seat shapes do), and each takes the previous ones' results. The kinds the plan exports (`exportedKindsOf`) and the spliced envelopes follow from the plan.

### `packages/codegen/src/compiler/model/ir-surface.ts::exportedKindsOf`

The kinds the plan exports under a key of their own: the supertype groups, the flattened variant parents, and the bundle, keyword, own-text and pattern members.

### `packages/codegen/src/compiler/model/ir-surface.ts::resolveBuilderPaths`

Resolves every node's builder path and alternates from its `OwnerRoutes`. The builder path is the node's own exported `irKey`, else its first declared route that resolves, else its contained route, else, when it is seated, its one supertype group; each route is composed through its owner's builder path. Every path is the node's own exported `irKey` followed by each route in `all` composed through each of its owner's paths, and the alternates are those paths other than the builder path, each spelled once. Paths are computed once per kind, so a route back into a kind being resolved has no answer: it throws, naming the cycle, rather than cutting the route and caching a result that depends on which kind was resolved first.

### `packages/codegen/src/compiler/model/spliced-envelopes.ts::splicedEnvelopesOf`

The nonterminal slots a spliced envelope applies to, each with its envelope kind, across the whole node map. An envelope counts only when the plan exports it. A copy folded into its source envelope has no export of its own, so it counts by its source's (`foldedInto`); the slot still names the copy, which the factories admit as the source narrowed (`factories.ts::splicedEnvelopeType`).

### `packages/codegen/src/compiler/model/spelled-trivia.ts::COMMENT_IR_KEY`

The `ir` key a loose trivia string is built through: every grammar's `comment`.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::TriviaSibling`

A non-default arm of a polymorph with a full form: `lead`, the start-anchored regex of how its text can begin, `texts`, the same alternatives as literal texts when every one of them is a literal (`LeadText`), and `builder`, the `ir` key that builds it (named in the refusal). A sibling with a pattern among its alternatives, or a literal whose condition can't be listed (`leadTextOf`), has no `texts`: it, and every sibling after it, is refused at runtime only, never at type level.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::LeadText`

A literal a sibling's text can begin with, for the typed refusal: `text`, and `unless`, the characters after which it is no opening. Nothing behind it is no opening either: rust's `/***/` is a plain comment.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::leadTextOf`

A lead as a `LeadText`, with the characters that may not follow it (`notFollowing`). Where those can't be listed there is none, and the lead is refused at run time only.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::LISTED_CHARS`

The most characters a type lists as not following a text.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::notFollowing`

The characters that may not stand behind a text with this `followedBy`. The types can only compare texts, so the condition is turned around: every character it doesn't admit, if it is about one character and they are few (`LISTED_CHARS`), and nothing otherwise. The end of the text may not stand there either.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::LeadAlternative`

One way a kind's text can begin: a literal text, with `followedBy` where it opens the kind only before certain text, or a pattern source. `siblingLeads` derives both the runtime regex and the typed `texts` from one list of these, so the two refusals read one fact. A pattern counts as literal only through a kind's `fixedLiteralText`; a pattern terminal never does.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::TriviaForm`

The kind a loose trivia string builds, the literal delimiters its full spelling carries (`open`, `close`; empty when the arm has none on that side), the coercer that builds it (the kind's `fromFunctionName`, which `ir.comment`'s coerce flavor also calls), and the sibling arms whose start a loose interior must not have.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::defaultTriviaForm`

The loose trivia form: the `comment` kind itself, or, when it is a supertype, its `arm.default` subtype; `open` and `close` are that kind's `fullForm` delimiters. Rust `line_comment` (`//`), python `comment` (`#`), typescript `comment_line` (`//`); none has a close. Undefined for a grammar with no `comment`; a default arm with no full form, or with a spelled delimiter, throws. There is no ranking across trivia kinds: a block or html comment is built only through its strict builder.

When the default comment kind is a polymorph, every other arm is a sibling (`siblingLeads`). A loose interior that starts the way a sibling can is refused, because its rendered text would read back as that sibling, or at best be ambiguous with it. The check needs no lexer precedence: whether a sibling could start there is enough. Rust `line_comment` refuses `/…` (doc_outer), `!…` (doc_inner) and `//…` (extra_slashes); python `comment` and typescript `comment_line` have no siblings.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::spelledTriviaTable`

The comment kinds a trivia position can tell apart from text spelled in full, or the reason the grammar has no such table; `undefined` when the grammar has no `ir.comment`. A trivia position holds every comment kind, so text given to it does not say which kind it is. Where each kind opens with fixed text and no opening begins another's (`spelledFormsClash`), the opening picks the kind, and that is the only thing about the text that is inspected. The forms are the kinds of the `ir.comment` supertype that have a full form, each with every fixed text it may open and close with, ordered longest opening first, which is the order the run time matches in.

A grammar whose `ir.comment` is one kind has nothing to choose between and gets a reason, not a table: its text goes to that kind's coercer as before. A kind with no full form takes no text and is left out.

The table does not replace the default: text that matches no form is the default comment kind's content (`defaultTriviaForm`), so `' x'` is a line comment in every grammar that has one. What happens inside the picked kind is that kind's own surface. A polymorph parent picked by `//` still refuses text that reads as one of its other arms.

The node model carries the table (`spelledTrivia`), where `semmetree tool spelled-trivia` reads it.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::spelledFormsClash`

The sentence naming two kinds a trivia position cannot tell apart by how they open, or `undefined` when every pair is told apart. Two openings clash when one begins the other, which includes being equal, or when either is empty: a kind that opens with nothing (one whose only fixed text is a suffix) is opened by any text. Every spelling of a kind is checked against every spelling of each other kind.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::siblingLeads`

The non-default arms of a polymorph, each with its leading regex (the `leadSources` alternatives, compiled by `leadingRegex`) and its builder; none for a kind that is not a polymorph. A full-form coercer refuses an interior that starts the way one of them can. An arm with no `ir` key throws. The regex escapes the literals, adds what has to follow one as a lookahead, and groups the patterns; `texts` is set only when every alternative gives a `LeadText`.

### `packages/codegen/src/compiler/model/spelled-trivia.ts::leadSources`

The alternatives a kind's text can begin with (`LeadAlternative`): each literal, each pattern, and each symbol resolved through the node map. A kind that can begin empty throws, since any text could read as it, and so does one the node map cannot read.

### `packages/codegen/src/compiler/model/shared.ts::collectAliasSourceKinds`

```text
/**
 * Collect hidden source kinds (`surfaceHidden` nodes) referenced via any field
 * / child value slot across the node map, and every hidden subtype a
 * supertype aliases to a visible name (its `subtypeParseNames`). These are
 * the kinds whose factory stamps `$type: '_X'` at construction — emission
 * paths (factories, templates, types) must include them even though they're
 * hidden. A flattened variant parent is a supertype whose variant children
 * are aliased (`_assignment_untyped` as `assignment_untyped`), so they are reached
 * through that alias, not through a slot.
 */
```

### `packages/codegen/src/compiler/model/shared.ts::resolveFactoryFieldNames`

```text
/** The factory's declared field names — a compound's slots as the model
 *  holds them (every slot is a factory field; the class is the surface),
 *  a list's canonical element field. */
```

### `packages/codegen/src/compiler/model/interior.ts::numberShape`

The numeric shape of a guard pattern: an integer written in base 2, 8, 10 or 16 with the prefix the pattern requires (`0x`, `0o`, `0b`, or none), or a float, or nothing. It is found by probing the anchored pattern, never by reading its source: a base is taken when the pattern accepts digits of that base (with the prefix, when it needs one) and rejects a digit outside it, so `0x[0-9a-f]+` is hex with prefix `0x`, a bare `[\da-fA-F]+` is hex with no prefix, `\d+` is decimal, and a pattern that accepts a letter outside the base, or the empty string, has no shape. A float is a pattern that accepts a float numeral and no letter; its shape also carries the spelling a whole number takes in it, probed as `1.0`, `1.` then `1e0` (rust's `float_literal` takes `.0`, so `1` writes `1.0`), or none when the pattern spells no whole number (a leading-point float), leaving a whole number to its plain text for the guard to reject. A pattern that takes no decimal float but takes a hexadecimal one (probed as `0x1.8p-3` and `0x1p3`) is a float with the prefix `0x`, whose value is written with its significand in base sixteen and a power of two. The one classifier behind bare-number coercion, the number acceptance of builders and the widened config types.

### `packages/codegen/src/compiler/model/interior.ts::NumberShape`

What `numberShape` finds of a guard pattern. `base` says how a value is written: an integer in base 2, 8, 10 or 16 after `prefix`, or a float. A decimal float has `whole`, the spelling a whole number takes in it, and a hexadecimal float has the prefix `0x` in its place, which is how the two are told apart. `complete` says whether the pattern takes every value of the shape, a zero for an integer and a point with an exponent for a float, and `signed` whether it takes a leading minus.

### `packages/codegen/src/compiler/model/interior.ts::numberShapeOfPattern`

`numberShape` of a pattern source, compiled the way every leaf guard is.

### `packages/codegen/src/compiler/model/interior.ts::numericSlotShape`

The shape of a text slot whose values are one pattern; a slot of any other kind has none.

### `packages/codegen/src/compiler/model/name-text.ts::NameText`

How a kind that claims a qualified name is written as one text: its slots of the name and of the qualifier, the mark between them, the slot the mark stands in where it is one of several (typescript's `.` or `?.` after `typeof`), and what a text without a qualifier is. `alone` is `the name` where the mark is written only beside a qualifier (python's `a`), `behind the mark` where the mark is always written and the qualifier may be missing (rust's `::a`), and `refused` where the qualifier is required.

### `packages/codegen/src/compiler/model/name-text.ts::nameTextOf`

The `NameText` of a kind that claims a path under `identifier.qualified`, and `undefined` for any other: vocabulary-driven coercion for names, as `interior.ts::takesNumber` is for numbers. The path says that the kind's default builder takes a whole name; the grammar says how the name is written. The slots are the ones the bindings capture as `@qualifier` and `@name`, or the slots of those names. A kind whose qualifier or name holds no `identifier.simple` has none, since no text of plain names spells it: python's `member_type`, whose left end has type arguments. A kind the grammar gives no single mark, no such slot, or a further required slot stops the generation (`qualified-name-unwritten`).

### `packages/codegen/src/compiler/model/name-text.ts::QUALIFIED`

The vocabulary path of a qualified name. The kinds that claim it take a whole name as one text (`nameTextOf`), and the one marked as its default is what several plain names build (`namePartsAt`).

### `packages/codegen/src/compiler/model/name-text.ts::SIMPLE`

The vocabulary path of a plain name, the default form of `identifier`.

### `packages/codegen/src/compiler/model/name-text.ts::QUALIFIED_SLOTS`

The two members the vocabulary gives a qualified name, by their roles: what stands on the left, and the last name.

### `packages/codegen/src/compiler/model/name-text.ts::NameParts`

How several plain names build a qualified one: the default kind of the path with its `NameText`, the kinds of a plain name its slots hold (`plain`), and `most`, the number of names that fit where the qualifier can't hold a qualified name itself (go).

### `packages/codegen/src/compiler/model/name-text.ts::defaultNameParts`

The `NameParts` of a grammar, `undefined` where its qualified name can't be built from plain names. Both APIs take them from here: the direct builder through `namePartsAt`, the portable one through `build.ts::namePartsOf`. So they agree on which kinds are a plain name: those that claim `identifier.simple` and that a slot of the default qualified name holds, which leaves out go's `iota` and typescript's `default`.

### `packages/codegen/src/compiler/model/name-text.ts::namePartsAt`

`defaultNameParts` for the grammar's plain name itself, and `undefined` for any other kind. The plain name is the kind of free text among the plain names that stands as the last name, so typescript's `#x` and rust's `super` are none. Its default builder is the one that takes several names (`from.ts::namesFunctionOf`).

### `packages/codegen/src/compiler/model/name-text.ts::defaultNameOf`

The kind that claims the qualified name's path as its default (`VocabularyClaim.default`), and `undefined` where the grammar has none. It is kept for each `NodeMap`, since every slot asks for it.

### `packages/codegen/src/compiler/model/name-text.ts::plainNameTakenBy`

The default qualified name, where `node` is another kind of the same path whose parts can be the same plain names, so a name of the default kind can become one (`nameChangeAt`). Python's `member_type` takes none, since its left end has type arguments.

### `packages/codegen/src/compiler/model/name-text.ts::nameChangeAt`

Which kind a name of plain parts becomes at a slot: `from` is the default qualified name, which the slot doesn't hold, and `to` the one kind of the path it does hold. `undefined` where the slot holds the default kind, holds no name, or holds two kinds that could take it. Kinds that share a builder count as one, since they share their stored form (`node-map.ts::surfaceNodeOf`). The slot's placements carry the change (`from.ts::nodePlacementsAt`).

### `packages/codegen/src/compiler/model/name-text.ts::namesHeldLeft`

The kinds in a name's qualifier that take a whole name as one text themselves, each with its mark, the kind's own first. A left part with one of the marks in it goes to that kind's coercer: C#'s `global::B.C` is `global::B` with the name `C`. Two of them with one mark stop the generation, since the text would not say which is meant.

### `packages/codegen/src/compiler/model/interior.ts::takesNumber`

Whether a kind's builder takes a number, by vocabulary-driven coercion: the kind claims a path under `literal.number`, or holds one that does as its parent. `literal.number.negative` is left out, whose number is a node of its own. That says *whether*; the kind's pattern says *how* the number is written (`numberShape`).

An escape or a character spelled by its octal digits (`OCTAL_CHARACTERS`) takes one as well, though its path names no number. Whether it should is undecided, and this list is the one place that lets it.

### `packages/codegen/src/compiler/model/interior.ts::slotNumberShape`

`numericSlotShape` for a slot of a kind that takes a number, else none.

### `packages/codegen/src/compiler/model/interior.ts::leafNumberShape`

`numericLeafShape` for a kind that takes a number, else none.

### `packages/codegen/src/compiler/model/interior.ts::bareNumberText`

The number shape of the text a kind with an interior is given as (`bareInteriorText`), for a kind that takes a number, else none.

### `packages/codegen/src/compiler/model/interior.ts::wholeNumberShape`

`wholeTextShape` for a kind that takes a number, else none.

### `packages/codegen/src/compiler/model/interior.ts::numericLeafShape`

The shape of a pattern leaf's own text pattern.

### `packages/codegen/src/compiler/model/interior.ts::spelledNumberShape`

The number shape of what a kind's slots spell: `kindNumberShape`, or, for a lexed kind whose interior ends in fixed text, the shape of the interior before that text. Go's `1.5i` is a float followed by a required `i`. No bare number spells the whole token, so `kindNumberShape` has no answer and a loose builder takes no bare number there. Its integer, fraction and exponent still spell the value that the portable API reads and writes.

### `packages/codegen/src/compiler/model/interior.ts::bareInteriorText`

Whether a lexed kind with no single content slot takes a bare string as its whole text, and the number shape of that text when it is numeric (`numberShape` over the interior guard, compiled once by `interiorGuard` for the leaf guard and for this probe). A bare string is projected onto the kind's slots through its token interior.

### `packages/codegen/src/compiler/model/shared.ts::registeredSlots`

The slots of a node that take their value from the options argument instead of the config: the node's slots minus its `configSlots`. The options argument trails a direct value or a config and leads spread children (`leadingOptionsOf`). It inherits the model's inert-registration rule, so a compound whose every slot is registered keeps them all as config slots and has no registered slots here. Every consumer that asks whether a slot is registered (the factory surface, `from()`, the test emitter, `leadingOptionsOf` and the exported `FactorySlotMeta.registered`) reads it from this one function, never from the raw `registeredOption` stamp. A node with no `configSlots` falls back to the stamp.

### `packages/codegen/src/compiler/model/factory-map.ts::FactoryMapData::polymorphVariants`

Polymorph variant discriminators, one `PolymorphVariantDescriptor` per
polymorph parent kind, read by `nodeToConfig` to stamp `$variant` on a
derived config the caller didn't supply one for.
`collectVariantAdoptedBranches` builds it: every authored compound
(`isAuthoredCompound`) with at least one variant child, kept even when
parser-hidden if it aliases into a visible kind. `childKind` maps each
child kind to its variant name (`mapVariantChildKindsToNames`, reading the
name variant-structural derivation already resolved). `definedBy` is
`'enrich'` only when every one of the kind's variant children was itself
enrich-stamped (`VariantChild.definedBy`); one hand-declared arm (a
`variant()` override) makes the whole kind `'override'`.

### `packages/codegen/src/compiler/model/shared.ts::collectAliasSourceKinds`

```text
/**
 * Compute the set of kind names referenced by any structural node in the
 * NodeMap — walked once, consumed by multiple emitters.
 *
 * A kind is "referenced" when it appears in:
 *   - A structural node's `fields[*].values` (node-ref kind names).
 *   - A structural node's `children[*].values` (node-ref kind names).
 *   - A polymorph form's fields / children (same, per form).
 *   - A supertype's `subtypes` list.
 *
 * Emitters that decide which terminal aliases to emit
 * use this to skip unreferenced terminals whose only consumer is a missing
 * factory binding. Previously duplicated in `types.ts::computeReferencedKinds`,
 * `type-test.ts` (inline walker), and `types.ts::collectAndEmitTokenTypeAliases`
 * (inline walker) — one walk, three derivations that had to stay in sync.
 *
 * @param nodeMap - The assembled node map to walk.
 * @returns The set of referenced kind strings.
 */
```

### `packages/codegen/src/compiler/model/factory-map.ts::collectVariantAdoptedBranches`

Variant-adopted branches are kinds that classify as `branch` but still
carry the variant-child kinds on `variantChildKinds`. They must land in
`polymorphVariants` so that `.from()`-dispatch and the validator's deep-read
path both know which kinds participate in `variant()` adoption.

### `packages/codegen/src/compiler/model/factory-map.ts::mapVariantChildKindsToNames`

Reads the name each variant child already carries. The name was resolved once
during structural derivation — from the author's declaration where there is
one, else from the prefix convention — so this is a projection into the
`{childKind: name}` shape the model file wants, not a second derivation.

### `packages/codegen/src/compiler/model/factory-map.ts::module`

```text
/**
 * `buildFactoryMap` — the single derivation for validator-only factory
 * metadata (factory shapes, field-alias map, factory field lists, per-kind
 * slot metadata, polymorph variant dispatch tables).
 *
 * this metadata is no longer emitted to a standalone `factory-map.json5`.
 * `emitters/node-model.ts` calls `buildFactoryMap` ONCE and folds its output
 * into `node-model.json5` (per-node `factoryShape`/`factoryFields`; top-level
 * `polymorphVariants`/`factorySlots`/`fieldAliasMap`). The validators read it
 * back via `validate/common.ts`'s `loadNodeModel`. This module is therefore a
 * pure derivation library — it produces no on-disk artifact of its own.
 */
```

### `packages/codegen/src/compiler/model/factory-map.ts::FactoryMapData::forwardsTo`

```text
/** Companion fact to a `'forwarded'` factoryShape: the kind whose
	 *  constructor the factory forwards. Present iff the shape is
	 *  'forwarded'; transitive chains resolve by following entries. */
```

### `packages/codegen/src/compiler/model/render-options-rs.ts::armIdOf`

The kind id one preference arm stands for: `BLANK_KIND_ID` for the blank arm,
else the id of the arm's kind (or of its value, for an arm with no kind). The
native options table's allowed and default ids, and the factory map's
`optionDefault`, both come from it.

### `packages/codegen/src/compiler/model/interior.ts::interiorOf`

```text
The slot structure of a lexed kind, derived once from its render rule and its slots: an ordered list of
literal, flag, enum and slot entries, the anchored regex with one named group per slot, and the config key of
each slot. `node-model.json5`, the wrap projection, the leaf registry and the per-slot
guards all read this; nothing re-derives it. Slots are matched left to right, each greedy (the regex's own
semantics, the lexer's longest match over the whole token). A lexed kind whose render rule is not a sequence, or
whose member is neither template text nor a slot, is a compile-time error naming the kind and the member. An
optional literal followed by a literal it cannot be told apart from at their first differing character is a
compile-time error naming both. An optional group of members (a nested optional sequence) is walked
recursively: the regex wraps it in an optional non-capturing group, while `entries` stays the flat list of
literal, flag, enum and slot entries every consumer reads, so a slot inside a group is guarded, typed and
projected like any other, and an optional pattern slot is an optional named group.
```

### `packages/codegen/src/compiler/model/interior.ts::walkInterior`

Resolves a lexed kind's `interiorTree` against its slots: an entry for a literal, flag, enum or slot, and a group node for a nested sequence, walked recursively. Whether a member of a group may be left out is what the grammar says of it within the group (its `coOptional` stamp), not whether the kind can do without its slot: every member of an optional group can be absent from the kind, and the group still takes them together. A member that is none of these, or names no slot, is refused here, when the interior is asked for, not when the node is built.

### `packages/codegen/src/compiler/model/interior.ts::interiorNodesOf`

The resolved interior of a lexed kind, or `undefined` for any other node.

### `packages/codegen/src/compiler/model/interior.ts::interiorNodePattern`

The regex of an interior node: an entry's own pattern, or a group's members joined inside an optional non-capturing group.

### `packages/codegen/src/compiler/model/interior.ts::flattenNodes`

The leaf entries of an interior tree in order, the flat list consumers read.

### `packages/codegen/src/compiler/model/factory-map.ts::FactorySlotMeta::registered`

```text
/** A registered (spelling/choice) slot has no home in the factory's
	 * config object — it moves to the trailing options argument. */
```

### `packages/codegen/src/compiler/model/factory-map.ts::FactorySlotMeta::optionDefault`

The grammar default of a registered slot, in the value domain the builder takes:
the spelling text for a spelling slot, the arm's kind id for a choice slot
(`BLANK_KIND_ID` for the blank arm). Absent when the map was built without kind
entries. The validator's argument builder and the example printer omit a value
equal to it.

### `packages/codegen/src/compiler/model/factory-map.ts::optionDefaultOf`

Resolves a registered slot's `optionDefault`: the stamped `optionDefaultArm`
as text for a spelling slot, else `armIdOf` over the arm's stamped kind, so
the id matches the native options table's default for the same site.

### `packages/codegen/src/compiler/model/factory-map.ts::createFactorySlotMeta`

One slot's factory metadata: its model name (`propertyName`, the key a config holds it under), its arity facts plus, for a registered slot,
`registered` and `optionDefault`.

### `packages/codegen/src/compiler/model/factory-map.ts::FactoryMapData`

The data the factory map is built from: shapes, forwards, field aliases, slots and variants.

### `packages/codegen/src/compiler/model/factory-map.ts::FactoryMapData::forwardsArguments`

The kinds whose factory forwards its arguments to another factory.

### `packages/codegen/src/compiler/model/factory-map.ts::FactorySlotMeta`

The metadata of one factory slot.

### `packages/codegen/src/compiler/model/shared.ts::forwardsTargetArguments`

Whether a node's factory forwards its arguments to its target.

### `packages/codegen/src/compiler/model/factory-map.ts::FactorySlotMeta::separator`

The separator a factory slot takes.

### `packages/codegen/src/compiler/model/factory-map.ts::FactorySlotMeta::blank`

True when the slot has a blank arm, so the factory's writes store the blank marker for `null`.

### `packages/codegen/src/compiler/model/factory-map.ts::FactorySlotMeta::delimiterRole`

The delimiter role of the slot the factory builds, when it plays one.

### `packages/codegen/src/compiler/model/factory-map.ts::FactorySlotMeta::preferenceOf`

The open token and facet the slot prefers to render with, when it has a preference.

### `packages/codegen/src/compiler/model/factory-map.ts::FactorySlotMeta::spellings`

The spellings of the slot's members, as the factory builds them.

### `packages/codegen/src/compiler/model/factory-map.ts::unbuilt`

Whether a kind has no builder of its own: a surface-hidden kind no alias shows, or a kind under a fold, which is built through its fold. `buildFactoryMap` gives such a kind no factory shape, fields or slots, and `collectVariantAdoptedBranches` no variant entry.

### `packages/codegen/src/compiler/model/interior.ts::NumberShape::complete`

Whether a number shape has every part it needs to read a number.

### `packages/codegen/src/compiler/model/interior.ts::DECIMAL_PARTS`

The decimal parts a number kind's slots can spell, in the order a spelling writes them: integer, fraction, exponent, marker, exponent sign. Each is a key of `PortableDecimalParts`. `numberSlotsOf` returns a kind's numeric slots in this order and refuses a numeric slot that is none of them.

### `packages/codegen/src/compiler/model/interior.ts::numberSlotsOf`

The slots a number kind's value is written from, for a kind whose slots spell a number (`spelledNumberShape`); none for any other kind. When the kind's builder takes no config, they are the slots of its lexed content's number spelling. When it takes a config, they are the numeric slots that spell their own base, or, with none, its lexed content's spelling or its base prefix and digits (`prefixedDigits`); two or more must each be a decimal part (`DECIMAL_PARTS`) and come back in that order, else the emit fails with `portable-vocabulary-mismatch`. The factory map stamps them, less the kind's options, as the slots' `valueSource`.

### `packages/codegen/src/compiler/model/interior.ts::prefixedDigits`

The base prefix and digits of a config kind that spells its prefix itself: the whole text has a prefixed integer shape, its interior opens with that prefix, and one slot holds digits of the base. Where the prefix is a choice of its own the answer is the prefix slot and the digits slot; where it is fixed text, only the digits slot, since the kind's template writes the prefix (java's octal `0`, before its digits and suffix). Empty for any other kind.

### `packages/codegen/src/compiler/model/render-options-rs.ts::idOf`

The catalog id of a kind. A kind with no entry or no id fails, naming the site that asked for it.

### `packages/codegen/src/compiler/model/shared.ts::classifyKindsForResolver`

```text
/**
 * Classifies a list of concrete kind strings into leaf kinds and branch kinds
 * for resolver dispatch.
 *
 * @remarks
 * Anonymous tokens have no factory binding and are skipped. Unknown kinds
 * (not in the node map) are treated as branch kinds, which go to a builder.
 *
 * @param expanded - Concrete kind strings (already deduplicated / supertype-expanded).
 * @param nodeMap - The assembled node map.
 * @returns Object with `leafKinds` and `branchKinds` arrays.
 */
```

#### body

```text
// Unknown kind — treat as branch so it goes to a builder
```

#### body

```text
// Anonymous tokens have no factory binding — no resolver
// dispatch, but they are still VALID union members: report
// them so the single-kind fast path can pass an already-built
// token UntypedNode through instead of auto-wrapping it into the
// primary branch's container.
```

#### body

```text
// 'list' shares 'branch'/'envelope'/'polymorph's from()
// dispatch — see isSlotBearingCompound's doc comment (shared.ts).
```

### `packages/codegen/src/compiler/model/from.ts::bareSlotKinds`

The concrete kinds a kind's bare-value slot admits (supertypes expanded; a list's transparent content kinds), or undefined when the kind takes no bare value.

### `packages/codegen/src/compiler/model/shared.ts::fromBareInput`

```text
/** What a kind's from() coercer accepts as its one BARE argument, beyond
 *  the kind itself and its config bag: `'value'` for a thin wrapper whose
 *  factory takes its sole slot directly (the 'direct' / 'forwarded'
 *  shapes), `'elements'` for a separated list, `null` for a config-bag
 *  builder. A slot's resolver calls the coercer with the slot's value as
 *  that single argument, so this is also what a slot referencing the kind
 *  admits — the types emitter stamps that slot's key on the kind's `NodeNs`
 *  row (its `Bare` argument) and `emitBranchFrom` gates its direct-call body on it, so
 *  the two surfaces cannot disagree about which kinds take a bare value.
 *  A sole MANY slot ('spread') is deliberately not here: its coercer hands
 *  the input to the strict factory unresolved. */
```

#### token interior

```text
A lexed kind with exactly one required text slot accepts a bare value for that slot, as a direct kind does:
`ir.charLiteral('a')` is content `a`. Whole-token text reaches a lexed kind only through the leaf registry, which
projects it through the token interior.
```

### `packages/codegen/src/compiler/model/shared.ts::transparentWrapperContentSlot`

```text
/**
 * A wrapper kind is TRANSPARENT when exactly ONE of its slots is required
 * (a singular content payload beside only-optional decoration — e.g.
 * parameters' `attributed_parameter`: optional attribute + required
 * content). Callers may hand the content directly; the consuming factory
 * wraps it. A single-slot kind IS the element — its factory may take a
 * direct value (text form), never qualifying. Returns the content slot,
 * or undefined when the shape doesn't qualify.
 */
```

```text
// ≥2 slots required: a single-slot kind IS the element — its factory may
// take a direct text value. See glossary.
```

#### body

```text
// A REAL wrapper decorates its content (≥2 slots, one required). A
// single-slot kind IS the element — its factory may take a direct
// value (text form), not a config object, so it never qualifies.
```

### `packages/codegen/src/compiler/model/from.ts::bareSlotOf`

The slot a kind's bare input fills: the sole slot for a direct/forwarded
compound, the element slot for a list, nothing for anything else.

### `packages/codegen/src/compiler/model/from.ts::bareNodeKindsOf`

The node kinds a slot of several kinds takes besides those it holds: the kinds of `nodePlacementsAt`. `undefined` for a slot of one kind, which wraps whatever its kind's own slot takes.

### `packages/codegen/src/compiler/model/from.ts::nodePlacementsAt`

The node kinds a slot takes besides those it holds, each with the one of the slot's kinds it is put into (`taker`). It is the one answer to where a node goes: the types, the routes and the generated placement functions (`emitters/place.ts`) all read it, so a builder, a setter and a parsed node's setter put a node into the same kind. At a slot that holds one kind, that kind takes the node. At a slot of several, the kind is chosen in this order:

1. the only kind that takes the node and writes nothing of its own (`kindsTakenAlone`);
2. the only kind that takes it bare (`kindsTakenBare`), if it takes it by the text it writes around it (`takesNodeBare`); if not, no kind takes the node;
3. the slot's declared default, when that takes it and holds no list;
4. the kind an array builds at the slot (`arrayKindAt`), when the node can be one of its items (`kindsTakenAsItem`): the node alone is then a list of one.
5. the slot's declared default again, when none of the slot's kinds takes the node itself and the default's own slot places it, at any depth (`kindsPlacedByDefault`): rust's `attributes: [x]` on a match arm is `#[x]`, a name inside a path inside an attribute.

The chosen kind's own slot places the node again, so both steps are asked here: a node for which no kind can be chosen, or that the chosen kind can't place in turn, is left out. TypeScript's assignment target is the second case, since a unary expression could go into an object pattern or a non-null expression, both of which a target may be. Where the slot holds a kind only in a narrower form, the form decides what it takes (`narrowerFormsAt`).

A word that a kind's slot holds as fixed text has no node, only a kind id (C#'s `cdecl` in `unmanaged [Cdecl]`, java's `default` label). At a slot that holds one kind, the words that kind takes (`wordsTakenBy`) are listed too, less the words the slot holds itself. A slot of several kinds takes no such word, as its builder doesn't.

Where the slot holds another kind of qualified name and none of its kinds takes the default one, a last placement turns the name into the slot's kind (`NodePlacement.renames`). It chooses no kind among several, so `bareNodeKindsOf`, which that choice reads, leaves it out.

### `packages/codegen/src/compiler/model/from.ts::takersAt`

`nodePlacementsAt` by kind: for each kind of node the slot takes without holding it, the slot's own kind it is put into.

### `packages/codegen/src/compiler/model/from.ts::formsPlacing`

The forms a slot holds a kind in (`ResolvedArms.forms`) that take a node of the given kind, or all of them where none does alone, as for a word. A slot that holds a list in two forms, one for names and one for numbers, puts each node into the form that takes it.

### `packages/codegen/src/compiler/model/from.ts::placedInside`

The kinds that the slot inside a kind places (`placedSlotOf`, `nodePlacementsAt`), followed through kinds that are the only one their slot holds. A slot of one kind takes them all: go's function body takes what its statement list does, down to a constant's spec. `entered` are the kinds already on the way, and a kind that folds a fixed word passes nothing on.

### `packages/codegen/src/compiler/model/from.ts::opensOnNewLine`

Whether a kind's rule begins with a layout token, python's indent before a block, so that what follows, a comment included, starts on a line of its own.

### `packages/codegen/src/compiler/model/from.ts::furtherItemsOf`

The placements a slot of several kinds gains from the lists inside its kinds. A kind that already takes an item of its list at the slot takes every item of that list that no other kind of the slot can hold: python's `else` takes an `if` as it takes a call. A kind that takes only its own body there gains nothing, so an expression among a typescript class's members never becomes a `static { … }` block.

### `packages/codegen/src/compiler/model/from.ts::wordsHeldAt`

The words a slot holds as fixed text, by the name of the kind each parses as.

### `packages/codegen/src/compiler/model/from.ts::wordsTakenBy`

The words a kind takes alone by their kind id: those held (`wordsHeldAt`) by the slot a node would go to (`placedSlotOf`), and where that slot holds only one other kind, the words that kind takes. A kind that folds a fixed word takes none: it is taken only as itself, as `kindsTakenBare` says of its nodes.

### `packages/codegen/src/compiler/model/from.ts::soleFormsAt`

The only kind a slot holds, as the forms of it the slot takes, or the kind itself where it takes it whole. Empty for a slot of several kinds or of a leaf.

### `packages/codegen/src/compiler/model/from.ts::NodePlacement`

One kind of node a slot takes though it doesn't hold it (`kind`), and the slot's own kind it is put into (`taker`). `takerWithLeading` is the list the node goes into instead when it has leading trivia: it is set where the list opens on a new line and its items take the node, while `taker` keeps the node on the line it opens on. Python's `while a: foo` is such a slot: a comment before `foo` ends that line, so `foo` would stand outside the loop. `renames` marks the one placement that puts nothing around the node: a qualified name of the grammar's default kind, which the taker, another kind of qualified name, is built from again (`name-text.ts::nameChangeAt`). `nodePlacementsAt` lists the placements.

### `packages/codegen/src/compiler/model/from.ts::opensAndCloses`

Whether the kind's rule starts and ends with fixed text, as a string between its quotes. Such a kind has a place inside it even with nothing there, also where no comment can stand in it.

### `packages/codegen/src/compiler/model/from.ts::placedSlotOf`

The slot of a kind that a node or a word put into the kind goes to: the slot its builder fills from a bare value (`bareSlotOf`), the content slot of a kind that adds no text of its own (`heldContentSlot`), else the one slot its items repeat in. `undefined` for a kind that takes neither alone. That includes a kind with one required slot whose builder takes no bare value and which writes more than that slot: typescript's `import_attribute` would turn the word `with` into `with {}`.

### `packages/codegen/src/compiler/model/from.ts::itemSlotAt`

The slot the items of an array given at `slot` go to: the slot itself where it repeats, otherwise the repeated slot of the list the array builds there (`arrayKindAt`), through the kinds above that list. `undefined` where the slot takes no array.

### `packages/codegen/src/compiler/model/from.ts::kindsTakenAround`

What a kind takes when it is the only one a slot holds: a list its items, any other kind the node its content slot takes, or one it takes without writing anything of its own. A form folded into its kind is a list where that kind is: java's `method_reference` holds `type_arguments` only in its non-empty form.

### `packages/codegen/src/compiler/model/from.ts::kindsTakenAlone`

For each kind, the node kinds it takes without writing anything of its own: what prints is the node's own text. It must hold all the way down, so a kind that takes a node through a second kind counts only if that one writes nothing either. C#'s `constant_pattern` takes a conditional expression only as a parenthesized one, so the parentheses rule it out there. A kind writes nothing when its render rule has no text outside its slots once only its content slot is filled; a layout token (a line break, an indent) is not text, and a list counts when one item needs no separator. The content slot is `bareContentSlot`, so a kind with optional slots beside its content counts though its own builder takes no bare value.

The model asks it to choose a slot's kind for a node or a text. The coercer has the same answer as code for a text (`_takesAlone`); for a node it calls the slot's placement function.

### `packages/codegen/src/compiler/model/from.ts::takesNodeBare`

Whether a kind of a slot takes a node nobody named that kind for, by the text it writes around the node. It does where that text is

- nothing else a caller could have meant, because the slot holds one kind, or the grammar declares the kind the slot's default;
- marks on both sides, none of them a word (`( … )`, `${ … }`);
- text that every other kind of the slot starts, or ends, with as well: the `:` of a typescript return type. Where the text is a mark, a kind that is only a fixed word is left out of the comparison, since no node goes into it: java's modifiers hold `native` beside the annotations.

Everything is read from the kinds' normalized rules (`writtenBy`); no slot or kind is listed. It is asked of the one kind that can hold the node, after that kind is chosen (`takerOf`), so a node that several kinds can hold stays refused: leaving out the kinds that refuse it first would put C#'s `b` in `a?…` into `[b]`, because `.b` is out.

### `packages/codegen/src/compiler/model/from.ts::writtenBy`

What a kind always writes, in order: its fixed texts as strings, and each slot it writes as that slot. An optional part gives its slots and no text; a choice gives the arm that writes text, where one does. A layout token is no text.

### `packages/codegen/src/compiler/model/from.ts::kindsRefusingBareNodes`

The kinds of a slot that could hold a node but take it only where the caller names them (`takesNodeBare`). Stamped on the slot as `refusesBare`.

### `packages/codegen/src/compiler/model/from.ts::addsNoText`

Whether a kind writes nothing but what it holds: a compound with one content slot, every other slot optional, whose rule writes no fixed text, or a separated list that writes one item without a separator. Such a kind can't be told from its content by its text, so it takes a node bare wherever it alone can hold it (`takesNodeBare`), an array at a slot reaches the list inside it (`shared.ts::defaultArrayKind`), and a claim that fixes its content's text fixes its own (`overlays/portable/build.ts::portableBuildTable`).

### `packages/codegen/src/compiler/model/from.ts::kindsTakenByDefault`

What a kind takes when it is a slot's declared default and nothing else decides: everything it takes bare, with or without text of its own, and what the one kind it holds takes in turn: the text of a name goes through rust's `attribute_item` into its attribute's path. It is empty for a kind that holds a list, because such a default says which kind an array builds. A lone node goes there as the array's one item, by the step after this one (`kindsTakenAsItem`).

### `packages/codegen/src/compiler/model/from.ts::kindsTakenBare`

The kinds a node may have to go into `kind` bare, by whatever steps its own slot takes. For a kind of the grammar it is what the model stamped (`bareAccepts`); for a narrower form of one it is worked out from the form's own slots and kept per node map, since a form takes less than its kind.

A kind that folds a fixed word (`foldsFixedWord`: java's `qualified_this`, typescript's `for_declaration_var_kind`) takes nothing bare. A lone node can't say whether the word is there, so taking it would add or drop the word without a trace.

### `packages/codegen/src/compiler/model/from.ts::kindsTakenAsItem`

The kinds a node may have to be one item of the list `list` builds, following each kind on the way down to where the node is held. It is the last step of placing a node (`nodePlacementsAt`), so a node counts only if every slot on that way can choose a kind for it. The generated `_takesAsItem` holds the same answer as code.

### `packages/codegen/src/compiler/model/from.ts::wrapsChildren`

Whether a kind can be built from its children alone: a list, or a kind whose factory takes them directly (`classifyChildFactorySurface`). Hidden kinds that users never see, kinds folded into another, and kinds without a factory are left out. `shared.ts::isWrapChildrenKind` adds that the kind has an id.

### `packages/codegen/src/compiler/model/from.ts::arrayKindAt`

The kind an array builds at a slot: the slot's only kind with a structure, or its declared default where there are several, if that kind takes an array. A kind takes one when what its builder holds is a list, when its only slot repeats, or when its only slot takes an array in turn. `undefined` where an array says nothing: the types refuse it and the build throws.

This is the one place that decides it. The loose types, the coercers, the setters and the empty-array rule all ask here, so a setter takes the arrays its builder takes and no others. A slot that holds one list among kinds of equal rank has no array kind, though only one of them could be built from items: at python's type slots that kind is the union type, so `[a, b]` would mean `a | b` without anyone having said so.

### `packages/codegen/src/compiler/model/from.ts::arrayFormAt`

The form the slot holds its array kind in, when that form takes fewer items than the kind does. `undefined` where the slot holds the kind whole, or in a form that takes every item. The types ask it so that an array offers the items the form can hold (`types.ts::bareArrayType`).

### `packages/codegen/src/compiler/model/from.ts::defaultArrayKind`

`arrayKindAt` for the slot's declared default only. The loose types ask it to write `BareArray` for a slot whose default the interface can't show; at a slot with one kind that has a structure, the types find the arrays by themselves.

### `packages/codegen/src/compiler/model/from.ts::ResolvedArms`

What placing a value at a slot goes by: the kinds the slot holds, sorted into leaves and kinds with a structure, the declared default, the kind an array builds there (`list`), and the narrower forms the slot holds some kinds in (`forms`). `armsOf` reads it off a slot.

### `packages/codegen/src/compiler/model/from.ts::heldOrFound`

An answer about a slot or a kind, worked out the first time it is asked for a node map and kept for it (`HeldPerNodeMap`). Every kept answer is a question with nothing else in it. Where a walk down has already entered some kinds, the answer depends on them, so it is worked out and not kept (`placementsWithin`). The node map must be complete by the first question, as it is when the node model is written and in every emitter.

### `packages/codegen/src/compiler/model/from.ts::armsOf`

The facts a slot places a value by (`ResolvedArms`). The slot of a list's items is read the same way as any other, so a node is placed by one rule at every level.

### `packages/codegen/src/compiler/model/from.ts::narrowerFormsAt`

The kinds a slot holds only in a narrower form, each with the forms, whether it names them itself or through a supertype: an embedded field of go's holds a pointer type only as the form that may stand there, and a rust macro's matcher holds its token trees only as the forms with matcher tokens in them. Such a form takes less than its kind, so what the slot takes bare is asked of the form. A kind the slot also holds whole is not listed.

### `packages/codegen/src/compiler/model/from.ts::holdsList`

Whether a kind is made of items: a list, a kind with a repeated slot, or one that holds only such a kind.

### `packages/codegen/src/compiler/model/held-lists.ts::hoistedListKind`

The kind a hoisted list slot builds through. It is the chain's last wrapper when that wrapper builds from items (`buildsFromItems`); otherwise it is the kind an array builds at the chain's last slot (`from.ts::arrayKindAt`), when that builds from items, and the slot's other kinds are forms seated as they are. `forms` lists them only where the wrapper's own slot holds several kinds; without them the wrapper's own setter takes the items. It also returns the slot that holds that kind (`holder`), whose own words are set whole too, as C#'s `managed` is where the slot otherwise holds a list, the wrappers around the kind, and those of them that can be built without the list (`emptied`). `undefined` when nothing on the chain builds from items, when the items are wrapped already, or when an array builds nothing at the last slot. The builder refuses an array there, so the setter takes a node: typescript's class heritage holds an `extends` clause or an `implements` list, and reading items as the list would lose the clause.

### `packages/codegen/src/compiler/model/held-lists.ts::listKindAt`

The kind an array builds at a slot that holds one value, when that kind builds from items (`buildsFromItems`). A hoisted slot's setter and a draft's slot build this kind from an array.

### `packages/codegen/src/compiler/model/held-lists.ts::HoistedList`

What `hoistedListKind` finds: the list kind (`kind`), the slot that holds it (`holder`), the wrappers around it from the outside in (`wrappers`), those down to the first that can do without what it holds (`emptied`, `undefined` where each needs it), and the other kinds `holder` holds (`forms`).

### `packages/codegen/src/compiler/model/held-lists.ts::itemsWrapped`

Whether a slot's wrapper chain has a list above its last kind, so that the items are wrapped one by one and the chain's end is not the list.

### `packages/codegen/src/compiler/model/held-lists.ts::buildsFromItems`

Whether a kind's builder takes a list's items: it is a list kind, or its raw factory spreads its children into its sole slot and that slot repeats. A list slot's setter builds such a kind. `listSlotTargets` and `hoistedListKind` use it to find that kind, so a slot that holds a block or an argument list takes the items just as its list slots do.

### `packages/codegen/src/compiler/model/held-lists.ts::holdsOwnKind`

```text
Can the kind's one config slot hold the kind itself: its own kind is among the kinds the slot holds,
expanded through supertypes, or the slot holds a child whose elements the builder takes and those
elements admit it. That child is a list (`tuple` through `collection_elements`), or the one kind the
builder forwards to when that kind is built from its spread elements (typescript's parenthesized
sequence through `sequence_expression`). For such a kind a single argument of its own kind is ambiguous between the
node itself and a value of the slot, so its coercer has no own-node short circuit and no re-spread of
the node's elements: the argument is resolved as the slot's value, and the call wraps it
(`await(awaitNode)` is `await await x`, `array(arr)` is `[[…]]`). A list that cannot contain itself
(`arguments`) is not selected and keeps taking its own node as its elements. A kind with several
config slots is not selected either: its argument is a config object, which a node is not.
```

### `packages/codegen/src/compiler/model/held-lists.ts::chainReadsAsList`

Whether a hoisted slot reads as a list, so that it reads `[]` where the wrapper is there and holds nothing: the slot is multiple, its last wrapper slot admits a list kind, a hop is a list or holds one, or the last wrapper slot may be empty and an array there builds a list (`arrayKindAt`). The last covers a list with no choice of its own at an end, which is stored as an envelope and not as a list kind: java's `()` reads `[]`, as typescript's does, whose parameter list may end in a comma.

### `packages/codegen/src/compiler/model/held-lists.ts::nestsInArray`

Whether a list node that is an array's only item is an item of the list the array builds, not that list itself. It is where the list can hold one of its own: directly (`holdsOwnKind`), or through an item kind that adds no text. Go's `{3}` without a type (`elided_literal_value`) goes into `{{3}}` through `literal_element`, which writes nothing; python's `{'a': 1}` could be held only as `{**{'a': 1}}`, so there the array stands for the list. A list that needs two items can't have the node as its only one.

### `packages/codegen/src/compiler/model/held-lists.ts::aloneInArray`

The kinds whose node, alone in an array, stands for the list the array would build: `[<list>]` at a slot that holds the list is the list, not a list with a list in it. They are the list kind itself, and, going down, the list its one content slot holds. A kind that can hold one of its own is left out (`nestsInArray`): in java, `body: [<Block>]` is a block in a block. `spread` says that the array holds the arguments of the kind's builder, which gives a node of its own kind back, so that the kind counts too. That is so where a setter takes the items as its arguments, and where a config builder hands the array on (`configTupleSeatsOf`). Without it only the kinds under a kind built from its content count.

The builders follow the same rule through their coercers, so a setter and a builder read such an array alike.

### `packages/codegen/src/compiler/model/spliced-envelopes.ts::splicedDisplayOf`

The envelope a spliced slot shows: its spliced envelope (`splicedEnvelopeOf`), or, for a copy folded into its source envelope, the source (`foldedInto`). A folded copy is never a node of its own, so the run-time admission and the kinds a slot admits name the source.

### `packages/codegen/src/compiler/model/from.ts::soleKindOf`

The node of the one kind a slot holds, `undefined` for a slot of several kinds or of a token.

### `packages/codegen/src/compiler/model/from.ts::heldContentSlot`

The slot a holder fills through a kind whose own builder takes no bare value: the one required slot beside optional ones, when the kind writes nothing of its own (python's `dotted_name`, through `name`). The kind's type row names it as `HeldBare`, and the coercer puts the value under its key (`_asContent`). `undefined` for a kind whose builder takes the value itself, and for one that would write more than the value.

### `packages/codegen/src/compiler/model/from.ts::kindsTakenByContent`

What the content slot of such a kind (`heldContentSlot`) takes beyond `kindsTakenAlone`: nodes that a kind further in writes something around. It counts only where the kind is all a slot holds, since the node then has nowhere else to go: C#'s `positionalPatternClause(call)` puts the call into a subpattern, whose pattern takes it as a constant in parentheses. A content slot that holds one kind takes what that kind takes in turn: go's `import_spec_list_group` holds only `import_specs`, so the text of a raw string goes through it into a quoted import.

### `packages/codegen/src/compiler/model/from.ts::directSlotOf`

The slot whose value a config-shaped kind's loose builder takes in place of the config: the one slot the grammar requires. A slot of fixed text doesn't count, nor does one the kind's default form pins. A kind that requires more slots has none, also where defaults fill the others, since the config's type asks for them. A slot that holds the token the kind opens or closes with is never it (`delimiterSlots`), and neither is one of a kind that reads its own text, where a text already means the whole literal.

It is no part of `bareSlotOf`: that names what a slot holding the kind takes for it, and this is about a call of the builder alone. The loose emitter and the types emitter both read it, so the builder and its `Loose` type agree.

### `packages/codegen/src/compiler/model/from.ts::bareContentSlot`

The slot a bare value fills in a kind: the slot its bare input names, else the content slot of a transparent wrapper, which hands the content to its consuming factory.

### `packages/codegen/src/compiler/model/from.ts::bareAcceptClosure`

For every from-emitted kind that takes a bare input, the kind NAMES that input
admits, transitively — a wrapper admits its slot's kinds, a list its elements',
and a wrapper over a list that list's elements. One closure feeds both tables
that need it: `_BARE_ACCEPTS` derives ids from these names, and
`_STRING_CAPABLE_BRANCHES` adds the kinds whose closure reaches a leaf-registry
kind. Names rather than ids because only one of the two consumers wants ids,
and a name is what the model actually carries.

An admitted enum contributes its member kinds as well as itself: a wrapper
whose slot reaches `predefined_type` accepts a bare `string_keyword` id, so
a member id given at a parent slot that admits only the wrapper is hoisted
through it (rule 5) exactly as a node would be, instead of reaching the
node unwrapped.

A slot that holds a kind under a fold is walked through the kind it holds (`compiler/model/node-map.ts::foldedKindOf`), not the fold's display: go's embedded field holds `pointer_type` by its copy, whose `type` admits only a type name, so a bare input reaches `identifier`, `qualified_type` and `generic_type` through it, not every type a `pointer_type` takes, and a bare `[]int` is not wrapped into a pointer the field doesn't take.

#### list elements through a transparent wrapper

A list's admitted kinds are its content slot's kinds plus, when that slot holds exactly one kind that is a transparent wrapper (`transparentContentKindNames`), the wrapper's own required slot's kinds. A list of `_attributed_field_declaration` therefore accepts a bare `field_declaration`, and a slot that holds the list (or a forwarding envelope over it) takes one element on its own, the same as an array of one.

### `packages/codegen/src/compiler/model/from.ts::slotResolverKinds`

A slot's resolver kinds: its kind names expanded through supertypes (`expandAndDedupeContentTypes`) and split into leaf, branch and token kinds (`classifyKindsForResolver`). `SlotFunctions` works out a slot's function from it, and the overlap tool reads a slot's text candidates from it.

### `packages/codegen/src/compiler/model/from.ts::transparentEnvelopeTextLeaves`

The text leaf kinds a bare string reaches through an envelope that adds no text of its own: an alias envelope, or a surface-hidden envelope (hidden storage the parser shows under an alias, such as typescript `_lhs_expression`), with a coercer and one slot, whose leaves are that slot's `slotResolverKinds` leaf kinds. Any other node reaches none: an envelope with fixed text (`array`, `await_expression`) would wrap a bare string in text the author never wrote. The coercer's `_ENVELOPE_TEXT_LEAVES` table and the node model's `textLeavesThrough` both read it.

### `packages/codegen/src/compiler/model/shared.ts::transparentContentKindNames`

The kinds a list admits at its content slot: the slot's own kinds and, when there is exactly one and it is a transparent wrapper, the kinds of the wrapper's required slot. The bare-accept closure reads it so a list takes an element the wrapper would have built.

### `packages/codegen/src/compiler/model/node-map.ts::RecordFacts`

The record's facts the surface pass writes on a node, apart from its surface. `bareAccepts`: the kind names the kind's `from` takes bare, undefined when its `from` takes no bare input (an empty set is a kind that takes one and names none). `textLeavesThrough`: the leaf kinds a text reaches through a transparent envelope, empty for every other kind. `interiorPart`: the name of a compound's one interior part when it has exactly one and that part is not a flag.

### `packages/codegen/src/compiler/model/node-map.ts::VocabularyClaim`

One path of the vocabulary a kind claims in its language's bindings, under the vocabulary's own name for it. `text` is the text of the kind the claim holds for, where it holds for one alone (rust's `boolean_literal` that reads `true`), and `value` the value the bindings set. `tokens` are the tokens the claim's pattern names, and `slots` the grammar's names of the slots the bindings capture under another name: typescript's `object` as `qualifier`. `default` is set on the one kind a structure of the path builds on its own: the kind whose claim has the name of the path's default form (`vocabulary.ts::isDefaultForm`), or the only one that claims the path. A kind that takes the claims of another, such as a folded copy, never has it.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::stampClaims`

Writes the paths a kind claims, once (`bindings/stamp-claims.ts::stampClaims`). A second write throws.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::claims`

The paths the kind claims, so what it means. Empty for a kind that claims none, in a grammar without bindings, and before the generator has read them, which it does before it writes the direct API.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::stampRecordFacts`

Writes a node's record facts once. A second write throws.

### `packages/codegen/src/compiler/model/shared.ts::FromBareInput`

What a bare argument to a kind's `from` is: the one value, or the elements of the one list.

### `packages/codegen/src/compiler/model/shared.ts::bareValueSlot`

The slot a bare value fills: the direct factory slot, or a lexed kind's content slot.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::defaultDelimiter`

The grammar's declared default for a separated list's `<slot>_delimiter`
site, else `Delimiter.None`, as a `Delimiter` member. It is the same fact the
render table's default is made from. A list factory does not stamp it: a list
built without a delimiter leaves `_delimiter` unset, and the render takes the
default from the options table, the one channel for preference defaults. The
node model records it for tools that compare a list's delimiter with its
default.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::stampSurface`

Writes a node's surface once. A second write throws.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::builderPath`

The path from `ir` to the builder for this kind, undefined when no builder exists. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::builderPathAlternates`

Every other `ir` path that builds this kind, present only when there is one. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::exported`

Whether the `ir` plan exports the kind. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::bareAccepts`

The kind names the kind's `from` takes bare, or undefined (`RecordFacts`). Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::textLeavesThrough`

The leaf kinds a text reaches through this envelope (`RecordFacts`). Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::interiorPart`

The one interior part's name, or undefined (`RecordFacts`). Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::chain`

The slot's wrapper chain, undefined when the slot is not hoisted through one. The surface pass writes it; a read before that throws.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::stampChain`

Writes a slot's chain once. A second write throws.

### `packages/codegen/src/compiler/model/node-map.ts::SlotFactoryFacts`

The factory facts a slot holds. `valueSource`: the slot's value spells the number its kind's factory takes. `blank`: a registered choice slot that may be left empty.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::stampFactoryFacts`

Writes a slot's factory facts once. A second write throws.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::valueSource`

Whether the slot supplies its factory's value. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::blank`

Whether the registered slot may be left empty. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::factoryShape`

How the kind's factory takes its input, undefined when the kind has no factory. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::forwardsTo`

The kind a forwarded factory builds through. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::forwardsArguments`

Whether a forwarded factory passes its target's arguments through. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::factoryFields`

The factory's field names, when it has them. Throws before the surface pass.

### `packages/codegen/src/compiler/model/factory-map.ts::optionDefaultOf`

A registered slot's default as the factory takes it: the spelling text for a spelling option, otherwise the arm's kind id. A delimiter slot has none.

### `packages/codegen/src/compiler/model/surface.ts::stampSlotFactoryFacts`

Writes each slot's factory facts from the factory map. A slot held by two kinds is written once, holding a fact when either kind's factory reads it. A kind with factory slots and no factory shape is an error.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::shownAs`

The display names a node of this kind is shown as besides its own, sorted, undefined when it has none. Throws before the surface pass.

### `packages/codegen/src/compiler/model/shared.ts::classifyChildFactorySurface`

```text
/**
 * `classifyChildFactorySurface` is module-private on purpose. It answers
 * one structural question — does this kind construct from children, and
 * if so by spread or directly — and four unrelated decisions used to read
 * that single answer:
 *
 *   factoryTakesSpreadChildren   factories.ts: does the factory take
 *                                positional element args?
 *   fromEmitsChildrenCoercer     from.ts: emit the children-taking
 *                                coercer rather than the field-carrying one?
 *   fromForwardsToChildFactory   from.ts: may this target's factory be
 *                                forwarded to?
 *   testConstructsWithChildren   test.ts: may a generated test construct
 *                                this with children?
 *
 * They agree today, and each is a one-line delegation because of that.
 * The names exist so they can stop agreeing: widening the shared
 * classifier for one consumer used to re-shape the other three silently —
 * narrowing it once left no kind an array builds and broke array auto-wrap at
 * runtime, and re-broadening it moved named kinds into the child coercer
 * and cost them their dual-surface tolerance. A consumer whose question
 * changes now edits its own predicate.
 *
 * `isWrapChildrenKind` and `emitsFieldResolvers` are the same pattern,
 * already named for their questions before this split.
 */
```

#### body

```text
A 'direct' sole slot whose values are all AssembledEnum kinds takes its value
directly; it is not a compound child to construct.
```

### `packages/codegen/src/compiler/model/shared.ts::factoryTakesSpreadChildren`

```text
/** Does this kind's factory take positional element args? Delegates to the module-private `classifyChildFactorySurface`;
 *  named separately so this consumer's answer can change without
 *  re-shaping the other five. */
```

### `packages/codegen/src/compiler/model/shared.ts::soleSlotFacts`

```text
/** Cardinality facts of a compound's structural sole slot, or `null` when
 *  the kind has zero or two-plus slots. */
```

`multiple` is whether the sole slot stores a list (`isListStorage`), so a sole count slot is not multiple.

### `packages/codegen/src/compiler/model/factories.ts::FieldCarryingNode`

```text
// ---------------------------------------------------------------------------
// Field-carrying factory (branches, groups, polymorph forms)
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/compiler/model/factories.ts::constructorHolderOf`

The kind `constructorTargetKind` reaches, with the slot that holds it. The slot is found by taking each step of the forwarding chain through what the slot before it holds (`wrapper-chain.ts::heldSlotOf`), so where a slot holds a copy of a wrapper whose list is narrowed, the holder is the copy's own slot and the list's items are read as the copy holds them.

### `packages/codegen/src/compiler/model/factories.ts::constructorTargetKind`

```text
/**
 * The kind whose constructor arguments a form constructor takes: a
 * forwarding factory (see `forwardedTargetKind`) hands its target's
 * arguments straight through, transitively.
 */
```

### `packages/codegen/src/compiler/model/factories.ts::forwardedConstructorTarget`

The kind a field-carrying factory forwards its argument to, when its strict builder is a forwarding wrapper: the node takes a direct value (`directParamType`), `forwardedTargetKind` names a target, the target has a catalog entry, the target's constructor does not resolve (`constructorTargetKind`) to a pattern leaf, and the target is not a hoisted config-shaped group (which splices through its seat instead). `emitFieldCarryingFactory` emits the forwarding overloads exactly when this answers a kind; `listSpreadTarget` reads the same answer.

A chain that ends in a pattern leaf forwards nothing, because that leaf's constructor takes text (or a number, for a numeric leaf) and a strict builder takes no text: building a leaf from a scalar is coercion, and the loose entry does it. Such a kind's strict builder takes the built leaf only, and refuses bare text at run time (`rejectBareText`).

### `packages/codegen/src/compiler/model/factories.ts::restForwardTarget`

The forward target of a kind whose constructor chain ends in a kind built from its elements (factory shape `elements` or `spread`), whatever the kind's own registered slots.

### `packages/codegen/src/compiler/model/factories.ts::listSpreadTarget`

The forward target of a kind whose strict builder accepts the spread of the child it wraps (`parameters(a, b)` for `parameters` → `parameters_elements`, `string(a, b)` for `string` → `string_content`): `forwardedConstructorTarget` names a target whose constructor chain ends in a kind built from its elements, a list or a compound with one multiple slot (factory shape `elements` or `spread`), and the kind registers no spelling slot (a spelling wrapper forwards only its first argument). The strict wrapper, the loose coercer's spread overload (`emitBranchFrom`), and the `BuildArgs` / `LooseArgs` tuples (`fieldCarryingBuiltTypeSurface`) all read this one answer, so the loose surface accepts at least what the strict one does.

### `packages/codegen/src/compiler/model/polymorphs.ts::collectPolymorphWires`

The wire sets the polymorph overlay emits: per parent, the arm routes the model settled (`armRoutesOf`: the parent's key, its filtered sub-factories and alias wires) plus the seats this walk adds — flatten seats (`flattenSeatsOf`), elements seats (`emittedElementsSeats`), tuple seats and the seats a forwarding owner takes from the kind it forwards to (`forwardedSeatsOf`: a list, or a compound that spreads its one repeated slot, as rust's `impl A + B` does, so `abstractType({ trait, parameters })` builds `impl Fn()`) — and the traversal order (children, seat groups and alias children before their parent, DFS post-order). Consumed by `emitPolymorphsOverlay` AND by the generated-test emitter (`test.ts::emitSubFactoryTests`), so a test is emitted exactly for the wires that exist; the test emitter passes `silent` so diagnostics print once. The decisions the model recorded print here, as each parent is visited: a shared-key sub-factory, seated rather than merged, as a note on stdout; an ambiguous sub-factory or a context-mismatched arm, which the generated API omits, as a warning on stderr, so a quiet regen still shows it. The emit pass computes the wires once and hands the same map to the types emitter (seated rows) and to `emitPolymorphsOverlay`; a caller that runs outside that pass (`emitTypes`, the node-model and generated-test emitters) computes its own with `silent`.

A parent enters the map when it has subs, alias forms or seats: a parent with a seat and no subs still enters, because the seat rewrites its `strict`.

An alias wire's child visits before its parent too, like a seat's group. `variantRouteOf` reads whether the child's entry is already emitted when the parent's route is written. A child emitted later would leave its route as a bare `{ strict, coerce }` pair and its own entry unreferenced.

The wires also carry the node map, the flattened variant parents by kind, and `routes`, the arity of every rendered arm path, which the emitter fills in chunk order and `routeArity` reads.

### `packages/codegen/src/compiler/model/polymorphs.ts::nestingArmOf`

Where a nested arm sits: under the direct arm reaching the same child, at
the keys the child spells for the entry it forwards to. A variant minted
inside another variant's rule is spelled inside it,
`ir.visibilityModifier.public.scope.path`, never a flat `path` that reads
as its sibling. When the child's entry is itself nested, the keys are the
child's emitted path to it (`emittedArmPath`), so the parent's namespace
mirrors the child's at every depth; otherwise the key is the child's own
arm name. A nested arm whose child no parent arm reaches stays flat, and a
clash on the short key falls back to the flattened name.

### `packages/codegen/src/compiler/model/polymorphs.ts::emittedArmPath`

How an arm is spelled on its emitted entry: its own name at the top, or its
host's name followed by the keys it nests under, one per level, however deep
(`nestingArmOf`). Every reader of an arm's spelling goes through this — the
child references inside the overlay, the seat stamps in the node model, and
the generated per-kind tests — so no second derivation can drift from what was
emitted.

The overlay's mount loop places arms in two passes — every emitted arm is
built first, then each nested arm attaches under its host — so nesting does
not depend on the order the derivation listed the arms in. A host that
appears after an arm it hosts (python `case_pattern`'s `negative` after the
`integer` and `float` it hosts) still receives them.

### `packages/codegen/src/compiler/model/shared.ts::SoleSlotFacts`

The facts of a node with one sole slot.

### `packages/codegen/src/compiler/model/factories.ts::CoOptionalBranch`

The optional branch of a kind that has no group node to seat it, in the keys the config rows name: `keys` are the config keys the branch holds, `needed` the ones the branch needs to be present (a required slot of the branch that is not an option), and `options` the options the branch holds (the marker of a float's exponent).

### `packages/codegen/src/compiler/model/factories.ts::coOptionalBranchOf`

Reads a kind's `coOptional` stamps into its `CoOptionalBranch`, or `undefined` when no slot carries one. The stamps must name one branch and the branch must have a required config slot, since that slot is what tells it present from absent; a kind that fails either throws, rather than leave its row untyped. `fieldCarryingBuiltTypeSurface` wraps the kind's config rows in `CoOptionalRows` from it, and the polymorph overlay seats the kind's builder (`composeBranch`) from it, so the row and the table entry read one answer. A branch on a builder that spreads, forwards or leads with options throws too, since no row of those wraps.

### `packages/codegen/src/compiler/model/factories.ts::coOptionalBranchOfNode`

The optional branch of an assembled compound, read from the `coOptional` stamps on its own slots (`coOptionalBranchOf`), or `undefined` when no slot is stamped. The wrap emitter's `$with` setters, the builders' setters and the type emitter's branch hint all read the branch through it, so a setter that clears the branch's required slot, the node's present and absent shapes and the builder rows agree on one set of keys. A node whose stamps name more than one branch, or a branch with no required config slot, throws a shape failure at emit time.

### `packages/codegen/src/compiler/model/factories.ts::exclusiveArmsOf`

The arms of a kind's one required choice of arms, read from its slots' arm stamps: the config keys of every arm, and, for each of the choice's `armCount` arms, the keys it holds and the keys it requires, so an arm that holds no slot is a row with no keys. Arms with the same keys and required keys collapse to one. It answers undefined when no slot is stamped, and when the arms do not differ (`common/src/arms.ts::armsDiffer`) in the keys they hold other than flags (boolean storage) or in the keys they need, because arms that differ only in flags cannot be told apart by a config. Arms that hold the same slots but need different ones keep their rows: only the needed keys tell them apart, and they refuse a build that fills none of them. It throws for slots stamped by two choices, and for an option slot an arm holds, rather than leave the row untyped. The builder's `BuildArgs` and `LooseArgs` wrap their rows in `ArmRows` over this fact, and the kind's structure row records it for the runtime check (`armRowsOf`).

### `packages/codegen/src/compiler/model/factories.ts::exclusiveArmsOfNode`

`exclusiveArmsOf` for a node's own slots; undefined for a node with no slots and for a list. The overlay emitter reads it to give a kind whose config is one config per arm a seated table entry, so the entry's row is the kind's `BuildArgs` or `LooseArgs`.

### `packages/codegen/src/compiler/model/factories.ts::factoryArgumentsOf`

Which slot a field-carrying factory's arguments come from, read from the model alone: the spread slot (`spreadFacts`), or else the one direct slot (`singleField`). Neither means the factory takes a config.

### `packages/codegen/src/compiler/model/factories.ts::takesDirectParam`

Whether the factory takes one value of its own: one spread child that is not a list, or a direct slot. It is the question `constructorTargetKind` asks before following a forward, and answers it without printing a type.

### `packages/codegen/src/compiler/model/factories.ts::forwardedDirectKind`

The kind a builder that takes one value of its own hands its arguments to (`forwardedTargetKind`), or `null` where it takes a config or items, or forwards nothing. `constructorTargetKind` follows it from kind to kind, and the emitter's `constructorKindsOf` follows it through the copies each slot holds.

### `packages/codegen/src/compiler/model/factories.ts::FormArguments`

What a form takes, by the slots it leaves: a `config`; the items of its one list slot (`spread`); the value of its one slot (`direct`); or that value or the arguments of the builder of the one kind it holds (`forwarded`, with that kind as `target`).

### `packages/codegen/src/compiler/model/factories.ts::formArgumentsOf`

The arguments of a form that leaves the given slots. It asks `configFactoryShape`, the classification a kind with those slots has, so a form that leaves one slot is called as a kind with that one slot is. A kind that takes options cannot hand on another builder's arguments, since the options would follow them, so there a forwarded slot is a direct value. It is one too when the held kind has a config key of the slot's own name: an object with that key could then be either config, and only the held node, or its config with a `$type`, says which. A form that leaves only a list on a kind that takes options is refused (`form-items-beside-options`): items and options have no typed order there.

### `packages/codegen/src/compiler/model/refine-forms.ts::SlotPin`

One slot a form sets, with the stored value it sets it to.

### `packages/codegen/src/compiler/model/refine-forms.ts::BuilderForm`

A form of a kind's builder: its name, the slots it sets (`pins`) and the config slots it leaves to the caller (`residual`). Both a form declared with `refine()` and one named after a token (`tokenFormOf`) are this.

### `packages/codegen/src/compiler/model/refine-forms.ts::declaredFormsOf`

The forms a kind declares with `refine()`, with each selection resolved to the slot and the stored value it sets. A choice in a field names its slot by the field; a choice in no field names it by the id of the rule that leads to it, which the slot keeps in `sourceRuleIds`, so such a choice needs no field and the grammar stays as it is. A selection whose slot or value the model does not have is refused as `refine-config-invalid`.

### `packages/codegen/src/compiler/model/refine-forms.ts::defaultFormOf`

The declared form a bare builder takes when the caller gives none of the slots it sets, or `undefined` when the kind declares no default. A default that sets nothing is refused.

### `packages/codegen/src/compiler/model/refine-forms.ts::pinnedPropertiesOf`

The config keys of the slots a form sets, in slot order.

### `packages/codegen/src/compiler/model/refine-forms.ts::defaultSoleSlotOf`

The one slot a kind's default form leaves, when it leaves one that is taken as a value, items or a forwarded kind; `undefined` otherwise. A kind that has it gets a seated bare builder that takes the slot's value beside its config.

### `packages/codegen/src/compiler/model/refine-forms.ts::formDefinedProperties`

The config keys any declared form of a kind sets. The node has no `$with` setter for them, because a change of form is a new build.

### `packages/codegen/src/compiler/model/polymorphs.ts::PolymorphWires::bundledKinds`

```text
/** Kinds the bundle exports, so their overlay entry carries a `strict` of its own. */
```

### `packages/codegen/src/compiler/model/polymorphs.ts::PolymorphWireSet::forwarded`

The elements seats a forwarding owner takes from its list (`forwardedSeatsOf`): the owner's builder forwards its arguments to the raw list builder, which takes built elements only, so an owner whose list seats a group must build a config element itself before forwarding. The owner's entry applies the same seat method the list's entry does, over the owner's own raw builder and coercer; a seat config is replaced by the built group and every other argument (a built list, an options bag, built elements, nothing) passes through to the owner unchanged, so the owner's dispatch is not restated here. Its parameters are the owner's argument rows (`T.<Owner>.BuildArgs`; on the loose side also the coercer's own direct parameter), which already union the list's.

An owner with a registered slot is not a list spread target (`listSpreadTarget`), so it has none.

The owner's raw builder does not refuse a seat config: it is not exported from the package, and the public `build.<owner>` is this entry.

### `packages/codegen/src/compiler/model/polymorphs.ts::PolymorphWireSet::forms`

The kind's declared forms (`declaredFormsOf`), absent when it has none.

### `packages/codegen/src/compiler/model/polymorphs.ts::PolymorphWireSet::defaultSlot`

The one slot the kind's default form leaves (`defaultSoleSlotOf`); its presence gives the kind a seated bare builder.

### `packages/codegen/src/compiler/model/surface.ts::elementSeatsOf`

A list serializes no slots, so its elements seats ride `elementSeats`: one
`Seat` per element value the overlay seats (rust's `_type_arguments_elements`
seating `_type_argument`), read off the list's own wire set. The census
reads it beside the slot seats.

### `packages/codegen/src/compiler/model/surface.ts::stampValueSeats`

Writes each slot value's seat. A value held under two parents whose seats differ is an error, since the value has one `seat`. Having no seat under one parent differs from having one under the other, whichever parent is visited first.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::elementSeats`

The seats of a list's elements, undefined for every other node and for a list with none. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-model.ts::shownAsOf`

For each storage kind, the display names it parses under other than its own, from the display unions and the field aliases. A storage that parses under its own name shows as nothing else.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::layout`

Whether the node is a layout kind, stamped by the last pass from the node map's layout set.

### `packages/codegen/src/compiler/model/node-map.ts::SurfacedNode::anon`

Whether the node's kind is anonymous, stamped by the last pass from the kind entries.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::leaf`

Whether the node is a leaf: a pattern, an enum or a unit.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::declaredRequired`

Set by `foldedRequired` when a slot folded from several positions is always present although its values, read one by one, do not say so. `isRequired` and `isNonEmpty` read it. `relaxToOptional` clears it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::multiple`

Whether the slot holds more than one value: some value is an array.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::nonEmpty`

Whether the slot holds at least one value when it holds several: the rule requires it or every array value is non-empty.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::spellings`

The canonical spelling of each terminal value whose spelling differs from its text, by text; undefined when none does.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::flagTokens`

The tokens its flag slots hold: the anonymous texts and the named kinds whose presence sets a flag. Undefined when no slot is a flag.

### `packages/codegen/src/compiler/model/node-map.ts::AbstractAssembledCompound::slotDefaults`

The value name each slot's default value takes, by the slot's property name. Undefined when no slot has a default.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledPattern::leafPattern`

The pattern as the anchored literal a leaf is matched against, or undefined when the pattern has no text pattern.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::elementKinds`

The parse kind names of the list's elements.

### `packages/codegen/src/compiler/model/node-map.ts::NodeRef::name`

The storage kind name of a node reference whose storage kind differs from its parse kind's; undefined otherwise. The last pass stamps it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::registered`

Whether the slot is a registered slot of a node that has a factory: the factory map's own answer, stamped with the slot's other factory facts when the surface is derived. It is a different fact from `registeredOption`, which is the option's form: a delimiter facet slot is registered with no option.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::foldedSlots`

On a slot of a fold's display, the slots of the same name under each kind the fold holds, one group a kind, in the fold's order; absent on any other slot. `linkFolds` stamps it. A group holds the kind's own slot and those of the fold's other kinds it can hold in turn. Rust's type path holds an expression path as its `qualifier`, and that path's `name` holds `super` as a keyword. So a keyword counts as held under the type path too, though the type path's own `name` has no such arm, and `super` stays refused as a name under every kind of the fold.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::singleElementNoTrailingKinds`

The kinds a terminated list writes alone: a single element of one of them renders no separator after it (rust's `(..)`, beside `(p,)`). Read from link's separator stamp; empty for a list with none. The render module asks the single element's kind (`KindTest::kind_in`) only for a list that stamps one, so every other list's trailing condition is unchanged; a separator read from the source is still written.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledList::lastElementNoTrailingKinds`

The kinds after which a list writes no trailing separator, whatever its `delimiter` option says: Go's label at the end of a block. Read from link's separator stamp; empty for a list with none. The render module asks the last element's kind only for a list that stamps one.

### `packages/codegen/src/compiler/model/node-map.ts::finalSeatValuesOf`

The values of a list's element slot whose last position adds `finalKinds`: the elements before the last take the kinds outside `finalKinds`, as list values, and the last takes every kind, as the final seat (`sequencedValues`). `collect-slots.ts::buildSlot` applies it where the slot is derived.

### `packages/codegen/src/compiler/model/node-map.ts::sequencedValues`

The values of a slot written in two parts in sequence: the earlier part's values with no `final` stamp, then the later part's, stamped `final` when the earlier part holds only list values, the later only single node references, and the later adds a kind (a final seat). A slot merged from two same-named parts (`sequenceValues`) and a list's element slot stamped with `finalKinds` (`finalSeatValuesOf`) take their final seat here.

### `packages/codegen/src/compiler/model/node-map.ts::sequenceValues`

The values of a slot merged from two same-named parts written in sequence (`mergedSlot`): `sequencedValues` over the two parts' values.

### `packages/codegen/src/compiler/model/node-map.ts::ClassifyCompoundCtx`

What classifying a compound reads (`compoundModelTypeFor`, `branchClassFor`): the `CompoundModelTypeCtx`, and `copyBase`, which resolves a copy to its root source, so a copy takes the class its source's parser facts give it. The other readers of `CompoundModelTypeCtx` look up aliases and storages, which a copy has of its own, and do not take it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::clone`

Whether this kind is a clone: a copy of its `splitFrom` that a path's `(kind as name)` segment made rather than `copy()`, as `KindFacts.provenance.clones` lists it. Only a kind with a `splitFrom` is one. The node-model record writes it only when true, and the bindings read a clone as a form of its source (`bindings/routes.ts::formOfItsSource`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::singleElementNeedsLeading`

A list slot that always writes its leading delimiter when it holds one item, and by its node's delimiter option otherwise; its `leadingDelimiter` is `optional`. It comes from the list rule's separator (`RuleSeparator.singleElementNeedsLeading`), which only a fold's display has: typescript's union and intersection forms, where only the leading-`|` form takes one item. The render module compiles it into the list's leading condition, `SlotItems::count(&items) == 1` or the node's option, the counterpart of the trailing condition a list kind's `singleElementNeedsTrailing` compiles to.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminalInit::singleElementNeedsLeading`

See `AssembledNonterminal.singleElementNeedsLeading`; `with` carries it to every copy of the slot.

### `packages/codegen/src/compiler/model/site-preferences.ts::RunSite`

What marks a site preference as a run's: the seated item kind whose run it spaces, absent for the wildcard. A run site exists only where the `options` block declares its address. Its arms are the item kind's seat arms and `blank`, which sets nothing and leaves the gap to the seat.

### `packages/codegen/src/compiler/model/bare-text.ts::forwardsBareString`

Whether a bare string reaches a leaf through a chain of single-kind bare slots. A slot admitting several kinds does not forward: which kind the string names is not decided by the text.

### `packages/codegen/src/compiler/model/bare-text.ts::stringConstructibleTexts`

```text
/**
 * Texts that construct `kind` from a bare string via from(): a keyword's
 * own text, a keyword-constructible branch's leading keyword, or — for a
 * branch whose sole user slot is its content — the constructible texts of
 * that content's arms, one level deep. Single derivation shared by the
 * runtime resolver tables (from emitter) and the config-input literal
 * widening (types emitter).
 */
```

```text
// One derivation shared by the runtime string routes and the
// config-literal widening — see glossary.
```

### `packages/codegen/src/compiler/model/bare-text.ts::wordConstructibleText`

```text
/**
 * `keywordConstructibleText` gated by the grammar's word shape — brace/
 * paren-led list kinds also open with a fixed STRING, but only a WORD
 * keyword may claim a bare-string construction route. The single filter
 * both the runtime routing tables and the literal widening go through.
 */
```

```text
// Word-shape gate: brace/paren-led list kinds also open with a fixed
// STRING — only a WORD keyword claims a bare-string route.
```

### `packages/codegen/src/compiler/model/bare-text.ts::keywordAliasContent`

The keyword an alias envelope displays, as its content reference and text: the alias has exactly one slot, holding exactly one reference to a fixed-text keyword leaf. `wordConstructibleText` falls back to it, so a leaf alias over a keyword (rust's `crate_visibility_modifier` over `crate`) claims the keyword's bare-string route in `_KEYWORD_BRANCH_BY_TEXT` the way an authored compound that opens with the keyword does. `emitResolverHelpers` builds that alias from the keyword's kind id (`fixedTextEntryOf` on the content reference) and registers the same id in `_KEYWORD_BRANCH_BY_KIND_ID`, so a bare keyword kind id picks the alias arm that displays it directly over an arm that only reaches the keyword through nested structure (`pub(crate)`).

### `packages/codegen/src/compiler/model/bare-text.ts::isLeafRegistryKind`

Whether a kind can take a bare string by itself — an enum, a visible fixed-text leaf or a pattern leaf with a raw factory, hidden or not. `forwardsBareString` reads it to decide whether a single-kind chain ends at a leaf.

### `packages/codegen/src/compiler/model/from.ts::heldGroupDefaults`

The storage kind `defaultOf` names in each supertype a slot holds, in the slot's order; a supertype that names none adds
nothing.

### `packages/codegen/src/compiler/model/from.ts::defaultArmKindOf`

The kind a slot takes for a value that names none: an array, or a number or boolean no literal kind claims. The first
of these that names exactly one kind:

1. the arm the slot's own option prefers;
2. the arm preferred by a supertype the slot holds (`optionDefaultSubtype`);
3. the slot value an author marked `arm.default`. The fact rides the value bag next to `variant`/`variantOf`
   (`armOf`). Two flagged arms on one slot is an authoring error and throws here rather than emitting an arbitrary
   winner;
4. the arm flagged the default in a supertype the slot holds (`defaultVariantSubtype`), when no held supertype prefers
   one. A choice the compiler inlines leaves its flagged arm on the slot itself and is found by the third step, so a
   declared default holds either way: python's `while` body takes the block of its `_suite`.

Preferences and flagged arms are not pooled. A slot that holds typescript's `string` and `number` has the preferred
quotes of the one and the flagged arm of the other, and keeps the string.

A list beside other kinds is never taken for being the only list there. An array is refused until an arm is declared
the default, in the grammar or by the verb that made the arms: a `lead` declares the plain list, so rust's
`parameters` takes the elements without a receiver.

### `packages/codegen/src/compiler/model/bare-text.ts::isAffixedLeaf`

```text
A lexed kind whose interior has a required fixed member (a quote, a sigil, a comment opener): its text differs
from its content, so a bare string is never matched against it. An optional affix does not count, because the
content may then equal the whole text (rust integer_literal). See "affixed leaves" under buildLeafRegistryEntries.
```

### `packages/codegen/src/compiler/model/bare-text.ts::listViewTarget`

The separated list a node reads as: the node itself when it is an `AssembledList`, or, for a list owner, the list it forwards to together with its sole slot (`owner`). `undefined` when the node reads as neither.

### `packages/codegen/src/compiler/model/bare-text.ts::isListKind`

Whether a kind is a list the engine reads as a list view: it has a raw factory and a list-view target.

### `packages/codegen/src/compiler/model/bare-text.ts::TextLeafForm`

How a text leaf takes its text: `fixed` (a visible fixed-text leaf, accepted by exact text), `affixed` (a lexed leaf whose text differs from its content, never matched against a bare string), `interior` (a lexed leaf, accepted by its compiled interior) or `pattern` (a pattern leaf, accepted by its anchored regex, `undefined` when the leaf has none).

### `packages/codegen/src/compiler/model/bare-text.ts::textLeafForm`

The one classification of a kind as a text leaf: undefined for a layout kind, a kind whose factory is not emitted, a delimiter token and every kind that holds no text of its own. The registry rows of the from emitter and the text checks the router tries read this, so a row and its check cannot disagree about which kinds take text.

### `packages/codegen/src/compiler/model/bare-text.ts::textCheckOf`

The `TextKindCheck` a text leaf is tried with: its fixed text for a `fixed` form, its compiled interior for an `interior` form, its anchored regex for a `pattern` form that has one. An `affixed` leaf has none.

### `packages/codegen/src/compiler/model/bare-text.ts::rankedTextChecks`

Every text leaf's check in the grammar's lexical rank order, the order the run-time router tries them in. `_TEXT_KINDS_BY_RANK`, `leafTextChecks` and the stamp of a slot's bare routes all read it. A text kind with no rank sorts after every ranked one; the from emitter refuses it, because every factory-bearing text kind has a parser row and a missing rank means the catalog and the registry disagree. 

### `packages/codegen/src/compiler/model/bare-text.ts::BareTextTables`

The two tables the run-time router consults after the text checks: `keywordBranches`, the authored compounds a bare keyword text builds (one text builds one branch), and `stringCapable`, the branch kinds that take a bare string, either by a text of their own or by forwarding it to a single leaf.

### `packages/codegen/src/compiler/model/bare-text.ts::bareTextTables`

Derives `BareTextTables` once per node map. It reads each kind's bare-accept closure, so it runs after the surface pass has stamped every node. Two kinds that a keyword text would both build are an error (`keyword-text-ambiguous`): a bare keyword must name one branch.

### `packages/codegen/src/compiler/model/bare-text.ts::TextTaker`

Where a bare text goes that reads as the leaf kind `leaf`, when the slot doesn't hold that kind itself: `taker` is the kind of the slot it is put into. No `taker` means the text is refused, though another kind of the slot could hold it.

### `packages/codegen/src/compiler/model/bare-text.ts::textTakersAt`

Where a slot puts a text that reads as none of its own kinds, for each of the leaf kinds asked about. The generated slot functions, the bare routes and the types all read it, so they agree on every text. A leaf goes into the one branch that takes it alone, else into the declared default, else into the list. Only a name (the grammar's word) goes further, to wherever its node goes (`takersAt`): `else { a }` from the text `a` in go. A number, a constant or another literal that only its node could place there is refused, and so is one that would pass as a name, such as rust's `self`. A slot that holds the word itself has no takers. The list is the slot's own array form (`arrayKindAt`), so nothing asks separately whether it is the array form of some slot.

### `packages/codegen/src/compiler/model/bare-text.ts::SlotTextKinds`

The kinds a bare text may build at a slot: the leaves it reaches and the transparent wrappers that take their leaves' text, each as the wrapper itself since that is the node the resolver builds (`leaves`), the keyword branches that claim their own text, and the string-capable compound that takes what no leaf does (`arm`). `leafArms` are the branch kinds that a text can reach as the leaf it reads as, when no leaf of the slot reads it. A slot that holds the grammar's word has none: a text there is one of the slot's own leaves or refused, so the type of what a built node reads stays that name.

### `packages/codegen/src/compiler/model/bare-text.ts::slotTextKinds`

Derives `SlotTextKinds` from the facts the bare routes read, and picks `arm` by the same rule (`textArmOf`), so the types say of a text what the resolver does with it. The routes answer for one given text; this answers for the slot, before any text is known. `textKinds` are the kinds that have a text check. A keyword branch whose text the slot reserves is left out, since the resolver refuses that text there.

### `packages/codegen/src/compiler/model/bare-text.ts::TextRoute`

Where a slot sends one given text: the kind that takes it, and whether the text goes on into that kind's own slot (`via`) or is what that kind, a leaf or a keyword branch of the slot, is built from.

### `packages/codegen/src/compiler/model/bare-text.ts::textRoutesAt`

The route of each given text at a slot, by the steps the generated resolver takes (`stampBareRoutes` lists them). A text no kind of the slot takes has no entry. The bare routes read it for member texts, and `reservedTextsOf` for reserved words, so both follow one rule.

### `packages/codegen/src/compiler/model/bare-text.ts::stampBareRoutes`

Stamps the bare routes of each slot it is given once, at the end of the surface pass. `deriveSurface` gives it every node's slots and the slots of every wrapper chain, because a chain that holds two copies of one kind has a slot of its own, joined from theirs (`heldSlotOf`). Each slot derives its routes on first read, from the facts the pass has stamped by then, so a model whose catalog carries no lexical ranks fails when its routes are read rather than when it is surfaced. For each slot it replays, for the member texts of the enums its wrapper kinds reach, the steps the generated resolver takes for a bare string: a slot with one branch kind hands every string to that kind; otherwise the first leaf in rank order whose check accepts the text claims it (direct, or through a transparent envelope that wraps it), then a keyword branch of the slot, then the one string-capable branch or the declared default arm, then the one kind that takes the leaf the text reads as and writes nothing of its own (`kindsTakenAlone`), else the default when it takes that leaf (`kindsTakenByDefault`). A text that ends in a wrapper kind is recorded as text to that kind; a text a leaf or a keyword branch builds is not. The guard on a slot's loose input reads these routes to refuse the member texts a wrapper would build as the wrong arm, so the refusal and the resolver cannot disagree.

### `packages/codegen/src/compiler/model/bare-text.ts::itemsSlotOf`

The slot a kind's items stand in, and the kind that has that slot: a list's element slot, the element slot of the list a list owner forwards to (`listViewTarget`), or the one slot of a kind whose sole slot repeats, such as a block's statements. `undefined` for a kind that is not made of items. The name of a list's own items setter, its element config and the kinds its items can be all come from here.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::stampInNumber`

Marks a slot of a kind that takes a number (`interior.ts::takesNumber`).

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::spellsNumber`

Whether the slot belongs to a kind that takes a number. A reader that holds the slot alone asks it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::stampBareRoutes`

Stamps how a slot derives its bare routes, once. A second stamp throws.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::refusesBare`

The kinds of the slot a caller has to name to put a node into them (`from.ts::kindsRefusingBareNodes`). The node model writes it, and the loose printer reads it there: it keeps the builder call of such a kind where it drops the others'.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::stampRefusesBare`

Gives the slot the derivation of `refusesBare`, read when the node model is written.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNonterminal::bareRoutes`

The member texts a bare string at this slot reaches a wrapper kind with, each mapped to that kind. Throws before the surface pass.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::foldsWhole`

Whether this copy, folded into its source, admits just the kinds its source does, so only its words may be fewer. `compiler/alias-envelopes.ts::linkCopyFolds` stamps it from `wholeCopiesOf`, and on every copy that stands beside its source (`standsBesideSource`), whatever that copy admits. A place that holds such a copy holds the whole source (`foldedKindOf`), so the copy has no narrowing: no type, structure row or placement is written for it.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::standsBesideSource`

Whether this copy, shown as its source, stands beside that source in every place that holds it: each slot, list or supertype listing that admits the copy admits the source too, directly or through a supertype. `compiler/alias-envelopes.ts::linkCopyFolds` stamps it. Such a copy exists for the parser alone, as rust's brace macro that ends a statement does (`m! { a } *c;` is a macro call and then `*c`). A node read as it is a node of its source: the copy folds whole and is no kind under its source. The fact is written into the node model, and the bindings model carries it (`bindings/facts.ts::ModelNode`), so that the copy is no form of its source and no kind a claim on its source matches (`bindings/routes.ts::formOfItsSource`, `shownKinds`): no path gets a guard, form or builder for it. The engine stamps its nodes with the source's kind id, so the tables a reader looks a kind up in (`querySlots`, the portable table's `slots`) have no row for it. Its slots are also no place a portable builder is chosen by (`emitters/overlays/portable/build.ts`): rust's copy holds a token group in braces alone, and counted as a place it would make braces the only form a bare `macro.group` builds. The grammar bindings still write its fields' names as its source's, since the parser's rule has fields of its own.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::foldPlace`

The name of this member's narrowing in its display kind's namespace. `compiler/alias-envelopes.ts::linkFold` keeps the grammar production's own type name for internal references and its kind id.

### `packages/codegen/src/compiler/model/node-map.ts::storedFoldKindOf`

The kind under a fold whose rule the parser runs at a place: the fold's kind whose kind id is the reference's `storageKindId`. `foldedKindOf` reads what the place is narrowed to from it, and `storageKindOfValue` what the place is stored as.

### `packages/codegen/src/compiler/model/node-map.ts::slotMaximum`

The most items a list slot takes, or `undefined` when it takes any number: the counterpart of `slotMinimum`. Only a copy that holds its source's list to one item has one (`compiler/alias-envelopes.ts::asListOfOne`). A slot any of whose values has no maximum has none.

### `packages/codegen/src/compiler/model/node-map.ts::AssembledNodeBase::foldedCopyOf`

The source of a copy folded into the display that shows its source, stamped by `compiler/alias-envelopes.ts::linkCopyFolds`. It differs from `foldedInto` where a `merge` folds the source: the copy then folds into the merge's display beside its source, and still narrows that source and not the display.

### `packages/codegen/src/compiler/model/node-map.ts::DisplayRef`

The facts `displayRefOf` gives a reference that is shown as a display: the display's name, the kind id stored there, and the source of a copy held at a fold's display.
