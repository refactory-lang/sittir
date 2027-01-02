# What a word reads as, and where its comment goes

The probes behind [Task 15](../../plans/2026-11-13-portable-generated-builders.md) of the generated builders. They ran on 2027-01-01 against `10241c654`, the branch that carries comments through the portable API and keeps those of python's `pass`, `break` and `continue`.

- `words.test.ts`: what a source with a comment beside a word reads as, and what is built from it.
- `build.test.ts`: which slots take a word's structure. `literal.null` is taken, and with `$trivia` refused. `identifier.this` and `type.primitive.string` are refused.
- `leaves.test.ts`: what a word read from one language builds in another, and how much larger a read gets when words, or words and names, are structures.

`WT=<a built checkout> OUT=<a file for the results> vitest run --config vitest.config.ts`, with the paths in `vitest.config.ts` put right.
