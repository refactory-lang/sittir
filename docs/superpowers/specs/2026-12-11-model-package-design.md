# The model package

**Status:** built and merged in four parts, 2026-12-11 to 2026-12-13. Approved by the user, 2026-12-11 ("Approve"), and amended by the user the same day. Written by smtree-brainstorm from the user's answers that day:
- the why: "You're right about the reasoning behind the model package" (below);
- the rule types: "Move them too";
- the scope: asked to approve the first draft, the user asked "Model shouldn't be runtime - it should be rule model/node model/tooling model right?". They then picked, on that basis, "(a) Declared shapes" for the node model, and "Yes, that's it" for the tooling model as the types of what codegen writes and tools reads;
- the amendment, after the plan was approved: "in theory it apply to the node model, rule model, and maybe the dsl model"; "Runtime executable code goes into common, runtime type goes into types"; "Multiplicity, Delimiter are used by both the compiler and codegen, so those go into model too"; "Error kind - that can be exported from model and forwarded through common"; "Things that are both model and runtime should be in model and forwarded"; "Some of the rule manipulation logic (in fact anything that tools may reach into coding for) could go into model too". Asked what follows, the user picked "Forwarded modules only" for how the package publishes, "Whatever stays inside model" for the helpers, and "In scope now" for the DSL model.

The first draft followed the user's earlier pick "B: record derived", which derived the record's type from the classes in codegen. (a) replaces that for the node model. The record is now derived from the node model's declared shapes, in the package.

The plan is `docs/archive/superpowers/plans/2026-12-11-model-package.md`. The user approved it with its executor, and it follows this amended spec.

## Why

The user, 2026-12-11: "I think it should go in types, or maybe we need a 'model' package, move all model related types from @semmetree/codegen and @semmetree/types and @semmetree/common?"

Asked what that would fix, the user agreed with this reading. The model's facts have no home of their own, so each package that needs one writes its own copy or reaches into another package for it. One package that declares them once ends that.

## What the model is

- **The rule model:** the rule types the compiler reads and rewrites, with the functions over them.
- **The node model:** the node map, its nodes, slots and values: what assembly builds and the model's last pass completes (metadata spec §4).
- **The DSL model:** the authoring DSL's own types, which grammar files and layer files type-check against: the authoring rule shapes (`AuthoringRule`, `GrammarRule` and the rest) and the grammar's JSON shape (`GrammarJson`).
- **The tooling model:** the types of what codegen writes and tools reads: each file codegen writes under a grammar's `.smtree/` that another package reads. That is the record (`node-model.json5`), the render bodies (`render-bodies.json`), the grammar diagnostics (`grammar-diagnostics.json`), and the other files the census finds. The generated id tables are not among them: they are a loader's result, which holds the built parser, and they stay with codegen's loaders.
- **The shared facts:** the facts and code that both codegen and the runtime use. A runtime declaration that only tools uses, as a consumer of the runtime, isn't one. That is `Multiplicity`, `Delimiter`, the ERROR kind, `BLANK_KIND_ID` and the arm helpers, and the rest the census finds. They are declared in the model, and `@semmetree/common` forwards them for the runtime.
- **The helpers tools reaches for:** a function tools imports from codegen's source belongs in the model when everything it imports is already in the model or `@semmetree/types`. The compiler's phases don't qualify: their imports reach most of codegen.

What only the runtime uses is not the model. The runtime's own code stays in `@semmetree/common`, and the runtime's types stay in `@semmetree/types`.

## Before

| model | declared in | read by |
|---|---|---|
| rule | codegen's `src/types/rule.ts`, with the three files it imports (`rule-types.ts`, `spacing.ts`, `rule-annotations-brand.ts`) | the DSL, the compiler, the emitters and the bindings, through about 425 import lines; tools, through `codegen-surface.ts`; tree-sitter's CLI when it runs a grammar, since the DSL imports `sym` from `rule.ts` |
| node | the classes (`AssembledNonterminal` and the rest) in `compiler/model/node-map.ts`; the `NodeMap` interface in `compiler/types.ts` | the compiler and the emitters; tools, by relative path into codegen's source |
| DSL | codegen's `grammar-shapes/grammar-json.ts`, which imports nothing, and the DSL's other types beside it | the grammar files (`packages/<grammar>/grammar.smtree.ts`), by relative path into codegen's source; codegen's DSL |
| tooling: the record | by hand, four times: the writer's `SerializedNodeModel` (`emitters/node-model.ts`); `NodeModelRecord` with its node, slot and value types (`bindings/input.ts`); `ModelNode` and `ModelSlot` (`bindings/facts.ts`, partly the bindings' own view); `ParsedNodeModel` (`tools/src/validate/common.ts`) | the bindings, the validators, the tests |
| tooling: the other outputs | beside their producers in codegen: `Body` (`emitters/render-body.ts`), `GrammarDiagnostic` (`types/diagnostics.ts`), and the rest; some readers keep a copy of their own | tools, by relative path: `codegen-surface.ts` re-exports 24 codegen types that way, among them codegen's phase and loader types |
| shared | `@semmetree/common`'s `error-kind.ts`, `delimiter.ts`, `blank-arm.ts` and `arms.ts`; `Multiplicity` in codegen's `rule.ts`, which the rule-library change moves to `@semmetree/common` | codegen, through `@semmetree/common`'s subpaths; the runtime; generated code, which imports them from `@semmetree/common` |

What bears on the design:
- **The node model's classes can't leave the compiler.** At run time `node-map.ts` loads 113 files, including 50 of the DSL's 68 and 45 of the compiler's 75 (measured with `scripts/module-closure.ts::moduleClosure`).
- **The record's sentence today:** one serializer writes every field and every getter that takes no argument (metadata spec §4). Applied to the node map, that would write its rule trees, which §1 keeps out of the record. Applied to the classes, it would add every internal member to the record.
- **The emitters' pinned type program** (`tsconfig.pinned-types.json`, 594 files) reads a large part of codegen as the emitter package's own files, including the DSL, the compiler and the rule types. It also reads `@semmetree/types` and `@semmetree/common` from the pinned build. Any other `@semmetree/*` file outside the pin is an escape, unless it's an admitted input that imports nothing (`bootstrap/pinned-types.ts::pinnedTypeEscapes`).
- **`@semmetree/common` is published.** The published guard (`tools/src/scripts/published-shape.ts`) refuses a published package that depends on a private one. It packs each published library, compares its published exports with its workspace exports, and lets a library keep workspace-only subpaths, as common keeps `./testing`.

## Goals

1. Each model fact has one declaration, in `@semmetree/model`, and every package that reads it imports it from there. The runtime reads a shared fact through `@semmetree/common`'s forward.
2. No package reaches into another package's source for a model type, or for a helper whose imports stay inside the model.
3. The record is the node model's declared shapes written out. The writer and every TypeScript reader use the shapes' types.

## Non-goals

- The node model's classes leaving the compiler.
- The runtime's own code and types: they keep their homes in `@semmetree/common` and `@semmetree/types`.
- Rust's readers of the record (the parity test's structs). A TypeScript package can't reach them.
- The DSL's functions (`dsl/dsl-authoring.ts` and the verbs), which the grammar files import from codegen's source. The DSL model is its types.
- `codegen-surface.ts`'s entries for codegen's phases and loaders, and the types those return.

## Anti-goals

- Code only the runtime runs, or a type only the runtime uses, in `@semmetree/model`.
- A published package depending on a private one, and a published export of `@semmetree/model` other than a module `@semmetree/common` forwards.
- A re-export that leaves a second import path for a moved declaration, except `@semmetree/common`'s forwards. Codegen and tools import a shared fact from the model, never through common.
- A record member that no declared shape declares, and a record type written anywhere but the shapes.
- A function in `@semmetree/model` whose imports reach outside the model and `@semmetree/types`.
- A grammar file or layer file importing the rule model. They import only the DSL model's modules (the rule-type research, the user's decision of 2026-07-03).
- A generated output changing, except `node-model.json5`, whose keys follow the shapes.

## Approaches

| | A: one package, record declared there | B: package for the facts, record derived | C: `@semmetree/types` takes them |
|---|---|---|---|
| where the facts go | **`@semmetree/model`** | **`@semmetree/model`** | `@semmetree/types`, which would then ship JavaScript |
| the record's shapes | declared in `@semmetree/model`, implemented by each class: each member appears twice | **derived from the classes by one mapped type: each member appears once** | declared in `@semmetree/types`, implemented by each class: each member appears twice |
| a published package can read the record | **yes** | no | **yes** |

The user first picked B. The scope question then moved the node model into the package. The node model's classes can't follow it there (above), so the user picked (a): the package declares the node model's shapes, and the classes implement them. For the node model that is A's shape. B's derivation survives in one place: the record's types are derived from the shapes, so nothing restates the record by hand.

## The end state

Which package depends on which (an arrow points at the package depended on). A grammar file reads the DSL model's types too; the grammar packages' runtime reads only `@semmetree/common` and `@semmetree/types`.

```mermaid
graph LR
  common["@semmetree/common (published)"] --> model["@semmetree/model (published: the forwarded modules)"]
  model --> types["@semmetree/types"]
  common --> types
  codegen["@semmetree/codegen (private)"] --> model
  codegen --> common
  codegen --> types
  tools["@semmetree/tools (private)"] --> model
  tools --> codegen
```

### `@semmetree/model`

- A published package at `packages/model`. Its published exports are the modules `@semmetree/common` forwards and the three it uses itself (`path-facts`, `portable-forms`, `portable-seats`); every other module is a workspace-only export, as common's `./testing` is. It depends on `@semmetree/types` only, since `@semmetree/common` depends on it.
- One export per module, and no index module, so a reader loads only the module it names.
- Its workspace exports resolve to each module's `.ts` source, and its published exports to the built output, as `@semmetree/common`'s do. Tree-sitter's CLI loads the rule and DSL models when it runs a grammar, with Node stripping the types, so every module uses erasable syntax only.
- **The pinned type check reads `@semmetree/model` from the workspace for codegen's imports,** as it reads the emitter package's own files: `pinnedTypeEscapes`' local rule names both, and `pinnedTypePaths` leaves the model out. Once a pinned checkout holds the model, the pinned build builds it before `@semmetree/common`, and the pinned common's forwards read that pinned copy. The shared modules hold plain types and values, so the two copies compare by structure.

### The shared facts

- A declaration that both codegen and the runtime use moves to the model, under its module's file name (`error-kind.ts`, `delimiter.ts`, `blank-arm.ts`, `arms.ts`, `multiplicity.ts`). A module that also holds code only the runtime runs splits: the shared declarations move, and the runtime's code stays in common's module, beside the forward.
- `@semmetree/common` forwards each moved declaration from the subpath that exports it today. Common's published exports don't change, and neither do generated code's imports.
- Codegen and tools import a shared fact from the model.
- `Multiplicity` moves with the shared facts if the rule-library change has declared it in `@semmetree/common` by then. Otherwise it moves with the node model's part, if the rule-library change is on master when that part starts, since the value shape names it; failing both, it moves with the rule model, and the value shape types it as a string until then. It never has two declarations.

### The rule model

- `rule.ts`, `rule-types.ts`, `spacing.ts` and `rule-annotations-brand.ts` move from codegen's `src/types/`, under the same file names, with every function in them: each imports only the rule model.
- The rule model imports `Multiplicity` from the model. Every other declaration and re-export of it goes.
- `diagnostics.ts`, `ir.ts`, `parsekind-collisions.ts` and `runtime-shapes.ts` aren't the rule model. The grammar diagnostics' types in `diagnostics.ts` (`GrammarDiagnostic`, with `Diagnostic` and `Severity`) are the tooling model's (below); the helpers' census sorts the rest.
- Each import of the rule-type constants keeps its `// @rule-type-consts` tag.

### The helpers tools reaches for

- A function tools imports from codegen's source, through `codegen-surface.ts` or by relative path, moves to the model when everything it imports, transitively, is in the model or `@semmetree/types`. A function that imports a Node module, a loader or a phase stays. A declaration of the function's own module that qualifies by the same test moves with it; one in another codegen module keeps the function where it is. A constant tools reads qualifies by the same test, as a fact two packages share (the user's "anything that tools may reach into coding for").
- A module moves whole when every function in it qualifies. Otherwise only the qualifying functions move, with the declarations they need.
- The census runs after the rule model has moved, since most of these helpers read rules.

### The node model and the record

- **The shapes.** The package declares the shapes of the node map, a node, a slot and a value. A shape declares today's record keys, under the classes' member names (the metadata spec's rename). It also declares every fact a reader of the record reads or works out again today, such as `parseNodeModel`'s rebuilt `flagTokens`, `delimiterFacets`, `slotDefaults`, `relaxes`, `factorySlots` and `isLeafKind`. The record's readers are the bindings, the validators, the tests, the Rust parity test and CI's `built-text.mjs`. A shape names a shared fact from the model.
- **The classes implement the shapes.** Codegen's node-model classes implement them, and its `NodeMap` interface extends the map's shape, so a class that drifts from its shape fails to type-check. A class keeps every other member to itself.
- **The record.** One mapped type turns each shape into its written-out form, which keeps today's names: `NodeModelRecord`, `NodeModelNode`, `NodeModelSlot`, `NodeModelValue`, `NodeModelAlias`, `NodeModelEntry`. A reference to another node is written as its kind name, and a collection of them as their kind names sorted; a `Set` as an array of its written values sorted; a `Map` as an object with its keys sorted, or as an array of its values sorted by key when each value carries its own key (a node carries its kind); and a `RegExp` as its source. So the written form alone sorts, by type, what has no order of its own. A member whose value is false, undefined or empty isn't written, and its shape types it as optional. A union of value forms writes its tag, as a value's `kind` does.
- **The serializer** writes each shape's members from the class instance, and nothing else. Filtering is the class getters' work, and a getter keeps the order the model holds, which emitters read; a getter that sorted would reorder generated output. The serializer only writes, and the written form's rules above are its only sorting. This replaces the metadata spec's sentences on the record (§4, "The record"): there is no exclusions list, because a member the shape doesn't declare isn't written. Rule trees stay out by §1.
- **The readers.** The bindings, the validators and the tests import the record's types from `@semmetree/model`. The writer's `SerializedNodeModel` and every hand-written copy go. `bindings/facts.ts`' `ModelNode` and `ModelSlot`, and the validators' loaded model, keep only the facts they add on top of the record's types.

### The DSL model

- The authoring DSL's types move to the model, in modules of their own: `grammar-json.ts` (the authoring rule shapes, `AuthoringRule`, `GrammarRule` and `GrammarJson`), and the DSL's other declared types the census finds.
- The grammar files and the layer files import them from `@semmetree/model`, not by relative path into codegen's source. They import no module of the rule model.
- The DSL's functions stay in codegen (non-goals).

### The tooling model's other types

- The types of codegen's other outputs that tools reads move into the package: the render bodies, the grammar diagnostics, and the rest the census sorts in. Their producers in codegen import them from the package, and a reader's own copy goes.
- A tooling type moves with every codegen type it names. A tooling type that names a rule type moves with the rule model: `GrammarDiagnostic` names `Rule` and `RuleId`.
- The census sorts `codegen-surface.ts`'s 24 type re-exports into the tooling model and codegen's own phase and loader types. The phase and loader types stay with `codegen-surface.ts`'s other entries. So does a type that a codegen function returns but no file holds, such as the generated id tables.

### The rest of the repo

- The root `tsconfig.json` gains `@semmetree/model`'s paths, and the compiler's TS project (`tsconfig.compiler.json`) lists `../model/src`.
- The published guard (`published-shape.ts`) packs `@semmetree/model` with the other published libraries, and checks that its published subpaths are exactly the modules `@semmetree/common` forwards.
- The pinned build (`bootstrap.ts::bootstrapSteps`) builds `packages/model` before `packages/common` when the pinned checkout holds it.
- The glossary covers `packages/model/src/`, through `GLOSSARY_TREES`, the tree list in `CLAUDE.md`, and a new `docs/glossary/packages-model-src.md`. Each moved declaration's entry moves with `doc_entry rekey`.

## API changes

The user approved these with the amendment ("Forwarded modules only"):
- `@semmetree/model` is a new package. Its published subpaths are the modules `@semmetree/common` forwards, and its other subpaths are workspace-only.
- `@semmetree/common`'s published exports don't change: each moved declaration stays exported from its subpath, as a forward.
- `node-model.json5`'s keys become the shapes' member names. The metadata spec had already renamed them to the classes' member names.

## Order

Four parts, each its own PR, each gated as the coding standards require:
1. **The package, the shared facts, and the tooling model's types other than the record, those that name the record's types, and those that name a rule type.** It sets up the package, its publishing, its paths, the pinned check's rule, the pinned build and the glossary. A tooling type that names the record's types moves in part 2, once they exist.
2. **The node model's shapes and the record.** It replaces the metadata plan's serializer and reader tasks, and comes after the rule model part if a shape needs a rule type (the census says which).
3. **The DSL model.** Its types import nothing from the rule model, so it needs only the package.
4. **The rule model, with the tooling types that name a rule type, then the helpers tools reaches for.** The import sweep touches about 425 lines across codegen, so brainstorm schedules it for a time when few codegen branches are open. Each branch still open afterwards merges master, resolving import lines only.

## Verification

- **Regeneration is byte-identical** in every part, except `node-model.json5` in part 2. In that file every key the shapes rename reappears under its new name; the members the census adds are written and empty members are not; an unordered collection is written sorted; and one value changes, python `string`'s `delimiterPreference`, which writes its facet slot whole (the user, 2026-12-11: "Accept class form"). No other value changes. `semmetree validate history` is +0 −0 on every grammar, and the unit suite and CI's cargo tests pass.
- **The pinned type check passes** with the model package's files read as local. Its red cases still fail: a package that is in neither the pin nor the local rule is still an escape.
- **The published guard passes** with `@semmetree/model` packed. Its published subpaths are exactly common's forwards, and the consumer's smoke test still creates an engine, parses and renders from the installed packages.
- **Guards, as tests:**
  - `@semmetree/model`'s manifest depends on no package but `@semmetree/types`;
  - no published package depends on a private one (`check:published`);
  - no module re-exports a `@semmetree/model` declaration, except `@semmetree/common`'s forwards;
  - codegen and tools import no shared fact through `@semmetree/common`;
  - `codegen-surface.ts` names no tooling-model type;
  - no grammar file or layer file imports the rule model.
- **Part 2:** each node-model class implements its shape. For python's model, the serializer writes exactly each shape's members.

## Calls made here, for review

1. `@semmetree/model` is private and depends on `@semmetree/common` and `@semmetree/types`, and the pinned type check reads it as local, like codegen's own files. **Amended by the user:** it is published, with only the forwarded modules, and depends on `@semmetree/types` only. The pinned check still reads it from the workspace for codegen's imports.
2. One export per module, and no index module.
3. From codegen's `src/types/`, only `rule.ts` and the three files it imports move. **Amended by the user:** the tree-walking functions move with `rule.ts`, since they import only the rule model.
4. A shape declares today's record keys and what the record's readers read or work out again, not every class member. That answers the two questions implement stopped on: the node map's record is its shape, and class members no reader reads stay out.
5. The record's written-out types keep today's `NodeModel*` names, and the serializer writes only declared members, with no exclusions list.
6. Three PRs, in the order above. **Amended by the user:** four, with the DSL model third.

## Calls made with the plan

Brainstorm, 2026-12-11, while writing the plan; the user approved them with the plan the same day ("Approve"):
1. **The tooling model's files.** "What codegen writes" is read as the files codegen writes under a grammar's `.smtree/`, and "tools reads" as any package other than codegen reading one. The census takes its tooling rows from those files.
2. **The generated id tables stay in codegen.** The first draft listed them as tooling model, but they are a loader's result that holds the built parser, and no file holds that type.
3. **The grammar diagnostics move with the rule model.** `GrammarDiagnostic` names `Rule` and `RuleId`, and the package can't import codegen. So it moves in the rule model's part, the last, and that part's schedule stays as it was.

## Left to the builder

- **The censuses** list every declaration in scope, its readers and its destination under the rules above: the tooling files, the shared facts, each shape's members, the DSL model, and the helpers tools reaches for. Their counts replace this spec's "about". Their inputs and sorts are in the model package plan's census tasks.
- **The shapes' names.** They come from words the node model already uses. A name that would need a new word comes back to the user.
- **The package's configuration,** following `@semmetree/common`'s workspace and published setup.
