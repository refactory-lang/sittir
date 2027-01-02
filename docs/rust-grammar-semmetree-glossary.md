# Rust Overrides Glossary

Per-rule reference for `packages/rust/grammar.smtree.ts`: every named rule
override, conflict, and precedence declaration significant enough to need
explanation. Each entry covers what the rule/conflict addresses, why it's
needed (the specific ambiguity or shape mismatch), and what would break if
it were removed.

See [AGENTS.md § Wave-style decomposition before commits](../AGENTS.md) for
the convention this glossary exists to serve — long rationale comments in
`grammar.smtree.ts` move here instead of living inline.

---

### Module preamble — where the DSL globals come from (`packages/rust/grammar.smtree.ts:9`)

Tree-sitter's ambient DSL (`Rule` / `RuleOrLiteral` / `GrammarSchema` /
`GrammarSymbols` / `RuleBuilder` plus `seq` / `choice` / `repeat` / `repeat1` /
`optional` / …) reaches this file through `tree-sitter-cli/dsl.d.ts` listed in
`tsconfig.overrides.json`'s `types`, NOT via a `/// <reference>` directive —
a reference directive fails with TS2688 under this `rootDir`.

`prec` / `token` are deliberately NOT ambient here. They are imported from
`dsl-authoring.ts`, which shadows tree-sitter's ambient versions through
ordinary lexical scoping with semmetree's own `AuthoringRule`-typed re-exports of
the SAME runtime-injected functions: `const`-declared ambient globals don't
merge as overloads across files the way `declare function` does. `grammar()`
is the ambient global this file's default export calls, as tree-sitter's
own grammars do.

### `grammar(enrich(base), wire({…}))` (`packages/rust/grammar.smtree.ts:29`)

`export default grammar(enrich(base), wire({…}))` is rust's layer 1, the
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

Type inference: `B` infers from `base` (typed by `./base.ts`) through
`enrich(base)`, and `wire`'s config literal is contextually typed from
`grammar()`'s options parameter, so every rule, transform and groups
callback's `$` is a typed `ShapedSymbols` and each `previous`/`original` is the
precise per-rule post-enrich shape, with no `WireConfig` annotation anywhere. `vocabulary()` and
`reauthored()` callbacks get the same shaped `$`. The payload stays inline:
hoisting it into a separate `const config = {…}` would leave its callback
params implicitly `any`, since the literal has no contextual type at its
declaration site.

No type argument: `edits` and `options` infer on their own, which is what
lets every written path key be judged against the rule shapes (`EditsCheck`)
and every option address and binding for syntax and resolution
(`OptionsCheck`). An explicit type argument would disable inference for the
parameters after it and check nothing.

### `edits` — `variant()` arms in the `identifier '::' …` position (`packages/rust/grammar.smtree.ts`)

Widened choice-arm mints that land in Rust's `identifier '::' …` position hit
one of the grammar's most heavily hand-tuned ambiguities: turbofish generics vs
scoped path vs generic pattern vs tree-sitter's OWN internal
`_scoped_type_identifier_group1` auto-naming for an anonymous hidden rule
extracted from `scoped_type_identifier`'s body.

Adding pairwise or grouped `conflicts` entries for this cluster does not
converge — each lookahead context (bare, `for`, `impl`, generic_pattern-adjacent)
needs a DIFFERENT rule combination, which says the ambiguity isn't a fixed
closed set. The technique that works is inlining the mints semmetree controls,
dissolving their LR states entirely (the same move used for
`_except_clause_as_optional1`). Union-slot routing survives: inlining
substitutes the RULE's production at its call site and does not touch the alias
wrapping that call site, so each reference still produces its own labeled CST
node.

Under the `isSupertypeLike` structural mint decline these particular mints are
no longer produced, so there is currently nothing here to dissolve — but the
ambiguity cluster and the inlining remedy both remain live if a mint lands in
that position again.

### `impl_item` (`packages/rust/grammar.smtree.ts`)

`impl_item` is a full `rules:` replacement that splits the base rule's
`optional('!')` trait clause into two arms, so the co-optional trait clause
renders as a unit, and ends in its body alone: the base rule's
`choice(body, ';')` accepts `impl X;`, which rustc's parser refuses
("expected `{}`, found `;`"), so the replacement also declares
`accepts-invalid-syntax` with the bodiless forms as witnesses. Its variants are
declared with `variant()` in two patch sets: the trait-clause arms per arm
(`3/0/0/0` `positive_clause`, `3/0/0/1` `negative_clause`), then the positive
clause as the default arm.

### `range_pattern` (`packages/rust/grammar.smtree.ts:187`)

```text
				// range_pattern: the base rule is
				//   choice(
				//     seq(field('start', X), choice(             ← 0
				//       seq(enum('...', '..=', '..'), field('end', X)),  ← 0/1/0 "bounded"
				//       '..',                                             ← 0/1/1 "lower_bounded"
				//     )),
				//     seq(enum, field('end', X)),                ← 1 "upper_bounded"
				//   )
				// Arm 0 has no variant of its own, so its two inner variants
				// each take its sequence and the rule is three flat arms, each
				// holding its own `start` and `end`.
```

### `visibility_modifier` (`packages/rust/grammar.smtree.ts:204`)

```text
				// visibility_modifier — two variants at two nesting depths,
				// both addressed from the top-level rule (arm 0, a bare
				// `crate`, is already its own kind and takes no variant):
				//   - `1/1/0/1/3` path
				//                     → `visibility_modifier_public_scope_path`
				//     (inside the pub arm's `seq('(', choice(self, super,
				//     crate, seq('in', _path)), ')')` — the `seq('in', _path)`
				//     branch). Without this split the inner choice is
				//     heterogeneous and the shape classifier throws
				//     `'seq-member-optional-wrapping-choice-needs-variant-or-merge'`.
				//   - `1` public      → `visibility_modifier_public`
				//
				// Order matters: variant patches apply in iteration order, and
				// once `'1'` aliases arm 1 into `_visibility_modifier_public`, the
				// deeper `'1/1/0/1/3'` path can no longer descend into it.
				// Same convention the range_pattern entry above uses — put the
				// deepest paths first.
```

### `_visibility_modifier_public` (`packages/rust/grammar.smtree.ts:228`)

```text
				// visibility_modifier — lift the inner optional(seq('(', choice, ')'))
				// into a synthesized hidden kind (_visibility_modifier_public_scope) so
				// the polymorph variant's render template naturally references the
				// group via the children slot. Closes bug #3 (`pub()` → `pub`).
				// See: docs/archive/superpowers/specs/2026-05-15-024-assembled-group-synthesis-design.md
```

### `path` (`packages/rust/grammar.smtree.ts:237`)

```text
				// visibility_modifier_group1's choice is
				// `choice(self, super, crate, seq('in', _path))` — the bare seq arm makes
				// it a STRUCTURAL choice, so emitChoice renders only the first arm and
				// `pub(crate)` drops to `pub ( )`. Lift the seq arm into a named group so
				// the choice becomes all-symbol (canonical) and every arm renders.
				// (Followup: enrich should auto-lift structural choice arms.)
```

### `groups` — body-pattern entries (`packages/rust/grammar.smtree.ts`)

Every function-valued entry in `groups:` declares a STRUCTURAL PATTERN rather
than a rule body. Codegen creates `_<key>` as the hidden rule body and rewrites
every matching sub-tree as `alias($._<key>, $.<key>)`, so tree-sitter emits the
visible kind as a real CST node. Without the alias, tree-sitter inlines the
hidden `_*` rule, the kind never appears at runtime, and the node-side
slot stays permanently empty.

Two positions are covered entirely by this mechanism and therefore have no
`edits:` entry of their own: call arguments (synthesized as the visible
`argument` kind, mirroring `attributed_parameter`) and
`type_parameters` (via `attributed_type_parameter`, whose `metavariable`
overlap with `_type` is a derived conflict).

### `attributed_field_declaration` (`packages/rust/grammar.smtree.ts:253`)

```text
				// Pattern: attribute_item(s) attached to a struct field.
				// Used inline at every comma-separated position in
				// field_declaration_list. Without this lift, the parent's $children
				// flattens to alternating attribute_item / field_declaration entries
				// joined by commas (e.g. `#[attr],y: i32` instead of `#[attr] y: i32`).
```

### `attributed_enum_variant` (`packages/rust/grammar.smtree.ts:260`)

```text
				// Pattern: attribute_item(s) attached to an enum variant.
				// enum_variant_list uses SEQ(REPEAT(attribute_item), enum_variant)
				// inline at every comma-separated position.
```

### `attributed_parameter` (`packages/rust/grammar.smtree.ts:265`)

```text
				// Pattern: optional attribute_item attached to a function parameter.
				// parameters uses SEQ(CHOICE(attribute_item, BLANK), CHOICE(...)).
				// The semmetree IR normalizes CHOICE(x, BLANK) to optional(x).
				// Members: parameter | self_parameter | variadic_parameter |
				// '_' wildcard | _type (anonymous type).
```

### `attributed_type_parameter` (`packages/rust/grammar.smtree.ts:273`)

```text
				// Pattern: attribute_item(s) attached to a type parameter.
				// type_parameters uses SEQ(REPEAT(attribute_item), CHOICE(metavariable,
				// type_parameter, lifetime_parameter, const_parameter)) inline at every
				// comma-separated position.
```

### `argument` (`packages/rust/grammar.smtree.ts`)

A `groups:` entry: each call argument is `seq(repeat(attribute_item),
_expression)`, and the group makes that pair one visible `argument` node, as
`attributed_parameter` does for parameters. Call arguments are its only
site. The bindings read an argument with attributes as `argument`, and one
without as its expression.

### `attributed_element` (`packages/rust/grammar.smtree.ts`)

An array or tuple element with outer attributes: `seq(repeat1(attribute_item),
field('expression', _expression))`. An element list's item is
`choice(attributed_element, _expression)`, so the node exists only when an
element has attributes, and a plain element is its expression. The bindings
read it as `element.attributed`. Its body needs at least one attribute, so the
`argument` group, whose body takes none, doesn't absorb it.

### `attributed_ordered_field` (`packages/rust/grammar.smtree.ts:297`)

```text
				// ordered_field_declaration_list: each comma-separated position is
				// seq(repeat(attribute_item), optional(visibility_modifier), field('type', _type)).
				// Without this lift the parent's $children flattens to alternating
				// attribute_item / visibility_modifier / _type entries joined by commas
				// (e.g. `#[attr] pub i32` as three siblings instead of one unit).
				// Mirrors attributed_field_declaration (the brace-form `field_declaration_list`
				// sibling). A multi-slot repeated unit must be a visible node so the flat
				// parse can be reconstructed; this is step 1 of making multiplicity intrinsic.
```

### `type_argument` (`packages/rust/grammar.smtree.ts:308`)

```text
				// type_arguments: each comma-separated position after the first is
				// seq(choice(_type, type_binding, lifetime, _literal, block), optional(trait_bounds)).
				// The inner seq is a 2-slot unit (element type + optional bounds) that
				// auto-group synthesis lifts into `_type_arguments_repeat1` (inline).
				// Without a visible group the slot-grouping diagnostic fires and the
				// parent template fragments (type + bounds appear as separate flat slots).
				// `type_argument` makes the repeating unit a first-class visible kind so
				// `type_arguments` renders `<{{ type_argument | joinWithTrailing(",") }}>`.
				//
				// Conflict: choice($._type, ...) can begin with `metavariable` (same as
				// `_attributed_type_parameter`); declare the conflict to allow tree-sitter
				// to use lookahead.
```

### `match_block_arms` (`packages/rust/grammar.smtree.ts:323`)

```text
				// match_block: optional(seq(repeat(match_arm), alias(last_match_arm, match_arm))).
				// _match_block_optional1 is a two-slot inline seq (match_arm[] + last_arm field).
				// Without this group the template gates both arms on `{% if match_arm | isPresent %}`
				// — wrong for a single-arm match (last_arm present, match_arm absent). The visible
				// group collapses the parent optional to one slot so each slot renders independently.
				// The `field('last_arm', ...)` must be included in the body so the pattern matches
				// the post-transform sub-tree (the transforms: entry adds the field wrapper first).
				// NO alias() around last_match_arm: enrich UN-ALIASES the base's
				// `alias(last_match_arm, match_arm)` to keep parse-kind dispatch injective
				// (both arms surfaced as kind `match_arm`), so the post-enrich sub-tree this
				// pattern must equal holds a plain `$.last_match_arm` ref. The stale alias form
				// silently matched nothing (caught by `body-pattern-zero-match`).
				// Fixes Copilot PR review comments #1–#3 (template gating + render order).
```

### `token_repetition` (`packages/rust/grammar.smtree.ts:339`)

```text
				// token_repetition: `$( _tokens* ) <sep>? <op>` —
				//   seq('$'[0], '('[1], repeat(_tokens)[2], ')'[3],
				//       optional(pattern '[^+*?]+')[4], enum('+'|'*'|'?')[5]).
				// The optional separator pattern (pos 4) and repetition operator enum
				// (pos 5) are both unnamed nonterminal slots → both fall back to `content`,
				// colliding on `_content` (the double `{{ content }}` in the template).
				// Name them so each gets its own slot.
```

### `token_repetition_pattern` (`packages/rust/grammar.smtree.ts:351`)

```text
				// token_repetition_pattern: same shape as token_repetition — the optional
				// separator pattern (pos 4) and the repetition operator enum (pos 5) are
				// both unnamed → 2 `content` slots. Name them.
```

### `field_initializer_list` (`packages/rust/grammar.smtree.ts:359`)

```text
				// field_initializer_list: name the naked initializers choice (was an
				// unresolvable `content` slot).
```

### `tuple_pattern` (`packages/rust/grammar.smtree.ts:365`)

```text
				// tuple_pattern: name the naked elements choice (was an unresolvable
				// `content` slot).
```

### `closure_parameters` (`packages/rust/grammar.smtree.ts:371`)

```text
				// Naked-choice field names (was unresolvable `content` slots).
```

### `match_block` (`packages/rust/grammar.smtree.ts:388`)

```text
				// match_block: seq('{', optional(seq(repeat(match_arm),
				//   alias(last_match_arm, match_arm))), '}').
				// The trailing `alias($.last_match_arm, $.match_arm)` is a SECOND unnamed
				// positional child alongside the `repeat(match_arm)` array — BOTH surface as
				// kind `match_arm`, so the slot model can't distinguish them by kind (the
				// "multiple unnamed children in sequence" case). Field the trailing arm so it
				// routes to a distinct NAMED slot instead of colliding with the array. Path:
				// member 1 (optional) → its content seq → member 1 (the alias).
```

### `async_block` (`packages/rust/grammar.smtree.ts:400`)

```text
				// async_block: seq('async', optional('move'), $.block).
				// Field-promotion wave 1 (016 task #23): label the standalone
				// optional `move` punct as `move` so render preserves it
				// (`async move { ... }` vs `async { ... }`). Naming follows the
				// `<token>` convention enrich uses for auto-promotion
				// (016 task #30); kept hand-promoted because the hand-emitted
				// template renders without the spacing that auto-promotion
				// introduces (the `async move {}` parity fixture round-trips
				// only with this entry).
```

### `array_expression` (`packages/rust/grammar.smtree.ts`)

Reauthored with `accepts-invalid-syntax`:
upstream puts a repeat of `attribute_item` after `[`, ahead of both forms,
so it accepts `[#[a]]` and `[#[a] 1; 3]`. Rust allows an outer attribute
only before an element of the comma form. rustc rejects `[#[a]]`, and
`[#[a] 1; 3]` fails the stable feature gate on expression attributes,
because the repeated operand isn't an attribute position. The rule drops
that repeat and writes the comma form's list in enrich's form as
`_array_expression_list_elements`, shown as `array_expression_list_elements`,
whose item is `choice(attributed_element, _expression)`: an element carries
its own attributes.

The `edits:` entry splits the choice at `1` into the variants `semi`
(`1/0`, its operand fielded `element`) and `list` (`1/1`, `arm.default`:
a bare list is what most callers mean by an array expression).

### `attribute` (`packages/rust/grammar.smtree.ts:426`)

```text
				// attribute: seq(_path, optional(choice(seq('=', field('value',
				// _expression)), field('arguments', delim_token_tree)))).
				// storageName collision: _path (pos 0) and the optional choice
				// (pos 1) both infer storageName='children'. Promote the path at
				// pos 0 to a named field; the expression/arguments side already
				// has inner field() wrappers and stays as $children.
```

### `block` (`packages/rust/grammar.smtree.ts:436`)

```text
				// block: seq(optional(seq(field('label', label), ':')), '{',
				// repeat(_statement), optional(_expression), '}').
				// storageName collision: repeat(_statement) at pos 2 and
				// optional(_expression) at pos 3 both infer storageName='children'.
				// Promote the trailing expression to a named field; statements stay
				// as $children.
```

### `bounded_type` (`packages/rust/grammar.smtree.ts:446`)

```text
				// bounded_type: 2 field(s)
```

### `closure_expression` (`packages/rust/grammar.smtree.ts`, `edits:`)

A closure's body is a block or an expression, each with a form of its own;
`expr` is the default. With a return type the body has to be a block, which only
the `block` form can say.

### `extern_modifier` (`packages/rust/grammar.smtree.ts:486`)

```text
				// extern_modifier: 1 field(s)
```

### `function_modifiers` (`packages/rust/grammar.smtree.ts:489`)

```text
				// function_modifiers — base is
				//   repeat1(choice('async', 'default', 'const', 'unsafe', $.extern_modifier))
				// Wrap the inner choice (path `0` = repeat1's content) with a single
				// `field('modifier')`. Tree-sitter then reports the per-arm token
				// union in node-types.json under `function_modifiers.fields.modifier`,
				// which lets semmetree surface the modifier set as an enum / bitflag
				// (ADR-0012) rather than dropping the anonymous arms from $children.
```

### `_` (`packages/rust/grammar.smtree.ts:497`)

```text
					// Wildcard `_` forces path-mode (a pure numeric key `0`
					// would trigger flat-mode, which descends into each choice
					// arm individually rather than wrapping the whole choice).
					// At a single-content wrapper (REPEAT1), wildcard means
					// "descend into the content and patch there" — equivalent
					// to `field('modifier', <inner choice>)`.
					//
					// TODO(ADR-0012 bitflag): the resulting type
					//   `modifier: NonEmptyArray<"async" | "default" | "const" |
					//    "unsafe" | ExternModifier>`
					// is correctly enum-shaped but each modifier is genuinely
					// mutually-exclusive and set-like (order doesn't matter,
					// duplicates aren't meaningful). This ought to surface as a
					// Bitflag<FunctionMod, …> brand so the Config / Loose surface
					// projects to a flags enum instead of an array. Deferred —
					// needs bitflag detection in the walker for the repeat1+field
					// combination, not just seq-positioned boolean-keyword slots.
```

### `visibility_modifier` (`packages/rust/grammar.smtree.ts:517`)

```text
				// visibility_modifier — replaces the hand-authored rule below
				// that wrapped bare keywords in `_kw_pub` / `_kw_in` hidden
				// SYMBOLs so FIELD would survive tree-sitter normalization.
				// The one-arg `field('pub')` / `field('in')` placeholders land
				// on bare STRINGs; `maybeKeywordSymbol` (dsl/primitives/field.ts)
				// auto-synthesizes `_kw_pub` / `_kw_in` hidden rules and swaps
				// each STRING for a SYMBOL ref — same net effect, zero hand-
				// authored rule body.
				//
				// Base shape:
				//   choice(
				//     $.crate,                                 ← 0
				//     seq(                                     ← 1
				//       'pub',                                 ← 1/0        ← field('pub')
				//       optional(seq(                          ← 1/1
				//         '(',                                 ← 1/1/0/0
				//         choice(                              ← 1/1/0/1
				//           $.self,                            ← 1/1/0/1/0
				//           $.super,                          ← 1/1/0/1/1
				//           $.crate,                          ← 1/1/0/1/2
				//           seq(                              ← 1/1/0/1/3
				//             'in',                           ← 1/1/0/1/3/0 ← field('in')
				//             $._path,                        ← 1/1/0/1/3/1
				//           ),
				//         ),
				//         ')',                                 ← 1/1/0/2
				//       )),
				//     ),
				//   )
```

### `function_type` (`packages/rust/grammar.smtree.ts:551`)

```text
				// function_type: top-level seq is
				//   [for_lifetimes, prec(call, seq(choice(trait, pointer), parameters)),
				//    optional(->return_type)]
				// The choice at position 1 inner-seq[0] chooses between trait form
				// (bare type with field('trait', ...)) and fn form (seq with
				// optional modifiers + 'fn' literal). Template walker drops the
				// 'fn' literal because it's only in one arm. Polymorph-split each
				// arm. prec is transparent to path addressing, so path `1/0` is
				// the choice inside.
```

### `gen_block` (`packages/rust/grammar.smtree.ts`)

```text
				// gen_block: seq('gen', optional('move'), $.block).
				// Symmetric to async_block — label the optional `move` punct as
				// `move` so render preserves it. Kept hand-promoted for
				// the same render-spacing reason as async_block (see note above).
```

### `generic_type` (`packages/rust/grammar.smtree.ts`)

The base rule is deliberately left unchanged. The wire `$type` is the grammar
symbol stamped by the native read, so a node parsed through
`alias($.generic_type_with_turbofish, $.generic_type)` arrives as
`generic_type_with_turbofish` even though tree-sitter's display tree labels it
`generic_type` — consumers get the source-typed view with no rewrite step. The
turbofish punct itself is field-labeled on the source kind (the
`generic_type_with_turbofish` positional override below). Validator reparse
candidates key on `generic_type_with_turbofish` directly, reparsed in a
context that accepts a turbofish.

### `index_expression` (`packages/rust/grammar.smtree.ts:604`)

```text
				// index_expression: 2 field(s)
```

### `macro_invocation` (`packages/rust/grammar.smtree.ts:610`)

```text
				// macro_invocation: 1 field(s)
```

### `mod_item` (`packages/rust/grammar.smtree.ts:615`)

```text
				// mod_item: two forms — `mod name;` (external) vs `mod name { ... }`
				// (inline). Polymorph-split so each form's template emits the
				// right terminator (trailing `;` vs `{...}` body).
```

### `negative_literal` (`packages/rust/grammar.smtree.ts:620`)

```text
				// negative_literal: 2 field(s)
```

### `or_pattern` (`packages/rust/grammar.smtree.ts:637`)

```text
				// or_pattern polymorph splits '0' (binary) / '1' (prefix).
				// Field labels land on base-shape choice arms pre-alias.
```

### `pointer_type` (`packages/rust/grammar.smtree.ts:645`)

```text
				// pointer_type: position 1 is `choice('const', $.mutable_specifier)`.
				// Wrapping the choice as `field('mutable_specifier')` makes BOTH
				// the `const` string and the `mutable_specifier` symbol route to
				// the named slot at readUntypedNode time, so the template can emit the
				// actual qualifier text instead of hardcoding "const".
```

### `raw_string_literal` (`packages/rust/grammar.smtree.ts`, `edits`)

Two patch sets: `alias()` placeholders on positions 0 and 2, then fields on
all three. The delimiters are HIDDEN external-scanner tokens
(`$._raw_string_literal_start` / `_end`), invisible in the CST, so their
per-occurrence text (the hash-run width, `r#"` vs `r###"`) never reached the
read layer and render had to invent a fixed spelling. The placeholders re-face
each token in place as a named kind (`raw_string_literal_start` / `_end`) so
the real text survives as a captured slot; wire mints no hidden rule for them
because the names are base externals (`baseExternalNames`).

### `range_expression` (`packages/rust/grammar.smtree.ts`, `edits`)

`range_expression` is a flattened parent: its four arms are the variant
kinds `range_expression_bounded`, `_lower_bounded`, `_upper_bounded` and
`_unbounded`, and the
parent itself is a supertype with no node of its own.

Three patch sets in order. `{ '-1': alias('range_expression_unbounded') }` first:
the bare `..` arm (RangeFull, `let x = ..;`) is a lone literal, so it becomes
`alias($._range_expression_unbounded, $.range_expression_unbounded)` over the
hidden rule the alias mints. Then the field labels of the
three sequence arms (`start`, `operator`, `end`), which land on the
base-shape choice arms; the bare arm is left unfielded. Then the `variant()`
splits `'0'..'3'`.

The bare arm must stay unfielded. A `variant()` keeps the field of a field
arm, so a fielded bare arm would stay a label-routed arm of the parent beside
three union arms, and the parent would not flatten. The alias must stay too:
a `variant()` on the plain literal makes the bare kind a token with no slot,
which is a different kind class from its three siblings.

The rule itself is reauthored to drop upstream's `prec.left(1)` from the bare
arm. With it, a `..` before an operator that can also start an expression is
reduced first, so `a[..*n]`, `a[..-1]` and `a[..&n]` parse as a binary
expression on a bare range; rustc reads each as a range up to the operand. An
entry on the minted hidden rule can't drop it, because the precedence wraps the
arm from outside and a path passes through it.

rustc takes what follows the dots as the end wherever it can begin an
expression, except `{` where a struct literal can't stand. Two parts of the
rule say so. Before an operand that starts like an operator (`*n`, `-1`, `&n`,
`|x| x`, `<T>::X`), or like a call or an index (`(`, `[`), or another range
(`..a`), the scanner emits
`_before_operand`, an optional token of no width that only the arms with
an end hold, so the dots can't end the range there. The scanner gives no such
token before `{`. The arm that starts with the dots stands below the bare one
(`prec(-1)`) instead: where a block can follow, the bare arm wins, and
everywhere else the block is the end. `semmetree`'s readings are compared with
rustc's in `packages/tools/tests/rust-ranges.test.ts`.

### Statement lists (`packages/rust/grammar.smtree.ts`, `listedStatement`)

rustc ends a statement at a block that begins it (`{}`, `if`, `match`,
`unsafe {}`, a loop) and at a macro call in braces, unless a `.` or a `?` goes
on with it. What follows begins the next statement, also where the parser could
take it as an operator: `{} || b;`, `m! { a } *c;`. The statement list of
`block` and of `source_file` therefore holds two arms that end with
`_before_operand`, the token the scanner gives before such text. They stand in
the list and not in `_statement` or `expression_statement`, because a supertype
holds one symbol an arm. The token has the role `lookahead`, so the model
reads both arms without it, and the nodes they make are the ones `_statement`
makes. `_macro_statement` is a narrower copy of `macro_invocation`, shown as it.

A macro call in parentheses or brackets does not end its statement, so
`matches!(x, A) || y` stays one expression. `async` and `gen` blocks don't
either: they are operands, and `_expression_ending_with_block` leaves them out.

### `return_expression`, `yield_expression`, `break_expression` (`packages/rust/grammar.smtree.ts`, `operand`)

What these words take begins right after them. The scanner's `_before_operand`
says so where the text starts like an operator, so `return || b` returns a
closure. The token always brings the operand with it. Were it optional before an
optional operand, the parser could stop between the two and read `||` as the
operator.

### `reference_pattern` (`packages/rust/grammar.smtree.ts:681`)

```text
				// reference_pattern: 2 field(s)
```

### `reference_type` (`packages/rust/grammar.smtree.ts:686`)

```text
				// reference_type: 2 field(s)
```

### `self_parameter` (`packages/rust/grammar.smtree.ts:689`)

```text
				// self_parameter: canonical tree-sitter-rust has no fields here;
				// labels below are ours. `&` is the lifetime marker (pos 0,
				// routed through _kw_lifetime so FIELD survives). `$.lifetime`
				// at pos 1 is the explicit lifetime name ('a etc.) — distinct
				// name to avoid colliding with pos 0's label.
```

### `shorthand_field_initializer` (`packages/rust/grammar.smtree.ts:698`)

```text
				// shorthand_field_initializer: 2 field(s)
```

### `source_file` (`packages/rust/grammar.smtree.ts:704`)

```text
				// source_file: 2 field(s)
```

### `static_item` (`packages/rust/grammar.smtree.ts:709`)

```text
				// static_item: 2 field(s)
```

### `struct_item` (`packages/rust/grammar.smtree.ts`)

Three body shapes: brace (`{ … }`), tuple (`(…)` + `;`), and unit (`;`). Each
is polymorph-split into its own visible variant so the trailing `;` on the
tuple and unit forms gets rendered — the flat template dropped it, because `;`
is an anonymous token not routed to any field.

### `trait_item` (`packages/rust/grammar.smtree.ts:720`)

```text
				// trait_item: seq(
				//   optional($.visibility_modifier),  // pos 0
				//   optional('unsafe'),                // pos 1  →  '1/0' = bare 'unsafe'
				//   'trait', ...
				// )
				// Field-promotion wave 1 (016 task #23): label the standalone
				// optional `unsafe` punct as `unsafe` so render preserves
				// it (`unsafe trait Foo { ... }` vs `trait Foo { ... }`). Kept
				// hand-promoted for the same render-spacing reason as async_block
				// (see note above).
```

### `try_expression` (`packages/rust/grammar.smtree.ts:734`)

```text
				// try_block: 1 field(s)
				// try_expression: 2 field(s)
```

### `tuple_expression` (`packages/rust/grammar.smtree.ts`)

Upstream writes the element list inline, with a separator required after the
first element: `seq(_expression, ','), repeat(seq(_expression, ',')),
optional(_expression)`. That separator is what makes `(1,)` a tuple and `(1)` a
parenthesized expression.

Reauthored with `rejects-valid-syntax`: upstream gives the tuple one
repeat of `attribute_item` after `(` and none on its elements, so it
rejects `(1, #[a] 2)`, which Rust accepts. Rust allows an outer attribute
before any tuple element. The rule writes the list in enrich's form as
`_tuple_expression_elements`, shown as `tuple_expression_elements`. Its
`item` is `choice(attributed_element, _expression)`, as in an array, and the
tuple's field is `elements`. The separator after the first element is kept, so
`(1,)` is still a tuple and `(1)` a parenthesized expression.

### `tuple_type` (`packages/rust/grammar.smtree.ts`)

Nothing is authored. Upstream writes `seq('(', sepBy1(',', _type),
optional(','), ')')`; enrich hoists the separated run as the list kind
`types` (item field `item`), and the owner's slot is `types`. The trailing
comma is the list's optional one, so a one-element `(T)` renders without it.

### `type_item` (`packages/rust/grammar.smtree.ts:760`)

```text
				// type_item: 3 field(s)
```

### `unary_expression` (`packages/rust/grammar.smtree.ts:771`)

```text
				// unary_expression — label both the operator token (pos 0) and
				// the operand expression (pos 1). overrides.json promotes both
				// to fields at readUntypedNode time; the walker needs matching IR
				// fields so the template emits `$OPERATOR$OPERAND` instead of
				// `$OPERATOR $$$CHILDREN` (which reads empty after field promotion).
```

### `variadic_parameter` (`packages/rust/grammar.smtree.ts:786`)

```text
				// variadic_parameter: 1 field(s)
```

### `expression_statement` (`packages/rust/grammar.smtree.ts:789`)

```text
				// expression_statement: choice(seq(_expression, ';'),
				//                              prec(1, _expression_ending_with_block)).
				// Heterogeneous — the ';'-terminated form and the block-ending
				// form have structurally distinct templates. Each becomes its
				// own variant child kind.
```

### `foreign_mod_item` (`packages/rust/grammar.smtree.ts:799`)

```text
				// foreign_mod_item: upstream's choice at pos 2 also takes a `;`.
				// The Rust Reference's ExternBlock requires its braces and
				// rustc refuses `extern "C";`, so only
				// field('body', declaration_list) stays.
```

### `match_arm` (`packages/rust/grammar.smtree.ts:807`)

```text
				// match_arm: seq(repeat(choice(attribute_item, inner_attribute_item)),
				//   field('pattern', match_pattern), '=>', choice(...)).
				// storageName collision in synthesized form kinds: the
				// repeat(choice(attribute_item, inner_attribute_item)) at pos 0 and
				// the variant symbol at pos 3 both infer storageName='children'.
				// Promote attribute_item to named field; the variant child stays as
				// $children. Field patch (flat mode) runs before variant patches
				// (path mode) via array-of-patch-sets.
```

### `line_comment` (`packages/rust/grammar.smtree.ts:817`)

```text
				// line_comment: choice at pos 1 between regular double-slash,
				// doc-comment, and regular content. Each arm has its own
				// distinct literal prefix.
```

### `token_tree_pattern` (`packages/rust/grammar.smtree.ts:826`)

```text
				// token_tree_pattern / token_tree / delim_token_tree: each is
				// choice(seq('(', repeat(inner), ')'), seq('[', ..., ']'), seq('{', ..., '}')).
				// Three delimiter-variants — distinct opening/closing literals per
				// arm, same inner content. Split so each arm owns its template.
```

### `block_comment` — no variant entry (`packages/rust/grammar.smtree.ts`)

Deliberately absent from `variants:`. The inner choice at `1/0` branches on the
doc-marker form vs a bare `_block_comment_content`, but the latter is an
EXTERNAL token produced by a lexer callback. The variant hoist tries to
reference `_block_comment_content` from a generated hidden rule, and
tree-sitter rejects that as "used as both an external token and a non-terminal
rule". Supporting it needs either conflicts-awareness in the hoist or a
merge-branches path that leaves the external-token branch unextracted.

### `_token_tree_punctuation` (`packages/rust/grammar.smtree.ts:867`)

```text
				// _token_tree_punctuation — the punctuation choice previously
				// inline at _non_special_token's position 7 (TOKEN_TREE_NON_SPECIAL_PUNCTUATION
				// from the base grammar, copied verbatim). `alias('token_tree_punctuation')`
				// below is the one-arg placeholder form; despite its own doc
				// comment ("resolvePatch fills it in with the original content at
				// the patch target"), confirmed via packages/rust/.smtree/src/grammar.json
				// that pre-declaring this rule makes THIS declaration's body the
				// real compiled content — the "auto-fill from original" behavior
				// does not apply once a same-named rule already exists. (An
				// earlier attempt left this as a placeholder-only sentinel
				// matching a single literal; that silently replaced all 41
				// punctuation literals with just that one character, turning the
				// comma into a genuine parse error — caught by checking the
				// compiled grammar.json directly, not by trusting the doc comment.)
```

### `_non_special_token` (`packages/rust/grammar.smtree.ts`)

Rewritten in `rules:` as a choice of the base's first six alternatives, the
second under the empty `tokens` reserved set,
`prec.right(0, alias($._token_tree_punctuation, $.token_tree_punctuation))` and
`$._token_keywords`.

Position 6 of the base, a primitive type's name, goes. rustc reads `i32` in a
token tree as an identifier, and `identifier` takes any word there, so without
the arm the parser gives one. Aliasing the arm to `identifier` instead would not
do: the lifted `_primitive_type` is a rule, so the parser would hold a second
symbol named `identifier`, and enrich splits such a display off.

Position 7 of the base's 37 alternatives is the punctuation run inside a token
tree (`,`, `::`, `->`, …): a bare anonymous `prec.right(repeat1(choice(...)))`
arm that tree-sitter never names, so the read routed it to `$other` and
punctuation between token-tree elements (the comma in `m!("hi", x)`) was lost on
render. The WHOLE arm is replaced by a bare aliased reference to the
`_token_tree_punctuation` rule — no repeat of our own. Two other shapes were
tried and rejected: aliasing only the inner choice while keeping
`prec.right`/`repeat1` compiles but creates a genuine nested-repeat ambiguity
(this rule's repeat vs the outer `_delim_tokens`/`_tokens` repeat one level up,
both able to absorb a run of consecutive punctuation) that needed `conflicts:`
entries to generate and still materialized `token_tree_punctuation` as its own
singular field instead of folding into `_delim_tokens`'s array; aliasing the
choice's first member alone silently covered only `'+'`. With no inner repeat,
the outer repeat alone produces one `token_tree_punctuation` array element per
consecutive punctuation token, matching how every other element reaches that
array.

Positions 8–36 (the bare `'` and the 28 reserved-word literals
`'as'`…`'while'`) are consolidated into the single `_token_keywords` reference,
mirroring the punctuation treatment. `_token_keywords`'s body is pure
bare-STRING members with no symbol refs, so link's `classifyHiddenChoiceRule`
admits it as an ENUM (its string-literal-only admission check), not a SUPERTYPE
— the keywords get type/enum/factory representation instead of being invisible
to the type system.

### `_use_clause` (`packages/rust/grammar.smtree.ts`, `edits`)

The use list is the default, so an array where a use clause goes is the list of its items: `use {a, b};`. No other use
clause takes an array.

### `use_wildcard` (`packages/rust/grammar.smtree.ts:1045`)

```text
				// use_wildcard — re-authored as a VISIBLE clause group. Base was the
				// double-optional `seq(optional(seq(optional($._path), '::')), '*')`, which
				// (once detectClause is gone) the enrich auto-hoist inlines into a presence-
				// less group → renders `::*`. Here the `path ::` prefix is a hidden but
				// NON-inlined group `_use_wildcard_clause` with a single mandatory `path`
				// field: as a real node it carries a populated presence slot, so the parent
				// gates the whole prefix (incl. `::`) by the clause's presence → `path::*`
				// or `*`. (Drops the ~invalid bare-path `use ::*` form, which was never valid.)
```

### `_where_clause_group1` (`packages/rust/grammar.smtree.ts:1056`)

```text
				// _where_clause_group1 — enrich's visible-group hoist extracts base
				// where_clause's predicate list (sepBy1(',', where_predicate) +
				// trailing optional ',') into this hidden backing rule. Base
				// tree-sitter-rust resolves the trailing-comma-vs-next-predicate
				// shift/reduce with prec.right ON where_clause; the hoist moves those
				// productions out of that annotation's scope, so restore the same
				// right-associativity on the hoisted body (`where 'a: 'b, 'c: 'd` must
				// shift at `, • '`, not end the group).
```

### `_pattern` (`packages/rust/grammar.smtree.ts`, `edits`)

`_pattern: { '-1': alias('wildcard_pattern') }`. The wildcard `_` is a bare
literal alternative (the last arm) of the `_pattern` supertype choice. At
multi-valued list positions (`sepBy(',', $._pattern)` in tuple_struct_pattern,
tuple_pattern, slice_pattern, closure parameters) tree-sitter surfaces `_` as
an anonymous child that the read's named-only capture drops. The `alias()`
placeholder rewrites the arm as `alias($._wildcard_pattern, $.wildcard_pattern)`,
giving it a real node so every `_pattern` list position round-trips without
render-side heuristics. `_wildcard_pattern` is authored in `rules:` so the
placeholder mints nothing new. Keyword-carrier hidden rules (`_kw_async`,
`_kw_pub`, …) are not authored anywhere: `maybeKeywordSymbol` (field.ts)
synthesizes them whenever a one-arg `field('name')` patch lands on a bare
STRING — see `function_modifiers` / `visibility_modifier`.

### `reference_expression` (`packages/rust/grammar.smtree.ts`)

```text
				// reference_expression — reference mode is one optional choice after `&`:
				// `raw const`, `raw mut`, or `mut`. Each arm owns its tokens, and the
				// three are declared with variant() through the optional (`1/0/0`,
				// `1/0/1`, `1/0/2`), so they hoist whole-arm with the absent case
				// (`& x`) as `reference_expression_bare`: the parent flattens into a
				// supertype of raw / raw_mutable / mutable / bare. `&` is a bare literal,
				// not a field (fielding it forced `_kw_reference` LR routing).
```

### `_impl_item_unsafe_marker` (`packages/rust/grammar.smtree.ts:1128`)

```text
				// _impl_item_unsafe_marker — the `unsafe` keyword of impl_item as a
				// fielded marker rule (see `impl_item` above for the variant split).
```

### `_let_chain` (`packages/rust/grammar.smtree.ts`, `edits`)

The base rule is unchanged; `edits:` fields both operands of every arm
(`'<arm>/0': field('left')`, `'<arm>/2': field('right')`). Enrich leaves the
arms in place because the choice is a self-referential fold (see
`selfReferentialFoldOf`), so the patch paths address upstream's five arms.

```text
				// _let_chain — left-recursive `left && right` chain where each
				// operand independently ranges over {_let_chain, let_condition,
				// _expression} (base grammar has neither operand field-named).
				// Un-fielded, the 5 choice arms' 10 operand positions get
				// kind-derived storageNames ("let_chain"/"let_condition"/
				// "expression") that collide across arms once merged onto this
				// owner kind. Fielding BOTH operands with the SAME name
				// ('left'/'right') across every arm is the "genuinely one
				// combined slot" case: each field stays eligible for the
				// named-slot merge path, collapsing to a single `left` slot and
				// a single `right` slot (each a union of the 3 operand kinds)
				// instead of 3 colliding positional slots.
```

### `expectTestFailures` (`packages/rust/grammar.smtree.ts:1183`)

```text
			// renderAs — semmetree-side rule bodies for external scanner symbols.
			// These bodies are used by semmetree's slot/render/factory pipeline ONLY;
			// they are stripped before the grammar reaches tree-sitter (the C
			// external scanner still produces these symbols during parsing).
			//
			// Doc comment markers — semmetree-side declarations of the marker character.
			// Tree-sitter's external scanner still produces these tokens; renderAs
			// entries let semmetree's render/factory/from pipelines know the literal
			// text without depending on tree-sitter to expose it.
			//
			// Line markers (_outer_line / _inner_line) are upstream rules with
			// IMMEDIATE_TOKEN bodies, so semmetree renders them from those bodies and
			// they have no renderAs entry (renderAs keys are externals only). Block
			// markers (_outer_block / _inner_block) are pure externals with no
			// grammar body.
			//
			// Rust doc-comment syntax:
			//   ///outer line doc      — outer line marker is '/' (lexer consumes '//' first)
			//   //!inner line doc      — inner line marker is '!'
			//   /**outer block doc*/   — outer block marker is '*'
			//   /*!inner block doc*/   — inner block marker is '!'
			//
			// Raw string literal delimiters — static (1-hash form only).
			// Round-trip will fail for `r##"..."##` etc. Factory-side benefit: no
			// delimiter-count parameter needed.
			// Known-failing generated nodes.test.ts kinds — tracked defects, not
			// silenced mysteries. Remove an entry + regen when its issue is fixed.
```

### `float_literal` (`packages/rust/grammar.smtree.ts`, `renderAs:`)

Upstream's external scanner reads a float, so its parts are authored here: the
digits (`content`) and the suffix (`suffix`), `1.0f32`. The scanner takes more
than the language does, any `u`, `i` or `f` with digits behind it, and the
pattern follows the scanner, because a text it doesn't match would leave the
node without parts.

### `_raw_string_literal_start` (`packages/rust/grammar.smtree.ts:1223`)

```text
				// Raw string literal delimiters — static (1-hash form only).
				// Round-trip will fail for `r##"..."##` etc. Factory-side
				// benefit: no delimiter-count parameter needed.
```

### `expectDiagnostics` (`packages/rust/grammar.smtree.ts`)

The `rule-reauthored-without-cause` floor: `rules:` entries that replace an
upstream rule (or an enrich mint on it) whose shape no current diagnostic
provokes. Each stays because deleting it makes the output worse or breaks
generation; the floor only shrinks.

- `_non_special_token` (declared `'alias-shape'`, unverified: no detector, beside a verified `'misreads-valid-syntax'` for the dropped primitive type arm): kept: `options:` is coupled to the
  re-authored shape (`token_tree_punctuation/","/after` names no site without
  it). missing detector: 'alias-shape' ← an alias spanning part of a seq, or a restructure that changes the parse.
- `impl_item` (declared `'alias-shape'`, unverified: no detector): kept: a patch is coupled to the re-authored
  shape (`impl_item` path `3/0/0/1` does not exist upstream). missing detector: 'alias-shape' ← an alias spanning part of a seq, or a restructure that changes the parse.
- `reference_expression` (declared `'alias-shape'`, unverified: no detector): without it tree-sitter generate
  fails. missing detector: 'alias-shape' ← an alias spanning part of a seq, or a restructure that changes the parse.

Shape floors (the compiler has no model for these shapes yet; each blocks
without its entry):

- `unclassifiable-shape` on `_let_chain`: a choice with structured arms beside
  leaves. Resolve with `rule(name, body)` in `edits:` naming the structured
  arm as its own rule.

The `portable-kind-unclaimed` floor: the kinds a route seats that no claim or container reads, so a portable read of one carries the raw node. The floor only shrinks: once a claim reads a kind, its entry matches nothing, and generation stops until the entry goes. `impl_item_negative_clause` (`impl !Send for X {}`) leaves when a claim reads it. `impl_item_positive_clause` is seated unread only in `impl Send for X;`, which rustc rejects ("expected `{}`, found `;`"), and leaves when a patch refuses that form.
