# One TypeScript string kind

A parsed ordinary string already tells us which spelling to keep. Tree-sitter still needs to know which opener it saw while it scans the body. Keep the two complete productions, each with its own closing token and fragment rules. Give both branches the same field names and publish one concrete `String` kind. No external scanner changes.

## What worked

[The grammar experiment](grammar.patch) removes the variant split. Both delimiter fields refer to `quotes.style`. The generated renderer writes the opener, elements and closer in sequence. A parsed node supplies its own tokens. A new node can take the engine preference. The portable path stays `literal.string` and has only `elements` as structural input.

[The candidate builder](string.ts) makes **one** selection before calling public builders. It reads an existing opener for a rebuild, uses an engine default for fresh input, and accepts a per-call preference. An explicit choice is binding. For supplied parts, an unescaped occurrence of the preferred quote selects the other delimiter. The generated fragment builders check the selected spelling and reject impossible requests. Escape children keep their content. For a decoded value, encode for the selected quote and verify the value after rendering. No rendering or reparsing inside the builder.

```ts
using engine = await create('arena');
const string = bindString(engine);
const first = string({ elements: ['a'] }, { explicit: "'" });
string({ elements: ['b'] }, { previous: first }).$render();     // 'b'
string({ elements: ["it's"] }, { previous: first }).$render();  // "it's"
```

The helper demonstrates the policy with TypeScript's generated fragment builders. It is local to this experiment. It takes supplied parts or decoded input and returns a new node. It does not transfer trivia, implement the formatting toggle or replace the generated portable builder.

## Where the grammar alone falls short

| Operation on the generated surface | Observation in both storage modes |
| --- | --- |
| Set `open` and `close` independently | Can write `'ab"`. Sharing a default does not constrain an explicit override. |
| Replace the contents of `'ab'` with a double-quoted fragment containing an apostrophe | Can write `'a'b'`. Retaining the original pair alone is insufficient. |
| Pass `{ elements: ['ab'] }` to the portable builder | The earlier shorthand loses its text route. Both fragment kinds now occupy the same slot. |
| Pass explicit portable text containing a double quote | The generated route chooses the double-quoted fragment first and refuses the text. A single-quoted form fits. |

**Before adoption**, derive a single paired choice from the complete grammar arms. Use it to select the fragment builder before portable text dispatch. Validate the whole pair on strict construction and edits. Keep a compatible source spelling, allow fallback for unconstrained rebuilds and refuse incompatible explicit requests. Expose only one formatting choice. Keep this out of portable structure. Retain or migrate existing variant names deliberately. The [caller patch](callers.patch) illustrates the migration in five test files and the options snapshot.

## Evidence

Measured on Apple silicon with Node 26.15.1, Tree-sitter 0.27.1 and the debug native engine with arena support, against `7a62b95fd`.

- The generated WASM parser accepted 108 focused examples and reported errors for 36 malformed examples in six contexts.
- All 217 TypeScript test sources parsed without recovery. All 9,071 ordinary string spans and delimiter pairs matched the checked-in parser. The comparison covers locations and spelling.
- [Native checks](verify.mjs) passed 41 render and reparse checks per storage mode, including 12 decoded values under each quote style. The script also checks refusals and prints the four unguarded behaviors separately.
- The candidate typechecked. The package typecheck reported 12 diagnostics across five test files before the caller migration and passed with the migration applied.
- All 37 export and options tests passed with the caller migration and updated option type snapshot.

## Reproduce

Use a disposable checkout of this branch with workspace dependencies, the pinned bootstrap build, Tree-sitter, WASM tools and the Rust toolchain installed. Run from the repository root. The patches use zero lines of surrounding context. Apply them only to the tested base. The generator rewrites tracked output. Keep the baseline parser in Git for the corpus comparison.

```sh
set -eu
probe=docs/superpowers/probes/2026-12-31-typescript-string-quotes
git diff --quiet && git diff --cached --quiet || exit 1
git apply --check --unidiff-zero "$probe/grammar.patch" "$probe/callers.patch"
git apply --unidiff-zero "$probe/grammar.patch"
pnpm exec tsx packages/cli/src/cli.ts gen --grammar typescript --all --output packages/typescript/src --native-debug
node "$probe/parser.mjs"
node "$probe/corpus.mjs"
pnpm exec tsrs -p "$probe/tsconfig.json"
node --import tsx "$probe/verify.mjs"
git apply --unidiff-zero "$probe/callers.patch"
pnpm exec tsrs -p packages/typescript/tsconfig.json --noEmit
(cd packages/typescript && pnpm exec vitest run tests/export-forms.test.ts tests/options.test.ts --maxWorkers=1)
```

For the measured run, generation and the native build ran separately. The native build used `cargo build -p sittir-typescript --features arena` and the local debug binding. Native parity fixture extraction was skipped. The full repository suite was not run.
