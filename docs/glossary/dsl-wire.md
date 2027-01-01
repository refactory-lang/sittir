# `packages/codegen/src/dsl/wire` — Function Glossary

Per-function reference for `packages/codegen/src/dsl/wire/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---


### `packages/codegen/src/dsl/wire/wire.ts::getCurrentWireContext`

The active wire context, or null when no rule function wrapped by `wire()` is running. Tests read it; the module's own functions read `currentContext`.

### `packages/codegen/src/dsl/wire/wire.ts::isRetiredAddressKey`

Whether a top-level `edits:` key is a gap, seam or flank spelling rather
than a rule. Those forms were retired when the `options:` block learned to
address a site by its path, and a key that looks like one and names no rule
would otherwise be taken for a structural patch on a rule that does not
exist.

### `packages/codegen/src/dsl/wire/wire.ts::wireRegisterSyntheticRule`

Register a hidden-rule body against the active wire context. Returns
`true` when the context absorbed the call, `false` when there is no
active context (caller falls back to the legacy accumulator). Stores the
body unlabelled (`automatic-variants.ts`'s `withoutLabel`): a minted rule's
own label, if any, belongs on the reference site that names it, not on the
body the mint deposits. It adds the rule being evaluated to the
deposit's owners (`WireContext::depositOwners`).

### `packages/codegen/src/dsl/wire/wire.ts::wireDeclareRuleBody`

Records the body a `rule(name, …)` patch declares at `site`
(`<parent kind>/<patch key>`), as `canonicalRuleText` of the body built from
the name-neutral `$` (`makeSimpleDollarProxy`). The first declaration claims
the name; a later one returns `undefined` when its text is equal and the
first site when it differs, so `resolveRulePlaceholder` can name both places.
The installed rule builds the real body itself (`declaredRuleFn`); this record
exists only for the agreement check.


### `packages/codegen/src/dsl/wire/wire.ts::wireHasAuthoredRule`

```text
/**
 * Whether `rules:` in the active wire() config authors a rule of this
 * name. Patch lowerings that would deposit a synthetic hidden rule ask
 * this first so an authored body is never shadowed by a deposit.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::wireRegisterRefineForms`

```text
/**
 * Register per-rule form declarations against the active wire context.
 *
 * @remarks
 * Invoked by `refine(original, forms)`. The forms list is stored
 * as-is — validation (path resolves to a choice, selections are in
 * range, etc.) happens at codegen time inside `link.ts` or the
 * emitters, not here, because the rule tree may still be mid-transform
 * at refine() call time (enrich not yet fired, transform patches not
 * applied). Deferring validation avoids ordering hazards.
 *
 * Returns `true` when the context absorbed the call, `false` when
 * there is no active context.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::wireGetCurrentRuleKind`

```text
/** Current rule kind on the active wire context, or null when inactive. */
```


### `packages/codegen/src/dsl/wire/wire.ts::wireGetCurrentDollar`

The `$` the active wire context's rule callback was called with (`WireContext.currentDollar`), or undefined outside one. A replacing entry's function receives it (`transform/transform.ts::replacingDollar`).

### `packages/codegen/src/dsl/wire/wire.ts::wireNoteInlineWrite`

Records `rule` as written inline by the running callback's kind (`WireContext.inlineWrites`) and returns it. Outside a rule callback, and while entries apply, it records nothing.

### `packages/codegen/src/dsl/wire/wire.ts::wireIsInlineWrite`

Whether `rule` is a node the running callback's kind wrote inline. A node another kind wrote does not count.

### `packages/codegen/src/dsl/wire/wire.ts::wireIsApplyingEntries`

Whether a kind's `edits:` sets are being applied (`WireContext.applyingEntries`).

### `packages/codegen/src/dsl/wire/wire.ts::wireApplyingEntries`

Runs `fn` with `WireContext.applyingEntries` set, restoring the prior value after. Without a wire context it just runs `fn`.

### `packages/codegen/src/dsl/wire/wire.ts::wireAutomaticVariants`

The current wire context's automatic-variant record (`automaticVariantsOf`).
`resolveFieldPlaceholder` (strip), `resolveAliasPlaceholder` (relabel) and
`withVariantAnnotation` (authored claim) read it while a rule fn runs inside
the context-setting wrapper.

### `packages/codegen/src/dsl/wire/wire.ts::automaticVariantsOf`

A wire context's record. A read with no wire context throws: a label is
only ever stripped, restamped or claimed inside `wire()` or
`withWireContext`.

### `packages/codegen/src/dsl/wire/wire.ts::withWireContext`

```text
/**
 * Install a fresh `WireContext` for the duration of `fn` and return
 * both the callback result and the context so tests can assert on
 * deposits that were registered during the call.
 *
 * Intended for unit tests of DSL helpers (variant/alias/transform/
 * hoist) that need a wire context without going through full wire()
 * composition. Production callers should use `wire()`.
 */
```

An optional `base` grammar seeds the new context's `automaticVariants`
(`getEnrichAutomaticVariants`), so a test exercising DSL helpers against an
already-enriched grammar sees the same labels `wire()` itself would.

### `packages/codegen/src/dsl/wire/wire.ts::patchSetsOf`

A `edits` entry is one patch map or an array of them; this normalizes to the
array form `transform()` consumes as its rest parameter.

### `packages/codegen/src/dsl/wire/wire.ts::composeOrSynthesizePatchedParents`

```text
/**
 * For each patches entry, wrap (or synthesize) its rule fn to apply
 * the declared patch sets via `transform(original, ...patchSets)`. If
 * the author already has a `rules:` entry for the same kind, compose:
 * user fn runs first, the patches apply on its output.
 */
```

A key that names neither a rule of the base (enrich's mints included) nor one of the config's `rules:` joins `WireContext.editedMints`: only a kind the layer mints can give it a body.

### `packages/codegen/src/dsl/wire/wire.ts::buildPatchedParentFn`

```text
/**
 * Build the rule fn for a patches entry. Base-body resolution order:
 *
 *   1. User-supplied `userFn` (from config.rules) — runs first, so a
 *      full rule rewrite sees the base-shape rule tree and the patches
 *      apply on its output.
 *   2. For kinds that another kind's `variant()` mints, read the body
 *      from `context.deposits` — the outer rule fn iterates at its
 *      base-grammar position, ahead of the minted name, and populates
 *      that deposit when its own variant patch resolves. This is how a
 *      minted arm can itself carry patches (rust's `visibility_modifier_public`).
 *      Only minted names are ever deposited, so the lookup needs no
 *      name-shape guard.
 *   3. Otherwise use `original` (the `previous` arg tree-sitter passes —
 *      the base grammar's body of this rule).
 *
 * The patch sets then apply sequentially via
 * `transform(base, ...patchSets)` — the same rest-parameter signature
 * `transform()` has, so an array entry behaves exactly like one call
 * with several maps.
 */
```

The sets apply through `transform/transform.ts::withDirectVariants(base, ...patchSets)`, so the callback's direct `variant` arms are lowered after the entries, the order the entry form uses.

### `packages/codegen/src/dsl/wire/wire.ts::placeholderHiddenName`

```text
/**
 * The rule a placeholder mints when it resolves inside `transform()`,
 * or `undefined` for a non-placeholder value (an already-resolved
 * native rule, a two-arg `field()` result):
 *
 * - `field('x')` (one-arg) → `_kw_x` (only materializes when the captured
 *   content is a bare string; the deferred fn is harmless otherwise).
 * - `variant('y')` under rule kind `K` → `polymorphVisibleName(K, 'y')`,
 *   i.e. the visible `<visible K>_y`.
 * - `alias('z')` (one-arg) → the hidden `_z`.
 */
```

A field placeholder's rule keeps `_kw_x` only when the layer mints one text for `x` (`keyword-names.ts::resolveKeywordNames`); otherwise `_kw_x` stays blank, as it does over content with no string. A `rule('w', body)` mints `w` itself, visible or hidden as the author named
it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::symbols`

The base grammar's predicted symbol facts (`baseSymbolSourceOf`), computed on first use. A patch asks it what a referenced name is to the parser (`wireSymbols`) before any parser exists.

### `packages/codegen/src/dsl/wire/wire.ts::baseSymbolSourceOf`

The predicted `SymbolSource` of the base grammar a wire runs over (`predictedSymbolSourceOf` over its rules, externals, supertypes and inline names), deferred behind a thunk so a wire that never asks does not pay for the prediction. A base with no rules has no symbols to predict, so it yields none.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::textTokens`

The text tokens enrich minted (`getEnrichTextTokens`), each with the rules that reference it. `wireImpl` gives each one a deferred rule function (`makeDeferredContentFn`), so a patch that rewrites its body lands before the minted rule is read.

### `packages/codegen/src/dsl/wire/wire.ts::wireTextTokenOf`

The minted text token a member references, when the member is a SYMBOL naming one; otherwise undefined.

### `packages/codegen/src/dsl/wire/wire.ts::wireTextTokenBody`

A minted text token's current body: the deposit of an earlier patch, or the enriched body.

### `packages/codegen/src/dsl/wire/wire.ts::wireDepositTextToken`

Rewrites a minted text token's body. `rewrite` receives the body so far: the deposit of an earlier patch, or the enriched body. The result becomes the deposit the minted rule's deferred function returns. A token that more than one rule references cannot be rewritten through one of them, since every sharer would change, so it throws, naming the sharers.

### `packages/codegen/src/dsl/wire/wire.ts::wireHasDeposit`

Whether the active wire context holds a deposited body under `name`. Only
rules wire minted from a placeholder are ever deposited, so this is the
stamped fact "wire created this rule" — the flattening classifier reads it
to tell a variant's own rule from an existing kind an unmaterializable
variant arm left in place.

### `packages/codegen/src/dsl/wire/wire.ts::wireRegisterFlattenedParent`

Record `name` as a parent whose rule reduced to a pure choice of its own
variant rules. Registration is a candidacy: `wrapSupertypesCallback`
makes the final decision once every rule has been evaluated.

### `packages/codegen/src/dsl/wire/wire.ts::wrapSupertypesCallback`

Wraps the grammar's `supertypes` callback so registered flattened parents
are appended to the base list, the way conflict groups are appended to
`conflicts`. tree-sitter evaluates `supertypes` after every rule, so the
whole-grammar facts are complete here. A parent is skipped when it is
already listed, or when its name is an alias target: some other rule
presents content as a node of that kind (`namedAliasValues`, read from the
evaluated bodies `recordEvaluatedBodies` keeps). tree-sitter cannot treat
one kind as both a concrete node and a supertype, and node-type generation
panics sorting the supertype graph. typescript's `decorator` aliasing
`decorator_call_expression` to `call_expression` is the case that forces
it. A parent referenced under an alias of its own is listed, and
`dropFlattenedParentAliases` drops those aliases once the grammar is
evaluated.

### `packages/codegen/src/dsl/wire/wire.ts::overriddenList`

One grammar list as the override sees it: the base grammar's list (its callback evaluated through the simple `$` proxy), or the override's callback applied to that list, or the override's literal list. The one reader of `extras`, `precedences` and `supertypes`.

### `packages/codegen/src/dsl/wire/wire.ts::wireIsExtraRule`

Whether `name` is one of the grammar's `extras` rules in the active wire context. The whole-arm variant hoist asks before restructuring a parent: tree-sitter rejects a non-token rule inside an extra, and an extra is lexical, so its variants keep the per-arm form and gain nothing from a supertype.

### `packages/codegen/src/dsl/wire/wire.ts::extraRuleNamesOf`

The names of the grammar's extra rules: the names in the evaluated `extras` list (`WireLists`), closed over supertypes by `extrasClosure`. A supertype listed in `extras` contributes each member of its choice body, and a supertype whose members are all extras is one. A supertype's members are read from its body in the base: a grammar result's evaluated rule, or a bare grammar's callback called with a plain `$`. This is the DSL-side reading of the same fact the compiler's `triviaKinds` reads from the node map, through the same closure. Patterns in the list carry no name and are skipped.

### `packages/codegen/src/dsl/wire/wire.ts::protectedWireRuleNames`

The rule names wire keeps alive whether or not the grammar references them: the deposit names, and the `renderAs`
and `visibleExternals` names its config evaluated to. A layer's records join them with the supertypes as
`protectedRuleNames` (`layer.ts::ownRecordsOf`), and `reachableRuleNames` counts them as roots, so the canonical prune
and the dead-mint pass keep the same rules.

### `packages/codegen/src/dsl/wire/wire.ts::upstreamSymbolNames`

The names the upstream grammar defines: its rules and its externals, read the way wire reads every upstream list (the grammar object or its `grammar` field; an `externals` callback run over a symbol proxy).

### `packages/codegen/src/dsl/wire/wire.ts::upstreamConflictSets`

The upstream grammar's own `conflicts`, as rule-name sets. The upstream `grammar()` has already run the conflicts callback, so each entry is names or symbols.

### `packages/codegen/src/dsl/wire/dead-mints.ts::ruleListEntries`

The rule-list entries of an `extras` value in either runtime's shape; an entry that is not a symbol, string or pattern contributes nothing.

### `packages/codegen/src/dsl/wire/dead-mints.ts::reachableRuleNames`

The rules a wired grammar reaches, walking SYMBOL references from its roots: `grammarRootNames` (the start rule and the rules the extras name), the supertypes, the externals, the `word` rule (named as a string or a `SYMBOL`, read through `symbolNamesOf` like the lists) and the names wire protects, which the context carries (`protectedWireRuleNames`). It reads the grammar's final rules, so every wire rewrite, rename and pattern replacement is already in them.

### `packages/codegen/src/dsl/wire/dead-mints.ts::ReachableGrammar`

The parts of a grammar reachability reads: the rules, extras, supertypes, externals and `word`.

### `packages/codegen/src/dsl/wire/dead-mints.ts::DeadMintCtx`

What reachability reads beside the grammar: the rule names wire protects, which count as roots.

### `packages/codegen/src/dsl/wire/dead-mints.ts::deadEnrichMints`

The rules enrich minted that a grammar has and does not reach, given the reachable set (`reachableRuleNames`) the caller computed once, so the same reachability also decides which inherited dead mints stay dead. It changes nothing: the layer pass blanks what it names (`layer.ts::completeLayer`).

### `packages/codegen/src/dsl/wire/dead-mints.ts::withoutDeadNames`

A rule-name list (`inline`, `supertypes`) without the entries that name a dead rule. A value that is not a list is returned as is.

### `packages/codegen/src/dsl/wire/derivation-records.ts::DerivationRecords`

What the conflict loop needs from the reshaping: `upstreamConflicts`, the conflict sets the upstream grammar declared itself (its own `conflicts`, never semmetree's), and `sourceEdges`, one step from a reshaped rule's name toward the upstream rule it came from. `derive-conflicts.ts::sourceChain` follows the edges to a fixpoint. With them travel the facts the conflict diagnostics report (`ConflictConfig`), and `upstreamDynamicPrecedence` and `dynamicPrecedence`: for every rule of the upstream grammar and of the wired grammar that has any, its `prec.dynamic` values (`dynamicPrecedenceOf`).

### `packages/codegen/src/dsl/wire/derivation-records.ts::dynamicPrecedenceOf`

The `prec.dynamic` values in each rule's body, wherever the wrapper sits, for the rules that have any. Read before canonicalization, which peels the wrappers.

### `packages/codegen/src/dsl/wire/derivation-records.ts::ConflictConfig`

What the config says about conflicts: the resolutions the grammar imported (`resolutions`, the base sets, and `boundResolutions`, the bound sets the layers above the first carry, empty in layer 1), and whether it authors a `conflicts` block, which is never applied (`compiler/diagnostics/conflicts.ts::conflictRecords` blocks on it).

### `packages/codegen/src/dsl/wire/derivation-records.ts::variantEdgesOf`

The variant records: every SYMBOL reference that carries `annotations.variantOf` names a variant of that owner (`transform.ts::withVariantAnnotation`). Read off the final rules, so every rename is already applied to both names.

### `packages/codegen/src/dsl/wire/derivation-records.ts::derivationRecordsOf`

The records of a grammar's final rules, built once its rule callbacks have all run, so `liftNames` is complete. Beside the source edges they carry the upstream grammar's own conflict sets, the conflict config, and the dynamic precedences of the upstream grammar and of the final rules. One edge per rule, set from two records in order, the later winning:

1. a lift rename (`liftNames`, written by `wireRenameLift`) maps the new name to the lift's;
2. a variant maps to its `variantOf` owner. It wins over a rename: a hoisted variant made from a lift is both renamed from the lift's mint name and a variant of its parent, and the parent is the upstream rule, while the lift name is a mint with no upstream source.

A name the upstream grammar defines (a rule or an external) never gets an edge; it is its own source. Automatic arm labels put `variantOf` on references to existing upstream rules too, and an upstream rule is not reshaped by being labelled. A promoted group gets no edge: it is an upstream rule unchanged, and its visible name is an alias, which a conflict report never names. Any other enrich mint has no record here and so no source.

### `packages/codegen/src/dsl/wire/derivation-records.ts::DerivationCtx`

What the records are derived from beside the final rules: the upstream grammar, the lift names and the conflict config.

### `packages/codegen/src/dsl/wire/derivation-records.ts::sortedValues`

A rule's `prec.dynamic` values in ascending order, the form the records report and compare.

### `packages/codegen/src/dsl/wire/derivation-records.ts::dynamicPrecedenceBySource`

Upstream's `prec.dynamic` values and the values that landed, for every upstream rule that has values or received
some (`SourceDynamicPrecedence`). Every final rule's values land on its upstream source (`dsl/conflict-resolutions.ts::sourceChain`
over the reshaping edges), so a value that moved onto a variant or a split-out rule counts for the rule it came from:
the comparison is by what the parse path carries, not by where the wrapper sits. Both sides are read before
canonicalization, which peels the wrappers. The dynamic-precedence diagnostics
(`compiler/diagnostics/dynamic-precedence.ts::dynamicPrecedenceRecords`) read it.

### `packages/codegen/src/dsl/wire/derivation-records.ts::SourceDynamicPrecedence`

One upstream rule's dynamic precedence on both sides: `upstream`, its own `prec.dynamic` values; `landed`, the values
of the final rules whose source it is; and `landedIn`, those rules' names. Both value lists are in ascending order
(`sortedValues`).

### `packages/codegen/src/dsl/wire/wire.ts::symbolNamesOf`

The names in a list of rule references: bare strings and `SYMBOL` objects, anything else dropped. Shared by `baseExternalNames` and `extraRuleNames`.

### `packages/codegen/src/dsl/wire/wire.ts::baseExternalNames`

The external scanner tokens of the base grammar, by symbol name. Only the base
list is consulted: a grammar's own `externals:` callback may carry side effects
(python registers roles inside it), so wire never evaluates it.

### `packages/codegen/src/dsl/wire/wire.ts::injectPlaceholderHiddenRules`

A `rule()` name that is already a rule of the grammar (authored, base, or
patched), or an external, is refused: installing nothing would silently drop
the body. The first `rule()` of a name claims it, and later ones with the
same name are the same rule; `resolveRulePlaceholder` checks their bodies
agree. A `rule()` name is installed as `declaredRuleFn`, every other mint as
`makeDeferredContentFn`.

```text
/**
 * Walk every patch value in the patches config at wire() time and
 * pre-register the hidden rule each placeholder mints, as a deferred-
 * content fn that reads the deposit when tree-sitter iterates to it.
 * Names already present (authored, or minted earlier in the walk) are
 * left alone, and so is a name the base grammar declares as an external
 * scanner token: `alias('x')` over `$._x` re-faces the token in place
 * and mints nothing, and a rule of the same name would give the parser
 * an internal fallback production for that token.
 *
 * Registration order is parser symbol order: tree-sitter appends these
 * keys to the base grammar's rule map in insertion order and numbers
 * symbols in that order, so the `edits` block's declaration order —
 * kind by kind, patch set by patch set, value by value — is the order
 * the minted hidden rules take in grammar.json. Reordering entries
 * therefore moves kind ids.
 *
 * Two-arg `field(name, content)` calls are already resolved to native
 * rules at module-load time (by `field.ts::field`) and their
 * `_kw_<name>` registrations route through the wire context directly
 * when a context is active; only placeholder objects that stay
 * unresolved until `transform()` fires need this pass.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::defaultAbsentVariantName`

The absent-case rule a patch map will mint without naming it: when any
`variant()` entry addresses a choice through an optional (`N/0/M`) and none is
declared `{ absent: true }`, the hoist names the absent case
`<parent>_${ABSENT_VARIANT_NAME}`, so wire pre-registers that name with the
others. If the hoist then does not fire, nothing deposits it and orphan
pruning removes the empty rule in both pipelines.

### `packages/codegen/src/dsl/wire/wire.ts::declaredRuleFn`

The rule function a `rule(name, body)` installs: it builds `body($)` from the
`$` the executing pipeline hands this rule (tree-sitter's CLI, then semmetree's
evaluate). The body's references are therefore checked by that pipeline's
own undefined-rule check and attributed to `name`, not to any parent that
patched a reference to it in.

### `packages/codegen/src/dsl/wire/wire.ts::makeDeferredContentFn`

```text
/**
 * Build the deferred-content placeholder for a single hidden rule.
 *
 * @remarks
 * The returned fn is invoked by tree-sitter (or semmetree's grammarFn)
 * during rule iteration. Resolution order — first match wins:
 *
 *   1. **Wire deposit** — content captured at `transform()` /
 *      `variant()` / `alias()` resolve time via
 *      `wireRegisterSyntheticRule`. This is the authoritative source
 *      when a placeholder actually synthesizes.
 *
 *   2. **Pre-existing base rule (`previous`)** — when the hidden name
 *      already exists in the base grammar (e.g. rust's `_kw_move`
 *      registered by `dsl/enrich.ts` as `STRING('move')`, then
 *      referenced via `$._kw_move` inside async_block / gen_block /
 *      closure_expression). The deferred fn receives the pre-existing
 *      base rule as its second argument — returning it preserves the
 *      base body when no deposit overrides it. Without this fallback,
 *      the deferred fn would overwrite enrich's good content with
 *      `blank()`, breaking every rule that uses the hidden symbol.
 *
 *   3. **`blank()` fallback** — when neither source has content.
 *      An orphaned blank rule is pruned at the compile boundary
 *      (`canonicalGrammar`), so it doesn't pollute the grammar.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::wrapAllRuleFns`

```text
/**
 * Wrap every rule fn in the outgoing rules bag so the wire context is
 * active (and `currentRuleKind` set) while the fn runs. Saves and
 * restores both values so nested / re-entrant grammar calls don't leak
 * state into each other.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::wrapOneRuleFn`

```text
/**
 * Wrap a single rule fn. Captures the caller's previous context +
 * currentRuleKind, installs this context, runs the fn, restores.
 */
```

The callback's `$` is installed and restored the same way (`WireContext.currentDollar`), so a replacing entry applied while the callback runs receives it. The callback's result has its direct `variant` arms lowered to entries (`transform/transform.ts::withDirectVariants`) before it is returned. For a kind with `edits:` entries the callback is `buildPatchedParentFn`'s, which has already lowered them after its sets, so this pass finds no label.

### `packages/codegen/src/dsl/wire/wire.ts::wrapInlineCallback`

```text
/**
 * Wrap the user's `inline` callback so synthesized `_kw_*` helpers drain
 * into the returned inline list after rule evaluation deposits them.
 *
 * @remarks
 * Tree-sitter evaluates metadata callbacks after rules, so the set is
 * complete by the time this runs. `_kw_*` helpers are leaf token rules,
 * which satisfies tree-sitter's inline restrictions.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::buildWiredInlineFn`

```text
/**
 * Build the wired inline callback that appends synthesized keyword-helper
 * names to the grammar's inline list.
 *
 * @remarks
 * Name-based dedupe matters here for the same reason as `appendDedup` in
 * evaluate.ts: every `$._kw_x` lookup produces a fresh symbol object.
 */
```

The callback records the names of the list it returns, renamed and with the layer's whole-rule copies enlisted as the layer does it (`enlistWholeCopies`), in `WireContext::inlinedRules`, which `mintRankedLevels` reads. The list it returns is unchanged: the layer enlists those copies itself.

#### body

```text
// Filter OUT visible-group mint sources (see WireContext.inlineRemovals):
// leaving `_src` in `inline:` makes tree-sitter erase the rule before
// table construction, vaporizing `alias($._src, $.visible)` — and with
// it the minted kind's entire parser identity — while the IR still
// models the kind. Un-inlining keeps the mint real on both sides.
```

#### body

```text
// An orphaned synthetic (its owner was redeclared by an authored
// `rules:` override, dropping the mint's only reference) must not
// reach `inline:` — tree-sitter warns `inline rule '<name>' is
// not defined` and discards it (typescript's `_object_arm1`).
```

### `packages/codegen/src/dsl/wire/wire.ts::collectInlineNames`

```text
/**
 * Extract rule names from an `inline:` callback result using the same
 * name semantics tree-sitter stores in the final grammar.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::nativeInlineRef`

```text
/**
 * Resolve an inline entry through the runtime's native symbol constructor.
 *
 * @remarks
 * Semmetree's evaluator injects `symbol(name)` as part of the baseline DSL
 * globals; tree-sitter metadata callbacks always receive the `$` proxy, so
 * falling back to `$[name]` keeps the callback native-shaped there too.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::symbolizeRef`

```text
/**
 * Produce a symbol-shaped object for a variant-child kind name that
 * isn't a declared tree-sitter rule.
 *
 * @remarks
 * Variant conflict names (e.g. `array_expression_repeat`) are parse-tree
 * node kinds produced by `alias($._rule, $.kind)` — they never appear
 * as declared rules in `opts.rules`, so tree-sitter's `RuleBuilder`
 * proxy returns a `ReferenceError` when we try `$[name]`.
 *
 * We construct the SYMBOL object directly. Tree-sitter's `normalize()`
 * accepts any object with a string `type` property (the default branch
 * of its switch), so `{type: 'SYMBOL', name}` passes through and its
 * `.name` is what gets stored in `grammar.conflicts`. This mirrors
 * what the legacy `installGrammarWrapper` did by post-appending bare
 * strings to the already-normalized conflicts array.
 *
 * `$` is unused but kept in the signature so any future caller that
 * wants to fall back to the proxy lookup for real rule names can do so
 * without changing the surface.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::makeSimpleDollarProxy`

```text
/**
 * Build a minimal `$` proxy that returns `{ type: 'SYMBOL', name }` for any
 * property lookup. Used to eagerly evaluate pattern-candidate rule fns so we
 * can inspect their bodies without requiring the full semmetree evaluate pipeline.
 *
 * The proxy works in both the semmetree runtime and tree-sitter's CLI runtime
 * (where `$.<name>` normally returns a CLI-native object) — both now agree on
 * UPPERCASE discriminants, so the explicit `SYMBOL` here matches either path.
 * Eagerly evaluated bodies are only compared structurally — they don't enter
 * the grammar itself.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::replaceInBodyRt`

```text
/**
 * Recursively walk a rule body and replace any sub-tree that structurally
 * matches a pattern candidate with a SYMBOL reference. Returns the original
 * object reference when nothing changed (cheap change-detection for the caller).
 *
 * Always emits a bare tree-sitter-native `{type:'SYMBOL', name}`. The layer
 * pass runs it (via `applyWirePatternReplacement`) under both runtimes, and
 * semmetree's compile boundary canonicalizes the reference like every rule body.
 *
 * @param rule - The rule body to search (RuntimeRule, any shape).
 * @param candidates - The list of detected pattern candidates.
 */
```

A replaced sub-tree is re-labelled (`relabelledArm`, against the matched
rule) rather than left bare: a candidate's own site may be an automatically
or author-labelled arm, and the SYMBOL (or, for an `aliasAs` candidate, the
ALIAS) it collapses to needs the same label to keep standing in for it.
Takes the record as a lookup (`automatic`, passed down from
the pattern-replacing wrapper) rather than reading the current wire context:
the pattern-replacing wrapper runs outside the context-setting rule
wrapper, so no context is current when it executes. The lookup is called
only when a replacement happens.

#### body

```text
// Check if THIS node matches any candidate.
```

#### body

```text
// Emit a SYMBOL reference in the shape matching the candidate's body.
// When the candidate has an aliasAs target, wrap the symbol in an
// ALIAS so tree-sitter emits the visible kind at every match site
// (otherwise tree-sitter inlines the hidden `_<name>` body and the
// kind never appears as a CST node).
```

#### body

```text
// Recurse into children.
```

### `packages/codegen/src/dsl/wire/wire.ts::unmatchedGroupPatterns`

The `groups:` entries whose hidden rule (`_<key>`) no rule of a layer's final rules references, in declaration order: elevations that never fired. A refused entry has its own report and is not listed (`WireContext::groupRules`). An entry counts only when its rule has a complex body (`rule-patterns.ts::isComplexBody`). A reference from inside a pattern rule does not count: a declared group, or an authored hidden rule with a complex body that the base lacks. A held copy holds its source: the copy effects (`effects`, the layer's inherited ones and its own) name each copy's source, and the source of a held copy counts as referenced, through any chain of copies. A narrowing that copies the group at every position its site holds it, because the group is not exclusive to one position, leaves the group's own rule referenced nowhere, yet its elevation fired through the copy. The layer pass asks it over its final rules, after the dead mints are blanked, and keeps the result as its own `bodyPatternZeroMatches` (`layer.ts::completeLayer`).

### `packages/codegen/src/dsl/wire/wire.ts::withStringGlobalShim`

```text
/**
 * Temporarily inject a `string()` DSL global matching evaluate.ts's own
 * `string(value) => {type:'STRING', value}` shape, for the duration of `fn`.
 *
 * Tree-sitter's own CLI runtime provides `blank`/`alias`/`sym`/`seq`/etc. as
 * globals (see `tree-sitter-cli`'s `dsl.d.ts`) but NOT `string` — that's a
 * semmetree-only extension `evaluate.ts`'s `saveAndInjectDslGlobals` injects for
 * the semmetree-pipeline path only. `visibleExternals:` config bodies are
 * evaluated from BOTH runtimes (this file needs the hidden-name KEYS to
 * build the SYMBOL→ALIAS rewrite map), and the config's prescribed value
 * shape (`string(lit)`, matching `renderAs:`) calls `string(...)` — under
 * the tree-sitter-CLI runtime that would throw `ReferenceError: string is
 * not defined` with no shim. Injected only when absent so semmetree's own
 * evaluate.ts-provided `string` (identical shape) is never shadowed.
 */
```

```text
// ---------------------------------------------------------------------------
// visibleExternals — SYMBOL→ALIAS rewrite (tree-sitter-CLI-runtime path)
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/dsl/wire/wire.ts::rewriteVisibleExternalRefsRt`

```text
/**
 * Recursively rewrite every `{type:'SYMBOL', name}` reference whose `name`
 * is a `visibleExternals:` key into `{type:'ALIAS', content:<the symbol>,
 * named:true, value:<visible name>}` — see `VisibleExternalsConfig`'s doc
 * comment for the full mechanism. Wire runs it under both runtimes.
 *
 * An alias whose content is a lone symbol is left as it is: it already
 * names its symbol, and an outer alias decides the displayed name, so a
 * second alias inside it could never show. That makes the rewrite
 * idempotent: a layer that wires a completed one adds no second alias.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::buildVisibleExternalsRewritingFn`

A rule fn whose result records its authored aliases of externals (`recordAuthoredExternalAliases`) and has its references to the externals `WireContext.visibleAs` makes visible rewritten into named aliases, reading the record when the rule is evaluated.

### `packages/codegen/src/dsl/wire/wire.ts::stampHoistedFn`

Wrap a `groups:` rule fn so its body carries `annotations.hoisted`. A
`groups:` entry is a declaration that the minted rule is a form of its parent;
the stamp is made where the body is produced so it reaches both executions of
the grammar (tree-sitter's CLI and semmetree's `evaluate()`). An authored hidden
rule that serves as a pattern is an ordinary rule, and is not stamped.


### `packages/codegen/src/dsl/wire/wire.ts::applyWireVisibleExternalsRewrite`

Wraps every rule fn (authored and injected passthroughs) so the SYMBOL references its body makes to an external the `renderAs:` record makes visible (`WireContext.visibleAs`) are rewritten into named visible aliases. The wrapper reads the record when the rule is evaluated, since wire settles it over the externals list the runtime's `externals` call returns (`evaluatingExternals`), which a layer may extend. Nothing is wrapped when the base has no externals, the record is empty and the layer appends none. Every layer's wire applies it, over its base's rules too, so it must be idempotent.

### `packages/codegen/src/dsl/wire/wire.ts::withEnrichedWhitespace`

The `visibleExternals:` bodies wire runs with, and the whitespace collisions it stamps on the wire context. The
whitespace-member bodies enrich minted (`getEnrichWhitespace`) merge over the bodies the grammar's own entries
evaluated to, so every consumer (the layer's records, the base-rule passthrough, the visible-name rewrite) sees one
record. Enrich owns the whitespace vocabulary and a grammar's `visibleExternals:` holds only its own scanned externals
(typescript's automatic semicolons), so a key that redeclares a minted member is a `visibleExternals` collision: the
minted body wins and the collision, with enrich's upstream ones, reaches the gate as `whitespace-mint-collision`.
With no minted bodies the grammar's own bodies are unchanged.

### `packages/codegen/src/dsl/wire/wire.ts::applyWirePatternReplacement`

```text
/**
 * Detect author-declared pattern rules and wrap all non-pattern rule fns so
 * their outputs have matching sub-trees replaced with SYMBOL references.
 *
 * It is the one pattern injection, for both runtimes: the layer pass
 * evaluates every wrapper once, inside wire's externals entry.
 *
 * A candidate is an authored `_`-prefixed rule whose evaluated body is
 * complex (SEQ ≥2, CHOICE ≥2, or REPEAT with non-trivial content). Nothing
 * is evaluated when the wrappers are installed: the first call of any wrapper
 * evaluates every authored rule once with the runtime's own builder, hidden
 * rules first, and detection reads those bodies.

 */
```

#### body

```text
// Detection: any `_`-prefixed rule the author declares in `rules:` with
// a complex body is a structural pattern candidate, the hidden
// counterpart of a `groups:` entry.
```

#### body

```text
// Eagerly evaluate with a null previous. Rules whose body depends on
// `original` (transform-based overrides) will likely return undefined,
// null, or throw — all safely skipped.
```

#### body

```text
// Body-pattern groups path: each `groups:` entry is a body-pattern
// candidate. The KEY is the visible kind name; internally we synthesize
// a hidden `_<key>` rule with the body, and emit `alias($._<key>, $.<key>)`
// at every match site so tree-sitter exposes the visible kind as a CST
// node.
```

#### body

```text
// Register the hidden rule body so tree-sitter has a definition
// for the symbol the alias() wrappers will reference. Wrap via
// wrapOneRuleFn directly (this fn runs after wrapAllRuleFns) so
// the declared body is returned inside a proper wire context.
```

The wire context is required: each `groups:` mint is wrapped in it, and the
pattern-replacing wrappers read its automatic-variant record.

### `packages/codegen/src/dsl/wire/wire.ts::RenderAsConfig`

```text
/**
 * A function taking the grammar's `$` proxy and returning a record from
 * external-symbol-name to a semmetree DSL rule body.
 *
 * The returned bodies are used by semmetree's slot/render/factory pipeline
 * AS IF they were regular author-written rules. They are stripped from
 * the grammar that reaches tree-sitter (the external scanner still
 * produces the symbol). Supported body forms include `string(lit)` for
 * literal stamping and `blank()` for zero-width markers that collapse
 * the surrounding `choice(...)` into `optional(...)`.
 *
 * @example
 *   renderAs: ($) => ({
 *     _outer_block_doc_comment_marker: string('!'),
 *     _automatic_semicolon: blank(),
 *   })
 */
```

```text
// ---------------------------------------------------------------------------
// RenderAsConfig — semmetree-side rule bodies for external scanner symbols
// ---------------------------------------------------------------------------
```

```text
/**
 * External-scanner symbol → nominal render body, semmetree-side ONLY. The parser
 * is untouched: the symbol keeps its CST visibility exactly as the base
 * grammar declares it. Bodies are nominal shapes — read-produced leaves render
 * verbatim from wire text; the body's job is to give factory-built nodes a
 * render rule and to carry declared token facts. `token.immediate(...)` is the
 * one wrapper a body may use (the compile boundary folds it into the rule's
 * `immediate`/`tokenized` attrs); `prec()` and other wrappers leak past those
 * folds and must not appear.
 *
 * Deliberately separate from {@link VisibleExternalsConfig}: a render body and
 * CST visibility are independent facts. A hidden external may carry a
 * `renderAs:` body while its visible name comes from a rules-block alias
 * (python's `_string_content` → `string_fragment`) — deriving visibility from
 * body presence would mint a second, competing alias for such symbols.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::WireContext`

`ruleBodies` holds, per `rule()` name, the canonical text of its declared
body and the first site that declared it (`wireDeclareRuleBody`).
`renderAs` and `visibleExternals` hold the bodies the config's callbacks evaluated to (`evaluatedConfig`), the latter with enrich's whitespace bodies. `whitespaceCollisions` holds the whitespace names the grammar also defines (`withEnrichedWhitespace`), which the layer's records carry to the gate. `automaticVariants` is the context's one automatic-variant record, made when
the context is built and never at a read site (`seedAutomaticVariants`): a
copy of the base's record when the base went through `enrich`, otherwise an
empty record, because without an enrich pass no label is automatic. A
malformed record on the base is an error. Wire edits the copy (restamps add
keys, authored label writers remove them) and the layer record carries it to link.
Every reader gets it through the context:
`resolveFieldPlaceholder` reads it (via `wireAutomaticVariants`) to strip a
label from content a patch pulls under a `field()`; `resolveAliasPlaceholder`
(also via `wireAutomaticVariants`) and `replaceInBodyRt` (passed down
explicitly through the pattern-replacing wrapper, since it runs outside the
context-setting rule wrapper) read it to restamp a label at a rewritten
site — so an arm's label stays consistent across a patch or a group
body-pattern substitution.

```text
/**
 * Per-`wire()`-invocation state. All fields are mutable so DSL helpers
 * (variant/alias/conflict registration) can push into them while the
 * rule-fn wrapper has this context installed.
 */
```

```text
// ---------------------------------------------------------------------------
// WireContext + module-level current pointer
// ---------------------------------------------------------------------------
```

`baseSupertypeNames` is the base grammar's supertypes list (`baseSupertypeNamesOf`): the fact the rename path reads to tell a supertype lift from a hoisted group, and a copy's reference reads to leave a supertype's copy bare (`primitives/copy.ts::copyReference`). `layerBodies` holds the body each rule's own layer function gave, and `pendingRules` the functions that have not run yet (`evaluateLayerRule`); a refused entry undoes both, so a rule a copy evaluated inside it runs again later. `keywordMints` maps each keyword rule the layer minted to its field (`wireMintKeyword`).

`activeEntryPath` is the path of the entry applying now (`wireWithPatchSites`). `copies` holds each copy the layer made, by name, with its effect (`wireCopy`); `copyReferences` maps each reference `copy()` or a path returned to its copy, and `copyDepth` counts the copy edits applying now (`insideCopy`). `entry` is the scope of the edits entry applying now (`wireEntry`), or null between entries. What each key does when an entry is refused is classified once, in `WIRE_ENTRY_ROLES`.

### `packages/codegen/src/dsl/wire/wire.ts::authoredFieldSites`

The sites each kind's authored patches mark with `field()`, each an index path and the field's name, read from `edits:` (every patch map of an entry, in order). Only all-index paths count; a path with a field-name or kind-match segment addresses no fixed position. Enrich receives the map as `fieldSites`, so the token-form hoist knows which choices are fields' values, and an element supertype knows its slot's authored name, before any patch is applied.

### `packages/codegen/src/dsl/wire/wire.ts::baseSupertypeNamesOf`

The names in the base grammar's `supertypes`, evaluating the list when the base declares it as a callback.

### `packages/codegen/src/dsl/wire/wire.ts::wireSymbols`

The active wire context's predicted symbol facts (`WireContext.symbols`), or undefined outside a wire.

### `packages/codegen/src/dsl/wire/wire.ts::wireIsBaseSupertype`

Whether the active wire context's base grammar lists a rule as a supertype.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::ruleCauses`

The `rules:` entries' declarations by name (`reauthored` or `vocabulary`),
read from each rule function with `ruleCauseOf`. Together with
`undeclaredRules` it partitions `authoredRuleNames`.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::undeclaredRules`

The `rules:` entries whose function carries no declaration (bare bodies).

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::reservedCauses`

The config's `reserved:` sets' declarations by set name, read from each set's function with `ruleCauseOf`. With
`undeclaredReserved` it partitions the sets the config declares.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::undeclaredReserved`

The config's `reserved:` sets whose function carries no declaration.

### `packages/codegen/src/dsl/wire/wire.ts::declaredCauses`

Partitions config functions by whether `ruleCauseOf` finds a declaration on them: the declarations by name, and the
names with none. Rules and reserved sets are declared the one way.

### `packages/codegen/src/dsl/wire/wire.ts::declaredRuleCauses`

Partitions the config's `rules:` functions into `ruleCauses` and
`undeclaredRules` for the wire context (`declaredCauses`), and seeds its `patchSites` with a
`field` site for each field a `reauthored` rule declares an upstream path moved
to (`ReauthoredOptions`).

### `packages/codegen/src/dsl/wire/wire.ts::declaredReservedCauses`

Partitions the config's `reserved:` sets into `reservedCauses` and `undeclaredReserved` for the wire context
(`declaredCauses`).

### `packages/codegen/src/dsl/wire/wire.ts::PatchSite`

One `edits:` entry: the owner kind it patches, its path key, and the form
of its placeholder (`PatchForm`: `field`, `variant`, `alias`, `rule`,
`default`, `group`, `flatten`, `regex`, `refine`, `preference`, `narrow`, `lead`, or `literal` for a raw
rule value), with the placeholder's name where it has one. `renames` lists the fields a one-argument `field()` entry relabelled (`WireContext.renamedFields`): the old names beside `name`'s new one, several where the entry unifies a choice's arms, recorded where the entry applied. Each is the first name when entries at one site relabel in turn, in one layer or across layers. An entry that replaces the field's content records none. So the reauthored-field guard reads a rename in a variant the rule mints, or at a position the rule's own layout moved, without matching paths against upstream's rule. `lifts` names the enrich lifts the entry rewrote or
renamed while it applied (`WireContext.liftClaims`), so the diagnostic records credit it with the records those
lifts own.

### `packages/codegen/src/dsl/wire/wire.ts::patchSiteKey`

A patch site's identity, `owner|path|form`: the key of `WireContext.patchSites` and `WireContext.liftClaims`.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::patchSites`

Every `edits:` entry applied under this wire context, and every field a
`reauthored` rule declares moved (`declaredRuleCauses`), keyed by
owner|path|form so an entry recorded by a rule function that runs more than
once counts once.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::currentDollar`

The `$` of the rule callback running under this context, set and restored with `currentRuleKind` (`wrapOneRuleFn`); undefined between callbacks. Under a refused entry it is `'scoped'`: it holds only while one entry is applied.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::inlineWrites`

The rule nodes a verb wrote while a rule callback ran, each with the kind whose callback wrote it (`wireNoteInlineWrite`). Keys are the nodes themselves, so a site is the member a path resolves to, however the path is spelt. A copy of a node is not in the map unless it is noted itself. Under a refused entry it is `'unreached'`: no entry reaches it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::applyingEntries`

True while a kind's `edits:` sets apply (`wireApplyingEntries`). Verb writes in that span are entries, not inline writes. Under a refused entry it is `'scoped'`: it holds only while one entry is applied.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::baseRuleBodies`

The rule bodies of the base `wire()` received (the enriched grammar's
rules), read-only. A lift with no patched body falls back to them.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::liftBodies`

The patched lift bodies: every enrich group-lift body a patch rewrote, by lift
name. Patches write here, never into the base, so the upstream grammar and
its enriched form stay untouched.

### `packages/codegen/src/dsl/wire/wire.ts::wireGetLiftBody`

A lift's body as the rule whose edits run now has it (`liftVersionFor`): that rule's own version, else the version of the innermost enclosing lift that has one, else the body before any holder edited it. A lift no holder edited gives its current body (`currentBodyOf`): its patched body, else the body its own layer function gives, else the base body. So one holder never edits on top of another's edit, and an edit through the lift's holder applies after the lift's own `rules:` callback and edits entries, as a kind's own entries apply after its callback. Nothing for a name the base has no rule for: a `variant()` may have given the arm's reference the name of a rule it minted, and that rule is no lift.

### `packages/codegen/src/dsl/wire/wire.ts::wireSetLiftBody`

Records a patched lift body in the active wire context's patched lift bodies, and as the body its layer function gave, so the rule and every later reader have the edit. It also records it as the editing rule's version of the lift (`recordLiftVersion`). It credits the lift to the patch sites applying (`recordLiftClaim`).

An edit that would be lost is refused as `edit-site-conflict`, which names the lift. That is one made after another rule has taken the lift's earlier body (`earlierReaderOf`), and one whose replacing function made the same rule edit the lift, so that the body it started from (`edited`) is no longer the current one. Edits of one lift by two rules are judged once every rule has run (`divergeSharedLifts`).

### `packages/codegen/src/dsl/wire/wire.ts::earlierReaderOf`

The rule that would keep a lift as it was before an edit: one that has read a body the edit changes (`WireContext::liftReads`), or the lift itself while its own layer function runs, since the function's result would replace the edit.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::liftReads`

The last rule that took each lift's body, with that body. A copy takes it, and so does a mint of the lift's name, which is compared with it (`sourceBodyOf`). An edit that would change a body already taken is refused, so every rule that took one took the same.

### `packages/codegen/src/dsl/wire/wire.ts::LiftRead`

A rule that took a lift's body, and the body it took.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::liftHolders`

The base rules that hold each lift (`shared-lifts.ts::liftHoldersOf`).

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::evaluating`

The rule whose layer function is running now, the innermost one where one runs another. That rule alone may copy itself while it runs, and then reads its base body; a copy any other rule makes of a rule still running is refused as `edit-site-conflict` (`freshCopyBody`), because the body it needs does not exist yet.

### `packages/codegen/src/dsl/wire/shared-lifts.ts::liftHoldersOf`

For each lift, the rules whose bodies reference it as a lift, the lift itself left out.

### `packages/codegen/src/dsl/wire/shared-lifts.ts::LiftVersions`

The bodies each edited lift has: lift → editor → body, where an editor is the rule whose entries edited it. The lift's own name holds its body before any other rule's edit, its own entries included, which is what a rule that did not edit the lift keeps.

### `packages/codegen/src/dsl/wire/shared-lifts.ts::liftVersionFor`

The version of a lift the first of the given editors has, else the body before any edit, or `undefined` for a lift no rule edited. A caller lists the editing rule first and the lifts around the edit after it, so a nested lift is read as its enclosing lift's own entries left it.

### `packages/codegen/src/dsl/wire/shared-lifts.ts::liftEditorsOf`

The rules that edited a lift, in the order of their first edit, without the lift itself.

### `packages/codegen/src/dsl/wire/shared-lifts.ts::SharedLiftSettlement`

What `divergeSharedLifts` needs beside the bodies: the symbol source for names, the lifts that are hidden, and two callbacks. `declare` registers a copy with the lift it is of and the rule that keeps it. `refuse` reports a lift two rules changed differently.

### `packages/codegen/src/dsl/wire/shared-lifts.ts::divergeSharedLifts`

Settles the lifts that several rules share and some of them edited, once every rule has run. A path that goes through a lift edits the lift in place, so the rules that edited it keep the lift, and every other holder is pointed at a copy of the body it had before those edits.

Two rules that edited one lift must have made the same body of it, nested lifts included (`differingLift`); otherwise the lift is refused, because one name can hold only one body. A rule that another editor holds as a lift is no second editor: its edit is part of the outer one. A variant counts as the rule it was split from.

Lifts are settled from the outside in (`outermostFirst`), so a nested lift finds the copy of the lift around it as a holder of its own, and that copy keeps the version its original had.

A copy of a hidden lift is hidden and named like one (`hiddenCopyName`), because a visible name would add a node to the parse. Any other copy is named as a group of its holder (`visibleGroupSynthName`).

### `packages/codegen/src/dsl/wire/shared-lifts.ts::variantsOf`

The variants an owner's body references, and theirs in turn, read from each reference's `variantOf`.

### `packages/codegen/src/dsl/wire/shared-lifts.ts::holdsLift`

Whether a body references a lift as a lift.

### `packages/codegen/src/dsl/wire/wire.ts::runLiftHolders`

Runs the layer functions of the rules that hold a lift, so that every edit that reaches the lift through one of them is made before the lift is read. A holder that is a lift has its own holders run first, and a rule the layer minted that holds the lift, such as a variant with entries of its own, runs too. A holder that has run or is running is left alone. A name that is no lift has no holders.

### `packages/codegen/src/dsl/wire/wire.ts::wireWithLiftScope`

Runs a patch descent inside a lift. For an element supertype the supertype becomes the current rule kind for the descent, so a `variant()` reached through it is named `<supertype without the underscore>_<variant>` by the same `polymorphVisibleName` call as any other variant and is labelled a variant of the supertype. Any other lift runs the descent unchanged.

### `packages/codegen/src/dsl/wire/wire.ts::wireElementSlotOf`

The slot name of an element supertype (`getEnrichElementSupertypes`), or `undefined` for any other name.

### `packages/codegen/src/dsl/wire/wire.ts::wireLiftRenamedTo`

The lift a name was given to by `wireRenameLift`, or `undefined`. A shared supertype has one body, so a second owner's patch reaches an arm the first owner already renamed; resolving the name back to its lift keeps the one-kind-one-name check on that path.

### `packages/codegen/src/dsl/wire/wire.ts::elementSupertypesOf`

The element supertypes a kind's enriched body references. `injectPlaceholderHiddenRules` declares a `variant()` patch's rule name under the kind and under each of them, because the rule callbacks have not run when names are declared and the patch may resolve under either parent.

### `packages/codegen/src/dsl/wire/wire.ts::wireRenameLift`

Records a patch-chosen name on an enrich lift (`liftNames`) and credits the lift to the patch sites applying. A lift is one kind, so the name is a fact about the lift and not about the site that reached it: a second owner giving the same lift a different name throws. `hoisted` marks a variant whose body is not the lift's own (`buildHoistedVariants`). With `wireSetLiftBody` it is the only writer of a lift, so every lift a patch touches is recorded as evidence where the patch touches it.

### `packages/codegen/src/dsl/wire/wire.ts::wireWithPatchSites`

Runs a patch application with the given sites as the active ones (`WireContext.activePatchSites`), and with the entry's path as the active entry path a copy's origin names (`wireCopy`). It restores both after, so a nested `transform()` credits its own sites. Outside a wire context it only runs the function.

### `packages/codegen/src/dsl/wire/wire.ts::WireCopyRequest`

A copy to make or reuse: its source, the part copied (`.` for the whole rule), and whether a path or a `copy()` call asks for it. `from` names the copy a path reached, when the reference it entered already stands for one; the request then edits that copy. `name` is the name `copy()` was given; without one the copy takes `verbs/copy.ts::copyNameOf`'s (`requestedCopyName`). `base` asks for the source's base body (`copy.base`, `copySourceBody`).

### `packages/codegen/src/dsl/wire/wire.ts::wireCopy`

The context's copy of a source part, made or reused, with `edit` applied to its body; returns the copy's name. The context is the rule kind being evaluated, and the name is the request's own, or else `verbs/copy.ts::copyNameOf`'s (`requestedCopyName`). A copy is made only during a layer pass; elsewhere it is `edit-entry-invalid`. Its body is the source's (a deposit before the base's), or the selected part (`copyPartOf`). The body is a deposit, so the layer gains it as a rule, and the copy effect is recorded once, with the path or `copy()` origin that makes it inherit its source's options. One copy per source, part and context: a request from another entry edits the same body. A request `from` a copy the path reached edits that copy under its own name. A reached copy is always the current kind's own, because a copy starts from its source's deposit or base body and a kind's edited body is never a deposit, so no walked body holds another kind's copy; one that is not is refused as `edit-entry-invalid` (`refuseForeignCopy`). A name the grammar already has, or a second source for one name, is `rule-name-taken` (`refuseCopyName`), and a source the grammar lacks is `edit-site-missing`; a refused copy returns `undefined`. The edit runs inside the copy (`insideCopy`). A new copy is registered before its edit runs, so a reference to it inside its own body finds no deposit and is not entered. Within one edits entry a copy is edited once: a later reach of the same copy, once it asks for the same source, part and mode (`sameCopy`, so `copy` and `copy.base` of one source collide inside one replacing function as across entries), returns its name without editing it, so the entry only re-points or re-shows that reference (`WireEntryScope`). When an edit throws, the registration is undone by whichever caller catches the throw (`wireAtomic`).

### `packages/codegen/src/dsl/wire/wire.ts::wireCopyBody`

The body the copy a request names has, or would start from: a reached copy's own body (`from`), the copy its name resolves to when it exists (`requestedCopyName`), otherwise the source's for a whole copy. It makes nothing, so a walk can look before it copies.

### `packages/codegen/src/dsl/wire/wire.ts::wireCopyOf`

The copy effect of a copy the context made, or `undefined` for a name that is no copy. A path reads its source and part from it (`transform/transform-path.ts::reachedRule`).

### `packages/codegen/src/dsl/wire/wire.ts::wireNoteCopyDisplay`

Stamps the name a copy's reference shows it under on its copy effect (`CopyEffect.display`): the source's own name for a reference that aliases back, the shown name for a named one, and none for a bare reference to a hidden copy. A bare reference never replaces a display the copy already has, so the stamp does not depend on which reference comes last. Its reference is made by `primitives/copy.ts::copyReference`, which calls it, and the effect log's display families read it (`verbs/effects.ts::displayFamiliesOf`). Within an edits entry it also records the display as the entry's (`WireEntryScope`), for the check after the entry.

### `packages/codegen/src/dsl/wire/wire.ts::wireCopyReference`

The copy a reference `copy()` or a path returned stands for, by identity.

### `packages/codegen/src/dsl/wire/wire.ts::wireNoteCopyReference`

Notes a reference as standing for a copy, so `alias`, `edit` and `replace` act on the copy.

### `packages/codegen/src/dsl/wire/wire.ts::wireEditCopy`

Applies `edit` to a copy's body, inside the copy.

### `packages/codegen/src/dsl/wire/wire.ts::wireEnteringRule`

Runs `fn` while a path is inside the hidden rule `rule` (`WireContext.entering`), and inside a copy (`insideCopy`), for a walk that edits a body before the copy is made. A rule already being entered returns `undefined` without running `fn`, so a hidden rule that reaches itself is entered once; so does a call outside a wire context.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::entering`

The hidden rules a path walk is inside (`wireEnteringRule`). Under a refused entry it is `'scoped'`: it holds only while one entry is applied.

### `packages/codegen/src/dsl/wire/wire.ts::insideCopy`

Runs `fn` with the context's copy depth raised, so `wireIsInsideCopy` holds for the edits it applies.

### `packages/codegen/src/dsl/wire/wire.ts::wireIsInsideCopy`

Whether the edit applying now edits a copy's body.

### `packages/codegen/src/dsl/wire/wire.ts::sourceBodyOf`

A source rule's body as the layer leaves it, for a rule that takes it: its current body (`currentBodyOf`), and for a lift the body it has once every rule that holds it has run (`runLiftHolders`), with the reader recorded (`WireContext::liftReads`). So a copy carries what the layer does to its source, through its `rules:` callback and its edits entries. The body is taken below the pattern and visible-external rewrites, as a deposit is.

### `packages/codegen/src/dsl/wire/wire.ts::currentBodyOf`

A rule's body as the layer has it now: a lift's body as an edit in place left it, or its deposit, or else the body its own layer function gives (`evaluateLayerRule`, which runs it now if it has not run), or else the base's body. A kind the layer's edits mint has no body until its deposit exists.

### `packages/codegen/src/dsl/wire/wire.ts::sameCopy`

Whether a request reuses the copy a name already holds. A request for another source, part or body (a `copy.base` request against a layered copy, or the reverse) under the same name is refused (`refuseCopyName`).

### `packages/codegen/src/dsl/wire/wire.ts::refuseCopyName`

The `rule-name-taken` refusal of a copy, naming the kind, the source, the part and the name.

### `packages/codegen/src/dsl/wire/wire.ts::refuseForeignCopy`

The `edit-entry-invalid` refusal of a path that reached a copy another kind made, naming the kind and the copy.

### `packages/codegen/src/dsl/wire/wire.ts::freshCopyBody`

The body a new copy starts from (`copySourceBody`; a base copy's through `baseCopyBody`), or the refusal: a name the base, the layer's `rules:`, a `groups:` entry (`WireContext::groupRules`) or a deposit already has is `rule-name-taken`; a `copy.base` source with no upstream rule is `edit-entry-invalid`. Any other source with no body is `edit-site-missing`. The one `rules:` name a copy may take is the name of the entry making it: that entry is the copy (`isOwnCopyReference`).

The body leaves its source's automatic labels behind (`automatic-variants.ts::withoutAutomaticVariants`, against the context's record) and keeps the authored ones. The layer labels the copy at its own site when it completes (`layer.ts::completeLayer`), through the copy's base, so a copy of a source the grammar keeps takes the labels its source has, and a copy whose source the grammar drops is labelled as its own base.

### `packages/codegen/src/dsl/wire/wire.ts::copyPartOf`

A part of a source's body, reached by index and field segments only (`edit-entry-invalid` otherwise). A path that reaches no part is `edit-site-missing`.

### `packages/codegen/src/dsl/wire/wire.ts::recordLiftClaim`

Adds a lift to the claims of every active patch site; a no-op outside a wire context or while no patch applies.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::liftClaims`

The lifts each patch site rewrote or renamed, by `patchSiteKey`. `layer.ts::ownRecordsOf` copies them onto
`PatchSite.lifts`.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::activePatchSites`

The keys of the patch sites whose application is running, set by `wireWithPatchSites`.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::source`

The upstream base before enrich: `wire()`'s third argument, which defaults to the base it was given, since a
grammar wired outside a layer pass ran no enrich. Evaluate reads it as the raw stage.

### `packages/codegen/src/dsl/wire/wire.ts::baseRuleBodiesOf`

The rules of a `wire()` base, wrapped or bare; an empty record without one.

### `packages/codegen/src/dsl/wire/wire.ts::wireRecordPatchSite`

Records a `PatchSite` on the active wire context; a no-op outside one.

### `packages/codegen/src/dsl/wire/wire.ts::deposits`

```text
/** Hidden-rule name → captured content body. */
```

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::liftNames`

The one record of an enrich lift's final name: lift name → `LiftName`. `wireRenameLift` is its only writer. Wire's entry resolves every rule body through it (`resolveLiftNames`), wire's list and `word` callbacks read it through `liftRenames`, and the conflict-derivation records follow it back to the lift.

### `packages/codegen/src/dsl/wire/lift-names.ts::LiftName`

A lift's final name, and `hoisted`: true when the variant registered under that name is the lift's body hoisted into its parent's scaffolding, so the two rules do not match the same text.

### `packages/codegen/src/dsl/wire/lift-names.ts::liftRenames`

The lift name → final name view of `liftNames`, in the shape `renameRule` and `renameNameList` take.

### `packages/codegen/src/dsl/wire/wire.ts::syntheticInline`

```text
/** Hidden `_kw_*` helper names that should be appended to the
	 *  grammar's inline list after rule evaluation deposits their body. */
```

### `packages/codegen/src/dsl/wire/wire.ts::inlineRemovals`

```text
/** Hidden source names behind enrich visible-group mints
	 *  (`alias($._src, $.visible)`) that must be FILTERED OUT of the
	 *  grammar's final `inline:` list. Tree-sitter erases inlined rules
	 *  before table construction, vaporizing the alias — and the minted
	 *  kind's entire parser identity — while the IR still models the kind
	 *  (the phantom-kind divergence). Populated from
	 *  `getEnrichVisibleSubsequenceSources(base)`; applied by the wired inline
	 *  callback. */
```

### `packages/codegen/src/dsl/wire/wire.ts::refineForms`

```text
/** Per-rule form declarations registered by refine(). Ordered list
	 *  — the first form is the default the bare factory call routes to.
	 *  Emitters consume this to generate namespace-keyed factories
	 *  (`ir.memberExpression.optional(...)`) with narrowed Configs. The rule
	 *  tree itself is unchanged by refine(); tree-sitter parses with
	 *  the original shape. */
```

### `packages/codegen/src/dsl/wire/wire.ts::groups`

The config's `groups:` entries (`GroupsConfig`), keyed by the visible kind each mints. `unmatchedGroupPatterns` reads
their mint names (`declaredGroupMintName`).

### `packages/codegen/src/dsl/wire/wire.ts::renderAs`

```text
/** Semmetree-side rule bodies for external scanner symbols, as the
	 *  config's `renderAs:` callback evaluated to them (`evaluatedConfig`).
	 *  Each gives semmetree's slot/render/factory pipeline a structural body
	 *  for a symbol produced by the C external scanner. The body is used
	 *  semmetree-side only; tree-sitter's grammar never holds it (the
	 *  external scanner still produces the symbol). */
```

### `packages/codegen/src/dsl/wire/wire.ts::expectDiagnostics`

```text
/** Per-kind, per-diagnostic-code exceptions from `expectDiagnostics:`.
	 *  See `WireConfig.expectDiagnostics` for the full description. */
```

### `packages/codegen/src/dsl/wire/wire.ts::expectTestFailures`

```text
/** Per-kind known-failing generated-test declarations from
	 *  `expectTestFailures:`. See `WireConfig.expectTestFailures`. */
```

### `packages/codegen/src/dsl/wire/wire.ts::currentRuleKind`

```text
/** Name of the rule currently being evaluated, for variant()'s
	 *  auto-prefix behavior (`variant('eq')` under `assignment` →
	 *  `_assignment_untyped`). Set by the rule-fn wrapper. */
```

### `packages/codegen/src/dsl/wire/wire.ts::authoredRuleNames`

```text
/** Rule<'evaluate'> names explicitly authored in `config.rules`. Synthetic `_kw_*`
	 *  auto-inline only applies to helpers wire synthesized itself. */
```

### `packages/codegen/src/dsl/wire/wire.ts::RefineForm`

```text
/**
 * A single named form declared via `refine(original, { name: selections })`.
 * `selections` maps a path (into `original`) to a chosen branch — either
 * a numeric branch index or a literal string matching one of the choice
 * arm's string values. See the refine() DSL primitive for the full design.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::BaseKind`

```text
/** @internal — extract the rule-kind string union from a base grammar.
 *  Handles both shapes: `{ rules: { … } }` (tree-sitter native) and
 *  flat top-level keys (semmetree-emitted `<Lang>Grammar`). */
```

```text
// ---------------------------------------------------------------------------
// Public API: `wire(config)` — opts wrapper
// ---------------------------------------------------------------------------
```

```text
/**
 * Shape of the type parameter to `wire()` / `transform()` / the
 * polymorph & transform config interfaces. Two shapes accepted:
 *
 * 1. **Flat semmetree-emitted grammar type** (preferred) — the
 *    `RustGrammar` / `TypeScriptGrammar` / `PythonGrammar` types
 *    emitted at `packages/{lang}/src/grammar.ts`. Top-level keys are
 *    the kind names (visible AND hidden, e.g. `_expression`,
 *    `_visibility_modifier_public`). Authors write `wire<RustGrammar>(...)`.
 *
 * 2. **Tree-sitter native base grammar** — `typeof base` from
 *    `tree-sitter-<lang>/grammar.js`, shape `{ rules: { … } }`.
 *    Less authoritative (no hidden kinds added by overrides), but
 *    works for authors that already have `import base from
 *    '…/grammar.js'` in scope and want to bind to it directly.
 *
 * `BaseKind<Base>` projects the kind-name union out of either shape.
 * The default (`Record<string, unknown>`) collapses to plain `string`
 * keys, preserving the pre-generics behaviour of every call site that
 * doesn't supply a base type.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::GroupsConfig`

Per-kind body patterns. Each key is a visible kind name (no leading underscore) and its value is a rule fn, the
body pattern. Codegen mints the hidden `_<key>` rule from the body and rewrites every structurally matching sub-tree in
the grammar as `alias($._<key>, $.<key>)`, so tree-sitter emits the visible kind as a CST node where a hidden helper
would otherwise vanish from the parse tree. A hidden pattern is an authored hidden rule under `rules:`
(`applyWirePatternReplacement`).

### `packages/codegen/src/dsl/wire/wire.ts::EditsConfig`

```text
/**
 * The one declarative patch surface: each rule kind → a patch map (or
 * an array of patch maps applied in order). Keys are paths into the
 * rule body; values are DSL placeholders (`field`, `alias`, `variant`)
 * or native rule objects. Everything the grammar author wants changed
 * about a base rule short of rewriting it in `rules:` is declared here.
 *
 * @example
 *   {
 *     async_block: { '1/0': field('move'), 2: field('block') },
 *     array_expression: [
 *       { 1: field('attributes') },
 *       { '2/(_expression)': field('elements') },
 *     ],
 *   }
 *
 * wire() walks every patch value at config time, enumerates every
 * placeholder, and pre-registers the corresponding hidden rule names
 * (`_kw_<field>`, `_<parent>_<variant>`, `_<alias>`) in opts.rules as
 * deferred-content fns. The synthesized rule fn calls
 * `transform(original, ...patches)` at rule-fn-call time; placeholder
 * resolution deposits captured content into wire's context; the
 * deferred fns read deposits.
 */
```

The loose default (`Base = GrammarJson`, rule values the open `GrammarRule`
union) is the plain `PatchEntry` form the internal pipeline sees. A concrete
`Base` (an `as const` shape) restricts the kind keys to the grammar's rules
and the values to `TransformPatchValue`; the path keys stay open here and are
judged per written key by `EditsCheck`, which is what keeps this mapped type
shallow enough to contextually type the config literal.

### `packages/codegen/src/dsl/wire/wire.ts::RulesOf`

The rule map of a base, or `never` for a type with none.

### `packages/codegen/src/dsl/wire/wire.ts::IsShaped`

Whether a base carries concrete rule shapes to check paths against. `any`
and the loose `GrammarJson` (rules typed as the open union) do not, and every
check degrades to `unknown` for them — walking the open union would recurse
without end.

`dsl/layer.ts::BaseEditsCheck` asks it of the upstream base, then checks the edits against `EnrichedGrammar` of that base.

### `packages/codegen/src/dsl/wire/wire.ts::PatchKeyCheck`

One patch map with each written key judged by `IsPath` against the rule.
A key the walker would throw on maps to an object demanding the property
`edits: no such path in this rule`, so the error lands on that key and
names it. A non-literal key (`string`) passes: there is nothing to judge.
So does a key under a member an earlier map in the list replaced with a
function, a rule or a literal (`Replaced`), which walks the replacement no
type holds, and every key once an earlier map replaced the whole rule (`.`).
A map that runs flat (`RunsFlat`) is judged the same way on a rule that is
a SEQ after PREC, where a flat index and a path index name the same member,
and passes whole on a CHOICE or a wrapper, where flat keys index inside
every arm or through the wrapper and the walk of a path does neither.

### `packages/codegen/src/dsl/wire/wire.ts::PatchEntryCheck`

`PatchKeyCheck` over one map or over each map of the array form. A tuple of maps threads each map's minted labels and replacements to the maps after it (`CheckMaps`), as the run time applies them in order. An array whose order the type cannot see (one held in a variable without `as const`) gives every map the labels and replacements of all of them, so a key is exempt when any map could have changed what it walks.

### `packages/codegen/src/dsl/wire/wire.ts::EditsCheck`

The `edits:` block with each key that names a rule of the typed base judged
against that rule's enriched shape by `IsPath`, with the base's rules as the
map a path enters, so a path the rule lacks fails assignability at its own
line. Two kinds of key pass unjudged: one the layer's `rules:` block writes
(`Reauthored`), whose edits walk the body the callback returns, which no type
holds, unless the block is typed as a wide map, whose keys name no rule, and
then every key is judged against its base body (a wide map intersected with
named callbacks is wide too, so its named rules' edits are judged against
their base bodies); and one the typed base lacks, which may name a rule only the layer
defines or a kind enrich or the layer mints. The run time checks both: a key
that names no rule is `edit-site-missing` (`refuseEditSite`), and the walk
refuses a path the body lacks. A path that enters a rule the layer writes or
edits walks that rule's base body. Intersected with the written block in
`wire()`'s and `layerOptions`' parameter.

### `packages/codegen/src/dsl/wire/wire.ts::DeclaredLabels`

Every `kind/relative` path the `options:` block declares — what a
`_labels` value must name, as `readOptionsBlock` requires at load time.

### `packages/codegen/src/dsl/wire/wire.ts::PreferencePathCheck`

One kind's map of relative paths with each key judged by `IsPreferencePath`.

### `packages/codegen/src/dsl/wire/wire.ts::LabelsCheck`

The `_labels` map: each address must be a path, each label must be a
declared one, and a label's root must not be a rule of the grammar — the
three refusals `readOptionsBlock` makes at load time, brought forward to the
type check where a shaped base allows.

### `packages/codegen/src/dsl/wire/wire.ts::OptionsCheck`

The `options:` block with its paths and bindings judged. Structural checking
against the rule shapes is deliberately absent: option addresses name model
sites — slots enrich mints at runtime, kinds `variant()` mints, supertype
members reached through a slot — which the base shape cannot see, so a
structural check would refuse real addresses. Syntax and binding resolution
are what the shape-free half of the load-time check can promise.

### `packages/codegen/src/dsl/wire/wire.ts::PatchMap`

```text
/** A single patch-map — path-in-original → patch value. */
```

### `packages/codegen/src/dsl/wire/wire.ts::ShapedSymbols`

```text
/**
 * Clean `$` proxy: rule-name → symbol reference, mapped over the schema's
 * CONCRETE rule names (including hidden `_`-prefixed rules). Crucially it has NO
 * index signature, so `$.x` does NOT leak `| undefined` under
 * `noUncheckedIndexedAccess` — unlike tree-sitter's `GrammarSymbols`, whose
 * index-signature leak makes `$.x: SymbolRule<'evaluate'> | undefined` and breaks
 * composition (`undefined ⊄ AuthoringRule`) in grammar.smtree.ts authoring.
 */
```

#### body

```text
// Permissive fallback for alias-target / synthesized names not in the base
// grammar.json (e.g. `$.wildcard_pattern`). Known rules resolve via the
// mapped member above (precise `SymbolRule<R>`, no `undefined`); only unknown names
// hit this index.
```

### `packages/codegen/src/dsl/wire/wire.ts::WireConfig::conflicts`

```text
/**
	 * Conflict sets — same clean-`$` typing as `rules`/`groups` (`ShapedSymbols<B>`,
	 * no `undefined` leak). `previous` is the base grammar's conflict list.
	 */
```

Wire never applies authored conflict sets: it hands `grammar()` no `conflicts`, and the layer pass sets the final list from the derived resolutions (`dsl/layer.ts::layerConflicts`).

### `packages/codegen/src/dsl/wire/wire.ts::groups`

The body patterns (`GroupsConfig`), with the same `$` typing as `rules`: each entry is a clean-`$` builder
(`($: ShapedSymbols<B>, previous?) => unknown`), not the untyped `RuleFn`.

### `packages/codegen/src/dsl/wire/wire.ts::renderAs`

```text
/**
	 * Semmetree-side render bodies for external scanner symbols.
	 * Takes the grammar's `$` proxy and returns a record from external-
	 * symbol-name to a semmetree DSL rule body. Supported body forms include
	 * `string(lit)` for literal stamping and `blank()` for zero-width
	 * markers that collapse the surrounding `choice(...)` into
	 * `optional(...)`. Bodies enter semmetree's slot/render/factory pipeline
	 * as regular rules and are stripped from the tree-sitter grammar
	 * output.
	 *
	 * @example
	 *   renderAs: ($) => ({
	 *     _outer_block_doc_comment_marker: string('!'),
	 *     _automatic_semicolon: blank(),
	 *   })
	 */
```

### `packages/codegen/src/dsl/wire/wire.ts::expectDiagnostics`

```text
/**
	 * Per-kind, per-diagnostic-code exceptions — declares that a specific
	 * grammar diagnostic (e.g. `'content-collision'`, `'storagename-collision'`)
	 * is EXPECTED and should stay non-blocking for the listed kind names,
	 * instead of the grammar-wide blocking default. Use this ONLY for a
	 * genuinely accepted, documented floor (see docs/KNOWN_ISSUES.md) — not
	 * as a way to silence a diagnostic you haven't investigated.
	 *
	 * @example
	 *   expectDiagnostics: { 'content-collision': ['_object_type_group1'] }
	 */
```

### `packages/codegen/src/dsl/wire/wire.ts::expectTestFailures`

```text
/**
	 * Per-kind known-failing declarations for the generated `nodes.test.ts`
	 * suite (`emitters/test.ts`). Each entry maps a kind name to a short
	 * reason string — REQUIRED to reference the tracking issue (e.g.
	 * `'#<issue> — factory returns wrong $type'`). Listed kinds are emitted as
	 * `describe.skip` with the reason inline, so `pnpm test` stays green
	 * without masking new regressions in other kinds. Remove the entry when
	 * the underlying defect is fixed; the next regen re-enables the tests.
	 * Use ONLY for tracked, documented defects — not to silence a failure
	 * you haven't investigated.
	 *
	 * @example
	 *   expectTestFailures: { mod_item: '#<issue> — lenient from-coercion wraps alternate branch' }
	 */
```

### `packages/codegen/src/dsl/wire/wire.ts::__wireContext__`

```text
/**
	 * Attached so semmetree's compiler pipeline (evaluate → link) can read
	 * the polymorph metadata without driving rule evaluation a second
	 * time. Non-enumerable on the returned object so tree-sitter's
	 * own iteration doesn't trip on it.
	 */
```

### `packages/codegen/src/dsl/wire/wire.ts::RuleFn`

```text
/** @internal alias for the internal rules-map element type (the dual-runtime seam). */
```

### `packages/codegen/src/dsl/wire/wire.ts::WirePatternCandidate`

```text
/** Minimal candidate record for wire-phase pattern replacement. */
```

### `packages/codegen/src/dsl/wire/wire.ts::aliasAs`

```text
/** When set, every replacement site emits
	 *  `alias($._<name>, $.<aliasAs>)` so tree-sitter produces a visible
	 *  `aliasAs` CST node at each substitution. Set by `groups:` body-
	 *  pattern entries; absent for legacy `_`-prefix candidates. */
```

### `packages/codegen/src/dsl/wire/wire.ts::ShapedSymbols`

```text
/**
 * Shape of an options argument passed to tree-sitter's `grammar()` — the
 * fields `wire()` knows about. Extra fields are passed through
 * unchanged.
 *
 * `Base` is the base tree-sitter grammar's type (typically `typeof base`
 * imported from `tree-sitter-<lang>/grammar.js`). Constrains
 * `edits` keys to base rule kinds; `rules` stays
 * permissive (`Partial<Record<BaseKind, RuleFn>> & Record<string, RuleFn>`)
 * to keep the hidden-name escape hatch for synthesized rules
 * (`_kw_<field>`, `_<parent>_<variant>`, `_<alias>`).
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::passthroughBaseRuleFn`

```text
/**
 * Rule fn for a base rule wire doesn't otherwise author: returns
 * `previous`, the base body. The pattern-replacement pass wraps this fn so
 * the returned body is structurally walked and substituted.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::module`

```text
/**
 * dsl/wire.ts — opts-wrapping helper for grammar() invocations.
 *
 * Every rule semmetree adds has to be in the options before `grammar()` runs:
 * tree-sitter snapshots `Object.keys(options.rules)` at entry and resolves
 * `$._name` against that list, so a rule registered while the rules are
 * being evaluated throws `ReferenceError` where it is referenced. That is
 * why the edits are declared, and why `wire` adds the rules they imply up
 * front. Each new kind keeps a hidden rule of its own under its alias: an
 * alias over an inline sequence gives every child of the sequence the new
 * kind, and the children lose their own.
 *
 * `wire(config)` is a synchronous transformation of the options object
 * the author passes to `grammar()`. It:
 *
 *   1. Reads the declarative `edits: { kind: { path: placeholder } }`
 *      block — the one declarative surface: `field()`, `alias()`,
 *      `variant()` placeholders keyed by path; a kind's entry is a patch
 *      map or an array of them applied in order — and synthesizes or
 *      composes `opts.rules[kind]` so its body calls
 *      `transform(original, ...patchSets)` automatically.
 *   2. Injects a deferred-content rule fn into `opts.rules` for every
 *      hidden rule a placeholder implies (`_kw_<name>`,
 *      `_<parent>_<variant>`, `_<alias>`). When the tree-sitter runtime
 *      later iterates those entries, each one reads captured content
 *      from the wire-scoped `deposits` map.
 *   3. Wraps every rule fn so the wire context (and `currentRuleKind`)
 *      are set while the fn executes — `variant()` / `alias()` /
 *      `transform()` read those during their dispatch.
 *   4. Wraps the user's `conflicts` callback so accumulated variant
 *      conflict groups are symbolized through `$` and appended to the
 *      returned conflict list.
 *
 * State lives in a per-invocation `WireContext` captured in the closure
 * `wire()` creates. A module-level `currentContext` pointer is set by
 * the rule-fn wrapper so DSL helpers invoked synchronously during that
 * rule's evaluation can reach the context. No `globalThis` mutations.
 */
```

```text
// Phase-2: tuple-precise base-grammar constraint + per-rule transform path keys.
```

### `packages/codegen/src/dsl/wire/wire.ts::WireConfig::rules`

The per-rule `Rule<'evaluate'>` bodies, built with clean `$` builders. `previous` and `original` are typed per rule as `B['rules'][K]`, the input rule's exact shape, preserved rather than flattened. A grammar file's `B` is the enriched shape (`dsl/enrich.ts::EnrichedGrammar`). The keys range over the schema's concrete rule names: mapping over `NewRules` would widen to `string` and lose per-key precision. The return is loose (`unknown`) so it accepts semmetree DSL outputs.

#### body

```text
// New rules the override ADDS (not in the base grammar.json, e.g. a
// synthesized `_wildcard_pattern`): `$` stays typed; no base `previous`.
// `any`-typed `previous` keeps the precise base-rule callbacks above
// assignable here (bivariant), so known keys retain their precise shape.
```

### `packages/codegen/src/dsl/wire/wire.ts::WireConfig::extras`

`WireConfig` replaces tree-sitter's one-parameter `extras` callback with
`($, previous?)`: the runtime hands the base grammar's extras as `previous`, and
`overriddenList` builds the result from it, so a grammar that spreads the base
extras types cleanly.

### `packages/codegen/src/dsl/wire/wire.ts::WireConfig::factoryInline`

```text
/**
	 * Kinds with no top-level `ir.*` builder: constructed only through nested
	 * config on the slot(s) that reference them. Assemble stamps the names
	 * listed here onto `AssembledNodeBase.factoryInline`; a listed kind with
	 * nowhere to nest makes assemble throw (`FactoryInlineUnnestableError`).
	 */
```

### `packages/codegen/src/dsl/wire/wire.ts::baseDeclares`

Whether the base grammar (the enriched base, with or without its `grammar` wrapper) declares a property. `wire()` wraps a callback for `extras`, `externals` or `precedences` when the config defines it or the base declares it, so a rename registered while the rules evaluated reaches the base's own entries even when the config never mentions the property.

### `packages/codegen/src/dsl/wire/wire.ts::wireWithoutConfig`

`wire` with no config but the grammar's name, over a runtime `grammar()` result: how an evaluation stage is
evaluated (`dsl/evaluate.ts::evaluatedStage`), so the stage sees exactly what enrich hands wire, such as the
minted whitespace bodies.

### `packages/codegen/src/dsl/wire/wire.ts::evaluatingExternals`

Wire's `externals` callback, always present. The runtime calls it once, before it reads any rule, and wire evaluates the config there: it applies the config's `externals` callback (or passes the base's list through), records the names on `WireContext.evaluatedExternals`, settles the `renderAs:` visibility record over them (`visibleAsOf`, so an external a layer appends is made visible as an upstream one is, before any rule body reads the record), builds a `$` over the rule callbacks' names, the base's rules and the externals (`layerSymbols`), evaluates the lists (`evaluateWireLists`), settles which `groups:` entries mint their rule (`settleGroups`), calls every rule callback once in key order with the base body wire holds (a rule a copy evaluated sooner gives the body it gave then, `evaluateLayerRule`), sets no body for a callback that returns its own named copy (`isOwnCopyReference`), appends each deposit no callback is declared for and no base rule holds (a kind a callback minted inline, such as a direct `variant` arm) as a rule of its own, in the order the deposits were made, and runs the whole-grammar operations over the bodies. A key of `WireContext.editedMints` that no callback has minted a body for by its turn is refused instead (`refuseEditSite`) and has no body. A second call is refused.

A whole-grammar operation sees every body at once, so its result does not depend on the order the runtime calls the rules in. The lift rename is one (`resolveLiftNames`); it refuses a renamed lift among the externals. Keyword rule naming is another (`keyword-names.ts::resolveKeywordNames`). The externals are returned unchanged: an external is never renamed.

### `packages/codegen/src/dsl/wire/wire.ts::refuseEditSite`

Refuses an `edits` key that names no rule when the layer evaluates: no rule of the base (enrich's mints included) or of the config's `rules:`, and no kind the layer minted before wire reached the key. Wire evaluates in key order and a mint exists once the callback that mints it has run, so a key naming a mint follows the key that mints it. A copy of such a key made before its mint exists reads no body (`sourceBodyOf`). The refusal is the blocking `edit-site-missing` diagnostic, naming the grammar and the key (`ownerKind`). Given the layer pass's handle (`WireContext.layer`), wire records it there (`recordRefusal`); given none, it throws the diagnostic's message.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::layer`

The layer pass's handle (`WireLayer`), where wire's refusals and the lead entries it queues go. Absent outside a layer pass, where a refusal throws and a lead entry has no phase to run in. Under a refused entry each field has its own role: `name` and `depth` are `'outside'`, `diagnostics` is `'kept'`, and `narrows`, `leads` and `renames` are `'undone'`.

### `packages/codegen/src/dsl/wire/wire.ts::WireLayer`

What a layer pass hands wire: the layer's name and depth (1 for the authored layer, one more for each layer above it), the diagnostics list wire's refusals join, the `narrow`, lead and rename entries wire queues for the whole-grammar phase, each in the order it evaluates them, and the enriched upstream (`enrichedUpstream`) that `copy.base` reads.

### `packages/codegen/src/dsl/wire/wire.ts::recordRefusal`

Records a refusal as a blocking diagnostic of the grammar on the layer handle, or throws its message when the context has none.

### `packages/codegen/src/dsl/wire/wire.ts::wireRefuse`

Records a refusal against the wire context the running rule callback evaluates in, naming the layer's grammar.

### `packages/codegen/src/dsl/wire/wire.ts::wireAliasTargetIssue`

Why an alias edit from `from` to `to` cannot stand in the running layer, or `undefined`. Layer 1, the authored grammar, may alias freely. A layer above it may not flip hiddenness, and its target may not name a rule of the layer's base: tree-sitter folds an alias whose value names a rule into that rule's kind, so such a target would change the parse; a group that has to share a name with a rule is a merge. The same question is asked of the hidden rule `_<name>` that an `alias()` over structure mints (`wireRegisterMintedRule`), because minting it again would replace the base's rule.

### `packages/codegen/src/dsl/wire/wire.ts::wireQueueLead`

Queues a lead entry for the layer's whole-grammar phase, as a `verbs/effects.ts::Lead` whose list is `queuedEditOwner`: a lead in an edit of a copy leads that copy. Outside a layer pass the entry has no phase to run in, so it throws.

### `packages/codegen/src/dsl/wire/wire.ts::wireQueueNarrow`

Queues a `narrow` entry for the layer's whole-grammar phase, as a `verbs/narrow.ts::NarrowEntry` with its path, owned by `queuedEditOwner`: a narrow in `edit(copy(x), …)` narrows the copy wherever it is made, in its own `rules:` entry, inside an entry of another name, named or not, or inside an edit of another copy. Outside a layer pass the entry has no phase to run in, so it throws.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::editedMints`

The `edits` keys that name neither a rule of the base nor one of the config's `rules:` (`composeOrSynthesizePatchedParents`). Each must name a kind the layer mints; wire's entry refuses one it reaches with no minted body (`refuseEditSite`). Under a refused entry it is `'outside'`: an entry does not touch it.

### `packages/codegen/src/dsl/wire/wire.ts::returnEvaluatedBodies`

Replaces every rule callback with one that returns the body the entry evaluated, so the runtime's calls evaluate nothing and its rule order is the order of `opts.rules`. A call before the entry ran is refused, naming the verified call order, and so is a base body other than the one wire holds, since the entry evaluated each callback against wire's.

### `packages/codegen/src/dsl/wire/wire.ts::evaluateWireLists`

Evaluates the config's `extras`, `supertypes` and `precedences` callbacks once, each with the entry's `$` and the base's list (empty when the base has none), takes the base's list where the config gives no callback, and stores the three on `WireContext.lists`. It stores `precedences` with each entry read through `precedenceEntryOf`, the form tree-sitter's `grammar()` gives them. That way both runtimes copy levels for mints (`mintRankedLevels`) and rename the same entries: a base list of semmetree's run and a layer's bare string are named levels, as they are in tree-sitter's run. From the lists it fills the extra rule names the rule wrappers read (`extraRuleNamesOf`).

### `packages/codegen/src/dsl/wire/wire.ts::evaluatedList`

The `extras`, `supertypes` and `precedences` callback wire hands the runtime: it returns the list the entry evaluated, and refuses a call before the entry ran.

### `packages/codegen/src/dsl/wire/wire.ts::WireLists`

The lists wire's entry evaluates: `extras`, `supertypes` and `precedences`.

### `packages/codegen/src/dsl/wire/wire.ts::WireEntryCtx`

What wire's entry closes over: the base and wire's context.

### `packages/codegen/src/dsl/wire/wire.ts::layerSymbols`

A `$` like tree-sitter's `RuleBuilder`, built on the runtime's own `sym`: a known name gives its symbol, and an unknown one gives an undefined-symbol `ReferenceError` carrying the symbol as `.symbol`, which `alias()` accepts as a new name and normalization refuses. Given no names, every name is known, as tree-sitter's builder is before it has a rule map.

### `packages/codegen/src/dsl/wire/wire.ts::namedSymbols`

A list of names as symbols, through the runtime's `sym`. Entries that are already rules pass through.

### `packages/codegen/src/dsl/wire/wire.ts::baseListOf`

One of the base's lists (`extras`, `supertypes` or `precedences`), from a grammar result or a bare grammar, read through `overriddenList`.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::lists`

The lists the entry evaluated (`evaluateWireLists`); absent until the runtime calls it. Under a refused entry it is `'outside'`: an entry does not touch it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::evaluatedBodies`

The body of every rule callback as the entry evaluated it, in key order, then each deposit no callback or base rule holds; absent until the runtime calls the entry.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::evaluatedExternals`

The names the grammar's `externals` callback returned, set when the runtime calls wire's entry. Lift-name resolution, which the entry runs after the rule callbacks, refuses a renamed lift among them. The `renderAs:` visibility record is settled over them, and an authored alias of any of them outside `renderAs:` is recorded (`recordAuthoredExternalAliases`), so an external a layer appends is treated as an upstream one.

### `packages/codegen/src/dsl/wire/lift-names.ts::assertNoRenamedExternal`

Throws when a name among the externals carries a lift rename, naming the lift.

### `packages/codegen/src/dsl/wire/wire.ts::renamingWord`

The `word` callback wire hands the runtime, so `word` goes through the same lift renames as the name lists. A
config `word` callback is wrapped in `renamingCallback`. When only the base declares a word (`baseWordOf`), wire
supplies a callback that returns the reference to the renamed base word. Both runtimes evaluate `word` after
the rules, so `liftNames` is complete when it runs.

### `packages/codegen/src/dsl/wire/wire.ts::baseWordOf`

The base grammar's `word`, when it declares one.

### `packages/codegen/src/dsl/wire/wire.ts::wireImpl`

The body of `wire` over the runtime base (`unknown`, read as `BaseArg`). `wire` is its typed facade, whose
generic base type only checks the authored config's keys; `wireWithoutConfig` and the layer pass
(`layer.ts::runLayerPass`) call it directly. The config's `groups:`, `renderAs:` and `visibleExternals:` callbacks are evaluated once
(`evaluatedConfig`): the layer pass evaluates them before intake and passes what it evaluated (`declared`), and the
other callers let wire evaluate them. The runtime's call to its `externals` callback is where wire evaluates
the rest of the config (`evaluatingExternals`); the rule callbacks and the `extras`, `supertypes` and `precedences` callbacks
return what that call computed. The layer pass also passes its handle (`WireLayer`), which wire's refusals and the lead entries it queues join
(`WireContext.layer`); the other callers pass none.

### `packages/codegen/src/dsl/wire/wire.ts::wire`

```text
/**
 * Wrap the user's grammar options with wire-managed patch plumbing.
 *
 * @param config - Options to pass to `grammar()` plus the optional
 *   `edits` declaration.
 * @param base - The enriched-base grammar object. When
 *   `config.groups` declares body-pattern entries (function values), wire
 *   walks every base rule and injects a pattern-replacing override for it.
 *   This is necessary because tree-sitter only invokes override rule fns
 *   for entries the author put in `config.rules`; unoverridden base rules
 *   would otherwise bypass pattern replacement entirely. Passing `base`
 *   keeps the body-pattern groups mechanism honest for grammars where the
 *   matching positions live in base rules. Pass `enrich(base)` (the same
 *   value handed to `grammar()` as the base arg) so the patterns match
 *   the same evaluated rule bodies tree-sitter will see.
 * @returns A new options object suitable for `grammar()`. Tree-sitter's
 *   own iteration observes the injected hidden-rule entries at its
 *   `Object.keys()` snapshot; content resolves via deferred-content fns
 *   as tree-sitter iterates.
 */
```

```text
// `B` infers from `base` (the enriched-base grammar), so the config
// literal is contextually typed — and IntelliSense'd — against the
// precise `WireConfig<B>` (typed `$`, per-rule `previous`/`original`).
// No explicit `WireConfig` annotation is needed at the call site.
```

`Reauthored` is inferred from the keys of `rules:`, and `EditsCheck` leaves edits keyed on those rules unjudged, as `dsl/layer.ts::layerOptions` does.

The `edits` and `options` blocks are inferred on their own (`P`, `O`) so
their written keys can be judged by `EditsCheck` and `OptionsCheck`. They
are inferred separately from the config, not as one type parameter over the
whole literal, because a type parameter that the contextual type of a
context-sensitive callback mentions gets fixed before the callbacks are typed
— inferring the whole config would fix it to its default and check nothing.
Neither block holds a function, so neither is fixed early. An explicit type
argument disables inference for the parameters after it. The base is
required: without it the base-dependent passes (base-rule passthroughs, enrich
lift registration, body-pattern replacement over base rules) would silently not
run. Grammars do not call this `wire` directly: the authoring `wire` is the layer's
options half (`dsl/layer.ts::layerOptions`), whose layer pass runs this wire
over the enriched base.

Wire writes nothing into the base it is given: every rule it adds or changes
goes into its own options, and the enriched base stays exactly as enrich
built it, the same object the upstream diagnostic stage reads.


#### body

```text
// Generics are contained to the SIGNATURE so `B` infers from `base`
// and the literal `config` is contextually checked against
// `WireConfig<B>`. The BODY operates on the loose runtime shapes wire
// has always worked on — alias to non-generic internal types ONCE
// here so the body never instantiates `WireConfig<B>['rules']`
// generically (which trips TS2589) nor reads `base.grammar` off a
// generic `B`. The runtime is unchanged; these are the sanctioned
// boundary casts (see the LOOSE-INTERNAL / NARROW-PUBLIC note above).
```

#### body

```text
// `outRules` holds rule-authoring FUNCTIONS (tree-sitter invokes each with
// `$`/`previous` to produce the rule body at grammar-compile time), not
// `Rule<'evaluate'>` data nodes — see the SemmetreeRuleFn "LOOSE-INTERNAL /
// NARROW-PUBLIC" note above. It is not a `Record<string, Rule<'evaluate'>>`,
// which doesn't structurally overlap with the function-map shape
// `cfg.rules` actually has.
```

#### body

```text
// Compose runs BEFORE inject so iteration order at runtime puts
// patched parents ahead of the hidden rules their placeholders mint —
// parents populate deposits via transformFn; the minted rules read
// those deposits when their deferred-content fn later runs. Injection
// never overwrites a key compose installed: when a hidden name is BOTH
// a minted arm AND itself a patched kind (e.g. `_visibility_modifier_public`),
// the parent fn reads the outer's deposit at run time (see
// `buildPatchedParentFn`). A kind's patch sets apply in declaration
// order, so a variant map placed after a field map sees the fielded
// shape (typescript `class_body`).
```

#### body

```text
// Body-pattern groups: when `base` is supplied AND the groups config has
// function-valued entries, scan base rule names and inject a passthrough
// override for any base rule not already overridden. Tree-sitter calls
// each override with `previous` (the base body); our passthrough returns
// `previous` unchanged but then `applyWirePatternReplacement` wraps the
// passthrough so the body undergoes pattern replacement. Without this,
// unoverridden base rules bypass replacement entirely.
// visibleExternals needs the SAME passthrough treatment as body-pattern
// groups: its SYMBOL→ALIAS rewrite (applyWireVisibleExternalsRewrite,
// below) only reaches rule fns present in `outRules` — an unoverridden
// base rule with no entry here never gets wrapped, so a `$._x` reference
// buried in an un-overridden base rule would silently escape the
// rewrite (the exact phantom-kind divergence class this file guards
// against elsewhere).
```

#### body

```text
// Wire-phase pattern find-and-replace: runs after wrapAllRuleFns so
// each candidate fn executes inside a proper wire context when eagerly
// evaluated. It is the one pattern injection, for both runtimes.
```

#### body

```text
// visibleExternals: SYMBOL→ALIAS rewrite, under both runtimes. It is
// idempotent, so it may run over base rules a lower layer already wired.
```

#### body

```text
// Drain enrich-hoisted clause-group names into syntheticInline so they
// appear in the grammar's inline: list. Enrich injects _<parent>_optionalN
// rules directly into base.grammar.rules before wire runs; without
// inlining, tree-sitter creates LR conflicts for those hidden rules.
// getEnrichHiddenSubsequences reads the hidden-subsequence origins from the rule-origin
// map that enrich() attaches to the grammar result.
//
// Groups are not synthesized here: enrich hoists every `optional(seq)`
// (both the bare form and tree-sitter's `choice(seq, blank())` desugaring,
// per `optionalSeqBodyOf`): inline-SAFE into a hidden `_<parent>_optional<N>`
// symbol, inline-UNSAFE into a visible content-alias
// `alias(<content>, $._<parent>_group<N>)` that link's `mintContentAliasKinds`
// registers as a real IR kind. `repeat`/`repeat1` are NOT hoisted — the hoist
// only descends through them transparently to reach a nested `optional(seq)`;
// a bare `repeat(seq)` with no `optional` wrapper is untouched. A wire-time
// pass would run BEFORE link and pre-consume the very inline-unsafe seqs link
// must see as inline content.
```

#### body

```text
// Visible-group mint SOURCES must not be inlined away — see
// `WireContext.inlineRemovals` / `getEnrichVisibleSubsequenceSources`.
```

#### body

```text
// A visible-aliased clause-hoist
// mint (the inline-UNSAFE category — excluded from `syntheticInline`
// above precisely because we WANT it to stay a distinguishable kind,
// not get inlined away) can share a structural prefix with its own
// owning parent rule (e.g. python's `expression_statement`, whose
// arm 0 is `$.expression` and whose newly-hoisted arm 1
// `_expression_statement_group1` also starts with `commaSep1($.expression)`
// — both begin `expression • …`, an unresolved tree-sitter LR
// conflict without an explicit GLR fork). Proactively register a
// conflict between the owner and every such mint, mirroring the
// hand-authored `conflicts: [$.expression_statement,
// $._expression_statement_tuple]` pattern this codebase already used
// for the pre-existing variant()-only mint path — but automatic, so
// it covers every clause-hoist visible-group mint (this widened
// bare-choice-arm gate included) without per-grammar hand-maintenance.
// Harmless when the two rules don't actually conflict in a given
// grammar: tree-sitter's `conflicts:` only enables a GLR fork; it
// doesn't change accepted language and costs a little parse-table
// size, not correctness, when unused.
```

#### body

```text
// A minted group's own body can ALSO self-conflict — e.g. a
// shared comma/element shape recurring across sibling rules
// (python's `_expression_list_expressions` vs `assert_statement`'s
// own `commaSep1` repeat) confuses tree-sitter's LALR merge
// independent of the owner pairing above. A single-rule
// `conflicts` entry is tree-sitter's own documented way to
// request a GLR self-fork for a rule (see its own error
// resolution list: "Add a conflict for these rules:
// `<rule>`" with just the one name).
```

#### body

```text
// Re-run body-pattern replacement so any `groups:` body-pattern can match
// rule bodies wrapped by the first pass above. Idempotent on already-aliased
// bodies.
```

#### body

```text
// Boundary casts to the internal loose (`unknown`-$, mutable-array)
// callback shapes — same LOOSE-INTERNAL / NARROW-PUBLIC split as `cfg`
// itself (see the block comment above `wire()`): the public config's
// `inline` callback is typed against the precise `ShapedSymbols<B>` $ and
// readonly-array shapes for author ergonomics; `wrapInlineCallback` is
// internal machinery that only ever calls it positionally, so the wider internal param
// types are a safe narrowing-away, not a behavior change.
```

#### body

```text
// `...cfg` carries `cfg`'s own (narrow, public) `conflicts` field into the
// inferred object-literal type even though the later spreads unconditionally
// override it with the internal-shape `conflicts`/`inline` computed above;
// TS still unions both possible shapes when inferring the literal's type,
// so an explicit `WiredOpts` boundary cast is needed here (same pattern as
// `cfg = config as unknown as WireConfig<any>` above).
```

### `packages/codegen/src/dsl/wire/wire.ts::DeclaredPattern`

One evaluated `groups:` body-pattern entry: its key and its body.

### `packages/codegen/src/dsl/wire/wire.ts::EvaluatedConfig`

The config callbacks wire reads beside the rules, each evaluated once: the body patterns (`declaredPatterns`) and the
`renderAs:` and `visibleExternals:` bodies.

### `packages/codegen/src/dsl/wire/wire.ts::evaluatedConfig`

Evaluates a config's `groups:`, `renderAs:` and `visibleExternals:` callbacks once, with the runtime's
symbols (`layerSymbols`), the render bodies under `withStringGlobalShim`. A `$` is built only for a config that has
such a callback, so a wire without them needs no runtime. The layer pass calls it before intake, which hands enrich
the `groups:` bodies, and gives the result to wire (`wireImpl`). Every reader takes these values: the pattern
injection (`applyWirePatternReplacement`), the visible-name rewrite, the protected names and the layer's records.

### `packages/codegen/src/dsl/wire/wire.ts::declaredBody`

The rule callback of a declared pattern's hidden rule: it returns the body the pattern evaluated to, after refusing a
name the entry's `$` does not know with the undefined-symbol `ReferenceError` a body that names it would have thrown.

### `packages/codegen/src/dsl/wire/wire.ts::declaredPatterns`

Evaluates the body-pattern entries of `groups:`, with the validation its consumers rely on: a key must be visible
(a hidden pattern is an authored hidden rule under `rules:`), the body fn must return a rule, and the body must be a
complex structural pattern (`rule-patterns.ts::isComplexBody`). Each is evaluated once, with the runtime's symbols
(`layerSymbols`), so a body is the rule the runtime builds; a name the grammar lacks is refused when the body joins the
rules (`declaredBody`). `evaluatedConfig` calls it.

### `packages/codegen/src/dsl/wire/wire.ts::PatchEntry`

```text
/**
 * What a `edits:` key may hold: one patch map or a list of patch maps,
 * applied in order. The list is read-only so a literal inferred as a tuple
 * fits it.
 */
```

### `packages/codegen/src/dsl/wire/wire.ts::applyWirePatternReplacement`

```text
/**
 * Structural injection. Each authored hidden rule and each `groups:` entry,
 * as the config evaluated it (`DeclaredPattern`), is a candidate body; every
 * rule body that contains a structurally equal shape has it replaced by a
 * reference to the candidate. An authored hidden rule is referenced by a
 * plain symbol, which is how a choice is wrapped into a hidden kind so one
 * preference can be declared on it. A `groups:` entry names a visible kind:
 * its body is minted as `_<key>` and referenced as `alias($._key, $.key)`.
 */
```


### `packages/codegen/src/dsl/wire/wire.ts::knownRuleNames`

```text
/** The authored and base rule names, the set a flank address must not
 *  collide with. */
```

### `packages/codegen/src/dsl/wire/wire.ts::nestVariantsByPath`

A variant patched at a position INSIDE another variant's position is minted
inside that variant's rule, so its name composes through it:
`{ '2/0': variant('exception'), '2/0/0': variant('as') }` mints
`_except_clause_exception` and `_except_clause_exception_named`, not a flat
`_except_clause_as` that reads as a sibling of the group it lives in. Only the
minted rule name composes; the arm keeps its own short name, so the spelling
nests rather than lengthening. A variant declared `{ absent: true }` encloses nothing: it names the
blank arm beside the variants at the optional's arm paths, so it is no
ancestor, and `{ '1/0/0': variant('a'), '1/0/1': variant('b'), '1':
variant('none', { absent: true }) }` mints `root_a`, `root_b` and `root_none`,
as the automatic `bare` mints `root_bare` beside them.

### `packages/codegen/src/dsl/wire/options-block.ts::readOptionsBlock`

The `options:` block read into path declarations and address bindings. The top
level is kind-keyed, as `edits:` is — a bare identifier whose value is a map
of paths relative to it. A label's first segment is a virtual kind, so a label
needs no separate form: `body/before` is `before` under `body`, and every
top-level key is a kind, some real and some virtual.

A label naming a real kind as its root is rejected where the binding names it.
Real kinds are derived from the grammar and virtual ones are written, so the
collision is always the author's to resolve.

`indent` is the other reserved top-level key, and is not a kind: `indent: preference('<unit>')` declares the grammar's render indent unit and comes back as `OptionsDeclarations.indent` (undefined when absent). It mirrors the runtime options object's top-level `indent` key. The reader only checks the value is a `preference`; whether the unit suits the grammar is `indentUnitOf`'s check, made where the grammar's indent characters are in hand. `OptionsCheck` types the key as a bare `PreferencePlaceholder` and `DeclaredLabels` leaves it out, so it is never a label root.

`_labels` maps an address to a label and carries nothing else. Membership and
default live in the two halves: the binding says which label an address belongs
to, the declaration under its kind says what its arm is. Welded together, as
`preference(label, arm)` repeated at every site does today, neither can be
stated once.

### `packages/codegen/src/dsl/wire/options-block.ts::AddressLabel`

One entry of the options block's labels: an address and the label it names.

### `packages/codegen/src/dsl/wire/options-block.ts::LABELS_KEY`

The options key under which addresses are labelled. Its keys are addresses whose heads are kinds, which a kind rename has to follow.

### `packages/codegen/src/dsl/wire/wire.ts::declaredGroupMintName`

The rule name a `groups:` declaration is registered under: `_<key>`. The key is a visible kind name
(`declaredPatterns` refuses a hidden one) and becomes the alias display over that hidden rule.
`applyWirePatternReplacement`, `assertNoDeclaredGroupPatches` and `unmatchedGroupPatterns` read this one naming rule.

### `packages/codegen/src/dsl/wire/wire.ts::assertNoDeclaredGroupPatches`

Refuses an `edits:` key that names a `groups:` declaration,
either by its key or by its registered name (`declaredGroupMintName`). Such a
body is registered after the patch wrappers are composed, and the registration
replaces the wrapper under that name, so the patch would be dropped without a
trace. The declared body is authored in the grammar file, so its fields and
variants are written in that body instead.

### `packages/codegen/src/dsl/wire/wire.ts::assertNoSpacingAddressPatches`

Refuses a gap, seam or flank spelling as a top-level `edits:` key. Those
were how a default reached every site sharing a label before `options:` could
address a site by its path; a key that parses as one and names no rule says so
here rather than falling through to the patch machinery as a rule that does
not exist.

### `packages/codegen/src/dsl/wire/lift-names.ts::resolveLiftNames`

Resolves every reference to a renamed enrich lift through `liftNames`, over the bodies of every rule: it is a whole-grammar operation of the rule hook (`wrapRuleHook`), run once after every rule callback has been called. A patch names a lift at one site, but a shared lift is referenced from owners no patch reaches, and from rules evaluated before the renaming site; resolving over all bodies is independent of that order, and both the tree-sitter run and semmetree's evaluate see the final name. It rewrites references in rule bodies only (`renameRule`); the site registered the rule under its final name. The name lists and `word` are renamed by wire's own callbacks (`renamingCallback`, `renamingWord`), which both runtimes call after the rules.

Every `liftNames` key must be a rule enrich minted, else it throws. A renamed lift that is an external throws, naming the lift (`assertNoRenamedExternal`): both runtimes read `externals` before any rule runs, so that list cannot follow the rename. The externals checked are the effective list, the names the grammar's `externals` callback returned (`WireContext.evaluatedExternals`), not the base's: a config may add an external or remove one. A reference is matched by name alone, so a reference that lost its lift metadata is still resolved. A lift whose variant was hoisted (`LiftName.hoisted`) is not a pure rename: a rule that still references it throws, naming the lift and the rule, because giving that reference the variant's name would change what the rule matches.


### `packages/codegen/src/dsl/wire/wire.ts::WireContext::bindingEffects`

The field and alias effects the layer's patch sets had, in the order they applied (`verbs/effects.ts::BindingEffect`). The layer pass resolves them per owner into its effect log (`dsl/layer.ts::resolvedEffects`).

### `packages/codegen/src/dsl/wire/wire.ts::wireRecordBindingEffect`

Records one effect on the current wire context, in every layer.

### `packages/codegen/src/dsl/wire/wire.ts::WireEntryScope`

What one edits entry has done to copies so far. `edited` names each copy whose body the entry has edited, so a later reach in the same entry only re-points or re-shows it (`wireCopy`, `wireCopyEdited`). `shown` maps each copy the entry gave a reference to the display that reference shows (`wireNoteCopyDisplay`), for the check after the entry (`primitives/copy.ts::refuseSplitDisplays`).

### `packages/codegen/src/dsl/wire/wire.ts::WireEntryRole`

What a context key does when an entry is refused. An entry may write an `undone` key, and the key is restored to its state before the entry (`wireAtomic`). A `scoped` key is set for one call's extent and restored by that call's own `finally`. An `outside` key is written only outside an entry's application (at construction, by list or rule evaluation, or by enrich), so an entry leaves nothing in it to undo; every entry checks that claim (`wireEntry`). `kept` is the layer's diagnostics: the report, which keeps what a refused entry recorded. An `unreached` key is a WeakMap that an entry writes only under objects it made, and the refusal discards those with the entry's result.

### `packages/codegen/src/dsl/wire/wire.ts::WireEntryRoles`

A role for every key of `T`, optional keys included.

### `packages/codegen/src/dsl/wire/wire.ts::WIRE_ENTRY_ROLES`

Every `WireContext` key's role when an entry is refused (`WireEntryRole`), with `automaticVariants` and `layer` classified key by key. The type requires a role for every key, so no new field can stay out of the undo unclassified. A test checks the keys both constructors build (`withWireContext`, `wireImpl`) against it. The undo reads its `undone` keys from here, and every entry checks its `outside` keys against it (`keysWithRole`).

### `packages/codegen/src/dsl/wire/wire.ts::wireAtomic`

Runs `fn` so that a throw out of it leaves the wire state as it found it. Every `undone` collection is copied before `fn` runs and restored if it throws, and the error propagates. The reports of the rules `fn` evaluated go too, since those rules are pending again (`discardRuleDiagnostics`); any other diagnostic recorded meanwhile stays. The entry boundary (`wireEntry`) runs through it, as do the two fan-outs that catch a skipped branch and carry on (`transform/transform-path.ts::applyWildcardToMembers`, and the choice arms of `transform/transform.ts::applyFlatPatches`). A skipped walk's copies, deposits, binding effects, lift claims and labels therefore go with it. Outside a wire context it just runs `fn`.

### `packages/codegen/src/dsl/wire/wire.ts::keysWithRole`

The keys of a role record that have `role`, each with the object that holds it and its dotted path from the context (`automaticVariants.keys`), descending into the keys classified key by key. A holder that is absent (a context with no layer) has none. The undo reads its `undone` keys through it (`wireAtomic`), and the entry check its `outside` keys (`outsideMarksOf`).

### `packages/codegen/src/dsl/wire/wire.ts::restorerOf`

A restorer for one `undone` collection, keeping a copy of its current state: a Map's entries (a Set value is copied too, since `liftClaims` adds to its sets in place), a Set's members, or an array's items. Restoring refills the same collection, so every holder of it sees the restored state. A key classified `undone` that holds no collection is an error.

### `packages/codegen/src/dsl/wire/wire.ts::wireEntry`

Applies one edits entry (`apply`) as a unit. It opens the entry's scope (`WireEntryScope`) and runs `apply` through `wireAtomic`, so a throw undoes all of it. On success, the copies it showed join the enclosing entry's, so the enclosing entry's check also covers the displays a nested inline edit set. The copies it edited do not join, since the enclosing entry has not yet applied its own edit to them. The enclosing scope is restored either way. Every entry also proves the `outside` classification: the values of those keys are marked before it (`outsideMarksOf`), and after it, refused or not, a changed one is an error (`refuseOutsideWrites`), so every evaluation of every grammar checks the claim.

### `packages/codegen/src/dsl/wire/wire.ts::wireEntryShown`

The displays the entry applying now gave its copies' references (`WireEntryScope`). Empty between entries.

### `packages/codegen/src/dsl/wire/wire.ts::wireCopyEdited`

Whether the entry applying now has already edited the copy a request names: the request's `from` copy, or else the copy its name resolves to (`requestedCopyName`).

### `packages/codegen/src/dsl/wire/wire.ts::wireCopyDeposit`

A copy's body as the layer holds it, or `undefined` for a name that is not a copy.

### `packages/codegen/src/dsl/wire/wire.ts::RoleKey`

One classified key: the object holding it, its name, and its dotted path from the context, which an error names.

### `packages/codegen/src/dsl/wire/wire.ts::OutsideMark`

An `outside` key as an entry found it: its value, and the size of a Map, Set or array value.

### `packages/codegen/src/dsl/wire/wire.ts::outsideMarksOf`

Marks every `outside` key of the context (`keysWithRole`) before an entry applies (`wireEntry`).

### `packages/codegen/src/dsl/wire/wire.ts::sizeOf`

The size of a Map or Set, the length of an array, and `undefined` for any other value.

### `packages/codegen/src/dsl/wire/wire.ts::refuseOutsideWrites`

After an entry, an `outside` key whose value is no longer the same object, or whose collection changed size, is an error naming its path: the entry wrote state that `WIRE_ENTRY_ROLES` says no entry writes, so the classification is wrong. Every `outside` collection is a Set, where an add or a delete changes the size, or a ReadonlyMap, which the context's type keeps entries from writing. Its blind spot: an entry that adds one member to an `outside` Set and deletes another leaves the size unchanged and is not seen. Thrown from the entry's `finally`, the error replaces whatever the entry threw.

### `packages/codegen/src/dsl/wire/wire.ts::wireQueueRename`

Queues a rename entry for the layer's whole-grammar phase, as a `verbs/rename.ts::RenameEntry` from `queuedEditOwner`. Outside a layer pass the entry has no phase to run in, so it throws.

### `packages/codegen/src/dsl/wire/wire.ts::wireQueueMerge`

Queues a `merge` entry for the layer's whole-grammar phase, where `applyMerges` shows the kinds as the display. It is the same queue `wireQueueRename` feeds, applied before the renames.

### `packages/codegen/src/dsl/wire/wire.ts::factoryInlineNamesOf`

The kinds a config's own `factoryInline:` callback names, evaluated with the runtime's symbols (`layerSymbols`) under `withStringGlobalShim`; none when the config has no such callback. It needs a DSL runtime, so it is read only when a layer has renames (`layer.ts::evaluatedLayer`), never by `evaluatedConfig`, which a wire outside a runtime calls.

### `packages/codegen/src/dsl/wire/wire.ts::evaluateLayerRule`

Evaluates a rule's own layer function once: its `rules:` callback, or the base passthrough, with its edits entries applied (`wrapAllRuleFns`), below the pattern and visible-external rewrites. The first call runs it and keeps the body in `WireContext.layerBodies`, and later calls return that body, so the function runs once whether a copy needs the body first (`sourceBodyOf`), a mint of the rule's name is compared with it (`grammarRuleOf`), or the layer's own pass reaches it (`memoizeLayerRules`). What it reported is kept by rule (`WireContext::ruleDiagnostics`), for an undo that makes the rule run again. It runs outside the caller's entry: the entry scope, the patch sites, the entry path and the copy depth are cleared for the call and restored after it. A function that is running is no longer pending, so a copy a rule makes of itself reads the base body (`WireContext::evaluating`).

### `packages/codegen/src/dsl/wire/wire.ts::wireMintKeyword`

Mints the hidden keyword rule for a field over a text in the active context and returns its name, or nothing outside a context. The rule is minted under its spelled name (`keyword-names.ts::spelledKeywordRuleName`), recorded in `WireContext.keywordMints` with its field, deposited, and added to the synthetic inline list. The same text again reuses the rule.

A name that already has a rule (`namedRuleOf`) is shared when that rule holds the same text, and then nothing is deposited or listed: the rule stays the grammar's. A name that holds anything else, whether such a rule, a blank one included, or a deposit another mint or a copy made, is refused as `rule-name-taken`, a `VerbRefusal` whose details name the rule, the field and the text. An entry's refusal is recorded at its site and an inline field's by `primitives/field.ts::keywordSymbolOrRefusal`.

Once every rule of the layer has run, a field minted over one text takes the bare name instead, unless its rule is the grammar's own (`keyword-names.ts::resolveKeywordNames`).

### `packages/codegen/src/dsl/wire/wire.ts::memoizeLayerRules`

Moves each rule's own layer function into `WireContext.pendingRules` and puts in its place one that evaluates it once (`evaluateLayerRule`), a lift after the rules that hold it (`runLiftHolders`). It sits between the rule wrapper (`wrapAllRuleFns`) and the pattern and visible-external rewrites, so the pattern pass, which evaluates every authored rule when it first runs, and the layer's pass reuse a body a copy evaluated earlier instead of running its callback again.

### `packages/codegen/src/dsl/verbs/effects.ts::namedAliasValues`

The value of every named `ALIAS` in `bodies`: each kind name that some rule presents content as.

### `packages/codegen/src/dsl/wire/wire.ts::dropFlattenedParentAliases`

Replaces every alias whose content is a listed flattened parent, bare or under precedence wrappers (`unwrapPrec`), with that content, wrappers kept, in the evaluated grammar, so the slot holds the parent's variants directly, as any supertype slot does, and a flattened parent is never shown as a node. The parents are the registered flattened parents that the evaluated `supertypes` list holds, so the drop and the listing come from one place. Semmetree's evaluator strips precedence wrappers and tree-sitter keeps them, so the drop looks through them in both pipelines alike, or `alias(prec(1, $.parent), $.shown)` would survive in the parser's grammar alone. It runs after `grammar()` returns, in both pipelines, because the patches register a flattened parent only when its own rule evaluates, and a rule that references it can evaluate first (python's `match_statement` before `_match_block`). python's `match_statement` body, upstream's `alias($._match_block, $.block)`, is the case: the body holds `match_block_block` or `match_block_empty`.

### `packages/codegen/src/dsl/wire/wire.ts::SITE_EDITS_KEY`

The key of the wire config's site edits, spelled as a diagnostic names it to the author (`edits`). A compiler diagnostic that tells the author to fix a site in that block names the block through this constant, so no compiler file spells the authoring surface.

### `packages/codegen/src/dsl/wire/wire.ts::applyWirePatternReplacement` (alias-only guard)

Which candidates fold is decided once, on the first call of any wrapper, over the bodies the runtime's own builder produced: every authored rule's callback runs then (hidden rules first, the order the inline list is stamped in), its body is kept and handed back when that rule is asked for, and the hidden rules with complex bodies are the detected candidates. `onlyAliasedSymbols` over those bodies and the declared candidate bodies removes the candidates referenced only under an alias. A `groups:` entry that `settleGroups` refused is no candidate, and the rule that keeps its name is folded like any other. A candidate's own rule returns its body unfolded. The grammar's `inline` list is in first-evaluation order, which this pass sets; tree-sitter reads it as a set.

### `packages/codegen/src/dsl/wire/keyword-names.ts::KeywordMintHolder`

The parts of the wire context keyword naming reads and renames: the mints with their fields, the names `rules:` authors, the layer's copies, the base bodies, the deposits and the synthetic inline list.

### `packages/codegen/src/dsl/wire/keyword-names.ts::keywordRuleName`

The bare name of a field's hidden keyword rule, `_kw_<field>`. Enrich names its keyword mints with it (`enrich.ts::registerKwRule`), wire pre-registers it for a field placeholder (`wire.ts::placeholderHiddenName`), and a field the layer mints over one text takes it (`resolveKeywordNames`).

### `packages/codegen/src/dsl/wire/keyword-names.ts::spelledKeywordRuleName`

The name a keyword rule is minted under: `_kw_<field>_<spelled text>`, with the text spelled the way a punctuation kind key is (`symbol-table.ts::spelledTokenText`), so `*` gives `_kw_<field>_star`. It depends on the field and the text alone, so a mint's name does not depend on the order the layer's rules run in.

### `packages/codegen/src/dsl/wire/keyword-names.ts::resolveKeywordNames`

Names the layer's keyword rules once every rule has run, as one of wire's whole-grammar operations (`wire.ts::evaluatingExternals`). A field whose mints in the layer hold one text takes the bare name (`keywordRuleName`) when the bare name is free: held by no body, by a base blank, or by the same body. A field minted over more than one text, or whose bare name holds another body (an author's rule, a blank one included, or a base rule over another text) or a copy, whatever its body, keeps its spelled names. So does a field whose text shares a rule that `rules:` authors or the base has under the spelled name: that name is the grammar's, and the layers above address the rule by it. The renamed rule takes the bare name's place when the bare name is already a key (a field placeholder's pre-registered rule) and the spelled name's place otherwise, in the bodies, the deposits and the synthetic inline list alike (`renameEntry`, `renameMember`), so the rule order stays as the mints made it; every reference to the rule is renamed with it (`renameRule`).

### `packages/codegen/src/dsl/wire/keyword-names.ts::keywordRenames`

The renames `resolveKeywordNames` applies: each single-text field's mint, from its spelled name to its bare name, where the bare name is free.

### `packages/codegen/src/dsl/wire/keyword-names.ts::renameEntry`

Renames a map key in place: the value takes the new key's position when that key is present, and the old key's position otherwise.

### `packages/codegen/src/dsl/wire/keyword-names.ts::renameMember`

Renames a set member in place, by the same rule as `renameEntry`.

### `packages/codegen/src/dsl/wire/wire.ts::EvaluatedConfig::patterns`

The patterns the evaluated config declares.

### `packages/codegen/src/dsl/wire/wire.ts::WireConfig::edits`

The `edits` block: the per-kind edit entries the layer applies.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::activeEntryPath`

The path of the entry being applied, for diagnostics. Under a refused entry it is `'scoped'`: it holds only while one entry is applied.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::aliasTargets`

The alias targets the layer registered. Under a refused entry it is `'outside'`: an entry does not touch it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::copies`

The copies minted during the layer pass. Under a refused entry it is `'undone'`: an entry that is refused restores it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::copyReferences`

The copy references the walk has made. Under a refused entry it is `'unreached'`: no entry reaches it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::keywordMints`

Keyword mints by name, so a text token reuses its mint. Under a refused entry it is `'undone'`: an entry that is refused restores it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::layerBodies`

The bodies of the layer's rules. Under a refused entry it is `'undone'`: an entry that is refused restores it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::pendingRules`

Rules registered but not yet built. Under a refused entry it is `'undone'`: an entry that is refused restores it.

### `packages/codegen/src/dsl/wire/wire.ts::WireCopyRequest::from`

The kind the copy is taken from, when it differs from the source.

### `packages/codegen/src/dsl/wire/wire.ts::WireCopyRequest::part`

The path within the source.

### `packages/codegen/src/dsl/wire/wire.ts::WireCopyRequest::via`

Which verb asked for the copy: `'path'` or `'copy'`.

### `packages/codegen/src/dsl/wire/wire.ts::WireEntryScope::edited`

The rules the current entry edited.

### `packages/codegen/src/dsl/wire/wire.ts::WireEntryScope::shown`

The display name each copy shows under in the entry.

### `packages/codegen/src/dsl/wire/wire.ts::WireLayer::depth`

The layer's depth in the stack of layers.

### `packages/codegen/src/dsl/wire/wire.ts::WireLayer::diagnostics`

The diagnostics the layer raised.

### `packages/codegen/src/dsl/wire/wire.ts::WireLayer::leads`

The lead entries the layer declares.

### `packages/codegen/src/dsl/wire/wire.ts::WireLayer::narrows`

The narrowing entries the layer declares.

### `packages/codegen/src/dsl/wire/wire.ts::wireAliasSite`

Records an alias site in the wire context.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::editing`

Whether an entry is being edited right now. Under a refused entry it is scoped to the entry being applied.

### `packages/codegen/src/dsl/wire/wire.ts::wireInPathEdit`

Whether a wire is applied inside a path edit.

### `packages/codegen/src/dsl/wire/wire.ts::wireIsShown`

Whether a rule is shown under a display name.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::enclosingLifts`

The lifts the running edit has entered, outermost first, empty outside a lift. The innermost one owns the fields the edit writes (`wireGetFieldOwner`). Under a refused entry it is `'scoped'`.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::liftVersions`

The version of each edited lift that each editing rule has (`LiftVersions`). `recordLiftVersion` is its only writer, and it replaces the inner map on every write, because a refused entry restores the outer map alone (`'undone'`).

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::liftCopies`

Each copy `divergeSharedLifts` made, by name, with the lift it is of and the rule that keeps it (`LiftCopy`). The layer's fixpoint check reads it, so enrich recognises a copy as its own earlier work.

### `packages/codegen/src/dsl/wire/wire.ts::recordLiftVersion`

Stores a lift body as the editing rule's version (`liftEditorOf`). The first edit of a lift also stores `before`, the body it had until then, under the lift's own name.

### `packages/codegen/src/dsl/wire/wire.ts::liftEditorOf`

The rule an edit belongs to: the one whose layer function runs, or the rule it was split from when it is a variant, so a variant and its parent edit a lift as one.

### `packages/codegen/src/dsl/wire/wire.ts::sharedLiftRefusal`

The blocking `edit-site-conflict` for a lift two rules changed differently. It names both rules and the lift, and proposes an edit of the lift itself, which every holder gets.

### `packages/codegen/src/dsl/wire/wire.ts::wireGetFieldOwner`

The owner kind of the field the wire pass is in, or null when no field is being wired.

### `packages/codegen/src/dsl/wire/wire.ts::WireNotice::code`

The refusal's code.

### `packages/codegen/src/dsl/wire/wire.ts::WireNotice::details`

The refusal's extra details.

### `packages/codegen/src/dsl/wire/wire.ts::WireNotice::message`

The message the refusal carries.

### `packages/codegen/src/dsl/wire/wire.ts::wireRuleBody`

A rule's body as the active wire context's layer has it now (`currentBodyOf`): its deposit, else its own layer function's body, else the base's. Undefined outside a wire, and for a kind the layer's edits mint before its deposit exists.

### `packages/codegen/src/dsl/wire/wire.ts::wireInfo`

Records an info-level grammar diagnostic on the active layer, as `wireWarn` records a warning: the layer goes on, and the notice tells the author something they may want to know. Outside a layer it records nothing.

### `packages/codegen/src/dsl/wire/wire.ts::requestedCopyName`

The name a copy request makes or reuses: the request's own `name`, or else the one its source, part and the current kind make (`verbs/copy.ts::copyNameOf`). `wireCopy`, `wireCopyBody` and `wireCopyEdited` all resolve a request through it.

### `packages/codegen/src/dsl/wire/wire.ts::isOwnCopyReference`

Whether a `rules:` callback's body is a reference to the copy named for its own entry: a copy of that name exists, and the body is a symbol of that name, bare or aliased. Such an entry is the copy. `evaluatingExternals` sets no body for it, so the copy's deposit becomes the rule, and no rule stands between the entry's name and the copy.

### `packages/codegen/src/dsl/wire/wire.ts::copySourceBody`

The body a copy request starts from: for `copy.base`, the body of the upstream rule that bears the source's name now (`upstreamBodyNamed`), with no layer's edits and before any redefinition, under the names now (`underCurrentNames`); otherwise the layered body (`sourceBodyOf`). Undefined when the source has none, which `freshCopyBody` refuses: `edit-entry-invalid` for a base copy, `edit-site-missing` for a layered one.

### `packages/codegen/src/dsl/wire/wire.ts::WireLayer::enrichedUpstream`

The enriched upstream (`layer.ts::enrichedUpstreamOf`) as wire reads it (`EnrichedUpstream`): the snapshot in upstream's names, with each rule's name now. Wire reads it into `upstreamRuleBodies`, `upstreamMints` and `upstreamNames`; without it, those are the base's, every rule under its own name.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::upstreamRuleBodies`

The rule bodies of the enriched upstream, keyed and referenced in upstream's names, read-only: what `copy.base` copies (`copySourceBody`), under the names now (`WireContext::upstreamNames`). They differ from `baseRuleBodies` where the first layer redefines a token, which its base carries already, and in every layer above the first, whose base is the layer below.

### `packages/codegen/src/dsl/wire/wire.ts::EnrichedUpstream`

The enriched upstream as `copy.base` reads it: its rule bodies (`ruleBodies`) and the names enrich minted in it (`mints`, `enrich.ts::getEnrichMints`), both as the snapshot has them, in upstream's names, and `names`, which gives each upstream rule the name it bears now. An upstream rule a later rename took the name of is evicted, absent from `names`: the grammar no longer has it under any name. A layer pass builds it from its snapshot (`layer.ts::renamedUpstream`).

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::upstreamMints`

The names enrich minted in the enriched upstream, in upstream's names (`EnrichedUpstream::mints`), read-only. A `copy.base` body's walk follows them and records the ones it reaches (`freshCopyBody`).

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::baseCopyMints`

The upstream mints each base copy made in this layer reaches (`BaseCopyMints`), keyed by the copy's name. `freshCopyBody` fills it; `refuseChangedBaseCopyMints` reads it once the layer's rules settle. It is undone with `copies` when an entry is refused, so a withdrawn copy leaves no record.

### `packages/codegen/src/dsl/wire/wire.ts::BaseCopyMints`

What a base copy's mint check needs once the layer settles: the kind that made the copy (`owner`, the refusal's `ownerKind`), the copied rule (`source`), and the upstream mints its body reaches (`mints`).

### `packages/codegen/src/dsl/wire/wire.ts::refuseChangedBaseCopyMints`

Judges each base copy's recorded mints (`WireContext::baseCopyMints`) against the layer's settled rules. A mint the rules no longer hold under its name now, or hold with another body than its upstream body under the names now (`underCurrentNames`, compared by `rule-patterns.ts::rulesEqual`, which ignores ids and metadata but not pattern flags), is `edit-entry-invalid` on the kind that made the copy, the mint's name now in `details.mint`: the copy would reference a rule that is not the one upstream's body reached. The layer pass calls it after every rule, deposit, narrow and lead has settled and before the layer's own renames (`layer.ts::evaluatedLayer`), so an edit to a mint lands whatever order the rules evaluate in, and judging a copy never evaluates a rule early.

### `packages/codegen/src/dsl/wire/wire.ts::reachedUpstreamMints`

The upstream mints a copied body reaches, in upstream's names, or the first evicted upstream rule it reaches (absent from `WireContext::upstreamNames`). It walks the body as the snapshot has it, so every reference names the upstream rule it meant whatever a later rename did, and it follows references through the mints' upstream bodies only (`WireContext::upstreamRuleBodies`), stopping at any other name: it reads no layer rule and evaluates nothing.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::upstreamNames`

Each enriched upstream rule's name now (`EnrichedUpstream::names`), read-only; outside a layer pass every rule keeps its own name. A `copy.base` source is looked up by its name now (`upstreamBodyNamed`), its body is walked in upstream's names, and the copied body takes the names now (`underCurrentNames`).

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::inlinedRules`

The names of the grammar's inline list as final as wire's list evaluation makes it: what `buildWiredInlineFn`'s callback returns, after the authored or inherited list, the removals and the appended synthetic names, renamed through `liftRenames` and with the whole-rule copies the layer enlists after evaluation (`enlistWholeCopies`), in the order the layer applies them, so it names what the layer emits. The layer's `narrow` and `lead` verbs run after it, so a narrowed or lead copy the layer enlists later is not in it, and its mints get no precedences level copies. The callback records it each time it runs; `mintRankedLevels` reads it, since both runtimes call `inline` before `precedences`.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::depositOwners`

The rules each wire deposit was minted from, written through `recordDepositOwner`: `wireRegisterSyntheticRule` adds the rule being evaluated (`currentRuleKind`), and a shared lift an edit diverges adds the holder that keeps the original body, so two deposits of one rule from two owners keep both (`withOwner`). `mintOwnerEdges` reads it so a deposit is ranked by its owner's precedences levels.

### `packages/codegen/src/dsl/wire/wire.ts::recordDepositOwner`

Adds `owner` to a wire deposit's owners (`WireContext::depositOwners`) unless the deposit is the owner itself: the one writer for every rule wire mints outside enrich.

### `packages/codegen/src/dsl/wire/wire.ts::upstreamBodyNamed`

The upstream body of the rule that bears a name now (`WireContext::upstreamNames`), in upstream's names, or undefined when no upstream rule bears it. The renames keep names now distinct, so at most one rule bears a name.

### `packages/codegen/src/dsl/wire/wire.ts::underCurrentNames`

An upstream body with each kind reference under the name its upstream rule bears now (`WireContext::upstreamNames`, through `verbs/effects.ts::renameRefs`, which leaves field names alone). A reference to a name no upstream rule bore keeps it.

### `packages/codegen/src/dsl/wire/wire.ts::unrenamed`

Every rule under its own name: the `WireContext::upstreamNames` of a wire outside a layer pass, or of a layer that inherits no renames.

### `packages/codegen/src/dsl/wire/wire.ts::normalizedPrecedences`

The evaluated `precedences` groups with each entry read through `precedenceEntryOf`, the form tree-sitter's `grammar()` gives them. Every entry becomes a `STRING` level or a `SYMBOL` rule, and anything else is left as it is, for tree-sitter to refuse. A value that is not an array, or a group that is not one, is returned as it is. `evaluateWireLists` stores the list in this form, so `mintRankedLevels` and the renaming callback read the same entries in both runtimes.

### `packages/codegen/src/dsl/wire/wire.ts::mintRankedLevels`

Wraps wire's `precedences` list callback so a minted rule that reduces is ranked as its owner was.

A level ranks a rule by naming it as a `SYMBOL` (`rankedRuleOf`). When a mint moves some of that rule's productions into a new rule, the entry no longer reaches them. typescript ranks `update_expression` by name, so after the mint `void a++` read as `(void a)++`.

For each level, the wrapper emits every combination of {owner} ∪ its mints across the level's ranked entries:
- an owner's mints are `mintsOf` it over `mintOwnerEdges`, an inlined owner's mints counted as its callers' (`splicedMintOwnerEdges`), as far as each body still reaches them (`reachedMintOwnerEdges`), kept only when they reduce: the rule is live (its body is not blank) and the grammar's final inline list does not name it (`WireContext::inlinedRules`), whether wire appended it, the layer authored it or the base inherited it. An inlined mint reduces as part of its holder, so a level naming it would be inert;
- it keeps only combinations whose rule names are distinct, and drops a level already emitted;
- the original level comes first, so a level with no minted owner stays as it was;
- a level with mints adds ∏(1+mᵢ)−1 copies.

One copy per combination, rather than the mints written into the original level, matters for two reasons:
- a level is an ordered list, so writing the mints into it would rank an owner against its own mints, which upstream never did;
- copies per mint alone would leave two mints of different owners in the same level unranked against each other.

A level that names a mint with no live body is dropped: a base layer copied it for a lift the top layer has since renamed to a variant and blanked, and the live mint gets its own copy.

Three shapes stop codegen with a blocking diagnostic. Each leaves the level as it was:
- `precedence-mint-shared-by-owners`: one reducing mint holds productions of two owners that the precedences rank differently. An owner's rank is every (level, position) that names it or, in turn, one of its owners, so two owners at different positions of one level rank differently too, and so do owners in different levels that order them alike: the key compares where the owners stand, not the order tree-sitter would derive from it. One reduction cannot be ranked as both, so the mint gets no copies.
- `precedence-level-mixed-mint`: the level ranks an owner by name and also holds a named level that the owner or one of its mints carries in a `prec` wrapper (`precedenceNamesIn`), its own or one in a rule of its inline closure. The owner's productions then match both entries, so upstream ties them; copies would rank them strictly.
- `precedence-level-copies-over-budget`: the level would need more than `MAX_LEVEL_COPIES` copies.

Without a layer (a historical stage `evaluate` rebuilds through `wireWithoutConfig`) the wrapper records nothing and leaves each such level as a refusal would; the final layer is the one that reports.

The wrapper runs inside the `precedences` callback both runtimes call after the rules and after `inline`, so the parser and the IR get the same levels from the same inline list. That is never a compile-time post-pass. The renaming callback then applies the remaining renames.

### `packages/codegen/src/dsl/wire/wire.ts::mintOwnerEdges`

Each owner's mints, from the provenance recorded when each was minted: enrich's subsequence and field-enum mints by the `owners` of their rule origins (`mintOwnersOf`), and wire's deposits by `WireContext::depositOwners`. A whole-rule copy (`WireContext::copies`, part `.`) is the same rule under another name, so it holds its source's mints too. A rule that only references another owner's mint is not one of its owners, so it confers none of its levels on the mint. Owner and mint are both named as the layer shows them (a lift by its final name, through `liftRenames`).

### `packages/codegen/src/dsl/wire/wire.ts::InlineClosure`

A rule's inline closure, as `inlineClosures` builds it.

### `packages/codegen/src/dsl/wire/wire.ts::inlineClosures`

Builds the inline closure of a rule, memoized: the rule itself and the rules in the final inline list (`WireContext::inlinedRules`) its evaluated body reaches, in turn. Tree-sitter splices an inlined rule's productions into its caller, so the closure is everything whose productions are the rule's own. Owner reach, the owner set and the named-precedence check all read it, so they cannot disagree about what an inlined rule contributes.

### `packages/codegen/src/dsl/wire/wire.ts::splicedMintOwnerEdges`

Replaces a recorded owner in the final inline list by its callers: every rule outside the list whose inline closure holds it. An inlined rule has no reduction of its own, so its callers' levels rank its mints, and it is never an owner itself. Two callers the precedences rank differently then make the mint shared.

### `packages/codegen/src/dsl/wire/wire.ts::reachedMintOwnerEdges`

The owner edges an owner's evaluated body still reaches, through its other mints and through the inline closure of each rule on the way (`inlineClosures`). A rule outside the final inline list reduces as its own node, so the walk does not pass through it: the mints it reaches reduce in its productions, not the owner's. An owner's edges go to every mint it reaches, a mint of one of its mints included, so a layer that bypasses the mint between them leaves the owner holding the one it reaches. A mint counts as an owner only once an owner that counts reaches it; an owner no recorded edge mints always counts. A recorded owner whose body the layer reauthored away from a mint no longer owns it, so it neither confers levels on the mint nor makes the mint shared.

### `packages/codegen/src/dsl/wire/wire.ts::MAX_LEVEL_COPIES`

The most copies `mintRankedLevels` makes of one precedences level: 256. tree-sitter tries the `precedences` lists in turn for every pair of conflicting productions, so each copy adds to parse-table generation, and a level whose owners have many mints multiplies (∏(1+mᵢ)−1). The stable grammars need 32 copies across all their levels. A level over the bound stops codegen with `precedence-level-copies-over-budget` instead of growing unseen.

### `packages/codegen/src/dsl/wire/wire.ts::mintsOf`

The minted rules an owner reaches over `mintOwnerEdges`, directly or through other mints, sorted, and never the owner itself. A mint of a mint holds productions that were the owner's, so it is ranked by the owner's levels too. A rule that only references another owner's mint does not reach it.

### `packages/codegen/src/dsl/wire/wire.ts::levelCombinations`

Every way to take one option from each position's choices, in position order, with the first option of every position first. Given the choices of a precedences level, the first combination is the level itself.

### `packages/codegen/src/dsl/wire/wire.ts::rankedRuleOf`

The rule a precedences entry ranks, read through `precedenceEntryOf`: the name of a `SYMBOL` entry, and nothing for a named level or any other entry.
### `packages/codegen/src/dsl/wire/wire.ts::namedLevelOf`

The named level a precedences entry stands for, read through `precedenceEntryOf`: the value of a `STRING` entry, and nothing for a rule or any other entry.

### `packages/codegen/src/dsl/wire/wire.ts::precedenceNamesIn`

Every named precedence a rule body carries: the string value of each `prec` wrapper (`isPrecWrapperType`) anywhere in it. `mintRankedLevels` reads it to find a level that ranks an owner by name beside a named level the owner's productions also match.

### `packages/codegen/src/dsl/wire/wire.ts::baseCopyBody`

A `copy.base` copy's body, or the refusal. It selects its part from the upstream body in upstream's names, walks it there (`reachedUpstreamMints`), and only then takes the names now (`underCurrentNames`). The walk reads only the upstream bodies, never the layer's rules, so judging a copy evaluates nothing: it follows the rules enrich minted upstream (`WireContext::upstreamMints`) through their upstream bodies and stops at any rule upstream declares, which the copy shares as the grammar has it. A body that reaches an evicted upstream rule is `edit-entry-invalid` (the rule in `details.name`). The mints a base copy reaches are recorded (`WireContext::baseCopyMints`) and judged once the layer's rules settle (`refuseChangedBaseCopyMints`). A part that reaches nothing returns undefined, `copyPartOf` having refused it.

### `packages/codegen/src/dsl/wire/wire.ts::queuedEditOwner`

The rule a queued edit entry (a `narrow`, a `lead`, a `rename`) applies to: the copy whose body the running edit changes, the innermost of the context's `editing` copies, and the kind whose callback is running outside any copy edit. An entry's path is written against the body its edit runs on, so this pairs the two: `edit(copy(x), { '.': … })` reaches the copy wherever the copy is made.

### `packages/codegen/src/dsl/wire/wire.ts::WireConfig`

The config `wire()` takes over a base `B`: tree-sitter's grammar options with the list callbacks typed over `B`'s symbols (`ShapedSymbols`) and `rules:` callbacks whose `previous` is `B`'s own body, plus the semmetree blocks: `groups`, `edits`, `options`, `layout`, `renderAs`, `expectDiagnostics`, `expectTestFailures` and `reparseHosts`.

### `packages/codegen/src/dsl/wire/wire.ts::RunsFlat`

`true` when the run time applies patch map `M` flat (`transform/transform.ts::applyPatchSet`): every key a non-negative index and no value a `PathModeValue`. A `field()` edit keyed by index runs flat, which is the common form.

### `packages/codegen/src/dsl/wire/wire.ts::PathModeValue`

A patch value that puts its map in path mode: a function, or a placeholder whose form is in `transform/transform.ts::PATH_MODE_PLACEHOLDERS`, the list `applyPatchSet` reads.

### `packages/codegen/src/dsl/wire/wire.ts::wireRegisterMintedRule`

Registers a rule that a `variant()` or `alias()` entry mints (`wireRegisterSyntheticRule`). It is the one place that decides whether such a name may be registered. A mint is an alias's when its `shown` name differs from the rule's name. The steps run in this order:

1. **An alias's target check.** `wireAliasTargetIssue` is asked about the rule's name. In a layer above the first, a rule the base already has is refused as `alias-target-invalid`, whatever the body. This runs first, so a layer that re-authors an inherited rule still cannot alias a new arm onto it.
2. **A rule that already has the name** (`namedRuleOf`): one this layer's `rules:` authors, one the base has, or one a `groups:` entry declares. Every mint of the name is compared with it (`holdsBody`), and nothing is ever deposited over it. A rule that is a copy under its own name is never shared. An equal body is shared: the site references the rule, which takes on no records from the mint. A different body is refused as `rule-name-taken`. Were the mint deposited, every other rule that refers to the name would parse the arm's text; were that rule kept without a refusal, the arm would parse its text.
3. **A deposit no entry minted.** A name the layer holds as a deposit without a stamp in `WireContext::mintedRules`, such as a named copy, is refused as `rule-name-taken`, for an alias and a variant alike, whatever the body.
4. **The first mint of the name** is stamped with its site (`WireContext::mintedRules`: the rule being evaluated, the active entry path, the body), and its body is deposited.
5. **A name minted again in the layer** is compared with the first mint:
   - **A different body is refused as `edit-site-conflict`**, naming both sites in the message and in `details.sites`.
   - **An equal body is shared:** one name over one body is one kind, which is what an alias means. The rule keeps the deposit it already has, and gains the second body's empty-choice records that it lacks, each on the kept node at the same spliced position, or on the nearest enclosing node that matches where the kept rule has no such position (`dsl/rule-patterns.ts::splicedCounterparts`, `annotations.ts::withEmptyChoicesWithin`), so each site's empty choices are reported where the rule holds them and none is lost. An empty `choice()` of the second body adds nothing: the bodies are equal only if the kept rule holds an empty choice at the same position, and that one is reported.

Each refusal is a `VerbRefusal` that the entry machinery records as a diagnostic, and the refused entry is dropped, so the rule already there keeps its body and its references.

Every rule an alias or a variant entry mints is registered here: `renameEnrichLift` (an arm enrich lifted), `registerAliasedVariant` (any other arm, including a variant arm that is a single hidden symbol), the `variant()` placeholder's hidden-symbol arm and `buildHoistedVariants` (variants hoisted out of a choice, each under its own authored patch site, each hoist one refusable entry through `transform.ts::refusedAtSites`). A `variant()` mints a name prefixed by its owner, and a second `variant()` of that name in one owner is refused earlier, so a variant reaches steps 2 to 4 only.

### `packages/codegen/src/dsl/wire/wire.ts::MintedRule`

Where a rule a `variant()` or `alias()` entry mints was first minted, and with what body. `kind` is the rule being evaluated, `path` is the entry's path, and `body` is the body the entry proposed, deposited unless the layer's `rules:` authors the name. It is the stamp `wireRegisterMintedRule` compares a later mint of the same name against.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::mintedRules`

The rules this context's `variant()` and `alias()` entries minted, each with the `MintedRule` that first minted it, including a name `rules:` authors, where the stamp holds the first proposal without depositing it. `wireRegisterMintedRule` is its only writer. Its role is `undone`, like `deposits`: when an entry is refused, its stamps roll back with its deposits.

### `packages/codegen/src/dsl/wire/wire.ts::wireRecordRenamedField`

Records, for each active patch site, that its entry relabelled field `from` as `to` (`WireContext.renamedFields`); a no-op outside a wire context. Where an earlier entry at the same site produced `from`, the site keeps that entry's first name (`continuedRenames`), so edits applied in turn (`left` to `intermediate`, then to `bounded`) record `left`. `transform.ts::resolveFieldPlaceholder`, `transform.ts::relabelUniformFieldSet` and `transform.ts::unifyChoiceArmFieldNames` call it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::renamedFields`

The fields each patch site relabelled, by `patchSiteKey` (`FieldRename`: each one's first name and the latest). `layer.ts::ownRecordsOf` copies the first names onto `PatchSite.renames`.

### `packages/codegen/src/dsl/wire/wire.ts::FieldRename`

One relabel a patch site made: the field's first name (`from`) and the name it carries now (`to`). A site can hold several, one per field an entry relabelled (each arm of a choice `field()` unifies). `continuedRenames` keeps them when entries rename in turn.

### `packages/codegen/src/dsl/wire/wire.ts::continuedRenames`

A site's relabels after one more relabels field `from` as `to`. A relabel whose `to` is `from` produced the field being renamed, so it carries on with its first name and the new `to`. Where none did, `from` itself is the first name. `left` to `intermediate`, then to `bounded`, gives `left` to `bounded`. The one rule for both places a site's renames continue: `wireRecordRenamedField`, within a layer, and `layer-record.ts::continuedSite`, across layers. It matches names only, so a field replaced between two relabels and then renamed under the same name joins the first name. The relabels it reads have no record of field identity to tell them apart.

### `packages/codegen/src/dsl/wire/wire.ts::namedRuleOf`

The rule a name already has before an `alias`, a `variant` or a field's text mints it: the grammar's own (`grammarRuleOf`), or else the one a `groups:` entry declares (`WireContext::groupRules`). Nothing for a name neither has. The grammar's rule comes first because it is what the name keeps, whether a `groups:` entry of that name shares it or is refused: a mint compared while the entries are still being settled then gets the same answer in any order.

### `packages/codegen/src/dsl/wire/wire.ts::holdsBody`

Whether a held rule's body is the one a mint would register: `rulesEqual` over both, each after `dsl/rule-patterns.ts::withBareSequencesSpliced`, with a body written as a bare string or expression read as its rule (`ruleOf`). It is the one test of a mint's body for all four mints: `alias`, `variant`, a field's text and `groups:`. A held rule given with no body holds none.

### `packages/codegen/src/dsl/wire/wire.ts::HeldRule`

A rule that already has the name a mint wants, with its body. The body is undefined where no mint may share the rule (`grammarRuleOf`), which is not the same as the name being free: then there is no held rule at all.

### `packages/codegen/src/dsl/wire/wire.ts::grammarRuleOf`

The rule this layer's `rules:` authors or the base has under a name, with the body it has in this layer (`sourceBodyOf`, after `evaluateLayerRule` has run its layer function, and for a lift those of its holders), so an edit the layer makes to that rule counts. Nothing for a name neither has. Two rules are given with no body, which no mint equals (`holdsBody`): one whose layer function is still running, since a rule that mints its own name would refer to itself, and one that is a copy under its own name, since a copy's rule is never shared with a mint.

### `packages/codegen/src/dsl/wire/wire.ts::settleGroups`

Compares each `groups:` entry with the rule the grammar already has under its `_<key>` (`grammarRuleOf`, `holdsBody`), once and before the layer's own pass over its rules. An entry whose body differs is refused as `rule-name-taken`, with the key as its `ownerKind`, and leaves `WireContext::groupRules`, so no rule of the layer is matched against it. An equal body is shared. Either way the name keeps the grammar's rule, with the structure it was written in: an entry's own body is installed only where the grammar has no rule (`applyWirePatternReplacement`).

It runs before the pass because the pass must not fold a site onto a refused entry. Enrich has run by then and has left the shape of every declared entry alone, a refused one included; the refusal stops the run, so nothing is built from that.

### `packages/codegen/src/dsl/wire/wire.ts::discardRuleDiagnostics`

Takes back what the rules a refused entry evaluated had reported (`WireContext::ruleDiagnostics`). The undo makes those rules pending again, so each runs later and reports for itself; kept, its first report would appear twice, or would name a problem that existed only while another rule was still running. A rule evaluated before the entry began keeps its reports. Outside a layer pass there is nothing to take back: the first refusal throws.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::groupRules`

The layer's `groups:` entries by the rule each mints, `_<key>`. The pattern pass fills it when it installs the entries, and `settleGroups` removes the refused ones. What remains is what the pattern pass matches, what a mint of the name is compared with where the grammar has no rule of its own (`namedRuleOf`), a name no copy may take (`freshCopyBody`), and what is reported when it matched nothing (`unmatchedGroupPatterns`). Under a refused entry it is `'outside'`: no edits entry changes it.

### `packages/codegen/src/dsl/wire/wire.ts::WireContext::ruleDiagnostics`

The diagnostics recorded while each rule's own layer function ran (`evaluateLayerRule`), by rule. Under a refused entry it is `'kept'`, because the undo reads it to take back the reports of the rules it makes pending again (`discardRuleDiagnostics`).

### `packages/codegen/src/dsl/wire/wire.ts::grammarNames`

Whether the grammar itself has a rule under a name: this layer's `rules:` authors it, or the base has it. A rule that only a mint, a copy or a `groups:` entry of this layer makes does not count.

### `packages/codegen/src/dsl/wire/options-block.ts::RunDeclaration`

One run address an `options` block declares: its full path, the list's kind, the list slot and the item kind whose run it spaces, `_` for every kind with no run of its own.

### `packages/codegen/src/dsl/wire/options-block.ts::layoutConfigOf`

A `layout` declaration, checked: any key or value it does not take is refused, so a misspelt declaration cannot read as none. No declaration reads as an empty one.

### `packages/codegen/src/dsl/wire/options-block.ts::lineMayEndAfter`

The closing punctuation a grammar's `layout` names, or none.

### `packages/codegen/src/dsl/wire/options-block.ts::LayoutConfig`

A grammar's `layout` declaration, beside `options`: `newline: 'lists'` states that the gaps of a separated list may hold a line break. It is what admits the `width` render option. `newline: { outside, within }` states instead how a line break is spelled outside of `()`, `[]` and `{}` and within them, as the text that stands before it (`BreakSpellings`). `lineMayEndAfter` names the closing punctuation behind which a line may end wherever it stands in the language (`;`, `,`, `)`, `]`): a comment that ends its line goes past these, and a grammar that names none leaves every comment where it was set. It states a fact of the language until that fact is derived for each gap.

### `packages/codegen/src/dsl/wire/options-block.ts::BreakSpellings`

The text that stands before a line break, outside of the brackets and within them. Python's are `\` and nothing: a line may end while a bracket is open, and elsewhere only behind a `\`.

### `packages/codegen/src/dsl/wire/options-block.ts::newlineOutside`

What a line break takes before it outside of brackets, as a grammar's `layout` spells it, or nothing. A grammar that names it lets a line end only inside brackets: the writer holds a comment that would end a line outside them until the next line break, and takes no break behind this text for one.

### `packages/codegen/src/dsl/wire/options-block.ts::listsMayBreak`

Whether a grammar's `layout` declaration admits `width`: it does where it says `newline: 'lists'`.

### `packages/codegen/src/dsl/wire/options-block.ts::runDeclarationsOf`

The declarations of an `options` block that are run addresses, taken apart. A path holding a `run` segment in any other shape than `<kind>/<slot>:/(<item kind>)/run/after` is refused, since it would name no site.

### `packages/codegen/src/dsl/wire/reparse-hosts.ts::resolvedReparseHosts`

A grammar's `reparseHosts` block with its defaults filled in: the shared order of supertypes (`REPARSE_HOST_PRIORITY`) and no gated kinds. `null` for a grammar without the block. The node map holds the result, so the factories emitter and the node model read one resolution.
