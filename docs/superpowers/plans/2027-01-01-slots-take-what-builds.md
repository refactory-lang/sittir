# Slots take what builds

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. The session that runs this plan works inline: no subagents and no workflows. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A portable slot's type no longer names a kind that its builder can't place, so a call that compiles doesn't throw.

**Architecture:** C#'s statements are corrected in the grammar. The operand of `++` and the left side of an assignment get a smaller set in the vocabulary, and the generator keeps of a slot only what both the grammar and that set hold. A modifier can name the one path whose slot it stands in. Go's embedded field gets a path of its own.

**Tech Stack:** the grammar layers and `bindings.scm` of c#, go and typescript, the vocabulary (`packages/types/src/vocabulary`), the bindings generator (`packages/codegen/src/bindings`), the portable emitters (`packages/codegen/src/emitters/overlays/portable`), vitest.

**Spec:** [bindings](../specs/2026-09-13-bindings-and-vocabulary-design.md): Decided (2027-01-01), 3.3 (a modifier names its slot's path), 4.3 (`struct-embedding`), 4.5 (`V.Expression.Target`). [Shared grammar rules](../specs/2026-12-25-grammar-rules-design.md), section 1, for c#.

**Status:** not started. Reviewer: smtree-design. It answers [issue 1813](https://github.com/refactory-lang/sittir/issues/1813). Tasks 2 and 3 change the emitter that also lists a map's refused words, so they start after that change is on master.

## Global Constraints

- Only Task 1 changes a parser. `f()++` keeps parsing in every language.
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

### Task 2: What can be assigned to

**Status:** on hold, don't start. The user decided on 2027-01-01 that a hidden kind in each grammar states the set, not the types alone ([bindings spec](../specs/2026-09-13-bindings-and-vocabulary-design.md), Decided). smtree-design rewrites this task.

96 rows of c#, 26 of java.

**Files:**
- Modify: `packages/types/src/vocabulary/expression.ts` (`Target`, `Assignment`, `Compound`), `packages/types/src/vocabulary/pattern.ts` (`AnyWithTarget` in place of `AnyWithExpression`), `features/increment-decrement/expression.ts`, `features/go-expressions/expression.ts` (`targets`), and every other slot typed `V.Pattern.AnyWithExpression`
- Modify: `packages/codegen/src/bindings/pinned-vocabulary.ts`, `packages/codegen/src/bindings/vocabulary.ts` (`VocabularySlot`), `packages/codegen/src/emitters/overlays/portable/exact.ts`, `packages/codegen/src/emitters/overlays/portable/build.ts`
- Test: `packages/codegen/src/bindings/__tests__/vocabulary.test.ts`, `packages/codegen/src/emitters/overlays/portable/__tests__/exact.test.ts`, `packages/<lang>/tests/targets.portable.test-d.ts` for the six languages

**Interfaces:**
- Produces: `V.Expression.Target<G>` and `V.Pattern.AnyWithTarget<G>`, unions written with `gate.In<G, features.X, …>` for what a feature adds (the spec's table). `VocabularySlot.target?: readonly string[]`, the paths of the set for a slot whose declared type names one of the two, for a given composition. It stands beside `admitsNull` and is read the same way, from the fourth argument of `Slot`.

- [ ] **Step 1: The types, failing tests first.** For java:

```ts
type Increment = V.PathInput<JavaMap, 'expression.update.increment'>;
export const name: Increment = { $path: 'expression.update.increment', argument: 'i' };
export const member: Increment = { $path: 'expression.update.increment', argument: { $path: 'expression.member', object: 'a', property: 'b' } };
// @ts-expect-error a sum can't be assigned to
export const sum: Increment = { $path: 'expression.update.increment', argument: { $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' } };
// @ts-expect-error nor by its short path
export const short: Increment = { $path: 'expression.update.increment', argument: { $path: 'arithmetic.add', left: 'a', right: 'b' } };
```

	The other languages have the same four and their own: c# takes `expression.call` and refuses a tuple for `+=`; typescript takes `expression.cast.non_null` and refuses `expression.call`; go refuses `expression.cast.assertion`; rust takes `expression.collection.tuple` for `=` and refuses it for `+=`; python takes a pattern for `=` and refuses it for `+=`.
- [ ] **Step 2: The set,** in the vocabulary, as the spec's table has it. A pattern pair's `key` spells `V.Pattern.Any<G> | V.Expression.Any<G>`.
- [ ] **Step 3: The narrowing.** In `exactSetsOf`, a slot with `target` keeps the paths that lie at one of its paths or beneath it, and with them their readers, narrowings, raw arms and texts. Test: a slot without `target` is unchanged, and a path that the grammar has and the declared type lacks is still a misfit there.
- [ ] **Step 4: The builders' places.** The same set leaves the slot's seats in `build.ts`, so a value of another kind, a number and a boolean meet the refusal that exists: `expression.update.increment.argument takes no number`. No test is added to a call that succeeds.
- [ ] **Step 5:** Regenerate the six languages. The census shows the 122 rows gone and no new one on either side. Commit.

Tried in a throwaway clone, for `expression.update` in java and typescript: Steps 2 and 3 with the paths written by hand. Java's operand went from about 70 kinds to 4, every type test passed, the generated files lost about 2,600 lines, and java's 26 rows were gone. Without Step 4 the census had 4 new rows, `1++` and `true++` in both positions. Not tried: Step 4, `=`, and the other languages. Narrowing only what a build takes was tried too: it breaks `reads-fit`.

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

- [ ] **Step 1: The types, failing tests first.** `In<P>` is the element list of `parameters` at the path `P`.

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
- [ ] **Step 2:** The five modifiers of `Declaration.Parameter` in `typescript-declarations` name `'declaration.member.constructor'` as their holder. The generator reads the second argument and, in every other slot that takes the parameter, leaves out the level paths and writes `V.WithoutModifiers<…, 'override' | 'readonly'>`. A constructor with a level of its own (`declaration.member.constructor.private`) is the same holder.
- [ ] **Step 3:** Regenerate typescript. No other language's map changes. Commit.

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
- The direct builders: `build.updateExpression` takes what the grammar takes. Their rule is the builders spec's section 1, and `'runtime'` doesn't test operands yet.
