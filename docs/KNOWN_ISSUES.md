# Known Issues

Running list of known, non-blocking gaps discovered during feature work — documented here rather than silently forgotten, but not urgent enough to have blocked the work that found them. When one gets fixed, delete its entry rather than marking it done.

Every entry heading starts with a stable backticked `ki-*` id — refer to an entry by that id (in conversation, commits, or across sessions); ids never renumber when neighbors are deleted, and a fixed entry's id simply disappears with it. Pick unused ids for new entries.

The rows that regeneration lets through by a grammar's `expectDiagnostics:` list are not repeated here: that list is the record, and the issues on the backlog board hold the work.

## `ki-emitsymbol-fielded-seq` — `emitSymbol`'s generalized hidden-helper inlining doesn't yet handle a fielded sequence inside the inlined target

**Found during:** indent-aware rendering for python (`rrp-ast-match-sweep`), generalizing `emitSymbol` (`packages/codegen/src/emitters/templates.ts`) so a NAMED field wrapping a hidden `inline: true` target (e.g. `function_definition.body` → `_suite`) inlines the target's `renderRule` the same way an unnamed group-lift helper already does, instead of always emitting an opaque `{{ body }}` slot reference. Confirmed via a full-grammar scan: 46 total "named field → hidden inline:true target" occurrences across the 3 grammars (python 11, all → `_suite`; rust 12 and typescript 23, all → 0-slot `pattern`/`enum` leaf wrappers like `_type_identifier`/`_semicolon`) — the fix was applied generically to all 46 since the non-`_suite` targets have no internal structure to be affected by inlining.

The generalization was verified safe for every CURRENT occurrence (`_suite`'s own 3 choice arms declare no fields of their own; the 35 pattern/enum targets have zero slots), but the inlining logic itself does not yet handle the case where the inlined target's content is a `seq` whose members are ALL themselves field-wrapped (as opposed to `_suite`'s arm-2 shape, `seq($._indent, $.block)`, where only the `$.block` member is field-addressable and `$._indent` is a bare terminal). If a future grammar or override introduces a hidden `inline: true` helper referenced from a named field where every seq member carries its own `fieldName`, the current inlining path's conditional-gating logic (keyed on a single `condKey`, preferring the outer field's own name) has not been exercised against that shape and may need additional handling — e.g. surfacing each inner field independently rather than gating the whole inlined body on one presence check.

**Status: not yet encountered, flagged proactively during design review — not blocking the current fix.**

**Fix, if/when prioritized:** when a future case exercises this shape, extend `emitSymbol`'s inlining block (`packages/codegen/src/emitters/templates.ts`, the `if (rule.type === SYMBOL && rule.inline === true)` branch) to detect "target's own top-level rule is a SEQ whose members are all field-wrapped" and route each inner field through its own presence/emission logic instead of a single shared conditional — likely mirroring render-module.ts's existing "group-lift inner field hoisting" pattern (hoisting a helper's inner named fields onto the parent struct) for the template side too.

## `ki-looser-than-the-language` — two constructs semmetree takes that the language refuses, and a tuple only the strict mode refuses

**Found during:** the compiler names in the vocabulary, and C#'s base list. No code the language accepts is affected.

- **python, `{**_}`.** `dictPattern({ $type: kinds.MapSpreadPattern, pattern: '_' })` builds and writes `{**_}`, which CPython and our parser refuse in a `case`. A parameter `**_` is valid, and both places hold the one kind, whose builder checks a word once.
- **C#, arguments on a base after the first.** `class C(int a) : I, B(a) { }` parses and builds. C# allows arguments on the first base only (checked with Roslyn).
- **python, a bare tuple pattern of `a` and `*_`.** `bareTuplePattern('a', spreadPattern('_'))` builds. The `case` and the `for` that hold it write valid Python (`case a, *_:`, `for a, *_ in x:`), but under `verifyStructure: 'runtime'` both refuse it, since its items are of the two kinds of tuple.

**Status: accepted** (the user, 2026-12-23: "Accept all three"). A line goes when its grammar tells the places apart.
