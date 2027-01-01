# `packages/codegen/src/dsl/transform` — Function Glossary

Per-function reference for `packages/codegen/src/dsl/transform/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---


### `packages/codegen/src/dsl/transform/transform-path.ts::parsePath`

Parses a path string into segments, and throws on malformed input.

- `N` / `-N`: a member by index (`-1` is the last).
- `_`: every member at this level.
- `(name)`: every reference to `name` in the subtree (see `walkKindMatch`). Followed by more segments, it enters the referenced rule (`applyKindMatchToSymbol`).
- `(name as shown)`: the same reference, entered as a copy shown as `shown` (`KIND_SEGMENT`).
- `name:`: the field `name` (`descendThroughNamedField`).
- `"text"`: the member whose fixed text is `text`. A literal may contain the path separator.
- `.`: the rule itself, an empty segment list.

A bare kind name and `*` are refused with the spelling to use instead. The ASCII-identifier patterns stay inline rather than using `util/isAsciiIdentifier`, because this file is bundled into the transpiled `grammar.js` override runtime.

### `packages/codegen/src/dsl/transform/transform-path.ts::KIND_SEGMENT`

A `(kind)` or `(kind as name)` segment: the kind, and the name its copy is shown as.

### `packages/codegen/src/dsl/transform/transform-path.ts::splitSegments`

A path's segments, splitting on `/` outside a quoted literal only. A literal
may carry the separator — rust's token-tree punctuation has `/` and `/=` among
its arms — so a bare split would leave those arms unaddressable.

### `packages/codegen/src/dsl/transform/transform-path.ts::literalTextOfMember`

The fixed text a member prints, or undefined when it prints anything decided
elsewhere. It is what a literal segment matches against.

### `packages/codegen/src/dsl/transform/transform-path.ts::descendThroughPrecWrapper`

```text
/**
 * Descend through a prec wrapper without consuming a path segment, then
 * reconstruct the wrapper on the way back.
 *
 * @remarks
 * Precedence wrappers are transparent to path addressing. Semmetree's pipeline
 * strips them; tree-sitter's CLI preserves them. Path segments target the
 * underlying structure, not the wrapper. Accumulated prec wrappers are passed
 * to the patch callback so alias/variant hidden rules can inherit context.
 *
 * @param rule - The prec wrapper to descend through.
 * @param segments - Remaining path segments (not consumed by this descent).
 * @param patch - Patch value or function to apply at the addressed position.
 * @param enclosing - The prec and token wrappers the walk has descended through.
 * @returns Reconstructed prec wrapper with the patched inner content.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::patchedUnderPrec`

Applies a patch that lands at the prec wrapper itself, where no path segment is left. The patch gets the rule below every wrapper there, and the wrappers go back around the result, except one that sets what the result's own wrapper sets: a static precedence or associativity stands in place of the static one there, and a dynamic one in place of the dynamic one (`precedenceOf`). Tree-sitter reads only the outermost of two static wrappers around one rule, so a precedence written inside the old one would change nothing and say nothing about it. Python's decorator name is a copy of `dotted_name` that drops its precedence this way, since with it the parser would never read `@a.b[0]` as an expression.

### `packages/codegen/src/dsl/transform/transform-path.ts::isEnrichGroupLiftSymbol`

True when `rule` is an enrich-synthesized group-lift symbol: a SYMBOL whose
metadata records `symbolSource: 'group-lift'`, the construction-time fact
`makeGroupLiftSymbol` stamps. Enrich hoists `optional(seq)` / `repeat(seq)`
into such a symbol and keeps the original seq body reachable so path descent
can travel through it (see `descendThroughGroupLiftSymbol`).

#### body

```text
// MUST be a SYMBOL — an enrich content-alias (`alias(<content>, $.<name>)`)
// is handled separately by
// `isEnrichContentAlias` / `descendThroughEnrichContentAlias`. Without the
// type guard, an alias would match here and `descendThroughGroupLiftSymbol`
// would throw "group-lift symbol has no name" (an alias has no `.name`).
```

### `packages/codegen/src/dsl/transform/transform-path.ts::descendThroughGroupLiftSymbol`

Travels through an enrich group-lift symbol by looking up its referenced rule body (`editGroupLift`). It applies the path to that body without consuming a segment, and records the patched body in the active wire context (`wireSetLiftBody`) when the edit matched; the symbol ref is returned unchanged. Inside a copy it patches the context's copy of the lift instead and returns the reference to that copy, as `walkMatches` does. It throws `ApplyPathSkip` when the symbol has no name, or when its body is not found (no `wire()` context, or the name was pruned).

### `packages/codegen/src/dsl/transform/transform-path.ts::descendThroughEnrichContentAlias`

```text
/**
 * Travel through an enrich content-alias transparently: descend into its
 * `content` with the SAME segments (the alias is invisible to addressing,
 * because the authored path was written against the pre-alias content), then
 * rebuild the alias around the patched content. Mirrors
 * `descendThroughGroupLiftSymbol` for the ALIAS form.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::insideLexicalToken`

Whether the wrappers the walk has descended through (`enclosing`) include a token. A patch landing there edits a lexeme's interior, where tree-sitter admits no symbol. `descendThroughSingleWrapper` adds a token wrapper to the stack as `descendThroughPrecWrapper` adds a prec wrapper.

### `packages/codegen/src/dsl/transform/transform-path.ts::descendThroughSingleWrapper`

```text
/**
 * Descend through a single-content wrapper (optional/repeat/repeat1/field),
 * treating position 0 (or -1) as the wrapped content.
 *
 * @remarks
 * For wrappers, position 0 is the wrapped content. Negative indices are clamped
 * to 0 — a wrapper has exactly one slot.
 *
 * @param rule - The wrapper rule to descend through.
 * @param head - The current path segment (index or wildcard).
 * @param rest - Remaining path segments after this descent.
 * @param patch - Patch value or function to apply at the addressed position.
 * @param enclosing - The prec and token wrappers the walk has descended through.
 * @returns Reconstructed wrapper with the patched inner content.
 * @throws {ApplyPathSkip} If the index is out of range for a single-slot wrapper.
 */
```

#### body

```text
// Dispatched before reaching descendThroughSingleWrapper — should never arrive here.
```

### `packages/codegen/src/dsl/transform/transform-path.ts::descendThroughAlias`

```text
/**
 * Descend through an `alias(content, name)` wrapper, treating position 0
 * (or -1) as the aliased content. Symmetric to descendThroughSingleWrapper
 * — the alias is just a single-slot rule wrapper that re-labels its
 * content. On return the alias is rebuilt around the patched content with
 * its `named`/`value` metadata preserved.
 *
 * Unblocks path-addressed transforms on rules where the patch target sits
 * inside an alias wrapper — e.g. python's `dict_pattern`, where the
 * `_key_value_pattern` choice arm is wrapped in an alias after tree-sitter
 * inlines the hidden rule, and the inner heterogeneous choice can't be
 * reached without descending through it.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::reconstructAlias`

```text
/**
 * Rebuild an `alias(content, name)` rule around patched content while
 * preserving the alias's `named` / `value` metadata. Uses direct object
 * construction rather than a native-dsl call because tree-sitter's
 * `alias()` primitive takes `(content, target)` where `target` can be
 * either a string (named alias) or a rule reference (symbol), and
 * round-tripping through it would require reconstructing the original
 * target shape. Direct spread preserves exactly what we received.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::descendThroughNamedField`

`name:` addresses the field `name`. At a field of that name the path continues inside its content; at a field of another name it is an error, so a typo is never skipped over. Any other rule is searched for the fields of that name (`walkMatches`), without entering a field of another name or a referenced rule, and the path continues inside each one. A subtree with no such field is an `ApplyPathSkip`.

### `packages/codegen/src/dsl/transform/transform-path.ts::dispatchKindMatch`

A `(kind)` segment, matched from the root of the current rule (`walkKindMatch`). A match of zero references is an `ApplyPathSkip`: a kind-match that reaches nothing is a typo magnet, as a wildcard is.

### `packages/codegen/src/dsl/transform/transform-path.ts::applyKindMatchToSymbol`

The `(kind)` segment at one symbol. A symbol that names a whole copy counts as its source (`reachedRule`), so a second path through the same context finds the reference the first left. A part copy is a hidden rule of its own, not a node of its source's kind.
- A symbol of another kind may be a hidden rule the path enters implicitly (`enteredHiddenRule`).
- A reference already in a field is skipped (see `walkKindMatch`).
- The last segment, without `as`, patches the reference itself.
- With more segments, or with `as`, the path enters the rule: the rest applies inside the context's copy of it (`enteredCopy`), and the reference becomes the copy's, shown as `as` when the segment names one.

### `packages/codegen/src/dsl/transform/transform-path.ts::ReachedRule`

What a path finds at a reference: the kind a `(kind)` segment matches it as, and the copy request that enters it (`wire/wire.ts::WireCopyRequest`).

### `packages/codegen/src/dsl/transform/transform-path.ts::reachedRule`

The `ReachedRule` of a referenced name. A name that is no copy is its own kind, and entering it asks for the context's copy of it. A copy (`wire/wire.ts::wireCopyOf`) is entered as itself (`from`): a whole copy matches as its source's kind, and a part copy as its own name.

### `packages/codegen/src/dsl/transform/transform-path.ts::enteredCopy`

Applies `edit` to the copy a request names (`wire/wire.ts::wireCopy`) and returns the reference to it. A reference that entered a rule becomes the new copy's (`primitives/copy.ts::copyReference`), shown as `shown` when the segment names one. A reference that entered a copy keeps its form (`primitives/copy.ts::reachedCopyReference`), so re-entering a copy never wraps its reference twice. A reference that was its choice's default arm stays the default: the copy's reference keeps `default`, so a context's copy of a variant-bearing choice keeps the default its source declared (python's class suite, a copy of `_suite`, defaults to its class block). Its `variant` label is the copy's own. When the copy is refused, the reference is left alone.

### `packages/codegen/src/dsl/transform/transform-path.ts::enteredHiddenRule`

A hidden rule between the visible kinds of a path, entered implicitly so a path reads in tree terms. The body the request names (`wire/wire.ts::wireCopyBody`) is walked for the segment as its own rule: unfielded, with no enclosing wrappers, and inside the copy (`wire/wire.ts::wireEnteringRule`, which also enters a rule that reaches itself only once). That body is the copy's when the reference is one or the context already has one, otherwise the rule's own. Only a walk that matches makes the copy, so a hidden rule that never reaches the kind stays shared. An enrich group lift reached here is entered like any other hidden rule. A hidden copy the entry has already edited is not walked again: the reference is re-pointed at it (`wire/wire.ts::wireCopyEdited`). A second reach therefore neither applies the edit twice nor misses and leaves the reference on the shared rule.

### `packages/codegen/src/dsl/transform/transform-path.ts::applyKindMatchToCopyReference`

The `(kind)` segment at an `ALIAS` that shows a copy. A kind-match does not see through aliases, but a copy's reference is its source's site. It matches when the copy is a whole copy of the kind (`reachedRule`). The last segment without `as` patches the whole reference; more segments, or `as`, apply inside the copy and return its reference (`enteredCopy`). Any other node is no leaf (`undefined`).

### `packages/codegen/src/dsl/transform/transform-path.ts::KindSegment`

The `(kind)` segment of a path.

### `packages/codegen/src/dsl/transform/transform-path.ts::PathPatch`

What a path applies at the member it reaches: a rule, or a function of the member and its enclosing wrappers.

### `packages/codegen/src/dsl/transform/transform-path.ts::WalkResult`

A walked subtree and whether anything in it matched.

### `packages/codegen/src/dsl/transform/transform-path.ts::WalkLeaf`

A walk's match test at one node: a result for a node it decides, or `undefined` to keep descending.

### `packages/codegen/src/dsl/transform/transform-path.ts::walkMatches`

Walks a subtree to the nodes its leaf decides, and rebuilds only the parts that matched. Prec wrappers are seen through and stacked as enclosing wrappers. Containers and other wrappers are descended. A field marks its content as fielded, unless enrich synthesized it (`fieldSource: 'enriched'`): whether a path reaches a reference doesn't depend on how enrich wraps a list. Strings, patterns and blanks are leaves no walk descends.

A group-lift symbol goes through `walkGroupLift`, and so does an alias that shows a context's copy of a lift, which the walk reads as the lift it copies. Each lift is walked once per walk: the `lifts` map memoizes its result, the reference it leaves included, and marks it in progress before the walk, so a cycle through a lift is not walked again and a second reference to it takes the first's result. Its edit is kept only when the walk matched. Outside a copy the edit is the lift's own body. Inside a copy the walk edits the context's copy of the lift instead, named as every copy is and shown as the lift, and the reference becomes the copy's: the shared lift and its other holders stay as they were, and a later entry through the same lift edits that copy.

### `packages/codegen/src/dsl/transform/transform-path.ts::isWalkableNode`

```text
/**
 * Guard that rejects null, undefined, and non-object values before descent in
 * walkKindMatch.
 *
 * @remarks
 * Leaf nodes like `BLANK` come through the tree-sitter CLI runtime without a
 * `content` field, and some deeply nested positions hand back `undefined` /
 * primitives. Either way, kind-match has nothing to descend into — treat as a
 * leaf.
 *
 * @param rule - The value to test.
 * @returns `true` if `rule` is a non-null object with a string `type` property.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::reconstructContainer`

```text
/**
 * Reconstruct a container rule (seq or choice) by calling the
 * runtime's native dsl function with the new members. Delegating to
 * native ensures the result has the correct rule-type case and
 * inherits any normalization the runtime applies.
 *
 * A patch rebuilds the same rule, so the container keeps its own
 * properties through `carryOverProperties`, as a rebuilt wrapper does:
 * the automatic `variantOf` label on a choice arm and the container's
 * `metadata` survive a patch on one of its members.
 */
```

`hoisted` is carried like every other property: a patch never decides
whether a group seats on its parent.

### `packages/codegen/src/dsl/transform/transform-path.ts::reconstructWrapper`

```text
/**
 * Reconstruct a single-content wrapper rule (optional/repeat/repeat1/field)
 * via the runtime's native dsl, then restore every property the original
 * carried that the constructor's parameters cannot express.
 *
 * The rebuild must go through the native constructor rather than a spread
 * because the constructor is load-bearing: the evaluate-side `optional()` /
 * `repeat()` stamp `optional` / `repeated` on the refs beneath the content,
 * and `field()` stamps `fieldName`. A spread would produce the right shape
 * with none of those side effects. But the constructors take only
 * (content) or (name, content), so anything else the wrapper carried —
 * `metadata` above all, and a delimited repeat's
 * `separator`/`leading`/`trailing` — is absent from the result and has to
 * be carried over afterwards. See `carryOverProperties`.
 *
 * A field rebuilt around content that is itself a field yields to the inner
 * one. Tree-sitter keeps only the innermost field name, so the outer field
 * would be dead in the parser while semmetree's model would still read its
 * name — the nested-field collision an override's `field(name)` lands in
 * when the path descends through a field enrich minted over the same span
 * (`_: field('modifier')` on `field('elements', repeat1(...))`). The inner
 * field is the one the override authored; it is the slot.
 *
 * Throws on an unknown wrapper type — safer than emitting a hand-rolled
 * shape that may be wrong-case in the tree-sitter runtime.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::carryOverProperties`

```text
/**
 * Copy onto a freshly reconstructed wrapper every own property the original
 * carried that the reconstruction does not already have.
 *
 * One rule for all wrapper types: whatever the native constructor could not
 * take as a parameter survives the rebuild. `metadata` is the property that
 * matters most — a field's `metadata.fieldSource` is what distinguishes an
 * authored field from an enriched one, and a path patch descending through
 * that field must not erase it. A delimited repeat's
 * `separator`/`leading`/`trailing` ride the same rule rather than a
 * per-type special case.
 *
 * Two guards keep the copy from inventing facts:
 *   - A reconstruction whose type differs from the original's is a
 *     normalization, not a rebuild (tree-sitter's `optional()` yields a
 *     CHOICE, and a collapsing constructor can hand back an inner node);
 *     its properties belong to whatever it actually is, so copy nothing.
 *   - An own key whose value is `undefined` is not copied, so the
 *     reconstruction never gains a key the original only nominally had.
 *
 * Properties the constructor DOES set are left alone, so the rebuild's
 * `content` (and a field's `name`) always win over the original's.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::wrapInPrecStack`

```text
/**
 * Wrap `content` in the prec wrappers the path descent crossed. The stack
 * also holds the token wrappers crossed, which are not reapplied; the prec
 * wrappers are reapplied inner-first so the outer-most prec is the outermost
 * in the result.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::applyToIndexedMember`

```text
/**
 * Apply a patch to a single member of a container rule at a resolved index.
 *
 * @remarks
 * Negative indices count from the end: `-1` is the last member, `-2` the
 * second-to-last. Handy for trailing structural tokens (e.g. a unit struct's
 * `;`) whose position depends on optional earlier members.
 *
 * @param rule - The container rule (for error messages and reconstruction).
 * @param members - Mutable copy of the container's members.
 * @param indexValue - The raw index value (may be negative).
 * @param rest - Remaining path segments after this step.
 * @param patch - Patch value or function.
 * @param enclosing - The prec and token wrappers the walk has descended through.
 * @returns Reconstructed container with the patched member.
 * @throws {ApplyPathSkip} If the resolved index is out of bounds.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::applyWildcardToMembers`

```text
/**
 * Apply a patch to every member of a container rule that can accept the
 * remaining path, skipping members that throw ApplyPathSkip.
 *
 * @remarks
 * Members that can't descend throw `ApplyPathSkip`, which is caught and skipped;
 * every other exception (TypeError, missing-global error, bug in reconstruction,
 * throw from user-supplied patch function) propagates so real bugs are never
 * masked. Zero matches is itself an error — a wildcard that reaches nothing is a
 * typo magnet.
 *
 * @param rule - The container rule (for error messages and reconstruction).
 * @param members - Mutable copy of the container's members.
 * @param rest - Remaining path segments after the wildcard step.
 * @param patch - Patch value or function.
 * @param enclosing - The prec and token wrappers the walk has descended through.
 * @returns Reconstructed container with all matching members patched.
 * @throws {ApplyPathSkip} If the container is empty or no member accepted the patch.
 */
```

Each member applies atomically (`wire/wire.ts::wireAtomic`), so a member that skips leaves behind nothing its walk recorded: no copy, binding effect or lift claim.

### `packages/codegen/src/dsl/transform/transform.ts::symbolRef`

A reference to the rule `name`, built through the runtime-injected `sym`
constructor so both runtimes stamp it the same way.

### `packages/codegen/src/dsl/transform/transform.ts::ruleRef`

The reference a minted rule's call site uses: a plain symbol when the rule
name is also the node name (variants and enrich lifts mint visible rules
directly), otherwise `alias($.<ruleName>, $.<nodeName>)` — the form an
`alias()` placeholder still produces, since it keeps a hidden `_<name>`
rule behind its visible face.

### `packages/codegen/src/dsl/transform/transform.ts::registerIfPureVariantChoice`

After a parent's variant patches resolve, register the parent for
flattening when its rule (below any prec wrappers) is a choice of at least
two arms and every arm is one of its own minted variant rules
(`isMintedVariantArm`). Extras never register. Registration is a
candidacy; the supertypes callback decides.

### `packages/codegen/src/dsl/transform/transform.ts::isMintedVariantArm`

An arm qualifies when, below prec wrappers, it is a symbol carrying the
`variantOf` annotation for this parent AND wire deposited a rule under that
name (or the grammar authored one standing in for the variant's body). The
annotation alone is not enough: an unmaterializable variant arm keeps the
original shared symbol (`implements_clause`, `crate`) with the annotation,
and flattening over a shared kind would make an unrelated node a subtype.
A hidden rule is no variant either, also where the grammar reauthors it (rust's
`_expression_ending_with_block`): it stands for several kinds, and a parent
flattened over it would lose the node it makes around them.
The minted names of the current patch set are not enough either: a parent
patched by several sets (rust's `range_pattern`) mints its variants across
calls.
### `packages/codegen/src/dsl/transform/transform.ts::transform`

```text
/**
 * @typeparam Base - The base tree-sitter grammar's type (typically
 *   `typeof base` from `tree-sitter-<lang>/grammar.js`). Reserved for
 *   future grammar-aware path validation; currently a phantom parameter
 *   that lets call sites write `transform<typeof base>(original, ...)`
 *   so the generic surface is uniform with `wire<Base>` /
 *   `EditsConfig<Base>`.
 */
```


### `packages/codegen/src/dsl/transform/transform.ts::replace`

`replace(previous, path, rule)`: the inline spelling of a replacing entry, `edit(previous, { [path]: rule })`. `rule` is a rule or a replacing function (`ReplacingFn`), so it records the patch site and effects the entry records. On a copy's reference it replaces in the copy's body (`edit`).

### `packages/codegen/src/dsl/transform/transform.ts::edit`

`edit(previous, ...sets)`: `transform` for an authoring call. On a reference `copy()` returned, the sets apply to the copy's body and the same reference comes back (`primitives/copy.ts::editedCopy`); any other rule is transformed. Wire's own lowering calls `transform`, so a rule callback that returns a copy's reference still gets its kind's `edits:` applied to its own rule.

### `packages/codegen/src/dsl/transform/transform.ts::withDirectVariants`

Lowers a rule callback's direct `variant(name, rule)` arms to entries: each labelled arm's path (indexes through members, through precedence wrappers as the path model does, and `name:` through a field) keys its placeholder, the labels are stripped, and the entries apply through `transform` as the last set, after any `sets` passed in. The `sets` are a kind's `edits:` entries and apply under `wire/wire.ts::wireApplyingEntries`; the labels' set does not. The arms therefore mint, annotate and record patch sites as the matching `edits:` entries do, and an entry that edits inside a labelled arm lands in its mint, as it does when the label is an entry of the same set (variant entries apply after the set's other entries). The labels must be collected before the sets run, because each set copies the rule and a copy drops them. With no labelled arm and no sets, the rule is returned as it is.

### `packages/codegen/src/dsl/transform/transform.ts::stripDirectVariants`

The walk behind `withDirectVariants`: it collects each labelled arm with its path and returns the rule without the labels. An arm under a wrapper no path addresses (a repeat, an optional, a token, an alias) throws: such an arm is written as an `edits:` entry.

Each labelled arm's copy is noted as an inline write (`wire/wire.ts::wireNoteInlineWrite`), and so is the copy of a node that was one, so the same-site check (`refuseSameSite`) sees the arm the label wrote.

### `packages/codegen/src/dsl/transform/transform.ts::resolveAt`

Resolves an entry at the member a path reached: first the same-site check (`refuseSameSite`), then `resolvePatch`. Inside a copy, a replacement keeps the label of the arm it replaced (`automatic-variants.ts::carriedLabel`), because a copy keeps its members' `variantOf` stamps. The result is noted as an inline write when a rule callback, not an `edits:` set, applied it. Every route that rewrites one member goes through it: path entries, variant entries and flat positional entries.

### `packages/codegen/src/dsl/transform/transform.ts::replacesMember`

Whether an entry replaces its member outright: a replacing function or a rule. A placeholder edits the member in place, so the member keeps its label itself.

### `packages/codegen/src/dsl/transform/transform.ts::refuseSameSite`

While a kind's `edits:` sets apply, an entry that resolves onto a member the kind's rule callback wrote inline (`wire/wire.ts::wireIsInlineWrite`) is refused (`edit-site-conflict`), naming the entry's key. Sites compare by the member, so `'1'` and `'-1'` on a two-member seq conflict. An entry that edits inside such a member does not. The hoist of sibling variants applies it to each arm it takes.

### `packages/codegen/src/dsl/transform/transform.ts::requiresPathMode`

```text
/**
 * Determine whether a patch-set must be processed in path mode rather
 * than flat-positional mode.
 *
 * @remarks
 * Path mode triggers whenever a key is not a pure non-negative integer.
 * Originally the predicate only checked for `/` or `*`; extending it to
 * the full "not-a-non-neg-integer" gate routes negative indices (`-1`)
 * and kind-name segments (`_expression`) through parsePath + applyPath
 * (they parsed as invalid in flat mode previously). Flat mode stays
 * reserved for simple positional patching of seq members with plain
 * `N: patch` entries.
 *
 * @param patches - The patch-set whose keys are inspected.
 * @returns `true` if any key is not a pure non-negative integer string.
 */
```

### `packages/codegen/src/dsl/transform/transform.ts::partitionPatchesByVariant`

```text
/**
 * Separate a patch-set into variant patches and all other patches so
 * they can be applied in the correct two-phase order.
 *
 * @remarks
 * Variant patches must be applied after all other patches have baked
 * their field placements into the structure. Sequential per-patch
 * application can't handle hoisting because hoisting the first patch
 * restructures the rule so the second patch's path no longer resolves.
 *
 * @param patches - The full patch-set to partition.
 * @returns Two arrays: `variantEntries` for variant() patches and
 *   `otherEntries` for everything else.
 */
```

### `packages/codegen/src/dsl/transform/transform.ts::applyPathPatches`

Applies a path-keyed patch set. A `narrow` entry is queued, with its path, for the layer's whole-grammar phase (`wire/wire.ts::wireQueueNarrow`). A `refine`, `lead` or `rename` entry anywhere but `.` is refused (`refuseOffDotEntry`); at `.` a `lead` or a `rename` is queued (`wireQueueLead`, `wireQueueRename`). None of these walks its path here. Every other non-variant entry, a `refine` at `.` among them, applies at its path, each as its own active patch site (`wireWithPatchSites`) and through `appliedAtSite`, so an entry whose path matches nothing is its own `edit-site-missing` and the rest of the set still applies. An `arm.default` entry checks that its parent is a choice and clears the sibling defaults it displaced as part of its own site. The `variant()` entries then apply together (`applyVariantPatches`).

### `packages/codegen/src/dsl/transform/transform.ts::applyVariantPatches`

Apply a patch set's `variant()` entries. Arms of one choice that the entries give the same name are first made one arm, a choice of those arms in their order, at the first one's place (`gatheredVariantArms`): a name is one kind, so java's `update_expression` names its `x++` and `x--` arms `postfix` and gets one `update_expression_postfix` whose operator is an enum slot, rather than a second mint overwriting the first. The other entries on that choice, and any key inside an arm that moved, are re-addressed to the arms' new places; the merged entry is the default when any of its arms was. Then try the whole-arm hoist
(`tryHoistSiblingVariants`) first, resolve every entry it did not consume per
arm, give an unnamed arm's inner variants that arm's sequence
(`hoistWithinArms`), then register the parent for flattening when it ended as a pure choice of
its own variants. An absent variant only exists in the hoisted form, so when
the set declares one (`variant(name, { absent: true })`) and the hoist does
not happen, this throws rather than drop the declaration; `SMTREE_DEBUG=1`
prints why the hoist bailed. The hoist runs with every variant entry as the active patch sites, since it
applies them together; each remaining entry runs as its own site, through `appliedAtSite`. After the
parent is registered, the sibling defaults of every `default: true` entry are cleared, in the set's
order, except for an entry whose path matched nothing.

Before anything applies, `admittedVariantEntries` refuses an entry with a blank name and no `default: true`, and an entry whose minted name an earlier key already took, unless the name is not blank and the keys are different arms of one choice (`edit-entry-invalid`). `everyArmEntries` then expands the `EVERY_ARM_KEY` entry into one entry for each arm no other key names, so those arms take the same gathering as arms named alike: they become one rule at the first such arm's place, and each keeps its own precedence. The parent registers for flattening after it, so a choice whose arms all end as variants is a supertype. The rule must be a choice with no precedence wrapper of its own, and some arm must be unnamed, or the entry is refused.

#### body

```text
// Sort deepest-first so variants at greater path depth run before
// shallower ones. Without this, a shallower variant that aliases
// an ancestor position would block later descents through it
// (ALIAS wrappers only allow index 0/-1). Also unblocks the common
// case where mixed numeric + path keys coexist in one polymorph:
// JS object iteration places pure-numeric keys first in numeric
// order regardless of insertion order, so relying on author-
// specified ordering isn't portable.
```

### `packages/codegen/src/dsl/transform/transform.ts::planSiblingVariantHoist`

The analysis half of the whole-arm hoist: peels precedence, requires a top-level seq with every arm `variant()` at one choice position addressed the same way, and pairs each arm no `variant()` names with the enrich lift that already carries it (`enrichLiftArmOf`). Enrich mints; `variant()` labels. An unnamed arm enrich did not lift has no name to take, so the plan bails and the parent keeps its per-arm form: minting a name here would be too late for tree-sitter's rule map.

A choice under `optional()` (arm paths `N/0/M`) has one more arm, the absent case, which takes the variant declared with `{ absent: true }` at path `N` or else `ABSENT_VARIANT_NAME`; its body is the scaffolding alone. At most one absent variant may be declared, and only on an optional. With `spliceSequences`, an arm that is a sequence places its members directly in the body rather than as one nested sequence, so an operator choice in the arm stays a slot of the variant. Returns the plan `tryHoistSiblingVariants` builds from, or `null` with the reason handed to `onBail`. An arm that is an empty `choice()` places nothing, as a blank does, and an optional read through drops its empty choices (`rule-patterns.ts::droppedEmptyChoices`): the plan lists their identities (`annotations.ts::emptyChoicesWithin`) under the arm whose variant takes their place (`armErased`): an empty arm under itself, and the empty choices an optional drops under the absent arm, or in `erased` when the choice has none. `erased` holds the records of the member at the hoisted position and of the choice inside it, or, through an optional, of the optional's content, which the hoist consumes: an earlier rewrite, the shared-optional factoring of that member most often, recorded them there (`annotations.ts::emptyChoicesAt`). Annotations on the scaffolding are copied into each variant body with it, as the scaffolding itself is.

### `packages/codegen/src/dsl/transform/transform.ts::hoistChoiceOf`

The arms at a hoist position, indexed as the path indexes them. For
`N/M` paths: a choice as is, its members at their own indexes and its one
blank member, if any, the absent arm (a choice with more than one blank does
not hoist); or an `OPTIONAL` as `[content, BLANK]`, as tree-sitter writes it.
For `N/K/M` paths, where member `K` is the optional's content
(`optionalContentAt`): that content's arms plus a trailing `BLANK`, the absent
arm. The absent arm's index is returned so the plan can name it. The blank never reaches a hoisted body: a blank member of a sequence
contributes nothing, so its variant is the scaffolding alone. A plan whose
blank (or empty-matching) arm would leave a variant matching the empty string
bails, since tree-sitter rejects such a rule; so does one whose arm would
hoist to a transparent unit production (no anonymous token, at most one named
child), by the same `variantBranchIsUnmaterializable` rule the per-arm form
applies.

### `packages/codegen/src/dsl/transform/transform.ts::tryHoistSiblingVariants`

```text
/**
 * Apply "hoisted variant" restructuring to every set of sibling variant()
 * patches on one choice: the surrounding rule scaffolding (the seq
 * members around the choice, e.g. `[` and `]` literals, prefix and suffix
 * fields) moves INTO each alias body, so a variant is the whole arm and
 * the parent is a pure choice of its variants. An arm no variant() names
 * stays under the name enrich's lift already gave it (`_<parent>_armN`),
 * and its lift body takes the scaffolding in place; a named arm that is an
 * enrich lift is renamed to its variant. A choice with an unnamed arm
 * enrich did not lift is not hoisted. That is what lets a
 * variant parent stand as a supertype, guarantees a non-empty body where
 * an alternative matches empty (tree-sitter rejects a named syntactic rule
 * that can match empty), and disambiguates from sibling rules with
 * similar inner shapes.
 *
 * Only handles the common case: top-level seq containing a choice whose
 * alternatives are the variant targets. Paths must all be `N/M` (or
 * `N/0/M` through an optional) with the same `N` (the choice's position
 * in the seq). For more complex
 * nestings, the caller falls back to per-patch variant extraction.
 */
```

The hoisted rule carries the plan's `erased` entries as its `emptyChoices` annotation (`annotations.ts::withEmptyChoices`): it is the node built in place of the rule it was given, so the empty-choice diagnostic is reported there, and each named arm's variant reference carries its own arm's (`SiblingVariantHoistPlan::armErased`). The rule is rebuilt from the hoisted choice, whose own record the plan already holds, so the copy the rebuild spread is cleared first (`annotations.ts::clearedEmptyChoices`).

```text
// variants at mixed or nested choice positions fall through to per-patch extraction — not an error, just not a hoist candidate
```

### `packages/codegen/src/dsl/transform/transform.ts::peelPrecWrappersFromRule`

```text
/**
 * Peel prec wrappers from a rule root and set up the debug/bail context for
 * hoist analysis.
 *
 * @remarks
 * Grammars commonly wrap a polymorph in `prec.left(N, seq(...))` /
 * `prec.right(N, ...)` / `prec(tag, ...)` to resolve intra-rule ambiguities.
 * The same prec is reapplied to each hoisted variant's body so the extracted
 * rules inherit the parent's conflict-resolution context; otherwise
 * tree-sitter's LR table sees unresolvable ambiguities at the
 * extracted-variant sites. When SMTREE_DEBUG is set, the bail helper logs
 * which guard failed so authors can diagnose why a hoist didn't take effect —
 * "rule looks right but only one form was split" is otherwise impossible to
 * diagnose without stepping into transform.ts.
 *
 * @param rule - The rule to peel prec wrappers from.
 * @returns `bail` helper that logs + returns null, accumulated `precStack`, and
 *   the unwrapped `core` rule.
 */
```

### `packages/codegen/src/dsl/transform/transform.ts::parseVariantPathsForHoist`

Parse arm `variant()` entries into hoist paths. Every segment must be a plain
index; `N/M` names arm `M` of the choice at seq position `N`, and `N/0/M` names
arm `M` of the choice inside the optional at `N` (the `0` is the optional's
single content slot). Anything else bails, and the caller resolves the entries
per arm.

### `packages/codegen/src/dsl/transform/transform.ts::HoistVariantPath`

One hoist target: the entry's key and placeholder, the choice's seq position,
the arm index, and whether the choice was reached through an optional.

### `packages/codegen/src/dsl/transform/transform.ts::buildHoistedVariants`

```text
/**
 * Build hoisted variant rules and register all required metadata.
 *
 * @remarks
 * Hoisted variants inherit their parent seq's scaffolding, so they
 * share a token prefix (e.g. `[` + attribute_item repeat) that defeats
 * tree-sitter's LR(1) lookahead. A conflict group is declared across all
 * variant names so the parser-generator emits a GLR state that forks on
 * the prefix and picks the completing interpretation at parse time. Each
 * variant is also declared as a self-conflict — when the variant shares
 * an internal repeat helper with sibling grammar rules (tree-sitter
 * dedups identical repeat shapes across rules, producing a single
 * `*_repeat1`), multiple reduction paths through the same shared helper
 * still produce an unresolved state without the self-entry.
 *
 * @param core - The unwrapped seq rule (after prec peeling).
 * @param seqMembers - Current members of the seq.
 * @param choiceMembers - Members of the targeted choice node.
 * @param resolvedPos - Resolved index of the choice inside the seq.
 * @param choice - The choice rule being replaced.
 * @param parsed - Pre-parsed variant path records.
 * @param parentKind - The kind name of the enclosing rule.
 * @param precStack - Accumulated prec wrappers to reapply around each
 *   variant body.
 * @returns The collapsed choice rule replacing the old seq member, plus
 *   the set of path keys consumed by hoisting.
 */
```

#### body

```text
// Hidden rule name (underscore-prefixed) — MUST match wire's
// `placeholderHiddenName` naming (`_<parent>_<suffix>`)
// so the deferred-content fn can read this deposit. Previously
// this code deposited under the VISIBLE name (`parent_suffix`)
// which wire's placeholder never looked up, leaving the hidden
// rule BLANK → tree-sitter "Undefined symbol" on compile.
// Nested-variant naming: when `parentKind` is already a hidden
// rule (e.g. `_visibility_modifier_public`, produced as an arm of
// an outer polymorph), strip its leading underscore before
// building the variant's visible kind name. Without stripping,
// the inner visible name inherits the leading `_` and
// tree-sitter treats the alias target as hidden, collapsing
// the variant's contribution.
```

#### body

```text
// Emit `alias($._hidden, $.visible)` so tree-sitter matches the
// hidden rule but surfaces the visible kind name in parse trees.
// Mirrors `registerAliasedVariant`'s output shape used by the
// non-hoisted variant placeholder path.
```

#### body

```text
// An arm enrich already lifted contributes its lift BODY to the hoisted
// seq, not the alias (enrichLiftArmOf); copying the alias verbatim left
// the `_arm<N>` kind alive inside the variant (array_expression_repeat
// wrapping array_expression_arm).
```

#### body

```text
// Conflicts MUST reference declared rules (tree-sitter rejects
// symbol references to alias targets in the conflicts array with
// "Undefined symbol"). Use the hidden rule names — those ARE
// declared via wire's placeholder injection.
```

Each hoisted body is stamped `annotations.hoisted` BEFORE
`wrapVariantBodyInParentPrec`: evaluate unwraps `prec` and a stamp on the
wrapper is dropped, so the stamp must sit on the seq itself.


### `packages/codegen/src/dsl/transform/transform.ts::countBodyAnchors`

```text
/**
 * Count a rule body's own parse anchors — anonymous tokens (STRING /
 * PATTERN / TOKEN) and named-symbol children — WITHOUT descending into
 * referenced symbols (a referenced rule's tokens live in that rule, not
 * here). seq/choice sum their members; single-content wrappers
 * (field/optional/repeat/prec/alias) descend into `content`.
 */
```

A reference to a hidden terminal (`isHiddenTerminal`) counts as a token, not a named child: it has no node of its own, so a variant over it alone is a token-bearing kind the parser materializes (rust `block_comment_regular` over the `_block_comment_content` external).

### `packages/codegen/src/dsl/transform/transform.ts::isHiddenTerminal`

Whether a referenced name is a terminal the parser hides (`SymbolSource.isTerminal` and `isHidden` from `wireSymbols`). It is the same predicate pair link's `spliceTextLeaves` uses to splice such a terminal into an all-text parent.

### `packages/codegen/src/dsl/transform/transform.ts::assertElementSlotName`

Throws when a `field()` patch lands on a repeat whose elements are an element supertype minted for a different slot name. It reads the patched member through every wrapper short of an alias or a token, and through an optional in either form (`optionalContentOf`), to the symbol it holds. Enrich takes the slot name from the authored site, so the two can only differ when the patch addresses the repeat by a path enrich does not read as a site; that is an error and not a rename.

### `packages/codegen/src/dsl/transform/transform.ts::enrichLiftArmOf`

```text
/**
 * The enrich-minted lift behind a choice arm, when the arm is one.
 *
 * @remarks
 * enrich hoists a multi-slot choice arm into its own rule and replaces
 * the arm with a reference to it (`$.<parent>_arm<N>`, or an alias over a
 * hidden lift) before any patch runs, so a variant() or alias() aimed at
 * that arm sees the reference, not the arm's body. Every lowering that
 * names an arm — the variant placeholder and alias placeholder in
 * resolvePatch, the sibling hoist in buildHoistedVariants — recognises the
 * lift through this one helper BEFORE looking at the arm's type, so the
 * patch's name REPLACES the minted `arm<N>` identity instead of wrapping
 * it in a second rule. Returns null for anything that is not a symbol (or
 * an alias over a symbol) naming an enrich lift with a registered body.
 */
```

The lift is located through `groupLiftOf`. Inside a copy, the result's `copy` is set and its body is the copy's.

A lowering that takes such an arm over leaves the lift itself alone, because the source shares it:

- `hoistWithinArms` does not blank it;
- `buildHoistedVariants` and `renameEnrichLift` do not rename it;
- `buildHoistedVariants` gives an arm that no `variant()` names its hoisted body through `editGroupLift`, which writes the copy's own lift.

Each lowering still registers the rule it mints from the copy's body.

### `packages/codegen/src/dsl/transform/transform.ts::renameEnrichLift`

```text
/**
 * Re-home an enrich lift under a patch-chosen name.
 *
 * @remarks
 * The lift's body is deposited under `ruleName`, unless the grammar already
 * has a rule of that name with an equal body, which is shared; one with
 * another body is refused (wireRegisterMintedRule). The name is recorded
 * on the lift (wireRenameLift), so every other reference follows.
 * A variant passes the same name for rule and node and gets a plain
 * symbol back; an alias() placeholder passes a hidden rule name and gets
 * an alias — re-faced in place when the arm already was one, built fresh
 * when the arm was a bare lift symbol. The orphaned `arm<N>` rule is
 * pruned with every other unreferenced rule.
 */
```

A lift deposited under the patch-chosen name is stamped `annotations.hoisted`
on the way in, unless enrich listed the lift as a supertype (`wireIsBaseSupertype`):
a nested token-form parent is a supertype, and stays one. `resolveLiftNames` renames
its arms' `variantOf` owners with every other reference to the lift, so no label names
the lift once the lift is pruned. The deposit always goes through `wireRegisterMintedRule`, which decides it: an alias onto a rule the base already has is refused (`alias-target-invalid`) even when this layer re-authors that rule; a mint onto a rule that `rules:` authors or the base has is refused when the bodies differ, and one onto a copy the layer holds always (`rule-name-taken`); and a second mint of the same `ruleName` from a different body is refused (`edit-site-conflict`).

Inside a copy (`GroupLift.copy`) the name is not recorded on the lift. The source shares the lift, so recording the name would make the source's reference follow it. The rule is still registered under `ruleName` from the copy's body, and the copy references it.


### `packages/codegen/src/dsl/transform/transform.ts::variantBranchIsUnmaterializable`

```text
/**
 * A variant branch is "un-materializable" when its body is a transparent
 * unit production: a single named-symbol child reached through fields /
 * prec wrappers, carrying NO anonymous token of its own. Tree-sitter
 * inlines such a hidden rule away and bubbles the inner field up to the
 * parent kind, so an `alias($._hidden, $.visible)` over it promises a CST
 * node that never appears. Emitting the
 * alias is a lie; leave the branch as its bare content instead.
 */
```

A field arm keeps its field: the variant annotation lands on the field itself, so the parser field survives in `grammar.json` and `node-types.json`. Only a non-field branch is reduced to its bare content (`deField` strips the `fieldName` semmetree propagated onto it).

### `packages/codegen/src/dsl/transform/transform.ts::deField`

```text
/**
 * Strip field association from a rule so its position reads as an unnamed
 * body slot. Removes a leading `field(name, X)` wrapper AND the
 * `fieldName` annotation semmetree propagates down through single-content
 * wrappers (prec/optional in either spelling/repeat) to the leaf — both must go or the slot
 * collector re-creates the named slot from the surviving `fieldName`.
 */
```

### `packages/codegen/src/dsl/transform/transform.ts::applyFlatPatchesThroughPrec`

```text
/**
 * Descend through a precedence wrapper during flat-positional patching,
 * preserving the precedence value on the way back out.
 *
 * @remarks
 * Reconstructing via native `prec` rather than spreading the original
 * wrapper is critical: tree-sitter's parser-generator resolves conflicts
 * using the precedence value that appears in the compiled grammar. If we
 * dropped or changed that value, the parser would resolve ambiguities
 * differently from the base grammar author's intent.
 *
 * @param original - The prec-wrapped rule to descend into.
 * @param patches - Flat-positional patches forwarded to the recursive call.
 * @returns Reconstructed prec wrapper with the inner content patched.
 */
```

### `packages/codegen/src/dsl/transform/transform.ts::applyFlatPatchesToSeq`

```text
/**
 * Apply flat-positional patches to a seq rule's members by raw index.
 *
 * @remarks
 * Accepts a `'SEQ'` rule from either runtime (both agree on the
 * discriminant) so the same transform call works in both. Reconstructed via
 * native dsl so the result has the runtime-correct rule shape.
 *
 * Non-pure-numeric keys are rejected up front — `Number('foo')` is NaN
 * and `Number('-0')` is 0. Typos like `'1a'` or `',0'` would otherwise
 * silently no-op. Matches parsePath's strict `/^\d+$/` gate so flat and
 * path modes agree on validity.
 *
 * Out-of-bounds indices throw to match path mode's behavior at
 * applyToMembers. Silently skipping was a footgun where a typo looked
 * like a no-op in semmetree runtime.
 *
 * @param original - The seq rule to patch.
 * @param patches - Map of non-negative integer key strings to replacement rules.
 * @returns A new seq rule with the patched members.
 * @throws {Error} If a key is not a non-negative integer or an index is out of bounds.
 */
```

#### body

```text
// Skippable (not a hard Error): when this seq is one arm of an
// enclosing choice's flat-patch fan-out, an out-of-bounds index
// here just means THIS arm doesn't have that position — the
// choice-level recursion above catches ApplyPathSkip and leaves
// the arm unchanged. If this seq is the top-level patch target
// (no enclosing choice fan-out), the skip reaches applyPatchSet,
// which reports the set as edit-site-missing.
```

### `packages/codegen/src/dsl/transform/transform.ts::wrapVariantBodyInParentPrec`

```text
/**
 * Wrap a hoisted variant's body in the parent rule's accumulated prec
 * context, preserving the conflict-resolution intent the grammar author
 * declared on the parent rule.
 *
 * @remarks
 * `wrapInPrec` reapplies the prec stack inner-first so the outermost
 * prec wrapper remains outermost in the result — matching path-descent's
 * reassembly order in `applyPath`. Without this wrapping, tree-sitter's
 * conflict resolver would see the extracted variant without any precedence
 * or associativity annotation, and could resolve ambiguities differently
 * from the base grammar.
 *
 * @param hoistedSeq - The reconstructed seq for a single variant arm.
 * @param precStack - Prec wrappers collected during `peelPrecWrappersFromRule`.
 * @returns The variant body with the full prec stack reapplied.
 */
```

### `packages/codegen/src/dsl/transform/transform.ts::findEnrichShapedFieldThroughTransparentWrappers`

Descends through field-transparent wrappers — an optional in either
representation (`optionalContentOf`) or a precedence wrapper — to the first
enrich-shaped field inside (see `isEnrichShapedFieldWrapper`). Returns the
found field and a function that rebuilds the wrapper chain around a new inner
value, each optional in the representation it already had
(`withOptionalContent`). Does not descend into a sequence, a general choice, a
repeat or a field. Only `resolveFieldPlaceholder`'s nested enrich-shaped-field
case uses it.

### `packages/codegen/src/dsl/transform/transform.ts::resolveRulePlaceholder`

Leaves a reference to the rule `rule(name, body)` names at the path. The
body is not built here: the installed rule builds it from its own `$`
(`declaredRuleFn`), so it is written as authored and, unlike `variant()`, is
not wrapped in the precedence of the path it replaces; the reference left at
the path sits under the parent's precedence like any other reference. Every
path that declares the name must carry an equal body: each site's body is
built from the name-neutral `$` and compared as `canonicalRuleText`
(`wireDeclareRuleBody`), and a different body fails naming both sites
(`<kind>/<key>`).

### `packages/codegen/src/dsl/transform/transform.ts::resolveAliasPlaceholder`

```text
/**
 * Resolve an alias() placeholder by registering a hidden rule with the
 * original content and returning an alias reference.
 *
 * @remarks
 * alias('variant_name'): registers a hidden rule with the original
 * content and returns `alias($._hidden, $.visible)`. The hidden rule is
 * picked up by evaluate.ts (semmetree) or the grammar wrapper (tree-sitter
 * CLI) after all callbacks run.
 *
 * @param patch - The AliasPlaceholder with the desired alias name.
 * @param originalMember - The rule currently at the target position.
 * @param enclosing - The wrappers the walk descended through; their prec wrappers wrap the hidden rule body.
 * @returns A new alias rule wrapping the hidden rule.
 */
```

#### body

```text
// An arm that already aliases a symbol keeps that symbol and takes the
// placeholder's name as its face, becoming named if it was not — an upsert,
// never a second alias around the first and never a deposit under the
// target's hidden name, which would redefine an existing rule as an alias
// of itself.
```

A site that enrich wrapped in an inferred field (`isEnrichShapedFieldWrapper`,
the predicate `field()` placeholders use to recognise enrich's own field) is
read as the author wrote it: the field is dropped and its content is the site.
An authored alias over `field('x', $._x)` therefore aliases `$._x` in place,
exactly as upstream's `alias($._x, $.x)` does, instead of minting `_x` over the
field (which would redefine `_x` as a reference to itself). Enrich's inferred
facts give way to an authored patch at that site, the same rule as automatic
arm labels.

An alias over inline content (a pattern, string or token, such as rust's
unnamed `alias(/[bc]?"/, '"')`) has no rule behind it, so promoting it in
place would leave the parser a named node the model has no kind for. Its
content is minted like any other `alias()` target instead: the terminal
becomes the hidden leaf rule `_<name>` (no `hoisted`, since it lexes as one
token) and the arm becomes `alias($._<name>, $.<name>)`.

A symbol member that is not an enrich lift, read through enrich's field as above, is aliased in place (`aliasInPlace`): no rule is minted and nothing is relabelled, so a choice arm keeps the variant label it has.

Every other branch's result — the lift rename, the inline mint, and the
already-named-symbol upsert — passes through `relabelledArm` against
`originalMember` before it is returned: when the arm being replaced carried
a `variantOf`, the new shape gets the same owner and a `variant` name
recomputed for its own display, so the resolved site keeps standing in for
the arm it replaced instead of losing its label.

### `packages/codegen/src/dsl/transform/transform.ts::aliasInPlace`

`alias(name)` at a symbol member: the member becomes `alias(member, $.name)`, keeping what it carries, and the alias is recorded (`recordAlias`).

### `packages/codegen/src/dsl/transform/transform.ts::recordAlias`

Records an alias `(from, to)` in every layer: the alias rewrites `(from)` segments in option paths. Above the first layer the alias is checked (`refuseAliasTarget`).

### `packages/codegen/src/dsl/transform/transform.ts::hoistedUnlessToken`

The annotation a minted body carries: `hoisted` (a group whose slots seat on
the parent) unless the body lexes as one token (`lexesAsOneToken`), in which
case the mint is a leaf subtype and carries none. It applies to `alias()` and
`variant()` mints alike: a literal arm or a token-bodied arm (rust `line_comment_content`) has nothing to seat.

### `packages/codegen/src/dsl/transform/transform.ts::registerAliasedVariant`

```text
/**
 * Register a minted rule's body under `ruleName` and return the
 * reference to it (`ruleRef`): a symbol when `ruleName` is `nodeName`
 * (variant()), an alias over the hidden rule otherwise (alias()). Shared
 * between the two placeholders because both need the same empty-match /
 * prec handling.
 *
 * Tree-sitter refuses to compile a named syntactic rule whose body
 * matches the empty string (it can't decide which copy-count to choose
 * while parsing). A raw variant extraction can easily produce such a
 * body — e.g. rust's `array_expression` list form is
 * `repeat(elem, sep=',')` which matches zero or more, including zero.
 *
 * When the content is empty-matchable AND we can factor out a non-empty
 * core, extract the core and wrap the call-site alias in `optional()`.
 * The language is preserved (`optional(repeat1(X))` = `repeat(X)`) and
 * the hidden rule is guaranteed non-empty so tree-sitter accepts it.
 */
```

Every body it mints, the single hidden symbol of a variant arm included, is registered through `wireRegisterMintedRule`, which refuses a mint that collides with a rule already there, one `rules:` authors included (`edit-site-conflict`, `rule-name-taken`, and for an alias `alias-target-invalid`).

The carved core carries the empty choices the carve erases (`factorOutEmptiness`) as its `emptyChoices` annotation (`annotations.ts::withEmptyChoices`), relative to the member it was carved from, so the empty-choice diagnostic names them under the minted rule though the final rules no longer hold them.

```text
// ---------------------------------------------------------------------------
// Aliased-variant synthesis — shared between variant() and alias()
// placeholders. Handles the mechanics of "extract an arbitrary sub-rule
// into a hidden named rule, return an alias node that points at it,
// wrap in prec where needed, and factor out empty-matching content
// tree-sitter won't accept as a syntactic rule."
// ---------------------------------------------------------------------------
```

#### body

```text
// An arm that is already a single symbol is aliased in place: the symbol
// is the storage identity and the alias value its visible face. Minting a
// hidden `_<parent>_<name>` copy would give the same body a second name that
// only one side of the pipeline knows about. Only an anonymous body (a seq,
// a choice, a string) needs a hidden rule to carry it.
```

The registered body is stamped `annotations.hoisted` inside `bodyWrapper`
(before any prec wrapper), so the variant arm declares itself a seat on its
parent; link collects the set from that stamp.

Every body a variant deposits is stamped `hoisted`, including the single hidden symbol a variant arm names directly (`suite_inline` over `_simple_statements`): the deposited rule is a hoisted variant however its body is spelled, and an unstamped one would keep a flat `ir` binding and escape sub-factory mounting.


### `packages/codegen/src/dsl/transform/transform.ts::factorOutEmptiness`

If `rule` matches the empty string but has a factorable non-empty core, returns `{ nonEmpty, erased }` (`extractNonEmpty`): the caller wraps the call site in `optional()` so the language stays the same, and annotates the core it mints with the erased empty choices (`registerAliasedVariant`). Returns null when the rule is non-empty already or can't be factored.

### `packages/codegen/src/dsl/transform/transform.ts::extractNonEmpty`

Recursively strips empty-matching branches from transparent composition nodes (SEQ / CHOICE / OPTIONAL / REPEAT) until the result is guaranteed non-empty, with the records of the empty choices the stripping erases: every empty choice within each member an optional drops (`rule-patterns.ts::droppedEmptyChoices`) or a choice drops for matching empty (`annotations.ts::emptyChoicesWithin`, which also reads the member's records), and the records of each node it unwraps or rebuilds, which an earlier rewrite stamped there (`annotations.ts::emptyChoicesAt`). Returns null when the whole rule is unconditionally empty or the shape is too pathological to factor cleanly; the caller surfaces the limitation upstream.

### `packages/codegen/src/dsl/transform/transform-path.ts::kind`

```text
/**
			 * Kind-based descent: match every symbol occurrence of `name`
			 * in the current subtree. Skips occurrences already wrapped in
			 * a named `field()` (reusing a target kind is almost always
			 * unintended — the semi form's `field('length', _expression)`
			 * must survive when the list form's `_expression` is patched).
			 *
			 * Syntax: `(name)` — parentheses are required.
			 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::kind`

```text
/**
			 * Field traversal: descend through a field('name', ...) wrapper
			 * at the current rule position. Hard-errors if the current rule
			 * is not a field wrapper or if the field name doesn't match.
			 *
			 * Syntax: `name:` — colon suffix.
			 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::ApplyPathSkip`

```text
/**
 * Tagged error thrown by path-descent failure points (out-of-bounds
 * index, "cannot descend into primitive" etc). Wildcards catch only
 * this class — every other exception (TypeError, missing-global
 * errors from nativeRequired, bugs in reconstruction helpers, throws
 * from user-supplied patch functions) propagates so real bugs aren't
 * masked as "wildcard matched zero".
 */
```

A skip that reaches an entry's application (`transform.ts::appliedAtSite`) is that entry's `edit-site-missing`. Wire's part copies (`wire/wire.ts::copyPartOf`) and `narrow` entries (`verbs/narrow.ts::applyNarrowEntry`) report theirs the same way.

### `packages/codegen/src/dsl/transform/transform.ts::PatchSet`

```text
/**
 * Apply patches to a rule. Patches are an object with path-string keys
 * and Rule (or one-arg field placeholder) values:
 *
 *     transform(original, {
 *         0:       field('name'),       // flat numeric — single-segment path
 *         '0/1':   field('inner'),      // nested path
 *         '0/*\/0': field('items'),     // wildcard
 *     })
 *
 * Two evaluation modes, auto-detected by key shape:
 *
 * 1. **Flat positional** — every key is a pure numeric string. Patches
 *    apply to seq members at that position, recursively descending
 *    through choice alternatives and content wrappers (preserves
 *    legacy override behavior on rules where the original is a choice
 *    of equal-shape alternatives).
 *
 * 2. **Path-addressed** — at least one key contains `/` or `*`. Each
 *    key is parsed as a path and applied to exactly the position(s) it
 *    addresses. Precedence wrappers (prec/PREC_LEFT/...) are
 *    transparent so the same paths work in both semmetree and tree-sitter
 *    runtimes.
 *
 * Field patches are marked `metadata.fieldSource: 'override'` (debt) for
 * diagnostics. One-arg `field('name')` placeholders are filled in from the
 * original member at the target position; an enrich-inferred field wrapper
 * on the original is unwrapped before re-wrapping to avoid nested fields.
 */
```

### `packages/codegen/src/dsl/transform/transform.ts::findEnrichShapedFieldThroughTransparentWrappers`

```text
/**
 * Resolve a one-arg field() placeholder against the original member at
 * its target position.
 *
 * @remarks
 * One-arg `field('name')` placeholder — wrap the original member using
 * the runtime's native field() so the resulting rule shape matches
 * whatever runtime is loading us.
 *
 * An enrich-inferred field on the original member is unwrapped to avoid
 * nested `field('override', field('enriched', inner))`.
 *
 * Bare STRING content is handled specially: tree-sitter strips FIELD
 * wrappers around anonymous string literals during grammar normalization
 * (fields must label structural content, not bare tokens).
 * `maybeKeywordSymbol` synthesizes a hidden `_kw_<name>` rule that
 * produces the original token and returns a SYMBOL reference — FIELD
 * around SYMBOL survives the normalizer. wire() then auto-inlines the
 * helper back into the grammar's LR state machine so parse behavior
 * stays aligned with the pre-promotion bare token. Shared helper used
 * by both this one-arg field() placeholder and dsl/field.ts's two-arg
 * form; receives the prec stack so synthetic rules inherit any OUTER
 * precedence wrapper the original position lived under.
 *
 * @param patch - The one-arg FieldPlaceholder with the desired field name.
 * @param originalMember - The rule currently at the target position.
 * @param precStack - Accumulated prec wrappers for keyword symbol synthesis.
 * @returns A new field rule marked `metadata.fieldSource: 'override'`.
 * @throws {Error} If no global `field()` function is available in the runtime.
 */
```

### `packages/codegen/src/dsl/transform/transform-path.ts::PREC_VARIANT_MAP`

```text
/**
 * Reconstruct a precedence wrapper via the runtime's native prec.left/
 * prec.right/prec.dynamic/prec function. Preserves the precedence
 * value so tree-sitter's parser-generator can resolve conflicts the
 * same way as the base grammar.
 */
```

### `packages/codegen/src/dsl/transform/transform.ts::unifyChoiceArmFieldNames`

Each arm it relabels is recorded on the active patch sites (`wire.ts::wireRecordRenamedField`), so the site lists every name it replaced.

```text
/**
 * When an override wraps a REAL (non-optional-shaped) CHOICE in a field —
 * e.g. `member_expression: { 1: field('separator') }` around
 * `choice('.', field('optional_chain', $.optional_chain))` — tree-sitter's
 * own field-wrapper-collapse semantics give a BARE arm the outer field name
 * for free (nothing competes with it) but leave an ALREADY-fielded arm
 * under its OWN inner name (the innermost field wins). That produces TWO
 * different CST field names for what the override intends as one unified
 * slot: the already-fielded arm silently keeps producing data under its old
 * name, which no generated reader for the new field ever looks at (this is
 * exactly what broke ts `member_expression`'s `optional_chain` arm — see
 * docs/KNOWN_ISSUES.md).
 *
 * Relabel every enrich-shaped fielded arm to the override's chosen name so
 * every arm converges on ONE field — matching semmetree's own IR-side
 * precedence (`flatten.ts` stamps the OUTER field name) instead of
 * diverging from it. A no-op for choices whose arms are all bare (pure
 * kindEnum literal choices already get the outer name correctly with no
 * help needed here) — this only fires when relabeling is actually required.
 * Shallow — one level of arm descent, matching enrich's own
 * `applyChoiceArmFieldWrap` convention; arms that are themselves nested
 * choices are left alone.
 */
```

#### body

```text
// Any field-wrapped arm gets unified, not just enrich-shaped ones
// (name === symbol name) — a hand-authored, meaningfully-named field
// from the base grammar (e.g. `field('source', $.string)`) is just as
// much "already fielded under its own differing name" as an
// enrich-numbered one, and this function's whole job (per its
// callers) is to unify those under the override's chosen name.
```

### `packages/codegen/src/dsl/transform/transform.ts::module`

```text
/**
 * dsl/transform.ts — semmetree override primitives for rule patching.
 *
 * These are NOT tree-sitter baseline DSL. They are semmetree-specific
 * extensions that operate on the `original` rule passed by tree-sitter's
 * `grammar(base)` mechanism to each rule callback.
 *
 * Override files import these explicitly:
 *
 *     import { edit } from '@semmetree/codegen/dsl'
 *
 * The baseline shadow functions (`grammar`, `seq`, `choice`, `field`, ...)
 * are still injected as globals by `evaluate.ts` — don't import those.
 *
 * Types are deliberately `RuntimeRule` (not semmetree's `Rule` union).
 * The `original` argument comes from tree-sitter's extension mechanism
 * at runtime — that's semmetree-shaped under semmetree's pipeline but
 * tree-sitter-native (uppercase types) under the CLI runtime. Typing
 * as `RuntimeRule` is honest in both directions and forces callers
 * that inspect the result to narrow via guards in `runtime-shapes.ts`.
 * Override files are `@ts-nocheck` so they're unaffected.
 */
```

### `packages/codegen/src/dsl/transform/transform.ts::membersOf`

```text
// Local accessors for the container/wrapper field shapes RuntimeRule
// doesn't expose structurally. Consolidated so the casts live in one
// spot rather than scattered through the function body.
```

```text
/**
 * Apply a patch at one or more positions inside a rule tree, addressed
 * by a parsed path. Returns a new rule (no mutation). Wildcards expand
 * to every matching sibling at that level.
 *
 * The patch may be either a Rule (replace the target) or a function
 * `(originalMember: Rule) => Rule` for in-place wrapping.
 *
 * Throws on out-of-bounds indices or zero-match wildcards.
 */
```

```text
// Local accessors for the container/wrapper field shapes RuntimeRule
// doesn't expose structurally. Consolidated so the casts live in one
// spot rather than scattered through applyPath's branches.
```

### `packages/codegen/src/dsl/transform/transform.ts::applyFlatPatches`

#### body

```text
// Choice: apply transform to each member recursively, uniformly — the
// same flat positions are attempted on every arm. Arms are heterogeneous
// by construction (different lengths/shapes), so a member that doesn't
// have one of the target positions is left UNCHANGED rather than
// aborting the whole patch (mirrors applyWildcardToMembers's per-member
// skip/require-at-least-one-match contract in transform-path.ts — same
// "some siblings won't match, that's fine" semantics, just for flat
// positional keys instead of path wildcards). When no arm takes
// the set, the choice itself is an ApplyPathSkip naming the keys.
// Each arm applies atomically (wire/wire.ts::wireAtomic), so an arm
// left unchanged keeps nothing its attempt recorded.
// Reconstruct via native dsl so the choice keeps its runtime-correct
// shape.
```

#### body

```text
// Single-content wrappers (optional/repeat/repeat1/field) — descend
// and reconstruct via native dsl.
```

#### body

```text
// Any other rule holds no SEQ for the keys to index: an
// ApplyPathSkip, so a choice arm of that shape is left unchanged
// and a set whose target is one is edit-site-missing.
```

### `packages/codegen/src/dsl/transform/transform.ts::withVariantAnnotation`

Stamps an arm's declared variant name and declaring kind onto the rule, so
the name reaches the emitters as data instead of being reconstructed later
from the minted kind name. Writes through `automatic-variants.ts`'s
`withAuthoredLabel`, which claims the site in the automatic-variant record
(so the label is never mistaken for one of enrich's automatic labels) and —
for an ALIAS — lands on the CONTENT,
never the wrapper (`withAnnotations`'s ALIAS transparency): the alias
attribute builder rebuilds the rule as `{ ...content, aliasedTo }`, so
anything left on the wrapper would be dropped the moment the alias
collapses to a symbol.

`withVariantAnnotation`'s fourth argument is the choice member the variant
was hoisted from, before the arm was mint-wrapped. `isDefaultArm` reads that
member's own `default` annotation (through an `ALIAS`'s content, same as the
stamp above) and, when set, adds `default: true` to the same stamp — so a
variant that also carries `arm.default` reaches the flattened-parent emitter
as one arm fact, not two derivations of the same declaration.

### `packages/codegen/src/dsl/transform/transform.ts::rewritesText`

Whether a patch rewrites the text of the member it lands on: a replacement rule or `regex()`. Every placeholder that reshapes the site itself (`field()`, `variant()`, `alias()`, `rule()`, `group()`, `flatten()`, an arm default, a two-argument field) does not.

### `packages/codegen/src/dsl/transform/transform.ts::resolvePatch`

A replacing function (`ReplacingFn`) is called with the callback's `$` (`replacingDollar`) and the member, and its rule is resolved as a literal entry is: it replaces the member as written. A rule written as an `ALIAS` is such a rule too, and records no alias effect; `alias(name)` is the alias entry. A patch that lands on a reference to a minted text token (`wireTextTokenOf`) and rewrites text (`rewritesText`) addresses through the mint. The patch is resolved against the minted rule's body and deposited (`wireDepositTextToken`), and the reference, with its annotations, stays in place. So a patch path written against the upstream token keeps working after enrich names the token. The reference carries its site's records (`rule-transforms.ts::mintInlineTextTokens`), and the reference is their carrier for the edit too: the patch is resolved against the body with them added at its root, the reference keeps each one still within the result (`annotations.ts::emptyChoicesWithin`), and the body is deposited with them cleared (`annotations.ts::clearedEmptyChoicesWithin`). So an edit that replaces the token drops them, and one that gives the token back, edits inside it or wraps it keeps them. Records inside the minted body stay on their carriers there. A `variant()` that lands on a minted reference lifts through the mint: it resolves against the token body (`wireTextTokenBody`, its annotations replaced by the reference's but its own records kept, and the reference's records added to it, the node the lift builds), so the variant kind carries the author's variant name and the token body. The minted rule it leaves unreferenced is blanked as a dead enrich mint.


#### body

```text
// Two-arg field passed through directly — accept either case. Tag
// `metadata.fieldSource: 'override'` (debt) so diagnostics recognize
// it as user-authored.
```

#### body

```text
// Variant placeholder — variant('suffix'): auto-prefix with current
// rule kind → the visible rule `parentKind_suffix`, referenced by symbol.
// A group-lift deposit replaces an alias's content symbol only when that
// symbol is an enrich-minted lift (the deposit is how the lift takes the
// variant's name); a grammar-authored single symbol under an alias is
// re-faced in place instead, and the old→new name pair is registered via
// wireRenameLift, so every reference to the old rule follows the rename. A bare hidden symbol arm mints as an alias of one
// does (`hiddenSymbolOf`), unless minting would add a node level
// (`mintAddsNodeLevel` over `wireRuleBody`). Other bare single-symbol
// arms never mint (see registerAliasedVariant).
```

#### body

```text
// (2026-07-21 union-slot design): the arm may already be an
// enrich-minted visible-group alias (`mintStructuredChoiceArm` /
// `applyClauseHoist`, widened to fire at bare choice-arm positions —
// see dsl/enrich.ts) by the time variant() sees it. Its target is, by
// construction of that mint gate, already a materializing named kind —
// checked here BEFORE `variantBranchIsUnmaterializable` below, which
// can't see through a SYMBOL content to the hidden rule's own body and
// would misjudge an alias-wrapped symbol ref as a unit production.
// variant() just RENAMES the alias to the friendlier
// `<parent>_<suffix>` identity instead of wrapping a second hidden rule
// around the same content ("mint = promote, not synthesize" — matches
// enrich's own convention, avoids a double mint).
```

#### body

```text
// Label-only rename: we can't safely delete a rule from the base
// grammar's rules map (tree-sitter tolerates dead/unreferenced
// entries, but relocating-then-deleting risks stranding OTHER
// consumers keyed by the old name). Just relabel the outer alias's visible identity to what
// variant()/polymorphs intends; the underlying enrich-minted
// hidden rule keeps its own name. Double-mint collisions this
// could otherwise cause are prevented upstream now — enrich's
// mintStructuredChoiceArm skips minting for a choice arm that
// structurally recurses through a bare-symbol sibling arm (see
// armStartsWithSymbol in dsl/enrich.ts) — so this rename only
// ever relabels a mint that has no competing identity to collide
// with.
```

#### body

```text
// Deposit under the NESTED polymorph's own hidden name (not the
// original enrich group-lift name) and repoint the alias's
// `content` there too — a nested `variant()` patch entry keyed on
// this exact deposit name (one patch entry per level
// of a cascade) further splits the
// deposited body IN PLACE under that name. Leaving `content`
// pointing at the original group-lift symbol would strand this
// alias on the pre-split raw mint while the real, fully-split
// content lives — unreferenced by this alias — under the deposit
// name (the raw mint and the split body, two kinds that would then
// collide on one storage name).
```

#### body

```text
// A transparent unit-production branch (single named symbol via
// fields/prec, no anonymous token) cannot become a CST node:
// tree-sitter inlines it and bubbles the inner field up to the
// parent. Skip the alias + polymorph registration and leave the
// branch as its bare content, so we never promise a
// `<parent>_<name>` kind that no parse tree contains. The layer is told
// (`variant-names-no-kind`, with the reason): a warning when the arm's
// rule is a supertype a kind would add a node level over, since the
// author wrote a variant expecting a kind; info when the arm is one named
// node with no token of its own, where the variant is a label only. De-field it
// (strip a leading `field(name, X)`): the field can't survive on
// the CST anyway, and stripping it lets the bare nonterminal unify
// with its materializable sibling into ONE unnamed body slot
// (rendered `content`) instead of leaking a stray `value` field
// the template would drop.
```

A `group()` placeholder lowers to `annotations.hoisted` on the addressed
rule (`withAnnotations`), the declaration link collects `hoistedKinds` from.

#### flatten

A `flatten()` patch stamps `annotations.flattened` on the member at its path, the way `group()` stamps `annotations.hoisted`. The two differ in what they seat: `hoisted` makes a semmetree-minted hidden group spliceable wherever it is referenced, `spliced` makes one visible reference spliceable without hiding its kind.

#### token interior

```text
`regex(/.../)` replaces the regex of the pattern at the patched path, so a bare pattern can draw named groups
that name its slots. The path of a rule that is itself a pattern is `.`.
```


### `packages/codegen/src/dsl/transform/transform.ts::replacingDollar`

The `$` a replacing function receives: the active rule callback's (`wire/wire.ts::wireGetCurrentDollar`). Outside a layer's rule callback there is none, and the entry throws naming its path.

### `packages/codegen/src/dsl/transform/transform.ts::recordPatchSites`

Records each entry of a patch set as a `PatchSite` under the current rule
kind before the set is applied. `transform()` is where every entry passes,
including sibling `variant()` entries that hoist whole-arm without reaching
`resolvePatch` and wildcard paths that reach it once per matching member.

### `packages/codegen/src/dsl/transform/transform.ts::patchSitesOf`

The `PatchSite` of each patch entry under the current rule kind; none outside a rule callback. A `refine(forms)` entry has none, as the inline `refine` call has none: it records forms, not a member it patched. Both the
recording (`recordPatchSites`) and the application scopes (`wireWithPatchSites`) build sites here, so a lift
claim lands on the same key the site was recorded under.

### `packages/codegen/src/dsl/transform/transform.ts::patchFormOf`

The `PatchForm` of a patch value, from the placeholder guards; a raw rule
value is `literal`, and a one-argument or full `field()` is `field`.

### `packages/codegen/src/dsl/transform/transform.ts::relabelUniformFieldSet`

Where it relabels, it records the one name it replaced on the active patch sites (`wire.ts::wireRecordRenamedField`).

```text
/**
 * When the subtree under an override's `field(name)` position carries
 * FIELDs of exactly ONE distinct name — one logical slot occurring at
 * several structural positions (a separated list's head + per-iteration
 * element, a repeat's per-arm fields) — rename every occurrence to the
 * override's name and return the rewritten subtree. Returns null when the
 * subtree has no fields, more than one distinct field name (ambiguous —
 * the override can't know which slot it means), or the single name already
 * matches (nothing to do; the duplicate-name diagnostic path owns that).
 * Field content is not descended into: a field's interior belongs to the
 * referenced node's own shape, not to this slot.
 */
```

#### body

```text
// Enrich group-lift symbols are transparent here the same way they are
// to path addressing: the slot's fields live in the hoisted rule's body,
// read through readGroupLift and rewritten through editGroupLift.
```

#### body

```text
// Relabel only when the field set IS the slot the override names: an
// ARRAY-valued set (at least one occurrence inside a repeat — a
// separated list's per-iteration element) with no unfielded
// symbol/alias positions alongside (an unfielded symbol means the
// override is naming THOSE, or an aggregate of both — e.g.
// comparison_operator's fielded operators interleaved with unfielded
// comparand expressions). A singular field inside a composite (a
// marker sub-slot within a group) likewise means the override names
// the outer aggregate: wrap, don't rename.
```

Only a HIDDEN group lift (`isHiddenKind`) is looked through. A visible lift is a node of its own — fielding it names that node, so the field wraps the reference like any other symbol; relabeling inside it would push the parent's field name onto the list's elements (rust `struct_pattern`'s `fields` became `structPatternElements` when lifts turned visible).

Because the rewrite goes through `editGroupLift`, a relabel inside a copy writes the copy's own lift and puts the copy's reference in place of the source's. The source's lift keeps its fields, and no patch site claims it.

### `packages/codegen/src/dsl/transform/transform.ts::resolveFieldPlaceholder`

A one-arg `field(name)` patch at its site. A `BLANK` site never reaches it (`refuseBlankSite`). Where it relabels a field the site already holds, it records the old name on the active patch sites (`wire.ts::wireRecordRenamedField`). That holds for the site's own field, for an enrich-shaped field under transparent wrappers, for a uniform field set (`relabelUniformFieldSet`) and for each arm of a choice whose fields it unifies (`unifyChoiceArmFieldNames`). A two-argument `field()` entry supplies new content, never comes here, and records no rename. Content that is a keyword string (or an optional one) is indirected through a hidden keyword rule so the field survives tree-sitter's normalizer (`primitives/field.ts::maybeKeywordSymbol`), except inside a token (`transform-path.ts::insideLexicalToken`): there the field names an interior part of the lexeme, which the parser ignores, and the string stays, since a token cannot reference a symbol.

#### body

```text
// Override landing on a position that already carries a FIELD —
// whether from enrich's auto-inference or straight from the base
// grammar (e.g. tree-sitter-rust's `field('pattern', choice(...))`
// on `parameter`) — replaces that field rather than nesting a new
// one around it. Nesting (`field('name', field('pattern', ...))`)
// is what a one-arg `field(name)` placeholder degenerates to if the
// existing FIELD isn't unwrapped first; even where tree-sitter's own
// field-resolution happens to prefer the outer name and the parser
// ends up correct, the emitted grammar.json still carries the dead
// inner field, which is wrong on its own terms. Per the 2026-07-02
// user decision, transparency is structural: a user-authored wrapper
// shape-identical to enrich's output is treated the same as one
// enrich actually produced — neither should leak into the override
// result as a nested wrapper.
```

#### body

```text
// Only warn for the redundant-duplicate case (override matches the
// existing field's name). The rename case (override picks a
// different name like 'object'/'index'/'name' instead of the
// existing 'expression1'/'expression2'/'pattern') is the intended
// override-trumps-existing behavior — silent by design.
```

#### body

Strips any automatically-stamped variant label out of the content before
handing it to the native `field()` builder (`withoutAutomaticVariants`,
against `wireAutomaticVariants()`): once content sits under a field it is
addressed by that field's name, so an enrich-stamped arm label underneath
would be a second, unused address for the same content. An override-declared
label is untouched — only a key `wireAutomaticVariants()` actually holds is
stripped.

#### body

```text
// Not a direct enrich-shaped field — check for one nested inside
// field-transparent wrappers (optional, prec/*). This handles the case
// where enrich placed an auto-numbered field INSIDE an optional:
//   optional(field('where_clause1', $.where_clause))
// and the override wants to rename it via field('where_clause') at
// that position. Without this descent, resolveFieldPlaceholder wraps
// the entire optional with the new field name, producing:
//   field('where_clause', optional(field('where_clause1', ...)))
// tree-sitter collapses nested field wrappers to the innermost name,
// so the intended rename never reaches the parser.
```

#### body

```text
// findEnrichShapedFieldThroughTransparentWrappers only returns for
// structurally enrich-shaped fields, so this is always a safe rename.
// Rename the inferred field in place and reconstruct the wrappers.
// Result: optional(field('trailing_where_clause', $.where_clause))
// instead of: field('trailing_where_clause', optional(field('where_clause2', ...)))
```

#### body

```text
// A uniform sibling field set — every FIELD in the subtree carries
// the SAME name (one logical slot spread across positions, e.g. the
// separated-list element fields enrich mints on the head and the
// repeat's per-iteration element). The override names that slot:
// relabel every occurrence in place instead of nesting an outer
// field around the structure (tree-sitter keeps only the innermost
// field name, so the wrap would never reach the parser).
```

#### body

```text
// Not optional-shaped either — unifyChoiceArmFieldNames covers the
// remaining case: an override-wrapped choice whose arms are already
// fielded under their own (differing) names.
```

### `packages/codegen/src/dsl/transform/transform-path.ts::module`

```text
/**
 * dsl/transform-path.ts — path addressing for transform() patches.
 *
 * Path strings use forward-slash delimiters. Segment forms:
 *
 *   'N'         → positional index (0-based)
 *   '-N'        → reverse index from the end (-1 = last member)
 *   '_'         → wildcard — matches every sibling at this level
 *   '(name)'    → kind-match — finds every occurrence of symbol `name`
 *                 in the current subtree, skipping pre-fielded ones
 *   'name:'     → field traversal — descends through a field('name', ...)
 *                 wrapper at the current position (hard-errors on mismatch)
 *
 * Examples:
 *   '0'              → first position of the top-level seq
 *   '0/1/2'          → nested descent by positional indices
 *   '0/_/1'          → position 1 of every branch at level 1 under pos 0
 *   '(_expression)'  → every `_expression` symbol in the subtree
 *   '2/elements:'    → descend into field('elements', ...) at position 2
 *
 * Migration notes:
 *   '*' → '_'         (wildcard)
 *   'name' → '(name)' (kind-match)
 *
 * Rules:
 * - No leading slash (`/0` is invalid).
 * - No trailing slash.
 * - `_` wildcard matches a single level only — not recursive.
 * - Out-of-bounds paths and zero-match wildcards are hard errors at
 *   apply time (with the path + actual rule shape in the message).
 */
```

```text
// Re-export so transform.ts's `applyFlatPatches` can reach the
// shared predicates through the canonical path-related module.
```

### `packages/codegen/src/dsl/transform/transform-path.ts::RuntimeDsl`

```text
// ---------------------------------------------------------------------------
// Native DSL accessors — we call the runtime-injected DSL functions
// (semmetree's grammarFn-injected globals OR tree-sitter CLI's native
// globals) instead of reconstructing rule objects directly. This keeps
// the rule shape consistent with whichever runtime is processing the
// transform call, and runs whatever normalization the runtime does.
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/dsl/transform/transform-path.ts::applyPath`

#### body

```text
// Precedence wrappers are transparent to path addressing EVEN AT THE TARGET
// POSITION (segments.length === 0), same as the group-lift-symbol and
// content-alias transparency below — a patch path resolves against the
// pre-mint structure, and enrich's PREC-descent mint (mintStructuredChoiceArm)
// now produces PREC(ALIAS(...)) arms whose precedence must ride through to
// the rebuilt result (descendThroughPrecWrapper's own recursion already
// re-wraps correctly; this check only needed to come BEFORE the
// segments.length === 0 leaf case below it used to fall through to, handing
// callers like resolvePatch's variant() branch the raw unpeeled PREC node
// instead of its content — see typescript's call_expression regression).
```

#### body

```text
// Reached the target position — apply the patch.
```

#### body

```text
// Enrich group-lift symbols are transparent to path addressing, like prec
// wrappers. enrich hoists `optional(seq)` / `repeat(seq)` into a SYMBOL ref
// tagged `metadata.symbolSource === 'group-lift'`, and the hoisted body is
// looked up by name in the group-lift rule map. An authored patch whose path
// was written against the pre-hoist seq must travel THROUGH the symbol into
// that body. We descend without consuming a segment (transparent) and write
// the patched body back to the map.
```

#### body

```text
// Enrich content-aliases are ALSO transparent to path addressing. enrich
// wraps an inline-unsafe `optional(seq)` / bare `choice` in
// `alias(<content>, $.<name>)` (the visible-kind form) tagged
// `metadata.aliasSource === 'visible-group'`. enrich runs BEFORE the authored
// transform()/variant()/groups path-patches, so a patch whose path was
// written against the pre-alias content must travel THROUGH the alias into
// that content. Without this, `descendThroughAlias` (single-content, index 0
// only) rejects any index ≥1 a real patch uses (e.g. rust visibility_modifier
// `1/1/0/1/3`). We descend into `content` WITHOUT consuming a segment
// (transparent, like prec / the group-lift symbol) and rebuild the alias.
```

#### body

```text
// Containers we can descend into — predicates in runtime-shapes.ts
// work across both the semmetree and tree-sitter-CLI runtimes.
```

#### body

```text
// Exhaustiveness guard — TypeScript narrows `head` to `never` here.
```

### `packages/codegen/src/dsl/transform/transform-path.ts::applyPathInRules`

Applies a patch at a path in one rule of a rule set, after wire has evaluated it: the whole-grammar phase's path walk. The walk runs in a wire context whose base is the rule set, so an enrich lift the path passes through reads its body from the set, and each lift body the patch rewrote is written back beside the rule.

### `packages/codegen/src/dsl/transform/transform-path.ts::walkKindMatch`

Every reference to the segment's kind in a subtree (`walkMatches`). A symbol is decided by `applyKindMatchToSymbol`, and a copy's reference by `applyKindMatchToCopyReference`. A reference already in a field an author or a layer wrote is skipped, because re-wrapping a fielded symbol is almost always unintended: rust's `field('length', _expression)` stays alone when the list-form `_expression` gets `field('elements')`.

### `packages/codegen/src/dsl/transform/transform-path.ts::applyToMembers`

#### body

```text
// Dispatched before reaching applyToMembers — should never arrive here.
```

### `packages/codegen/src/dsl/transform/token-forms.ts::canonicalRuleText`

A runtime rule's identity as text, with the per-evaluation `id` and
`metadata` dropped, and the `emptyChoices` annotation (`annotations.ts::withoutEmptyChoices`), which records what a rewrite erased rather than what the rule matches: two rules built by the same authoring are equal under
it. Used to dedupe token-form arms and to check that `rule()` bodies of one
name agree, and by enrich's `sameForms` to compare the forms two minted text tokens split into.

### `packages/codegen/src/dsl/transform/token-forms.ts::classifyTokenChoice`

What a choice under a token is, by its arms: `presence` when an arm is blank, `spelling` when every arm is a string literal, `forms` otherwise. Only `forms` hoists; the other two are what the token-interior pass seats as a flag or an enum slot.

### `packages/codegen/src/dsl/transform/transform.ts::clearSiblingDefaults`

After a patch stamps `default` on one arm of a choice (`arm.default()` or `variant(name, { default: true })`), drops the `default` annotation from the other arms of that same choice, so an authored default always wins over one an earlier phase inferred (enrich picks a default arm for every token-form parent). Reaches the parent choice through the patch path minus its last segment and does nothing unless that segment is an index.

### `packages/codegen/src/dsl/transform/transform.ts::dropDefault`

Removes `annotations.default` from a member, looking through an `ALIAS` to the annotated content the way `isDefaultArm` reads it.

### `packages/codegen/src/dsl/transform/token-forms.ts::distributeTokenForms`

The rule algebra behind the token-form hoist. For a rule whose prec-peeled core is a `TOKEN` or `IMMEDIATE_TOKEN`, finds the outermost form alternation on any path from the token root (`findOutermostForms`) and distributes the whole token body over the arms: each arm becomes its own token of the same wrapper kind with the surrounding structure kept, and the result is a `CHOICE` of those tokens under the original prec stack. An arm that is itself an alternation is not descended into here; it stays one lexeme until the enrich hoist recurses into the minted arm. Two hazards are diagnostics: an arm that matches the empty string (a pattern is tested as an anchored regex against the empty string), and two arms with identical bodies. No token is minted for an arm the lexer never produces: a fixed-text arm (one string, or a seq of strings) whose whole text another arm also matches, where tree-sitter's lexer prefers that other arm on an equal-length match. It prefers the higher lexical precedence, then a token that is a single string, then the rule that comes first, and the arms are minted in arm order. An arm with a precedence below its root, or with a pattern that does not compile as a JavaScript RegExp, is left out of the comparison, which can only keep an arm. When fewer than two arms are left, the rule is returned whole. The drop is a second copy of a rule tree-sitter owns, its lexer's preference, applied before tree-sitter has run: enrich runs before any lexer exists, so there is nothing to ask, and the copy only ever keeps an arm when it is unsure. If it ever drops an arm wrongly, no validation row shows it: the dropped text still parses, as the sibling, so a read, render and re-parse of it agree, and the dropped kind no longer exists to be built. It shows only in what a read of that text gives, its kind and its portable path and value, which a test that reads the text pins, as Go's numeric literal test does for `0` and `0i`. A presence choice is recognised in both spellings the two pipelines produce: a `CHOICE` with a blank arm (tree-sitter's) and an `OPTIONAL` node (semmetree's evaluate), so both mint the same arms. Any other rule shape is returned as is.

`fielded` holds the field sites as edit paths from the rule root, as `applyPath` reads an edit key: a prec wrapper consumes no segment and the token wrapper consumes one (`underWrapper`), so the sites handed to `outermostChoices` are relative to the token body. The walk carries two paths: the index path through every node, where a site's arms replace or drop the choice, and the edit path, which skips each prec wrapper, where it compares against the field sites. When it splits a site, the choice of tokens it returns carries the empty choices the split erases (`outermostChoices`) as its `emptyChoices` annotation, since that choice is built in the token's place.

### `packages/codegen/src/dsl/transform/token-forms.ts::isFieldedAt`

Whether an edit path (prec wrappers consume no segment) is exactly one of the field sites.

### `packages/codegen/src/dsl/transform/token-forms.ts::underWrapper`

The field sites below a single-content wrapper: the sites whose first segment is the wrapper's content (`0`), with that segment dropped.

### `packages/codegen/src/dsl/transform/token-forms.ts::distributeLeafEnum`

A rule whose whole body is a token wrapper around a choice of plain strings is a leaf enum: one lexical symbol with no children, whose members' symbols the tree never shows. It becomes a choice of the same wrapper around each string, so each member is its own token and the node holds the member as a child. Precedence wrappers around the token are kept, as `distributeTokenForms` keeps them, and the choice of strings' own records go to the choice it builds (`tokenOverArms`). No kind is minted, but each member that the parser folds into the enum's own symbol becomes a raw symbol of its own in the parser's symbol table, which shifts the ids after it. A spelling choice nested inside a larger token is left as written.

### `packages/codegen/src/dsl/transform/token-forms.ts::tokenOverArms`

The choice of the token wrapper around each arm, under the precedence wrappers it was found beneath: the one distribution `distributeTokenForms` and `distributeLeafEnum` share. The choice it builds is the carrier of the records the split erases (`erased`), stamped before the precedence wrappers go back around it, so an edit that replaces the choice through those wrappers drops them.

### `packages/codegen/src/dsl/transform/token-forms.ts::factorSharedOptional`

Rewrites `choice(optional(x), optional(y), …, optional(n))` to `optional(choice(x, y, …, n))` wherever every non-blank arm of a choice (two or more) is optional, bottom-up, so a choice nested in a choice is factored first. A choice with blank arms (`BLANK`, or an empty `seq()`, as the builder has always read them) is the optional over its other arms, and it factors as that optional does: its other arms are factored as one choice and the blank kept outside, so `choice(optional(x), optional(y), blank())` gives what `optional(choice(optional(x), optional(y)))` gives, at the same nesting. An empty `choice()` arm is not a blank here: it blocks the factoring, so the arm stays where the `empty-choice` diagnostic finds it. One inside a member that is read as an optional is dropped with that member's blanks, and the factored choice carries its identity (`annotations.ts::emptyChoiceIdentity`) as its `emptyChoices` annotation (`annotations.ts::withEmptyChoices`): the record stays on the node whose optionality the empty choice produced, so it holds while that node is in the final rules. Each node's children are factored once, bottom-up; a choice the rewrite builds is factored at its root only (`factorChoiceRoot`), so the work is linear in the rule's size. The two spellings match the same text; the factored one keeps the blank case in one place, so the token-form hoist splits the inner choice into disjoint arms plus one blank arm, instead of one arm per optional member that each also accepts the blank. A mixed choice is left alone. The inner choice it builds is factored in turn, so `optional(optional(x))` arms reach the fixed point in one pass; the result no longer matches (its members are the inner choice and a blank), so the rewrite is idempotent and a second enrich leaves it unchanged; an unchanged rule is returned as the same object. Enrich runs it on every rule, so the rewrite reaches both the parser and the IR, and the DSL builders stay faithful to what the grammar wrote.

### `packages/codegen/src/dsl/transform/token-forms.ts::factorChoiceRoot`

The factoring step of `factorSharedOptional` at one choice whose members are already factored. A choice with blank arms (`rule-patterns.ts::isBlankArm`) factors its other arms as one choice, the blank kept outside; a choice whose every arm is optional becomes the optional over the choice of their contents. The choice it builds is factored at its root again, never by descending into the members, so nested blank-bearing choices cost one pass each. When every arm is optional, the records of the empty choices each arm drops when read as an optional (`erasedBy`) go to `erased`, which `factorSharedOptional` stamps on the choice it returns.

### `packages/codegen/src/dsl/transform/token-forms.ts::innerOptionalContentOf`

The content of an optional (`rule-patterns.ts::optionalContentOf`), read through every optional directly inside it, with the records of the empty choices each optional it reads erases (`erasedBy`), or `undefined` when the rule is no optional. It takes the optional's edit path in the token body and the authored field sites (`isFieldedAt`), and stops at an optional whose content, or that content's own content, is a field site, so an authored `field()` inside a doubled optional keeps the site it names and the token stays whole. An optional of an optional matches the same text as the inner one, so `outermostChoices` classifies `optional(optional(choice(x, yz)))` by `choice(x, yz)`, as it does `optional(choice(x, yz))`: every spelling of one token language splits into the same forms, and the hoist, which replaces or drops the outer site, removes both layers. Only a token body's choices are read through it.

### `packages/codegen/src/dsl/transform/token-forms.ts::contentIndex`

The index of an optional's content in its holder's index path: the content's position among the members when the optional is written as a choice with a blank arm, and `0` when it is an `OPTIONAL` node, whose content is its only child. `innerOptionalContentOf` extends the path by it at each optional it reads through, so the path it checks against the authored field sites is the one an edit key addresses.

### `packages/codegen/src/dsl/transform/token-forms.ts::splitsIntoForms`

Whether the token-form hoist would split a rule with no authored sites: its prec-peeled core is a token wrapper whose body holds a form alternation (`outermostChoices` finds a `forms` site). Unlike `distributeTokenForms` it builds no arms and raises no diagnostic. Enrich's `selects` for `mintInlineTextTokens` applies it to each site as `factorSharedOptional` leaves it and returns that body when it splits, so the inline tokens the hoist would split are named before any pass runs, and two spellings of one token are one minted body.

### `packages/codegen/src/dsl/transform/token-forms.ts::Lexeme`

What the lexer's choice between two arms of one token reads from an arm: its lexical precedence, whether the arm is a single string, its fixed text when it has one, and an anchored matcher for everything it matches (absent when its pattern does not compile as a JavaScript RegExp).

### `packages/codegen/src/dsl/transform/token-forms.ts::fixedTextOf`

The one text a token arm matches when it is a string or a seq of strings, joined in order; any other shape has no fixed text.

### `packages/codegen/src/dsl/transform/token-forms.ts::lexemeOf`

Reads an arm's `Lexeme`. Its lexical precedence is the number of a single prec wrapper at its root, or 0 with none. An arm the comparison cannot settle has none: several wrappers at its root, one whose value is not a number, or any prec below its root.

### `packages/codegen/src/dsl/transform/token-forms.ts::producedArms`

The arms of one token the lexer can produce, in order. It drops a fixed-text arm when another arm matches that whole text and the lexer prefers the other arm (`lexerPrefers`); since that arm also matches every input the dropped arm matches, at the same length, the lexer never produces the dropped one. Only an arm with a fixed text can be dropped, and only an arm with a `Lexeme` takes part.

### `packages/codegen/src/dsl/transform/token-forms.ts::lexerPrefers`

Whether tree-sitter's lexer takes the first arm over the second when both match the same text: the higher lexical precedence wins; at equal precedence, a token that is a single string wins; then the arm minted first, since the minted arms take their rule order from the arm order.

### `packages/codegen/src/dsl/transform/token-forms.ts::holdsPrec`

Whether a prec wrapper sits anywhere in a rule, the rule itself included. `lexemeOf` asks it below an arm's root, where a precedence on part of the arm would make the arm's lexical precedence depend on the text matched.

### `packages/codegen/src/dsl/transform/token-forms.ts::erasedBy`

The records of the empty choices a choice erases when it is read as an optional: the identity of each empty choice `rule-patterns.ts::optionalContentOf` drops (`rule-patterns.ts::droppedEmptyChoices`, read through `annotations.ts::emptyChoicesWithin`), and the records an earlier rewrite left on the choice (`annotations.ts::emptyChoicesAt`).

### `packages/codegen/src/dsl/transform/token-forms.ts::outermostChoices`

The outermost choices of a token body on every path from its root, each as a site: its index path, its class (`classifyTokenChoice`), the arms a split gives it and the records of the empty choices the split erases. A field or a repeat ends a path; the authored variant paths decide which nested arms a split keeps (`formArmsOf`). An optional, read through the optionals directly inside it (`innerOptionalContentOf`), is a site whose arms are its content's form arms (`formArmsOf`, or the content) plus a blank arm; the empty choices those optionals drop are its erased records. A choice with no blank arm is a site of its own class; a presence choice erases the empty choices its blank arms drop. Every node a site consumes also passes on its own records (`annotations.ts::emptyChoicesAt`). The walk carries two paths: the index path, where a split replaces or drops the site, and the edit path, which skips each prec wrapper, where it compares against the authored field sites.

### `packages/codegen/src/dsl/transform/token-forms.ts::formArmsOf`

The arms a forms split gives: each arm, with every arm that is itself a forms choice (`classifyTokenChoice`) replaced by its own arms, recursively, as one flat list; and the records of each choice it flattens (`annotations.ts::emptyChoicesAt`), since the split drops the node that carried them. An arm that an authored variant path goes into (`'1/0': variant(…)` beside `1: variant(…)`) stays one form, whose own arms the enrich hoist splits next: the author named it, so it is a kind with a default of its own.


### `packages/codegen/src/dsl/transform/transform.ts::applyPatchSet`

Applies one patch set: records its sites, then applies it in path mode when any key is a path or any value a function or a placeholder whose form is in `PATH_MODE_PLACEHOLDERS`, and flat otherwise: a `field()` or `preference()` value, a rule or a literal leaves a set of index keys flat. A flat set indexes the members of the first SEQ under the rule; on a CHOICE it indexes inside every arm, so a plain index there never selects an arm. A flat set applies through `appliedAtSite`, keyed by its keys joined with `, `, so a set that no position of the rule takes is `edit-site-missing`.

### `packages/codegen/src/dsl/transform/transform.ts::recordFieldEffect`

The option-path segment a `field()` patch renames on the patched kind: an existing field's `name:`, a wrapped symbol's `kind:`, or a wrapped token's quoted text, each becoming the new field's `name:`. A wrapped `REPEAT` or `REPEAT1` names the segment by its content, so fielding a repeat of a symbol renames the same `kind:` segment as fielding the symbol, and an inherited option path over the list keeps its site. Recorded in every layer.

### `packages/codegen/src/dsl/transform/transform.ts::refuseAliasTarget`

Records an alias edit that `wire/wire.ts::wireAliasTargetIssue` rejects as the layer's blocking `alias-target-invalid` diagnostic (`wire/wire.ts::wireRefuse`), naming the patched kind, the alias and the reason. The edit still applies, so the layer completes and the diagnostic gate reports it with every other refusal.

### `packages/codegen/src/dsl/transform/transform.ts::appliedAtSite`

Runs one entry's application as a unit (`wire/wire.ts::wireEntry`) and returns the rule it gives. After the application, every copy the entry showed is shown under one name at most across its references, a bare reference showing none (`primitives/copy.ts::refuseSplitDisplays`). An `ApplyPathSkip` means the entry's path matches nothing, which is `edit-site-missing`. A `VerbRefusal` out of the application, such as a display conflict, is refused with its own code (`siteRefusalOf`). A refused entry's wire state is undone to what it was before the entry. The refusal is recorded through `wire/wire.ts::wireRefuse`: its details name the kind, the entry's key and anything the refusal itself names, and its message carries the reason. `undefined` then comes back, so the caller keeps the rule it had. Outside a layer pass, `wireRefuse` throws that message. Any other error propagates, after the undo.

### `packages/codegen/src/dsl/transform/transform.ts::siteRefusalOf`

The refusal an error out of an entry's application stands for: a `VerbRefusal` as itself, an `ApplyPathSkip` as `edit-site-missing` with the skip's reason, and nothing for any other error.

### `packages/codegen/src/dsl/transform/transform.ts::DOT_ONLY_ENTRIES`

The entries that apply only at `.`, each with the words its refusal names that site by: `refine` (the rule itself: forms belong to the rule), `lead` (the list kind itself) and `rename` (the kind itself).

### `packages/codegen/src/dsl/transform/transform.ts::DotOnlyEntry`

An entry `DOT_ONLY_ENTRIES` names.

### `packages/codegen/src/dsl/transform/transform.ts::dotOnlyEntryOf`

Which dot-only entry a patch value is, if any.

### `packages/codegen/src/dsl/transform/transform.ts::refuseOffDotEntry`

A dot-only entry at another path is refused (`edit-entry-invalid`, through `wire/wire.ts::wireRefuse`). It walks no path, so the rule stays as it is.

### `packages/codegen/src/dsl/transform/transform.ts::entriesInUnnamedArms`

The `variant()` entries of a patch set addressed `N/S/M` inside arm `N` of a top-level choice, for each arm no `variant()` in any of the rule's patch sets names. These are the entries `hoistWithinArms` tries. An arm with a variant of its own keeps its nesting, wherever in the rule's patch sets that variant is written.

### `packages/codegen/src/dsl/transform/transform.ts::hoistWithinArms`

Gives the inner variants of each unnamed arm that arm's sequence. It runs the whole-arm hoist (`tryHoistSiblingVariants`) over the arm's body with the arm's index dropped from each path, splicing a sequence arm's members so each form holds its slots directly, then puts the hoisted variants in the choice where the arm stood. An arm enrich lifted takes a blank body, so the orphan prune (`util/reachable-rules.ts::pruneOrphanedRules`) removes it. The `emptyChoices` annotation each arm's hoist leaves on its result moves to the rebuilt choice, since that result is spliced away; the variants spliced in carry their own arms' records. Returns the rebuilt rule and the entries it consumed, or `null` when no arm hoisted.

### `packages/codegen/src/dsl/transform/transform.ts::withoutVariantOf`

A copy of a rule with every `variantOf` annotation naming `owner` removed. A lift folded into its arms' variants no longer exists, so nothing inside those variants may still name it.

### `packages/codegen/src/dsl/transform/transform.ts::transformBeside`

`transform`, told which paths inline `variant()` labels already name. `withDirectVariants` strips those labels and applies them after the edit sets, so without their paths a hoist would take a labelled arm for one with no variant of its own (`entriesInUnnamedArms`).

### `packages/codegen/src/dsl/transform/transform.ts::refuseBlankSite`

Refuses every patch on a `BLANK` site except one that puts something in its place: a replacement value (`literal`, or a full `field(name, content)`) or a `rule()` placeholder. A blank holds nothing for a field, a variant, an alias, a refine or a regex to read, and the canonical rules fold a blank arm away with its annotations (`compiler/canonical-rules.ts::canonicalChoiceRule`), so such a patch would name nothing. The refusal is an `ApplyPathSkip` naming the patch's form (`patchFormOf`): an index naming the blank arm of an optional is `edit-site-missing`, and a wildcard leaves the blank as it is and applies to the other arms. A refine never reaches a blank arm: it applies only at the rule itself, and any other path is `edit-entry-invalid`.

### `packages/codegen/src/dsl/transform/transform.ts::optionalContentAt`

The content of an optional when the path step addresses it: index 0 of an `OPTIONAL`, or the member at that index of a choice whose one non-blank arm it is (`rule-patterns.ts::optionalContentOf` returning a member). A choice with several non-blank arms has no single content member, so a step into one of its arms is not a step through an optional.

### `packages/codegen/src/dsl/transform/transform.ts::SiblingVariantHoistPlan`

What `planSiblingVariantHoist` hands `buildHoistedVariants`: the prec stack, the body each arm takes, the choice and its arms, the variant paths, the arms an enrich lift carries, and the records of the empty choices the hoist erases: by arm for those the arm's variant takes the place of (`armErased`), the rest for the rebuilt choice (`erased`). `tryHoistSiblingVariants` records those once the hoist is going ahead.

### `packages/codegen/src/dsl/transform/transform.ts::PATH_MODE_PLACEHOLDERS`

The placeholder forms (`__semmetreePlaceholder`) whose value puts a patch set in path mode (`applyPatchSet`), with a function value. `field` and `preference` are not among them, so a set of index keys whose values are fields, preferences, rules or literals runs flat. The edits type check reads the same list (`dsl/wire/wire.ts::RunsFlat`), so the type knows which sets run flat.

### `packages/codegen/src/dsl/transform/transform.ts::isPathModePlaceholder`

Whether a patch value is a placeholder whose form is in `PATH_MODE_PLACEHOLDERS`: the value half of `applyPatchSet`'s path-mode test, beside a function value.

### `packages/codegen/src/dsl/transform/transform.ts::refusedAtSite`

Applies an edit entry inside `wire/wire.ts::wireEntry`, so everything the entry wrote under the role `undone` rolls back if it throws. A `VerbRefusal`, or an `ApplyPathSkip` read as `edit-site-missing`, becomes a diagnostic on the current rule naming `key`, and the result is `undefined`; any other error propagates. `appliedAtSite` is this with the split-display check on the edited rule, and `refusedAtSites` is this for a set of entries applied together, such as a variant hoist.

### `packages/codegen/src/dsl/transform/transform.ts::refusedAtSites`

`refusedAtSite` for a set of entries applied together: it runs under the entries' patch sites, and a refusal is keyed by their keys joined. Each variant hoist goes through it as one refusable entry, because a hoist mints one rule per variant and a refusal at a later variant must not leave the earlier ones behind.

- **The sibling hoist** (`tryHoistSiblingVariants` in `applyVariantPatches`) is one group: on a refusal its entries all count as consumed, with the rule unchanged, so none is applied again in place.
- **The hoist within arms** (`hoistWithinArms`) runs one such entry per arm group. A refusal drops only that arm's entries, and the other arms still hoist or fall through to ordinary entry handling, with their own diagnostics. An arm that hoists becomes several arms, so the arms after it move. `hoistWithinArms` returns `place`, which maps a path written against the arms before the hoist to the same arm after it, and `applyVariantPatches` uses it for the entries left over and for clearing sibling defaults.

Inside a hoist, `buildHoistedVariants` registers each variant under that variant's own full key (`tryHoistSiblingVariants`'s `authoredKey`, which maps a key relative to an arm back to the full one), so a conflict's `details.sites` names the arm that failed. That key is not always the one the author wrote: gathering a choice's arms (`gatheredVariantArms`) rewrites keys first, and when two entries spell one arm differently (`0/1/0` and `-2/1/0`), the later spelling is reported for both. The entry is refused either way; only the path in the message is less exact.

### `packages/codegen/src/dsl/transform/transform.ts::EnrichLiftArm`

A choice arm's enrich lift, as `enrichLiftArmOf` finds it: the arm's `GroupLift` with its body present, plus the symbol the arm references (the alias's content when the arm is an alias).

### `packages/codegen/src/dsl/transform/transform-path.ts::reconstructPrec`

Rebuilds a precedence wrapper with its original precedence value and kind, then
uses the same property preservation operation as container and other wrapper
reconstruction. Annotations and metadata survive both flat and path patches,
including a hoisted rule whose annotation lives on a named precedence wrapper.

### `packages/codegen/src/dsl/transform/transform-path.ts::memberIndex`

Resolves a member index against a member count. A negative index counts from the end (`length + index`); any other index is returned unchanged.

### `packages/codegen/src/dsl/transform/transform-path.ts::EVERY_ARM_KEY`

`*`: the edit key that names every arm of the rule's choice that no other key of the same edit names. It takes only `variant()`; the arms become one rule (`applyEveryArmVariant`), each keeping its own precedence. `parsePath` still refuses `*` as a path segment.

### `packages/codegen/src/dsl/transform/transform-path.ts::namedFieldCount`

The number of occurrences of a named field in a rule. It walks the rule and counts each leaf that carries the field name; the rule is not changed.

### `packages/codegen/src/dsl/transform/transform-path.ts::blankSiteSkip`

The `ApplyPathSkip` for a patch form that would read a `BLANK` site, naming the form and its name where it has one. A blank holds nothing to field, annotate, alias or narrow, and only a replacement or `rule()` puts something in its place, so an index naming a blank arm is `edit-site-missing` and a wildcard leaves it. Raised by `transform.ts::refuseBlankSite` for the edits forms and by `verbs/narrow.ts::applyNarrowEntry` for a narrow.

### `packages/codegen/src/dsl/transform/transform-path.ts::GroupLift`

Where the body of an enrich group-lift reference is, as the edit running now sees it.

- `name`: the lift's name. It is the reference's own name unless the caller passes another (see `groupLiftOf`).
- `scope`: the name the edit runs under (`wireWithLiftScope`).
- `body`: the body read from there, or `undefined` when there is none.
- `copy`: inside a copy, the request for the context's copy of the lift. `undefined` outside a copy.

A copy shares the lift with its source. So while `copy` is set, nothing writes the lift by name (`wireSetLiftBody`, `wireRenameLift`): such a write would reach the source.

### `packages/codegen/src/dsl/transform/transform-path.ts::groupLiftOf`

The `GroupLift` of a group-lift reference, or `undefined` when the reference has no name.

- Outside a copy, the body is the lift's own (`wireGetLiftBody`), and the scope is the lift's name.
- Inside a copy, the body is the context's copy of the lift (`wireCopyBody` of `reachedRule`), and the scope is the kind the copy is entered as.

This is the one place that says which body a reference names from where the edit runs. `editGroupLift`, `readGroupLift` and `enrichLiftArmOf` all go through it.

`name` defaults to the reference's own name. Only `enrichLiftArmOf` passes another: the lift that a renamed arm resolves back to (`wireLiftRenamedTo`), so that `wireRenameLift`'s one-kind-one-name check sees the lift.

A path edit does not map a renamed reference that way. The renamed reference names the rule registered under the new name, and the lift behind the old name is pruned. An edit written there would be lost, so the edit stays `edit-site-missing`.

### `packages/codegen/src/dsl/transform/transform-path.ts::readGroupLift`

Runs `read` on the body of a group-lift reference, in the lift's scope, as `editGroupLift` would see it, and returns true. When the reference has no name or no body, it runs nothing and returns false.

It writes nothing. A caller can inspect a lift before deciding to edit it (`relabelUniformFieldSet` does) and read the same body the edit will later write.

### `packages/codegen/src/dsl/transform/transform-path.ts::editGroupLift`

Edits the body of a group-lift reference in the lift's scope and returns the reference to use in its place.

- **Outside a copy**, a matched edit is stored under the lift's name (`wireSetLiftBody`, which credits the lift to the applying patch sites), and the reference comes back unchanged.
- **Inside a copy**, a matched edit goes into the context's copy of the lift (`enteredCopy`). The reference comes back pointing at that copy, shown as the lift's kind (`asLiftReference`). The source keeps its lift, and no patch site claims it.
- **An unmatched edit** writes nothing.

Throws `ApplyPathSkip` when the reference has no name or its body is missing.

### `packages/codegen/src/dsl/rule-patterns.ts::peelPrecs`

The precedence wrappers above a rule, outermost first, and the rule beneath them.
