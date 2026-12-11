# The model package

**Status:** approved by the user, 2026-12-11 ("Approve"), with the calls listed for review. Written by sittir-brainstorm from the user's answers that day:
- the why: "You're right about the reasoning behind the model package" (below);
- the rule types: "Move them too";
- the scope: asked to approve the first draft, the user asked "Model shouldn't be runtime - it should be rule model/node model/tooling model right?". They then picked, on that basis, "(a) Declared shapes" for the node model, and "Yes, that's it" for the tooling model as the types of what codegen writes and tools reads.

The first draft followed the user's earlier pick "B: record derived", which derived the record's type from the classes in codegen. (a) replaces that for the node model. The record is now derived from the node model's declared shapes, in the package.

The plan is `docs/superpowers/plans/2026-12-11-model-package.md`, approved by the user with its executor on 2026-12-11. Writing it corrected three sentences here, listed under "Calls made with the plan".

## Why

The user, 2026-12-11: "I think it should go in types, or maybe we need a 'model' package, move all model related types from @sittir/codegen and @sittir/types and @sittir/common?"

Asked what that would fix, the user agreed with this reading. The model's facts have no home of their own, so each package that needs one writes its own copy or reaches into another package for it. One package that declares them once ends that.

## What the model is

- **The rule model:** the rule types the compiler reads and rewrites.
- **The node model:** the node map, its nodes, slots and values: what assembly builds and the model's last pass completes (metadata spec §4).
- **The tooling model:** the types of what codegen writes and tools reads: each file codegen writes under a grammar's `.sittir/` that another package reads. That is the record (`node-model.json5`), the render bodies (`render-bodies.json`), the grammar diagnostics (`grammar-diagnostics.json`), and the other files the census finds. The generated id tables are not among them: they are a loader's result, which holds the built parser, and they stay with codegen's loaders.

What the runtime uses is not the model. `Multiplicity`, `Delimiter`, the blank arm, the arm rows and the ERROR kind stay in `@sittir/common`, and the public types stay in `@sittir/types`. The model imports what it needs from both.

## Today

| model | declared in | read by |
|---|---|---|
| rule | codegen's `src/types/rule.ts`, with the three files it imports (`rule-types.ts`, `spacing.ts`, `rule-annotations-brand.ts`) | the DSL, the compiler, the emitters and the bindings, through about 425 import lines; tools, through `codegen-surface.ts`; tree-sitter's CLI when it runs a grammar, since the DSL imports `sym` from `rule.ts` |
| node | the classes (`AssembledNonterminal` and the rest) in `compiler/model/node-map.ts`; the `NodeMap` interface in `compiler/types.ts` | the compiler and the emitters; tools, by relative path into codegen's source |
| tooling: the record | by hand, four times: the writer's `SerializedNodeModel` (`emitters/node-model.ts`); `NodeModelRecord` with its node, slot and value types (`bindings/input.ts`); `ModelNode` and `ModelSlot` (`bindings/facts.ts`, partly the bindings' own view); `ParsedNodeModel` (`tools/src/validate/common.ts`) | the bindings, the validators, the tests |
| tooling: the other outputs | beside their producers in codegen: `Body` (`emitters/render-body.ts`), `GrammarDiagnostic` (`types/diagnostics.ts`), and the rest; some readers keep a copy of their own | tools, by relative path: `codegen-surface.ts` re-exports 25 codegen types that way, among them codegen's phase and loader types |

What bears on the design:
- **The node model's classes can't leave the compiler.** At run time `node-map.ts` loads 113 files, including 50 of the DSL's 68 and 45 of the compiler's 75 (measured with `scripts/module-closure.ts::moduleClosure`).
- **The record's sentence today:** one serializer writes every field and every getter that takes no argument (metadata spec §4). Applied to the node map, that would write its rule trees, which §1 keeps out of the record. Applied to the classes, it would add every internal member to the record.
- **The emitters' pinned type program** (`tsconfig.pinned-types.json`, 594 files) reads a large part of codegen as the emitter package's own files, including the DSL, the compiler and the rule types. It also reads `@sittir/types` and `@sittir/common` from the pinned build. Any other `@sittir/*` file outside the pin is an escape, unless it's an admitted input that imports nothing (`bootstrap/pinned-types.ts::pinnedTypeEscapes`).

## Goals

1. Each model fact has one declaration, in `@sittir/model`, and every package that reads it imports it from there.
2. No package reaches into another package's source for a model type.
3. The record is the node model's declared shapes written out. The writer and every TypeScript reader use the shapes' types.

## Non-goals

- The node model's classes leaving the compiler.
- The runtime's facts and the public types: they keep their homes in `@sittir/common` and `@sittir/types`.
- Rust's readers of the record (the parity test's structs). A TypeScript package can't reach them.
- The authoring DSL's rule shapes, which layer files type-check against. Layer files never import the IR's rule types (rule-type research, the user's decision of 2026-07-03).
- `codegen-surface.ts`'s entries for codegen's phases and loaders, and the types those return.

## Anti-goals

- A runtime fact, or anything the runtime imports, in `@sittir/model`.
- A published package depending on `@sittir/model`.
- A re-export that leaves a second import path for a moved declaration.
- A record member that no declared shape declares, and a record type written anywhere but the shapes.
- A compiler pass, or a function that walks or rewrites a tree of rules, in `@sittir/model`.
- A generated output changing, except `node-model.json5`, whose keys follow the shapes.

## Approaches

| | A: one package, record declared there | B: package for the facts, record derived | C: `@sittir/types` takes them |
|---|---|---|---|
| where the facts go | **`@sittir/model`** | **`@sittir/model`** | `@sittir/types`, which would then ship JavaScript |
| the record's shapes | declared in `@sittir/model`, implemented by each class: each member appears twice | **derived from the classes by one mapped type: each member appears once** | declared in `@sittir/types`, implemented by each class: each member appears twice |
| a published package can read the record | **yes** | no | **yes** |

The user first picked B. The scope question then moved the node model into the package. The node model's classes can't follow it there (above), so the user picked (a): the package declares the node model's shapes, and the classes implement them. For the node model that is A's shape. B's derivation survives in one place: the record's types are derived from the shapes, so nothing restates the record by hand.

## The end state

Which package depends on which (an arrow points at the package depended on):

```mermaid
graph LR
  codegen["@sittir/codegen (private)"] --> model["@sittir/model (private)"]
  tools["@sittir/tools (private)"] --> model
  tools --> codegen
  model --> common["@sittir/common"]
  model --> types["@sittir/types"]
  codegen --> common
  codegen --> types
  common --> types
```

### `@sittir/model`

- A private package at `packages/model`. It depends on `@sittir/common` and `@sittir/types`, and no published package depends on it.
- One export per module, and no index module, so a reader loads only the module it names.
- Each export resolves to the module's `.ts` source. Tree-sitter's CLI loads the rule model when it runs a grammar, with Node stripping the types, so every module uses erasable syntax only.
- **The pinned type check reads `@sittir/model` from the workspace,** as it reads the emitter package's own files (`pinnedTypeEscapes`' local rule names both). The model is codegen's: it isn't in the pin, and no pinned package depends on it.

### The rule model

- `rule.ts`, `rule-types.ts`, `spacing.ts` and `rule-annotations-brand.ts` move from codegen's `src/types/`, under the same file names.
- The functions in `rule.ts` that walk or rewrite a tree of rules don't move: `transitiveParseKinds`, `collectFieldNames` and `replaceAtPath`, with their private helpers. They stay in codegen, in `src/types/rule-trees.ts`.
- `diagnostics.ts`, `ir.ts`, `parsekind-collisions.ts` and `runtime-shapes.ts` stay in codegen. The exception is the grammar diagnostics' types in `diagnostics.ts` (`GrammarDiagnostic`, with `Diagnostic` and `Severity`), which are the tooling model's (below).
- `Multiplicity` stays a runtime fact in `@sittir/common`, and the rule model imports it from there. Codegen's `rule.ts` re-export of it goes.
- Each import of the rule-type constants keeps its `// @rule-type-consts` tag, and whatever checks the tag follows the new path.

### The node model and the record

- **The shapes.** The package declares the shapes of the node map, a node, a slot and a value. A shape declares today's record keys, under the classes' member names (the metadata spec's rename). It also declares every fact a reader of the record reads or works out again today, such as `parseNodeModel`'s rebuilt `flagTokens`, `delimiterFacets`, `slotDefaults`, `relaxes`, `factorySlots` and `isLeafKind`. The record's readers are the bindings, the validators, the tests, the Rust parity test and CI's `built-text.mjs`.
- **The classes implement the shapes.** Codegen's node-model classes implement them, and its `NodeMap` interface extends the map's shape, so a class that drifts from its shape fails to type-check. A class keeps every other member to itself.
- **The record.** One mapped type turns each shape into its written-out form, which keeps today's names: `NodeModelRecord`, `NodeModelNode`, `NodeModelSlot`, `NodeModelValue`, `NodeModelAlias`, `NodeModelEntry`. A reference to another node is written as its kind name, a `Set` as an array, a `Map` as an object, and a `RegExp` as its source.
- **The serializer** writes each shape's members from the class instance, and nothing else. This replaces the metadata spec's sentences on the record (§4, "The record"): there is no exclusions list, because a member the shape doesn't declare isn't written. Rule trees stay out by §1.
- **The readers.** The bindings, the validators and the tests import the record's types from `@sittir/model`. The writer's `SerializedNodeModel` and every hand-written copy go. `bindings/facts.ts`' `ModelNode` and `ModelSlot`, and the validators' loaded model, keep only the facts they add on top of the record's types.

### The tooling model's other types

- The types of codegen's other outputs that tools reads move into the package: the render bodies, the grammar diagnostics, and the rest the census sorts in. Their producers in codegen import them from the package, and a reader's own copy goes.
- A tooling type moves with every codegen type it names. A tooling type that names a rule type moves with the rule model: `GrammarDiagnostic` names `Rule` and `RuleId`.
- The census sorts `codegen-surface.ts`'s 25 type re-exports into the tooling model and codegen's own phase and loader types. The phase and loader types stay with `codegen-surface.ts`'s other entries. So does a type that a codegen function returns but no file holds, such as the generated id tables.

### The rest of the repo

- The root `tsconfig.json` gains `@sittir/model`'s paths, and the compiler's TS project (`tsconfig.compiler.json`) lists `../model/src`.
- The glossary covers `packages/model/src/`, through `GLOSSARY_TREES`, the tree list in `CLAUDE.md`, and a new `docs/glossary/packages-model-src.md`. Each moved declaration's entry moves with `doc_entry rekey`.

## API changes

These are for the user's approval, with this spec:
- `@sittir/model` is a new private package. It has one subpath per module, and only the workspace uses it.
- `node-model.json5`'s keys become the shapes' member names. The metadata spec had already renamed them to the classes' member names.
- No published package changes.

## Order

Three parts, each its own PR, each gated as the coding standards require:
1. **The package, with the tooling model's types other than the record and other than those that name a rule type.** This is the smallest sweep, and it sets up the package, its paths, the pinned check's rule and the glossary.
2. **The node model's shapes and the record.** It replaces the metadata plan's serializer and reader tasks, and comes after the rule model part if a shape needs a rule type (the census says which).
3. **The rule model, with the tooling types that name a rule type.** The import sweep touches about 425 lines across codegen, so brainstorm schedules it for a time when few codegen branches are open. Each branch still open afterwards merges master, resolving import lines only.

## Verification

- **Regeneration is byte-identical** in every part, except `node-model.json5` in part 2. In that file every key the shapes rename reappears under its new name, and no value changes. `sittir validate history` is +0 −0 on every grammar, and the unit suite and CI's cargo tests pass.
- **The pinned type check passes** with the model package's files read as local. Its red cases still fail: a package that is in neither the pin nor the local rule is still an escape.
- **Guards, as tests:**
  - `@sittir/model`'s manifest depends on no package but `@sittir/common` and `@sittir/types`;
  - no published package depends on `@sittir/model` (`check:published`);
  - no module re-exports a `@sittir/model` declaration;
  - `codegen-surface.ts` names no tooling-model type.
- **Part 2:** each node-model class implements its shape. For python's model, the serializer writes exactly each shape's members.

## Calls made here, for review

1. `@sittir/model` is private and depends on `@sittir/common` and `@sittir/types`. The pinned type check reads it as local, like codegen's own files.
2. One export per module, and no index module.
3. From codegen's `src/types/`, only `rule.ts` and the three files it imports move. The tree-walking functions stay in codegen, as `src/types/rule-trees.ts`.
4. A shape declares today's record keys and what the record's readers read or work out again, not every class member. That answers the two questions implement stopped on: the node map's record is its shape, and class members no reader reads stay out.
5. The record's written-out types keep today's `NodeModel*` names, and the serializer writes only declared members, with no exclusions list.
6. Three PRs, in the order above.

## Calls made with the plan

Brainstorm, 2026-12-11, while writing the plan; the user approved them with the plan the same day ("Approve"):
1. **The tooling model's files.** "What codegen writes" is read as the files codegen writes under a grammar's `.sittir/`, and "tools reads" as any package other than codegen reading one. The census takes its tooling rows from those files.
2. **The generated id tables stay in codegen.** The first draft listed them as tooling model, but they are a loader's result that holds the built parser, and no file holds that type.
3. **The grammar diagnostics move with the rule model.** `GrammarDiagnostic` names `Rule` and `RuleId`, and the package can't import codegen. So it moves in the rule model's part, the third, and that part's schedule stays as it was.

## Left to the builder

- **The census** lists every declaration in scope, its readers and its destination under the rules above. It also lists each shape's members from the record's readers, and it sorts the 25 types of `codegen-surface.ts`. Its counts replace this spec's "about". Its inputs and sorts are in the model package plan's Task 1 and Task 6.
- **The shapes' names.** They come from words the node model already uses. A name that would need a new word comes back to the user.
- **How the serializer learns a shape's members at run time.** For example, a key list beside each shape, checked against the shape's keys at compile time.
- **The package's configuration,** following common's workspace setup without its published one.
