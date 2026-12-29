# Query operators at the call site

[Trial for the query plan](../../plans/2026-12-22-native-queries.md#optional-predicate-syntax-experiment) · [Input](examples.mts.in) · [Translator](translate.mjs) · [Checks](check.mjs)

Mark a single expression in a Sittir `where` call and run the translator before type checking. Only the marked argument changes. This is a development probe. The shipped recorder, `filter`, runtime dependencies and query protocol stay unchanged.

```ts
// Input to the probe
calls.where(/* @sittir */ c => c.callee === 'f' && c.arguments.count() === 1)

// Input to TypeScript and the existing recorder after translation
calls.where(c => c.callee.eq('f').and(c.arguments.count().eq(1)))
```

## Why translate before the recorder runs?

A recorded test is an object. JavaScript considers it truthy. With two recorded tests, `a && b` returns only `b`, while `a || b` returns only `a` without calling the right side. The recorder cannot recover that missing operand. Running the marked input directly still follows these JavaScript rules. Use the emitted file or write the explicit methods.

For the four calls `f(1)`, `f()`, `g(1)`, `g()`, let `a` test the callee for `f` and `b` test the argument count for one.

| Expression | Running the original recorder objects in JS | Emitted operation | Expected hits after translation |
| --- | --- | --- | --- |
| `a && b` | `f(1)`, `g(1)` | `a.and(b)` | `f(1)` |
| `a \|\| b` | `f(1)`, `f()` | `a.or(b)` | `f(1)`, `f()`, `g(1)` |
| `!a` | A boolean that the recorder refuses | `a.not()` | `g(1)`, `g()` |

## Try it

Use a built workspace with the TypeScript grammar's native binding and package declarations. From the repository root run

```sh
probe=docs/superpowers/probes/2026-12-29-query-operators
node "$probe/emit.mjs" "$probe/examples.mts.in"
node "$probe/check.mjs"
```

The first command prints transformed source. For a separate input, keep the emitted file beside its source so its relative imports resolve. The second command runs in a fresh process. It type-checks the transformed fixture against the built grammar, verifies the diagnostic for a misspelled slot, emits a temporary module and executes only that repository fixture. It removes the temporary files on exit.

The test temporarily observes the serialized plan argument of `descendants` and `arenaDescendants` before loading the grammar, calls the original native functions and restores them in `finally`. It requires a native call for every query. It compares the plan strings on every page with the explicit recorder and checks both sets of hits against a third, handwritten expectation. A protocol change must update these two argument positions.

## Translation boundary

- The marker opts in to **recorded conditions**. A comparison keeps the slot's ordinary recorder meaning, including existential matching on a repeated field. JavaScript object identity, truthiness, coercion and short-circuit side effects have no place in this subset. Both operands are recorded and validated.
- Respect grouping, precedence and nested `some` scopes. Lower `&&`, `||` and `!` to `and`, `or` and `not`. Accept explicit recorder tests, `===`, `!==`, integer `at` and ordered comparisons on `count()`. An inequality negates the completed equality test.
- Capture a lexical identifier once at the call site, before the recorder runs. The emitted expression for `c => c.callee === needle` is `((needle) => c => c.callee.eq(needle))(needle)`. The fixture changes a variable between views and shadows its name inside another function. Do not infer a value from a spelling or inspect a function's source at runtime.
- Refuse unsupported marked forms with a source position, including property reads on captures, assignments, increments, arbitrary calls, cross-recorder references, branching, blocks and async functions. Leave unmarked code alone. The marker identifies the intended API. The syntax pass cannot prove the receiver's identity or that a global identifier has a side-effect-free binding. Use lexical values and type-check the output.
- Whole-node `p => p == needle` is a **type-only experiment**. With an explicit TypeScript program the probe requires a string operand, a parameter with `$text(): string` and a `where(string)` overload. A synthetic fixture verifies the rewrite to `where(needle)` and each missing prerequisite. The standalone emitter refuses this shorthand. Today's native recorder does not implement it. A future integration must verify the same text semantics on the selected Sittir view.

## Evidence and limits

With TypeScript 6.0.3 and the [Linux x64 build](https://github.com/refactory-lang/sittir/actions/runs/52625280492), all **13 pairs in each storage** had identical native plans and the expected ordered hits. The fixture covers grouping, comparisons, negation, nested conditions, captures, an empty result, negative indexing and the hole in `[a,,b]`. These are correctness results. No timing or memory claim follows.

This probe has no editor plugin, source mapping or automatic build integration. Type diagnostics refer to the translated file. Keep explicit recorder methods available. Any future migration to a recorded `filter` must select that API deliberately and preserve ordinary JavaScript callbacks.
