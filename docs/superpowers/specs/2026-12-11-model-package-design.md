# The model package

**Status:** draft for the user's approval. Written by sittir-brainstorm on 2026-12-11 from three of the user's answers that day:
- the why: "You're right about the reasoning behind the model package" (below);
- the approach: "B: record derived";
- the rule types: "Move them too".

## Why

The user, 2026-12-11: "I think it should go in types, or maybe we need a 'model' package, move all model related types from @sittir/codegen and @sittir/types and @sittir/common?"

Asked what that would fix, the user agreed with this reading. The model's facts have no home of their own, so each package that needs one writes its own copy or reaches into another package for it. One package that declares them once, used by codegen, common, the bindings and tools, ends that.

## Today

| facts | declared in | read by |
|---|---|---|
| the rule types (`Rule`, `AnyRule`, `PhaseName`, `RuleBase` and the rest) and the rule-type constants (`SEQ` and the rest) | codegen's `src/types/rule.ts`, with the three files it imports: `rule-types.ts`, `spacing.ts`, `rule-annotations-brand.ts` | the DSL, the compiler, the emitters and the bindings, through about 425 import lines; tools, through `codegen-surface.ts`; tree-sitter's CLI when it runs a grammar, since the DSL imports `sym` from `rule.ts` |
| `Multiplicity` and its three functions | codegen's `types/rule.ts`; moving to `@sittir/common/multiplicity` on the rule-library branch | the compiler, the runtime |
| `Delimiter`; the blank arm (`BLANK_KIND_ID`, `blankArmStored`, `blankArmRead`); the arm rows (`armsDiffer`, `armsRequireSlot`) | `@sittir/common`'s `delimiter`, `blank-arm` and `arms` modules | the runtime; codegen; generated code, through `@sittir/common/utils` |
| the ERROR kind | its id and name in `@sittir/common/error-kind`, its type `ErrorKindId` in `@sittir/types` | the DSL's symbol table, the emitters, the runtime, and `@sittir/types`' error node |
| the node model's record (`node-model.json5`) | by hand, four times: the writer's `SerializedNodeModel` (`emitters/node-model.ts`); `NodeModelRecord` with its node, slot and value types (`bindings/input.ts`); `ModelNode` and `ModelSlot` (`bindings/facts.ts`, partly the bindings' own view); `ParsedNodeModel` (`tools/src/validate/common.ts`) | the bindings, the validators, the tests |
| the node model's classes (`AssembledNonterminal` and the rest; `NodeMap`) | codegen's `compiler/model/node-map.ts` and `compiler/types.ts` | the compiler and the emitters; tools, by relative path into codegen's source (`codegen-surface.ts` re-exports 25 codegen types that way) |

What bears on the design:
- **`@sittir/types` holds no runtime code,** so it can't hold a fact that comes with a value or a function.
- **The emitters' pinned type check** admits a workspace file only while it imports nothing (`bootstrap/pinned-types.ts::EMITTER_INPUTS`: `@sittir/types`' `portable-build.ts` and common's `arms.ts`).
- **The node model's classes are built from the DSL and the compiler.** `node-map.ts` imports at least 15 of their modules.
- **The record's shape is the classes' shape.** One serializer writes every field and every getter that takes no argument, keyed by the classes' member names (metadata spec §4).
- **What is published:** `@sittir/codegen` and `@sittir/cli` are private (the user, 2026-12-11), while `@sittir/types`, `@sittir/common` and the grammar packages are published. A published package depends only on published packages (`check:published`).

## Goals

1. Each fact in the table has one declaration, in one package, and every package that reads it imports it from there.
2. No package reaches into another package's source. Tools' relative-path imports of the node model's types become imports of an export.
3. The node model's record has one declaration, its classes. Its type follows from them, and the writer and every TypeScript reader use that type.

## Non-goals

- The node model's classes leaving the compiler.
- Rust's copies of these facts (`sittir-core`'s `Delimiter`, the Rust parity test's record structs). A TypeScript package can't reach them.
- The public types in `@sittir/types`: node surfaces, configs, the portable tables and the vocabulary each have one home already.
- The authoring DSL's rule shapes, which layer files type-check against. Layer files never import the IR's rule types (rule-type research, the user's decision of 2026-07-03).
- The entries of tools' `codegen-surface.ts` for codegen's phases and loaders.

## Anti-goals

- A re-export that leaves a second import path for a moved fact, such as common re-exporting `Delimiter` or codegen's `rule.ts` re-exporting `Multiplicity`.
- `@sittir/model` depending on another package.
- A compiler pass, or a function that walks or rewrites a tree of rules, moving into `@sittir/model`.
- A record type written by hand anywhere.
- A generated output changing beyond its import lines.

## Approaches

| | A: one package, record declared there | B: package for the facts, record derived (picked) | C: `@sittir/types` takes them |
|---|---|---|---|
| where the facts go | **`@sittir/model`** | **`@sittir/model`** | `@sittir/types`, which would then ship JavaScript |
| the record's shapes | declared in `@sittir/model`, implemented by each class: each member appears twice | **derived from the classes by one mapped type: each member appears once** | declared in `@sittir/types`, implemented by each class: each member appears twice |
| a published package can read the record | **yes** | no | **yes** |

The user picked B. A's one advantage, a published record, has no reader: nothing outside the workspace reads `node-model.json5`.

## The end state

Which package depends on which (an arrow points at the package depended on):

```mermaid
graph LR
  grammars["grammar packages"] --> common["@sittir/common"]
  grammars --> model["@sittir/model"]
  grammars --> types["@sittir/types"]
  types --> model
  common --> model
  common --> types
  codegen["@sittir/codegen (private)"] --> model
  codegen --> common
  codegen --> types
  tools["@sittir/tools (private)"] --> codegen
  tools --> model
```

### `@sittir/model`

- A published package at `packages/model`, with no dependencies.
- One export per module and no index module, so a reader loads only the module it names. The modules keep today's file names: `multiplicity`, `delimiter`, `blank-arm`, `arms`, `error-kind`, `rule`, `rule-types`, `spacing`, `rule-annotations-brand`.
- In the workspace each export resolves to the module's `.ts` source, as common's small modules do today. Tree-sitter's CLI loads `rule.ts` when it runs a grammar, with Node stripping the types, so every module uses erasable syntax only. Published, each export resolves to `dist`, as every published subpath does.
- A module the emitters' pinned type check reads imports nothing. `EMITTER_INPUTS` names model's `arms.ts` in place of common's.

### What moves

- **From `@sittir/common`:** the `multiplicity`, `delimiter`, `blank-arm`, `arms` and `error-kind` modules, whole. Their subpaths leave common's exports and the root `tsconfig.json` paths, and common's re-exports of them (`utils.ts`, `engine-boundary.ts`) go.
- **From `@sittir/types`:** `ErrorKindId`, which `error-kind` declares beside `ERROR_KIND_ID`. `@sittir/types` imports it, type only, from `@sittir/model`, and no longer exports it.
- **From codegen's `src/types/`:** `rule.ts`, `rule-types.ts`, `spacing.ts` and `rule-annotations-brand.ts`, except the functions in `rule.ts` that walk or rewrite a tree of rules: `transitiveParseKinds`, `collectFieldNames` and `replaceAtPath` (with their private helpers). Those stay in codegen, in `src/types/rule-trees.ts`. `diagnostics.ts`, `ir.ts`, `parsekind-collisions.ts` and `runtime-shapes.ts` stay where they are.
- **`Multiplicity`** lands in `multiplicity` with its three functions, from whichever package holds it when this work starts.

### Every reader imports from `@sittir/model`

- That covers common's runtime, codegen (DSL, compiler, emitters, bindings), tools and the tests.
- Generated code imports from `@sittir/model` wherever it imports a moved fact from `@sittir/common/utils` or `@sittir/common/error-kind` today. So each grammar package depends on `@sittir/model`.
- Each import of the rule-type constants keeps its `// @rule-type-consts` tag, and whatever checks the tag follows the new path.

### The node model's record

- **One mapped type** beside the classes in `compiler/model/` derives the record's types from the node model's classes. It covers every field and every getter that takes no argument, minus the members `RECORD_EXCLUSIONS` names, and writes a reference to another node as that node's kind name. The serializer and the mapped type read the one exclusions list. That list lives beside the classes, because the compiler's TS project can't import an emitter; the serializer imports it from there.
- **They keep today's names:** `NodeModelRecord`, `NodeModelNode`, `NodeModelSlot`, `NodeModelValue`, `NodeModelAlias`, `NodeModelEntry`.
- **What goes:** the writer's `SerializedNodeModel` and every hand-written copy of the record's shape. `bindings/facts.ts`' `ModelNode` and `ModelSlot`, and the validators' loaded model, keep only the facts they add on top of the derived types.
- **codegen exports the node model's types** through `@sittir/codegen/node-model`: the record types, `NodeMap`, `AssembledNode`, and every other type in `codegen-surface.ts` whose declaration lives in `compiler/model/` or `compiler/types.ts`. Tools imports them from there.

### The rest of the repo

- **The compiler's TS project** (`tsconfig.compiler.json`) lists `../model/src` beside common's and types'.
- **The glossary** covers `packages/model/src/`, through `GLOSSARY_TREES`, the tree list in `CLAUDE.md`, and a new `docs/glossary/packages-model-src.md`. A moved declaration's entry moves with `doc_entry rekey`. Model's declarations follow the repo's documentation rule: glossary entries, and JSDoc for any declaration reachable through the engine.
- **The bootstrap** reads its build order from the pinned checkout instead of naming `@sittir/types` and `@sittir/common`. It builds every workspace package its bootstrap packages depend on, in dependency order, so a pin from before `@sittir/model` and a pin after it both build.

## API changes

These are for the user's approval, with this spec:
- `@sittir/model` is a new published package, with the subpaths `./multiplicity`, `./delimiter`, `./blank-arm`, `./arms`, `./error-kind`, `./rule`, `./rule-types`, `./spacing` and `./rule-annotations-brand`.
- `@sittir/common` loses the subpaths `./arms`, `./blank-arm`, `./delimiter`, `./error-kind` and `./multiplicity`. `@sittir/common/utils` and `@sittir/common/engine` lose their re-exports of them.
- `@sittir/types` loses `ErrorKindId` and gains a dependency on `@sittir/model`.
- Each grammar package gains a dependency on `@sittir/model`, and its generated modules import from it.
- `@sittir/codegen` (private) gains `./node-model`.

## Order

The work comes in three parts, each its own PR, each gated as the coding standards require:
1. **The runtime's facts:** `multiplicity`, `delimiter`, `blank-arm`, `arms` and `error-kind`, together with the package itself, its build and publishing, the bootstrap change, the glossary and the guards. It starts once `Multiplicity` is on master in `@sittir/common`.
2. **The rule types.** The import sweep touches about 425 lines across codegen, so brainstorm schedules it for a time when few codegen branches are open. Each branch still open merges master afterwards, resolving import lines only.
3. **The record's derived types and `@sittir/codegen/node-model`.** It starts after the one serializer lands (metadata spec §4), since the serializer and the mapped type share the exclusions list and the classes' member names.

Parts 1 and 3 don't depend on each other.

## Verification

- **Regeneration is byte-identical,** apart from import lines in generated modules in part 1. Every grammar's generated diff lists import lines only. `sittir validate history` is +0 −0 on every grammar, and the unit suite and CI's cargo tests pass. Rust source is untouched.
- **`check:published`** packs `@sittir/model` with `@sittir/types`, `@sittir/common` and each grammar package, and the published-dependency guard holds.
- **The pinned type check** passes with model's `arms.ts` as an input. A red case still fails it: a model module that imports something.
- **Guards, as tests:**
  - `@sittir/model`'s manifest has no dependencies;
  - no module re-exports a `@sittir/model` declaration;
  - `codegen-surface.ts` names no type whose declaration lives in `compiler/model/` or `compiler/types.ts`.
- **Part 3:** a test proves that the derived record types and the serializer agree, and every reader type-checks against the derived types.

## Calls made here, for review

1. `@sittir/model` has one export per module and no index module.
2. The modules keep today's file names, and codegen's tree-walking rule functions move to `src/types/rule-trees.ts`.
3. Only `rule.ts` and the three files it imports move from codegen's `src/types/`. `diagnostics.ts`, `ir.ts`, `parsekind-collisions.ts` and `runtime-shapes.ts` stay, as do the functions that walk or rewrite a tree of rules.
4. `ErrorKindId` moves with `ERROR_KIND_ID`, so `@sittir/types` takes a type-only dependency on `@sittir/model`.
5. No re-exports anywhere. Generated code imports from `@sittir/model`, so the grammar packages depend on it.
6. The derived record types keep today's names. codegen's export is `./node-model`, named after `node-model.json5`, so it doesn't read as a second "model".
7. The bootstrap reads its build order from the pinned checkout.
8. Three PRs, in the order above.

## Left to the builder

- **The census.** It lists every declaration in scope, its readers and its destination under the rules above. Its counts replace this spec's "about" and "at least".
- **The mapped type,** starting with a probe on python's model. The probe settles which members the serializer counts as getters, and the mapped type counts the same ones. If TypeScript can't derive the record's shape from the classes, that is a stop for the user, with A's declared shapes as the fallback.
- **The package's build and publish configuration,** following common's.
- **How a test proves** the derived types and the serializer agree.
