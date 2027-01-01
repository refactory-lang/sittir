# Python Overrides Glossary

Per-rule reference for `packages/python/grammar.smtree.ts`: every named rule
override, conflict, and precedence declaration significant enough to need
explanation. Each entry covers what the rule/conflict addresses, why it's
needed (the specific ambiguity or shape mismatch), and what would break if
it were removed.

See [AGENTS.md § Wave-style decomposition before commits](../AGENTS.md) for
the convention this glossary exists to serve — long rationale comments in
`grammar.smtree.ts` move here instead of living inline.

---

### `grammar(enrich(base), wire({…}))` (`packages/python/grammar.smtree.ts:38`)

`export default grammar(enrich(base), wire({…}))` is python's layer 1, the
authored layer. `enrich(base)` is the layer's base half: the upstream grammar,
pending until the layer pass completes it. `wire({…})` is its options half:
tree-sitter's `grammar()`, or semmetree's own when semmetree evaluates the file,
calls the options' `externals` entry first, and there the layer pass enriches
the base with the config's authored `groups:` patterns visible, so enrich
declines any group a pattern covers, and wires the config over that enriched
base. The base wire sees and the base tree-sitter compiles are the one
completed object, so they cannot drift apart.

The generated layer above this one, `grammar.bindings.ts`, imports this file;
nothing here imports it, so layer 1 evaluates without the grammar bindings.

### `externals` (`packages/python/grammar.smtree.ts:20`)

Binds structural-whitespace roles onto python's existing base externals.
`role(symbolRef, name)` records the binding on a per-grammar accumulator that
Link reads to drive symbol resolution, and returns the symbol unchanged so
`externals` still receives a valid token reference.

The three roles are recorded beside the list and not added to it:
tree-sitter's `grammar()` does not dedupe the externals, so a token listed
twice would keep the generated `parser.c` from compiling.

The list gains the three opening brackets and two tokens no text completes,
`_line_start`, which the scanner never gives, and `_refused`, which it gives
where a string in single quotes isn't closed on its line and the parser's own
lexer would pass over the line break: to a comment, a brace or a backslash on
the next line, or in the text of a format.
`packages/python/scanner.c` is upstream's scanner with the changes its header
names: it gives all six brackets and counts how many are open. Inside them a line break is white space, wherever the next
line starts; outside them it ends the line. Upstream asks the parser whether a
closing bracket could follow, and after an operator, a dot or `=` none can, so
it took `x = (a +⏎b)` for the end of the block when `b` stood further left. The
count is part of the scanner's saved state, so a parse after an edit goes on
with the right one.

### `expression_statement` (`packages/python/grammar.smtree.ts:88`)

```text
				// expression_statement: bare expression / comma-separated tuple
				// form / assignment / augmented_assignment / yield. Arms 0, 2,
				// 3, 4 are bare symbol refs to existing visible kinds — the
				// classifier treats the all-symbol shape as canonical, so they
				// need no adoption. Arm 1 is the structural seq (tuple form);
				// adopting it wraps the seq in an alias so the rule becomes an
				// all-symbol choice from the walker's perspective. The derived
				// conflicts (`.smtree/resolutions.json`) declare the fork between
				// `expression_statement` and `expression_statement_tuple` that the
				// LR table needs at `expression • …`, where only the tuple form
				// accepts the `,` continuation.
```

### `with_clause` (`packages/python/grammar.smtree.ts:103`)

```text
				// with_clause: bare (`a, b, c`) vs parenthesized (`(a, b, c)`).
				// Same with_item content on both arms; paren form wraps with
				// '(' ... ')'. Split per variant so each owns its template.
```

`with (a):` can be read as the parenthesized form holding `a`, or as the bare
form holding `(a)`. CPython's `with_stmt` tries `'(' ','.with_item+ ','? ')'`
first, and its tree has `a` itself as the resource, so the parenthesized form
has a dynamic precedence of 1 and wins wherever both fit, as it does for
`with (a, b):` over a tuple. The bare form keeps parentheses the other can't
hold: `(x := a)`, `(a) as t`, `(a), b` and `(a).b`.

### `with_item` (`packages/python/grammar.smtree.ts`)

The resource is CPython's `expression`, which has no `:=`. Upstream takes any
`expression` of its own, `named_expression` included, so
`with (x := a, b):`, one resource that is a tuple, read as two resources, and
`with x := a:` was taken. The item holds `_expression_without_named`, a copy of
upstream's `expression` without that arm, which keeps `as_pattern`.

At `(a` the parser can't yet tell an item from a tuple's element, so
`expression` and the copy are one declared conflict, in place of the one
between `with_item` and `_tuple_elements`.

### `keyword_identifier` (`packages/python/grammar.smtree.ts`, `rules`)

Upstream lets four soft and Python 2 words, and `type` and `match`, stand where
an identifier does. `async` and `await` are dropped from that list: Python 3
reserves both, so `x = async` and `await = 1` are not Python. The dropped texts
are `accepts-invalid-syntax` witnesses.

With no rule relaxing them, the identifier builder refuses both words, and the
parser reads them only as keywords. Python 2 sources that use them as names no
longer parse; `print` and `exec` are still admitted.

### `_match_block` (`packages/python/grammar.smtree.ts:111`)

```text
				// _match_block: base rule is
				//   choice(
				//     seq($._indent, repeat(field('alternative', $.case_clause)),
				//         $._dedent),                         // arm 0 — block form
				//     $._newline,                             // arm 1 — empty form
				//   )
				// Heterogeneous: one seq + one bare symbol. Splitting the seq arm
				// into `_match_block_block` leaves the remaining choice as all
				// symbol-like (alias + symbol) — canonical.
```

### `_simple_pattern` (`packages/python/grammar.smtree.ts:137`)

```text
				// _simple_pattern: base rule is
				//   prec(1, choice(
				//     class_pattern,               ← 0
				//     splat_pattern,               ← 1
				//     union_pattern,               ← 2
				//     alias(_list_pattern, …),     ← 3
				//     alias(_tuple_pattern, …),    ← 4
				//     dict_pattern,                ← 5
				//     string,                      ← 6
				//     concatenated_string,         ← 7
				//     true,                        ← 8
				//     false,                       ← 9
				//     none,                        ← 10
				//     seq(optional('-'),           ← 11 — negative literal arm
				//         choice(integer, float)),
				//     complex_pattern,             ← 12
				//     dotted_name,                 ← 13
				//     '_',                         ← 14
				//   ))
				// Arm 11 is a SEQ containing an optional anonymous '-' token.
				// The anonymous token is not a named child, so the parent template
				// `{{ children | join(" ") }}` renders only the integer/float,
				// silently dropping '-' for negative patterns like `-1` or `-1.0`.
				// Adopting arm 11 as `simple_pattern_negative` (visible kind,
				// leading '_' stripped per polymorphVisibleName convention) gives it
				// its own template that includes the '-' prefix literal.
				//
				// Note: `_simple_pattern` is a hidden rule, so no conflicts entry
				// is needed — tree-sitter inlines it into parent rules directly.
				// The visible variant kind is `simple_pattern_negative`.
```

```text
				// Base `_simple_pattern`'s last arm is the bare literal `'_'`
				// (the match-statement wildcard pattern). Every other arm is a
				// named rule (`$.dotted_name`, `$.string`, ...), so when
				// `_simple_pattern` (hidden) inlines into `case_pattern`, those
				// arms surface as a real named child that routes into
				// `case_pattern`'s singular `content` slot — but a bare string
				// literal produces an ANONYMOUS/unnamed token instead, which
				// the wrap layer's `content` accessor never finds ("singular
				// slot 'content' on 'case_pattern' requires one value; got
				// undefined"). Same root-cause class, same fix, as rust's
				// `_pattern`/`_wildcard_pattern` (packages/rust/grammar.smtree.ts):
				// alias the literal into its own real, named node so it can
				// fill the slot like every sibling arm.
```

```text
				// Arm 11 of `_simple_pattern` is the negative-literal shape
				// (`seq(optional('-'), choice(integer, float))`, minted as
				// `simple_pattern_negative`): the optional `-` is an anonymous
				// token enrich's optional-keyword promotion skips (not
				// word-shaped), so unfielded it lands in `$other` and never
				// renders. Fielding it mints `_kw_sign` — the same mechanism
				// `complex_pattern`'s leading `-` uses via its position-0 field.
```

### `except_clause` (`packages/python/grammar.smtree.ts:169`)

```text
				// except_clause: base rule is
				//   seq('except', optional('*'), optional(choice(
				//     seq(field('value', expr), optional(seq('as', field('alias', expr)))),  ← arm 0 "as" form
				//     commaSep1(field('value', expr)),                                        ← arm 1 comma-list form
				//   )), ':', _suite)
				// The two arms have DIFFERENT field sets (arm 0: value + optional
				// alias; arm 1: repeated value), so the cross-branch field merge
				// (hoistSharedFieldFromBranchesForChoice) can't fuse them — the
				// choice reaches derivation as the non-canonical
				// `seq-member-choice-needs-variant-or-merge` shape (hard error).
				// Split per variant so each form owns its template. Path: seq pos 2
				// = the optional, `/0` = its choice content, `/0`,`/1` = the arms.
				// `except_clause` is visible, but the arms share the `expression`
				// prefix; the derived conflicts (`.smtree/resolutions.json`) declare
				// the fork between the aliased forms.
```

### `comparison_operator_comparator` (`packages/python/grammar.smtree.ts:188`)

```text
				// comparison_operator: each comparator pair is
				// seq(field('operators', choice(...)), primary_expression).
				// Without this lift the parent's $children flattens to alternating
				// operator / primary_expression entries joined in sequence, losing
				// the per-pair grouping needed to render `a < b <= c` correctly.
				// `comparison_operator` is: prec.left(seq(primary_expression,
				//   repeat1(seq(field('operators', choice(...)), primary_expression)))).
				// The inner seq of the repeat1 is the multi-slot repeated unit —
				// a multi-slot repeated unit must be a visible node so the flat
				// parse can be reconstructed. This is step 1 of making multiplicity
				// intrinsic; the first groups: registration in python overrides.
```

### `argument_list` (`packages/python/grammar.smtree.ts:221`)

```text
				// argument_list: name the naked args choice (was an unresolvable
				// `content` slot). expression | list_splat | dictionary_splat |
				// parenthesized_expression | keyword_argument
```

### `call` (`packages/python/grammar.smtree.ts`, `edits`)

A call's arguments are an argument list or one generator expression. An array can only mean the list, so the list is the
default.

### `expression_list` / `pattern_list` (`packages/python/grammar.smtree.ts`)

Nothing is authored for either rule. Upstream writes them as
`seq(member, choice(',', seq(repeat1(seq(',', member)), optional(','))))`: one
member is the list only with its comma, and from two members on the trailing
comma is optional. Enrich reads the whole rule as a `terminated` separated
list, fields every member (`expression` / `pattern`) and mints no kind for the
choice's arm, so the parser keeps upstream's flat shape. Link lifts the rule to
one repeat, and the render keeps the comma after a single member.

### `complex_pattern` (`packages/python/grammar.smtree.ts:256`)

```text
				// complex_pattern: seq(optional('-'), choice(integer, float),
				// choice('+', '-'), choice(integer, float)) is `sign real operator
				// imaginary`: position 0 the optional leading `-` (fielded, so it mints
				// `_kw_sign`, as `simple_pattern_negative`'s sign does), 1 the real
				// part, 2 the `+`/`-` operator enum, 3 the imaginary part. Every
				// position is fielded, so no `content` slot and no automatic arms.
```

### `dictionary` (`packages/python/grammar.smtree.ts:284`)

```text
				// dictionary: name the naked entries choice (pair | dictionary_splat)
```

### `exec_statement` (`packages/python/grammar.smtree.ts:289`)

```text
				// exec_statement: grammar is seq('exec', code, optional(seq('in', exprs)))
				// Template walker emits the `in` keyword as a literal at top level,
				// which surfaces in rendering even when the optional(seq(...))
				// didn't match. Wrap the optional as field('in_clause') so the
				// whole clause (`in` + exprs) renders only when present.
```

### `for_in_clause` (`packages/python/grammar.smtree.ts:128`)

`for_in_clause` is `prec.left(seq(optional('async'), 'for', …))`. Enrich
fields the `async` position as `field('async', SYMBOL(_kw_async))`,
as it does for `for_statement`, `function_definition`, and `with_statement`.

The layer reauthors what follows `in` (`accepts-invalid-syntax`). CPython 3 has
`for_if_clause: 'for' star_targets 'in' ~ disjunction`: one iterable, with no
comma after it. Upstream takes several, a comma after the last, and a bare
lambda or `y := z` among them, which is Python 2's `list_for`; so
`[x for x in 1, 2]`, valid in Python 2 alone, is refused.

### `expression`, `expressionOrNamed` (`packages/python/grammar.smtree.ts`)

CPython's `expression`, which holds neither `:=` nor `as`. Upstream has both as
arms of `expression`, so it takes `x = y := a`, `lambda: y := a` and
`return y := a`. The places where CPython's grammar says `named_expression`
take `expressionOrNamed`: an item of a call, a class's arguments, a list, a
set, a tuple in parentheses or a subscript, the first part of a comprehension,
the parentheses themselves, the condition of `if`, `elif`, `while` and a
`case`, the subject of a `match`, and a decorator.

A comprehension's `if` takes it too, though CPython refuses it there. The
comprehension and the `case` share the kind `if_clause`. A narrower clause for
one of them would be a second type for one kind, written out at every slot that
holds it, and the package's types then recurse too deeply to compile.

### `_expression_list_without_named`, `_right_hand_side`, `_f_expression` (`packages/python/grammar.smtree.ts`)

A list of values without parentheses holds `:=` only as the subject of a
`match`. After `return`, `yield`, `del`, `raise`, `in` and `=`, and in an
f-string, the narrower copy stands, shown as `expression_list`.

Upstream also takes a `pattern_list` after `=` and in an f-string. Whatever fits
it fits `expression_list` too, so which of the two a value read as hung on the
order of the rules, and `x += *a, (b, c)` read as a pattern here. The arm is
left out.

### `assignment` (`packages/python/grammar.smtree.ts`, `rules`)

What follows `=` may be a further plain assignment, `x = y = a`, and no
annotated one: CPython refuses `x = y: int = a`.

### `_disjunction` (`packages/python/grammar.smtree.ts`, `rules`)

CPython's `disjunction`: `expression` without the forms that bind weaker than
`or`, which are the conditional expression, the lambda, `y := z` and the
pattern of an `as`. Its precedence of 1 settles an iterable that could end the
clause as either rule in favour of this one.

### `splat_pattern` (`packages/python/grammar.smtree.ts`, `edits` and `rules`)

Upstream's `splat_pattern` is `seq(choice('*', '**'), choice($.identifier, '_'))`:
one rule for the sequence rest `*name` and the mapping rest `**name`. The layer
reauthors it as two forms, `seq('*', field('name', choice($.identifier, '_')))`
and `seq('**', field('name', reserved('pattern_capture_target', $.identifier)))`,
and the `edits:` entry makes each form a variant (`list`, `dictionary`), so each
is its own kind with its own name slot.

The cause is `accepts-invalid-syntax`. CPython's `double_star_pattern` is
`'**' pattern_capture_target`, a name that is never `_`; `star_pattern` takes a
capture target or the wildcard. Upstream parses `case {**_}:`, and
`DOUBLE_STAR_WILDCARD_WITNESSES` pins both that it does and that this layer
refuses it.

The refusal is tree-sitter's reserved-word mechanism. `_` matches the `word`
rule (`identifier`), so a bare `$.identifier` after `**` lexes `_` as a name.
The `reserved:` config declares `pattern_capture_target`: upstream's `global`
keywords, read from upstream's `src/grammar.json`, plus `_`. Inside
`reserved('pattern_capture_target', …)` the lexer takes `_` as the keyword
token, which has no action there, so the parse errors. A reserved context
replaces the `global` set rather than adding to it, so the set carries the
keywords too; without them `case {**if}:` would parse. Declaring any set in
`reserved:` drops every set it does not declare, so `global` is declared as
`($, previous) => previous`.

Removing the reauthor re-admits `{**_}`; removing the keywords from
`pattern_capture_target` admits `{**if}`; removing the `global` line drops
every keyword reservation outside the context.

### `type_alias_statement` (`packages/python/grammar.smtree.ts:369`)

```text
				// type_alias_statement: wrap base position 0 (bare 'type' literal)
				// as field('type') so $fields.type carries the keyword. Without
				// this override, enrich's bare-leading-keyword pass (globally off
				// — rust corpus regresses with it on) leaves the literal
				// unwrapped, and $fields only has left/right. The spec-008-US7
				// regression test (python type_alias_statement collision)
				// assumes the wrapped form.
```

### `parameters` (`packages/python/grammar.smtree.ts:408`)

```text
				// Track B (separator-as-slot follow-up): _collection_elements/
				// _parameters/_patterns are grammar-authored, standalone hidden
				// rules (not semmetree enrich synthesis) carrying genuine optional
				// trailing/leading separator flanks — confirmed live (Task 2).
				// Unlike Track A's enrich-synthesized `_<parent>_group<N>`
				// helpers, there is no enrich pass to hook a visible-promotion
				// alias into; these are pre-existing base-grammar rules referenced
				// directly by their parents (`parameters`/`lambda_parameters` for
				// `_parameters`; `tuple_pattern`/`list_pattern` for `_patterns`;
				// `list`/`set` for `_collection_elements`).
				//
				// IMPORTANT — alias the SYMBOL at each REFERENCE SITE, never the
				// hidden rule's OWN body. An earlier version of this fix redefined
				// each hidden rule's body as `alias(previous, $.visibleName)`
				// (`previous` being the rule's SEQ content, not a symbol).
				// Tree-sitter's `flatten_grammar` doesn't wrap a non-symbol alias
				// in a single container node — it pushes the alias down onto
				// EVERY symbol step of the flattened production. `_parameters`'s
				// production flattens to `[pattern, _patterns_repeat1?, ','?]`-
				// shaped steps, so BOTH the first element and the hidden
				// repeat-continuation helper each individually surfaced as
				// separate `pattern_group`/`parameter_list` nodes — confirmed via
				// probe-kind: `tuple_pattern` on `(a, b)` produced
				// `pattern_group("a")` AND a second `pattern_group(", b")`, while
				// the IR (correctly) expects exactly one value for that singular
				// slot. Track A's already-proven mechanism aliases the SYMBOL at
				// the reference site instead (`alias($._hiddenRule,
				// $.visibleName)`), which produces exactly one container node
				// regardless of the hidden rule's own internal structure
				// (confirmed already working in this codebase: `_list_pattern_
				// group1` is shared across 3 different parent rules, each
				// aliasing the symbol at its own reference site, and correctly
				// produces one node per occurrence). Applying that same pattern
				// here.
				//
				// Naming: `patterns` and `collection_elements` are free (no
				// existing kind by those names in python's grammar). `parameters`
				// is NOT free — python already has a distinct VISIBLE `parameters`
				// kind (`seq('(', optional($._parameters), ')')`, the parenthesized
				// wrapper) — aliasing `_parameters` to `$.parameters` would collide
				// with it. Named the promoted list `parameter_list` instead
				// (verified no existing `parameter_list` kind either).
				//
				// `field()`-wrapping each reference site with the SAME name as
				// the alias target is still required (orthogonal to the body-vs-
				// reference-site fix above): `buildSlot`'s field-name derivation
				// for an unnamed (bare-symbol) reference falls back to the RAW
				// symbol name minus its leading underscore (`_parameters` ->
				// `parameters`), independent of what the referenced symbol
				// resolves to via alias. That diverges from
				// `emitters/templates.ts`'s slot-reference naming for this same
				// position (which follows the ALIAS-RESOLVED render rule's name,
				// `parameter_list`) whenever the alias target differs from the
				// raw symbol's stripped name — confirmed via a real cargo build
				// failure (`ParametersNode` has no field `parameter_list`).
				// Explicitly field-wrapping each reference with the SAME name as
				// its alias target realigns both derivations and eliminates the
				// divergence, without touching any emitter.
				// NOTE on field(): do NOT field()-wrap these alias references.
				// `link.ts`'s `mintContentAliasKinds` (the pass that actually
				// registers the visible kind from a reference-site alias) only
				// mints when the alias is the IMMEDIATE content of `optional(...)`
				// / a 2-member `CHOICE[x, BLANK]` (`isClauseHoistVisibleGroupAlias`'s
				// `parentIsOptionalSeq` check) — its structural walk treats `field()`
				// as an opaque wrapper (falls through the generic `content` case,
				// which resets `parentIsOptionalSeq` to `false`), so interposing a
				// `field()` between `optional(...)` and the alias silently
				// prevents the mint entirely (confirmed: with field() present, the
				// promoted kinds vanished — `no NodeMap render path`, kind absent
				// from node-model.json5). This also means Bug 1's field()-wrap
				// workaround (from the earlier body-alias mechanism) is no longer
				// needed at all: with the reference resolving THROUGH the alias to
				// the real `parameter_list`/`pattern_group`/`element_list` kind
				// (not the mismatched `_parameters`/`_patterns`/
				// `_collection_elements` hidden name), `buildSlot`'s bare-symbol
				// field-name fallback (strip leading `_`) already produces the
				// SAME name `emitters/templates.ts` derives — no divergence to
				// paper over.
```

### `lambda_parameters` (`packages/python/grammar.smtree.ts:487`)

```text
				// `lambda_parameters`'s base definition is the bare symbol
				// `$ => $._parameters` (its whole body IS the reference). Aliasing
				// this reference site too is a deliberate decision, not an
				// oversight: `_parameters`'s separator variability is a property
				// of the RULE, not of which parent references it — leaving this
				// site unaliased would silently revert `lambda_parameters` to the
				// ORIGINAL pre-feature behavior (hidden, AssembledMulti-
				// classified, separator unreachable), defeating this feature for
				// that reference site. (No `optional(...)` needed for the mint
				// here — `parameters`'s reference site above already satisfies
				// `parentIsOptionalSeq` and mints the kind; this site just needs
				// to resolve through the same alias.)
```

### `tuple`

Upstream writes `tuple` as `'(' optional(_collection_elements) ')'`, the list
shared with `list` and `set`, whose trailing comma is optional. That rule
derives `(a)`. Python never reads `(a)` as a tuple: it is a parenthesized
expression, and the upstream parser agrees only because
`parenthesized_expression` carries a higher precedence. The overlap is
invisible to the parser and wrong for the model, which would build a
one-element tuple with no comma.

`tuple` is therefore re-authored with its own element list, `_tuple_elements`
(visible as `tuple_elements`), in which the first element carries a required
comma: `(a,)`, `(a, b)`, `(a, b,)`, and `()` for no list at all. The model reads
that as a list that needs its trailing separator at one element, and a built
`tuple(x)` renders `(x,)`. `list` and `set` keep `_collection_elements`.

A `rules:` body does not pass through enrich, so the names are written by hand
as enrich would derive them for a list whose element is a choice: the kind is
`<owner>_elements`, its item field `item` (every list kind's), and the owner's
slot `elements`.

One upstream reading changes: `(*a)`, which is not valid Python, was a tuple of
one splat and is refused.

### `set` (`packages/python/grammar.smtree.ts:503`)

```text
				// `set`'s reference is MANDATORY (base: `seq('{', $._collection_elements, '}')`,
				// no `optional(...)`) — it can't itself satisfy `parentIsOptionalSeq`,
				// but doesn't need to: `list`/`tuple`'s optional-wrapped references
				// mint the kind; this site just resolves through the same alias.
```

### `case_tuple_pattern` (`packages/python/grammar.smtree.ts:510`)

```text
				// Case-context tuple/list pattern split (KNOWN_ISSUES "two-rules-one-
				// parse-kind"): base arms 3/4 are `alias($._list_pattern, $.list_pattern)`
				// / `alias($._tuple_pattern, $.tuple_pattern)` — match-statement case
				// patterns parse to the SAME kinds as the assignment-context rules,
				// whose templates only know the assignment shape (Track B's
				// `pattern_group` slot), so `case (a, b):` rendered as `()` and
				// `case [a, b]:` as `[]` (probe-confirmed; the list twin just had no
				// corpus coverage). Give each case-context source rule its own
				// visible kind so each rule owns its parse kind and template.
				//
				// `case_tuple_pattern`/`case_list_pattern` are REAL visible rules
				// (bodies = the hidden rules verbatim), referenced directly — NOT
				// `alias($._x, ...)`: the content-alias mint only fires for
				// optional-in-seq reference sites (Track B's shape), so an aliased
				// choice arm never enters the NodeMap and the kind is unrenderable.
				// `_tuple_pattern`/`_list_pattern` go unused and drop out of the
				// parser. The names are deliberately NON-natural: the natural
				// stripped names are taken by the assignment-context kinds, and
				// would trip the mintContentAliasKinds self-ref bug anyway
				// (KNOWN_ISSUES).
				//
				// The full `_simple_pattern` reconstruction (base body verbatim except
				// arms 3/4, without `splat_pattern`, which only the sequence and
				// mapping lists hold, and with `case_parenthesized_pattern` last) is deliberate: a numeric-key transform would
				// flat-broadcast across the choice. Arm ORDER must stay identical — the
				// patches entry `_simple_pattern: [{ '10': … }, { '10/2': variant('negative') }]`
				// composes on top of this body and addresses the negative-literal arm by index.
```

```text
				// Reference the shared case-pattern list kind (the enrich mint
				// serving _list_pattern/_tuple_pattern/class_pattern) instead of
				// respelling the list inline — the visible list node carries the
				// per-instance trailing-separator fact; an inline spelling would
				// keep per-field flank capture alive on these two kinds alone.
```

### `print_statement_group1` (`packages/python/grammar.smtree.ts:541`)

```text
				// print_statement: base is a bare `choice(prec(1, seq('print',
				// chevron, ...)), prec(-3, prec.dynamic(-1, seq('print',
				// commaSep1(field('argument', expression)), ...))))` — TWO
				// anonymous seq arms, neither BLANK. Semmetree's own IR auto-names
				// these `_print_statement_group1`/`_print_statement_group2` and
				// (per the multi-slot/single-slot visible-group rule) models
				// `content` as a union referencing both — but since neither
				// arm is authored as its own named rule OR wrapped in
				// `alias($._x, $.x)`, tree-sitter's native grammar compiler
				// just flattens both arms' fields (chevron / argument) directly
				// onto `print_statement` itself. The `_print_statement_group1`/
				// `_print_statement_group2` node-refs in the IR's `content`
				// field never resolve against the real parser output —
				// `hydrateSlots` (assemble.ts) correctly detects this as its
				// documented "inlined-before-assemble" category and leaves
				// them `UnresolvedRef`, but nothing downstream falls back to
				// the flattened fields, so `wrapPrintStatement`'s `_content`
				// accessor chain (`_content ?? _print_statement_group1 ??
				// _print_statement_group2`) never finds a value — every
				// print-statement form throws at wrap time.
				//
				// Per the `case_tuple_pattern`/`case_list_pattern` precedent
				// just above (same file, same root cause class): a CHOICE ARM
				// position is NOT the `optional(...)`/`CHOICE[x, BLANK]` shape
				// `mintContentAliasKinds` requires to register a
				// reference-site alias — an `alias($._x, ...)` here would
				// never enter the NodeMap. The fix is to declare each arm as
				// its OWN real, independently-visible rule (natural stripped
				// names — already what the generated types/wrap model
				// expects) and reference them directly by symbol, matching
				// the base grammar's arms verbatim (including precedence).
```

### `case_pattern` (`packages/python/grammar.smtree.ts`, `edits`)

```text
				// Case-context as-pattern split — same two-rules-one-parse-kind class
				// as `case_tuple_pattern`/`case_list_pattern`. Base `case_pattern`
				// arm 0 is `alias($._as_pattern, $.as_pattern)`: match-statement
				// `X as name` patterns would parse to the SAME `as_pattern` kind as
				// the expression-context rule (`seq($.expression, 'as',
				// field('alias', alias($.expression, $.as_pattern_target)))`), whose
				// wrap requires an `expression` child the case shape
				// (`seq($.case_pattern, 'as', $.identifier)`) never produces.
				// alias('case_as_pattern') renames arm 0's face, so the parser issues
				// its own `case_as_pattern` kind for the case shape, stored as the
				// hidden `_as_pattern` rule (typeName `_AsPattern`, beside the
				// expression-context `AsPattern`). Non-natural name: the natural
				// stripped name `as_pattern` is taken by the expression-context kind.
```

### `format_specifier` (`packages/python/grammar.smtree.ts`, `edits`)

`format_specifier: [{ '1/0/0': token.immediate(prec(1, /[^{}]+/)) }, { '1/0': field('elements') }]`.
The base rule is `seq(':', repeat(choice(token(prec(1, /[^{}\n]+/)), alias(interpolation, format_expression))))`.
The first set makes the text arm immediate, so the render glues it to the `:`
and to neighbouring interpolations, and lets it take line breaks: in a
triple-quoted f-string CPython passes every character of the specifier to
`__format__`. As whitespace between two tokens, a break would be layout, which
a move re-indents and a rebuild drops, and an immediate text could not start
after it. In a single-quoted f-string CPython refuses such a break; the parser
accepts it there, as it does upstream. The second set fields the repeated
choice as `elements`; it comes second so the first set's path still reaches the
text arm beneath it.

### `comprehension_clauses` (`packages/python/grammar.smtree.ts`, `edits`)

```text
				// Comprehension-clause visibility (hidden-repeat-helper class): the
				// base `_comprehension_clauses` (`seq($.for_in_clause,
				// repeat(choice($.for_in_clause, $.if_clause)))`) is a hidden rule
				// referenced as a MANDATORY seq member from all four comprehension
				// kinds — tree-sitter inlines it (children flatten onto the parent),
				// but semmetree models it as a singular `comprehension_clauses` slot,
				// and the native read never reassembles the flattened
				// for_in_clause/if_clause children into that slot: every
				// comprehension threw at wrap time ("singular slot
				// 'comprehension_clauses' … requires one value; got undefined").
				// A Track-B reference-site alias can't help here — every reference
				// is mandatory (no `optional(...)` site to satisfy
				// `parentIsOptionalSeq`, see the `set`/`collection_elements` note above) —
				// so rule() declares it as a REAL visible rule at the clause position
				// (index 2) of all four comprehension kinds.
				// The first clause is a `for`, as in the base. The leading `if` a
				// plain repeat would take is no comprehension, and it costs valid
				// source: after `{k: a`, the parser reads the `if` of
				// `{k: a if c else b}` as a clause and errors at `else`.
				// The first clause and the repeat share one field, so they are one
				// list slot.
				// Each clause is FIELDED so the native read keys every clause into
				// one `_content` array in cursor order — an unnamed union repeat
				// buckets children per kind and the wrap's merge cannot preserve
				// cross-kind order (a `for … if … for …` clause chain would
				// reorder). 'content' matches the sanctioned-union name the slot
				// derivation already produces for this row.
```

### `print_statement` (`packages/python/grammar.smtree.ts:664`)

The two arms carry upstream's precedences on their own bodies: `prec(1, …)` on
`print_statement_chevron`, `prec(-3, prec.dynamic(-1, …))` on
`print_statement_plain`. A precedence on a reference to a rule settles only
that one-symbol reduction, not the conflicts inside the rule, so the `-3` has
to sit on the body for `print` to read as a name where upstream reads it so
(`print(a, sep="")`, `print(**k)`, `print *a`).

### `_parenthesized_import_list` (`packages/python/grammar.smtree.ts:454`)

```text
				// print_statement's two arms are declared as real visible rules,
				// not left as anonymous seq arms: tree-sitter flattens an
				// anonymous arm's fields onto the parent, so a semmetree-minted
				// arm kind would never resolve against parser output. Each
				// argument list is its own kind because the delimiter is a
				// fact of the list (hidden rule + visible alias, like the
				// `*_elements` family). The chevron form's post-chevron
				// language is `{ε, ',', (',' arg)+, (',' arg)+ ','?}`: the
				// comma-led list extracts as `(',' arg)+ ','?` and the bare
				// `','` arm stays in the optional choice, so the language is
				// unchanged.
				// The parenthesized import list is one kind shared by
				// `import_from_statement` and `future_import_statement`; its
				// list is the same visible `import_list` the bare arm shows.
```

### `renderAs` (`packages/python/grammar.smtree.ts:48`)

```text
			// String-interior scanner tokens: the external scanner claims their
			// characters directly, so no whitespace can ever precede them — a
			// string's plain-text run abutting an escape is one lexical region,
			// not a token seam, and the rendered text must never receive a seam
			// space. `token.immediate` cannot be written on an externals entry,
			// so each token's semmetree-side `renderAs` body carries the wrapper:
			// the TOKEN flatten at link pushes `immediate` onto the rule the
			// render pipeline sees. The leaves render verbatim from wire text,
			// but each pattern is also the leaf's guard, so it must admit
			// every text the scanner reads for the token, in any string
			// context (the guard does not know the delimiter). A string's
			// text run is anything: a quote that is not the delimiter, a
			// backslash in a raw string, a newline in a triple-quoted one, a
			// brace outside a format string. The start token may end in a
			// backtick: the scanner takes a backtick as a string's quote
			// (tree-sitter-python 0.25.0 src/scanner.c, the STRING_START branch
			// that calls set_end_character(&delimiter, '`')), and the upstream
			// corpus entry "Strings" (test/corpus/literals.txt, fixtures at
			// packages/codegen/fixtures/python/upstream/literals.txt) holds
			// `1` as a string. A raw string's end token carries the backslashes
			// before its closing quote: the scanner steps over a backslash and
			// the quote it escapes inside a raw string (src/scanner.c, the
			// is_raw(delimiter) branch of the STRING_CONTENT loop), and parsing
			// the corpus entry "Raw strings" (fr"\{0}", ur"\n") yields a
			// string_end token whose text is `\\"`.
```

### `import_from_statement` (`packages/python/grammar.smtree.ts:196`)

```text
				// import_from_statement: the position-3 choice is the bare
				// `$.wildcard_import` symbol, `_import_list` and
				// `_parenthesized_import_list`. The wildcard arm carries no field:
				// the three arms form one union slot routed by kind, so the parser
				// and storage agree. Only the parenthesized arm is aliased (path
				// `3/2`), so its `(`, `)` and the list inside read as one
				// `parenthesized_import_list` child.
```

### `splat_type` (`packages/python/grammar.smtree.ts`)

`*T` as an annotation. CPython takes it on a `*args` parameter
(`*args: *Ts`) and as an item of a type's arguments (`tuple[int, *Ts]`). The
operand is what a union's member is: a `primary_expression`, an `A[int]` or an
`A[int].B`. Upstream's `**` form is dropped, since no annotation takes one.

It stays an arm of `type`, as upstream has it, so `x: *a` is taken and CPython
refuses it. Beside `type` in the two slots that take it, it would leave each
with two kinds, and the slot would no longer read through the `type` wrapper.

### `_suite` (`packages/python/grammar.smtree.ts:268`)

```text
				// A suite is one of three forms: simple statements on the same
				// line, an indented block, or nothing at all. Arms 0 and 2 are
				// aliases (to `simple_statements` / `newline`) and only need arm
				// names. Arm 1 (`seq($._indent, $.block)`) is an anonymous seq
				// member with no identity of its own; promoting it to a kind
				// (same mechanism as `_match_block`'s `block` arm above) gives
				// it a real template, so its INDENT member renders instead of
				// being dropped by emitChoice's union-slot routing.
```

The block is the default, so an array where a suite goes is the block of its statements.

### `primary_expression` (`packages/python/grammar.smtree.ts`)

A starred expression is not an operand. CPython takes one as an item of a list
of values (a tuple with or without parentheses, a display, a call's arguments,
a subscript), as a comprehension's body, and alone only in a subscript
(`B[*a]`). Upstream instead ends `primary_expression` with
`list_splat_pattern`, shown as `list_splat`. That arm takes only a name, an
attribute or a subscript, and binds before any operator, so `y = *a.b, z` read
`(*a).b`, `y = *a | b, z` read `(*a) | b`, `y = *[a], z` was refused, and
`1 + *a`, `if *a:` and `y = *a` were taken.

`primary_expression` drops the arm, and the lists of values and a
comprehension's body take `list_splat`. `list_splat_pattern` stays a pattern,
so a star is a `list_splat` where values stand and a `spread_pattern` where
targets do.

The operand is upstream's, any `expression`, in every place. CPython takes that
in a call and a comprehension, and only what binds as tightly as `|` elsewhere,
so `y = *a or b, c` is taken and CPython refuses it. A narrower star for those
places would be a second type for one kind, written out at every slot that
holds it, and the package's types then recurse too deeply to compile.

### `match_statement` (`packages/python/grammar.smtree.ts`)

The subject is an `expression`, a `:=`, or an `expression_list`, whose items
may hold a `:=` here. Upstream writes a comma-separated list of its own there,
whose one item needs no comma, so it would take `match *a:`, which CPython
refuses.

### `binary_operator` (`packages/python/grammar.smtree.ts`)

CPython ranks the bitwise operators `|`, `^`, `&` from loosest to tightest.
Upstream has `^` above `&`, so `a ^ b & c` read `(a ^ b) & c`, another value
than python computes. The two arms trade ranks; the others are upstream's.

### `await` (`packages/python/grammar.smtree.ts`)

CPython's `await_primary` is `'await' primary`, tighter than `**`. Upstream
gives it the rank of a unary operator, so `await a ** b` read
`await (a ** b)`. It takes the rank of a call. Its operand is still a
`primary_expression`, so `await -a` and `await await a` are taken, which
CPython refuses.

### `string_content` (`packages/python/grammar.smtree.ts:282`)

```text
				// `string_content`'s plain-text runs (`_string_content`) and
				// invalid-escape runs (`_not_escape_sequence`) are hidden
				// tokens — absent from the CST, so a read can only see the
				// escape children and any string mixing text with escapes
				// loses its text through the slot-based render (the verbatim
				// $text fallback fires only when ALL slots are empty).
				// Alias both visible so fragments surface as leaf nodes the
				// read captures; the reader's `$slotOrder` stamp then merges
				// the per-kind buckets back into document order. Mirrors
				// tree-sitter-typescript, whose string fragments are visible
				// named tokens (`unescaped_double_string_fragment`).
```

### `keyword_pattern` (`packages/python/grammar.smtree.ts`, `rules`)

`case C(_=x):` matches the attribute named `_`. Upstream's lexer takes the
underscore for the wildcard there, which no `=` may follow, so the name is also
read from the wildcard's token.

### `decorated_definition` (`packages/python/grammar.smtree.ts`, `rules`)

The list of decorators gets a second arm, `_line_start` and then `_refused`. The
scanner never gives the first, so no text completes the arm. It only tells the
scanner where a line may start: a decorated definition is a statement, so
the marker is valid wherever a statement may start, and behind a decorator.
There the scanner passes over empty lines. Everywhere else, outside brackets, a
line break ends the line, and a statement that isn't complete is refused:
`x = 1 +⏎2`. The arm needs a sentinel, so it is for the parser only and the
model never has it (`dsl/primitives/role.ts::needsSentinel`). Error recovery
inserts one missing token and never two, so the arm lacks two.

### `escape_sequence` (`packages/python/grammar.smtree.ts`, `rules`)

An octal escape holds one to three of the digits 0 to 7. Upstream takes any
decimal digit there, so it read `"\189"` as one escape, where CPython reads
`\1` and the text `89`, and `"\8"` as an escape, where CPython keeps the
backslash as text. The digits also give the base in which the builder writes a
number: 12 is `\14`.

### `format_specifier` (`packages/python/grammar.smtree.ts:295`)

```text
				// `format_specifier`'s text run behaves immediate — its regex
				// absorbs any whitespace as content, so inter-token extras can
				// never materialize before it — but upstream writes plain
				// `token(...)`. Declaring `token.immediate` matters beyond the
				// parse: the text|text seam is load-bearing for RENDERING and
				// not subsumed by static char-class analysis. At parse time two
				// adjacent text runs can't occur (greedy lexing), but
				// config-built nodes ($with setters, untyped construction
				// through the Verbatim scalar arm) CAN pass '10' and 'd' as
				// separate items;
				// a seam check would inject '10 d' — corrupting the format
				// spec, where raw '10d' is the only correct output (verbatim
				// content: a space is semantics). Both sides are
				// class-indeterminate, so only the declared-immediacy fact can
				// clear that seam. (The text↔format_expression seams, by
				// contrast, are statically safe via the interpolation's fixed
				// non-word '{'/'}' flanks.)
```

### `options` — `unary_operator`

`operator:/after` is tight, overriding the `_` cascade's space, so a
factory-built `unary_operator` renders `-x`, `+x`, `~x`. Python has no `--`
or `++` token, so a repeated sign renders tight too (`--x`), and it parses
as the nested negation it is.

### `expectDiagnostics` (`packages/python/grammar.smtree.ts`)

The departure floors: `rules:` entries that replace an upstream rule
(`rule-reauthored-without-cause`), and `rule()` patches
(`patch-without-cause`), whose upstream shape no current diagnostic
provokes. Each stays because
deleting it makes the output worse or breaks generation; the floor only
shrinks.

- `string_content` (declared `'alias-shape'`, unverified: no detector): upstream's arms `_string_content` and
  `_not_escape_sequence` are hidden, so the repeated `elements` slot never sees a node and the reader throws;
  the rule aliases them to the visible `string_fragment` / `not_escape_sequence`. Without it read-render-parse,
  factory-storage and ir-storage all regress. missing detector: 'alias-shape' ← a repeated slot whose
  every arm is a hidden terminal.
- `_simple_pattern` (declared `'alias-shape'`, unverified: no detector): without it `from` loses a case.
  Its second cause, `accepts-invalid-syntax`, is witnessed: a star or double-star pattern is no case pattern
  of its own (PEP 634), so `*name` sits only in the sequence lists and `**name` only in the mapping list.
  missing detector: 'alias-shape' ← an alias spanning part of a seq, or a restructure that changes the parse.
- `patch-without-cause` on `list_comprehension`, `dictionary_comprehension`,
  `set_comprehension` and `generator_expression`: their
  `rule('comprehension_clauses', …)` patches are unverified: no detector;
  kept: `options:` is coupled to the `rule()` shape
  (`comprehension_clauses/content:/separator` names no site without it).
- `print_statement` (declared `'alias-shape'`, unverified: no detector): kept: an emitter is coupled to the
  re-authored shape (without it `emitFieldCarryingFactory` throws on the
  optional-delimiter `argument` field of `print_statement_arm1`). missing detector: 'alias-shape' ← an alias spanning part of a seq, or a restructure that changes the parse.

The `portable-kind-unclaimed` floor: the kinds a route seats that no claim or container reads, so a portable read of one carries the raw node. The floor only shrinks: once a claim reads a kind, its entry matches nothing, and generation stops until the entry goes. `key_value_pattern` (`case {"k": v}`) leaves when a claim reads it. `as_pattern` leaves when a patch confines it to with items: tree-sitter reads `x = a as b` and `print(a as b)`, which python rejects, so it is seated at every expression route.

### `tuple_pattern` (`packages/python/grammar.smtree.ts`)

The `semantic-gap` override uses `edit(original, …)` to replace only the optional middle of the upstream sequence. A singleton pattern requires its comma and builds as `(x,)`, so `(x)` is a `parenthesized_pattern`. The witnesses record what upstream's one kind hides: `(x) = y` binds the whole value, rather than unpacking a tuple, and `case (a):` matches what `a` matches, rather than a one-element sequence. Tuple expressions reuse the same element construction in `_tuple_elements`, with their existing separate `parenthesized_expression` kind.

### `parenthesized_pattern`, `case_parenthesized_pattern` (`packages/python/grammar.smtree.ts`)

A pattern in parentheses, which means what the pattern inside it means: the first on an assignment, loop or comprehension target, the second in a case clause. Each holds one `pattern`. They are two kinds because the two contexts have separate pattern rules, as `tuple_pattern` and `case_tuple_pattern` do.

### `_aliased_import_import_statement` (`packages/python/grammar.smtree.ts`)

`a.b as c` in an `import` statement: a copy of `aliased_import`, with `module` and `name` for its two fields. In a `from` statement the same text names one export of a module, so the two are separate kinds. A capture in `bindings.scm` renames its kind's field in the parser, so one kind could not hold `module` in one place and `export` in the other. The copy is shown under its bound name, since the bindings can't rename a kind this layer makes.

### `_pattern_without_splat` (`packages/python/grammar.smtree.ts`)

`pattern` without its star form, for the inside of parentheses: CPython refuses `(*a) = c`. It costs one parser conflict with `primary_expression`, since at `(a` the parser can't yet tell a target from an expression.

### `tupleElements` (`packages/python/grammar.smtree.ts`)

The grammar-local terminated element construction shared by tuple expressions
and tuple patterns. Its first element requires a comma, subsequent elements
can end with commas, and its optional last element can omit the comma. The
existing linker derives the singleton trailing-comma requirement from this
shape; no new tuple DSL or inference is needed.

### `_tuple_pattern_elements`

The dedicated terminated list behind `tuple_pattern`, exposed as
`tuple_pattern_elements`. The tuple owns parentheses while this list owns its
commas, following `_tuple_elements` for tuple expressions. This preserves
separator capture and factory/read parity; making `tuple_pattern` the list
itself both confuses its parentheses with separators and introduces recursive
same-kind coercion ambiguity.
