# One portable query predicate across grammars

**Audit and proposed design · 28 December 2026.** Make `identifier` the portable family and `identifier.simple` and `identifier.qualified` its concrete name-bearing children. Keep the low-level API intact. The [second part](read-lowerings.md) specifies the path migration, compiler changes, predicate compilation and feature contributions. The [shared-interface review](role-review.md) classifies all 74 repeated slot spellings and [tests native execution](role-review.md#what-actually-ran-natively). [Current query examples](read-rules.mjs) and [measured refusals](#what-the-recorder-accepts) show where the compiler needs help.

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
| `identifier.simple` | — | — | — | — | — | — |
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

## What the recorder accepts

[One predicate, five grammars](methods.mjs) runs the same callback on the same portable method selector in Python, TypeScript, Go, Java and Rust. Every input includes both `run` and `skip`. Both storage modes returned exactly the source of the `run` method. The following excerpt uses the engines and parsed roots created in that file and [the shared predicate](read-rules.mjs).

```js
const isRun = named('run');
const pyHits = pyRoot.$query().$descendants.ofType(py.kinds.portable.declaration.member.method).where(isRun);
const tsHits = tsRoot.$query().$descendants.ofType(ts.kinds.portable.declaration.member.method).where(isRun);
```

[The other native examples](read-rules.mjs) check five Python queries and four TypeScript queries. They compare the ordered rendered matches with the expected source. Python's parameter test accepts `def yes(x: T)` and rejects `def no(x: U, y: T)`. In TypeScript, the same name predicate works on an import specifier and a type alias. See [handwritten declaration interfaces](read-lowerings.md#handwritten-declaration-interfaces) for the proposed sharing of vocabulary slots.

### Deliberate compatibility probes

[The recorder check](recorder-check.mjs) ran three slot comparisons against the generated selectors and slot tables from each grammar using the [common recorder](https://github.com/refactory-lang/sittir/blob/31a47689ac3e9adf31b4f61f9e4a5b431945fa56/packages/common/src/query.ts#L389-L415). **12 of 18 combinations recorded a plan.** Each number below is the first kind ID that refused that predicate. These are measured recording outcomes on an empty walk. Successful recording establishes neither native execution nor equivalent results.

| Portable selection and predicate | Python | TS | Go | Java | Rust | C# preview |
| --- | --- | --- | --- | --- | --- | --- |
| `identifier.qualified` · `named('f')` | Yes | 348 | Yes | Yes | Yes | Yes |
| `expression.member` · `m => m.property.eq('f')` | Yes | Yes | Yes | 313 | Yes | 577 |
| `expression.call` · `c => c.callee.eq('f')` | Yes | 199 | Yes | Yes | 276 | 312 |

### Six recording failures

The fix for each is to honor the portable claim at the selected occurrence. No grammar getter needs to be renamed. A path with a missing role and a binding with an unimplemented read need different outcomes.

| Selection | First refusal | Concrete fix |
| --- | --- | --- |
| [TS qualified](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/bindings.scm#L540-L541) | `TypeQueryMemberExpression` 348 | Under the dot claim, project `object` to `qualifier` and `property` to `name`. Keep the guard. |
| [Java member](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/java/bindings.scm#L322-L328) | `QualifiedSuperConstructor` 313 | Read the declared constructor token as `property`. Handle the `super` and `this` field captures for 320 and 321 too. Keep those token reads separate from ordinary method names. |
| [C# member](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/bindings.scm#L867-L870) | `ConditionalAccessExpressionMember` 577 | Follow the nested member binding to its name for `property`. Preserve the optional chain and object. |
| [TS call](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/bindings.scm#L462) | `Import` 199 | The import refinement has no ordinary callee. A positive callee test fails on that arm. Other arms remain searchable. |
| [Rust call](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/rust/bindings.scm#L483-L489) | `CallExpression` 276 | Bind `function` to `callee` or take the inner function for the winning generic branch. Keep the separate type arguments. |
| [C# call](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/bindings.scm#L290-L292) | `ConstructorInitializer` 312 | The initializer captures `operator` as callee. [Invocation 427](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/bindings.scm#L858-L862) captures `function`. Inferred construction 455 has no written callee. Exclude constructors from ordinary named calls. |

### Where the path is lost

The ordinary query engine accepts portable kinds. See the [query spec](../../specs/2026-12-25-queries-design.md#5-portable-paths) and [portable API](../../specs/2026-12-25-portable-api-design.md#1-the-engine). [ofTypeSteps](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/common/src/query.ts#L389-L397) selects candidate IDs and may invoke a JS guard. [View.ofType](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/query.ts#L253-L280) retains the narrowed grammar node type. [The recorder](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/common/src/query.ts#L959-L968) then consults the grammar’s slot table. A shared kind selector alone does not establish a portable predicate surface. The portable API’s eager structures remain a useful reference for comparisons. A live query can work directly on the matched occurrences.

| Portable request | Binding evidence | Native slot evidence | Where to fix |
| --- | --- | --- | --- |
| Call’s callee | [Rust](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/rust/bindings.scm#L483-L490) and [C#](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/bindings.scm#L858-L866) capture direct and generic callees | [function on 276](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/rust/src/utils.ts#L417-L420), [function on 427](https://github.com/refactory-lang/sittir/blob/897176e6316b254430e4028357494e7a1d649023/packages/csharp/src/utils.ts#L594-L597) | Follow the selected capture, preserving type arguments separately |
| Generic type arguments | [Python](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/bindings.scm#L333-L336) captures inside a container | [typeParameter on 231](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/python/src/utils.ts#L410-L413) | Generate the exact portable slot projection and its item boundaries |
| Import source | [TypeScript](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/bindings.scm#L279-L284) captures a string or the source inside a clause | [moduleSpecifier on 200](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/typescript/src/utils.ts#L125-L130) | Select the matching branch and read its module |

These are **binding and query compiler responsibilities**. A handwritten portable rule should never mention these native slot names, wrapper depths or IDs.

## Witnesses and decisions

The rows are design witnesses based on the bindings. Only the cases in the two native scripts were executed against parsed source.

### Names, members and calls

The [identifier vocabulary](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/identifier.ts) already makes dotted, nested, scoped and path synonyms of qualified. [Expression](https://github.com/refactory-lang/sittir/blob/0ffdba7030c0a9e023c5c0dbcd306fbc78e2d686/packages/types/src/vocabulary/expression.ts) gives a member an object and a property. A property may be numeric. An identifier's scalar value and a qualified identifier's name are distinct inputs. A qualifier is optional. Keep identifier text comparisons exact and qualifier presence independent. The proposal broadens only portable call `callee.eq(text)` with a terminal-name alternative.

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

## Proposed predicate wiring

[Read the design](read-lowerings.md) for the identifier migration and exact binding fixes. The [role review](role-review.md#remaining-read-rules) puts universal rules in the portable predicate builder. It eliminates separate query helpers. Retain portable selector guards and compile them with the recorded condition. Preserve low-level grammar selection and builder behavior.

The [native probe](pushdown.mjs) explicitly expands today's Python call predicate. The engine delivered four of nine calls to JavaScript, all matches. A guarded member selector still delivered nine candidates before filtering. A test-only guarded Rust plan distinguished generic calls from a call returning another function. See the [measurements and limits](role-review.md#what-actually-ran-natively). The proposed automatic expansion changes portable callee equality and its negation. Numeric grammar selectors keep exact equality.

## Reproduction and limits

From this directory, use a built workspace with the native engines and Node 26. The type check below uses TypeScript 6.0.3 on PATH. Supply checkout roots for the static census. The optional C# argument to the recorder check points to a separate built preview checkout.

```sh
node read-rules.mjs
node methods.mjs
node pushdown.mjs
tsc --ignoreConfig --noEmit --allowImportingTsExtensions --allowJs --checkJs --strict --exactOptionalPropertyTypes --target esnext --module nodenext --skipLibCheck --types node read-rules.mjs methods.mjs identifier-contract.ts pushdown.mjs
node audit.mjs /path/to/master /path/to/csharp-preview
node roles.mjs /path/to/master /path/to/csharp-preview --check --json > roles.json
node recorder-check.mjs /path/to/csharp-preview
```

Verified with [the draft's CI build](https://github.com/refactory-lang/sittir/actions/runs/52411739380) and Node 26.15.1. The original two native scripts passed **28 source assertions** across `arena` and `object`. Each mode ran five method selections, five other Python queries and four TypeScript queries. The [recorder check](recorder-check.mjs) separately passed 35 Python fixture cases and reproduced all 18 matrix outcomes, including the six expected refusals.

The role inventory uses the built vocabulary declarations and the workspace TypeScript 6 alias. The [extended inventory](role-review.md#shared-interface-inventory) and recorder were also checked with the newer C# preview linked there. C# coverage is static and recorder-only. The broader witness tables contain acceptance cases for future work. The [identifier type probe](identifier-contract.ts) checks the proposed hierarchy in isolation. No production interface, benchmark or edit-route result is implied by these checks.
