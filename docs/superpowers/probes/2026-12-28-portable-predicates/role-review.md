# Shared vocabulary and native query measurements

[Audit](README.md) · [Handwritten interfaces](read-lowerings.md) · [Slot inventory](roles.mjs) · [Native experiment](pushdown.mjs)

## Comparing text and testing a name

The [Python experiment](pushdown.mjs) uses the existing API.

```js
const P = py.kinds.portable;
const nodes = root.$query().$descendants;
const calls = nodes.ofType(P.expression.call);
const byText = calls.where(c => c.callee.eq('f'));
const byPattern = calls.where(c => c.callee.match(/^f$/));
const literal = nodes.ofType(py.kinds.Call).where(c => c.callee.eq('f'));
```

All three views select `f(1)` and `f(6)`. The two orders of the selectors and a text test recorded before the portable selector give the same results. For `o.f(2)`, the getter gives `o.f`, so `callee.eq('o.f')` matches and `callee.eq('f')` fails.

The planned [query condition](../../specs/2026-12-25-queries-design.md#4-conditions) is `isNamed`. An item has the same name on Python's `callee`, Rust's `function` or a type slot. The condition leaves `eq` and `match` unchanged. It has not shipped.

| Slot item | Exact text f | Planned name test for f |
| --- | --- | --- |
| `f` | Yes | Yes |
| `o.f`, `get().f`, `a::f::<T>` | No | Yes |
| `f.g`, `o["f"]`, `o.0` | No | No |
| `f(8)` as the outer callee in `f(8)(9)` | No | No |
| `crate::f!(g)` as a macro invocation | No | Yes |
| `f::g!(f)` as a macro invocation | No | No |
| `super` as a keyword | No | No |

A macro definition uses its declared `name`. An invocation uses the name of its `callee`. The [Rust bindings](../../../../packages/rust/bindings.scm) distinguish that callee from the token group. Actual keywords supply no name even where they have an identifier claim. A keyword qualifier leaves the final identifier eligible.

The table describes the planned answers. A separate Rust check in both storage modes read `f` from the definition, `crate::f` from the callee of `crate::f![g]` and `f` from that callee's final name. The callee of `f::g!(f)` ended in `g`. Exact callee equality with f matched only the unqualified `f!()` in that expression fixture. The check exercised today's getters and equality.

The following measurements used explicit conditions on existing slots. The hand-written OR demonstrates one fixture. It is insufficient as a general name test because a property need not be an identifier.

## What actually ran natively

[The probe](pushdown.mjs) records existing predicates, delegates to the real engine, counts items returned by native `descendants` and counts later address checks in `planHolds`. It restores both functions after each run. Every row produced the same ordered results in `arena` and `object`. Counts are **per mode**. These are boundary measurements, with no claim about elapsed time.

| Nine Python call occurrences | Plan on walk | Items returned to JS | Later address checks | Final matches |
| --- | --- | ---: | ---: | ---: |
| Exact text on portable selection | Equality | 2 | 0 | 2 |
| Anchored pattern on the same slot | Pattern | 2 | 0 | 2 |
| Explicit whole callee OR child property | OR | 4 | 0 | 4 |
| Negation around that OR | NOT | 5 | 0 | 5 |
| Portable member-call selector, then property | None | 9 | 3 | 2 |

The numeric kind control delivered two results and the exact whole spelling `o.f` delivered one, both with no later address checks. The last row selects a narrower domain. It isolates a barrier to pushing conditions down. The two queries have different semantics. [ofTypeSteps](../../../../packages/common/src/query.ts#L389-L403) emits a JavaScript filter for a guarded portable selection. The native walk sends all nine calls across the boundary even though only two survive. Compiling the predicate alone leaves this cost in place.

| Nine Rust call occurrences | Matches from the walk | What this demonstrates |
| --- | ---: | --- |
| Numeric call kind, exact `function` slot | 2 | `f(1)` and `f(8)` |
| Add one property or name step | 4 | Also `o.f(2)` and `a::f(3)` |
| Follow a nested `function` without a kind guard, in isolation | 2 | Finds `f::<T>(6)` but incorrectly accepts outer `f(8)(9)` and misses `a::f::<T>(7)` |
| One-step plan plus a guarded generic branch | 6 | Both generic invocations included. Outer call, `f::g(4)` and `o.0(5)` excluded |

Only the final Rust run **injects a test plan**. It combines an existing recorded plan with a nested native kind test for `GenericFunction` and generated slot ordinals. Each Rust run delivered only its matches with zero later address checks. This proves the existing native operations can express this case. The name condition and native guards for the other forms remain open.

## Shared interface inventory

[roles.mjs](roles.mjs) inspects the declaration output of the handwritten vocabulary, including feature contributions, and indexes the binding sources and compiled read metadata. The [five-grammar baseline](https://github.com/refactory-lang/sittir/tree/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages) was cross-checked against [master](https://github.com/refactory-lang/sittir/tree/57353a9b43cab9d7a176d9256d7ecb9d5d33af58/packages). The binding and query inputs used here were unchanged at those revisions. The C# inventory used a separate checkout at `4396ec01d037542d9f77a52dfa921e04296e45d7`. The original audit retains its earlier preview pin.

The survey visited 744 declaration files and found **663 slot contributions on 285 paths**, with **135 spellings, 74 repeated** on multiple paths. It counts direct members of interfaces with a literal default path on `K`, excluding dollar metadata, 149 modifier contributions and 57 explicit removals. It leaves inherited slots with the declaring owner. The 61 single-path spellings still matter for comparisons such as singular versus plural. C# grammar overrides are included below, separately from the baseline declaration counts.

### Decisions for all 74 repeated spellings

The first column assigns each repeated spelling once. Shared interfaces in this table are **proposed handwritten, pathless types**. Parameterize the item domain and retain the concrete owner, slot gate and cardinality. Apply an interface only where the slot has the same meaning on every participating form. Keep distinct refinements when optionality changes. A common slot never adds a kind to the selector inventory.

| Spellings | Shared interface or decision | Boundary |
| --- | --- | --- |
| `name`, `names`, `declarators` | [Declaration.Named](read-lowerings.md#handwritten-declaration-interfaces) for a single required declared identity. Separate plural-name and declarator-list forms. | An optional named form needs narrowing. Grouped bindings, destructuring, labels and qualified references cannot inherit a one-name promise. |
| `parameters`, `receiver`, `results`, `returnType`, `thrown` | Share `Declaration.Callable` for the parameter sequence of functions, [methods](../../../../packages/types/src/vocabulary/features/methods/declaration.ts) and corresponding signatures. Factor each remaining fact independently. | A receiver is separate from ordinary parameters. Preserve Go result declarations, written return annotations and throws lists. A record header alone does not establish a callable. |
| `type`, `typeParameters`, `typeArguments`, `bounds`, `bounded` | Share `Declaration.Typed` for the declared annotation and `Declaration.Generic` for binders. Share application arguments separately. Pair a constrained subject with its own bounds. | Cast target, instantiation base, annotation and type operand retain separate meanings. Keep declaration-wide constraints separate from parameter bounds. |
| `attributes`, `doc`, `dimensions` | Reuse separate attributed, documented and array-dimension interfaces within their supplying features. | Keep attachment site and order. Docstrings, comments, written dimensions and lengths have distinct semantics. |
| `extends`, `implements`, `permitting`, `members`, `fields` | Share each explicit relation independently and share member lists where item types agree. | Superclass, interface, trait, permitted subtype and extension features differ. Keep tuple fields, named fields and construction arguments distinct. |
| `callee`, `arguments`, `call` | Factor ordinary invocation slots from base, member and qualified forms. Share the [macro](../../../../packages/types/src/vocabulary/features/syntactic-metaprogramming/expression.ts) token-group interface across expression, type and pattern contexts. Share the required call of Go defer/go. | Attributes, constructors, patterns, macros and templates keep their own domains. |
| `object`, `qualifier`, `path` | Share the operand of member, subscript and slice access where applicable. Keep qualification local to its owner. | Member object, import-tree path, receiver qualifier and type-import qualifier have different semantics. |
| `statements`, `trailingExpression`, `body`, `expression` | Reuse ordered statement lists and the independent [valued-block](../../../../packages/types/src/vocabulary/features/valued-blocks/statement.ts) tail. | Expression body, nested statement, comprehension result, switch case and return operand stay distinct. Never synthesize a return from a tail. |
| `condition`, `consequence`, `alternative`, `guard`, `cases`, `clauses` | Factor test expressions for conditional control flow, guarded cases for switch/match and ordered clauses for comprehensions. | Preserve branch contents, fallthrough and default handling. Loop-else, try-else, type conditions and channel select remain separate. |
| `handlers`, `finalizer` | Share the handler and finalizer slots of try and resource forms. | Preserve where a resource is visible and the independent presence of each optional clause. |
| `target`, `iterable`, `initializer`, `key`, `value`, `values`, `targets` | Share target and iterable for matching iteration forms. Reuse pair slots within expressions or patterns. | Go key/value iteration, for-in versus for-of, resource targets and comprehension bindings need their own forms. Keep assignment, return, switch and initializer slots separate. |
| `left`, `right`, `operator`, `operand`, `count`, `argument` | Factor binary operands where compatible and share the shift pair across shift directions. Share unary operands only within their family. | Assignment targets, type tests, comparison chains, imports and type arguments are distinct. A shift count is an expression. |
| `start`, `end`, `length`, `suffix` | Share [range endpoints](../../../../packages/types/src/vocabulary/features/range-expressions/expression.ts) with patterns under their respective domains and numeric suffix syntax across numeric literals. | Slice stop/step, inclusive bounds, repeat length and array dimensions are independent. |
| `elements`, `element`, `properties`, `types`, `indexType` | Share ordered tuple/list or object-entry structure only with the correct element domain. | Type lists, index signatures, lookups, channel payloads, interpolation and pattern entries have different semantics. |
| `parameter`, `default`, `pattern`, `label` | Share a setter parameter across matching signatures and definitions. Preserve each other owner's feature. | A keyword argument names a destination. A predicate references a parameter. Defaults differ for types, parameters and patterns. Distinguish label declaration from transfer target and regex from destructuring. |
| `module`, `export`, `package`, `modules`, `service` | Share the package/module list for exports and opens, and the service slot for provides and uses. Preserve separate import/export sides. | File package, module directive and import source differ. See the named-item rules below. |
| `lifetime`, `trait`, `tokens`, `split` | Keep lifetime and trait references feature-specific. Reuse token sequences within compatible macro forms. | Preserve token group boundaries. A split index records layout, with no portable semantic inference. |

### Binding coverage and priority

For each grammar, compare every non-metadata, non-`never` direct member of a generated grammar override with the recorder accessors on that path's candidate kinds. **All, some and none measure spelling coverage only.** Guarded refinements repeat underlying kinds. Optionality, storage wrappers, constants, removed roles and aliases require separate review. Even an exact spelling can select the wrong value.

| Grammar | Selector paths | Override paths | Member rows | All | Some | None | No candidates |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Go | 217 | 169 | 316 | 237 | 37 | 42 | 0 |
| Java | 252 | 203 | 661 | 413 | 87 | 161 | 0 |
| Python | 264 | 197 | 351 | 208 | 19 | 83 | 41 |
| Rust | 416 | 347 | 1,064 | 623 | 46 | 395 | 0 |
| TypeScript | 377 | 314 | 743 | 557 | 54 | 132 | 0 |
| C# preview | 645 | 555 | 2,226 | 1,585 | 33 | 608 | 0 |
| Sum across grammars | 2,171 | 1,785 | 5,361 | 3,623 | 276 | 1,421 | 41 |

The most frequent rows outside “all” involve `statements` (370), `interface` (164), `receiver` (126), `attributes` (124) and `bounds` (98). Use them to test how the getter reads lists and optional owners. Only the [six recording refusals](README.md#six-recording-failures) in the original three-predicate matrix are confirmed by that test. Do not interpret every mismatch as a bug or require a rule per row. Run [roles.mjs](roles.mjs) with `--check` to verify that every repeated spelling appears exactly once in the review and that the per-grammar totals agree. It emits row-level evidence with `--json`, including missing kind IDs, guarded selectors, declaration files, direct types and a lexical capture index. It relies on the binding compiler for semantics.

Eight C# override spellings fall outside the baseline direct-member set. Keep `accessors`, `alignment`, `callingConvention`, `interface` and `underlyingType` tied to their actual owners. Keep `continuations`, `into` and `orderings` with their query syntax feature. None needs a global fallback.

| Source check | Specific fix or invariant |
| --- | --- |
| [Go](../../../../packages/go/bindings.scm#L14-L38) | Generate receiver, ordinary parameter items and results independently through their containers. Grouped parameter names remain correlated. Test `x, y T`, unnamed `T` and a receiver with the queried name. |
| [Java](../../../../packages/java/bindings.scm#L243-L246) | Preserve static import and argument path. For members honor the actual property capture on the winning branch. Keep written argument count separate from implicit receivers. |
| [Python](../../../../packages/python/bindings.scm#L103-L127) | Preserve relative depth and local alias. Emit an argument item path through the list wrapper. A keyword argument's `parameter` never declares a formal. Keep decorator-dependent selection guarded. |
| [Rust](../../../../packages/rust/bindings.scm#L483-L490) | The generic binding already unwraps the callee and captures type arguments. Generate that guarded path once. [`statement.use`](../../../../packages/rust/bindings.scm#L367-L375) already canonicalizes to `statement.import`. Keep its argument tree, including scoped lists. |
| [TypeScript](../../../../packages/typescript/bindings.scm#L279-L291) | Preserve statement `module` and `importClause`, [clause and specifier slots](../../../../packages/typescript/bindings.scm#L326-L345) and separate export lists. Check which binding supplies the final name in a qualified identifier. A dynamic import has no ordinary callee slot. |
| C# preview (`bindings.scm`, 775–783) | Preserve alias, wildcard, static and global directives. Resource using is distinct. Gate member fields and invocations independently from constructor initializers and inferred construction. |


### Which differences need a separate condition

| Question | What follows from the bindings |
| --- | --- |
| What is this item named? | An identifier has its text. A qualified identifier has its final name. A member can have an identifier property. An explicit generic application carries the name of its target. A macro definition has its declared name and an invocation uses its callee. Keywords supply none. |
| Does this formal declare x with type T? | A bare identifier, a singular name and [grouped names](../../../../packages/types/src/vocabulary/features/go-declarations/declaration.ts) need their own tests. Keep name and type on the same formal. Leave arbitrary patterns and implicit bindings separate. |
| How many arguments are written? | Read the items a getter supplies through its list wrapper. Count a scalar as one only when the feature says it is one argument. Preserve absent and empty lists and holes. |
| Which name was imported or exported? | Preserve the written `name`, `local` and `export`. Only an unaliased named item can use the same spelling for both sides. Check the enclosing import, local export or re-export first. |
| Is a declaration named, typed or generic? | Use the declared slots and shared interfaces. Keep modifiers and access levels with the features that define them. |

The binding compiler knows the slot paths and which claims win. The [native query plan](../../plans/2026-12-22-native-queries.md#5-expose-typed-selection-and-eliminate-implicit-javascript-filters) covers evaluating a portable guard in the walk. Reading a portable slot name absent from the grammar getter is a separate question. No change to the identifier vocabulary or the low-level API is needed for the measurements above.
