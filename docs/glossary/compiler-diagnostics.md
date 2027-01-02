# `packages/codegen/src/compiler/diagnostics` — Function Glossary

Per-function reference for `packages/codegen/src/compiler/diagnostics/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---


### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::fromBodyPatternZeroMatch`

```text
/**
 * A `groups:` body-pattern entry that matched ZERO base-grammar positions.
 * The body-pattern mechanism's ONLY effect is structural replacement of
 * matching sub-trees — a zero-match entry means the hidden rule is orphaned
 * and the base positions it was meant to elevate stay flat (their slots
 * flatten into the parent, the repeat-over-multi-slot-seq violation). This
 * failure mode is otherwise SILENT: the grammar still compiles and gates can
 * hold while output regresses (the rust `attributed_parameter` wildcard-alias
 * incident, 2026-07-25).
 */
```

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::formatNamingEvents`

One `[naming]` line per automatic type-name rename, for the gen log.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::formatCompilerDiagnostics`

```text
/**
 * Sibling of {@link formatGrammarDiagnostics} for `CompilerDiagnostic`s —
 * kept alongside its natural relative in the same module rather than a new
 * one. `CompilerDiagnostic` has no `ownerKind`/`slotName` (those are
 * `GrammarDiagnostic`-only fields); reusing `formatGrammarDiagnostics` as-is
 * would print literal `-.-` noise, so this formats on `phase` instead.
 */
```

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::writeGrammarDiagnosticsJson`

Persists a diagnostics array to JSON, as `formatGrammarDiagnostics` and `formatCompilerDiagnostics` format one for stderr. It takes any `Diagnostic` and writes the array as-is, so `gen` can record an emit halt's blocking diagnostics beside the compile records. A later report merges the file into the unified validation report.

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::diagnoseSlotGrouping`

Reports the `content-collision` shape over the simplified rule map: a kind
whose body yields more than one unnamed `content` slot, which would share the
`_content` storage key (an unemittable ambiguity), so at least one needs a
`field()` name. Counted on the simplified rule, before `mergeSlotsByName`
folds the duplicate `content` slots into one and masks the collision.

All-text-shape kinds (`identifier`, `integer_literal`, `float`, ... whose
modelType is `pattern`) are skipped: their simplified rules hold unnamed
choices of patterns that all resolve to text, so no storage key collides.
`isAllTextShape` is the same predicate assemble.ts classifies `pattern` with.

Records are always blocking here. Accepted-floor exceptions are applied in
`collectGrammarDiagnostics` from the grammar's own `expectDiagnostics:`
declaration; this function has no grammar identity, so a kind-name check here
would except a same-named kind in any grammar.

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::diagnoseRepeatedSeqGrouping`

Reports the `multi-slot-nested-seq` shape over the link-phase rule map: a
`repeat`/`repeat1` whose element is a seq with two or more slots. Downstream,
the builders push the repeat's multiplicity onto each slot-bearing member and
splice the bare seq into its parent, so the slots become parallel arrays that
lose the per-repetition pairing. The check runs on link rules because that is
the last phase where the REPEAT(SEQ) structure still exists; flatten and
simplify have already dissolved it into attributes.

One record per owner kind, carrying the largest slot count found. The body is
seen through inline kinds (`buildInlinableKinds`), since the parser splices
them into the repeat. Silent positions: a kind's own body (it is the kind, not
a slot), `optional(seq)` (enrich's clause hoist owns that shape and the
multiplicity pushdown keeps its members paired), and seq choice arms (the
choice is one union slot). A repeat that link's `liftSeparators` turned into a
separated list no longer has a REPEAT(SEQ) and is silent too.

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::repeatedSeqSlotCount`

The largest slot count of any repeated multi-slot seq under `rule`, or `0`.
Recurses through seq, choice, optional and field; alias, token and leaf rules
end the search because their contents are not slots of the owner.

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::spliceBody`

Resolves a repeat's element through references to inline kinds, returning the
rule the parser actually splices in. `seen` stops a self-referential inline
kind from recursing forever.

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::countSlots`

```text
/**
 * Count the number of slots contributed by `rule`.
 *
 * This is the shared primitive for the slot-grouping diagnostic and any
 * future consumer that needs a count without building full `AssembledNonterminal`
 * records. Consumers must NOT re-derive terminality — call this function.
 */
```

```text
// ---------------------------------------------------------------------------
// Slot-counting primitives (folded in from the former compiler/slot-count.ts).
//
// The single source of truth for "how many slots does this rule contribute."
// Mirrors `collectSlots`' distribution semantics, built on
// `isNonterminalRuleType`. This diagnostic is the only production
// consumer, so the primitives live here rather than in a standalone file.
//
// Distribution table:
//   seq                       → recurse + sum members (distribute)
//   choice / symbol / supertype /
//   pattern / enum / repeat /
//   repeat1 / optional / field → 1 (slot boundary — one union/array/single slot)
//   variant / group / clause   → transparent — recurse into content
//   string / terminal /
//   indent / dedent / newline  → 0
//
// `choice`, `repeat`, `repeat1`, `optional`, and `field` each count as exactly
// ONE slot regardless of contents — they are slot BOUNDARIES, not transparent
// containers. A seq distributes across its members because seqs emit no slot.
// `variant` / `group` / `clause` are transparent structural wrappers; their
// content's slot count IS this node's slot count.
// ---------------------------------------------------------------------------
```

#### body

```text
// Distribute: the seq itself emits no slot; sum its members.
```

#### body

```text
// Transparent wrappers — their content's count is this node's count.
```

#### body

```text
// Everything else is either a slot boundary (nonterminal → 1) or a
// terminal (string / indent / dedent / newline / terminal → 0).
// `isNonterminalRuleType` is the one terminality predicate — do not
// re-derive it here.
```

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::countContentSlots`

```text
/**
 * Count the CONTENT slots a rule's body yields — UNNAMED nonterminal slots that
 * resolve to the generic `content` storage name (no `fieldName`, not a single
 * named parse kind). A node whose body yields >1 of these cannot emit (they'd
 * share the `_content` storage key) — at least one needs a `field()` name.
 *
 * Mirrors `countSlots`' distribution with two refinements:
 *   - A FIELD-NAMED seq is ONE named slot (its `fieldName` makes it a single
 *     slot); it is NOT distributed into (its inner unnamed slots belong to that
 *     named group, not the enclosing node).
 *   - Only slot boundaries that resolve to `content` count (single named kind →
 *     named by its kind, not `content`; a string literal inside a choice/optional
 *     /repeat IS a slot value and makes the boundary unnamed-multi → `content`).
 *
 * Counted on the simplified rule BEFORE `mergeSlotsByName` folds duplicate
 * `content` slots into one (which would mask the collision).
 */
```

#### body

```text
// A field-named seq is a single named slot — do not distribute. Only an
// UNNAMED seq distributes (sums its members' content slots).
```

#### body

```text
// Mirror collectSlots' CHOICE routing (same predicate, imported):
// an unnamed STRUCTURAL choice distributes into its arms and merges
// by name — it yields no content slot of its own, only whatever
// unnamed content its arms carry. A non-structural unnamed choice
// (a true union) stays a single slot boundary, counted below.
```

#### body

```text
// Arms are mutually exclusive and same-named slots merge across
// them (mergeChoiceArms), so the choice contributes the MAXIMUM
// of its arms' counts — two content slots within ONE arm still
// collide, one per arm does not.
```

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::isContentSlot`

```text
/** A slot boundary that resolves to the generic `content` storage name. A
 *  fielded slot (`fieldName` set) or an inlined-body slot (`inlinedFrom`
 *  set — see {@link RuleBase.inlinedFrom}, types/rule.ts) is never a
 *  content slot regardless of its kind profile: both already carry a
 *  meaningful name of their own (the field name; the fallback name
 *  `projectSlotNaming` derives from `inlinedFrom`), so grouping them under
 *  the generic content-slot count would double-count a slot this
 *  diagnostic's collision check already has a real name for.
 */
```

```text
// terminal — emits no slot
```

```text
// named slot
```

#### body

```text
// storageName is the single named kind iff exactly one named kind AND no
// unnamed value present; otherwise it falls back to `content`.
```

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::slotKindProfile`

```text
/**
 * The distinct named parse kinds a slot-boundary rule would expose, plus whether
 * it carries any unnamed value (literal / pattern / enum / anonymous token).
 * Mirrors `projectSlotNaming`'s storageName inputs at the rule level.
 */
```

#### body

```text
// string / pattern / enum / indent / dedent / newline / terminal / token
// — no named kind, contributes an unnamed value.
```

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::ownerKind`

```text
/** The kind that owns the rule containing the violation. */
```

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::slotCount`

```text
/** The slot count of the offending sub-rule (for multi-slot-nested-seq). */
```

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::proposal`

```text
/** Human-readable propose-promotion text for the author. */
```

### `fromSlotGrouping` — `canProceed` forwarding (`packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts`)

The producer's `canProceed` is forwarded verbatim. Both `SlotGroupingShape` codes, `content-collision` and
`multi-slot-nested-seq`, push `false` when they fire; a floor for either applies only at the gate.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::collectGrammarDiagnostics`

Maps assemble's records to grammar diagnostics, each with its code's intrinsic `canProceed`; floors are the
gate's business. `diagnoseParseKindCollisions` has one caller, the assemble-time resolution in `node-map.ts`, so
every `parsekind-noninjective` reaching here is an assemble-time collision and is forced to `canProceed: false`.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::fromParseKindCollision`

Forwards the producer's message, severity and `canProceed` verbatim, so the wording has one source.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::fromAssembleWarning`

Maps an assemble warning to a grammar diagnostic. A code in `BLOCKING_SHAPE_CODES` is an `error` with
`canProceed: false`; any other is a non-blocking `warning`.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::BLOCKING_SHAPE_CODES`

The assemble-warning codes that block (spec §3):

- `storagename-collision`;
- `nonterminal-separator-unstamped`, a zero-instance guard: any firing means a nonterminal separator reached the
  slot-value stamp path and would render as a hardcoded space (see `collect-slots.ts`);
- `unclassifiable-shape`, `union-slot-mixed-row` and `union-slot-unaddressable`, shapes collect-slots has no
  model for. It would otherwise fall back to structural recursion or keep the arms distributed, which is a guess
  about the node's shape. Each message names the form that resolves it;
- `union-slot-routed-repeated`: a repeated list whose elements mix slot topologies (a label-routed arm beside
  kind-routed arms) cannot be read in order. Enrich gives each label-routed arm of such a list a kind of its
  own, so a firing means an arm it could not mint; `variant(name)` on that arm resolves it;
- `kind-shape-mismatch` and `single-literal-choice`, which drop the kind.

`union-slot-routed` is deliberately absent: for a single value it reports the union-slot design's supported
routing (unnamed nonterminal arms, with any label-routed degenerate arms, in one kind-dispatched `content`
slot), not a fallback.

### `packages/codegen/src/compiler/diagnostics/alias-distributed.ts::diagnoseDistributedAliases`

Blocks a named alias over content tree-sitter applies the alias to member by
member: a sequence of two or more members or a repeat, reached through
precedence, `optional` and `field` wrappers, or through a rule the parser
inlines (the `SymbolSource`'s `isInlined`: tree-sitter substitutes its
body). The model would describe one node where the parser issues several.
It never looks through `token()`, which lexes as one token, or through a
hidden rule that is not inlined, which is a node of its own whatever its use
count.

Only named aliases are checked. An unnamed alias mints no kind, so there is
no single model node to be wrong about. The known unnamed case is
typescript's `predefined_type` arm `alias(seq('unique', 'symbol'),
'unique symbol')`.

### `packages/codegen/src/compiler/diagnostics/alias-distributed.ts::distributedShape`

The distributed shape an alias's content has, described for the message, or
`undefined` when the alias names one node.

### `packages/codegen/src/compiler/diagnostics/alias-distributed.ts::diagnoseMixedDisplayUnions`

An invariant guard, not a user-facing shape check: enrich
(`unaliasOverloadedDisplays`) resolves every display that would sit over both
a terminal and a nonterminal storage, so after enrich no display union holds
both. Members are classified by the `SymbolSource` (`isTerminal`: the
kind catalog evaluate predicted, which link asserts against the parser's),
and a literal member is a terminal by its own stamp
(`DisplayUnionMember.literal`).
A member that is neither a rule, an external nor a literal is reported
rather than defaulted, since defaulting would make the guard guess.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::HiddenTerminalSite`

One bare reference `hiddenTerminalNonliteralSites` finds: the rule that holds it and the hidden terminal it names.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::hiddenTerminalNonliteralSites`

The references that can lose text, judged on the grammar's own shape: an unaliased SYMBOL, in a non-terminal rule, to a hidden external or to a hidden rule that is one non-literal token (`isTerminalRootRule` and not `isLiteralOnlyRule`). An aliased reference is skipped, because the alias gives the text a node. So is a rule whose whole body is the reference, since that rule's own node carries the text. The one override-layer fact it reads is an external's layout role: an external declared `role(…, 'indent')` or `role(…, 'dedent')` (`RawGrammar.externalRoles`, `LAYOUT_ROLES`) is a zero-width sentinel with no text, so the declaration claims it. The stage grammars carry no roles, so their records name such externals, and the final grammar resolves them.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::LAYOUT_ROLES`

The external roles that mark a zero-width sentinel (the layout roles `indent` and `dedent`, and `sentinel`), which `hiddenTerminalNonliteralSites` never reports.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::hiddenTerminalNonliteralDiagnostics`

One blocking `hidden-terminal-nonliteral` record per `hiddenTerminalNonliteralSites` site, naming the owner and the hidden terminal (`details.target`). It runs on every stage's grammar. The override layer claims each enriched-stage record: a `visibleExternals:` entry that gives the external a visible node (rust `_block_comment_content`, typescript `_automatic_semicolon`), a rewrite that removes the bare reference, or a layout role. The final grammar must have none.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::optionalFlankFieldDiagnostics`

One blocking `field-optional-delimiter` record per authored-compound slot
with an optional leading or trailing delimiter (`optionalFlankSlots`),
owned by the kind and naming the slot and its optional flanks. The
resolving form makes the delimited list its own kind; floored, the flank
is off the factory surface and render keeps it as authored.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::undeclaredSeparatorDiagnostics`

One blocking `separator-default-undeclared` record per list separator site
no `options:` entry gives a default (`undeclaredSeparatorSites`, the
resolution the emitter reads), owned by the list kind and naming its arms.
The resolving form is an `options:` entry at the site's address; floored,
the separator is a required construction input. It registers no option; the
model's registration is `model/site-preferences.ts::registerOptions`.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::reservedMemberDiagnostics`

One `reserved-member-not-literal` warning per reserved-wordset member that `reservedWordset` cannot read as literal text and that names no token with a pattern (`hasPattern`). No builder can refuse a text it can neither spell nor match, so the member is named for the author to rewrite.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::triviaLineEndDiagnostics`

One blocking `trivia-line-end-undetermined` error per trivia kind whose `lineTerminated` is undetermined: an arm ends in an external token with no render rule. The remedy is to author the external's render-only rule in `grammar.smtree.ts` (the text it scans), which `lineTerminated` then reads like any token body. No grammar has one today.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::terminalRootDiagnostics`

One blocking `grammar-root-terminal` error when the grammar root is a terminal of the model (`isTerminalNode`): a choice of literals, a keyword or a single pattern. The root owns the edges around its items (its before and after sites, written at the two ends of a render), so it needs children for those edges to sit around; a terminal has only its text. The record names the root and its model type. The parser cannot flag this: tree-sitter always gives the start rule a non-terminal symbol, so the classification read is the model's. No grammar has a terminal root today.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::AssembledDiagnosis`

The front half's result kept with the grammar it diagnosed (`evaluated`, which still names the externals as the author wrote them) and the index in the grammar diagnostics where the surfaced compiler diagnostics begin (`surfacedCompilerAt`). A gate keeps it whether it passed or blocked, and a `GrammarDiagnosticError` carries it, so the surface side can add its records to a grammar the compiler already rejected.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::collectGrammarDiagnosticsForGrammar`

The front half of a compile over one evaluated stage: link, normalize and assemble, and the grammar diagnostics
they report. Right after assemble it registers the grammar's options on the model
(`model/site-preferences.ts::registerOptions`), so every diagnostic and every later pass reads one registration. It needs no parser tables and reads no generate output: the inline list comes from the evaluated
grammar itself (`RawGrammar.inline`). Links the evaluated grammar first; link collapses renamed rules itself and
returns the id tables it stamped (`LinkedGrammar.generatedIdTables`). The pass then collapses the evaluated grammar
the same way (`collapseRenamedRules`) and uses that grammar for the rest, returning it as `raw`, so the diagnostics,
link and the caller read one grammar. Link and assemble read one kind catalog
(`dsl/symbol-table.ts::kindCatalogOf`) over link's stamped tables: the parser's rows when id tables are passed,
else the predicted rows, which match the parser's on every field including the ids. Builds one `SymbolSource` from the predicted catalog, asked through
`dsl/symbol-table.ts::renameAwareSymbolSource` since the rules may still carry pre-rename names, for both alias
diagnostics. The caller guarantees the prediction built (the gate, or `diagnoseStage`); link asserts it
(`link.ts::assertPredictedKinds`). Records owned by a kind the grammar's own override orphaned are dropped
(`withoutOrphanedGroups`). The records the surface side adds after the compile (`emitters/surface/diagnostics.ts::renderAsEntryRecords`) are not among them: the result's `surfacedCompilerCount` is how many of its last records are the surfaced compiler diagnostics, which `compileGrammar` turns into the position (`Compilation.surfacedCompilerAt`) those records take.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::SURFACED_COMPILER_CODES`

The compiler-diagnostic codes the grammar diagnostics report as their own: the invalid refine config record
(`refine-config-invalid`) and the token-interior pass's `token-interior-unstructurable`
(a token whose interior the grammar addresses but the pass cannot structure), so they reach the generation gate. The kind-id stamp reports (`kindid-*`) stay compiler warnings
and feed the phantom-kind ratchet; they are not grammar diagnostics.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::UNEXPECTABLE_CODES`

The codes no `expectDiagnostics` entry may name: a grammar tree-sitter rejects (`dangling-internal-ref`, `unpredictable-symbol-table`) a config declaration that does not fit the grammar (`groups-config-invalid`, `refine-config-invalid`), a `rules:` or `renderAs:` declaration that contradicts the grammar (`rule-cause-missing`, `rule-cause-mismatch`, `render-only-not-external`, `vocabulary-replaces-upstream`, `vocabulary-serves-unwitnessed`, `vocabulary-serves-unrelated`), a definition of a name enrich mints for the whitespace vocabulary (`whitespace-mint-collision`), and a conflict the grammar authors or the derivation cannot settle (`conflict-authored`, `conflict-unresolvable`, `conflict-resolutions-stale`), dynamic precedence reshaping lost (`conflict-dynamic-precedence-lost`), a receiver claim the lead derivation refuses (`lead-refused`), an `eof()` anywhere but last in the start rule or inside a token (`eof-not-last`, `eof-in-token`), an `expectDiagnostics` entry that matches no raised record (`expect-diagnostics-stale`), a kind with two slots of one storage name (`storagename-collision`, which a `field()` patch names apart; only an explicit `--allow-diagnostic` run keeps the last of them), an empty choice, which tree-sitter and semmetree read differently (`empty-choice`), a portable table entry no read or build can apply (every code in `REFUSED_PORTABLE_CODES`), and a shape enrich rewrites that reaches the model as written (every code in `dsl/enrich-shapes.ts::ENRICH_SHAPES`). Each is fixed at its cause, never accepted. The debt codes `rule-reauthored-without-cause` and `patch-without-cause` stay floorable.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::unexpectableExpectEntries`

One blocking `expect-diagnostics-invalid` record per `expectDiagnostics` key in `UNEXPECTABLE_CODES`, so an entry that could never take effect is reported rather than silently ignored.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::GrammarDiagnosticError`

The gate's rejection. `diagnostics` are the blocked records; `records` are every record the gate saw, so the
preflight can persist the whole set to `grammar-diagnostics.json` when the compile stops.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::assertGatePasses`

Throws `GrammarDiagnosticError` when `blockedRecords` is non-empty. `compile.ts::diagnoseGrammar` applies it twice:
before link over the evaluate-time records, and after assemble over the shape records. `allow` is the caller's
override (`--allow-diagnostic`, or a confirmed interactive run).

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::predictionFailed`

Whether evaluate's catalog prediction failed for this grammar, which means tree-sitter rejects it.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::predictionRecords`

The records for a failed catalog prediction: one `dangling-internal-ref` per name the grammar references that
names no rule and no external, or one `unpredictable-symbol-table` when the failure names none. A catalog that
was predicted still yields one `kind-key-collision` per key two parser symbols derive (`KindKeyCollision`),
naming both; the second symbol has no kind, so semmetree cannot model it. Both block and
neither is expectable. This is how an upstream grammar tree-sitter rejects is reported, as a record rather than a
throw; the hydrate-time unresolved reference in `assemble.ts::hydrateValues` is a separate invariant.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::evaluateRecords`

The records answerable from the evaluated grammar alone, before link: the prediction records, `eof-in-token` and `eof-not-last`, the
`expect-diagnostics-invalid` entries, evaluate's own events (`body-pattern-zero-match`), `empty-choice` (`emptyChoiceRecords`), `flagged-pattern` (`flaggedPatternRecords`), and the diagnostics recorded while the grammar was evaluated (`RawGrammar.layerDiagnostics`), each dropped when it names an orphaned synthetic group (`RawGrammar.orphanedSyntheticGroups`).

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::diagnoseStage`

Every grammar diagnostic of one evaluated stage, ungated: `evaluateRecords`, then the front half's records when
the prediction built, with the collapsed grammar's rule catalog so a record's owner resolves to its root rule id.
The evaluation stages (`stage.ts::diagnoseEvaluationStage`) use it, and through them the `grammar-diagnostics` tool's `--stage` inspection. It is not the final gate: that is `compile.ts::diagnoseGrammar`.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::withoutOrphanedGroups`

Drops records owned by a dead enrich mint (`RawGrammar.orphanedSyntheticGroups`, the rules enrich added that the wired grammar never reaches):
it never occurs in a parse, so a record about it is phantom whatever its code.

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::module`

Propose-promotion diagnostics for the invariant "a slot never contains
multiple slots; a multi-slot substructure must be a group". Two shapes, each
checked in the phase where it is still visible:

- `multi-slot-nested-seq` (`diagnoseRepeatedSeqGrouping`, link rules): a
  repeat over a multi-slot seq. Proposes a visible `groups:` registration so
  each repetition becomes one group node.
- `content-collision` (`diagnoseSlotGrouping`, simplified rules): more than
  one unnamed `content` slot in a kind. Proposes a `field()` name.

The records are diagnostics only and never drive codegen. They reach the
console during regen and the persisted grammar-diagnostics.json.

### `packages/codegen/src/compiler/diagnostics/slot-grouping.ts::SlotGroupingShape`

```text
// All-text shape predicate: `isAllTextShape` is imported from assemble.ts (the
// SAME predicate that classifies modelType === 'pattern'). DRY — no mirrored copy
// that could drift (the REPEAT1 case lives in exactly one place). Used to suppress
// content-collision false-positives on pattern kinds (identifier, float, …), which
// have all-text simplified rules and emit no structural slots.
```

```text
// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------
```


### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::PROVOKING_CODES`

Which upstream diagnostic codes justify each `reauthored` cause. A code
counts on the rule it names (`ownerKind`), whether or not it blocks yet, so the
judgement does not depend on which shape codes have been flipped to blocking.
The table lists only codes the enriched stages are observed to report:
`'alias-shape'` has the
alias codes, the four collect-slots shape codes and
`hidden-terminal-nonliteral`, a visible rule over a hidden terminal the model
can't read, which an alias restructure clears (C#'s `identifier` over its
hidden word, python's `string_content` over its external). An `'alias-shape'`
rule no code provokes lands on its grammar's
`rule-reauthored-without-cause` floor, named per rule, and leaves it when a
detector for its shape lands. `kindid-unstamped-anon-literal` is deliberately absent: the
enriched stage has no generated parser, so it fires on every anonymous literal.
`content-collision` and `storagename-collision` are absent too: a `field()`
patch resolves them, so they are patch-site provocations, not rule causes.
The witnessed causes (`WITNESSED_CAUSES`) have none, for a different
reason: no diagnostic provokes them, their witnesses are their justification
(`judgeWitnesses`).

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::judgeWitnesses`

The loop every witnessed cause shares. A declaration without witnesses, or with
an empty array, is a `rule-cause-mismatch`: grammar files are not type-checked,
so the non-empty tuple type alone does not hold it; otherwise each witness is judged in order, and the first
that fails is the `rule-cause-mismatch`, naming its index and text. The
mismatch message ends with the cause's own requirement, which the caller states,
and opens with the config section the declaration sits in (`Section`).

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::Section`

The config section a judged declaration sits in, `rules` or `reserved`. It opens every message the witness judge
writes, so a reserved set's verdict names `reserved: '<set>'` where a rule's names `rules: '<rule>'`.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::judgeOtherKindWitnesses`

Judges a rule declared `reauthored('accepts-other-kind', witnesses, body)`. The
claim is that the upstream rule accepts a form that is always another kind. It
holds, as far as rules alone can show, when the upstream rule of this name and
the upstream rule of each witness's kind both derive that witness's form
(`derivesForm`): the two rules overlap on it. Anything less is
`rule-cause-mismatch`, naming which rule fails to derive it. Which of the two
the parser picks is not checked here: upstream's parser is the ground truth for
which rule wins, and a test parses every declared witness text with it. The same form derivation verifies `semantic-gap` witnesses against their one upstream kind; this cause requires a stated language meaning and semantic construction regressions, because the grammar alone cannot prove that meaning.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::derivesForm`

Whether a rule can produce a sequence of literal tokens and symbols. A string
matches its literal; a symbol matches an item naming it, and a symbol the caller
expands is also followed into its own body. By default only hidden symbols
(leading underscore) expand, since they leave no node of its own. The grammar's
word symbol also matches a string item its word matcher accepts
(`RawGrammar::wordMatcher`), so a form can spell the text a word reads
(`let fn = 1;`), unless that text is in the reserved set of the word's context.
The matcher reads the word's whole text, which a walk of its body cannot do
where the word is a token of one-character patterns, as upstream typescript's is. The context is the innermost `reserved()` around
the word in the rule being followed, else the global set. The canonical rules
carry it as a `reservedWordsets` annotation on whatever node it wrapped, and it
applies from that node down; a symbol's body starts
again in the global set, as tree-sitter's lexer does: a wrapper reaches only the
words written inside it, never one inside a rule it references. The caller names
the judged rule rather than passing its body, so a witness whose kind is the
word itself reads its one text in the global set too: csharp's upstream word is
a hidden token under the visible `identifier`, and its witness names
`identifier`. Sequences, choices, optionals and repeats are followed; fields,
aliases and tokens are transparent; `EOF` and `BLANK` match nothing and end where they start. Recursion is solved as a least fixed
point. A rule re-entered at the same position yields what it has reached so
far, and passes repeat until no rule reaches a new end. So a left-recursive rule
is recognised in full, and the answer is exact in both directions. That matters
for the checks that need a form not to be derived. Each rule-and-position entry
only grows, up to the form's length, so the passes terminate.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::GrammarRules`

A grammar's rules by name. The gate reads two such records. The upstream rules,
as evaluated before any semmetree change, are the raw stage. The authored rules are
the evaluated grammar's own, with `rules:` applied. Witnesses that claim what
upstream derives are judged against the upstream rules. Only
`'accepts-invalid-syntax'` and `'ruled-narrowing'` also read the authored rules, to show the authored
body no longer derives the excluded form.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::WordGrammar`

What a derivation reads from a grammar: its rules, its word rule, its word matcher (`RawGrammar::wordMatcher`) and its reserved sets. The upstream side is the raw
stage, with upstream's own sets; the authored side is the evaluated grammar, whose sets are the ones its config
declares, or its base's when it declares none.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::derivationOf`

One side's `Derivation`: the grammar's rules, which symbols expand, the word and its matcher, and each reserved set's words. A set's
words are its string members and the members naming a rule whose body is a string (`dsl/symbol-table.ts::reservedWordset`);
a member with no literal text refuses nothing here, and `reserved-member-not-literal` reports it.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::isNarrowing`

Whether a cause is one of the two narrowing causes `judgeNarrowingWitnesses` judges (`NARROWING_JUSTIFICATIONS`).

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::judgeReservedSet`

Judges a reserved set the grammar's config declares with a cause. A set narrows what the word reads, so its cause
must be a narrowing one (`isNarrowing`), and each is judged as a narrowing rule's is: the witness's rule upstream
derives the form, with upstream's sets. The authored rule of that name must derive it with upstream's sets too, and
must not once this one set is applied over them, so a form another set or the rule itself refuses proves nothing about
this one. A set
declared `vocabulary`, or with a cause that does not narrow, is `rule-cause-mismatch`; one declared reauthored with no
cause is `rule-cause-missing`, as a bare set that does not restate upstream's is (`restatesUpstreamSet`).

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::judgeNarrowingWitnesses`

Judges the witnesses of a narrowing cause, `'accepts-invalid-syntax'` or
`'ruled-narrowing'`. The claim is that upstream accepts a form the language's
productions exclude, or the maintainer ruled out, and the authored rule does
not. For each witness:
- it must state its cause's justification (`NARROWING_JUSTIFICATIONS`): the
  excluding `production`, or the `ruling`, which must state its constraint in words (`statesInWords`);
- the upstream rule named by its `kind` must derive its `form`;
- the grammar must author a rule of that name, and that rule must not derive
  the `form`;
- for a reserved set, that rule must derive the `form` without the set
  (`withoutSet`).
The authored check also follows every rule semmetree added, hidden or not (any rule
upstream does not declare). An authored body that moves the excluded form into
a minted variant still accepts it, so it counts as deriving it. Upstream's own
symbols stay items, as in the upstream check. A failure on any of these is a
`rule-cause-mismatch`. Rules alone cannot show
what the built parser does, so the reauthor-witness test parses every witness
text with both parsers. Upstream's must accept it. Semmetree's parses the text
between two valid statements of the grammar and must report an error. Every
error must lie within the witness's text, and both surrounding statements must
parse clean, so a recovery that swallows a neighbour fails.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::isWitnessVerified`

Whether the gate verifies every cause of a rule's declaration by witness, each one in `WITNESSED_CAUSES`: `'accepts-other-kind'`, `'semantic-gap'`, `'rejects-valid-syntax'`, `'accepts-invalid-syntax'` and `'ruled-narrowing'`. A declaration with no cause is never verified, though "every cause" would hold of it vacuously. `'semantic-gap'` additionally requires the witness kind to equal the unchanged upstream parser kind and a nonempty language meaning; semantic construction regressions provide evidence beyond the grammar-form check. `unverifiedRuleNames` reads it to tell a verified correction from debt, for a declaration and for the rules that reach a vocabulary helper.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::authoredRuleNames`

The rules a grammar authors in `rules:`, with a declared cause or without one. The diagnostic records and the dynamic-precedence check read the same set.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::diagnoseRuleCauses`

Judges a grammar's hand-authored departures against its enriched stage's records. They are evaluate-time
records, so the gate checks them before link. A grammar that departs from its
upstream in no rule or patch has no stages; it is judged only for whitespace
collisions, which need none.
Both sides are compared by authored names: `compileGrammar` passes the
evaluated grammar, not the one `collectGrammarDiagnosticsForGrammar` returns,
because with generated id tables that one has hidden rules and `renderAs:`
keys collapsed to their display names, while the enriched stage (no id
tables) never collapses. Every code it emits blocks, and every message names
the declaration or deletion that resolves it:

- `whitespace-mint-collision`: a name enrich mints for the whitespace
  vocabulary that the grammar also defines, stamped where it is found
  (`WhitespaceCollision`): a `visibleExternals:` key naming a minted member
  (delete the entry), or an upstream rule named `_layout` or a member
  whose definition differs from the minted one. The minted definition wins in
  both, so the tree-sitter build still completes; this record stops the
  compile. Judged without the enriched stage.
- `rule-cause-missing`: a `rules:` entry with a bare body, judged without the
  enriched stage, a `reauthored` entry that declares no cause, or a bare
  reserved set that does not restate upstream's (`restatesUpstreamSet`).
- `render-only-not-external`: a `renderAs:` key that names none of the
  grammar's externals, as its evaluated externals list spells them: an
  upstream external and one a grammar layer appends both pass, and a
  parser rule is refused.
- `vocabulary-replaces-upstream`: a `vocabulary` entry named like an upstream
  rule.
- `rule-cause-mismatch`: a cause of a `reauthored` entry (each is judged on
  its own) that is not a cause, on a
  name upstream does not declare, or whose upstream provocations all belong to
  other causes.
- `rule-reauthored-without-cause`: a `reauthored` entry no `PROVOKING_CODES`
  code provokes. Floorable; the floor applies at the gate.
- `vocabulary-serves-unwitnessed`: a helper serving a rule that is not a
  `reauthored` rule every cause of which is witnessed (`servingVerdicts`).
- `vocabulary-serves-unrelated`: a helper serving a rule its body does not
  reach, directly or through another helper serving that rule.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::judgeVocabulary`

`vocabulary-replaces-upstream` for a `vocabulary` entry upstream also
declares, else nothing.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::WHITESPACE_COLLISION_MESSAGES`

The `whitespace-mint-collision` message for each collision site: a `visibleExternals` key is deleted by its author, while an upstream definition is replaced by the minted one.

## `packages/codegen/src/compiler/diagnostics/rule-causes.ts::judgeReauthored`

The judgement of one cause of a `reauthored` entry (`diagnoseRuleCauses` judges each on its own): the cause must be a `PROVOKING_CODES` key (grammar files are unchecked, so an unknown cause reaches here and is `rule-cause-mismatch` naming the valid causes), the name must be an upstream rule, some
`PROVOKING_CODES` code must fire on it upstream, and one of those codes must
belong to the declared cause. A witnessed cause is judged by its witnesses
instead: `judgeOtherKindWitnesses`, `judgeValidSyntaxWitnesses` or
`judgeNarrowingWitnesses`. `judgeValidSyntaxWitnesses` judges the two causes
about valid syntax: either witness's `kind` must be a rule upstream declares;
upstream's parser must read a `'rejects-valid-syntax'` witness's text with an
error, and a `'misreads-valid-syntax'` witness must name
`read`, a rule upstream declares other than `kind`, or `nodeText`, the text of a
node of `kind` that its own text holds at one place, and never both. A misread's form may be one
upstream derives, as it is when precedence alone picks the other tree, so the
gate does not judge it. The witness test checks the text against both parsers:
both parse it without error, and in a pre-order walk of each tree the
first node that is `kind` or `read` is `read` in upstream's tree and `kind` in
the grammar's own parser's, and the two overlap in the text, so they are one
occurrence. Both trees may hold both kinds, nested the other way round.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::NARROWING_JUSTIFICATIONS`

The justification each narrowing cause's witness must state, the reason a witness without it fails, and whether it must state its constraint in words (`inWords`, judged by `statesInWords`): `production` for `'accepts-invalid-syntax'`, the excluding production's name; `ruling` for `'ruled-narrowing'`, the ruling's constraint in words.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::NarrowingCause`

The causes `judgeNarrowingWitnesses` judges: the keys of `NARROWING_JUSTIFICATIONS`.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::unverifiedRuleNames`

The `rules:` entries the hand-written rule ratchet counts, sorted: every undeclared rule, every `reauthored` rule the gate does not verify, and every `vocabulary` rule it does not verify.

- **A reauthored rule** is verified when every cause is witnessed (`isWitnessVerified`).
- **A serving helper** (`vocabulary({ serves }, body)`) is verified when its `ServingVerdict` is witnessed and linked, and only then: it is explained by the reauthoring it serves, so what else reaches it neither keeps nor gives its verification.
- **Any other helper** is verified by the rules reaching it. Those are found by walking up the evaluated references (`RawGrammar.references`) from the helper to its referrers. The walk passes through the rules semmetree minted (any rule upstream does not declare and the grammar does not author: a variant, a copy, a lifted helper) and stops at the first authored or upstream rule on each path. A copy semmetree minted counts, for a reference its source makes too, as the rule it copies (`dsl/automatic-variants.ts::copyBaseOf`), so the walk stops there when that rule is authored or upstream. A reference only the copy makes was put there by the rule that edits the copy, so the walk goes on to the rules that reach the copy. A copy the grammar authors as its own `rules:` entry counts as itself. The helper is verified when there is at least one such rule and every one is a verified reauthoring or a verified helper (a fixed point that only removes). A helper an upstream rule or an unverified declaration reaches stays counted, and so does one no rule reaches.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::statesInWords`

Whether a ruling states its constraint in words: it cites no numbered planning reference anywhere, and outside its backtick code spans (`CODE_SPAN`) it holds a word (`WORD`, two or more letters) and no requirement id. A code span is syntax the constraint quotes, so a ruling can name an identifier such as `R11` in backticks; backticks never hide a planning reference, and a ruling that is only code holds no word. A numbered language concept is written without `#` (capture group 1, or its syntax quoted as `\1`, never group #1), since nothing in the text tells `#1` from a citation; for the same reason a verb shaped like a plural artifact name before a number reads as a citation (the parser plans 3 passes), and the ruling rewords it (the parser makes 3 passes). A planning reference is a `#` and a number, or a planning artifact named and numbered, in any case: PR or pull request (or pull-request), ADR, spec or specification, plan or task, each also plural, then optionally `no.` or `number`, then the number after any spaces, `#`, `:` or `-` (`PLANNING_REFERENCE`: `PR-137`, `PR #45`, `ADR-0009`, `spec 026`, `plan 3`, `task 8`, `#45`), or a requirement id, a capital `R` and digits (`REQUIREMENT_ID`: `R11`). A reference rots once its artifact is archived or renamed, and a bare number states nothing, so the witness has to say the constraint itself. `judgeNarrowingWitnesses` asks it of a `ruled-narrowing` witness's `ruling` (`NARROWING_JUSTIFICATIONS`); an `accepts-invalid-syntax` witness names a production, so it is not asked.

### `packages/codegen/src/compiler/diagnostics/patch-sites.ts::labelPatchSites`

Labels each patch site from the diagnostic records. A site is `resolving` when wire resolves some record the
enriched stage raised and credits the site with it (`DiagnosticRecord.resolvedBy`); it claims those records'
codes. Otherwise it is `authoring` and claims nothing. The credit is path-blind: a site is credited with every
record owned by its owner kind or by an enrich lift it rewrote or renamed, so an authoring `field()` on an owner
wire otherwise repairs also reads as resolving. Only `diagnosePatchSites` acts on the labels, and it judges
`rule()` sites alone. Records of every code count, blocking or not: `content-collision` and
`storagename-collision` among them, since a `field()` patch resolves them.


### `packages/codegen/src/compiler/diagnostics/patch-sites.ts::diagnosePatchSites`

`patch-without-cause` for every `rule()` site labelled authoring: a
`rule(name, body)` placeholder can only be justified by an enriched-stage record wire resolves, so one
credited with none resolves nothing. It blocks;
a floor for it applies at the gate. Authoring
forms (`field`, `variant`, `alias` used to name) are never judged.

### `packages/codegen/src/compiler/diagnostics/patch-sites.ts::sameSite`

Whether a credited patch names the site: same owner kind, path and form.

### `packages/codegen/src/compiler/diagnostics/diagnostic-records.ts::DiagnosticRecord`

One record per key `(code, owner root rule id, slot name)`, folded over the raw, enriched and final stages.
`ownerKind` is the owner's name in the latest stage that raises the key, since a catalog rename changes the name
but not the root id. `ruleProvenance` says where the owner kind comes from: `upstream` when the raw stage
declares it, `enrich` when only the enriched stage does, `wire` otherwise. `resolved` means the final stage no
longer raises the key. `resolvedBy.stage` is `enrich` when the enriched stage already dropped it, with an empty
`by` because nothing names the enrich pass; it is `wire` when the enriched stage still raised it, and `by` then
lists the `rules:` entries and patch sites credited with it.

### `packages/codegen/src/compiler/diagnostics/diagnostic-records.ts::deriveDiagnosticRecords`

Folds the stage diagnoses and the final stage's records into `DiagnosticRecord`s, one per key, in first-seen
order (raw, then enriched, then final). The final stage is `evaluateRecords` plus the front half's records of
the compiled grammar, the same composition `diagnoseStage` makes; the rule-cause and patch-site records are
about the departure itself and stay out.

### `packages/codegen/src/compiler/diagnostics/diagnostic-records.ts::keyedDiagnostics`

One stage's records by key; a record with no owner has no key and stays out.

### `packages/codegen/src/compiler/diagnostics/diagnostic-records.ts::ownerRootId`

A record's owner as a root rule id: the owner of its stamped `ruleId` when it has one, else its owner kind
looked up in the stage's catalog, else the id `createRuleId` mints for that name. The last case is a record
raised before link, whose owner kind is still its source name, so it is the id link would mint.

### `packages/codegen/src/compiler/diagnostics/diagnostic-records.ts::claimantsOf`

What wire resolved a key with: the `rules:` entry named like the owner, and every patch site on the owner or
whose `PatchSite.lifts` holds it. The lift writers record that evidence; nothing here matches names across
kinds.

### `packages/codegen/src/compiler/diagnostics/conflicts.ts::UnresolvableReason`

Why a conflict derivation stopped without converging, as `transpile/derive-conflicts.ts::DerivationResult` reports it.

### `packages/codegen/src/compiler/diagnostics/conflicts.ts::conflictRecords`

The evaluate-time conflict records of a grammar a layer pass built, from its derivation records:

- one informational `conflict-resolution` per resolution the grammar imported, base then bound, with the resolution, the policy step, the source chains and the conflict it settled, so every conflict a grammar declares has a reviewable reason;
- one informational `conflict-unnecessary-upstream` per conflict set upstream declared that no resolution's upstream sources (`dsl/conflict-resolutions.ts::upstreamSourcesOf`) equal, base or bound: the reshaped grammar never reports it;
- one informational `conflict-unnecessary-bound` per bound set that a base set, under its bound names (`dsl/bind.ts::boundNameOf` over the grammar's `renamedFrom`), already declares: the bound grammar carries that set already, so the bound derivation should never have needed it;
- a blocking `conflict-authored` when the config has a `conflicts` block. Every conflict is derived, so an authored list is never applied; blocking it keeps a grammar from carrying a list that silently does nothing.

A grammar without derivation records has none.

### `packages/codegen/src/compiler/diagnostics/conflicts.ts::conflictUnresolvableRecord`

The blocking `conflict-unresolvable` for a derivation that stopped: its reason and the tree-sitter report that stopped it. The conflict driver writes it as the package's grammar diagnostics and stops the regen.

### `packages/codegen/src/compiler/diagnostics/conflicts.ts::conflictStaleRecord`

The blocking `conflict-resolutions-stale` for saved resolutions that carry the current grammar hash but failed to generate, with the conflict report or the build error: the file was edited by hand or the hash misses an input of the derivation. The conflict driver writes it as the package's grammar diagnostics and stops the regen.

### `packages/codegen/src/compiler/diagnostics/dynamic-precedence.ts::contains`

Whether every upstream value is among the landed values, counting repeats: a multiset inclusion, so extra landed values pass.

### `packages/codegen/src/compiler/diagnostics/dynamic-precedence.ts::dynamicPrecedenceRecords`

Checks that upstream's `prec.dynamic`, its own tie-breaker between the parses its conflicts allow, survives reshaping. It reads, for every upstream rule that has values or received some, upstream's values and the values that landed on it (`dsl/wire/derivation-records.ts::dynamicPrecedenceBySource`):

- when the rule, or a rule its values landed on, is authored in `rules:` (`rule-causes.ts::authoredRuleNames`), any difference is an informational `conflict-dynamic-precedence-authored`: the author stated the rule, so the change is theirs, recorded with both values;
- otherwise an upstream value missing from what landed is the blocking `conflict-dynamic-precedence-lost`, which cannot be expected away. Added values are never an error.

### `packages/codegen/src/compiler/diagnostics/catalog-coverage.ts::catalogCoverage`

Checks the model's slots against the parser's kind catalog, the ground truth `tree-sitter generate` issues. It walks every arm of every model slot and returns two lists of sites, `{ ownerKind, slot, arm }`:

- `unresolvedArms`: arms with no catalog kind. A node arm has none when its `storageKindId` is missing from `nodeByKindId` or it points at an unresolved ref. A terminal arm has none when it carries no `resolvedKindId`. These are inline unnamed patterns and non-string `token(…)` bodies that tree-sitter compiles to aux tokens, which have no symbol of their own.
- `hiddenPublicArms`: node arms whose parser symbol is hidden in `ts_symbol_metadata` (the catalog row's `hidden`) yet stays on the surface (`surfaceHidden` false). Visibility comes from the parser, never from a leading underscore: tree-sitter marks a hidden rule visible once every use is aliased, and such a kind is public under its own name.

Supertype arms are skipped, since a supertype is a union declaration with no symbol. So is every slot of a `lexedInterior` compound, whose interior is one parser token by construction.

`__tests__/catalog-coverage-ratchet.test.ts` holds `unresolvedArms` to shrink-only per-grammar ceilings, and holds `hiddenPublicArms` and `auxTokenKinds` to none.

### `packages/codegen/src/compiler/diagnostics/catalog-coverage.ts::CatalogCoverageSite`

One site `catalogCoverage` reports: the owner kind, the slot and a label for the arm.

### `packages/codegen/src/compiler/diagnostics/catalog-coverage.ts::auxTokenKinds`

The catalog's anonymous auxiliary tokens: rows that are both `aux` and `terminal`. After the text-token mint (`dsl/rule-transforms.ts::mintInlineTextTokens`, run by enrich) there should be none, because each inline pattern or non-literal token has a visible kind of its own. The one exemption is structural: when named rules share one identical token body (`isTerminalRootRule`, `tokenBodyKey`), tree-sitter compiles that body to one auxiliary token named `<first rule>_token1`, and each rule keeps a kind id of its own (regex `posix_class_name` and `flags`). Link reports what remains as `aux-token-in-catalog`.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::MisplacedToken`

A fixed token, the side of a slot it sits on in the rule, and that slot: a token the template writes somewhere else but not beside that slot (`positionedDroppedLiterals`), or a list slot's separator that the rule puts before its first item (`before`) or after its last (`after`) and the slot's list view does not write there. `undecided` replaces the claim when the check's case budget ran out before it could tell: the budget and the number of slots the template tests.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::DroppedTokens`

A kind, the literal tokens its template neither writes nor seats in a slot, and the tokens it writes only away from the slot they sit beside.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::fromDroppedTokens`

The blocking `dropped-token` error for one kind: the tokens lost by its render, the tokens it writes but not beside their slot, and the remedy, a named wrapper for the token in patches so it becomes a slot. Generation stops on it unless `dropped-token` is allowed. It is raised once the templates are emitted, because the template is the only place the loss is visible.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::HelperSlotRead`

A kind whose template names a slot that only a field of a hidden helper it inlines holds: the kind, the slot, and the helper's storage name.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::fromHelperSlotRead`

The blocking `slot-through-hidden-helper` error for one such read, naming the kind and the slot. A render body is generic over the kind's own fields trait, so it cannot reach a field of the helper, and the slot would render as absent. The remedy is to name the slot as a field of the kind itself. Generation stops on it unless `slot-through-hidden-helper` is allowed.
### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::expectationsInEitherSpelling`

The grammar's `expectDiagnostics` with each kind listed under both its base name and its bound name. A grammar declares its expectations in base names, and a diagnostic may name the kind either way, depending on whether it is raised before or after the grammar bindings rename it. A grammar with no renames keeps its expectations as written.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::writeDiagnostics`

Prints diagnostics by severity: info goes to stdout, and warning, error and fail go to stderr, each side formatted once with the given formatter. A side with nothing to print writes nothing. A quiet regen keeps a successful child's stdout to itself, so this is the line between what it hides and what it shows.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::eofDiagnostics`

One blocking record per rule `dsl/eof-placement.ts::eofPlacements` refuses, naming the rule as `ownerKind`, with `details` holding the rule (`kind`), the start rule (`start`) and both placements. A rule with an `eof()` in a token gets `eof-in-token`, the more specific mistake: a lexical token cannot match the end of input, and tree-sitter's DSL forbids the shape, so the record refuses it at evaluate (`evaluateRecords`) rather than leaving it to the parser generator. Any other refused rule gets `eof-not-last`: an `eof()` is legal only last in the start rule, where it changes nothing because the start rule always runs to the end of the input. Neither code can be expected (`UNEXPECTABLE_CODES`).

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::fromMissingParserTables`

The `missing-parser-tables` record: a generated grammar's package has no parser.c to read its id tables from. It names the path and the `gen` command that writes it. It cannot proceed, and `loadPackageIdTables` throws it directly rather than through the gate, so no `--allow-diagnostic` can waive it.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::staleExpectEntries`

One blocking `expect-diagnostics-stale` record per `expectDiagnostics` entry (a code and a kind) that no raised record matches, in the authored spelling or the bound one. An entry floors a record only by matching it, so an entry that matches nothing floors nothing today and would hide the diagnostic if it came back. `judged` names the codes a caller has every record of. The surface runs it (`emitters/surface/diagnostics.ts::placedAt`) for every code but the portable table's once the full record set of a compile is known: the stage, patch-site and collected records with the surface's own records (`render-as-entry-missing`, interior backtracking) spliced in, so an expectation of a code only the surface raises is met, not stale. `generate.ts::generate` runs it for the table's codes (`PICK_DIAGNOSTIC_CODES`) once the table is built. The code is unexpectable (`EXPECT_DIAGNOSTICS_STALE`).

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::REFUSED_PORTABLE_CODES`

The pick diagnostic codes that stop generation: `portable-pick-undecided`, `portable-presence-unflagged`, `portable-preset-stepless`, `portable-wrapper-seats-differ`, `portable-claim-unread`, `portable-kind-uncaptured`, `portable-modifier-unwritten`, `portable-slot-undeclared` and `portable-slot-unread`. Each names a path whose build would take one of two kinds by their order, since no test picks between them, a table entry that no read or build can apply, a claim no read reaches (`routes.ts::unreadClaims`), or something a read and build would lose: a kind a captured slot holds and no capture takes (`routes.ts::uncapturedKinds`), a modifier the read tests and no builder writes, a slot read under a name the path doesn't have in the features the language composes, or a slot the vocabulary requires that a claim neither reads nor states empty. So `generate.ts::generate` raises it as an error with `canProceed: false`; every other pick diagnostic is a warning. `UNEXPECTABLE_CODES` holds them too, so no grammar's `expectDiagnostics` can silence one for good. A one-run `allowDiagnostics` still lets a run through, as for every refused code, and that run's table holds the entry no read or build can apply.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::FLOORED_PORTABLE_CODES`

The pick diagnostic codes that stop generation unless the grammar floors the kind: `portable-kind-unclaimed`. `generate.ts::generate` raises each as an error with `canProceed: false` and gates the table's records with the grammar's `expectDiagnostics`, so an entry floors one kind, and a floor whose kind a claim now reads is stale and stops the run. The floor list falls kind by kind and never grows unnoticed.

### `packages/codegen/src/compiler/diagnostics/grammar-diagnostics.ts::EXPECT_DIAGNOSTICS_STALE`

The code `staleExpectEntries` raises for an `expectDiagnostics` entry no record matches. It is unexpectable (`UNEXPECTABLE_CODES`): an expectation cannot floor the record that says an expectation is stale. The surface computes these records over the full list (`emitters/surface/diagnostics.ts::placedAt`) and drops any of this code already in the list first, so placing a list twice raises each once.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::PROVOKING_CODES::accepts-invalid-syntax`

The cause code for a rule that accepts invalid syntax.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::PROVOKING_CODES::accepts-other-kind`

The cause code for a rule that accepts another kind's syntax.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::PROVOKING_CODES::alias-shape`

The cause code for a rule whose alias has the wrong shape.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::PROVOKING_CODES::rejects-valid-syntax`

The cause code for a rule that rejects valid syntax.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::PROVOKING_CODES::ruled-narrowing`

The cause code for a rule that narrows a kind by rule.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::PROVOKING_CODES::semantic-gap`

The cause code for a rule with a gap in its semantics.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::RuleCausesInput`

The input the rule-causes diagnostics read. `raw` carries, when the caller has them, the references and stages the serving verdicts read (`servingVerdicts`), so the gate and the ratchet judge from one derivation, and the reserved sets' causes. `upstream` and `authored` are the two grammars the witnesses derive in (`WordGrammar`). `upstreamParser` is upstream's parser, built from `.smtree/upstream.wasm`, which reads each `'rejects-valid-syntax'` witness's text; the compile passes it when a witness is judged by text (`judgesWitnessText`).

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::ServingVerdict`

The gate's judgment of one serving helper (`vocabulary({ serves }, body)`): the rule it names (`serves`), whether that rule is a `reauthored` rule every cause of which is witnessed (`witnessed`, `isWitnessVerified`), and whether the helper's body reaches it (`linked`). A helper with both is verified and leaves the hand-written rule count; a missing one is `vocabulary-serves-unwitnessed` or `vocabulary-serves-unrelated`.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::ServingInput`

What `servingVerdicts` reads from the evaluated grammar: the rule causes, plus the references, the undeclared rules and the upstream rules (`stages.raw`) when the caller has them. `diagnoseRuleCauses` and `unverifiedRuleNames` both pass their own input through, so the two judge serving from one derivation.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::servingVerdicts`

One `ServingVerdict` per `vocabulary` declaration that names the rule it serves. The link is followed from the helper only, down the grammar's references: a minted rule or a copy is walked through by its own references, until an authored or upstream rule is reached. A copy does not stand for its source, since its body may no longer reach what its source reaches. A helper is linked when that set holds the served rule, or holds another helper already linked to the same rule (a fixed point, so a chain of serving helpers links in any order). A served rule that references the helper does not link it; the reverse edge would let any helper a witnessed rule mentions claim its witness. Empty when no helper serves.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::judgeValidSyntaxWitnesses`

The witness judgement of `'rejects-valid-syntax'` and `'misreads-valid-syntax'`. Each witness's `kind` must be a rule upstream declares. A rejected-syntax witness holds when upstream's own parser reads its text with an error (`rejects`, with `RuleCausesInput.upstreamParser`); a clean parse is a `rule-cause-mismatch`, which no `expectDiagnostics` entry may floor. The parse decides, not a derivation from upstream's rules: tree-sitter settles which keywords a word may be and which reserved set applies by parse state, and precedence by conflict, none of which a derivation from the rules sees. So upstream's rules may derive a witness's form, as they derive typescript's `a?.for`, and its parser still refuse the text. A misread witness names `read`, a kind upstream shows other than its `kind`: a rule it declares, or the name of an alias (`showsByAlias`), as rust's `primitive_type` is. Where both readings nest one kind in itself it names `nodeText` instead, the text of a node of its `kind`, which its text must hold at one place, so that both parsers are asked about the same occurrence. One that names both, or neither, is refused. Its form is not judged.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::showsByAlias`

Whether a rule shows a kind of this name by a named alias, at any depth. The parser's trees hold such a kind, though no rule declares it.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::restatesUpstreamSet`

Whether a bare reserved set restates upstream's: its words equal upstream's set of that name, in any order (`sameWords`), or it is
empty and upstream declares no set of that name. Such a set changes nothing the word reads, so it needs no
declaration. A bare set other than `global` whose words equal the grammar's own `global` needs none either: what it
refuses `global` refuses already, under its own declaration, and a token it lists besides only says which of two slots
reads a name. `diagnoseRuleCauses` reports any other bare set as `rule-cause-missing`, and a set that narrows what the
word reads is declared `reauthored('accepts-invalid-syntax', witnesses, list)`.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::sameWords`

Whether two reserved sets hold the same words, in any order. A set that is not declared equals none.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::rejects`

Whether a parser reads a witness's text with an error: any ERROR or MISSING node (`engine-loader.ts::errorNodesOf`, which the witness test also reads to locate the error on the claimed kind). The tree is disposed after the check. Called without a parser it throws: the compile loads the ones `judgesWitnessText` asks for, so a missing parser is a caller's error, not a verdict.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::textJudgement`

The judge of a narrowing the derivation cannot see: the authored rule still derives the witness form and holds an arm that needs a sentinel, so only the lexer refuses the text. Upstream's parser reads `text` without an error and ours does not, and both read `counterpart`, the same tokens kept apart. The pair is what shows the narrowing is the lexer's.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::needsSentinelWithin`

Whether any part of a rule needs a sentinel (`dsl/primitives/role.ts::needsSentinel`), which is what lets a narrowing witness be judged by its text. The rule asked is the one that declares the cause, not the witness's kind: the arm that ends in a sentinel can stand beside another alternative of the same choice, and then the witness's own kind is written as upstream has it. The hidden rules the derivation expands (`Derivation::expands`) count as parts of the rule.

### `packages/codegen/src/compiler/diagnostics/rule-causes.ts::judgesWitnessText`

Whether a witness of the grammar is judged by parsing: a `'rejects-valid-syntax'` cause, or a narrowing cause in a grammar that declares a sentinel. `compiler/compile.ts::compileGrammar` loads the parsers only then, so any other grammar compiles without `.smtree/upstream.wasm`.

### `packages/codegen/src/compiler/diagnostics/placement.ts::placementRecords`

Judges every string and alias a narrow placed through a supertype (each carries a `dsl/rule-metadata.ts::Placement`) on the evaluated grammar, the rules tree-sitter receives, once all layers and passes have run. A placed string that a token can tie (`stringReason`), or a placed alias that can move the default alias tree-sitter gives its content (`aliasReason`), is `narrow-invalid` on the placement's kind, its message beginning with the narrow's entry and ending `through the supertype '<name>'`; the placement stays in the rules. `compile.ts::diagnoseGrammar` runs it with the other evaluation diagnostics. A grammar with no placement costs one walk.

### `packages/codegen/src/compiler/diagnostics/placement.ts::tokenTies`

The tokens of every rule that could tie a plain string (`TokenTies`). From each outermost `token` or `token.immediate` it follows the wrappers tree-sitter reads its implicit precedence through, counting the `token.immediate` ones, in either form: `IMMEDIATE_TOKEN` as `grammar.json` writes it, or a `TOKEN` marked `immediate` as the evaluated grammar holds it. The evaluated grammar holds no precedence wrappers, so a token's explicit precedence is not read; the check then refuses at least as much as tree-sitter would tie. A chain ending at a string records that string, written as the builder that wraps it (`token("a")`). Any other chain under two or more `token.immediate` wrappers sets `doubleImmediate`, since its implicit precedence then reaches a string's. Counting every rule, reachable or not, refuses at least as much as counting only the reachable ones.

### `packages/codegen/src/compiler/diagnostics/placement.ts::aliasesOf`

Where a symbol or string appears in the rules reachable from the start rule or the extras (`reachableRules`), outside tokens. It returns the aliases the symbol or string appears under, and whether it appears unaliased anywhere, the extras included. These are the occurrences tree-sitter counts to choose a default alias.
- An occurrence takes the nearest alias around it, through any field, precedence or other node between them, since tree-sitter carries an alias down to the step it names. A repetition stops it: tree-sitter makes a repetition a production of its own, so an alias around one names that production, and an occurrence inside counts as unaliased unless an alias inside the repetition wraps it.
- An alias is its name together with whether it is named: a named `'A'` and an anonymous `'A'` are different aliases to tree-sitter.

### `packages/codegen/src/compiler/diagnostics/placement.ts::reachableRules`

The rules a parse can reach: the start rule (the first rule) and the extras, and every rule their bodies reference, followed through.

### `packages/codegen/src/compiler/diagnostics/placement.ts::stringReason`

Why a placed string, or the string a placed alias holds, can't be placed: a token wrapping the same string, or a pattern token under two or more `token.immediate` wrappers (`tokenTies`). Either ties the string in implicit precedence, and tree-sitter then breaks the tie by token order, which placement changes. `undefined` when no token can tie it.

### `packages/codegen/src/compiler/diagnostics/placement.ts::aliasReason`

Why a placed alias can't be placed. Tree-sitter gives a symbol or string that never appears unaliased a default alias, the one it appears under most often, which names it in recovered trees. Placing one more alias can change that choice. It is `undefined`, so the alias may stay, when its content appears unaliased, when every alias of it is the placed one, by name and by namedness (`aliasesOf`), or when the content is an `inline` symbol, which has no default alias.

### `packages/codegen/src/compiler/diagnostics/placement.ts::TokenTies`

What `tokenTies` found: whether any pattern token sits under two or more `token.immediate` wrappers (`doubleImmediate`), and each string a token wraps, keyed to the builder that wraps it.

### `packages/codegen/src/compiler/diagnostics/empty-choice.ts::emptyChoicesOf`

Every empty choice in a set of rules, as `EmptyChoice`s in rule order and walk order (`rule-positions.ts::rulePositionsOf`): each empty `CHOICE` (`dsl/rule-patterns.ts::isEmptyChoice`) at its own path, and each record of a node's own `emptyChoices` annotation (`types/rule.ts::RuleAnnotations`) at that node's path, the node being the record's carrier. A record is the erased choice's identity (`dsl/annotations.ts::emptyChoiceIdentity`), as an empty `CHOICE` read here is, so two erased choices on one carrier are listed twice, and only a true copy, one identity reached twice at one position, is listed once. `canonicalGrammar` runs it on the rules it is handed, before its fold. There an empty `CHOICE` still comes only from an empty choice, authored or minted: semmetree's `blank()` builds `BLANK`, and evaluate's `choice` rewrites no choice. After the fold a blank is an empty `CHOICE` too, so the two can no longer be told apart.

### `packages/codegen/src/compiler/diagnostics/empty-choice.ts::emptyChoiceRecords`

One blocking `empty-choice` diagnostic per stamped `EmptyChoice` (`RawGrammar.emptyChoices`), naming the rule and the path, with the path in `details`. The two runtimes read an empty choice differently: tree-sitter as matching nothing (a production that holds one is dropped), semmetree's `isBlank` as matching the empty string. Refusing it keeps every reader of the IR, the placement check's alias count included, on one reading. `evaluateRecords` raises it, so a grammar's diagnosis and each stage's diagnosis both refuse it. The proposal is `blank()` for an alternative that matches the empty string.

### `packages/codegen/src/compiler/diagnostics/flagged-pattern.ts::flaggedPatternsOf`

Every `PATTERN` that carries flags, as `FlaggedPattern`s: those in the rules (with `ownerKind` and the path from the rule's root), then those in the extras (path `extras.<index>`), then those in each reserved word set (path `reserved.<set>.<index>`), the last two without an `ownerKind`. A pattern carries flags only when its RegExp had some, since `dsl/rule-patterns.ts::ruleOf` writes them as tree-sitter's `dsl.js` does and leaves the field off otherwise. `canonicalGrammar` runs it on the evaluated grammar and stamps the result as `RawGrammar.flaggedPatterns`.

### `packages/codegen/src/compiler/diagnostics/list-minimum-shapes.ts::UnsupportedMinimumList`

One list the low-level types cannot hold at its minimum: the kind that holds it, its path in that kind's rule, the shape (`optional` or `final-item`) and, for an optional position that holds a hidden list kind, that kind.

### `packages/codegen/src/compiler/diagnostics/list-minimum-shapes.ts::unsupportedMinimumLists`

The lists of a grammar's rules that need two items (a head element followed by a `repeat1` run, read by `separatedListBodyInfo`) in a shape their types do not hold: inside an optional position (an `optional`, a `repeat` or a choice with a blank arm), or as a hidden list kind an optional position holds; and repeated items followed by a required final item whose repeat is a `repeat1`. A list in a required position, whole or inline, is held, so it is not found.

### `packages/codegen/src/compiler/diagnostics/list-minimum-shapes.ts::listMinimumShapeRecords`

One blocking `list-minimum-unsupported` diagnostic per list `unsupportedMinimumLists` finds, naming the kind and the shape. It costs nothing at run time: the grammar is refused at generation, so no type half-holds a minimum of two. Support for a shape waits until a grammar needs it.

### `packages/codegen/src/compiler/diagnostics/flagged-pattern.ts::flaggedPatternRecords`

One blocking `flagged-pattern` diagnostic per stamped `FlaggedPattern` (`RawGrammar.flaggedPatterns`), naming the rule when there is one, the path and the flags, with the path and flags in `details`. tree-sitter builds its lexer from the pattern with its flags, but the compiler's readers that build a matcher from a pattern (the word matcher, token interiors, leaf patterns, composed token text) read only its source. A flagged pattern would be read as a different token than the parser lexes, so it is refused instead. The refusal goes once every such reader honours flags; until a grammar needs a flag, none does. `evaluateRecords` raises it, and it cannot be expected away. The proposal is to write the pattern without flags.

### `packages/codegen/src/compiler/diagnostics/rule-positions.ts::rulePositionsOf`

Every node of a set of rules that `read` answers for, as `RulePosition`s in rule order and walk order: the rule that holds it (`ownerKind`), its path from that rule's root, and what `read` returned. The walk follows `childPositionsOf`, so the path is `members.<index>` and `content` steps joined by `/`, the root being the empty path. The diagnostics that collect nodes of the evaluated rules share it: the refusals that name a position (`emptyChoicesOf`, `flaggedPatternsOf`) and the placements `placement.ts::placementRecords` judges.

### `packages/codegen/src/compiler/diagnostics/rule-positions.ts::positionsWithin`

The walk `rulePositionsOf` runs over one rule: each node `read` answers for, with its path from `path` (the empty path by default), descending through `childPositionsOf`. A caller that walks a list rather than a rule passes each entry on its own: `flaggedPatternsOf` passes the list entry's path as the start for the extras and the reserved word sets, and `placement.ts::reachableRules` collects the references of each extra.

### `packages/codegen/src/compiler/diagnostics/rule-positions.ts::RulePosition`

One node `rulePositionsOf` found: the rule that holds it, its path from that rule's root, and what the reader returned for it.

### `packages/codegen/src/compiler/diagnostics/rule-positions.ts::RuleNode`

A rule node as the diagnostics that walk the evaluated rules read it: its type, the `members` and `content` a walk descends through (`childPositionsOf`), and any other field a reader tests (`name`, `value`, `named`, `metadata`). A value with neither `members` nor `content` is a leaf. It is the one node shape for every such walk: the position walk (`positionsWithin`) and placement's walks (`placement.ts::tokenTies`, `placement.ts::aliasesOf`).

### `packages/codegen/src/compiler/diagnostics/rule-positions.ts::isRuleNode`

Whether a value is a `RuleNode`: an object that is not an array. A list of rules, such as the extras, is walked entry by entry by its caller.

### `packages/codegen/src/compiler/diagnostics/rule-positions.ts::childPositionsOf`

A node's children in walk order, each with its path: the `members` in order as `members.<index>`, then the `content` as `content`, each step joined to `path` by `/` (the root being the empty path). It is the one definition of what a walk of the evaluated rules descends through; `positionsWithin` follows it, and placement's walks read its children from it.

### `packages/codegen/src/compiler/diagnostics/pattern-backtracking.ts::patternBacktrackingRecords`

The records for the patterns the compiler holds: each kind's whole-text pattern, the extras run, and the word's pattern. A structured token's interior is built on the emitter side and checked by `interiorBacktrackingRecords` with the other surface records. Every emitted regex derives from these patterns (the leaf guards, the coercer and sniff tables, the interior tables), so a pattern that passes is safe at each site that writes it. The composers write a repetition of a repetition as one repetition (`unboundedLoop`), so a record means a pattern a grammar author wrote, or a body the composer has no rewrite for.

### `packages/codegen/src/compiler/diagnostics/pattern-backtracking.ts::backtrackingRecord`

The blocking record for one pattern at one site, or nothing. `pattern-backtracks-exponentially` when `backtracksExponentially` says so; `pattern-backtracking-unchecked` when the answer is not known and `usesUnboundedLoop` finds an unbounded repetition, since an alternation of overlapping arms under one repetition is already exponential and no check shows each text splits one way. A pattern with no unbounded repetition passes unchecked.
