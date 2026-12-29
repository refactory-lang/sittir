# Portable predicate reads and the identifier family

**Proposed design, 28 December 2026.** [Recorder measurements](README.md#what-the-recorder-accepts) · [Current queries](read-rules.mjs) · [Type check](identifier-contract.ts) · [Shared roles and native execution](role-review.md)

Keep the grammar API intact. Put the commonality in the portable vocabulary and carry the selected portable path to the predicate recorder. A qualified identifier is a compound. It shares a parent with a simple identifier and inherits no leaf behavior.

## Identifier paths

| Portable path | Vocabulary declaration | Stored facts | Predicate read |
| --- | --- | --- | --- |
| `identifier` | Abstract `Identifier`, selectable as a family | No new value with this tag | A `name` predicate is applicable to the simple and qualified branches. Preserve other family members in the unfiltered selection. |
| `identifier.simple` | `Identifier.Simple extends Identifier` | Required `$value: string` | `name` reads this leaf's own text. No child, additional field or route. |
| `identifier.qualified` | `Identifier.Qualified extends Identifier` | Required `name`, optional `qualifier`, no `$value` | Read the actual terminal slot. A singleton dotted name still has this path. |
| Other `identifier.*` | Existing feature arms | Existing payloads | Receiver, super, lifetime and label do not participate in the name rule merely by sharing a prefix. |

The parent owns the path constraint. The query recorder supplies the common read. Only the discriminated concrete union can represent a value. A leaf can be passed to a simple-only builder and a qualified value cannot. A member expression remains an expression, even if its final property is an identifier. A dotted name with no qualifier matches a name test and fails a qualifier-presence test.
The [executable Python example](read-rules.mjs) selects qualified names today. It uses the shared `named` predicate defined in that file. All JavaScript excerpts below are taken from those checked functions. When run on `from pkg.f import x`, searching for f returns the whole `pkg.f` occurrence.

```js
export function qualifiedNamed(py, root, name) {
  return root.$query().$descendants
    .ofType(py.kinds.portable.identifier.qualified)
    .where(named(name));
}
```

The proposed family and simple-leaf reads are design requirements only. A family name test should preserve the matched occurrence and its edit route. Selecting simple leaves would be a separate query that could also find an inner leaf. Never split rendered text to recover a name.

## Handwritten declaration interfaces

Author shared interfaces alongside the existing [declaration vocabulary](../../../../packages/types/src/vocabulary/declaration.ts). The source of truth is the handwritten base and feature interfaces. [Feature augmentation](../../../../packages/types/src/vocabulary/augment.ts) and grammar maps are derived outputs.

Propose a pathless `Declaration.Named` interface. It owns the required `name` slot for forms that declare one name. Parameterize its domain so an identifier-valued function name and a [method name that can be an expression](../../../../packages/types/src/vocabulary/features/methods/declaration.ts) keep their own constraints. Retain each concrete path as the slot owner for grammar overrides. A declaration with an optional name only meets the requirement after narrowing to a named form. Keep grouped names plural, patterns structural and anonymous declarations outside the required-name contract.

Apply the same test to [callable parameters, type annotations, type parameters and the remaining vocabulary](role-review.md#decisions-for-all-74-repeated-spellings). Share an interface where the slot has the same meaning. Preserve cardinality, optionality and the feature that supplies it. A shared interface should introduce neither a new portable kind nor an extra stored member.

The [binding reader](../../../../packages/codegen/src/bindings/pinned-vocabulary.ts#L177-L214) tracks heritage, but [parent selection](../../../../packages/codegen/src/bindings/pinned-vocabulary.ts#L261-L269) takes the first vocabulary reference and [slot lookup](../../../../packages/codegen/src/bindings/vocabulary.ts#L462-L472) walks one kind lineage. Before removing a local slot declaration, test that the reader sees a handwritten mixin alongside the path parent. Extend slot discovery where needed. Honor restatements, reject incompatible duplicate slots and require identical path and binding inventories for a pure interface refactor.

### Names in TypeScript

The [grammar](../../../../packages/typescript/grammar.sittir.ts#L1281-L1297) and [regression cases](../../../../packages/typescript/tests/portable-compiler-names.test.ts#L140-L153) already distinguish the declaration from what it references. Preserve those names.

| Source | Declared identity | Separate fact |
| --- | --- | --- |
| `import { B as C } from "m"` | Specifier `name` is C | `export` is B |
| `import { C } from "m"` | Specifier `name` is C | `export` absent |
| `import C from "m"` | Clause `name` is C | The statement owns `module` and `importClause` |
| `type C = Box<T>` | Alias `name` is C | The instantiation has `type` Box and `typeArguments` containing T |

This [tested example](read-rules.mjs) uses the same predicate instance on an import specifier and a type alias in separate scopes. The final query matches `Box<T>` and excludes both `ns.Box<T>` and `Box<T, U>`. It compares the entire type slot.

```js
export function typescriptQueries(ts, root) {
  const nodes = root.$query().$descendants;
  const P = ts.kinds.portable;
  const imports = nodes.ofType(P.declaration.import.specifier);
  const aliases = nodes.ofType(P.declaration.type.type_alias);
  const namedC = named('C');
  const local = imports.where(namedC);
  const alias = aliases.where(namedC);
  const renamed = imports.where(s => s.export.eq('B').and(s.name.eq('C')));
  const boxes = nodes.ofType(P.type.expression.instantiation)
    .where(t => t.type.eq('Box').and(t.typeArguments.count().eq(1)));
  return { local, alias, renamed, boxes };
}
```

## Migrate the portable contract

1. In [identifier.ts](../../../../packages/types/src/vocabulary/identifier.ts), move the required string off the parent and onto `Simple`. Give the parent a path parameter covering the family. Make both children extend it directly. Remove the current `SubKindOf<…, '$value'>` workaround from `Qualified`. Preserve its grammar-specific `Slot` domains, optional qualifier, refinements and qualified synonyms. Keep the family out of concrete payload unions. [The type probe](identifier-contract.ts) checks this shape in isolation.
2. Have [binding discovery](../../../../packages/codegen/src/bindings/vocabulary.ts) recognize the handwritten family. Derive its selectable namespace, concrete registrations for both children and `Identifier.Any` from concrete alternatives. Keep name-bearing inputs distinct from the wider family. Retarget exact `V.Identifier<G>` input sites to `V.Identifier.Simple<G>`. Widen only a slot that explicitly accepts both. Review label and lifetime declarations independently. Retain `dotted`, `nested`, `scoped` and `path` as synonyms of qualified.
3. Move `TextPaths.texts.identifier` and generated simple `$value` forms to `identifier.simple`. In [map.ts](../../../../packages/types/src/vocabulary/map.ts) and [input.ts](../../../../packages/types/src/vocabulary/input.ts), pin `Valued`, `OnlyText`, `BuildInput`, pathless forms and each feature override. A string is still accepted where the old simple input permitted it. A qualified config keeps its own shape. Regenerate the portable maps, guards, selectors, read tables and builder declarations together. Never add an identifier-family string fallback.
4. Change the exact leaf claims below in the binding sources. Leave grammar productions, numeric kind IDs, generated low-level slot accessors, builder options, arena records and parsed/built node shape alone. Review non-ordinary tokens by their existing claim. A simple shape alone does not make a keyword a callable name.
5. Treat this as a portable path migration. Accept an old `{ $path: 'identifier', $value: 'f' }` only at a legacy input boundary with a validated leaf payload. Normalize to `identifier.simple` before dispatch. Emit only the new tag in new tagged output. Preserve compact text where supported. An existing callable portable leaf builder can forward to `.simple` during migration. A family selector always means the family. Reject a bare family config or a mixed leaf/qualified config. Update persisted examples, schema snapshots and [Rust input tests](../../../../packages/rust/tests/build-input.portable.test-d.ts) in the same change.

| Direct `@identifier` claims to migrate | Lines | Claimed productions or tokens |
| --- | ---: | --- |
| Python | 1 | `identifier` |
| TypeScript | 3 | `identifier`, `private_property_identifier`, `"default"` |
| Go | 2 | `identifier`, `iota` |
| Java | 1 | `identifier` |
| Rust | 4 | `identifier`, `super`, `crate`, `self_module` |
| C# preview | 1 | `identifier` |

These are the 12 direct lines in the pinned bindings. Other generated aliases and implicit claims still require regeneration and a diff. Keep already distinct receivers, superclass references and qualified paths intact. Do not infer semantic identity from the spelling of a token.

## Keep the lower-level query API stable

1. [View.ofType](../../../../packages/types/src/query.ts#L253-L280) already accepts a portable namespace or kind. Retain its path as type information on the resulting view. Keep the concrete node type as the iteration result. Type the predicate against the selected portable roles, preserving existing grammar access where unambiguous. A numeric selector uses the original recorder. A grammar-only predicate keeps its original behavior. Preserve slot semantics except for the proposed terminal alternative on portable call `callee.eq(text)` described below.
2. [ofTypeSteps](../../../../packages/common/src/query.ts#L389-L403) currently reduces the path to IDs and an optional read guard. Retain the portable selection and its guard alongside those steps. [whereStep](../../../../packages/common/src/query.ts#L405-L415) must see the selection before it asks [recorder](../../../../packages/common/src/query.ts#L959-L981) for a grammar accessor. Carry it through identity-preserving steps, intersect repeated selections and drop it across an arbitrary mapping. Preserve the order of filters and windows.
3. Record a portable condition against the feature contract. Expand handwritten rules once per contract before per-kind specialization. Give each output arm an applicability guard, exact role path, cardinality and provenance. Combine compatible feature contributions deterministically. Reject cycles and competing definitions for one arm. Keep a nested `some` as one correlated operation. Never distribute a negation into a set of independently negated alternatives.
4. Generate role reads from the **winning binding branch** including guard, owner, forwarded slot path, constants, wrapper/item boundaries and optional presence. Incorporate the guard in the same branch as its tests. Reuse [slot paths](../../../../packages/common/src/query.ts#L178-L210) and [item plans](../../../../packages/common/src/query.ts#L256-L279) when representable. A grammar accessor lookup by spelling cannot recover those facts. Keep those tables separate from handwritten rules and builder lowering.
5. Compile into existing equality, child, kind, Boolean and count plans where exact. A simple leaf needs a self-text subject. A constant capture needs a proven branch. For a missing optional role the positive test is false. An available empty collection can satisfy count zero. Negation complements over the current input. A misspelled role, missing required capability or unsupported enclosing fact is a diagnostic. Preserve the existing behavior for an untyped unknown selector. Never synthesize success from a default value.
6. Keep applicability and Boolean narrowing consistent with the query plan. Positive tests admit only applicable arms. A conjunction needs both facts on one occurrence. A disjunction accepts either. A negated condition can retain an occurrence without that role. Evaluate in source order, deduplicating overlapping claims by occurrence, never by spelling or underlying kind ID. Retain the existing route to the matched occurrence for edits. No eager portable tree or synthetic editable leaf is needed.

The public method signatures stay intact. Portable callee equality gains matches. Compile [selector guards and predicate alternatives together](role-review.md#compiler-and-execution-contract) so a JavaScript guard does not strand the whole predicate after the walk. Keep the existing `where` recorder for these examples. The proposed query-wide move to declarative `filter` can reuse the same compiled predicate. The implementation still needs type propagation, code generation and query compilation. Native execution may need additional support for enclosing conditions or distinct absent/empty reads. Keep a residual guard until it is exact and report unsupported cases where it cannot be evaluated.

## Built-in predicate rules

The table describes work inside the portable predicate recorder. The functions in the examples are test fixtures. No companion query library is required. The code here runs today on Python using its existing slots. These [native examples](read-rules.mjs) exercise exact and member calls, count the entries inside an argument list and bind a parameter name and type to the same item.

```js
export function pythonCallsWithOneArgument(py, root, name) {
  return root.$query().$descendants
    .ofType(py.kinds.portable.expression.call)
    .where(c => c.callee.eq(name).or(c.callee.some(m => m.property.eq(name)))
      .and(c.arguments.some(list => list.arguments.count().eq(1))));
}

export function pythonDefinitions(py, root, name, type) {
  return root.$query().$descendants
    .ofType(py.kinds.FunctionDefinition)
    .where(f => f.parameters.some(p => p.name.eq(name).and(p.type.eq(type))));
}
```

| Proposed read | Handwritten portable expansion | Required boundary |
| --- | --- | --- |
| Base identifier `name` | Simple → own text. Qualified → its `name` slot. | No traversal into `qualifier`. A terminal scalar requires a proven identifier or a feature that supplies one. |
| Ordinary call by terminal name | On an ordinary call, read a simple or qualified callee's terminal identifier. On an ordinary member call, read the identifier in the callee's `property`. | Compile portable `callee.eq(text)` as exact match OR proven terminal match. Negate the entire OR. Keep numeric selector equality exact. Exclude numeric/computed properties, indirect calls, constructors, macros, import calls and templates from the extra arm. Require a binding distinction where a constructor also claims the base path. |
| Written arguments of an ordinary call | Generate item paths for list wrappers. Only a proven scalar form needs a one-entry rule. Retain each spread as one entry. | No counting wrappers, omitted lists or macro tokens. A scalar argument form needs an explicit one-entry contract. This counts written syntax. Function arity is a separate question. |
| Base parameter `names` | In parameter position only, a bare identifier contributes itself. An identifier-valued `name` contributes one item. A proven unnamed declaration contributes zero. | An arbitrary string, separator, receiver or pattern never implies a binding. Keep the type and all name tests within the same parameter. |

## Feature changes

| Feature | Specific change | Regression witness |
| --- | --- | --- |
| Qualified calls | Extract `Expression.Call.Qualified` from [Rust expressions](../../../../packages/types/src/vocabulary/features/rust-expressions/expression.ts) into a structural qualified-calls feature. Compose it into the existing Rust contract. Include that exact call refinement in terminal name matching. | `a::f::<T>()` yields f. Keep the qualifier and call type arguments. A free-standing instantiation is outside the call read. |
| Generic signatures | Keep `typeArguments` orthogonal to the call form. Permit a terminal read through an identifier-bearing instantiation in property or name position only when that shape is declared. | `o.F<T>()` yields F. A subscript such as Python `A[int](3)` supplies no proof of generic invocation. |
| Grouped parameters | Extract only `Declaration.Parameter.names` from [Go declarations](../../../../packages/types/src/vocabulary/features/go-declarations/declaration.ts) into a grouped-parameters feature. Keep its existing list and order. Project the base singular arm into this same query role. Do not globally narrow `Parameter.name?: unknown`. | `x, y T` matches y with T once on that group. `x U, y T` fails x with T. Preserve passing modes, extension markers, receivers and variadics as separate facts. |
| Methods and modifiers | Let a reusable predicate run over the supported function and method selectors independently. Merge a combined definition query by occurrence. Keep signatures and constructors separate. Use declared modifier or refinement facts. | Python decorator-dependent claims require their enclosing owner before candidate pruning. A static predicate must never infer from a missing receiver. An async flag is independent. |
| Named imports | Preserve `name` and `export`. A predicate looking for the original export can fall back to `name` only for an unaliased named specifier. Keep the local and source occurrences distinct. | `import {a, b as c} from "m"` gives imported a and b, local a and c. Never apply that fallback to a default, namespace, wildcard or path alias. |
| Type annotations | Preserve `type` and `typeArguments` on the ordinary instantiation arm. Use the identifier rule if a query needs the terminal part of a qualified type. Preserve written argument positions. | A nullable winner has no such argument list. Keep a diamond, omitted list, open positions, lifetimes and const arguments distinguishable. |

Defer universal import sources, resolver-dependent names, logical arity and recursive pattern binding. Preserve the source, imported item, local binding, wildcard and relative depth independently. No read rule may reverse a builder lowering, call a builder or choose a grammar by name.

## Delivery and acceptance

1. Pin the [recorder matrix](recorder-check.mjs) and [type assertions](identifier-contract.ts). Land the portable path migration with the generator and compatibility tests. Require no diff to grammar getter names, low-level builder signatures or stored records.
2. Correct exact role specialization for the [six observed refusals](README.md#six-recording-failures). Change the pinned refusals to successful recording plus positive and negative result assertions as each lands. Preserve numeric-kind queries, plain callbacks and all other exact comparisons. Pin the [deliberate portable equality change](role-review.md#what-a-caller-would-see), including negation.
3. Implement the base rules in the predicate builder, then each feature with a positive example, a near miss and a contract lacking the feature. Keep the same predicate function across implementations. Check that absence, negation, conjunction, disjunction and same-item scope agree in the recorder and evaluator.
4. Run parsed examples under both storages. Compare the guarded native matches and their order against independently labelled occurrences. Check routes with a real edit and equivalent manually navigated nodes. Check parsed and built low-level shapes for parity. Require no per-candidate portable object construction. The native examples check existing reads. New roles, edit routes and performance need their own tests.
