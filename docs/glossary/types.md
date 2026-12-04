# `packages/codegen/src/types` — Function Glossary

Per-function reference for `packages/codegen/src/types/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---



### `packages/codegen/src/types/diagnostics.ts::fail`

```text
/** Emit a blocking (fail) diagnostic. `canProceed` is forced to `false` —
	 *  a `'fail'` is blocking by definition, so the caller cannot supply it. */
```

### `packages/codegen/src/types/diagnostics.ts::all`

```text
/** Returns a shallow copy — callers cannot mutate the sink's backing array. */
```

### `packages/codegen/src/types/diagnostics.ts::hasBlocking`

```text
/** Returns true iff at least one item has severity === 'fail'. */
```

### `packages/codegen/src/types/parsekind-collisions.ts::kindKey`

```text
/**
 * Bucket / distinctness key for a kind: the stamped parser id when the
 * value carries one (collision-free identity), the name otherwise. The
 * two key spaces are prefixed so a numeric id can never be spelled by a
 * kind name.
 */
```

### `packages/codegen/src/dsl/rule-patterns.ts::isEnumChoiceRule`

```text
/**
 * Predicate: rule is an enum-shaped ChoiceRule (flat, all-STRING members,
 * at least 2 members). Matches the pre-link form; post-link use literalTextOf.
 *
 * This is the canonical replacement for `rule.type === ENUM`.
 *
 * @remarks
 * The guard type is `Extract<R, {type: CHOICE}> & {readonly __enumShaped?:
 * never}` rather than plain `Extract<R, {type: CHOICE}>`. Without the brand,
 * TS treats a `false` result as "not CHOICE at all" (since the predicate
 * type is structurally indistinguishable from a plain `rule.type === CHOICE`
 * check), which wrongly excludes non-enum CHOICE rules from the false
 * branch — including collapsing it to `never` when `R` was already narrowed
 * to a CHOICE-only type (e.g. inside `switch (rule.type) case CHOICE:`). The
 * phantom brand makes the true-branch type a distinct (enum-shaped) subtype
 * of CHOICE, so the false branch correctly keeps every non-enum-shaped
 * member of `R`, CHOICE included.
 */
```

### `packages/codegen/src/types/rule.ts::collectFieldNames`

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

### `packages/codegen/src/types/rule.ts::sym`

The one symbol reference constructor: `{ type: SYMBOL, name }`, as tree-sitter's `dsl.js` builds a reference. A reference carries neither `hidden` nor `inline` when it is built: both are link's stamps (`stampParserVisibility`), `hidden` on top-level rules from the parser catalog, `inline` on each reference from the parser catalog, the inline array and the supertype names, forced false under an alias. So layer code reads a reference the same in both runtimes. Used wherever a rule needs a plain reference built from a name rather than through the DSL proxy: `createProxy`, `structuralBuilder.symbol`, pattern and external-reference rewriting.

### `packages/codegen/src/types/rule.ts::isIdentifierLike`

```text
/** Whether a string matches `/^[A-Za-z_]\w*$/` — a bare identifier, as
 *  opposed to arbitrary literal text. */
```

### `packages/codegen/src/types/runtime-shapes.ts::extractSymbolName`

```text
/**
 * Extract the symbol name from a value that might be a symbol reference
 * in any runtime shape. Tree-sitter CLI wraps `$` references as
 * nested objects; this unwraps to the name string if possible.
 */
```

#### body

```text
// Tree-sitter CLI: $.name → { symbol: { type: 'SYMBOL', name: '...' } }
```

### `packages/codegen/src/types/runtime-shapes.ts::isEnrichShapedFieldWrapper`

```text
/**
 * True for a FIELD wrapper whose SHAPE matches what `dsl/enrich.ts`'s
 * mechanical passes produce — independent of the `source` provenance tag.
 * Per the 2026-07-02 user decision (lingering-debt-inventory-research.md
 * §3.1, "DESIGN QUESTION — RESOLVED"): a user-authored wrapper that is
 * shape-identical to enrich's output IS patch-transparent — structural
 * semantics win unconditionally, provenance is not required. This predicate
 * is `transform.ts`'s structural replacement for the former
 * `inner.source === 'inferred' || inner.source === 'enriched'` checks.
 *
 * Covers the two FIELD(SYMBOL) shapes enrich actually emits
 * (`dsl/enrich.ts` passes 1 and 2 — see that file's header comment; the
 * "bare leading-keyword" pass is disabled and never fires):
 *
 *   1. Symbol-to-field promotion (`applySymbolToField` and its
 *      repeat-seq variants) — `field(NAME, SYMBOL(SYM))` where NAME is
 *      derived from SYM's name: `NAME === SYM`, the supertype-stripped
 *      form `NAME === SYM.replace(/^_/, '')` (e.g. `field('expression',
 *      $._expression)`), or either of those with a 1-based numbered
 *      suffix for duplicate-kind positions (`NAME === base + N`, e.g.
 *      `field('expression1', $.expression)` / `field('expression2',
 *      $.expression)` — see `enrich.test.ts` "numbers duplicate
 *      references").
 *   2. Optional keyword-prefix promotion (`tryPromoteInnerKeyword`) —
 *      `field(*, SYMBOL(_kw_*))`: the referenced symbol's reserved
 *      `_kw_` prefix is itself the signal (the field's own name follows
 *      the keyword it holds, but that's not load-bearing here —
 *      the hidden-symbol prefix is enrich's exclusive namespace, so any
 *      FIELD wrapping a `_kw_*` SYMBOL is enrich-shaped).
 */
```

#### body

```text
// Shape 2: reserved `_kw_` prefix — enrich's exclusive namespace.
```

#### body

```text
/* Shape 1: NAME === SYM, or the supertype-stripped variant. Exact equality
	   is checked FIRST so a symbol whose own name ends in digits
	   (`field('foo2', $.foo2)`) is not misclassified by the suffix-strip
	   below. */
```

#### body

```text
/* Numbered-duplicate variant: enrich appends a digit run to the field
	   name when the same symbol occurs multiple times in one seq
	   (`expression1`, `expression2`) — strip the suffix and re-compare. */
```

### `packages/codegen/src/types/runtime-shapes.ts::isContainerType`

```text
/**
 * True for `SEQ` / `CHOICE` — rules with a `members: Rule[]` payload.
 */
```

### `packages/codegen/src/types/runtime-shapes.ts::isWrapperType`

```text
/**
 * True for single-content wrapper types — `OPTIONAL`, `REPEAT`,
 * `REPEAT1`, `FIELD`, plus the token-wrapper variants tree-sitter
 * uses internally.
 */
```

`BLANK` is not one: it is a leaf with no content, so a path that reaches one cannot descend and is a skip (`dsl/transform/transform-path.ts::ApplyPathSkip`).

### `packages/codegen/src/types/runtime-shapes.ts::isPrecWrapper`

```text
/**
 * True for precedence wrappers — `PREC`, `PREC_LEFT`, `PREC_RIGHT`,
 * `PREC_DYNAMIC`. Sittir's runtime strips these (see
 * `evaluate.ts::prec`); tree-sitter preserves them. Path addressing
 * treats them as transparent.
 */
```

### `packages/codegen/src/types/runtime-shapes.ts::typeEq`

```text
/** True if `t` equals `upper` (both runtimes now agree on the discriminant case). */
```

### `packages/codegen/src/types/diagnostics.ts::GrammarDiagnostic`

```text
/** Static, author-facing facts about the authored grammar; subject is a Rule. */
```

### `packages/codegen/src/types/diagnostics.ts::CompilerDiagnostic`

```text
/** Emitted during the compile pipeline about a rule OR an assembled node. */
```

### `packages/codegen/src/types/diagnostics.ts::RuntimeDiagnostic`

```text
/** Render / read / parse execution. */
```

### `packages/codegen/src/types/diagnostics.ts::AnyDiagnostic`

```text
/**
 * Every shape the sink accepts: the bare `Diagnostic` plus the three scoped
 * variants. The bare form is a member on purpose — the sink is a general
 * collector, and most callers report something whose scope is decided later
 * (`grammar-diagnostics.ts` re-stamps what it writes as grammar-scoped, so a
 * caller declaring its own scope there would be overwritten). A caller that
 * genuinely owns its scope states it and is checked against that variant.
 */
```

### `packages/codegen/src/types/diagnostics.ts::DistributiveOmit`

```text
/**
 * `Omit` applied to each union member separately. Plain `Omit` over a union
 * collapses it to the properties they share, which would drop `scope` and
 * every variant-specific field and leave the sink accepting only the base
 * shape — the defect this replaced.
 */
```

### `packages/codegen/src/types/diagnostics.ts::DiagnosticSink`

```text
/**
 * Accumulator for pipeline diagnostics. Passed through the compile chain;
 * the Assemble→Project gate (emit-gate.ts::assertEmittable) consults it.
 *
 * Sugar methods (fail/warn/info) map to the underlying severity values so
 * callers can use the spec vocabulary while the Severity union stays
 * single-sourced here. They accept any diagnostic shape, not just the bare
 * base: a caller reporting a scoped variant would otherwise be rejected for
 * the very fields that make it that variant.
 *
 * hasBlocking() keys on severity === 'fail' — NOT on canProceed — so the
 * gate stays inert while no diagnostic emits 'fail'.
 */
```

### `packages/codegen/src/types/diagnostics.ts::EmitHaltedError`

```text
/**
 * Thrown by assertEmittable() when the DiagnosticSink contains 'fail' items.
 * Mirrors GrammarDiagnosticError's message format (code: message per line).
 */
```

### `packages/codegen/src/types/ir.ts::ExternalRole`

```text
/** External-scanner role binding (indent / dedent / newline tokens). */
```

```text
/**
 * types/ir.ts — IR-level metadata types shared by the DSL and the compiler.
 * Both sides import DOWN into this layer; neither imports the other.
 */
```

```text
/**
 * `PolymorphVariant` — the wire-registered `{parent, child}` pair type —
 * is DELETED. Variant-adoption pairs are now discovered structurally from
 * the post-link rule tree (`deriveStructuralVariantChildren`,
 * compiler/variant-structural.ts) instead of a metadata channel. This
 * comment marks the historical deletion site; do not resurrect the type.
 */
```

### `packages/codegen/src/types/parsekind-collisions.ts::parseKindId`

```text
/**
	 * Mint-time parser id of `parseKind`. When present, bucket identity
	 * is the id, not the name — same-spelled parse kinds with different
	 * parser symbols (an anonymous token and a same-spelled named rule)
	 * land in different buckets. Absent for
	 * id-less pipelines (enrich runs pre-parser).
	 */
```

### `packages/codegen/src/types/parsekind-collisions.ts::storageKindId`

```text
/**
	 * Mint-time parser id of `storageKind`. When present, storage-kind
	 * distinctness is decided by id: same-id values are the same runtime
	 * identity even under different names (hidden/visible twins), and
	 * differing ids still fall through to the structural signature for
	 * the merge-or-diagnose decision.
	 */
```

### `packages/codegen/src/types/rule-metadata-brand.ts::RuleMetadata`

```text
/**
 * Opaque provenance bag. Exposes NO readable properties to compiler code —
 * any attempt to read a fact off it directly (`rule.metadata.source`) is a
 * compile error. The only way to construct or read the real shape is through
 * `dsl/rule-metadata.ts`'s `makeRuleMetadata` / `readRuleMetadata`.
 */
```

### `packages/codegen/src/types/rule.ts::Multiplicity`

```text
/**
 * Per-rule cardinality + optionality tag. Mirrors NodeOrTerminal.multiplicity
 * (see compiler/node-map.ts) — same values, same semantic. When a rule is
 * pushed-down from a wrapper, this attribute records what the wrapper meant.
 *
 * - `'optional'`      → T | undefined            (from `optional(X)`)
 * - `'single'`        → T                        (default — no wrapper)
 * - `'array'`         → readonly T[]              (from `repeat(X)`)
 * - `'nonEmptyArray'` → NonEmptyArray<T>          (from `repeat1(X)`)
 */
```

### `packages/codegen/src/types/rule.ts::PhaseName`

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

### `packages/codegen/src/types/rule.ts::NormalizedPhase`

```text
/** Phases whose views are wrapper-free (at-or-after wrapper-deletion). */
```

### `packages/codegen/src/types/rule.ts::WrapperPhase`

```text
/** Phases where modifier wrappers + reference nodes still exist. */
```

### `packages/codegen/src/types/rule.ts::AnyRule`

```text
/**
 * The any-phase view — the union of every phase's Rule union. Phase-agnostic
 * utilities (tree walkers, guards, the transform DSL) accept this; phase
 * modules pin the precise view (`Rule<'link'>`, `RenderRule`, …).
 */
```

### `packages/codegen/src/types/rule.ts::RuleAnnotations`

`default` marks the arm a bare value means on a slot whose arms would otherwise
admit the same input; it is stamped by `arm.default` and read once, by the from
emitter.

`arm` is the whitespace arm a `whitespaceChoice` member stands for, stamped
as the member is built; `partOf` and `seamChoiceDefault` read it back rather
than recover the arm from the member's symbol.

`spacing` is the address of the site a `whitespaceChoice` member belongs to
(`SpacingAddress`), stamped on every member as it is built. `isWhitespaceChoice`
recognises a whitespace choice by it, and `partOf`, `isSeamChoice` and
`seamChoiceDefault` read it back rather than parse a label.

`origin` names where a seam choice's resolved default arm came from, stamped by
`render-rules.ts::whitespaceChoice` alongside `default: true`. It never selects
an arm or changes a rendered value: it is read back by the template emitter's
seam census (`render-rules.ts::originOfSeamChoice`) and by
`render-options-rs.ts::seamStrength`, which turns it into the site's strength,
how firmly the default holds against the mark meeting it at the same gap.
It rides in `RuleAnnotations` because that is the existing channel a
`whitespaceChoice` member already carries per-arm facts on, not because it is
meant to influence rendering. Its type, `SeamOrigin` (`'preference'` |
`'literal-default'` | `'word-default'` | `'cascade'` | `'fallback'`), is defined right above `RuleAnnotations` in
this file — the lower layer, so `compiler/model/site-addresses.ts` and
`compiler/model/render-rules.ts` both import it rather than each declaring
their own copy (`site-addresses.ts`'s `PreferenceOrigin` is
`Exclude<SeamOrigin, 'fallback' | 'word-default'>`, the subset `resolveLabels`
itself ever produces).

`coOptional` marks a member of an optional sequence that holds two or more
slot-bearing members: `required` is whether the member was required inside the
sequence before the optional was pushed onto it. `buildSeq` stamps it where the
push happens, because the push replaces the member's own multiplicity and the
fact cannot be read back afterwards. `collectSlots` carries it to the slot
(`SlotCoOptional`).

```text
/**
 * Declarative facts an author attached to a rule, carried through the phases
 * for downstream consumers to act on. Distinct from `metadata`, which is
 * descriptive only and never decides behavior: an annotation is authored
 * input that IS allowed to decide emitted output, which is why it needs a
 * channel of its own rather than riding along in metadata.
 *
 * `variant` is the name an author gave a polymorph arm; `variantOf` is the
 * kind that arm was declared under. The pair describes an edge, so a
 * consumer reaching the same arm from a different parent can tell the name
 * was not declared for it.
 */
```

`origin` admits `'cascade'` beside the declared origins and the fallback.
`edgeLiterals` is set on a kind edge's whitespace choice only, naming the
literal tokens the kind opens or closes with (a single token or every arm of
a choice of tokens), so the edge can answer to their grammar-wide face.

`definedBy` is a variant label's provenance (`LabelProvenance`): `'enrich'` for a label enrich stamped automatically, `'override'` for an authored one. Link stamps it (`variant-structural.ts::stampLabelProvenance`); it is annotation data for overlays.

`emptyChoices` records the empty `choice()`s the rewrite that built this node erased because the layer phase reads one as blank (`dsl/rule-patterns.ts::isBlank`): the shared-optional factoring, the token-form hoist, the sibling variant hoist, the non-empty core an `alias()` or `variant()` carves, the inline-token mint, and the blank that replaces an unreachable enrich mint. The node is the records' carrier: `compiler/diagnostics/empty-choice.ts::emptyChoicesOf` reports each record at the carrier's position in the final rules, so the record moves, is copied and is renamed with the node, an edit or redefinition that replaces the node drops it, and any other edit keeps it. Each entry is the erased choice's identity (`dsl/annotations.ts::emptyChoiceIdentity`), stamped once where the rewrite first erases it, on the empty choice itself as its one record, so a copy of the choice keeps it; it tells the records on one carrier apart and is never followed as a position. A pass that consumes an annotated node into another carries its entries unchanged to the node it builds (`dsl/annotations.ts::emptyChoicesAt`: the token-form split, the carve, the sibling variant hoist), and a merge keeps every entry. A real grammar never carries it, since any empty choice is refused.

### `packages/codegen/src/types/rule.ts::LabelProvenance`

Where a variant label came from: `'enrich'` (automatic) or `'override'` (authored by `variant()`, `alias()` or a group).

### `packages/codegen/src/types/rule.ts::RuleBase`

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

### `packages/codegen/src/types/rule.ts::RuleBase::inline`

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

### `packages/codegen/src/types/rule.ts::RuleBase::hidden`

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

### `packages/codegen/src/types/rule.ts::RuleBase::inlinedFrom`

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

### `packages/codegen/src/types/rule.ts::RuleBase::absorbedIds`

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

### `packages/codegen/src/types/rule.ts::RuleBase::metadata`

```text
/**
	 * Inert, OPAQUE provenance bag (`RuleMetadata`). NEVER
	 * drives compiler behavior beyond path-descent lookup keying
	 * (`feedback_metadata_not_behavior`): structural facts decide
	 * folding/slotting. The real shape (`source` / `inlinedFrom` / the
	 * relocated `fieldSource` / `symbolSource` facts — see item 2 of debt)
	 * and its construct/read accessors live in `dsl/rule-metadata.ts`,
	 * importable only by enrich, wire (incl. its transform machinery), and
	 * diagnostics-emission code. `types/` cannot import `dsl/` (layering:
	 * dsl → types ← compiler), so only the opaque brand type lives here —
	 * see `types/rule-metadata-brand.ts` for why the brand and the real
	 * shape are split across two files.
	 */
```

### `packages/codegen/src/types/rule.ts::RuleBase::splicedBody`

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

### `packages/codegen/src/types/rule.ts::RuleBase::variantArms`

```text
/**
	 * Declared structural fact (doctrine decision 3's corollary): the
	 * variant-adoption CHOICE arms `classifyHiddenChoiceRule`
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

### `packages/codegen/src/types/rule.ts::Rule`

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

### `packages/codegen/src/types/rule.ts::EofRule`

tree-sitter's end-of-input rule, in every phase's union. It matches no text, takes no slot and has no child. Normalize lowers it to blank (`compiler/normalize.ts::blanksDropped`), so a simplified rule never holds one, and the render template gives it no text.

### `packages/codegen/src/types/rule.ts::RenderRule`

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

### `packages/codegen/src/types/rule.ts::SimplifiedRule`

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

### `packages/codegen/src/types/rule.ts::RuleSeparator`

```text
/** The separator fact, parameterized by the rule it holds rather than by
 *  phase: `{ value, trailing?, leading?, terminated? }` is the same shape
 *  on RepeatRule<'link'> and on RuleBase<'normalize'>, and declaring it
 *  once keeps that a fact instead of a coincidence. Parameterized by the
 *  rule (not the phase) so TypeScript compares two phases' separators
 *  structurally through their rules, as it does for every other rule
 *  position. */
```

### `packages/codegen/src/types/rule.ts::FieldRule`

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

### `packages/codegen/src/types/rule.ts::EnumRule`

```text
/**
 * EnumRule — a normalized choice-of-strings.
 *
 * EnumRule is now a type alias for ChoiceRule. The ENUM discriminant is retired;
 * enum-ness is detected structurally via isEnumChoiceRule(). Shape-compatible with
 * ChoiceRule (both expose `members`); every member is a StringRule. The provenance
 * moves to `metadata.author`/`metadata.classifiedBy` (debt: source-homonym
 * resolution, decision 6).
 */
```

```text
/**
 * (debt: source-homonym resolution, decision 6) `RuleSource` ('grammar' |
 * 'promoted' | 'override') is DELETED. It wore two different facts under
 * one name: WHO authored a rule's text (grammar / override — now
 * `RuleMetadataShape.author`, which also covers 'enrich' and 'evaluate'),
 * and WHETHER a classification was declared or inferred by link's
 * structural classifier (the former 'promoted' value — now
 * `RuleMetadataShape.classifiedBy: 'grammar' | 'link'`, a separate axis,
 * not an authorship fact). See `dsl/rule-metadata.ts`.
 */
```

### `packages/codegen/src/types/rule.ts::SupertypeRule`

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

### `packages/codegen/src/types/rule.ts::TransitiveSubtypeRef`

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

### `packages/codegen/src/types/rule.ts::transitiveParseKinds`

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

### `packages/codegen/src/types/rule.ts::SymbolRule`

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

### `packages/codegen/src/types/rule.ts::literal`

```text
/** Original literal text when Link synthesized this ref from a string token. */
```

### `packages/codegen/src/types/rule.ts::aliasedTo`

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

### `packages/codegen/src/types/runtime-shapes.ts::metadata`

```text
/** Opaque: `dsl/primitives/field.ts` stamps a field's provenance as
	 *  `metadata.fieldSource` (via `dsl/rule-metadata.ts`'s `makeRuleMetadata`). Untyped
	 *  here since `types/` cannot import the opaque brand's dsl-owned
	 *  constructor; writers cast through `unknown`. */
```

### `packages/codegen/src/types/rule.ts::isLinkSymbol`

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

### `packages/codegen/src/types/runtime-shapes.ts::isPlainRepeatType`

```text
/** Plain repeat (zero-or-more). Excludes repeat1. Callers that need
 *  either should use {@link isRepeatType}. */
```

### `packages/codegen/src/types/runtime-shapes.ts::realizesEmpty`

The one emptiness law over any rule shape: a rule its reader settles answers for itself; otherwise a choice can be empty when some child can, and anything else when every child can. Readers differ only in what they settle, since they ask about different emptiness: `matchesEmpty` asks about text (a non-empty string cannot be empty), `slotEmptiness` about slot values (every token can).

### `packages/codegen/src/types/runtime-shapes.ts::EmptinessCtx`

How `realizesEmpty` reads one rule shape: `settled` answers a rule outright or leaves it to its children (`undefined`), `children` lists what it composes and `isChoice` says whether one of them is enough.

### `packages/codegen/src/types/runtime-shapes.ts::isRepeatType`

```text
/** Either repeat variant — true for both `repeat` and `repeat1`. */
```

### `packages/codegen/src/types/diagnostics.ts::Severity`

`'fail'` is reserved for the Assemble→Project gate in `emit-gate.ts`. No
emitter produces it today; the `'error'` / `'warning'` vocabulary plus the
`canProceed` blocking signal carry all current blocking behaviour.

### `packages/codegen/src/types/parsekind-collisions.ts::ParseKindCollisionDiagnostic::severity`

`diagnoseParseKindCollisions` always produces `'error'`. The field is typed as the full `Severity` because it
extends the base `Diagnostic` interface, not because any caller downgrades it — `diagnoseParseKindCollisions` has
exactly one caller, the assemble-time resolution in `node-map.ts`, and its output reaches `GrammarDiagnostic` with
`severity` forwarded verbatim. The shape is otherwise identical, so this stays one type rather than a second
near-duplicate interface.

### Per-type discriminators (`packages/codegen/src/types/runtime-shapes.ts`)

`typeEq` and the `isXType` family are plain equality checks — both runtimes
agree on UPPERCASE discriminants, so there is no case ambiguity left to
absorb. They are consolidated here rather than written inline as `t === 'SEQ'`
per call site because callers frequently hold a `t: unknown` and want a typed
narrowing guard.

### `packages/codegen/src/types/rule.ts::resolvedKindId`

```text
/** Parser-issued anon-token kindId for `value` — stamped once at link
 *  (`canonicalizeRuleLiterals`); the fact prepared for downstream phases to
 *  read instead of re-resolving the literal against the catalog (the
 *  consumer-side migration is a separate, later change). */
```

### `packages/codegen/src/types/rule.ts::resolvedKindId`

```text
/** Stamped at link for fixed-literal patterns only — see StringRule. */
```

### `packages/codegen/src/types/rule.ts::kindId`

```text
/** Parser-issued kindId of this occurrence's own name — stamped once at
 *  link (`canonicalizeRuleLiterals`). Absent = `name` has no parser symbol
 *  (phantom / inline / vaporized). */
```

### `packages/codegen/src/types/rule.ts::aliasedToId`

```text
/** Parser-issued kindId of `aliasedTo`'s own occurrence, present ONLY when
 *  `aliasedTo` is set. Stamped at wrapper-deletion by `attributeAlias`
 *  (from the alias target's `kindId`), and by link's `stampAliasTargetId`
 *  for a subtype symbol whose `aliasedTo` was set without a matching id —
 *  a catalog lookup by `aliasedTo` name, never a fallback onto `kindId`
 *  (that fallback is a consumer's job: `aliasedToId ?? kindId` for whoever
 *  needs the effective parse identity). */
```

### `packages/codegen/src/types/rule.ts::AliasRule::kindId`

```text
/** Parser-issued kindId of the ALIAS node's own occurrence (the alias
 *  NAME's mint), stamped by link's `canonicalizeRuleLiterals` ALIAS case —
 *  resolved by `rule.value` (the alias name), never by the wrapped
 *  content's identity. A missing entry (or an anonymous one) is reported
 *  by link, which throws, via
 *  `KindIdStampMisses.aliasTargets`. */
```

### `packages/codegen/src/types/runtime-shapes.ts::module`

```text
/**
 * dsl/runtime-shapes.ts — cross-runtime rule shape utilities.
 *
 * **Scope: DSL layer only.** The predicates here are dual-RUNTIME aware
 * because DSL code runs under two different runtimes:
 *
 *   1. **Sittir runtime** — `evaluate.ts` injects `grammarFn` as the
 *      global `grammar()`. Rules use sittir's `Rule` union in
 *      `compiler/rule.ts` (UPPERCASE type discriminators, matching
 *      tree-sitter's own — see decision item 2 in
 *      `docs/superpowers/specs/2026-07-02-rule-type-model-ssot-research.md`).
 *
 *   2. **Tree-sitter CLI runtime** — the transpiled `.sittir/grammar.js`
 *      is loaded by tree-sitter's parser generator. Rules use
 *      tree-sitter-cli's own `dsl.d.ts` natives — same UPPERCASE
 *      discriminators, but different SHAPES for some nodes (nested `$`
 *      refs, `PREC_LEFT` carrying `value`, `optional` lowered to
 *      `CHOICE(x, BLANK)`, etc. — see the SSOT research doc §0's
 *      divergence table).
 *
 * DSL helpers (`transform`, `applyPath`, `enrich`, `field`, `alias`,
 * `role`) run in both runtimes, so they must accept both shapes. The
 * case split that used to motivate `typeEq`'s lower/upper ladders is
 * GONE (both runtimes now agree on UPPERCASE) — what remains here is
 * SHAPE normalization: symbol refs sometimes nested (`{symbol:{...}}`),
 * FIELD `content` typed as `unknown` rather than `Rule`, etc. Consolidate
 * those predicates + type guards here rather than scattering per-file
 * shape checks.
 *
 * **Do NOT import from here in `compiler/` or `validate/`.** Code past
 * the evaluate.ts boundary operates on the sittir-internal `Rule` union
 * exclusively. Use the `isSeq` / `isChoice` / etc. guards in
 * `compiler/rule.ts` instead. Importing this module from `compiler/` is
 * a cross-pipeline-leak signal (see MEMORY.md
 * `feedback_rule_case_as_origin_signal`).
 */
```

```text
/**
 * The honest return/input type for DSL functions that accept or
 * produce rules without knowing which runtime they're running in.
 *
 * Broader than sittir's `Rule` union: any object with a string
 * `type` discriminator is a `RuntimeRule`. Consumers that need to
 * access runtime-specific fields (`members`, `content`, `name`,
 * ...) must narrow via the guards in this module (`isContainerType`,
 * `isWrapperType`, `isPrecWrapper`, `isFieldLike`, `isSymbolLike`)
 * or by pattern-matching on `type` literals.
 *
 * Why a supertype rather than a precise union? Both runtimes agree on
 * UPPERCASE type discriminators, but their SHAPES diverge for some nodes:
 * nested `$` symbol refs, `PREC_LEFT` carrying `value` as `number` (sittir's
 * `prec()` strips the wrapper entirely — see `evaluate.ts::prec` — so a
 * PREC-shaped rule only ever appears via the tree-sitter CLI runtime),
 * `content: unknown` rather than `Rule`, `optional` lowered to
 * `CHOICE(x, BLANK)`, etc. (see this file's header, and the SSOT research
 * doc §0's divergence table). Typing `transform()` as returning `Rule` would
 * lie to consumers about these shape differences; typing it as
 * `RuntimeRule` forces an honest narrowing at every inspection point.
 *
 * Intentionally shape-minimal (no index signature) so sittir's Rule
 * interfaces — which don't declare `[k: string]: unknown` — are
 * structurally assignable via the `type` field alone. Consumers cast
 * at property-access sites (e.g. `(r as SeqRule).members`).
 */
```

### `packages/codegen/src/types/diagnostics.ts::module`

```text
/**
 * Unified diagnostics model for sittir codegen.
 *
 * One base `Diagnostic` + three scope-discriminated subtypes:
 *   - GrammarDiagnostic<TRule>     — static, author-facing facts about the grammar
 *   - CompilerDiagnostic<TSubject> — pipeline-phase issues (rule or node)
 *   - RuntimeDiagnostic            — render/read/parse execution
 * `scope` is the discriminant; `ruleId` is the stable back-pointer; `subject`
 * is an optional typed escape hatch.
 *
 * NOTE: UntypedNode is a generated per-grammar type (emitted by emitters/types.ts),
 * not statically importable into the compiler. TSubject defaults to `Rule | unknown`
 * as the documented fallback. Callers with concrete node data may specialize
 * the generic (e.g. CompilerDiagnostic<MyUntypedNode>).
 */
```

### `packages/codegen/src/types/rule-types.ts::SEQ`

```text
/**
 * compiler/rule-types.ts — Rule discriminant tag constants (SLATED FOR REMOVAL).
 *
 * Each constant is exactly its tag value (`SEQ === 'SEQ'`). The `Rule`
 * union in `rule.ts` derives its `type` fields from these via `typeof SEQ`.
 * (UPPERCASE: sittir's IR uses tree-sitter's discriminant case.)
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

### `packages/codegen/src/types/rule-metadata-brand.ts::RULE_METADATA_BRAND`

```text
/**
 * types/rule-metadata-brand.ts — the OPAQUE type for `RuleBase.metadata`.
 *
 * Layering note (debt): `types/` cannot import from `dsl/` (dsl → types ←
 * compiler is the acyclic dependency shape; see docs/compiler-phase-glossary.md
 * "Rule IR"). But `RuleBase.metadata` (types/rule.ts) needs a TYPE here so
 * every phase-gated Rule shape can carry it, while the real provenance shape and
 * its construct/read accessors must live in `dsl/rule-metadata.ts` (only dsl-side
 * code — enrich, wire, diagnostics — is a sanctioned reader of the real shape).
 *
 * This file holds ONLY the brand: a nominal type with no structural properties.
 * `dsl/rule-metadata.ts` imports this brand type and casts through it internally
 * to implement `makeRuleMetadata` / `readRuleMetadata`. Nothing in `types/` or
 * `compiler/` may cast through the brand directly — that would defeat the
 * opacity contract (`feedback_metadata_not_behavior` / decision 3 in
 * docs/superpowers/specs/2026-07-02-rule-type-model-ssot-research.md).
 */
```

### `packages/codegen/src/types/rule.ts::RuleId`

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

### `packages/codegen/src/types/rule.ts::RuleBase::tokenized`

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

### `packages/codegen/src/types/rule.ts::RuleBase::fieldName`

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

### `packages/codegen/src/types/rule.ts::RuleBase.separator.terminated`

```text
// Comma-TERMINATED list family (`(x sep)+ x?`): every element
// trails its own separator, so a single element REQUIRES the
// trailing delimiter (rust `(1,)` vs parenthesized `(1)`).
```

### `packages/codegen/src/types/rule.ts::RuleBase::optionalElement`

```text
// The deleted wrapper was an optional at the ELEMENT POSITION of a
// separated repeat: individual list positions may be blank (array
// elision, `[a, , b]`). Storage for such a slot is
// `Array<X | undefined>` — a hole is a real position holding no
// element, distinct from absence of the position.
```

### `packages/codegen/src/types/rule.ts::RuleBase::prec`

```text
// Precedence vocabulary stamped by the `prec` rule builder. Link
// still consumes PREC/PREC_LEFT/PREC_RIGHT/PREC_DYNAMIC wrapper
// nodes directly this step, so this attribute is reachable on the
// normalized view but not yet populated by the pipeline.
```

### `packages/codegen/src/types/rule.ts::SeqRule`

```text
// ---------------------------------------------------------------------------
// Structural grouping
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/types/rule.ts::RepeatRule.separator.terminated`

```text
/** See RuleBase.separator — comma-terminated list family. */
```

### `packages/codegen/src/types/rule.ts::Repeat1Rule.separator.terminated`

```text
/** See RuleBase.separator — comma-terminated list family. */
```

### `packages/codegen/src/types/rule.ts::SupertypeRule::declared`

`true` when the grammar's `supertypes` names this kind: upstream,
enrich-minted, or added in `grammar.sittir.ts`. Link stamps it where it
builds the rule (`classifyHiddenChoiceRule`); a hidden choice that is a
supertype only by shape has none.

### `packages/codegen/src/types/rule.ts::SupertypeRule::subtypes`

```text
// Each subtype is a real SymbolRule reference (or, for a bare STRING
// choice arm with no natural symbol, one synthesized from its catalog
// entry) — never a name string. This is the same convention every other
// rule-tree reference to another kind uses (SeqRule/ChoiceRule members),
// so subtype kindId/aliasedToId stamp inline on the ref itself
// (`kindId`, `aliasedTo`, `aliasedToId`) instead of a parallel
// name-keyed table — `name` is the storage kind, `aliasedTo` the parse kind.
```

### `packages/codegen/src/types/rule.ts::subtypeParseNamesOf`

```text
/**
 * Storage→parse name pairs for the aliased arms of a supertype's subtypes —
 * projected on demand from `SupertypeRule.subtypes` (single source of truth;
 * replaces the former separately-stored `subtypeParseNames` field).
 */
```

### `packages/codegen/src/types/rule.ts::aliasRestampRequired`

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

### `packages/codegen/src/types/rule.ts::subtypeRestampPairsOf`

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

### `packages/codegen/src/types/rule.ts::StringRule`

A literal aliased to a named symbol carries `aliasedTo` and `aliasedToId`, the parser's name and kind id for the node it reads as.

```text
// ---------------------------------------------------------------------------
// Terminals
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/types/rule.ts::IndentRule`

```text
// ---------------------------------------------------------------------------
// Structural whitespace
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/types/rule.ts::ImmediateTokenRule`

```text
// ImmediateTokenRule exists ONLY within the 'evaluate' phase view.
// `token.immediate()` constructs this real IMMEDIATE_TOKEN-tagged node
// (matching tree-sitter's own dsl.js shape, and grammar-shapes/grammar-json.ts's
// existing `ImmediateTokenRule` model of it) instead of folding straight into
// `TokenRule`'s `immediate: true` — so a dedup/equality check running during
// enrich (e.g. dsl/rule-patterns.ts's `rulesEqual`, which dispatches purely on
// `type`) sees the SAME distinct tag under both runtimes, matching tree-sitter's
// CLI-runtime `token.immediate()` which was never foldable to sittir's shape in
// the first place. The compile boundary (`canonicalRuleTree`) folds every
// IMMEDIATE_TOKEN into `TokenRule` + `immediate: true`, matching what the
// compiler pipeline (Link onward) already expects — see docs/glossary/compiler-model.md's `NodeRef.immediate`.
```

### `packages/codegen/src/types/rule.ts::PrecRule`

```text
// Prec*Rule exist ONLY within the 'evaluate' phase view. `prec`/`prec.left`/
// `prec.right`/`prec.dynamic` construct these (mirroring the PREC/PREC_LEFT/
// PREC_RIGHT/PREC_DYNAMIC shape `grammar-shapes/grammar-json.ts` already
// models for tree-sitter's own dsl.js prec, and that `isPrecWrapper`
// — types/runtime-shapes.ts — already recognizes) so a choice arm's
// precedence wrapping is visible to enrich's minting decisions under BOTH
// runtimes identically. `enrich`'s existing `applyClauseHoist` already
// descends through this exact shape and threads `ambientPrec` — that path
// was previously dead on sittir's own runtime because sittir's `prec` never
// produced a shape it could match. Downstream phases (Link onward) never see
// these — every remaining Prec*Rule collapses back to its content once
// enrich's minting pass completes.
```

### `packages/codegen/src/types/rule.ts::isSeq`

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

### `packages/codegen/src/types/rule.ts::isString`

```text
// isTerminal removed: TerminalRule deleted; terminals classify by shape
```

### `packages/codegen/src/types/rule.ts::SymbolRef`

```text
// ---------------------------------------------------------------------------
// Reference graph
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/types/rule.ts::SymbolRef::position`

```text
// Link adds: index within parent's SEQ
```

### `packages/codegen/src/types/parsekind-collisions.ts::diagnoseParseKindCollisions`

#### body

```text
// Distinctness by stamped id where available: same-id values are the
// same runtime identity even under different names (hidden/visible
// twins); the name is only the fallback key for id-less values.
```

#### body

```text
// Read-time dispatch keys on the WIRE identity — the grammar symbol
// the read stamps as `$type` (the storage-side id for aliased
// occurrences). Distinct storage kinds sharing only a DISPLAY name
// are injective on the wire and need no diagnostic; the defect is
// distinct storage kinds whose WIRE ids coincide. Values without a
// stamped storage id cannot prove the wire distinguishes them, so
// they conservatively share one collision group.
```

### `packages/codegen/src/types/rule.ts::RuleBase::staticSeamBefore`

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

### `packages/codegen/src/types/runtime-shapes.ts::compileAnchoredPattern`

The one place a grammar pattern becomes a JavaScript regex: anchored to the whole text, or to its start when `anchor` is `start`, tried with the `u` flag and then without, returning the regex or the compile error for the caller to report. The leaf guards (`anchoredLeafRegex`) and the emptiness check share it.

### `packages/codegen/src/types/runtime-shapes.ts::patternAcceptsEmpty`

Whether a pattern's anchored regex matches the empty string; a pattern that does not compile does not. `matchesEmpty` asks it for `PATTERN` rules, so every emptiness question about a rule (arm scaffolding, token forms) sees `[a-z]*` as empty.

### `packages/codegen/src/types/rule.ts::aliasTargetOf`

The display name a ref carries (`aliasedTo`), or `undefined` when it has none.

### `packages/codegen/src/types/rule.ts::storageNameOf`

The ref's own storage identity: the rule, or literal symbol, that parsed it.

### `packages/codegen/src/types/rule.ts::BlankRule`

tree-sitter's empty rule, as `blank()` builds it (`dsl/builders.ts::structuralBuilder`). Only the evaluate phase holds one: the compile boundary lowers a bare `BLANK` to the empty choice that the compile phases read as their one blank (`compiler/canonical-rules.ts::canonicalRule`), and a choice with a blank arm becomes `OPTIONAL` there.

### `packages/codegen/src/types/spacing.ts::SpacingAddress`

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

### `packages/codegen/src/types/spacing.ts::SeamAddress`

The seam member of `SpacingAddress`, for the code that builds or reads only
seams: `seamChoice`, `DefaultResolver.resolveSeam`, `seamPartOf`, and the
emitters' kind-edge and edge-arm rows.

### `packages/codegen/src/types/spacing.ts::SeparatorSide`

`before` or `after`: the side of a separator token, or of a seam's token, that
a gap sits on.

### `packages/codegen/src/types/spacing.ts::FlankSide`

`start` or `end`: the end of a flanked array a flank gap sits at.

### `packages/codegen/src/types/spacing.ts::SeamRole`

Where a seam key of the join-seams derivation sits: `before` a rule position, or `element`, before each element of a repeat. `forEachSeamKey` gives `element` to a repeat's content, the one place it adds a `content` segment to the key, and to the wrappers inside it, which share that key. `JoinFacts.tight` keeps each proven-tight rule id's roles, so a reader of the gaps between a list's elements (`elementsAdmitOnlyTight`) can tell them from the seam before the whole list. Collapsing the list folds both into one render rule.

### `packages/codegen/src/types/rule.ts::SymbolRule::copyOf`

The copy a symbol rule refers to, when it is a copy.

### `packages/codegen/src/types/rule.ts::RuleBase::multiplicity`

The repetition shape of a normalized rule, a `Multiplicity` value that says how many elements the rule admits. Present only in the normalize and simplify phases; the link and evaluate phases do not carry it.

### `packages/codegen/src/types/rule.ts::RuleBase::immediate`

Set on a normalized rule that must match with no extras before it. Present only in the normalize and simplify phases.

### `packages/codegen/src/types/rule.ts::RuleBase::separator`

The separator a normalized repeat or list places between its elements, as a `RuleSeparator`. Present only in the normalize and simplify phases; the link and evaluate phases carry the separator on the repeat arm instead.

### `packages/codegen/src/types/rule.ts::AliasRule::content`

The rule the alias wraps. Its matched text is re-labelled as the alias `value`.

### `packages/codegen/src/types/rule.ts::AliasRule::type`

The `ALIAS` tag that identifies an alias rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::AliasRule::named`

Whether the alias produces a named node (`true`) or an anonymous one (`false`).

### `packages/codegen/src/types/rule.ts::AliasRule::value`

The alias target name the content is re-labelled as.

### `packages/codegen/src/types/rule.ts::AliasRule::relaxation`

Optional marker set on aliases that the word-relaxation pass admits. Absent on every other alias.

### `packages/codegen/src/types/rule.ts::BlankRule::type`

The `'BLANK'` tag, the only arm of the evaluate-phase blank rule, which matches the empty alternative.

### `packages/codegen/src/types/rule.ts::FieldRule::_needsContent`

Placeholder flag on a field whose content is not yet filled in. The patch step replaces such a field before evaluation completes, and the post-evaluate invariant rejects one that survives.

### `packages/codegen/src/types/rule.ts::FieldRule::content`

The rule the field wraps. Its matched node is exposed under the field `name`.

### `packages/codegen/src/types/rule.ts::FieldRule::name`

The field name the wrapped child is exposed under in the node's accessors.

### `packages/codegen/src/types/rule.ts::FieldRule::type`

The `FIELD` tag that identifies a field rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::ImmediateTokenRule::content`

The rule whose match must be immediate, with no extras before it.

### `packages/codegen/src/types/rule.ts::ImmediateTokenRule::type`

The `IMMEDIATE_TOKEN` tag that identifies an immediate-token rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::OptionalRule::content`

The rule that may be absent. The enclosing sequence or choice matches with or without it.

### `packages/codegen/src/types/rule.ts::OptionalRule::type`

The `OPTIONAL` tag that identifies an optional rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::PrecRule::content`

The rule the precedence applies to.

### `packages/codegen/src/types/rule.ts::PrecRule::type`

The `PREC` tag that identifies a precedence rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::PrecRule::value`

The precedence level, a number or a name the parser resolves.

### `packages/codegen/src/types/rule.ts::PrecLeftRule::content`

The rule the left-associative precedence applies to.

### `packages/codegen/src/types/rule.ts::PrecLeftRule::type`

The `PREC_LEFT` tag that identifies a left-associative precedence rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::PrecLeftRule::value`

The precedence level, a number or a name the parser resolves, applied with left associativity.

### `packages/codegen/src/types/rule.ts::PrecRightRule::content`

The rule the right-associative precedence applies to.

### `packages/codegen/src/types/rule.ts::PrecRightRule::type`

The `PREC_RIGHT` tag that identifies a right-associative precedence rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::PrecRightRule::value`

The precedence level, a number or a name the parser resolves, applied with right associativity.

### `packages/codegen/src/types/rule.ts::PrecDynamicRule::content`

The rule the dynamic precedence applies to.

### `packages/codegen/src/types/rule.ts::PrecDynamicRule::type`

The `PREC_DYNAMIC` tag that identifies a dynamic-precedence rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::PrecDynamicRule::value`

The numeric dynamic precedence the parser uses to resolve conflicts at run time. Unlike the other precedence arms, it is always a number.

### `packages/codegen/src/types/rule.ts::Repeat1Rule::leading`

Whether a separator is required before the first element: `mandatory` or `optional`. Set on the evaluate-phase arm only.

### `packages/codegen/src/types/rule.ts::Repeat1Rule::trailing`

Whether a separator is required after the last element: `mandatory` or `optional`. Set on the evaluate-phase arm only.

### `packages/codegen/src/types/rule.ts::RepeatRule::leading`

Whether a separator is required before the first element: `mandatory` or `optional`. Set on the evaluate-phase arm only.

### `packages/codegen/src/types/rule.ts::RepeatRule::trailing`

Whether a separator is required after the last element: `mandatory` or `optional`. Set on the evaluate-phase arm only.

### `packages/codegen/src/types/rule.ts::ReservedRule::content`

The rule matched within the reserved-word context named by `context_name`.

### `packages/codegen/src/types/rule.ts::ReservedRule::context_name`

The name of the reserved-word context the rule is checked against. The canonical rules attach it as the word-set name.

### `packages/codegen/src/types/rule.ts::ReservedRule::type`

The `RESERVED` tag that identifies a reserved-word rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::TokenRule::content`

The rule the token wraps. Its matched text is one lexical token.

### `packages/codegen/src/types/rule.ts::TokenRule::type`

The `TOKEN` tag that identifies a token rule in the discriminated union.

### `packages/codegen/src/types/rule.ts::Repeat1Rule::content`

The element repeated one or more times.

### `packages/codegen/src/types/rule.ts::Repeat1Rule::separator`

The separator between elements. A `RuleSeparator` in the link phase and a plain string in the evaluate phase.

### `packages/codegen/src/types/rule.ts::Repeat1Rule::type`

The `REPEAT1` tag that identifies a one-or-more repeat in the discriminated union.

### `packages/codegen/src/types/rule.ts::RepeatRule::content`

The element repeated zero or more times.

### `packages/codegen/src/types/rule.ts::RepeatRule::separator`

The separator between elements. A `RuleSeparator` in the link phase and a plain string in the evaluate phase.

### `packages/codegen/src/types/rule.ts::RepeatRule::type`

The `REPEAT` tag that identifies a zero-or-more repeat in the discriminated union.

### `packages/codegen/src/types/rule.ts::TokenRule::immediate`

Whether the token must match with no extras before it. Required in the link phase and optional in the evaluate phase.

### `packages/codegen/src/types/rule.ts::StringRule::canonical`

The canonical spelling of the string, when it differs from its value.

### `packages/codegen/src/types/rule.ts::StringRule::escape`

The escape text of the string, when it has one.

### `packages/codegen/src/types/rule.ts::StringRule::interpolating`

`true` when the string's text interpolates rather than being literal.

### `packages/codegen/src/types/rule.ts::StringRule::readOnly`

`true` when the string is read but never built.

### `packages/codegen/src/types/rule.ts::StringRule::singleLine`

`true` when the string is confined to one line.

### `packages/codegen/src/types/rule.ts::RuleBase::fixedTokens`

Grammar kind ids of fixed tokens the rule writes that its literal members do not show. That is the kind a literal parses as when it differs from the kind it shows as (its `resolvedKindId`), and the kinds of the literals simplify stripped from under the rule. It is read only through `dsl/rule-attrs.ts::fixedTokensWithin`, and set through `withFixedTokens`.

### `packages/codegen/src/types/rule.ts::RuleBase::spelledFields`

The fields simplify stripped from under the rule because each held one fixed word beside a slot, by the kind that spells each (java's `qualified_super`: `{ field: 'super' }`). The field is no slot of the kind, so this is the one record that the form spells it. It is set through `dsl/rule-attrs.ts::withSpelledFields` and read through `spelledFieldsWithin`.
