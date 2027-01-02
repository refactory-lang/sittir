# Architecture and data model

Read this when a task touches generated packages, node data or the public API. What a user of semmetree sees is in the [README](../README.md), under Architecture. The compiler's phases are in the [codegen glossary](../docs/compiler-phase-glossary.md).

## Packages

| Package | What it holds |
|---|---|
| `@semmetree/types` | types only: a node's surface, the engine's API, and the shared vocabulary |
| `@semmetree/model` | the facts the generator, the runtime and the tools share: grammar names and paths, rule types, render bodies |
| `@semmetree/common` | the runtime: engines, queries, both node storages, the portable surface, and the loading of a native addon |
| `@semmetree/<lang>` | one package per grammar. The hand-written parts are `grammar.smtree.ts` and `bindings.scm`; everything under `src/` is generated |
| `@semmetree/codegen` | the compiler and the emitters (private) |
| `@semmetree/tools`, `@semmetree/cli` | validators, diagnostics and benchmarks, and the `semmetree` command that runs them (private) |

| Crate | What it holds |
|---|---|
| `semmetree-core` | parsing, typed reads, the query walk, trivia and rendering, for every grammar |
| `semmetree-<lang>` | one addon per grammar, generated whole. `src/render/` holds the node types with their render functions (`node.rs`), the render options, kind and field ids, and the hash |
| `semmetree-engine` | the library all addons of a process share: one tree-sitter runtime, and what a process holds once |
| `semmetree-node-macros` | the derive that turns a generated node declaration into its reader and its codec |
| `semmetree-parity-tests` | fixtures read and rendered in Rust alone |

## Files of a generated package

| File in `src/` | What it is |
|---|---|
| `index.ts`, `descriptor.ts` | what a user imports: the language with `createEngine`, `kinds` and `is`, and the types |
| `api.ts` | the language's types as one shape (`RustAPI`) and the modules an engine loads. The package exports only this and the index |
| `types.ts`, `types-internal.ts`, `options.ts` | node, input and render option types |
| `kinds.ts`, `consts.ts`, `utils.ts`, `is.ts`, `refused-words.ts` | kind ids, per-kind facts and guards |
| `objects/build.ts`, `records/build.ts` | the strict builders, once per node storage: `objects/` for object storage, `records/` for arena storage |
| `objects/views.ts`, `records/views.ts` | the node views of each storage; those of records make a node of what the native reader returns |
| `objects/read.ts`, `records/read.ts` | what an engine loads of its storage: the views and the readers of slots held behind a wrapper. An engine loads one of the two |
| `draft/build.ts` | the builders a `$withDraft` or `$updateDraft` callback is given |
| `factories/raw.ts` | the strict builders of whichever storage the running engine has |
| `factories/option-slots.ts` | what a builder makes of an option given as a text |
| `factories/coerce.ts` | the loose builders: they coerce input, then call `raw.ts`. What a slot takes comes from the grammar; which kinds take a number, a boolean or a whole qualified name as one text comes from the vocabulary path they claim (vocabulary-driven coercion) |
| `factories/strict.ts`, `factories/loose.ts`, `factories/overlays/`, `ir-strict.ts`, `ir.ts` | the namespace `engine.build`, for each of the two engines |
| `portable/` | for a grammar with bindings: a build function per vocabulary path, the projection of a parsed node, and the types of both |
| `backend.ts`, `render-engine.ts`, `hash.ts` | the addon's loading, and the check that it was built from the same generation |

`.smtree/` beside `src/` holds what the generator and the validators read: the parser, the compiled grammar (`src/grammar.json`), the assembled model (`node-model.json5`) and one render body per kind (`render-bodies.json`). Nothing in it is read at run time.

## A node

- **A node belongs to the engine that built or read it.** Parsed, built and edited nodes have the same accessors, `$with` setters and guards.
- **`$type` is the kind id** (`TSKindId`), a number. Code compares ids, never names.
- **Two storages, one surface.** `nodeStorage: 'arena'`, the default, reads a parsed node as a view over its record and builds immutable records in the engine's arena. `'object'` keeps plain objects.
- **In object storage** a node with slots is `{ $type, _<slot>…, $_layout? }`, with the slot's name as the grammar spells it, and a text leaf is `{ $type, $text, $_layout? }`. `$_layout` holds the place a read node came from and the trivia it owns. Keys that start with `$_` are the engine's own.
- **Nothing says who made a node.** An untouched parsed node holds its tree, which is what a read or a print of it needs; a builder's node and a changed copy hold their own values and name no other node.

## How data flows

A file is parsed once into native memory. Reads, edits and renders work against that tree:

```mermaid
flowchart LR
    S[source text] -->|parse| T[native tree]
    T -->|typed read, one level at a time| N[node]
    I[config, text or nodes] -->|builder| N
    N -->|"$with"| N
    N -->|"render: slots through the kind's render body, untouched parts from the source bytes"| O[output text]
    T -->|query walk in Rust| N
```

## Decisions to keep

- **Native only.** There is no JavaScript renderer. An engine refuses an addon built from another generation.
- **An untouched node renders the bytes it was read from.** Only what an edit rebuilds is written anew, with the engine's render options.
- **Generated code writes the answer as code:** a switch on the kind id, and direct calls to the builders. It reads no generated table and looks up no kind name at run time. The loose builders still read tables until they are generated this way; add no new one.
- **Vocabulary-driven coercion.** A kind's path in `bindings.scm` decides which JavaScript value its loose builder takes, and the grammar decides how the value is written: a kind that claims `identifier.qualified` takes `'A.B.C'`, and the plain name's default builder takes several names, `identifier('A', 'B', 'C')`, and builds the kind whose claim has the name of the path's default form (`DefaultForm` in the vocabulary). The generator stamps the paths on the model before it writes the direct API (`bindings/stamp-claims.ts`), so no emitter guesses from a kind's name or pattern. [Builders spec](../docs/superpowers/specs/2026-12-25-builders-design.md#vocabulary-driven-coercion).
- **One fact, one source.** What two generated files need is worked out once in the compiler and written into both.
- **Generated files are never edited by hand.** The grammar, the bindings or the generator changes, and the output follows.
