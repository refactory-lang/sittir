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
 * `PREC_DYNAMIC`. Semmetree's runtime strips these (see
 * `evaluate.ts::prec`); tree-sitter preserves them. Path addressing
 * treats them as transparent.
 */
```

### `packages/codegen/src/types/runtime-shapes.ts::typeEq`

```text
/** True if `t` equals `upper` (both runtimes now agree on the discriminant case). */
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

### `packages/codegen/src/types/runtime-shapes.ts::module`

```text
/**
 * dsl/runtime-shapes.ts — cross-runtime rule shape utilities.
 *
 * **Scope: DSL layer only.** The predicates here are dual-RUNTIME aware
 * because DSL code runs under two different runtimes:
 *
 *   1. **Semmetree runtime** — `evaluate.ts` injects `grammarFn` as the
 *      global `grammar()`. Rules use semmetree's `Rule` union in
 *      `compiler/rule.ts` (UPPERCASE type discriminators, matching
 *      tree-sitter's own — see decision item 2 in
 *      `docs/archive/superpowers/specs/2026-07-02-rule-type-model-ssot-research.md`).
 *
 *   2. **Tree-sitter CLI runtime** — the transpiled `.smtree/grammar.js`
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
 * the evaluate.ts boundary operates on the semmetree-internal `Rule` union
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
 * Broader than semmetree's `Rule` union: any object with a string
 * `type` discriminator is a `RuntimeRule`. Consumers that need to
 * access runtime-specific fields (`members`, `content`, `name`,
 * ...) must narrow via the guards in this module (`isContainerType`,
 * `isWrapperType`, `isPrecWrapper`, `isFieldLike`, `isSymbolLike`)
 * or by pattern-matching on `type` literals.
 *
 * Why a supertype rather than a precise union? Both runtimes agree on
 * UPPERCASE type discriminators, but their SHAPES diverge for some nodes:
 * nested `$` symbol refs, `PREC_LEFT` carrying `value` as `number` (semmetree's
 * `prec()` strips the wrapper entirely — see `evaluate.ts::prec` — so a
 * PREC-shaped rule only ever appears via the tree-sitter CLI runtime),
 * `content: unknown` rather than `Rule`, `optional` lowered to
 * `CHOICE(x, BLANK)`, etc. (see this file's header, and the SSOT research
 * doc §0's divergence table). Typing `transform()` as returning `Rule` would
 * lie to consumers about these shape differences; typing it as
 * `RuntimeRule` forces an honest narrowing at every inspection point.
 *
 * Intentionally shape-minimal (no index signature) so semmetree's Rule
 * interfaces — which don't declare `[k: string]: unknown` — are
 * structurally assignable via the `type` field alone. Consumers cast
 * at property-access sites (e.g. `(r as SeqRule).members`).
 */
```

### `packages/codegen/src/types/diagnostics.ts::module`

```text
/**
 * Unified diagnostics model for semmetree codegen.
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

### `packages/codegen/src/types/runtime-shapes.ts::compileAnchoredPattern`

The one place a grammar pattern becomes a JavaScript regex: anchored to the whole text, or to its start when `anchor` is `start`, tried with the `u` flag and then without, returning the regex or the compile error for the caller to report. The leaf guards (`anchoredLeafRegex`) and the emptiness check share it.

### `packages/codegen/src/types/runtime-shapes.ts::patternAcceptsEmpty`

Whether a pattern's anchored regex matches the empty string; a pattern that does not compile does not. `matchesEmpty` asks it for `PATTERN` rules, so every emptiness question about a rule (arm scaffolding, token forms) sees `[a-z]*` as empty.

