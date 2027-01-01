# Every emitter writes through the pinned grammar builders

**Status:** approved by the user, 2026-12-09 ("Approve"), with the calls listed for review. Written by smtree-brainstorm. Two choices here are the user's picks the same day:
- the surface: "Pinned grammar builders";
- the boundary: "A: facts here, writer in child". The box's "writer" is called the emitter below.

The question they answered stated the contract: generated output stays byte-identical. On 2026-12-12 the user narrowed it to what a generated file says: its layout may change where a render option reproduces today's (Goals). This supersedes the archived string-template design (`docs/archive/superpowers/specs/2026-05-11-codegen-dogfooding-design.md`).

## Why

The user, 2026-12-09: "dogfooding migrating all the emitters to semmetree".

Codegen writes almost every generated TypeScript and Rust module as strings. Writing them through semmetree's own builders gives three things:
- a generated module is a tree the grammar's builders accept;
- the emitters use the surface a semmetree user writes against, so they find its gaps first;
- the facts some emitters now read back out of their own output become plain data, decided before anything is written.

The portable build module already works this way, at full size.

## Today

- **Strings.** `packages/codegen/src/emitters/` holds 69 files, about 35,800 lines. Apart from the portable build emitter, every module they write comes out as strings. For typescript that's about 268,000 lines of TypeScript and 70,500 lines of Rust per regeneration.
- **The one exception.** `portable/build.ts` (130,471 lines for typescript) is built through `@semmetree/typescript`'s builders from the pinned build (`bootstrap.json`) and rendered by the pinned engine. Its emitter, `emitters/overlays/portable/emit/build.ts`, runs as the `portableBuild` mode of codegen's pinned child process (`bindings/pinned-reader.child.ts`). The generator sends the child plain data (`PortableEmitInput`), as JSON over stdio (`bindings/read.ts::runPinned`).
- **Why a child process.** The pin can't load inside the generator's own process: under tsx, the root `tsconfig.json` `paths` hand the pinned build the workspace's `@semmetree/common`. The portable builders spec put the emitter in the child for that reason, and `loadPinnedBuild` refuses a mixed load (`pinned-build-unpinned`).
- **Formatting.** Generated `.ts` passes through oxfmt before it is written (`format-source.ts::formatSource`); generated `.rs` is written as emitted.
- **The pin's contents.** The pinned build holds `scm` and `typescript` (`bootstrap.ts::BOOTSTRAP_PACKAGES`).
- **The memo.** The child's reads are memoized on disk, one file per distinct input, and never pruned. Under the current pin, `portableBuild` alone holds 1,017 entries, 1.9 GB (measured 2026-12-09).
- **Facts read back from emitted text.** Six emitter sites read facts back out of text they have just emitted, or rewrite it:

| site | what it reads or rewrites |
|---|---|
| `boxed-payloads.ts::boxedPayloadsOf`, `nodeSizesOf`; `render-module.ts::exactSizeAssertions` | parses `pub struct` and `pub enum` declarations out of the emitted `node.rs` to size each type and pick the boxed payloads |
| `render-module.ts::pruneUnreferencedBridges` | drops each `*_node_to_any` function the rendered text never calls |
| `overlays/polymorphs.ts::referencedDecls`, `overlays/builder-namespace.ts::tokens` | keeps the declarations whose names the emitted lines mention |
| `factories.ts::FactoryEmitter::finalizeDispatch` | reads the exported builder names back out of the emitted `objects.ts` |
| `factories.ts::renameUnusedConfigParam` | renames `config` to `_config` when the emitted body never mentions it |
| `test.ts::emitTests` | rewrites an emitted `describe(` line to `describe.skip(` for a known failure |

Smaller string patches of emitted fragments sit beside them, such as `factories.ts::declarationParams` and the optional-parameter rewrites in `factories.ts` and `shared.ts`.

## Goals

- **Every generated TypeScript or Rust module is built by an emitter.** The emitter runs in the pinned child, builds the module through the pinned grammar builders and renders it with the pinned engine. No generated module is assembled from strings.
- **Each emitter reads an emit input:** plain data the generator computes from the NodeMap.
  - **The rule:** everything in a module that depends on what it is generated from comes from its emit input. That source is the grammar, or the vocabulary or source file a tool generates from. The emit input covers the module's declarations, their order, names, values, types and comments. What every module of its kind spells the same way is the emitter's own.
  - **Example:** consts' emit input lists the inner sites. The emitter spells `export const INNER_SITES: ReadonlySet<string> = new Set<string>([...])` around them.
- **What a generated file says doesn't change; its layout may.** In every generated file of all eight grammars, a difference from today's text is one of layout, and a render option reproduces today's layout: rendered with it, the file is byte-identical to today's. TypeScript is compared after oxfmt; Rust as written. A layout no render option reproduces is a gap, and its fix is that render option, added upstream. The user, 2026-12-12: "i'm okay if the format of the emitted code changes... ideally we should have render options which can be supplied to make the formatting the same - and the only reason to consider it a bug is if [we] don't have a render option for the same".
- **No generation step reads facts back out of generated text.** The one exception is the bundle hash, which hashes `node.rs` and `options.rs` as written. Tests that read generated files are not generation steps.

## Non-goals

- Data files are written as they are today: `node-model.json5`, `render-bodies.json`, `seam-census.json`, the join seams, `Cargo.toml`, `package.json` and the tsconfigs.
- The emitters don't use the portable API (`build.<path>`). They use the grammar builders, as the portable emitter does.
- No change to what any generated module says, and no new generated module.
- Files other tools generate aren't codegen's: napi's `native/index.d.ts` and `index.cjs`, and tree-sitter's parser sources.
- The vocabulary generator (`packages/tools/src/vocabulary`, `semmetree tool vocabulary-features`) keeps writing its files as it does today. Its emitters seeded the vocabulary, and the tool now keeps it checked, so it isn't migrated (the user, 2026-12-10, "Leave it out").

## Anti-goals

- **No fallback.** An emitter never falls back to a string, a parsed snippet or a verbatim node.
- **No source text in an emit input.** An emit input never holds the source text of a construct: a type, an expression or a statement. It holds names, values and the structure the emitter spells.
- **No facts in the emitter.** An emitter never reaches the NodeMap, and decides no fact its emit input doesn't state.
- **No unbounded memo.** The memo never grows without bound.

## The end state

```mermaid
flowchart LR
  subgraph generator["generator process (workspace sources)"]
    nodeMap["NodeMap"] --> input["emit input: plain data per module"]
  end
  subgraph child["pinned child process (the build bootstrap.json names)"]
    emitter["the module's emitter"] --> builders["pinned @semmetree/typescript or @semmetree/rust builders"]
    builders --> rendered["pinned engine.render"]
  end
  input -->|"runPinned('emit', grammar, module, input)"| emitter
  memo[("memo: one entry per grammar and module")] -.-> emitter
  rendered -->|"text"| write["writeFile: oxfmt for .ts, then the file"]
```

### Scope

Every file codegen or a semmetree generator writes as `.ts` or `.rs`:

| where | modules |
|---|---|
| `packages/<grammar>/src/` | every generated module: `types.ts`, `types-internal.ts`, `kinds.ts`, `factories/*`, `wrap.ts`, `utils.ts`, `consts.ts`, `options.ts`, `is.ts`, `ir.ts`, `ir-strict.ts`, `hash.ts`, `descriptor.ts`, `index.ts`, `api.ts`, `backend.ts`, `render-engine.ts`, `portable/*` |
| `packages/<grammar>/` | `tests/nodes.test.ts`, the portable fits test, `vitest.config.ts`, `.smtree/portable.typed.ts` |
| `rust/crates/semmetree-<grammar>/` | `build.rs`, `src/lib.rs`, `src/render/{node,options,hash,mod,kind_ids,field_ids}.rs` |
| outside codegen's emitters | the bindings modules (`packages/<grammar>/grammar.bindings.ts`, from `packages/tools/src/inventory`), the grammar shapes (`grammar-shapes/emit-grammar-shape.ts`), the factory-source emitter's rebuilds (`packages/tools/src/emit/factory-source.ts`) |

The plan opens with a census: each of these files, the emitter code that writes it today, and its line count per grammar. Then a census of pinned gaps, taken before any emitter is written:
- each generated file is rebuilt through the pinned builders from its own parse, as the factory-source emitter's rebuilds do, and rendered;
- each construct the builders can't express, and each Rust line that renders differently, is a gap.

Whether those rebuilds work on files this large isn't checked.

### The child

- **One mode, `emit`.** Its input is the grammar, the module (its path under its package or crate) and the module's emit input. The child picks the module's emitter from a table typed by module, so a module and its emit input type can't be mismatched. `portableBuild` becomes one entry of that table.
- **What an emitter is:** a function from the pinned builders and its emit input to the module's root node (`program`, or `source_file` for Rust). The child renders the root with the pinned engine of the module's language, and returns the text and any diagnostics.
- **Where emitters live.** Emitters sit in one directory of codegen, outside the workspace type-check and inside the pinned one (below). The portable build emitter moves there. Code outside codegen sends its emit inputs through codegen's `runPinned`.
- **Comments are trivia on nodes.** That covers the generated-file header, doc comments and `//` banners. For example: `statement.$trivia.leading(t.comment.line(...))`, as the portable emitter writes its header. Attributes, Rust's inner `#![...]` included, are nodes like any other.
- **ASCII.** Generated source stays ASCII (`run-codegen.ts::writeFile` asserts it). An emitter escapes non-ASCII text as the portable emitter's `stringOf` does.
- **The bundle hash.** It is computed from the text the child returns for `node.rs` and `options.rs`. `hash.rs` and `hash.ts` are emitted after those two, with the hash as their emit input.

### The pin

- **`@semmetree/rust` joins the pin.** `BOOTSTRAP_PACKAGES` is `scm`, `typescript` and `rust`. The bootstrap builds rust's package and native crate as it builds typescript's, and `PinnedBuild` gains `rust`.
- **Bumping the pin** stays its own change, gated by a rebuilt bootstrap and a regeneration of every grammar that keeps what each generated file says (Goals). A bump that renames a pinned builder updates the emitters in the same change.

### Gaps

- **A gap fails generation.** A construct the pinned builders can't express fails generation with `emit-pinned-gap`. The diagnostic names the module, the construct and the pinned sha. `portable-emit-pinned-gap` becomes `emit-pinned-gap`.
- **A layout gap** is a layout of today's text that no render option of the pinned renderer reproduces. The plan's census finds it before its module moves.
- **The fix lands upstream first.** It goes into the grammar package on master (a builder, the renderer, or a render option), and a later commit bumps the pin.
- **Layout, by language.** TypeScript is compared after oxfmt, which evens out most layout first. Rust output isn't formatted, so every Rust layout difference needs its render option.
- **Rust blank lines and breaks.** Each one in today's Rust text comes either from the renderer's layout or from trivia the emitter attaches. Which, for each construct, is a finding of the plan's census of pinned gaps.

### Type checks

- **Emitters type-check against the pinned declarations** (`scratchpad/pinned-types/tsconfig.json`, which `semmetree bootstrap` writes), not the workspace's, as the portable emitter does. One red case per pinned grammar proves the check binds: a misspelled slot is a type error.
- **Emit input types are plain data:** strings, numbers, booleans, arrays and plain objects. Their modules take shared types only from what both type programs read from the workspace: codegen itself, `@semmetree/model`, and the declaration files listed for emitter inputs, such as `@semmetree/types/portable-build`. So an emitter and the code that fills its input see one declaration. Any other `@semmetree/*` type is the pinned build's in the pinned check, so it serves only for a value the emitter writes out as it comes.

### Facts that come from emitted text today

Each site in the table above gets its fact from the emit input instead:

| site | the emit input carries |
|---|---|
| payload boxing and size assertions | every struct and enum of `node.rs`, with its fields' and variants' types as structured data. `boxed-payloads.ts` sizes the types from that; it no longer parses text. |
| `pruneUnreferencedBridges` | the bridges that are called. The emitter writes only those. |
| `referencedDecls`, `tokens` | each declaration with the names it refers to. Reachability is computed over those lists. |
| `finalizeDispatch` | the builder names `objects.ts` exports, from `objects.ts`'s own emit input |
| `renameUnusedConfigParam` and the fragment patches | each parameter's name and optionality, decided before the emitter runs |
| `describe.skip` | each test block's known failure, as a field |

### Tests

- **What a module states:** a test that pins it asserts on the module's emit input.
- **How a construct is spelled:** a test that pins it runs that module's emitter through the pinned build, as `emit/__tests__/ascii-text.test.ts` does today.
- **Kept as they are:** tests that read the generated files.

### The memo

- **One entry per grammar and module,** replaced when its emit input or its emitter changes. The `emit` mode is memoized that way.
- The read modes (`facts`, `patterns` and the rest) keep today's memo.

### Verification

Every change in this work:
- regenerates all eight grammars;
- compares every generated file in scope with today's, as Goals states: unchanged, or different only in a layout a render option reproduces;
- compares `semmetree validate history` (unchanged);
- runs the unit suites (green).

Each change also reports every grammar's regeneration time, before and after. The spec sets no ceiling; the user rules on any regression.

## Calls made here, for review

- The split rule: what depends on the generator's source is in the emit input; what every module of its kind spells the same way is the emitter's.
- Emitters use the pinned engine's default builders, as the portable emitter does.
- Tests of what a module states move onto its emit input. Tests of spelling run the emitter through the pinned build.
- One child mode for every module, the portable build included, picked by a table typed by module.
- The diagnostic code becomes `emit-pinned-gap`.
- The memo for module writes keeps one entry per grammar and module.
- The scope takes in the three TypeScript generators outside codegen's emitters directory.
- The oxfmt step stays, so TypeScript bytes are compared after it.

## Left to the builder

- The order of the work, one module or group of modules per change, smallest first, Rust after `@semmetree/rust` joins the pin. That's the plan's.
- How each emitter's emit input is cut from its code today, and the input types' names.
- The emitters' directory and file names.
- Whether an emitter supplies the render options that reproduce today's layout, so its file stays byte-identical, or writes the renderer's defaults; and how the census tells a layout a render option reproduces from a layout gap. The plan settles both before any layout fix.
