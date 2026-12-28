# One portable query predicate across grammars

**Audit and proposed read rules · 28 December 2026.** The first blocker is the transition from a portable kind to its slots. A predicate that spells `callee` should work even where the ordinary accessor is `function`. After that, a second question remains. Does “called f” include a qualified name or a member? Give that question a handwritten portable predicate. Keep the exact callee read intact.

## Coverage

I checked the package inventory on [master](https://github.com/refactory-lang/sittir/tree/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages). Go, Java, Python, Rust and TypeScript have authored `bindings.scm`. The C#, regex and SCM packages there do not. C# below comes from [the separate bindings revision](https://github.com/refactory-lang/sittir/tree/897176e6316b254430e4028357494e7a1d649023/packages/csharp). The other five binding files were identical at the two revisions. Only the C# column uses preview outputs.

[The census](audit.mjs) checks every generated `queryPaths` case against the keys of its grammar's portable read table. It found **793 distinct paths across the five bound grammars, 103 shared**. Adding C# yields **1,114 distinct paths, 102 shared**. The difference in the intersection is `literal.number.integer.octal`. Neither total measures whether a nested predicate works.

| Grammar | Generated paths | With a read guard | Empty candidate lists |
| --- | ---: | ---: | ---: |
| Python | 264 | 106 | 7 |
| TypeScript | 377 | 173 | 0 |
| Go | 217 | 87 | 0 |
| Java | 252 | 107 | 0 |
| Rust | 416 | 203 | 0 |
| C# preview | 645 | 436 | 0 |

Each cell below counts candidate kind IDs for a representative portable path. `g` means a guard must also pass, 0 means the path exists with no candidates, and — means no generated path. A candidate count gives neither a hit count nor a completeness guarantee.

| Portable path | Python | TS | Go | Java | Rust | C# preview |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `identifier` | 7 | 11g | 3 | 5 | 10 | 7 |
| `identifier.qualified` | 6 | 6g | 1 | 2 | 3 | 2 |
| `expression.member` | 1 | 1 | 1 | 5 | 1 | 2g |
| `expression.call` | 1 | 5 | 2 | 6 | 2 | 5 |
| `expression.call.member` | 1g | 1g | 1g | 2g | 1g | 1g |
| `expression.call.qualified` | — | — | — | — | 1g | — |
| `declaration.function` | 3g | 3 | 1 | — | 2 | 1g |
| `declaration.member.method` | 1g | 3 | 2 | 2 | 2 | 1g |
| `declaration.parameter` | 14 | 5 | 3 | 3 | 7g | 3 |
| `declaration.member.method.static` | 0 | 2g | — | 1g | 2g | 1g |
| `statement.import` | 3 | 1 | 1 | 2 | 1 | 1 |
| `declaration.import.specifier` | 1 | 1 | — | — | 1 | 1 |
| `type.expression.instantiation` | 1 | 1 | 1 | 1 | 2 | 2 |
| `type.primitive.boolean` | 2g | 1 | 1 | 1 | 1 | 1 |

The census also flags IDs present in a read table but omitted by a generated selector. Review these as possible refinements. TypeScript has partial differences for access-qualified parameters and primitive types, Java for integral types. Python’s seven empty paths cover accessors, class methods and static methods including private forms. For example, [decorator claims](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/bindings.scm#L32-L35) and read-table fact 380 in container 339 exist, but [the generated selector](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/src/portable/query.ts#L389-L400) gives static and class methods no candidates. A rule applied after that filter cannot recover them. Use the enclosing occurrence to test the declared fact before discarding candidates. Do not infer static from a missing parameter.

## What can run today

The ordinary query engine accepts portable kinds. See the [query spec](../../specs/2026-12-25-queries-design.md#5-portable-paths) and [portable API](../../specs/2026-12-25-portable-api-design.md#1-the-engine). [ofTypeSteps](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/common/src/query.ts#L389-L397) selects candidate IDs and may invoke a JS guard. [View.ofType](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/query.ts#L253-L280) retains the narrowed grammar node type. [The recorder](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/common/src/query.ts#L959-L968) then consults the grammar’s slot table. A shared kind selector alone does not establish a portable predicate surface. The portable API’s eager structures remain a useful reference for comparisons. A live query should not project the entire file.

| Portable request | Binding evidence | Native slot evidence | Where to fix |
| --- | --- | --- | --- |
| Call’s callee | [Rust](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/rust/bindings.scm#L483-L490) and [C#](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/bindings.scm#L858-L866) capture direct and generic callees | [function on 276](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/rust/src/utils.ts#L417-L420), [function on 427](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/src/utils.ts#L594-L597) | Follow the selected capture, preserving type arguments separately |
| Generic type arguments | [Python](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/bindings.scm#L333-L336) captures inside a container | [typeParameter on 231](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/src/utils.ts#L410-L413) | Generate the exact portable slot projection and its item boundaries |
| Import source | [TypeScript](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/bindings.scm#L279-L284) captures a string or the source inside a clause | [moduleSpecifier on 200](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/src/utils.ts#L125-L130) | Select the matching branch and read its module |

These are **binding and query compiler responsibilities**. A handwritten portable rule should never mention these native slot names, wrapper depths or IDs.

## Witnesses and decisions

The rows are acceptance cases for shared predicates. Source inspection establishes the mappings and candidate sets. The language snippets have not been run through six live engines.

### Names, members and calls

The [identifier vocabulary](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/identifier.ts) already makes dotted, nested, scoped and path synonyms of qualified. [Expression](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/expression.ts) gives a member an object and a property. A property may be numeric. An identifier's scalar value and a qualified identifier's name are distinct inputs. A qualifier is optional. Asking for the final name must not change whole-text equality or imply that a qualifier exists.

| Language | Written example | Expected read |
| --- | --- | --- |
| [Python](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/bindings.scm#L187-L189) | `o.f(x)`, `from m import f as g` | [Member property f, imported name f and local name g](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/tests/portable-compiler-names.test.ts#L103-L111). A single imported segment may be qualified with no qualifier. |
| [TypeScript](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/bindings.scm#L361-L369) | `o.f(x)`, `o["f"](x)` | A named property can match. A computed key is a different expression. [Nested names](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/bindings.scm#L585-L593) already use qualified semantics. |
| [Go](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/go/bindings.scm#L197-L207) | `pkg.F(x)`, `var x pkg.T` | Member property F versus [qualified type name T](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/go/bindings.scm#L368-L371). A selector alone says nothing about package resolution. |
| [Java](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/java/bindings.scm#L307-L316) | `o.<T>f(x)` | The member holds the property. The call owns the type arguments. Keep constructor invocations distinct. |
| [Rust](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/rust/tests/call-type-arguments.test.ts#L18-L29) | `f::<T>()`, `o.f::<T>()`, `a::f::<T>()` | Same terminal f, three callee structures. A free-standing instantiation is not a call. |
| [C# preview](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/bindings.scm#L858-L870) | `F<T>()`, `o.F<T>()`, `o?.F()` | A direct generic name has a callee capture. If the property is an instantiation, the generic feature may expose its identifier. Retain optional access. |

Count written arguments only for an available argument list. A spread is one written item. Keep absent and empty apart. The [macro feature](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/syntactic-metaprogramming/expression.ts) supplies a token group, so never count its tokens as ordinary arguments. The outer call in `getFn()()` has no simple callee name. Python’s `A[int](3)` has a [subscript callee](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/tests/portable-compiler-names.test.ts#L75). Inferring a generic call from punctuation would change the query.

### Declarations, parameters and modifiers

[Function and Parameter](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/declaration.ts) allow parameter alternatives including patterns, strings and unknown names. [Methods](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/methods/declaration.ts) can name an expression. Select functions and methods explicitly when both are wanted. Preserve occurrence identity when a claim overlaps. Do not silently include signatures, constructors or computed names in a convenience predicate for named definitions.

| Binding | Positive case | Boundary |
| --- | --- | --- |
| [Python](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/bindings.scm#L25-L48) | `def f(x, /, *, y): pass` | Only the bare name in parameter position supplies itself. Separators do not bind names. Use decorator facts for static and class methods. |
| [TypeScript](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/bindings.scm#L166-L176) | `function f(x: T) {}` | A destructuring pattern can occupy the name slot. Do not recursively match its property labels as parameter names. An enclosing export requires its own claim. |
| [Go](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/go/bindings.scm#L14-L34) | `func f(x, y T) {}` | One declaration holds [two names](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/go-declarations/declaration.ts). `func f(T) {}` has an unnamed parameter. Check a name and type on the same declaration. Keep receiver separate. |
| [Java](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/java/bindings.scm#L179-L191) | `class C { static void f(int x) {} }` | The method arm is essential. A free function selector has no path here. A receiver or variadic parameter is a separate role. |
| [Rust](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/rust/bindings.scm#L303-L315) | `fn f(x: T) {}` | A pattern, attributed parameter and explicit self require their declared roles. A receiverless associated function is distinct from a free function. |
| [C# preview](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/bindings.scm#L686-L696) | `static void F(this C c, ref int x) {}` | Preserve extension, passing mode and written order. [Method bodies and signatures](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/bindings.scm#L177-L195) differ. |

Use [async](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/async-await/declaration.ts) as a modifier where available. Use [static method](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/methods/static-methods/declaration.ts) as a path refinement. Neither means effective accessibility. Keep the exact access path and its nesting. A binding using an ASCII test for a public name should be tested against `Écho` at the binding level. A portable rule must not inspect the capitalization of source text.

### Imports and types

The [base import](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/modules/statement.ts) promises a path. It does not promise one module string. Keep the source, imported item, written alias and local binding distinct.

| Binding | Witness | What the predicate must preserve |
| --- | --- | --- |
| [Python](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/bindings.scm#L103-L107) | `from ..m import X as Y` | Relative depth, module, original name and alias. A simple import can list several namespaces. |
| [TypeScript](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/bindings.scm#L279-L284) | `import "m"`, `import {X as Y} from "m"` | Both have a source. Only the latter has the named item. |
| [Go](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/go/bindings.scm#L101-L103) | `import (a "x"; b "y")` | Match alias and module on one spec. Never combine a with y. |
| [Java](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/java/bindings.scm#L243-L246) | `import static p.C.f;` | Argument path and static flag. The argument is not a module literal. |
| [Rust](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/rust/bindings.scm#L413-L419) | `use p::{X as Y, Z};` | Retain the shared prefix and separate leaves. A wildcard is distinct from an alias. |
| [C# preview](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/bindings.scm#L775-L783) | `using A = X.Y;`, `using static System.Math;` | Alias path and wildcard path have different roles. A resource `using` is outside this family. |

For [generic instantiation](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/type-annotations/type.ts), test `Box<T>` and `Box[T]` in type positions. Ask for Box and one written entry. Contrast two entries, the Java diamond, C# open positions in `typeof(D<,>)`, and Rust lifetime or const arguments. Count positions and test type-valued items separately. A [nullable refinement](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/type-annotations/nullable-types/type.ts) can replace the meaning of `type` and remove `typeArguments`. Never report that slot as an empty list by default. A useful control is `type.primitive.boolean`, already shared across all six. A bare value called `bool` in an expression cannot establish a type claim.

## Proposed shipped read lowerings

**A read lowering is a handwritten function from a portable predicate to another portable predicate.** Author it against the [feature contract](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/map.ts) and register it with the vocabulary feature that supplies its facts. Keep the grammar, builder, renderer and live node handle out of its inputs. The initial set depends only on base vocabulary. A feature adds cases through its declared contract. A rule used by just one grammar still needs a structural feature or belongs in bindings.

1. Record the predicate once against canonical portable roles with its required features. An ordinary grammar query keeps its existing accessor names. Preserve its concrete node results.
2. Expand selected read rules before resolving grammar slots. Express each alternative with a path guard and its own slot tests. Retain the difference between an exact path and a family. Check the emitted plan against the feature contract, reject cycles and conflicting definitions, and share repeated subexpressions. Preserve OR grouping under negation and same-item scope under quantifiers.
3. Specialize the resulting portable plan using generated binding facts for each grammar. A missing optional arm contributes no positive match. Reject an unknown role or unsatisfied required feature at the contract boundary. A known absent slot fails a positive test, unlike an available empty list with count zero. A necessary enclosing fact that cannot yet be evaluated is unsupported. Do not turn that into a false answer.
4. Evaluate over the original occurrences. A predicate retains the input occurrence and its edit location. A projection can expose an actual destination only if there is a source occurrence. Compare derived scalars as values without inventing a node. Preserve the caller's existing navigation, ordering and window semantics.

### Initial shipment

| Proposed read | Expansion | Guardrail |
| --- | --- | --- |
| Terminal identifier equals f | A simple identifier's value, the terminal identifier in a qualified name's `name`, or the identifier in a member's `property` | Only on an identifier-bearing arm. Keep the full callee, receiver, qualifier and exact text unchanged. |
| Ordinary call named f | Test the terminal identifier on the call's callee. Include ordinary member calls and qualified names in base callee position. | Do not use the broad call family alone. Constructor, macro, template, nested call or computed access needs its own contract. |
| Parameter named x | Inside a parameter list, accept the bare identifier or an identifier-valued parameter name | Keep a paired type test inside the same `some`. Never add a global self-as-name slot. |

These are opt-in questions. Existing `eq`, `ofType`, `count` and raw getters keep their current meanings. A qualified name with no qualifier can answer the terminal question. A query for qualification itself must still prove the qualifier exists.

### Feature contributions and holds

| Owner | Add when its portable facts exist | Keep separate |
| --- | --- | --- |
| Qualified calls, proposed | Opt in the exact `expression.call.qualified` refinement once it is owned by a structural feature. The terminal read already handles `identifier.qualified`. | [The refinement today](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/rust-expressions/expression.ts#L16-L20) lives under a language feature. Keep its name out of the base rule. |
| Methods | A callable-definition predicate can union explicitly supported functions and methods, deduplicating by occurrence. Static and class predicates use the declared paths. | Resolving a decorator or classifying enclosing context stays with the binding and evaluator. |
| [Generic signatures](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/parametric-polymorphism/generic-signatures/expression.ts) and type annotations | Extend terminal reads through a proven instantiation in member position. Add generic type name plus written argument count on the ordinary instantiation arm. | Preserve specialized nullable meanings, type arguments, holes and non-type entries. |
| Grouped parameter declarations, proposed | Add `names.some(...)` inside the same parameter when that capability is declared. | Move the portable fact out of a language-specific feature before shipping. Logical arity and pattern bindings need distinct decisions. |
| Modules and import subfeatures | Follow the exact [from-import](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/features/modules/from-imports/statement.ts) module, named source or namespace specifier. Offer a same-specifier alias test only when the feature declares that role. | Defer a unified import-source read until it specifies cardinality, relative paths, wildcards and normalization. |
| Async, visibility, static methods | Use direct feature facts. No extra rule is needed for an exact modifier or existing refinement. | Never approximate access domains or conflate a modifier with a method path. |

Builder lowerings remain independent. No registry sharing, automatic reversal, synthesized defaults, emitted syntax or change to round trips follows from a read rule. Resolution of which symbol an expression denotes remains a separate semantic query.

### Vocabulary work in order

1. **Keep** `identifier` and `identifier.qualified`. Synonyms already canonicalize. Avoid making `name` mandatory on all identifiers or treating expression members as qualified identifiers. First prove the terminal read without touching serialized shapes.
2. **Narrow** the parameter name role, currently `unknown`. Separate bare names, grouped names, destructuring and unnamed entries. Decide if a distinct binding-count read is wanted.
3. **Specify** import role and cardinality before unifying sources. Keep explicit aliases distinct from inferred names. Verify a separate feature for shared capabilities before adding any general rule.

## Reproduction and limits

Run the files in this directory with Node 24. Pass the two checkout roots as arguments. The second is optional and supplies only the C# preview. Use the pinned revisions above to reproduce the counts.

```sh
node audit.mjs /path/to/master /path/to/csharp-preview
node read-rules.mjs
```

The census reads checked-in generated source and JSON. The [executable sketches](read-rules.mjs) test 29 synthetic cases against portable predicate trees without importing a grammar. They use explicit tags so an untyped string cannot masquerade as an identifier. A real recorder can also admit compact text where the slot proves its identifier role. The sketch implements only the illustrated arms. It does not parse source, run native queries or propose public method names.

Before release, run the same typed predicate unchanged against each supporting grammar, in both storages. Compare the recorded portable plan, guarded native result and independently labelled expected occurrences. Check direct, negative, same-item, missing-feature, overlapping-claim, empty-slot and enclosing-context cases. Preserve source routes and compare typed narrowing. Reject a fallback that materializes every candidate or silently invokes a builder.
