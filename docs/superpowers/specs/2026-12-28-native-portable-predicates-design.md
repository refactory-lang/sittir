# Native portable query predicates

**Proposed · 28 December 2026.** This extends [portable paths in queries](2026-12-25-queries-design.md#5-portable-paths) and the [native query plan](../plans/2026-12-22-native-queries.md#5-expose-typed-selection-and-eliminate-implicit-javascript-filters). The [portable API](2026-12-25-portable-api-design.md) supplies the vocabulary. Queries own comparison, selection and execution. Builder coercions stay independent.

## Decision

Put the universal read rules in the predicate recorder. Record the question once for the selected portable contract, compile its alternatives together with the selector's guards and let Rust test them in the walk. The caller gets the original occurrence and its edit route. No extra query functions, materialized portable tree or new node properties are needed.

The initial change to an existing comparison is narrow. **On a portable call, `callee.eq(text)` accepts the exact callee text or its proven terminal identifier.** That adds matches, and therefore removes those matches from the negation. Grammar-only queries retain exact text equality. The mixed-selector behavior below is a proposed opt-in for the low-level API. It requires no new public method.

The examples use today's recorded `where`. Today `filter(fn)` runs JavaScript. When the query API moves recording to `filter`, use this same contract there, including nested predicates and terminals. Never run an arbitrary callback on a recorder to infer intent.

## Choosing the comparison

These examples use existing selectors on a Python engine `py` and a parsed `root`.

```ts
const K = py.kinds;
const P = K.portable;
const nodes = root.$query().$descendants;

const literal = nodes.ofType(K.Call)
  .where(c => c.callee.eq('f'));
const portable = nodes.ofType(P.expression.call)
  .where(c => c.callee.eq('f'));
const fromGrammar = nodes.ofType(K.Call).ofType(P.expression.call)
  .where(c => c.callee.eq('f'));
const narrowed = nodes.ofType(P.expression.call).ofType(K.Call)
  .where(c => c.callee.eq('f'));
const recordedFirst = nodes.ofType(K.Call)
  .where(c => c.callee.eq('f')).ofType(P.expression.call);
```

For the calls in `f(1)`, `o.f(2)`, `f.g(3)`, `o["f"](4)`, `get().f(5)`, `f(6)(7)` and `g(8)`, traversal visits nine call occurrences, including the two inner calls. All five views above return only `f(1)` and `f(6)` today.

| View | Proposed result in source order |
| --- | --- |
| `literal`, `recordedFirst` | `f(1)`, `f(6)` |
| `portable`, `fromGrammar`, `narrowed` | `f(1)`, `o.f(2)`, `get().f(5)`, `f(6)` |

The comparison belongs to the scope **at the point of recording**. A later selector cannot reinterpret an earlier test. Adjacent compatible selectors intersect their candidate sets. A numeric selector narrows the input without erasing a portable selection. Result types must remember that distinction even when two views contain exactly the same grammar kinds. An occurrence-preserving filter or window retains the contract. Keep windows where written. A projection to other items starts with the destination's contract. An arbitrary mapping loses the proof.

### Low-level opt-in

Use the existing second `ofType` to opt into portable roles on grammar candidates. There is no implicit search for a portable path by kind ID or getter spelling. Numeric-only, unscoped and grammar-specific access keep their ordinary meaning. For a spelling shared by the grammar and the selected portable role, the portable meaning takes precedence in that scope. Put a literal comparison before the portable selection when both readings of that spelling are needed.

In Rust these expressions work today with a Rust engine `rs` and parsed `root`.

```ts
const K = rs.kinds;
const calls = root.$query().$descendants
  .ofType(K.CallExpression).ofType(K.portable.expression.call);
const raw = calls.where(c => c.function.eq('f'));
const generic = calls.where(c => c.function.eq('f::<T>'));
```

On that intersection, `function` stays the grammar getter's slot. `raw` accepts a direct invocation and `generic` accepts the exact generic spelling. The planned portable `callee` role on this same view additionally handles member, qualified and generic calls. The current Rust recorder cannot read that role. Do not alias every `function` slot to `callee` or add a `calleeName` property.

Intersect actual supported inputs, including supertype members. Preserve existing type errors for invalid selectors. For permitted intersections with no candidates return an empty view. Keep the current empty answer to an untyped unsupported portable path. A contract missing an entire optional feature contributes no branch. A promised role with no implementation must be diagnosed. A second portable selection retains prior guards. Resolve overlapping compatible roles once. Refuse genuinely conflicting role definitions at generation or recording, independently of selector order.

## What counts as a name

For each selected occurrence, first choose the applicable binding with the same precedence as the portable read. The original exact comparison uses the text of the bound callee. Add a name comparison only on an ordinary invocation with a proven terminal identifier.

| Portable form | Additional comparison | Limit |
| --- | --- | --- |
| Simple identifier | Its own spelling | The exact arm may already cover it. |
| Qualified identifier | The terminal `name` | Never follow `qualifier`. A missing qualifier is valid. |
| Member expression | Its identifier-valued `property` | Preserve the receiver. A numeric or computed key supplies no name. |
| Explicit generic application | Apply the same test to its declared target | Require the precise wrapper guard. Skip this step if the binding already projected through the wrapper. |
| Other callee or other call form | None | Keep any valid exact comparison. A missing callee fails the positive test. |

`o.f` still matches the whole callee in `o.f()`. `f` does not match the receiver in `f.g()`, an argument in `g(f)`, the key in `o["f"]()`, a name inside a function expression, or the outer call in `f()()`. In `get().f()` the outer call does have the member name. Admit `a::f::<T>()` through the declared generic and qualified roles. Exclude macros, constructors, templates and dynamic imports from the extra arm. Do not infer an instantiation from subscripting or split rendered text. Keep regex, whole-node text, explicit child tests, counts and all other equality operators unchanged.

One occurrence contributes at most one result from this comparison. Preserve duplicate occurrences already in the input. Never deduplicate by spelling, shared backing or kind ID. Scope negation to the selected domain. For a selected call test the negation of **(exact OR terminal)**. A selector failure never becomes a hit under negation.

## Which rules need handwriting

The vocabulary owns pathless shared interfaces for the same fact, such as a required declared name or callable parameters. The generator owns exact capture and accessor paths. Author the following remaining alternatives by portable feature. They operate on portable roles and predicates, independent of language, native kind numbers and slot ordinals.

| Operation | Rule and boundary |
| --- | --- |
| Identifier family name | A simple identifier supplies its own text, a qualified one its terminal slot. Keep the string value on the simple leaf. Other family members participate only when declared. |
| Ordinary callee equality | Reuse the identifier rule and the guarded forms above. Emit an internal exact comparison for each target, so expansion cannot call itself. |
| Formal parameter names | A bare identifier in formal position contributes itself. A proven singular identifier contributes one. A grouped declaration contributes its written names, an unnamed one contributes none. Keep name and type tests on the same parameter. A receiver, keyword argument or arbitrary pattern is insufficient. |
| Written argument items | Generate projection through a list wrapper. Only lift a scalar when the feature defines it as one argument. A spread counts once. Distinguish an omitted list from an available empty one according to the winning form. |
| Opposite name on a named specifier | A feature may read a named import's original `export`, a local export's `local` or a re-export's source `export`. Fall back to `name` only on a proven unaliased named form of the correct owner. Preserve raw presence and direct comparisons. |

Only ordinary callee equality widens an existing text test. The other operations need the corresponding vocabulary roles before exposure. Do not invent aliases on missing contracts. Method names, declared types, ordinary type argument counts and modifiers use their declared facts. Exclude recursive pattern binding, flattening entire import trees, resolution and logical arity.

## From a selector to the native walk

1. **Keep the selection.** In the typed view and the recorded steps retain the model, path or namespace, candidates, placement and applicable roles. A portable namespace can cover several forms. Concrete node types and accessors remain the iteration surface. Validate the operation over all reachable alternatives before specializing by kind. Record captured operands at each use. Never invoke the predicate on each candidate.
2. **Generate the winning test.** Derive executable selection and slot projections from the binding compiler before discarding placed rows. Preserve refinements, enclosing requirements, slot paths, constants, equality between captures, forwarded items and cardinality. A broader row must exclude a winning refinement even when the refinement's predicate fails. Share those decisions with the generated guard and read. Do not ship another table for runtime interpretation.
3. **Combine selector and predicate.** For each possible winning row require its guard AND the complete specialized condition. Combine those branches by OR in one traversal. Compile per-kind differences into dispatch. Use ordinary slot equality, child, kind, presence, count and Boolean operations when exact. A kind test on the node itself does not establish access to its own text. Use an equivalent parent slot when proven, otherwise require a native self-text operation on a text-bearing form. Reject conflicting or cyclic expansions.
4. **Keep item boundaries.** Read the same items as the accessor, including forwarded lists, holes, order, anchors and negative positions. A test for name and type inside one existential may only use one formal declaration. Under the unified Boolean rules a missing role fails a positive test, including zero count. Negation complements within the current input. For an available empty list, existential tests fail and universal tests hold. An unavailable list fails both positive quantifiers. A name unknown to every reachable alternative, an invalid operand or missing required context is an error even under negation. An impossible conjunction of individually valid tests is false.
5. **Narrow the current input.** Intersect possible hits with the current candidate set. For conjunction intersect possible hits and union possible misses. For disjunction union hits and intersect misses. Negation exchanges the two bounds. Project nested hits back to possible owners. Preserve a conservative bound if proof was lost. This replaces today's shared-slot restriction and nested skip behavior only with the unified Boolean predicate change. Measure the kind index before committing to an index representation.
6. **Execute in order.** Include model, selected roles, guards, operand values, step order and terminal in the bounded plan cache key. Never retain a receiver, tree or edit route there. Borrow enclosing context during the walk, including the actual holder for a nested declaration or a decorator. Retain the original physical route on hits. A standalone root has no invented parent. The same live occurrence must behave alike after parsing, building or editing.
7. **Preserve the execution boundary.** A supported selector and condition run entirely before rejected occurrences cross to JavaScript. Apply a window or aggregate at its written position. A preceding callback remains a boundary. During migration, an exact residual can stay after a safe necessary test. Never drop an unhandled disjunct, complement a partial test or move a limit across a residual. Require native execution for every claimed supported case at cutover. Refuse any promised read without an exact implementation. Export to tree-sitter only if the whole expansion and its guards are exact there.

## Acceptance

- Verify the Python examples in both storages. Exact equality delivers two hits, the complete portable disjunction four and its complement five. On the member-call selector, `f.g(3)` is a candidate but fails the name test. Only `o.f(2)` and `get().f(5)` cross. A native count sends just the number. Assert zero rejected candidates hydrated and no later address tests for the native prefix.
- For Rust use `f(1); o.f(2); a::f(3); f::g(4); o.0(5); f::<T>(6); a::f::<T>(7); f(8)(9);` in a function. The portable comparison for f selects six occurrences in order, including `f(8)` alone from the last expression. Grammar `function` equality with f selects two. The exact generic comparison selects only `f::<T>(6)`. Test both mixed selector orders and a window between selectors. A later selector cannot change an earlier window.
- Use a common predicate across supporting Go, Java, Python, Rust, TypeScript and C# contracts. Pin the TypeScript qualified name, Java and C# member, and TypeScript, Rust and C# call recording gaps with independent expected hits and near misses. Gate C# execution on its bindings. Keep unbound grammars working through the grammar API.
- Check `x, y T` against a search for y with T, and reject x with T in `x U, y T`. Cover zero, omitted and scalar arguments, holes, spread, empty reach, absent features, negated mixed forms and a named import with and without an alias. Include a type declared both inside and outside a type body. Check trailing delimiters and alternate token spellings. Compare direct guards, portable reads and selections where they assert the same fact.
- Check exact inferred types, callback reuse with changed captures, both selector orders, incompatible selectors, cache separation, paging, windows, short-circuit terminals, source order, duplicate input routes and editing the matched call. Compare independent expected occurrences with the native walk and generated evaluator. Report crossings, recording and execution costs separately.

The [native experiment](https://github.com/refactory-lang/sittir/blob/bc0c336e158082cd5951cfd9a7031152a7cb9d2c/docs/superpowers/probes/2026-12-28-portable-predicates/pushdown.mjs) uses explicit Python conditions and a test-only guarded Rust plan. Today the guarded Python member selection delivers nine candidates before later tests. The measurements demonstrate available plan operations. The automatic rule and full native guard compilation are proposed work.
