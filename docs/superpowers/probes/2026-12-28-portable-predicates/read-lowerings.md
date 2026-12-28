# Portable predicate reads and the identifier family

**Proposed design, 28 December 2026.** [Recorder measurements](README.md#what-the-recorder-accepts) · [Current queries](read-rules.mjs) · [Type check](identifier-contract.ts)

Keep the grammar API intact. Put the commonality in the portable vocabulary and carry the selected portable path to the predicate recorder. A qualified identifier is a compound. It shares a parent with a simple identifier and inherits no leaf behavior.

## Identifier paths

| Portable path | Vocabulary declaration | Stored facts | Predicate read |
| --- | --- | --- | --- |
| `identifier` | Abstract `Identifier`, selectable as a family | No new value with this tag | A `name` predicate is applicable to the simple and qualified branches. Preserve other family members in the unfiltered selection. |
| `identifier.simple` | `Identifier.Simple extends Identifier` | Required `$value: string` | `name` reads this leaf's own text. No child, additional field or route. |
| `identifier.qualified` | `Identifier.Qualified extends Identifier` | Required `name`, optional `qualifier`, no `$value` | Read the actual terminal slot. A singleton dotted name still has this path. |
| Other `identifier.*` | Existing feature arms | Existing payloads | Receiver, super, lifetime and label do not participate in the name rule merely by sharing a prefix. |

The parent owns the path constraint. The query recorder supplies the common read. Only the discriminated concrete union can represent a value. A leaf can be passed to a simple-only builder and a qualified value cannot. A member expression remains an expression, even if its final property is an identifier. A dotted name with no qualifier matches a name test and fails a qualifier-presence test.

The following is the **target** using today's query methods. `P.identifier.simple` and the common `name` read are proposed. The qualified selector already exists. Filtering a qualified occurrence returns that occurrence, so its update route still reaches the whole qualified name. Selecting simple occurrences can also find a leaf *inside* a larger name. These are different locations.

```js
const P = engine.kinds.portable;
const nodes = root.$query().$descendants;
const namedF = i => i.name.eq('f');

const family = nodes.ofType(P.identifier).where(namedF);
const leaves = nodes.ofType(P.identifier.simple).where(namedF);
const paths = nodes.ofType(P.identifier.qualified).where(namedF);
```

For a tree containing `pkg.f`, the qualified occurrence can satisfy `namedF` while its whole text is still `pkg.f`. Its qualifying `pkg` cannot make the outer occurrence match `namedPkg`. A predicate on a name slot retains that slot's equality semantics. For example, a structured generic name may need a separate feature read to expose its terminal identifier. Never strip punctuation or split rendered text to recover a name.

### Migrate the portable contract

1. In [identifier.ts](../../../../packages/types/src/vocabulary/identifier.ts), move the required string off the parent and onto `Simple`. Give the parent a path parameter covering the family. Make both children extend it directly. Remove the current `SubKindOf<…, '$value'>` workaround from `Qualified`. Preserve its grammar-specific `Slot` domains, optional qualifier, refinements and qualified synonyms. Keep the family out of concrete payload unions. [The type probe](identifier-contract.ts) checks this shape in isolation.
2. In the [vocabulary generator](../../../../packages/codegen/src/bindings/vocabulary.ts), generate a selectable namespace for the parent, concrete registrations for both children and `Identifier.Any` from concrete alternatives. Keep name-bearing inputs distinct from the wider family. Retarget exact `V.Identifier<G>` input sites to `V.Identifier.Simple<G>`. Widen only a slot that explicitly accepts both. Review label and lifetime declarations independently. Retain `dotted`, `nested`, `scoped` and `path` as synonyms of qualified.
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

1. [View.ofType](../../../../packages/types/src/query.ts#L253-L280) already accepts a portable namespace or kind. Retain its path as type information on the resulting view. Keep the concrete node type as the iteration result. Type the predicate against the selected portable roles, preserving existing grammar access where unambiguous. A numeric selector uses the original recorder. A grammar-only predicate keeps its original behavior. If an existing slot means something different, use a distinct derived role such as `writtenArguments` and leave the old count alone.
2. [ofTypeSteps](../../../../packages/common/src/query.ts#L389-L403) currently reduces the path to IDs and an optional read guard. Retain the portable selection and its guard alongside those steps. [whereStep](../../../../packages/common/src/query.ts#L405-L415) must see the selection before it asks [recorder](../../../../packages/common/src/query.ts#L959-L981) for a grammar accessor. Carry it through identity-preserving steps, intersect repeated selections and drop it across an arbitrary mapping. Preserve the order of filters and windows.
3. Record a portable condition against the feature contract. Expand handwritten rules once per contract before per-kind specialization. Give each output arm an applicability guard, exact role path, cardinality and provenance. Combine compatible feature contributions deterministically. Reject cycles and competing definitions for one arm. Keep a nested `some` as one correlated operation. Never distribute a negation into a set of independently negated alternatives.
4. Generate role reads from the **winning binding branch** including guard, owner, forwarded slot path, constants, wrapper/item boundaries and optional presence. Incorporate the guard in the same branch as its tests. Reuse [slot paths](../../../../packages/common/src/query.ts#L178-L210) and [item plans](../../../../packages/common/src/query.ts#L256-L279) when representable. A grammar accessor lookup by spelling cannot recover those facts. Keep those tables separate from handwritten rules and builder lowering.
5. Compile into existing equality, child, kind, Boolean and count plans where exact. A simple leaf needs a self-text subject. A constant capture needs a proven branch. For a missing optional role the positive test is false. An available empty collection can satisfy count zero. Negation complements over the current input. A misspelled role, missing required capability or unsupported enclosing fact is a diagnostic. Preserve the existing behavior for an untyped unknown selector. Never synthesize success from a default value.
6. Keep applicability and Boolean narrowing consistent with the query plan. Positive tests admit only applicable arms. A conjunction needs both facts on one occurrence. A disjunction accepts either. A negated condition can retain an occurrence without that role. Evaluate in source order, deduplicating overlapping claims by occurrence, never by spelling or underlying kind ID. Retain the existing route to the matched occurrence for edits. No eager portable tree or synthetic editable leaf is needed.

The public methods are unchanged. Keep the existing `where` recorder for these examples. The proposed query-wide move to declarative `filter` can reuse the same compiled predicate. The implementation still needs type propagation, code generation and query compilation. Native execution may need additional support for enclosing conditions or distinct absent/empty reads. Keep a residual guard until it is exact and report unsupported cases where it cannot be evaluated.

## First shipped rules

The callbacks use the existing recorder operations. **The derived roles in this section are proposed.** Feature selection happens before specializing the same predicate to a grammar. Every rule below consumes portable facts only.

```js
const calls = nodes.ofType(P.expression.call);
const target = c => c.calleeName.eq('f').and(c.writtenArguments.count().eq(1));
const matches = calls.where(target);

const hasTypedX = f => f.parameters.some(p => p.names.eq('x').and(p.type.eq('T')));
const functions = nodes.ofType(P.declaration.function).where(hasTypedX);
const methods = nodes.ofType(P.declaration.member.method).where(hasTypedX);
```

Use the declaration selectors available in the selected contract. A typed parameter predicate requires parameter type support. Each callback returns a recorded condition. `names.eq('x')` tests a held text with the existing existential slot comparison.

| Owner and role | Handwritten portable expansion | Required boundary |
| --- | --- | --- |
| Base identifier `name` | Simple → own text. Qualified → its `name` slot. | No traversal into `qualifier`. A terminal scalar requires a proven identifier or a feature that supplies one. |
| Base ordinary call `calleeName` | On an ordinary call, read a simple or qualified callee's terminal identifier. On an ordinary member call, read the identifier in the callee's `property`. | Include a member-valued callee on a base call when proven. Keep `callee.eq` exact. Exclude numeric/computed properties, indirect calls, constructors, macros, import calls and templates. Require a binding distinction where a constructor also claims the base path. |
| Base ordinary call `writtenArguments` | Expose the ordered entries of a proven argument list. Retain each spread as one entry. | No counting wrappers, omitted lists or macro tokens. A scalar argument form needs an explicit one-entry contract. This counts written syntax. Function arity is a separate question. |
| Base parameter `names` | In parameter position only, a bare identifier contributes itself. An identifier-valued `name` contributes one item. A proven unnamed declaration contributes zero. | An arbitrary string, separator, receiver or pattern never implies a binding. Keep the type and all name tests within the same parameter. |

## Feature changes

| Feature | Specific change | Regression witness |
| --- | --- | --- |
| Qualified calls | Extract `Expression.Call.Qualified` from [Rust expressions](../../../../packages/types/src/vocabulary/features/rust-expressions/expression.ts) into a structural qualified-calls feature. Compose it into the existing Rust contract. Add that exact call refinement to `calleeName`. | `a::f::<T>()` yields f. Keep the qualifier and call type arguments. A free-standing instantiation is outside the call read. |
| Generic signatures | Keep `typeArguments` orthogonal to the call form. Permit a terminal read through an identifier-bearing instantiation in property or name position only when that shape is declared. | `o.F<T>()` yields F. A subscript such as Python `A[int](3)` supplies no proof of generic invocation. |
| Grouped parameters | Extract only `Declaration.Parameter.names` from [Go declarations](../../../../packages/types/src/vocabulary/features/go-declarations/declaration.ts) into a grouped-parameters feature. Keep its existing list and order. Project the base singular arm into this same query role. Do not globally narrow `Parameter.name?: unknown`. | `x, y T` matches y with T once on that group. `x U, y T` fails x with T. Preserve passing modes, extension markers, receivers and variadics as separate facts. |
| Methods and modifiers | Let a reusable predicate run over the supported function and method selectors independently. Merge a combined definition query by occurrence. Keep signatures and constructors separate. Use declared modifier or refinement facts. | Python decorator-dependent claims require their enclosing owner before candidate pruning. A static predicate must never infer from a missing receiver. An async flag is independent. |
| Named imports | On a named specifier only, expose `importedName` as the explicit `export` when present, otherwise the specifier's `name` when the contract guarantees the unaliased case. Leave the local `name` and written alias distinct. | `import {a, b as c} from "m"` gives imported a and b, local a and c. Test both roles within one specifier. No fallback for a namespace, wildcard, blank import or path alias. |
| Type annotations | On the ordinary instantiation arm, expose `typeName` through the identifier rule on `type` and preserve written `typeArguments` positions. Require a distinct position fact if a capture loses holes. | `Box[T]` and `Box<T>` can match. A nullable winner has no such argument list. A diamond, omitted list, open generic positions, lifetimes and const arguments must remain distinguishable. |

For a contract supporting the corresponding features, the target predicates use the same API.

```js
const renamed = nodes.ofType(P.declaration.import.specifier)
  .where(s => s.importedName.eq('b').and(s.name.eq('c')));
const boxes = nodes.ofType(P.type.expression.instantiation)
  .where(t => t.typeName.eq('Box').and(t.typeArguments.count().eq(1)));
```

Defer universal import sources, resolver-dependent names, logical arity and recursive pattern binding. Preserve the source, imported item, local binding, wildcard and relative depth independently. No read rule may reverse a builder lowering, call a builder or choose a grammar by name.

## Delivery and acceptance

1. Pin the [recorder matrix](recorder-check.mjs) and [type assertions](identifier-contract.ts). Land the portable path migration with the generator and compatibility tests. Require no diff to grammar getter names, low-level builder signatures or stored records.
2. Correct exact role specialization for the [six observed refusals](README.md#six-recording-failures). Change the pinned refusals to successful recording plus positive and negative result assertions as each lands. Also prove numeric-kind queries, legacy plain callbacks and exact equality retain their behavior.
3. Ship the base rules, then each feature with a positive example, a near miss and a contract lacking the feature. Keep the same predicate function across implementations. Check that absence, negation, conjunction, disjunction and same-item scope agree in the recorder and evaluator.
4. Run parsed examples under both storages. Compare the guarded native matches and their order against independently labelled occurrences. Check routes with a real edit and equivalent manually navigated nodes. Check parsed and built low-level shapes for parity. Require no per-candidate portable object construction. The recorder checks in this probe do not establish native execution or performance.
