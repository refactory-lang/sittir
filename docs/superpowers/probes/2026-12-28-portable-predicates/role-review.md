# Shared vocabulary and native predicate reads

**Proposal for #1829 · 28 December 2026** · [Original audit](README.md) · [Identifier migration](read-lowerings.md) · [Slot inventory](roles.mjs) · [Native experiment](pushdown.mjs)

Put universal read rules in the portable predicate recorder. A caller writes one ordinary condition. The recorder expands it once against a portable contract, the binding compiler supplies the exact storage paths and guards, and the native walk evaluates the resulting plan where supported. Keep these rules independent of builder coercions. Ship no separate query functions, additional node properties or runtime visitor for this.

## What a caller would see

This expression runs **today** in the [Python experiment](pushdown.mjs). The automatic extra matches are proposed.

```js
const P = py.kinds.portable;
const nodes = root.$query().$descendants;
const calls = nodes.ofType(P.expression.call);
const byName = calls.where(c => c.callee.eq('f'));
const literal = nodes.ofType(py.kinds.Call).where(c => c.callee.eq('f'));
```

Both views currently match only `f(1)` and `f(6)`. The proposal changes `byName` while `literal` keeps the two exact results. [Today's text equality](../../../../packages/types/src/query.ts#L102-L116) checks the whole value. For **portable call callee string equality only**, keep that exact comparison and add a second way to match, equality with the proven terminal identifier. A simple identifier already satisfies the exact comparison. Preserve the original call occurrence and edit route. Deduplicate when both arms match.

| Input | Current Python whole-callee equality with f | Proposed portable equality with f | Reason |
| --- | --- | --- | --- |
| `f(1)` | Yes | Yes | Direct name |
| `o.f(2)`, `get().f(5)` | No | Yes | Terminal identifier property, independent of receiver shape |
| `f.g(3)`, `o["f"](4)` | No | No | Receiver and computed key are outside the terminal role |
| `f(6)(7)` | Inner only | Inner only | An invocation result has no terminal name |
| `a::f::<T>(7)` in Rust | Different grammar | Yes | Exact qualified and generic forms authorize both steps |

This deliberately broadens a current portable predicate, including its complement. Document it as a migration. A request for the whole spelling `o.f` still works. Use the existing numeric grammar selector for strictly literal slot equality. Keep `match`, explicit structural paths, modifiers, counts, low-level getters and plain callback evaluation unchanged. Do not globally change `TextRef.eq`. At the portable boundary document this one operation as comparing against **either** accepted spelling. A later API that promises exact text on every slot would need to expose the terminal role explicitly instead.

The extra arm is eligible only for ordinary invocations. Follow a proven qualified identifier's `name`, a member's identifier-valued `property`, and an explicitly declared instantiation wrapper in the appropriate position. Require those roles on the winning binding, including optional-chain variants. Never search arbitrary descendants or split source text. A nested function/class name, qualifier, argument, numeric selector, subscript, inferred constructor, import expression, tagged template or macro provides no such extra match. Keep exact comparison wherever the selected arm really has a callee. A missing role cannot satisfy the positive test. A missing implementation for a promised role is an error.

## What actually ran natively

[The probe](pushdown.mjs) records existing predicates, delegates to the real engine, counts items returned by native `descendants` and counts later address checks in `planHolds`. It restores both functions after each run. Every row produced the same ordered results in `arena` and `object`. Counts are **per mode**. These are boundary measurements, with no claim about elapsed time.

| Nine Python call occurrences | Plan on walk | Items returned to JS | Later address checks | Final matches |
| --- | --- | ---: | ---: | ---: |
| Today’s portable callee equality | Equality | 2 | 0 | 2 |
| Explicit whole callee OR child property | OR | 4 | 0 | 4 |
| Negation around that OR | NOT | 5 | 0 | 5 |
| Portable member-call selector, then property | None | 9 | 3 | 2 |

The numeric kind control delivered two results and the exact whole spelling `o.f` delivered one, both with no later address checks. The last row selects a narrower domain. It isolates a barrier to pushing conditions down. The two queries have different semantics. [ofTypeSteps](../../../../packages/common/src/query.ts#L389-L403) emits a JavaScript filter for a guarded portable selection. The earlier walk sends all nine calls across the boundary even though only two survive. Compiling the predicate alone leaves this cost in place.

| Nine Rust call occurrences | Matches from the walk | What this demonstrates |
| --- | ---: | --- |
| Numeric call kind, exact `function` slot | 2 | `f(1)` and `f(8)` |
| Add one property or name step | 4 | Also `o.f(2)` and `a::f(3)` |
| Follow a nested `function` without a kind guard, in isolation | 2 | Finds `f::<T>(6)` but incorrectly accepts outer `f(8)(9)` and misses `a::f::<T>(7)` |
| One-step plan plus a guarded generic branch | 6 | Both generic invocations included. Outer call, `f::g(4)` and `o.0(5)` excluded |

Only the final Rust run **injects a test plan**. It combines an existing recorded plan with a nested native kind test for `GenericFunction` and generated slot ordinals. Each Rust run delivered only its matches with zero later address checks. This proves the existing native operations can express this case. The automatic compiler and the complete guards for other forms still need implementation.

## Shared interface inventory

[roles.mjs](roles.mjs) inspects the declaration output of the handwritten vocabulary, including feature contributions, and indexes the binding sources and compiled read metadata. The [five-grammar baseline](https://github.com/refactory-lang/sittir/tree/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages) was cross-checked against [master](https://github.com/refactory-lang/sittir/tree/57353a9b43cab9d7a176d9256d7ecb9d5d33af58/packages). The binding and query inputs used here were unchanged. The [C# preview](https://github.com/refactory-lang/sittir/tree/4396ec01d037542d9f77a52dfa921e04296e45d7/packages/csharp) is separate. The original audit retains its earlier preview pin.

The survey visited 744 declaration files and found **663 slot contributions on 285 paths**, with **135 spellings, 74 repeated** on multiple paths. It counts direct members of interfaces with a literal default path on `K`, excluding dollar metadata, 149 modifier contributions and 57 explicit removals. It leaves inherited slots with the declaring owner. The 61 single-path spellings still matter for comparisons such as singular versus plural. C# grammar overrides are included below, separately from the baseline declaration counts.

### Decisions for all 74 repeated spellings

The first column assigns each repeated spelling once. Shared interfaces in this table are **proposed handwritten, pathless types**. Parameterize the item domain and retain the concrete owner, slot gate and cardinality. Apply an interface only where the named role is true on every participating form. Keep distinct refinements when optionality changes. A common slot never adds a kind to the selector inventory.

| Spellings | Shared contract or decision | Boundary |
| --- | --- | --- |
| `name`, `names`, `declarators` | [Declaration.Named](read-lowerings.md#handwritten-declaration-interfaces) for a single required declared identity. Separate plural-name and declarator-list forms. | An optional named form needs narrowing. Grouped bindings, destructuring, labels and qualified references cannot inherit a one-name promise. |
| `parameters`, `receiver`, `results`, `returnType`, `thrown` | Share `Declaration.Callable` for the parameter sequence of functions, [methods](../../../../packages/types/src/vocabulary/features/methods/declaration.ts) and corresponding signatures. Factor each remaining fact independently. | A receiver is separate from ordinary parameters. Preserve Go result declarations, written return annotations and throws lists. A record header alone does not establish a callable. |
| `type`, `typeParameters`, `typeArguments`, `bounds`, `bounded` | Share `Declaration.Typed` for the declared annotation and `Declaration.Generic` for binders. Share application arguments separately. Pair a constrained subject with its own bounds. | Cast target, instantiation base, annotation and type operand retain separate meanings. Keep declaration-wide constraints separate from parameter bounds. |
| `attributes`, `doc`, `dimensions` | Reuse separate attributed, documented and array-dimension contracts within their supplying features. | Keep attachment site and order. Docstrings, comments, written dimensions and lengths have distinct semantics. |
| `extends`, `implements`, `permitting`, `members`, `fields` | Share each explicit relation independently and share member lists where item types agree. | Superclass, interface, trait, permitted subtype and extension features differ. Keep tuple fields, named fields and construction arguments distinct. |
| `callee`, `arguments`, `call` | Factor ordinary invocation roles from base, member and qualified forms. Share the [macro](../../../../packages/types/src/vocabulary/features/syntactic-metaprogramming/expression.ts) token-group contract across expression, type and pattern contexts. Share the required call of Go defer/go. | Attributes, constructors, patterns, macros and templates keep their own domains. |
| `object`, `qualifier`, `path` | Share the operand of member, subscript and slice access where applicable. Keep qualification local to its owner. | Member object, import-tree path, receiver qualifier and type-import qualifier have different semantics. |
| `statements`, `trailingExpression`, `body`, `expression` | Reuse ordered statement lists and the independent [valued-block](../../../../packages/types/src/vocabulary/features/valued-blocks/statement.ts) tail. | Expression body, nested statement, comprehension result, switch arm and return operand stay distinct. Never synthesize a return from a tail. |
| `condition`, `consequence`, `alternative`, `guard`, `cases`, `clauses` | Factor test expressions for conditional control flow, guarded arms for switch/match and ordered clauses for comprehensions. | Preserve branch domains, fallthrough and default handling. Loop-else, try-else, type conditions and channel select have separate contracts. |
| `handlers`, `finalizer` | Share the protected-operation clauses of try and resource forms. | Preserve resource scope and the independent presence of each optional clause. |
| `target`, `iterable`, `initializer`, `key`, `value`, `values`, `targets` | Share target and iterable for matching iteration forms. Reuse pair roles within expressions or patterns. | Go key/value iteration, for-in versus for-of, resource targets and comprehension bindings need their own forms. Keep assignment, return, switch and initializer roles separate. |
| `left`, `right`, `operator`, `operand`, `count`, `argument` | Factor binary operands where compatible and share the shift pair across shift directions. Share unary operands only within their family. | Assignment targets, type tests, comparison chains, imports and type arguments are distinct. A shift count is an expression. |
| `start`, `end`, `length`, `suffix` | Share [range endpoints](../../../../packages/types/src/vocabulary/features/range-expressions/expression.ts) with patterns under their respective domains and numeric suffix syntax across numeric literals. | Slice stop/step, inclusive bounds, repeat length and array dimensions are independent. |
| `elements`, `element`, `properties`, `types`, `indexType` | Share ordered tuple/list or object-entry structure only with the correct element domain. | Type lists, index signatures, lookups, channel payloads, interpolation and pattern entries have different semantics. |
| `parameter`, `default`, `pattern`, `label` | Share a setter parameter across matching signatures and definitions. Preserve each other owner's feature. | A keyword argument names a destination. A predicate references a parameter. Defaults differ for types, parameters and patterns. Distinguish label declaration from transfer target and regex from destructuring. |
| `module`, `export`, `package`, `modules`, `service` | Share the package/module list for exports and opens, and the service role for provides and uses. Preserve separate import/export sides. | File package, module directive and import source differ. See the named-item rules below. |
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

The most frequent rows outside “all” involve `statements` (370), `interface` (164), `receiver` (126), `attributes` (124) and `bounds` (98). Use them to test projection of lists and optional owners. Only the [six recording refusals](README.md#six-recording-failures) in the original three-predicate matrix are confirmed by that test. Do not interpret every mismatch as a bug or require a rule per row. Run [roles.mjs](roles.mjs) with `--check` to verify that every repeated spelling appears exactly once in the review and that the per-grammar totals agree. It emits row-level evidence with `--json`, including missing kind IDs, guarded selectors, declaration files, direct types and a lexical capture index. It relies on the binding compiler for semantics.

Eight C# override spellings fall outside the baseline direct-member set. Keep `accessors`, `alignment`, `callingConvention`, `interface` and `underlyingType` tied to their actual owners. Keep `continuations`, `into` and `orderings` with their query syntax feature. None needs a global fallback.

| Source check | Specific fix or invariant |
| --- | --- |
| [Go](../../../../packages/go/bindings.scm#L14-L38) | Generate receiver, ordinary parameter items and results independently through their containers. Grouped parameter names remain correlated. Test `x, y T`, unnamed `T` and a receiver with the queried name. |
| [Java](../../../../packages/java/bindings.scm#L243-L246) | Preserve static import and argument path. For members honor the actual property capture on the winning branch. Keep written argument count separate from implicit receivers. |
| [Python](../../../../packages/python/bindings.scm#L103-L127) | Preserve relative depth and local alias. Emit an argument item path through the list wrapper. A keyword argument's `parameter` never declares a formal. Keep decorator-dependent selection guarded. |
| [Rust](../../../../packages/rust/bindings.scm#L483-L490) | The generic binding already unwraps the callee and captures type arguments. Generate that guarded path once. [`statement.use`](../../../../packages/rust/bindings.scm#L367-L375) already canonicalizes to `statement.import`. Keep its argument tree, including scoped lists. |
| [TypeScript](../../../../packages/typescript/bindings.scm#L279-L291) | Preserve statement `module` and `importClause`, [clause and specifier roles](../../../../packages/typescript/bindings.scm#L326-L345) and separate export lists. Fix the qualified terminal projection. Exclude import-expression arms from ordinary callee descent. |
| [C# preview](https://github.com/refactory-lang/sittir/blob/4396ec01d037542d9f77a52dfa921e04296e45d7/packages/csharp/bindings.scm#L775-L783) | Preserve alias, wildcard, static and global directives. Resource using is distinct. Gate member fields and invocations independently from constructor initializers and inferred construction. |

### Remaining read rules

Handwrite a rule only when two **valid portable forms** express the same intended question differently. An exact capture, alias, container traversal, guard, modifier or type refinement belongs in the vocabulary or generated binding projection. A feature contributes portable alternatives, never native names or IDs.

| Decision | Portable operation | Implementation |
| --- | --- | --- |
| Core | Terminal identifier | Simple → own text, qualified → terminal `name`. Reuse this for the identifier family and the allowed callee forms. No inheritance from a leaf. |
| Core | Ordinary call `callee.eq(text)` | Exact whole value OR terminal identifier as specified above. Members use `property`. Qualified calls and explicit instantiations extend the eligible forms through their features. Keep the underlying exact comparison internal to avoid expanding it again. |
| Core with feature | Parameter binding names | A bare identifier in formal position reads itself, a singular identifier-valued name contributes one and a proven unnamed form contributes zero. [Grouped names](../../../../packages/types/src/vocabulary/features/go-declarations/declaration.ts) use the actual list. Keep all name/type tests inside one parameter's existential scope. Defer recursive pattern binding. |
| Conditional | Written argument items | Use ordinary slot projection for a list, even behind a wrapper. Only a proven scalar argument form needs a one-item lift. Count a spread once. Preserve absent versus available empty, including under negation. |
| Opt-in feature | Other side of a named specifier | For an original import name compare `export` when present, else `name` only on proven unaliased named imports. For a local export's input use `local`, for a re-export's input use `export`, with the same unaliased fallback on their own forms. Discriminate the owner first. Preserve exact `name`, `local` and `export` predicates. |
| No extra rule | Method names, declared types, type-argument count, modifiers, statement lists, ordinary member/property and unary/binary operands | Share the contract or fix its binding. Preserve exact written `type`, nested access levels and static/async facts. No per-language convenience predicate. |
| Defer | Flattened import bindings, logical arity, result/return and counted-loop sequences | A directive can introduce zero to many bindings. Preserve shared prefixes, relative depth and item routes. A scalar/list union for [counted loops](../../../../packages/types/src/vocabulary/features/counted-loops/counted-loop-lists/statement.ts) only earns a rule if a common sequence is requested. Leave symbol identity and inferred package names to resolution. |

## Compiler and execution contract

1. **Discover true inherited slots.** Keep path inheritance separate from mixins in the [binding reader](../../../../packages/codegen/src/bindings/pinned-vocabulary.ts#L177-L214). Resolve inherited members with the concrete owner, feature gates, overrides and removals. Reject conflicts. Require identical selectors, slot metadata and builder signatures before and after a pure interface extraction.
2. **Retain portable context.** Carry the selected path, applicable kinds and winning guards through [selection and recording](../../../../packages/common/src/query.ts#L389-L415). Preserve context across identity-preserving operations and discard it across arbitrary mappings. Respect filter and window order. Use the same representation for #1803. Preserve the numeric selector's original recorder.
3. **Expand before accessor lookup.** Resolve the operation by portable owner, role and operator before [recorder](../../../../packages/common/src/query.ts#L959-L981) looks up grammar slots. Expand a bounded set of feature-owned alternatives once per contract. Eliminate duplicate arms and reject cycles. Preserve each item's correlation, branch applicability and cardinality through [item compilation](../../../../packages/common/src/query.ts#L256-L279).
4. **Specialize the selector and predicate together.** Generate the projection from the winning branch, including its guard, constants, exact paths and list boundaries. For each applicable branch require the selector guard AND its condition. OR the branches, preserving one result per source occurrence. Factor selection outside user negation. A negated callee test means selected AND NOT (exact OR terminal). Never negate the selector. Apply #1803's missing-role and narrowing decisions explicitly. [Today's nested item tests](../../../../packages/types/src/query.ts#L119-L130) exclude inapplicable items even for an inner negation. Test inner and outer polarity separately during migration.
5. **Prove execution placement.** Feed a compatible combined plan to [pushdown](../../../../packages/common/src/query.ts#L449-L472). Use native slot equality, child, kind, presence, count and Boolean operations. [Self kind is available, self text has a narrower contract](../../../../packages/types/src/query-plan.ts#L49-L76). Use a parent slot where equivalent. A standalone simple leaf can require native self-text support. If plans cannot merge, or a selector needs an enclosing fact under #1820, push only a safe necessary condition and retain an exact residual. Diagnose an unsupported promised read. Never drop an unhandled OR arm or push a partial negation.
6. **Pin behavior at the boundary.** Run both storage modes, compare ordered hits against labelled occurrences, check native plans and returned addresses, and preserve edit routes. Replace the member-selector barrier assertion when native selection lands. Add false-positive controls for computed keys, inner versus outer calls, named expression callees and same-item parameter tests. Keep the [five-language method probe](methods.mjs) and [recorder matrix](recorder-check.mjs) as controls.

Run the [reproduction commands](README.md#reproduction-and-limits) in a built workspace. The static census and explicit plans are evidence for this proposal. Automatic expansion, native coverage of every grammar, route edits and performance remain implementation work.
