# Shared slots and portable predicates

[Recorder measurements](README.md#what-the-recorder-accepts) · [Current queries](read-rules.mjs) · [Shared interfaces](role-review.md#shared-interface-inventory)

A portable path selects nodes. The getter on each node tells us what the corresponding query slot holds. A predicate can be reused when those items answer the same question. A different spelling in the portable read alone cannot change a getter or the text compared by `eq`.

## Identifiers and members

An `identifier` carries its text. A qualified identifier carries its `name` and may have a qualifier. A member expression has an object and a property. Those distinctions are sufficient for the tests here. The [portable API](../../specs/2026-12-25-portable-api-design.md#2-what-a-parse-returns) remains unchanged.

The [executable Python example](read-rules.mjs) selects qualified names today. When run on `from pkg.f import x`, searching for f returns the whole `pkg.f` occurrence.

```js
export function qualifiedNamed(py, root, name) {
  return root.$query().$descendants
    .ofType(py.kinds.portable.identifier.qualified)
    .where(named(name));
}
```

Here `named(name)` is a local fixture returning a predicate on the literal `name` slot. It is independent of the proposed condition for testing the name of a slot item. The whole qualified occurrence is returned. Its qualifier and the location used for edits are preserved.

## Handwritten declaration interfaces

Author shared interfaces alongside the existing [declaration vocabulary](../../../../packages/types/src/vocabulary/declaration.ts). The source of truth is the handwritten base and feature interfaces. [Feature augmentation](../../../../packages/types/src/vocabulary/augment.ts) and grammar maps are derived outputs.

Propose a pathless `Declaration.Named` interface. It owns the required `name` slot for forms that declare one name. Parameterize its domain so an identifier-valued function name and a [method name that can be an expression](../../../../packages/types/src/vocabulary/features/methods/declaration.ts) keep their own constraints. Retain each concrete path as the slot owner for grammar overrides. A declaration with an optional name only meets the requirement after narrowing to a named form. Keep grouped names plural, patterns structural and anonymous declarations outside the required-name interface.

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

This [tested example](read-rules.mjs) uses the same predicate instance on an import specifier and a type alias in separate selections. The final query matches `Box<T>` and excludes both `ns.Box<T>` and `Box<T, U>`. It compares the entire type slot.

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

## What a condition can use today

The [six recording refusals](README.md#six-recording-failures) show where a portable path and its grammar kinds differ. Rust's call has a `function` getter. TypeScript's dynamic import has no ordinary `callee` slot. A condition over several kinds currently requires a shared slot. A slot name unknown to all the items is still an error. A missing slot on one kind would fail a positive test across a mixed selection only once narrowing by the condition is supported.

The proposed name test asks what an item is named, by its kind. It is independent of which selectors preceded the condition. Both the numeric and portable Python selections compare `o.f` as a whole. See the [checked comparisons](role-review.md#comparing-text-and-testing-a-name). A spelling such as Rust's `function` stays available as written. Exposing a common portable spelling on views would be separate work.

These [Python examples](read-rules.mjs) run today. The first explicitly asks for either an exact callee or a matching property, then tests the argument list. The second requires the same parameter to pass both tests.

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

The first query is a deliberately limited example. The explicit OR is a condition written by the caller. It never changes the meaning of equality. In the second query an item without the requested slot is outside today's inner test, even under an inner negation. An optional slot with no value and an item without that slot are different cases.

## Feature boundaries

| Feature | Proposed vocabulary work | Check |
| --- | --- | --- |
| Qualified calls | Consider moving `Expression.Call.Qualified` from [Rust expressions](../../../../packages/types/src/vocabulary/features/rust-expressions/expression.ts) into a feature for languages that declare that form. | Preserve the qualifier, final name and type arguments of `a::f::<T>()`. |
| Generic applications | Keep written type arguments separate from the kind of call. Only a declared application gives a target whose name can be tested. | `o.F<T>()` has name F at the callee. A Python subscript alone supplies no such evidence. |
| Grouped parameters | Consider sharing the existing `Declaration.Parameter.names` list from [Go declarations](../../../../packages/types/src/vocabulary/features/go-declarations/declaration.ts). A singular name, a pattern and a receiver keep their own slots. | `x, y T` has y with T. `x U, y T` does not have x with T. |
| Methods and modifiers | Keep signatures and constructors separate. Some Python claims need the enclosing decorator. | A missing receiver cannot establish a static method. Async is independent. |
| Named imports | Preserve `name` and `export`. Only a proven unaliased named specifier may use the local name to answer a question about the original name. | `import {a, b as c} from "m"` imports a and b and binds a and c. |
| Type annotations | Preserve the written `type` and `typeArguments`. | Nullable types, a diamond, omitted lists and open positions differ. |

## Checks

- Reuse the [recorder matrix](recorder-check.mjs) and independent expected occurrences. A generated guard, its portable read and a native selection must agree on the chosen claim.
- Preserve the grammar getter names, builder signatures, path inventory and stored shapes when extracting a shared interface.
- Test the proposed name condition separately from the [explicit native conditions](pushdown.mjs), including rejection on a slot whose items cannot have names. No condition can recover a candidate that an incorrect enclosing test already discarded.
