# Groups seat on their parent

> **Status:** Built, except "A node's type knows its arm", which
> `../plans/2026-12-02-arm-shapes.md` plans. The overlay emits five seatings:
> arm, flatten (called `splice` below), elements, tuple and forwarded. The seat
> is decided in `compiler/model/sub-factories.ts` and serialized for every
> hoisted slot value in `node-model.json5`.

## Problem

A group is a hidden sequence that binds co-optional slots to one another:
`optional(seq('(', field('parameter', …), optional(field('type', …)), ')'))`
in a catch clause, `repeat1(seq(field('operators', …), field('primary_expression', …)))`
in a comparison, the three arms of a `for` header. The parser needs it as a
rule; the author of an override mints or names it to give the parse tree
enough structure. Neither of those is a reason for a user of the factories
to see it: the intent of a group is "these slots come and go together", and
the honest surface for that is the parent's config, narrowed by types.

Groups reach the model by four routes and the model treats them by a fifth
fact that none of the routes state:

| Route | Example | Who authored it |
|---|---|---|
| `variant()` in the override lifts a choice arm into `_<parent>_<variant>` | `_for_header_let_const_kind` | us |
| `groups:` in the override mints a named hidden rule | `_comparison_operator_comparator` | us |
| enrich's clause hoist mints `_<parent>_group<n>` | `_catch_clause_group` | enrich |
| the upstream grammar's own hidden sequences | `_key_value_pattern`, `_type_query_*` | tree-sitter |

Link decides which of these are "a form of the parent" by `hasAnyField`: a
hidden SEQ containing a `field()` anywhere is added to `hoistedKinds`, one
without is left as an ordinary kind. The declaration plays no part. So the
same `groups:` surface lands on two different generated surfaces:
`type_argument`, `attributed_parameter`, `visibility_modifier_in_path` and
`yield_from_clause` carry no field and are ordinary kinds with a flat `ir`
entry, while `match_block_arms`, `attributed_ordered_field` and
`comparison_operator_comparator` carry one and are hoisted.

Hoisted kinds are correctly kept off the flat `ir`. Their only path to a
user is the polymorph overlay, which mounts an arm on the parent's namespace
as a sub-factory. That derivation fires only for a parent with exactly one
single-valued choice slot, a forwarded target, or a lone enum choice, so a
parent with a second choice slot (`for_in_statement` has the in-or-of
operator, `export_statement` has several) or a repeated seat gets nothing:

| Grammar | hoisted | mounted | unmounted, builder exists |
|---|---|---|---|
| rust | 33 | 30 | 3 |
| typescript | 40 | 29 | 11 |
| python | 8 | 6 | 2 |

And a config-shaped parent handed an inline object in a group's seat passes
it through unbuilt (`const _content = config.content;`) while typing the seat
as the group's Built, so the strict rebuilds spell the intended surface and
fail both the type-check and the node (`Missing field _operators`).
Only the forwarded parent (`buildMatchBlock`) builds its group from a config.

## Decision

### The hoisted stamp is declared, never inferred

`hasAnyField` is retired. Every route that creates a group stamps
`annotations.hoisted` on the rule it creates: the variant lift in the
transform, the `groups:` mint and the clause-hoist mint in enrich, and the
group lift in link. The annotation is the only representation of the fact:
there is no `hoistedKinds` set and no model flag. `withKindFacts` carries a
rule's whole annotations bag across every root rebuild, and each reader
takes the fact off the rule it holds — normalize's inline gate,
`resolveGroupOrMultiInlineTarget`, `classifyNode`'s list peel, the overlays,
the surface exclusions in bundle / `ir` / `is` / consts / generated tests,
and the node model, which serializes `annotations` for the tools. A base
emitter never branches on hoisting: a hoisted kind keeps its class, its shape
and its builder, and the overlay passes what that builder produces — a built
compound, a kind id, verbatim text — through the parent's builder.

A hidden rule that no sittir route minted carries no stamp and is an
ordinary hidden rule: the upstream grammar's own hidden sequences
(`_number`, the `_type_query_*` rules, `_key_value_pattern`) and an authored
hidden rule that a parent merely aliases (`_impl_item_positive_clause`,
`_extends_clause_single`, `_except_clause_as`). Normalize splices a single-use
one into its parent; a multi-use one is a kind of its own. Neither class gets
a `patches` entry to keep the seat the heuristic gave it; where an author
wants a seat, the `group()` verb in `patches` declares it (`'.'` is the rule
itself) and lowers to the same annotation.

A variant arm is a mint, so it is hoisted whether or not its body has a
`field()`. Hoisting never changes a kind's class: an arm whose body is all
text (`_struct_item_unit` is `;`, `_line_comment_regular_dslash` is two
patterns) stays the token or pattern leaf it already is, with no keys to
seat; its seat is the parent's slot, where it is a kind-id or verbatim-text
value, exactly as the model already holds it. The parse node has no
children, so there is no slot to read from it. Only a slot-bearing hoisted
body is a compound. A hoisted compound with a multiple sole slot is spread-
shaped like any other: rust's token trees, typescript's string forms and
python's `_except_clause_list` / `_match_block_block` take their elements as
arguments (`ir.delimTokenTree.paren.strict(a, TSKindId.Comma, b)`).

An enrich mint's name never reaches the surface (its keys do), so the
`_<parent>_group<n>` spelling only ever appears in diagnostics. Where an
authored name is wanted the `group()` entry carries it.

### Shape 1 — choice arms: a sub-factory is the parent's overload projected down

The mechanism exists and is right. The generated seating for a config-shaped
arm already takes the parent's config minus the seat with the arm's keys
spliced in, partitions by the arm's declared keys, builds the arm and seats
it:

```ts
(config: OmitEach<ArgsOf<PF>[0], 'content'> & ArgsOf<CF>[0]): ReturnType<PF> =>
	_p(parent)({ ...rest, content: _c(child)(inner) })
```

That parameter type is one overload of the parent, and the sub-factory is
that overload with the arm fixed by its name. The parent's own call keeps
taking the built arm; it gains no overloads and no prebuilt detection, so
each arm has exactly one runtime pathway. A direct-shaped arm keeps taking
its arguments under the seat key, since it has no keys to splice.

What changes is the derivation gate in `subFactoriesOf`: a hoisted kind in
any single-valued slot of the parent mounts under its arm name, regardless
of how many other choice slots the parent has. The arm name is the variant
annotation when there is one and the parent-prefix-stripped kind otherwise,
exactly as `kindArmName` derives it today. A key shared between the arm and
the parent's residual (`sharedKeysOf`, stamped on the entry as `merges`
false) seats the arm's config whole under the seat key instead of merging
its keys; it drops nothing.

This mounts the eleven unmounted arms: rust `range_pattern` left_with_right;
typescript `export_statement` default_clause_from, default_kw,
default_ns_from, default_star_from, default_value, `extends_clause` single,
`for_header` var_kind and let_const_kind, `type_query` call and member in
type annotation.

### Shape 2 — an optional group splices onto the parent

A group that occurs at most once in its seat has no name worth exposing. Its
keys become keys of the parent's config, and the parent's argument row is a
union per group, both keys or neither (per arm, when the group has arms). The
overlay partitions the parent's keys, builds the group into the seat when its
keys are present and leaves the seat empty otherwise. The co-optional binding
is a type fact; nothing is checked at runtime.

The seat and the keys exclude each other (the user, 2026-11-21). A config gives
the group whole under its seat, or its keys, or neither, in the strict and the
loose input alike, so `catchClause({ body, catchClauseGroup: g, parameter })`
is a type error.

An optional branch that binds several slots with no group is typed the same way
(the user, 2026-11-21). Four float kinds spell their exponent so: typescript's
`number_float_point` and `number_float_leading_point`, and python's `float_point`
and `float_leading_point`, hold the marker, sign and digits of `1.5e+3` in one
optional branch. The builder's argument row is a union of tuples derived from
that branch, so a config and its options are checked together:

```ts
type Present = Base & { exponent: E; exponentSign?: S };
type Absent = Base & { exponent?: never; exponentSign?: never };
type BuildArgs =
	| [config: Present, options?: { marker?: 'e' | 'E' }]
	| [config: Present | Absent, options?: { marker?: never }];
```

`{ integer: 1, exponentSign: '+' }` and `{ integer: 1 }, { marker: 'E' }` are type
errors. The row is a union of tuples and not a set of function overloads, because
`ArgsOf` and `Parameters` read only an overload's last signature. The second tuple
takes both forms because TypeScript does not spread one union-typed argument across
the tuples, so a held config that may have the branch or not still builds, and takes
no option of the branch. The builder's numeric refusals hold on every tuple.

A slot the branch requires goes with the branch, and a slot optional inside it is
allowed only while the branch is present. Such a branch lives inside a token, where
the parse tree has no node for a hidden group to seat. Everywhere else an optional
sequence of several slots is a group, as Go's `const_spec` and C's nested
`gnu_asm_expression` are, and the group's own typing covers it. A flag is not a slot,
so it is outside this rule.

A node of such a kind is typed branch-present or branch-absent, as a node with a
flattened group is (the user, 2026-11-21). With the branch absent, its setters take
only a slot the branch requires and has no default for: `n.$with.exponent(2)` gives
the present shape, and `n.$with.exponentSign('+')` is a type error. With it present,
clearing a slot the branch requires clears the whole branch, so
`n.$with.exponent()` removes the marker, the sign and the digits.

Code tells the two shapes apart with one guard, on both storages, for an optional
branch and a flattened group alike (the user, 2026-11-22): `n.$has('exponent')`
narrows a node to its present shape, and its false side to the absent shape. A stored
property such as `_exponent` does not discriminate them, because an arena node holds
no such property, so the shape types don't declare one. `$has` narrows only for a name
whose presence decides the shape: a slot the branch requires and has no default for,
or a flattened group's seat or sole required key. For any other slot of the branch it
answers a plain boolean, since an optional slot being unset says nothing about the
branch.

All of this is checked at compile time and lives on the client side (the user,
2026-11-22). The types check configs, setters and shapes, and nothing validates them
at runtime. Whether a parsed float has an exponent depends on its source, so `$has`
is one read of the node's own getter in the TypeScript wrap layer, and its result
narrows the type. No native crate or binding changes for it.

A kind whose choice holds arms with different slots takes one config per arm, in
the same union of tuples (the user, 2026-11-22). Java's cast holds `types` and
`value`, or its `cast_expression_arm` group:

```ts
type BuildArgs =
	| [config: { types: Type[]; value: V; castExpressionArm?: never }]
	| [config: { castExpressionArm: Arm; types?: never; value?: never }];
```

Mixing the arms is a type error, and so is an empty config unless the choice has an
empty arm. A slot every arm holds appears in each tuple. A flag is outside this rule
as well, so arms that differ only in flags take one config: typescript's
`public_field_definition_plain` keeps `static`, `override`, `readonly` and `abstract`
as independent booleans.

A setter crosses arms (the user, 2026-11-23). On a node that holds one arm, setting a
slot only another arm holds gives that arm and clears the slots only the old arm held,
so `n.$with.arguments(x)` on rust's `#[a = 1]` gives `#[a(x)]`. A slot every arm holds
keeps its value. Clearing a slot its arm requires is a type error unless the choice has
an empty arm, as an empty config is.

A node's type knows its arm (the user, 2026-12-02). A kind whose choice holds arms with
different slots types its node per arm, as a node with an optional branch is typed
branch-present or branch-absent, and `$has` narrows it to an arm. A setter whose
crossing would leave a slot the new arm needs unset, or keep a value the new arm does
not admit, is absent from the type of the arm it would cross from. On an arm where it
crosses nothing, it is offered as it is. Moving a node to such an arm is a build. So
go's `n.$with.names(['f'])` on the embedded field `*T` is a type error, and on a node
that `n.$has('names')` narrows to the named arm it is offered. This lands in its own
change after the grammar rule library, which adds the grammars that have such setters
(go `field_declaration`, java `cast_expression`, csharp `interpolated_string_expression`).

- **What `$has` narrows.** `$has` narrows to the arms that hold a slot when every arm
  holding it requires it, and its false side gives the other arms. For any other slot
  it answers a boolean, as for a branch. It stays one read of the node's own getter:
  a node on an arm that holds such a slot has it, and every other arm's getter answers
  `undefined`. An arm no single slot singles out is reached by successive guards, or
  on a false side; two arms no guard tells apart narrow to their union.
- **What counts as set.** A slot the new arm needs counts as set only when the old arm
  requires it. A slot the old arm holds optionally may be unset on the node, so the
  type can't prove the crossing complete. go's `$with.capacity(k)` is absent from
  `a[i:j]`, and `a[i:j:k]` is a build, as `n.$with.exponentSign('+')` on a
  branch-absent node is a type error.
- **What a new arm admits.** A kept value is admitted by kind, as the new arm's own
  content of the slot names it, so each arm's slot carries its own values in the
  model. Spellings within one kind are outside the rule: a kept value whose kind the
  new arm admits is kept whatever its text, and neither the types nor `'runtime'`
  check its spelling.
- **One source.** The builder's arm rows, the node's arm shapes and `$clears` read one
  per-arm fact the compiler emits for the kind.

A choice whose arms are told apart by kind makes its parent a supertype (the user,
2026-11-23). One `variant()` can take several arms: the key `'*'` names every arm no
other key of the edit names, and those arms become one rule, each keeping its own
precedence. A blank name with `default: true` is a regular variant whose kind is
`<parent>_default`, with no build path of its own, so `build.<parent>(...)` builds it:

```ts
binary_expression: { 24: variant('in'), '*': variant('', { default: true }) },
```

`a + b` reads as `binary_expression_default`, and `#x in y` as `binary_expression_in`
with no wrapper. `binary_expression` is a supertype of the two: `is.binaryExpression`
holds for both, `is.binaryExpressionIn` tells them apart, and `build.binaryExpression(...)`
and `build.binaryExpression.in(...)` build them. A `conflicts` entry naming the parent
names the default kind instead. A blank name without `default: true` is refused.

Arms of one choice that take one variant name are one kind, at the first arm's place, as
the arms `'*'` names are: Java's `update_expression` names `x++` and `x--` `postfix`, and
`++x` and `--x` `prefix`, so `{ 0: variant('postfix'), 1: variant('postfix'), 2: variant('prefix'), 3: variant('prefix') }`
mints two kinds (brainstorm's call, 2026-11-23). `'*'` is that same gathering over every arm
no other key names. A variant name is refused on keys that aren't arms of one choice, on
`'*'` and another key together, and a blank name is never gathered from two keys.

`binary_expression_in` becoming its own kind puts it directly in the 129 typescript slots
that hold an expression. It reads as a raw arm there for the reason it already did, so the
typescript per-value raw-arm ceiling is 4,504 where it was 4,375, and the per-kind ceiling
stays 30 (the maintainer, 2026-11-23: "Allow +129").

A mandatory single group is the degenerate case with one overload. Today's
forwarded parent already accepts the group's Config that way
(`buildMatchBlock(config: MatchBlockArms.Config)`), emitted by the base
factories from the forwarding shape; that overload is this seating, derived
from the hoisted fact instead, and emitted where the rest of it is.

Kinds: typescript `_catch_clause_group`; rust `_match_block_arms`; and, once
the four field-less declared groups carry the stamp, `_visibility_modifier_public`,
`_visibility_modifier_in_path` and `_yield_from_clause` as arms of their
parents' choices (shape 1) rather than kinds of their own.

A direct-shaped single group — one slot the factory takes positionally
(python `slice.step`) — is the one-key case of the same seat: the key is
spliced and the group is built from its value.

A group-lifted list (`_arguments_elements`, `_where_predicates`) is not seated
as a group, since its keys are not spliced onto the parent's config, but its
parent hoists it all the same. The parent's factory takes the list's items
(or its options and items) directly, or the whole list node, and so does the
`$with` setter of the slot that holds it. The slot's accessor returns the list
node, which reads as a `ReadonlyArray` of those items and carries the list's
options, so a list read back round-trips with its options intact. The census
does not count lists as seated groups; it checks that every list view is
stamped with the item type its factory takes.

### Shape 3 — a repeated group is an array of its configs

A group under `repeat` cannot splice. The parent's list slot takes an array
of the group's flattened config objects, the overlay builds each element,
and the parent's Built keeps the group's Built in the slot:

```ts
ir.comparisonOperator({
	left: ir.identifier("x"),
	comparators: [{ operators: TSKindId.EqEq, primaryExpression: ir.identifier("y") }]
})
```

Kinds: python `_comparison_operator_comparator` and `_key_value_pattern`,
rust `_attributed_ordered_field`, and the elements `type_argument` and
`attributed_parameter` once they carry the stamp.

### All of it is overlay logic

Every seating above is decided by provenance: a kind is hoisted because a
route stamped it so, an arm is named because a variant annotation names it.
Annotation-driven surface is what the overlay layer is for, so all three
shapes are emitted by the overlays and nothing else moves. The base factory
of a parent keeps its raw signature, its seat typed as the group's Built;
the overlay wraps it with the widened surface, as it already wraps a parent
that has sub-factories, and `ir` binds the overlaid parent. The forwarded
wrapper's config-argument overload in the base factories is the one
pre-existing piece of group seating outside the overlays; it moves in, so
one emitter owns the seating.

No group is on the flat `ir`. No `$type` marker and no prebuilt detection
exist for a group: the overlay always builds from keys. The fact it reads,
"this slot's kind is a hoisted node with these slots", is already in the
model (a slot's `kinds` and the node's `hoisted` and slot list); the shape
and the arm name are what the overlay derives from it.

### The node model and the example emitter follow

The tools do not re-derive that. The serialized node model
(`packages/<g>/.sittir/node-model.json5`) carries, per slot value that is a
hoisted kind, what the overlay decided: the seating shape (`arm`, `flatten`,
`elements`, `tuple` or `forwarded`) and, for an arm, the mount name. Its readers consume the
stamp:

- `factory-render-parse` stays seat-blind: it builds through the raw
  builders, where a hoisted child is an ordinary child, read as its own node
  and built by its own raw factory. A second run of the same validator,
  `ir-render-parse`, builds every kind bound on `ir` through its `ir`
  binding and mount routes, and its `nodeToConfig` projects a hoisted child
  by its seat: a spliced group's keys join the parent's config, an element
  seat keeps each element as the group's config object, an arm names the
  mount route and, on a config parent, flattens a config-shaped child's keys
  into the parent's (a nested arm names the route, since the overlay
  flattens nested mounts onto the grandparent). It has its own counts row
  and history series; a failing row is an overlay finding;
- the factory source emitter prints the sub-factory call for an arm, the
  spliced keys for a spliced seat, and the inline objects for an element
  seat, so `pnpm run gen:examples` rebuilds the three dogfood targets in the
  new spelling and the ceiling and the package `examples-verify` rows move
  with them.

The printing factory map in the emitter already resolves a mount through
`printingFactoryMap`; it gains the two other seatings and loses its special
case for a hoisted non-form kind, which the element seat replaces.

## Blast radius

- `packages/codegen/src/compiler/link.ts`: `classifyHiddenRule` loses the
  `hasAnyField` branch; `hoistedKinds` is collected from the annotation.
- `packages/codegen/src/dsl/transform/transform.ts` (variant lift),
  `packages/codegen/src/dsl/enrich.ts` (`groups:` mint, clause-hoist mint):
  stamp `annotations.hoisted`. New `group()` primitive under
  `packages/codegen/src/dsl/primitives/` and its `patches` lowering.
- `packages/codegen/src/emitters/overlays/sub-factories.ts`: the derivation
  gate. `packages/codegen/src/emitters/overlays/polymorphs.ts`: the shape 2
  and shape 3 seatings and the forwarded parent's config-argument overload,
  which leaves `factories.ts`. `ir.ts` binds the overlaid parent where it
  does not already. The base factories, `types.ts` and the factory map are
  untouched.
- `packages/codegen/src/emitters/node-model.ts`: the seating shape and mount
  name per hoisted slot value, serialized from the overlay's derivation.
- `packages/tools/src/validate/common.ts` (`LoadedNodeModel.seats`, the
  `ir` surface loader, `nodeToConfig` by seating shape when a surface is
  set), `factory-render-parse.ts` (`surface: 'raw' | 'ir'`), the
  `ir-render-parse` counts row and history fields,
  `packages/tools/src/emit/factory-source.ts` (the three spellings), the
  generated examples, their ceiling and the package `examples-verify` rows.
- Overrides: none. Surface change for the field-less declared groups: `ir.typeArgument`,
  `ir.attributedParameter`, `ir.visibilityModifierPublic`,
  `ir.visibilityModifierInPath`, `ir.yieldFromClause` leave `ir`; their
  callers in examples and tests move to the parent.
- All three generated packages, the generated examples and their ceiling,
  the glossary entries for `LinkedGrammar.hoistedKinds`,
  `classifyHiddenRule`, `NodeEnrichment`, `AbstractAssembledCompound.hoisted`
  and the sub-factory derivation.

## Verification

- `sittir validate counts` unchanged for all three grammars, compared as
  numbers; parity fixtures identical. The stamp change alone must move
  nothing: every kind hoisted by the heuristic today is hoisted by an
  annotation or an override entry afterwards, checked by diffing the
  hoisted set before and after.
- The hoisted census: unmounted-and-unseated is 0 / 0 / 0.
- `pnpm run gen:examples` and the ceiling: the rebuilds are regenerated
  from the seating stamps, the type-error counts only fall, and the three
  package `examples-verify` rows that name the parent-factory gap flip from
  expected-fail to pass. The emit tests pin one printed example per seating
  shape.
- The `ir` builder ratchets are re-baselined once, with the five rust and
  one python entries that leave the flat surface accounted for by name.
- Targeted probes: `ir.forInStatement.letConstKind(…)`, a catch clause with
  and without its parameter, the python comparison above, each rendered and
  re-parsed to the source tree.
