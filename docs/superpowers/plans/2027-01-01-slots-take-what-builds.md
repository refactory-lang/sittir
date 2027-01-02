# Slots take what builds

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. The session that runs this plan works inline: no subagents and no workflows. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A portable slot's type no longer names a kind that its builder can't place, so a call that compiles doesn't throw.

**Architecture:** C#'s statements are corrected in the grammar. In every grammar the operand of `++` and the left side of an assignment name one hidden rule, the set of what can be assigned to, and assignment becomes a form of `binary_expression`. A modifier can name the one path whose slot it stands in. Go's embedded field gets a path of its own.

**Tech Stack:** the grammar layers and `bindings.scm` of c#, go and typescript, the vocabulary (`packages/types/src/vocabulary`), the bindings generator (`packages/codegen/src/bindings`), the portable emitters (`packages/codegen/src/emitters/overlays/portable`), vitest.

**Spec:** [bindings](../specs/2026-09-13-bindings-and-vocabulary-design.md): Decided (2027-01-01), 3.3 (a modifier names its slot's path), 4.3 (`struct-embedding`), 4.5 (`V.Expression.Target`). [Shared grammar rules](../specs/2026-12-25-grammar-rules-design.md), section 1, for c#.

**Status:** not started. Reviewer: smtree-design. It answers [issue 1813](https://github.com/refactory-lang/sittir/issues/1813). Task 3 changes the emitter that also lists a map's refused words, so it starts after that change is on master. Task 2 is a pull request of its own across the six grammars.

## Global Constraints

- Tasks 1 and 2 change parsers. Task 2 changes all six, and code that compiles parses to the same tree as before, but for the names of the kinds it renames.
- A read of a path goes into that path's build: `reads-fit.portable.test-d.ts` and `map-fits.portable.test-d.ts` stay as they are and pass in every language.
- The rows of "the type names a path whose kind the slot's build has no route for" leave `packages/tools/portable-input-exceptions.json`: c# 157, java 26, go 10, typescript 1. No row is added to the file.
- A type never takes less than the compiler does. Where the two can't agree, it takes more.
- Nothing generated reads a table at run time.
- No validation count falls. A corpus entry that its own compiler refuses is replaced by a local entry.
- Every changed public type is a row of the pull request.

## Review Focus

- C#'s `((a))`, a parenthesized expression inside another: it must still parse once parentheses are no statement. Task 1.
- `R()++` in c#, where `R` returns a reference: it compiles in Roslyn and must build. Task 2.
- `(a, b) += t`, which no language takes, beside `(a, b) = t`, which c#, python and rust take: the first is refused by type, the second builds. Task 2.
- A number or a boolean as an operand in untyped code, `1++`: refused by the build too, not only by the type. Task 2.
- `constructor(readonly x)` next to `constructor(readonly x);`, the same parameter in a body and in an overload's signature: the first is taken, the second refused. Task 3.

---

### Task 1: C#'s expression statements

61 rows. C#'s standard names what can be a statement: an assignment, a call, `++` and `--`, `await`, and `new C()`. Roslyn refuses everything else (CS0201).

**Files:**
- Modify: `packages/csharp/grammar.smtree.ts` (`_expression_statement_expression`, `non_lvalue_expression`)
- Modify: `packages/tools/portable-input-exceptions.json`
- Test: the witnesses in the layer, `packages/csharp/tests/`

- [ ] **Step 1: Witnesses, red first,** under `accepts-invalid-syntax`, with the production `statement_expression`.

| refused as a statement | taken |
| --- | --- |
| `(a);` `(f());` `-a;` `!b;` `~a;` `&a;` `a!;` | `f();` `o?.F();` `a++;` `++a;` `await t;` `new C();` |
| | `a = 1;` `a += 1;` `(a, b) = (1, 2);` |

- [ ] **Step 2: The rule.** `_expression_statement_expression` keeps `assignment_expression`, `invocation_expression`, `await_expression`, `object_creation_expression` and the two `update` forms. `parenthesized_expression`, `postfix_unary_expression_non_null`, `prefix_unary_expression_operator` and `prefix_unary_expression_reference` leave it.

	`non_lvalue_expression` reaches these kinds through that rule, so it gets each of them by name. `x = ((a));`, `x = -a;` and `x = a!;` are its witnesses.
- [ ] **Step 3:** Regenerate. The 61 rows are gone from the census. Commit.

Tried in a throwaway clone: `'.': narrow.except(match('parenthesized_expression'))` takes the parentheses out of every statement slot. Not tried: the unary forms. Roslyn also refuses `for (i++; i < 3; (i))`, whose parts are statement expressions in the standard, while the grammar takes any expression there. Include it if the same rule can stand there without a new conflict; otherwise write what stopped it in the pull request.

### Task 2: What can be assigned to, and assignment as a binary expression

96 rows of c#, 26 of java. The user decided the shape on 2027-01-01 ([bindings spec, section 4.5](../specs/2026-09-13-bindings-and-vocabulary-design.md#45-slots-are-typed-by-kind-sets)).

**Files:**
- Modify: `packages/<lang>/grammar.smtree.ts` and `packages/<lang>/bindings.scm` for c#, go, java, python, rust and typescript
- Modify: `packages/types/src/vocabulary/expression.ts` (`Target`, `Binary.Assignment`, `ExpressionShortened`, the alias `Assignment`), `packages/types/src/vocabulary/pattern.ts` (`AnyWithTarget` in place of `AnyWithExpression`), `features/increment-decrement/expression.ts`, `features/go-expressions/expression.ts` (`targets`), and every file that names `expression.assignment` or `V.Pattern.AnyWithExpression`
- Modify: `packages/codegen/src/bindings` (a claim on a kind-set's rule)
- Test: `packages/<lang>/tests/targets.test.ts` and `targets.portable.test-d.ts` for the six languages

**Interfaces:**
- Produces: the hidden rule `_target_expression` in each grammar, claimed `(_target_expression) @expression.target`. `V.Expression.Target<G>` and `V.Pattern.AnyWithTarget<G>`, unions written with `gate.In<G, features.X, …>` for what a feature adds. The path `expression.binary.assignment` with `.compound.<operator>` beneath it, and its alias `expression.assignment`.

- [ ] **Step 1: Samples, failing first.** Per language, what its compiler takes must parse without an error and what it refuses must not. Each list goes through the compiler too.

| | parses | is refused |
|---|---|---|
| c# | `(a)++;` `*(int*)p = 5;` `a?.b = c;` `a?[0] = c;` `(var a, b) = t;` `f() = 1;` `checked(a)++;` `a!++;` `x = -a++;` `x = y = z;` `g(e => e.x += null);` `x = a ? b : c = d;` | `(a, b) += t;` `1++;` `++1;` `a + b = c;` `-a = 1;` `new A() = 1;` `typeof(A)++;` |
| rust | `*p -= 1;` `**a = b;` `*a.b() = c;` `(a, b) = t;` `[a, b] = t;` `U(a, b) = u;` `_ = f();` `self.x = y;` `g(\|x\| *x = 0);` `return a = b;` | `-a = 1;` `a + b = c;` `f() += 1;` `1 = a;` `(a, b) += t;` `&a = b;` `a as u8 = b;` |
| go | `*p--` `*p++` `(*p)--` `a, b.c, d[i] = 1, 2, 3` `for k, v = range m {}` `f().x = 1` `for iota := 0; ; iota++ {}` | `f()++` `a, g() = 1, 2` `-a += 1` `f(a = b)` |
| java | `--a.b;` `(a)++;` `a[i] += 1;` `@B(c = 1)` | `f()++;` `++1;` `a.f() += 1;` |
| typescript | `--a.b;` `(a)++;` `a!++;` `f().x++;` `await++;` `x = a++ + b;` | `f()++;` `++1;` |
| python | `a.b += 1` `a[0] += 1` `(a) += 1` `a, b = t` | `a, b += 1` `f() += 1` |

- [ ] **Step 2: The rule `_target_expression`,** a supertype, and the slots that name it: the operand of `++` and `--`, the left side of `+=`, and of `=` beside what the language takes apart.
	- **Typescript and python** have it already under other names: `_augmented_assignment_lhs` takes the new name and `++` uses it, and `augmented_assignment` takes it instead of `_left_hand_side`, which also holds `a, b`.
	- **Java** names it in both update forms and in `assignment_expression`.
	- **Go and rust** split `unary_expression` first, so that `*p` is a form of its own. In go that form keeps the rank of a unary expression as a target, or `*p++` is refused. Go's `targets` are a list of it in a plain assignment, a receive and a range clause: an edited copy of `expression_list`, so that it keeps that name.
	- **C#** splits `assignment_expression` into `=` and the compound operators. `this`, a name, a member, a subscript and a parenthesized one of these go into one hidden group that `lvalue_expression`, `_primary_expression` and the operand of postfix `++` all name. Without that group the table grows by half for the postfix form alone. `a?.b` and `a?[0]` stand beside the target under `=` and `+=`, not under `++`.
- [ ] **Step 3: C# and rust refuse an operator's result on the left.** Two parts belong together:
	- Each arm of `_target_expression` has the precedence -1, and in rust so has each form that `=` takes apart. In `*a = b` the parser then finishes `*a` before it looks at `=`. Without it rust reads `*(a = b)`.
	- Each assignment rule has a second arm that never completes, as go's and python's rules with `_refused` have: an expression closed by its operator, then `=` or the compound operator, then `_refused`. In c# that is a binary, prefix, cast, `await`, `is`, `as`, range, `switch` and `with` expression, in rust a unary expression but `*p`, a binary, cast, reference and range expression. Nothing that can end in an assignment stands there: no lambda, closure, conditional, `return`, or assignment. Without this arm every operand can hold an assignment, and c#'s table doubles.
	- C#'s `spread_element` gets the dynamic precedence 1. Otherwise `[.. a]` reads as a range.
- [ ] **Step 4: Assignment is a form of `binary_expression`.** The rule is a supertype of its forms, assignment and compound assignment among them. In go and python the expression rule names the other forms, and the statement rule names the two.
- [ ] **Step 5: The vocabulary and the claims.** `expression.assignment` and all beneath it move to `expression.binary.assignment`; the alias and `ExpressionShortened` keep the short names. A claim on a hidden rule whose path is a kind-set makes no kind. It checks that the rule has the kind-set's name and that the claims of its members are the vocabulary's set for the language, in both directions.
- [ ] **Step 6: Types.** For java:

```ts
type Increment = V.PathInput<JavaMap, 'expression.update.increment'>;
export const name: Increment = { $path: 'expression.update.increment', argument: 'i' };
export const member: Increment = { $path: 'expression.update.increment', argument: { $path: 'expression.member', object: 'a', property: 'b' } };
// @ts-expect-error a sum can't be assigned to
export const sum: Increment = { $path: 'expression.update.increment', argument: { $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' } };
```

	The other languages have the same three and their own: c# takes `expression.call` and refuses a tuple for `+=`; typescript takes `expression.cast.non_null` and refuses `expression.call`; go refuses `expression.cast.assertion`; rust takes `expression.collection.tuple` for `=` and refuses it for `+=`; python takes a pattern for `=` and refuses it for `+=`. In each, `is.expression.binary` and `is.expression.assignment` hold for a read `a = b`, and `1++` is refused by the build.
- [ ] **Step 7:** Regenerate the six languages. The census shows the 122 rows gone and no new one. Compare trees with the parser before, on real code, as below. Full gate once, for the whole change.

**The prototype:** [assignment targets](../probes/2027-01-01-assignment-targets/README.md), a patch per language with the grammar layer and `bindings.scm`, and the scripts that check them. Start from it.

| step | state |
|---|---|
| 1, the samples | `tools/samples.py targets`, all as wanted. They still have to go through each compiler. |
| 2 and 3, the grammar | written for all six. `gen --all` runs through without the native build, and packages and layers type-check. Trees as today's in 5,000 files but for two of go's, both right now. |
| 4, a form of `binary_expression` | not written. Tried on `grammar.json`: it generates for all but c#, where it wasn't tried. Trees not compared. |
| 5 and 6, the vocabulary and the types | not written |
| 7 | not run: native build, validators, unit tests, census |

| | states | | states |
|---|---|---|---|
| c# | 9,455 → 11,487 | java | 1,218 → 1,278 |
| rust | 5,139 → 5,649 | typescript | 9,262 → 9,273 |
| go | 2,064 → 2,108 | python | 2,395 → 2,400 |

- C#'s compiled parser grows from 8.0 to 9.3 MB. Without the precedence of Step 3 it has 10,683 states and still takes `-a = 1`.
- **Parse the samples, too, not only real code.** Go's first layer refused `*p++`, and 800 files of the standard library didn't show it.
- If go and python take assignment wherever an expression stands, go needs 14 conflicts and python 21, and python's table grows to 6,803 states. So they don't.
- Rust's `S { a, .. } = s;` is valid and doesn't parse today either. Put it right here if it is small, otherwise it is an issue.

### Task 3: A modifier that stands in one path's slot

1 row of typescript, and code that only tsc refuses: `function f(private a) {}`.

**Files:**
- Modify: `packages/types/src/vocabulary/utils.ts` (`Modifier`, `WithoutModifiers`), `packages/types/src/vocabulary/index.ts`, `packages/types/src/vocabulary/features/typescript-declarations/declaration.ts`
- Modify: `packages/codegen/src/bindings/pinned-vocabulary.ts`, `packages/codegen/src/bindings/path-facts.ts`, `packages/codegen/src/emitters/overlays/portable/exact.ts`, `packages/codegen/src/emitters/overlays/portable/grammar-map.ts`
- Test: `packages/codegen/src/bindings/__tests__/vocabulary.test.ts`, `packages/typescript/tests/parameter-levels.portable.test-d.ts`

**Interfaces:**
- Produces: `Modifier<Values = true, Holder extends string = string>`, and in `@semmetree/types/vocabulary`:

```ts
export type WithoutModifiers<T, F extends string> = T extends { readonly $modifiers?: readonly (infer N)[] }
	? { readonly [K in keyof T]: K extends '$modifiers' ? readonly Exclude<N, F>[] : T[K] }
	: T;
```

- [x] **Step 1: The types, failing tests first.** `In<P>` is the element list of `parameters` at the path `P`.

```ts
export const optional: In<'declaration.function'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['optional'] }];
export const field: In<'declaration.member.constructor'> = [{ $path: 'declaration.parameter.private', name: 'a', $modifiers: ['readonly'] }];
// @ts-expect-error a level declares a field
export const level: In<'declaration.function'> = [{ $path: 'declaration.parameter.private', name: 'a' }];
// @ts-expect-error so does readonly
export const readonly: In<'declaration.function'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['readonly'] }];
// @ts-expect-error a constructor's signature has no body
export const signature: In<'declaration.member.constructor.signature'> = [{ $path: 'declaration.parameter.private', name: 'a' }];
```

	The same refusals for a method, a setter, a lambda, a function expression and a function type.
- [x] **Step 2:** The five modifiers of `Declaration.Parameter` in `typescript-declarations` name `'declaration.member.constructor'` as their holder. The generator reads the second argument and, in every other slot that takes the parameter, leaves out the level paths and writes `V.WithoutModifiers<…, 'override' | 'readonly'>`. A constructor with a level of its own (`declaration.member.constructor.private`) is the same holder.
- [x] **Step 3:** Regenerate typescript. No other language's map changes. Commit.

Tried in a throwaway clone: the five cases but the signature, with the map of `declaration.function` changed by hand; all type tests passed. Not tried: the generator's part. A claim placed in the constructor was tried and is refused (`portable-claim-unread`).

### Task 4: Go's embedded field

10 rows.

**Files:**
- Create: `packages/types/src/vocabulary/features/structs/struct-embedding/index.ts`, `…/declaration.ts`
- Modify: `packages/types/src/vocabulary/compositions.ts` (`GoFeatures`), `packages/go/bindings.scm`, `packages/go/grammar.smtree.ts` (`field_declaration_embedded`)
- Test: `packages/go/tests/embedded-field.portable.test-d.ts`, `packages/go/tests/embedded-field-portable.test.ts`

- [ ] **Step 1: Failing tests.** ``struct { Base; *pkg.Other `json:"x"`; List[int]; n int }`` reads as three `declaration.member.field.embedded` and one `declaration.member.field`, and each builds back to its text. By type, a field without `names` is refused, and so is an embedded field with them.
- [ ] **Step 2: The path and the claims.**

```ts
export interface Embedded<G extends GrammarMap, K extends Under<'declaration.member.field.embedded'> = 'declaration.member.field.embedded'>
	extends SubKindOf<V.Declaration.Member.Field<G, K>, 'names'> {
	readonly $path: K;
	readonly names?: never;
}
```

```scheme
(field_declaration_named) @declaration.member.field
(field_declaration_named type: (_) @type)
(field_declaration_embedded) @declaration.member.field.embedded
(field_declaration_embedded type: (_) @type)
```

- [ ] **Step 3: The type an embedded field takes.** gofmt refuses `chan int`, `[]int`, a map, `func()`, `struct{}`, `interface{}`, `(E)`, `*(E)` and `**E`. Each is a witness that the grammar refuses it; where one parses today, the layer narrows it under `accepts-invalid-syntax`.
- [ ] **Step 4:** Regenerate go. The 10 rows are gone. Commit.

The claims for a field's access level test its name, so they move to `field_declaration_named`. An embedded field gets no level path: go takes its level from the type's name, which can lie behind a pointer, a package and type arguments.

Tried in a throwaway clone: Step 2, which the generator accepts. Not tried: Step 3.

## What this leaves out

- What stands in parentheses: `(a + b)++` still passes by type.
