# The Model Package Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One package, `@sittir/model`, declares the rule, node, DSL and tooling models and the facts codegen shares with the runtime, once. Every package that reads one of them imports it from there, and the runtime reads a shared fact through `@sittir/common`'s forward.

**Architecture:**
- **Part 1** creates `packages/model`, published with only the modules `@sittir/common` forwards. It teaches the pinned type check and the pinned build about the package, moves the shared facts there with common forwarding them, and moves the tooling model's types: the types of the files codegen writes that another package reads, except the record and the types that name a rule type.
- **Part 2** declares the node model's shapes. The node-model classes implement them, the serializer writes their members, and the record's types are the shapes written out. It replaces the metadata plan's Tasks 18–19.
- **Part 3** moves the DSL model, the authoring DSL's own types. The grammar files then import it from the package instead of reaching into codegen's source.
- **Part 4** moves the rule model, with the tooling types that name a rule type. Then it moves the helpers tools reaches for whose imports stay inside the model.

**Tech Stack:** TypeScript (ESM, erasable syntax only, `.ts` imports), the pnpm workspace with published exports, tsrs, vitest, tsx, the pinned type check (`bootstrap/pinned-types.ts`), the published guard (`tools/src/scripts/published-shape.ts`), Infigraph's `doc_entry rekey`, and the lsp-refactor skill for moves.

**Spec:** `docs/superpowers/specs/2026-12-11-model-package-design.md` (approved by the user, 2026-12-11, and amended by the user the same day).

**Status:** approved by the user, 2026-12-11 ("Approve"), and revised the same day for the user's amendment to the spec; Part 1 done (Tasks 1–5) and merged as 9235a427d. Part 2's census (Task 6) is reviewed, its rows ruled under "Task 6 notes", Tasks 6–10 are done and Part 2 is merged as 0545eef23 (2026-12-12, the user: "Merge when green"); Part 3: Task 11 is reviewed and Task 12 is done on its branch (the types of the authoring DSL that grammar files import moved; `path-type.ts` and the 12 placeholder interfaces stay in codegen, as the Task 11 notes record); Part 4 is done on its branch (Tasks 14–16: the rule model and the helpers tools reaches for moved; the helper modules landed in one commit, since the pre-commit hook needs a local generation for each commit that touches codegen's source). The first pin bump after Part 1 still owes Review Focus item 2's check. Executor: `sittir-implement`, all four parts in order, after its metadata Tasks 16–17 PR (the user, 2026-12-11: "Implement all three", given when the plan had three parts). Each part is one PR. `@sittir/codegen` and `@sittir/cli` are private on master as of 8a7ece38a, so Part 1 can start. Part 4 starts once the rule-library change has landed on master, at a time brainstorm names, when few codegen branches are open. Part 1 moved the shared facts, `render-bodies.json`'s types and `resolutions.json`'s types, and left the portable node model's type to Part 2 (see Task 1 notes). The pinned build lists its steps once the checkout exists, since whether the pin holds the model is read from it. The pinned type check no longer admits `@sittir/common`'s `arms.ts`, which nothing reads from the workspace once codegen imports it from the model. After Part 2 merges, implement starts the emitters plan, and Part 3 fits in between its tasks (the user, 2026-12-11: "After model Part 2"). The pinned type check treats a workspace model file that a file inside the pin imports as an escape.

## Global Constraints

- `@sittir/model` is a published package at `packages/model`. Its published exports are only the modules `@sittir/common` forwards, and every other module is a workspace-only export. Its manifest depends on `@sittir/types` and on no other package.
- One export per module, and no index module. Workspace exports resolve to the module's `.ts` source, and published exports to the built output, as `@sittir/common`'s do. Every module uses erasable syntax only.
- Each module keeps the file name of the module its declarations came from.
- No module re-exports a declaration of the package, except `@sittir/common`'s forwards of the shared facts. Codegen and tools import a shared fact from the model, never through common.
- No code that only the runtime runs, no type that only the runtime uses, and no function whose imports reach outside the model and `@sittir/types` goes into the package.
- `@sittir/common`'s published exports don't change.
- Generated output is byte-identical, except `packages/*/.sittir/node-model.json5` in Part 2, which changes only as the spec's regeneration rule lists, and in Part 3 the eight generated `grammar-shape.<g>.ts` files' import of `GrammarJson`, which moves to the DSL model.
- Hand-written source in `packages/model/src/` carries no comments. Each moved declaration's glossary entry moves with `doc_entry rekey`, and a new exported declaration gets its entry in `docs/glossary/packages-model-src.md` in the same PR.
- Names come from words the model already uses. A name that needs a new word goes to the user, through brainstorm.
- Comments, glossary entries and commit messages cite no PR, task or plan number.
- Each part gates once, at its final head: targeted probes, `sittir validate history` +0 −0 on every grammar, and the full unit suite, with any new failure isolated by stash-and-rerun. Intermediate commits run the checks their steps name.

## Review Focus

1. **The published packages install and run together.** A consumer installs `@sittir/common` with the `@sittir/model` it now depends on. Expected: the published guard's smoke test creates an engine, parses and renders, and every published subpath imports. Pinned by Task 3, Step 6.
2. **The first pin bump after Part 1.** Expected: the pinned build builds the model before common, and the pinned type check passes with pinned common's forwards reading the pinned model while codegen reads the workspace's. Pinned by Task 2's `bootstrapSteps` test; the pin bump itself proves the rest, and Part 1's PR body says so.
3. **Tree-sitter's CLI loads the DSL and rule models through the workspace link.** `.sittir/grammar.js` runs the grammar file and the DSL with Node stripping the types. Expected: Node resolves `@sittir/model/…` to the source, strips it, and `tree-sitter generate` writes what it wrote before. Pinned by Task 12, Step 4, and Task 14, Step 5.
4. **A class member whose written form differs from its type:** a `Set`, a `Map`, a node reference or a `RegExp`. Expected: the record holds the form the written-out type names. Pinned by Task 8's serializer test.
5. **A reader outside TypeScript** (the Rust parity test, CI's `built-text.mjs`) that reads a renamed key. Expected: it reads the new name. Pinned by Task 8, Step 4.

---

## Part 1: The package, the shared facts, and the tooling model's files

### Task 1: The census of the tooling model and the shared facts

**Files:**
- None. The census goes to brainstorm, who records it under "Task 1 notes" at the end of this plan, on master.

The census lists, for each input, the declaration (file and line), its readers outside its own package, and its sort.

**Inputs:**
1. Each data file codegen writes under `packages/<grammar>/.sittir/`, except `node-model.json5`: `grammar-diagnostics.json`, `join-seams.json`, `node-model-portable.json5`, `parser.json`, `render-bodies.json`, `resolutions.json`, `seam-census.json` and `upstream.json`. For each file, it lists the writer, the type the file is written with, and each reader outside codegen (TypeScript, Rust, CI scripts, tests), with that reader's own copy of the type, if it has one.
2. Each of `packages/tools/src/codegen-surface.ts`'s 24 type re-exports.
3. Each type that a module outside codegen imports from codegen's source by relative path.
4. Each declaration that codegen imports from `@sittir/common`, with whether the runtime uses it too: common's own code, generated code, or a grammar package's runtime. A declaration only tools imports is tools using the runtime, and stays in common.

**Sorts,** one per declaration:
- **Shared, Part 1:** a declaration of input 4. It moves to the model, and common forwards it from the subpath that exports it today.
- **Stays in common:** a declaration of common's that only the runtime uses. A module that holds both kinds splits.
- **Tooling, Part 1:** the type of a file in input 1 that a package other than codegen reads, with every codegen declaration it names.
- **Tooling, Part 4:** the same, when the declaration, or one it names, is a rule type.
- **Node model, Part 2:** the node map, a node, a slot or a value, and the facts the record's readers rebuild.
- **Stays in codegen:** a type that only a codegen function returns or takes (a phase or loader type), or the type of a file that only codegen reads.
- **Stop for review:** a tooling declaration that names a loaded parser, a tree-sitter type, a function or a node-model class.

**Rows brainstorm has settled.** The census confirms these and doesn't sort them again:

| declaration | declared in | sort |
|---|---|---|
| `ERROR_KIND_ID`, `ERROR_KIND_NAME` | `common/src/error-kind.ts` | shared, Part 1 |
| `Delimiter` | `common/src/delimiter.ts` | shared, Part 1 |
| `BLANK_KIND_ID` | `common/src/blank-arm.ts` | shared, Part 1; the census sorts `blankArmStored` and `blankArmRead` |
| `armsDiffer`, `armsRequireSlot` | `common/src/arms.ts` | shared, Part 1 |
| `Multiplicity` | codegen's `types/rule.ts` on master; the rule-library change moves it to `@sittir/common` | shared, Part 1, if it's declared in `@sittir/common` on master when Part 1 starts; otherwise it moves in Part 4 |
| `Body`, `BodyNode`, `TextNode`, `SlotNode`, `SpaceNode`, `AdjacentNode`, `SeamNode`, `WordSeamNode`, `IndentNode`, `DedentNode`, `TokenSeamNode`, `IfArm`, `IfNode`, `RepeatNode` | `emitters/render-body.ts` | tooling, Part 1: `render-bodies.json`, read by `tools/src/validate/render-bodies.ts` |
| `JoinArm` | `compiler/model/join-seams/index.ts` | tooling, Part 1, with `TextNode` and `SlotNode`, which name it |
| `GrammarDiagnostic`, `Diagnostic`, `Severity` | `types/diagnostics.ts` | tooling, Part 4: `grammar-diagnostics.json`, and `GrammarDiagnostic` names `Rule` and `RuleId` |
| `GeneratedIdTables` | `dsl/symbol-table.ts` | stays: a loader's result, which holds the built parser |
| `ParserLanguage`, `ParsedTree`, `TreeParser`, `RawNodeEntry`, `LlvmTool`; `RawGrammar`, `LinkedGrammar`, `SimplifiedGrammar`, `AssembledNodeMap`, `Compilation` | `engine-loader.ts`, `validate/node-types-loader.ts`, `scripts/native-binary-freshness.ts`; the phases' signatures | stay: loader and phase types |
| `NodeMap`, `AssembledNode`, `DelimiterFacetRole`, `SerializedNodeModel`, `FactoryShape`, `FactorySlotMeta`, `PolymorphVariantDescriptor`, `PolymorphVariantMap` | `compiler/`, `emitters/`, `polymorph-variant.ts` | node model, Part 2 |

- [x] **Step 1: Write the census**, with the inputs and sorts above.
- [x] **Step 2: Send it to `sittir-brainstorm` and stop.** Brainstorm reviews it, takes any sort in question to the user, and records it. Tasks 3–4 move what it sorts into Part 1.

### Task 2: The pinned type check and the pinned build know the model

**Files:**
- Modify: `packages/codegen/src/bootstrap/pinned-types.ts`. `pinnedTypeEscapes`' local rule also admits a file that `@sittir/model` owns, when tsc's reason is an import of a `@sittir/model/` specifier or a relative import. The package's name is one exported constant, here.
- Modify: `packages/codegen/src/bootstrap/bootstrap.ts`. `pinnedTypePaths` leaves out the package that constant names. `bootstrapSteps` builds `packages/model` before `packages/common` when the pinned checkout holds `packages/model/package.json`.
- Test: `packages/codegen/src/bootstrap/__tests__/pinned-types.test.ts`, `packages/codegen/src/bootstrap/__tests__/bootstrap.test.ts`.

- [x] **Step 1: Write the failing tests,** with the existing tests' checkout fixtures:
  - `pinnedTypeEscapes` returns no escape for `<checkout>/packages/model/src/render-body.ts`, listed as `Imported via '@sittir/model/render-body' from file '<checkout>/packages/codegen/src/emitters/render-body.ts'`. It returns none for a model file that another model file imports by a relative path.
  - It still returns an escape for a file of another `@sittir/*` package outside the pin, imported by its package specifier.
  - `pinnedTypePaths`, over a checkout whose `packages/model/package.json` names `@sittir/model` with an existing `types` target, has no `@sittir/model` key, and still maps the other packages.
  - `bootstrapSteps` over a checkout with `packages/model/package.json` builds `packages/model` before `packages/common`. Over a checkout without it, its steps are today's.
- [x] **Step 2: Run them, and see the first, third and fourth fail.**
  Run: `pnpm exec vitest run packages/codegen/src/bootstrap`
- [x] **Step 3: Implement the three changes.**
- [x] **Step 4: Run the tests and the pinned check.**
  Run: `pnpm exec vitest run packages/codegen/src/bootstrap && pnpm run type-check:pinned-types`
  Expected: green.
- [x] **Step 5: Commit**
  ```bash
  git commit -m "fix(bootstrap): the pinned type check reads @sittir/model from the workspace, and the pinned build builds it"
  ```

### Task 3: The package, with the shared facts

**Files:**
- Create: `packages/model/package.json`, as `@sittir/common`'s:
  - name `@sittir/model`, common's `version`, `license`, `repository` (with `"directory": "packages/model"`), `engines`, `"type": "module"` and `"files": ["dist"]`;
  - scripts `build` (`tsrs --build tsconfig.build.json`), `type-check` (`tsrs --noEmit`) and `clean`;
  - the dependency `"@sittir/types": "workspace:*"`, and no other;
  - `exports`: one entry per module, each `{ "types": "./src/<m>.ts", "import": "./src/<m>.ts", "default": "./src/<m>.ts" }`;
  - `publishConfig.exports`: one entry per module common forwards, each `{ "types": "./dist/<m>.d.ts", "import": "./dist/<m>.js", "default": "./dist/<m>.js" }`.
- Create: `packages/model/tsconfig.json` and `packages/model/tsconfig.build.json`, as common's. The build config references types' only.
- Create: `packages/model/src/error-kind.ts`, `delimiter.ts`, `blank-arm.ts`, `arms.ts`, and `multiplicity.ts` when Task 1's row says so, with the declarations Task 1 sorts as shared, moved.
- Modify: each of those modules in `packages/common/src`. It forwards the moved declarations (`export { … } from '@sittir/model/<m>'`) and keeps what stays in common.
- Modify the repo's configuration:
  - `tsconfig.json`: paths gain `"@sittir/model/*": ["./packages/model/src/*.ts"]`, and the references gain `./packages/model/tsconfig.build.json`, after types' and before common's;
  - `packages/common/tsconfig.build.json`, `packages/codegen/tsconfig.build.json` and `packages/tools/tsconfig.build.json`: a reference to `../model/tsconfig.build.json`;
  - `packages/codegen/tsconfig.compiler.json`: `include` gains `../model/src`;
  - `packages/common/package.json`, `packages/codegen/package.json` and `packages/tools/package.json`: the dependency `"@sittir/model": "workspace:*"`;
  - `pnpm-lock.yaml`, from `pnpm install`;
  - `packages/tools/src/scripts/published-shape.ts`: `LIBRARIES` gains `model`, before `common`. Model's workspace-only subpaths are its subpaths that common doesn't forward, worked out from common's source, not listed by hand. A published subpath of the model that common doesn't forward is a gap;
  - `rules/comment-audit.yml`: `files` gains `packages/model/src/**`;
  - `packages/tools/src/validate/glossary-keys.ts`: `GLOSSARY_TREES` gains `packages/model/src`;
  - `CLAUDE.md`: the trees the glossary covers gain `packages/model/src/`.
- Modify: each import of a shared fact in codegen and tools (`find_all_references` on each declaration), to `@sittir/model/<m>`. Generated code keeps importing from `@sittir/common`.
- Create: `docs/glossary/packages-model-src.md`, with the module entries and the moved entries.
- Test: Create `packages/tools/tests/model-package.test.ts`.

**Interfaces:**
- Produces: `@sittir/model/error-kind`, `@sittir/model/delimiter`, `@sittir/model/blank-arm`, `@sittir/model/arms` and, when moved here, `@sittir/model/multiplicity`, exporting the moved declarations under their current names.

- [x] **Step 1: Write the failing guards** in `model-package.test.ts`:
  - `packages/model/package.json` isn't private. Its `dependencies` are exactly `@sittir/types`, and no other `@sittir/*` package is in any of its dependency fields.
  - No `.ts` module under `packages/*/src`, `packages/*/tests` or `packages/*/scripts` re-exports a declaration that a `packages/model/src` module declares, except a `packages/common/src` module forwarding from a subpath in the model's `publishConfig.exports`. A re-export is an `export … from` naming `@sittir/model/…` or a model file by relative path, or an `export` list that names a binding imported from either.
  - No module under `packages/codegen` or `packages/tools` imports a declaration through `@sittir/common` that a `packages/model/src` module declares.
  - `packages/tools/src/codegen-surface.ts` re-exports no type that a `packages/model/src` module declares.
- [x] **Step 2: Run it, and see the manifest guard fail.**
  Run: `pnpm exec vitest run packages/tools/tests/model-package.test.ts`
- [x] **Step 3: Create the package and its configuration, and run `pnpm install`.**
- [x] **Step 4: Move the shared declarations.** Common forwards them, and codegen and tools import them from the model.
- [x] **Step 5: Move the glossary entries** with `doc_entry rekey` (for example, `packages/common/src/error-kind.ts::ERROR_KIND_ID` becomes `packages/model/src/error-kind.ts::ERROR_KIND_ID`) into `docs/glossary/packages-model-src.md`.
- [x] **Step 6: Run the checks.**
  Run: `pnpm exec vitest run packages/tools/tests/model-package.test.ts packages/codegen && pnpm run type-check && pnpm run type-check:pinned-types && pnpm run check:published && pnpm run lint && pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`
  Expected: green; the published guard packs the model and its smoke test passes; the count of undocumented declarations doesn't rise.
- [x] **Step 7: Prove the published guard once.** Add a `publishConfig.exports` entry for a model module that common doesn't forward, run `pnpm run check:published`, see it report the gap, and revert.
- [x] **Step 8: Commit**
  ```bash
  git commit -m "feat(model): @sittir/model holds the facts codegen shares with the runtime, and @sittir/common forwards them"
  ```

### Task 4: The tooling model's files

**Files:**
- Create: `packages/model/src/render-body.ts`, with Task 1's `Body` and `JoinArm` rows, as a workspace-only export. Then a module for each other row Task 1 sorts as tooling, Part 1, each a workspace-only export.
- Modify: each importer; the codegen module the declarations leave; `codegen-surface.ts`, where `RenderBody` goes and its readers import `Body`; and each reader's own copy of a type, which goes. A copy that adds facts keeps only what it adds, over the model's type.
- Modify: `docs/glossary/packages-model-src.md` (the rekeyed entries).

**Interfaces:**
- Produces: `@sittir/model/render-body`, exporting Task 1's first two tooling rows under their current names, and a workspace-only module per other Part 1 tooling row.

- [x] **Step 1: Move one module's declarations, and remove its readers' copies.**
- [x] **Step 2: Run the checks.**
  Run: `pnpm run type-check && pnpm run type-check:pinned-types && pnpm run check:published && pnpm exec vitest run packages/tools/tests/model-package.test.ts`, then the readers' tests the census names.
  Expected: green.
- [x] **Step 3: Commit, and repeat from Step 1 for the next module.**
  ```bash
  git commit -m "refactor(model): <file>'s type has one declaration, in @sittir/model"
  ```

### Task 5: Part 1's gate and PR

- [x] **Step 1: Regenerate and compare.**
  Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates`
  Expected: no change.
- [x] **Step 2: Validate.**
  Run: `pnpm run validate:native && pnpm run validate:history`
  Expected: +0 −0 on every grammar.
- [x] **Step 3: Run the unit suite.**
  Run: `pnpm test`
  Expected: the base's failures only. A new failure is isolated by stash-and-rerun before it is accepted.
- [x] **Step 4: Run Codex's adversarial review.** Its findings and their dispositions go in the PR body.
- [x] **Step 5: Open the PR.** Its body lists the census rows it moved and the gate's numbers. It also says that the first pin bump after it lands must show the pinned build building the model and the pinned type check passing. Tick Tasks 1–5 and the Status line, and report to brainstorm.

## Part 2: The node model's shapes and the record

This part replaces the metadata plan's Tasks 18–19. It starts once Part 1 has merged. A shape names a shared fact from the model.

### Task 6: The shapes' census

**Files:**
- None. The census goes to brainstorm, who records it under "Task 6 notes" at the end of this plan, on master.

**Inputs:**
- The record's keys today, as `emitters/node-model.ts` writes them, each with the class member that holds it (the metadata spec's rename).
- Every fact a reader of the record reads, or works out again:
  - `bindings/input.ts` and `bindings/facts.ts`;
  - `tools/src/validate/common.ts`: `parseNodeModel`'s rebuilt `flagTokens`, `delimiterFacets`, `slotDefaults`, `relaxes`, `factorySlots` and `isLeafKind`;
  - `emitters/node-model-read.ts`;
  - the tests that read the file;
  - `rust/crates/sittir-parity-tests/tests/read_census.rs` and `scripts/ci/paired-refs/built-text.mjs`.

**For each member,** the census lists:
- its shape: the map, a node, a slot or a value;
- the classes that hold it, and its type there;
- its written form: a node reference as its kind name, a `Set` as an array, a `Map` as an object, a `RegExp` as its source;
- its readers.

It also proposes the shapes' names, and the name of the mapped type that writes a shape out, from the node model's existing words. `NodeModelRecord`, `NodeModelNode`, `NodeModelSlot`, `NodeModelValue`, `NodeModelAlias` and `NodeModelEntry` keep their names.

- [x] **Step 1: Write the census.**
- [x] **Step 2: Send it to `sittir-brainstorm` and stop.** A name that needs a new word goes to the user.

### Task 7: The shapes, which the classes implement

**Files:**
- Create: `packages/model/src/node-model.ts`, a workspace-only export:
  - the shapes;
  - one key list per shape, checked both ways against the shape's keys at compile time: every entry is a key, and every key is an entry;
  - the mapped type that writes a shape out;
  - the record's types, which are the shapes written out.
- Modify: `compiler/model/node-map.ts`: each node-model class implements its shape.
- Modify: `compiler/types.ts`: `NodeMap` extends the map's shape.
- Modify: `docs/glossary/packages-model-src.md`, with an entry for each new declaration.

**Interfaces:**
- Produces, from `@sittir/model/node-model`: the shapes and key lists Task 6 names; `NodeModelRecord`, `NodeModelNode`, `NodeModelSlot`, `NodeModelValue`, `NodeModelAlias` and `NodeModelEntry`.

- [x] **Step 1: Declare the shapes, their key lists and the record's types.**
- [x] **Step 2: Add the `implements` clauses and `NodeMap`'s `extends`.**
  Run: `pnpm exec tsrs -p packages/codegen/tsconfig.json --noEmit`
  Expected: green.
- [x] **Step 3: Prove the check once.** Change one class member's type to one its shape refuses, see tsrs fail on that class, and revert.
- [x] **Step 4: Commit**
  ```bash
  git commit -m "refactor(model): the node model's shapes, which the node-model classes implement"
  ```

**Status:** done. The shapes are in `node-model.ts`; the member types they name are in `node-model-members.ts` (workspace-only exports). The slot's input is `declaredRequired`, and `required`, `multiple` and `nonEmpty` are its getters. `layout`, `anon` and a value's `name` are stamped with the record facts; `leaf`, `flagTokens`, `slotDefaults`, `spellings`, `leafPattern`, `elementKinds` and the map's `relaxedKeywords` are getters or pass facts. The delimiter facets get no member: the slots' `delimiterRole` carries them. A getter keeps the model's order; what has no order is written sorted (Task 8). The `delimiterPreference` record value's structure change awaits the user.

### Task 8: The serializer writes the shapes' members

**Files:**
- Modify: `emitters/node-model.ts`. One serializer writes each shape's key list from the class instance, each value in its written form. `serializeNode`, `serializeSlot`, `serializeValue` and `SerializedNodeModel` go. No exclusions list is written.
- Modify the readers to the shapes' member names: `bindings/input.ts`, `bindings/facts.ts`, `tools/src/validate/common.ts`, `rust/crates/sittir-parity-tests/tests/read_census.rs`, `scripts/ci/paired-refs/built-text.mjs`, and the tests that read the file (Task 6's list).
- Test: `emitters/__tests__/node-model-serializer.test.ts`.

- [x] **Step 1: Write the failing test.** For python:
  - every key of every written node, slot and value is in its shape's key list;
  - a node's written record equals the serializer's output for its class instance;
  - each value's JSON kind (string, number, boolean, array or object) is the one the written-out type names.
- [x] **Step 2: Run it, and see it fail.**
  Run: `pnpm exec vitest run packages/codegen/src/emitters/__tests__/node-model-serializer.test.ts`
- [x] **Step 3: Write the serializer, and move the readers to the new key names.**
- [x] **Step 4: Run the tests, the Rust parity test and `built-text.mjs`'s test.**
  Run: `pnpm exec vitest run packages/codegen packages/tools && cargo test -p sittir-parity-tests && node --test scripts/ci/paired-refs/built-text.test.mjs`
  Expected: green, and the base's failures only.
- [x] **Step 5: Regenerate, compare and validate.**
  Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
  Expected: only `packages/*/.sittir/node-model.json5` changes, and no row moves. In the record's diff:
  - every removed key comes back under its shape's member name;
  - every added key is a member that Task 6 lists;
  - no value changes under a key that kept its name.

  Any other change is a stop for review.
- [x] **Step 6: Commit**
  ```bash
  git commit -m "refactor(codegen): node-model.json5 is the node model's shapes written out"
  ```

**Status:** done. `exported`, `leaf`, `storageInfo` and `irKey` are optional in the shapes and written only when true or present. `registered` is its own stamped slot fact (the factory map's answer), not `registeredOption`. A delimiter preference writes its facet slot whole. A list's bound element names are read from its written values, since the record's `elementKinds` holds parse kinds. `admitsOnlyWhitespace` is a stamped pattern fact, written by csharp, go and java. The record changes only by the ruled key names, the added and omitted members, three `foldedKinds` orderings and python `string`'s `delimiterPreference` value.

### Task 9: The readers read the record's types and facts

**Files:**
- Modify: `bindings/input.ts`. The record's types come from `@sittir/model/node-model`, and its own declarations of them go.
- Modify: `bindings/facts.ts`. `ModelNode` and `ModelSlot` keep only the facts they add over the record's types.
- Modify: `tools/src/validate/common.ts`. `parseNodeModel` reads the record's facts instead of rebuilding them, and `ParsedNodeModel` and `ParsedModelNode` keep only what they add over the record's types.
- Modify: `emitters/node-model-read.ts`. A helper goes when the record now holds its fact.
- Create: `packages/model/src/node-model-portable.ts`, declaring `PortableNodeModel` (Task 1 notes, ruling 2), with its slot typed as the record's slot; and `packages/model/src/effects.ts`, with `LeadMatch` and `LeadWithin` moved from `dsl/verbs/effects.ts`. Both are workspace-only exports. `emitPortableNodeModel` is typed with `PortableNodeModel`, and the copies go: `PortableModel` and `ModelKind` in the tools tests, and `PortableNodeModel` in `portable-read-entries-unique.test.ts`. If the writer writes slot facts beyond the record's slot (`ModelSlot`'s own), that's a stop for review.
- Test: the tools suite. Every `LoadedNodeModel` table is unchanged, for every grammar with a record.

- [x] **Step 1: Write the comparison.** Before the change, dump every `LoadedNodeModel` table, for every grammar with a record, to a scratch file.
- [x] **Step 2: Move the readers, and declare the portable node model's type.**
- [x] **Step 3: Compare.** Expected: every table is equal, and `node-model-portable.json5` is byte-identical. A difference is a stop for review.
- [x] **Step 4: Run the type check and the suite.**
  Run: `pnpm run type-check && pnpm test`
  Expected: the base's failures only.
- [x] **Step 5: Commit**
  ```bash
  git commit -m "refactor(tools): the record's readers read its types and facts from @sittir/model"
  ```

**Status:** done. The `LoadedNodeModel` tables are equal for all eight grammars except three `folds` orderings and three `factoryFields` entries that were `[]` and are absent; `node-model-portable.json5` is byte-identical. `PortableNodeModel` is declared in `node-model-portable.ts` with the declarations its closure names (`ModelSlot`, `ModelMount`, `SlotStep`, `SlotSelector`, `Adjacent`, `Pin`, `NamespaceLevel`, `ContainerUnwrap`, `ContainerDataSlot`), and `LeadMatch` and `LeadWithin` are in `effects.ts`; the writer is typed with it and the three copies are gone. The portable slot keeps the portable file's own name `storage` for the fact the record calls `storageInfo`: Part 2's byte-identity freezes `node-model-portable.json5`, and the two names unify when a part may change that file. `ModelNode` is the bindings' normalized view (every member filled, null or empty) and shares no member type with the record's node, so it keeps its own declaration.

### Task 10: Part 2's gate and PR

- [x] **Step 1: Run Task 5's Steps 1–4.** The one exception is Step 1's expected output: only `packages/*/.sittir/node-model.json5` changes, as Task 8, Step 5 compared it.
- [x] **Step 2: Open the PR.** Tick Tasks 6–10 and the Status line here, and mark the metadata plan's Tasks 18–19 as replaced by this part. Report to brainstorm.

**Status:** done; Part 2 is open as one PR. The gate ran at the merged head: regen leaves every generated file outside the eight `node-model.json5` unchanged, `validate:native` and `validate:history` pass, the baseline holds against master's (pass 25404, fail 4, both sides), type-check, lint, the suite (1421 files, 21173 tests) and the glossary ratchet are green. Codex's review of the PR raised four findings: the writer resolves slot storage on demand (fixed, with a test red without it), the key lists reject widened arrays and the value variants are proved to list every member (fixed), an alias writes no `kindId` as before (unchanged), and the reader still gives a delimiter facet's factory option its fixed metadata as before (unchanged).

## Part 3: The DSL model

This part starts once Part 2 has merged.

### Task 11: The DSL model's census

**Files:**
- None. The census goes to brainstorm, who records it under "Task 11 notes" at the end of this plan, on master.

**Inputs:**
- Each declaration in codegen's `grammar-shapes/`: `grammar-json.ts`, `path-type.ts`, `enrich-type.ts`, and each grammar's `grammar-shape.<grammar>.ts`, with the module that writes it if it is generated (`emit-grammar-shape.ts`).
- Each type that a grammar file (`packages/<grammar>/grammar.sittir.ts`) or a file it imports from its own package reaches into codegen's source for.

**Sorts,** one per declaration:
- **DSL model:** a type the DSL's authoring surface declares whose imports, transitively, stay inside the DSL model, the model and `@sittir/types`. It moves, in a module with its file's name.
- **Stays in codegen:** a DSL function, or a type only codegen reads.
- **Stop for review:** a DSL type that names a rule-model type, since grammar files never import the rule model; and a generated file, whose writer would then write into the model package.

- [x] **Step 1: Write the census.**
- [x] **Step 2: Send it to `sittir-brainstorm` and stop.**

### Task 12: The DSL model moves

**Files:**
- Create: `packages/model/src/<module>.ts` for each module Task 11 sorts as DSL model, starting with `grammar-json.ts`, each a workspace-only export.
- Modify: each grammar file and each file it imports from its own package, which import the moved types from `@sittir/model/<module>`; codegen's importers; each grammar package's `package.json`, which gains the devDependency `"@sittir/model": "workspace:*"`.
- Modify: `docs/glossary/packages-model-src.md` (the rekeyed entries).
- Test: `packages/tools/tests/model-package.test.ts` gains the guard: no grammar file, and no file it imports from its own package, imports a module of the rule model.

- [x] **Step 1: Write the guard,** and run it. Expected: it passes, since the rule model hasn't moved yet. It stays to hold the line once Part 4 moves the rule model.
- [x] **Step 2: Move the modules, and point their importers at the model.** Run `pnpm install`.
- [x] **Step 3: Run the checks.**
  Run: `pnpm run type-check && pnpm run type-check:pinned-types && pnpm exec vitest run packages/tools/tests/model-package.test.ts && pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`
  Expected: green.
- [x] **Step 4: Probe tree-sitter's CLI** before the full regen: `pnpm exec tsx packages/cli/src/cli.ts gen --grammar python --all --output packages/python/src` succeeds, and `git status --short -- packages/python` shows no change.
- [x] **Step 5: Commit**
  ```bash
  git commit -m "refactor(model): the authoring DSL's types move to @sittir/model"
  ```

### Task 13: Part 3's gate and PR

- [ ] **Step 1: Run Task 5's Steps 1–4.**
- [ ] **Step 2: Open the PR.** Tick Tasks 11–13 and the Status line, and report to brainstorm.

## Part 4: The rule model, and the helpers tools reaches for

This part starts once Part 3 has merged and the rule-library change has landed on master, at a time brainstorm names, when few codegen branches are open. After it merges, each codegen branch still open merges master, resolving import lines only.

### Task 14: The rule model moves

**Files:**
- Move: `packages/codegen/src/types/rule.ts`, `rule-types.ts`, `spacing.ts` and `rule-annotations-brand.ts` to `packages/model/src/`, under the same names and with every function in them. Each is a workspace-only export: `./rule`, `./rule-types`, `./spacing` and `./rule-annotations-brand`.
- Modify: `packages/model/src/rule.ts`.
  - It imports `Multiplicity` from `@sittir/model/multiplicity`. When Part 1 didn't move `Multiplicity`, it moves here from `@sittir/common`, which forwards it, as Task 3 did for the other shared facts.
  - Every other declaration and re-export of `Multiplicity` goes, `compiler/model/node-map.ts`'s included.
  - `export type { RuleAnnotations }` goes. Its importers import from `@sittir/model/rule-annotations-brand`.
- Move: the rows that Task 1 sorts as tooling, Part 4. `GrammarDiagnostic`, `Diagnostic` and `Severity` go from `types/diagnostics.ts` to `packages/model/src/diagnostics.ts`. `compiler/diagnostics/grammar-diagnostics.ts`' re-export of `GrammarDiagnostic` goes, and so does `codegen-surface.ts`' entry.
- Modify: every importer. That is about 425 import lines across codegen, plus the importers outside it, such as the tools package's tests. Each `// @rule-type-consts` tag stays on its import line.
- Modify: the glossary. The moved entries go from `docs/glossary/types.md` to `docs/glossary/packages-model-src.md`, rekeyed.

- [x] **Step 1: Move the files** with the lsp-refactor skill's file move, which rewrites each importer's relative path.
- [x] **Step 2: Rewrite each specifier the move wrote** to `@sittir/model/<module>`, in one scripted pass that keeps each `// @rule-type-consts` tag. The script goes in the PR body.
- [x] **Step 3: Move `Multiplicity` if it's still in common, and Part 4's tooling rows; remove the re-exports.**
- [x] **Step 4: Run the checks.**
  Run: `pnpm run type-check && pnpm exec vitest run packages/tools/tests/model-package.test.ts && pnpm run type-check:pinned-types && pnpm run check:published && pnpm run lint && pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`
  Expected: green.
- [x] **Step 5: Probe the run-time loaders** before the full regen.
  - Tree-sitter's CLI: `pnpm exec tsx packages/cli/src/cli.ts gen --grammar python --all --output packages/python/src` succeeds, and `git status --short -- packages/python` shows no change.
  - vitest: `pnpm exec vitest run packages/tools/src/__tests__/render-pipeline-optimization.test.ts`, which imports the rule-type constants, passes.
- [x] **Step 6: Commit**
  ```bash
  git commit -m "refactor(model): the rule model moves to @sittir/model"
  ```

### Task 15: The helpers tools reaches for

**Files:**
- Create: `packages/model/src/<module>.ts` for each helper module that qualifies, each a workspace-only export.
- Modify: each importer; `codegen-surface.ts`, whose entry for a moved module goes, with its readers importing from the model; the glossary (rekeyed entries).

The census, which goes in the PR body:
- **Inputs:** each module that `codegen-surface.ts` imports from codegen's source, and each function that a tools module imports from codegen's source by relative path.
- **The rule:** a function qualifies when every module it imports, transitively (`scripts/module-closure.ts::moduleClosure`), is in the model or `@sittir/types`. A function that imports a Node module, a loader or a phase doesn't. A module moves whole when every function in it qualifies. Otherwise only the qualifying functions move, with the declarations they need.

- [x] **Step 1: Write the census** under the rule above.
- [x] **Step 2: Move what qualifies,** one module per commit, running `pnpm run type-check && pnpm exec vitest run packages/tools/tests/model-package.test.ts` after each.
- [x] **Step 3: Commit each module**
  ```bash
  git commit -m "refactor(model): <module>'s helpers move to @sittir/model"
  ```

### Task 16: Part 4's gate and PR

- [x] **Step 1: Run Task 5's Steps 1–4.**
- [x] **Step 2: Open the PR,** with Task 15's census in its body. Tick Tasks 14–16 and the Status line. Report to brainstorm, who tells each open codegen branch to merge master once it lands.

---

## Task 1 notes

The census, by sittir-implement at 443817deb, reviewed by brainstorm on 2026-12-11. Readers were found through import resolution, re-exports included, and a text search for the file names. Its three open rows are ruled by the spec's rules:
1. **`ConflictResolutionsFile`** (`dsl/conflict-resolutions.ts`, with the four declarations it names there): tooling, Part 1. `resolutions.json` is read outside codegen: a tools test imports the type, and each grammar file imports the JSON to hand to `wire`. It moves to `packages/model/src/conflict-resolutions.ts`, and the DSL model's census finds it there.
2. **The portable node model** (`node-model-portable.json5`): tooling, declared new. Its writer, `emitPortableNodeModel`, declares no type, and its readers keep copies of their own: `PortableModel` and `ModelKind` in two tools tests, and `PortableNodeModel` in codegen's `portable-read-entries-unique.test.ts`. The file's type is declared once, as `PortableNodeModel`, and the writer is typed with it; every copy goes. Its module is named after the file it types, `node-model-portable.ts`, since `node-model.ts` is the record's.
   - **Moved to Part 2** (brainstorm, 2026-12-11, on implement's trace of its closure). The closure is plain data: `Pin`, `SlotStep`, `SlotSelector`, `NamespaceLevel`, the written read, covered and slot records, and `@sittir/types`' `PortableCondition`. It also names a declaration that isn't the model's yet: `container.slots[].slot` is the bindings' `ModelSlot`, the bindings' view of the record's slot, which Part 2 reduces to what it adds over the record's slot type. So `PortableNodeModel` is declared in Task 9, once the record's slot type exists, with its slot typed as the record's slot. `read.within` is the claim's `within`, a list of kind names (`string[]`), not `LeadMatch` as this note first said (implement, at Task 9). `LeadMatch` and `LeadWithin` still move in this part, to `packages/model/src/effects.ts`, where the DSL model's census finds them.
3. **`arenaRefOf`, `indexOf`, `writeTrivia`, `writeUnitSides`, `sharedEngine`:** they stay in common. Tools uses them as a consumer of the runtime, and codegen uses none of them, so they aren't shared facts. Input 4 now says so.

| sort | declarations |
|---|---|
| shared, Part 1 | `ERROR_KIND_ID`, `ERROR_KIND_NAME`, `Delimiter`, `BLANK_KIND_ID`, `armsDiffer`, `armsRequireSlot` |
| stays in common | `blankArmStored` and `blankArmRead`, so `blank-arm.ts` splits; the five of ruling 3 |
| shared, Part 4 | `Multiplicity`, still in codegen's `types/rule.ts` |
| tooling, Part 1 | `Body`, with its 13 node types and `JoinArm` (`render-bodies.json`); `ConflictResolutionsFile`, with the four it names (`resolutions.json`) |
| tooling, Part 2 | `PortableNodeModel`, declared new (`node-model-portable.json5`), with `LeadMatch` and `LeadWithin` (ruling 2) |
| tooling, Part 4 | `GrammarDiagnostic`, which names 50 declarations, nearly all rule types; its readers' copies, `GrammarDiagnosticEntry` and `DiagnosticEntryBase` (`validation-report.ts`) and `UnionSlotRoutedDiagnostic` (`template-coverage.ts`), keep only what they add |
| node model, Part 2 | `NodeMap`, `AssembledNode`, `PolymorphVariantDescriptor`, `PolymorphVariantMap`, `FactoryShape`, `FactorySlotMeta`, `DelimiterFacetRole`, `SerializedNodeModel`, `SpelledTriviaForm`, `SpelledTriviaTable` (the record's `spelledTrivia`) |
| rule model, Part 4 | `RenderRule`, `SimplifiedRule` |
| DSL model, for Task 11 | `SeqRule`, `AuthoringRule`, `StringRule`, `FieldRule`, `TokenRule`, `ChoiceRule`, `GrammarRule`, `SymbolRule` (`grammar-shapes/grammar-json.ts`); `ReplacingFn` (`dsl/transform/transform.ts`); `RuntimeRule` (`types/runtime-shapes.ts`); all read by grammar files |
| stays in codegen | the types of files only codegen reads: `JoinSeamsFile` (`join-seams.json`), `ParserRecord` (`parser.json`), `UpstreamRecord` (`upstream.json`), and `seam-census.json`'s literal; `codegen-surface.ts`' 12 loader and phase types, `GeneratedIdTables` and `GeneratedKindEntry` among them; `RefinedClaim`, `GrammarInput`, `ReadEntry`, `FormRoute`, `RenderRules`, `MisreadWitness`, `RuleCause`, `GrammarName`, `RecordPlace`, `NativeProfile` |
| for Task 15 | the values tools imports from codegen's source: 9 classes, 106 functions and 41 constants |

`codegen-surface.ts` re-exports 24 types, not 25.

## Task 6 notes

The census, by sittir-implement from 039f4ce49, reviewed by brainstorm on 2026-12-11. The record has 82 members across the python, rust and typescript records: the classes hold 59 under the same name and type, 8 under another name and 5 under the same name with another meaning, and 10 have no class member. The hand-written copies of the record's types number five, not four: `WrittenSlot` and `WrittenValue` in `emitters/node-model-read.ts` are the fifth. Three tools files cast `JSON.parse` to types of their own, and they read the record's types too. No member names a rule type, so Part 2 waits for nothing. Its nine open rows, ruled by the spec's rules unless marked:
1. **Same name, other meaning.**
   - `irKey` is the class's naming value, written on every node, beside `exported`. A reader that wants the exported key checks `exported`.
   - `kindId` is written on every node. A fold is written once, as its display's `foldedKinds`; a folded kind's `foldedInto` is not written, as the census of 2026-12-08 found. A reader that wants a kind's display indexes those lists when it loads the record (`parseNodeModel`'s `foldedKindIds`), so no reader works the fold out again (brainstorm, 2026-12-12, on implement's finding).
   - `separatorCandidates` becomes the class's `separatorCandidateKindNames`.
   - Slot `required` keeps the record's meaning, the derived `isRequired(slot)` every reader uses. The class's input `required?: true` gives up the name and takes another from the node model's words, which Task 7 proposes; a name that needs a new word goes to the user.
   - Slot `separator` goes, by the earlier ruling. Its one reader uses the list's `resolvedSeparatorArm`.
2. **No class member.** `layout`, `anon`, `leafPattern`, `elementKinds`, slot `multiple` and `nonEmpty`, and value `name` each become a getter or a stamped fact on their class or on `NodeRef`. Value `kind`, `'node-ref'` or `'terminal'`, is the written form's tag for the value union, stated once in that form. `unresolved`, never written and read by no code, leaves the record. `admitsOnlyWhitespace` stays, a stamped pattern fact, optional on `PatternShape`: csharp, go and java each write it and validators read it, which the three-grammar census missed (corrected at Task 8).
3. **The eight renames** take the class's names, as the spec's "under the classes' member names" says: `accessor` → `propertyName`, `storage` → `storageInfo` (written as its `kind`), `registered` → `registeredOption`, `optionDefault` → `optionDefaultArm`, `defaultSubtype` → `defaultVariantSubtype`, `aliasStorage` → `storageNode`, `preference` → `delimiterPreference`, and a pattern's `text` → `fixedLiteralText`. They reach the bindings, `node-model-read.ts`, `parseNodeModel` and the Rust parity test.
4. **The written form** (spec amended). A member whose value is false, undefined or empty isn't written, and its shape types it as optional. Filtering is the class getters' work, and a getter keeps the model's order: `subtypes` holds node references only, in declaration order, which emitters read. The written form alone sorts, by type, what has no order of its own: a collection of node references (`subtypes`), a `Set` (`bareAccepts`) and a `Map`'s keys (`displayUnions`). Corrected at Task 7, where a sorting `subtypes` getter reordered 48 generated files. A member written as `null` or `{}` when unset is typed so in its shape.
5. **`nodes` stays an array** (brainstorm's call; spec amended). A `Map` whose values each carry their key, as a node carries its kind, is written as an array of its values sorted by key, so no record changes form.
6. **`layout` and `anon`** stay on the node, stamped by its class (row 2). The record's structure doesn't change.
7. **No reader works a fact out again.** The bindings read each list value's written `name`, which the written form omits when it is the value's parse kind, rather than rebuilding names from the slots. The record's `elementKinds` holds parse kinds, a different fact: the two part at an aliased value (`scoped_identifier` over `qualified_identifier`), so the bindings never read it for names (corrected at Task 8). Each fact a reader rebuilds today is declared by a shape and written, as the spec says.
8. **`Multiplicity` keeps one declaration** (brainstorm's call; spec amended). If the rule-library change is on master when Task 7 starts, `Multiplicity` moves into the model in this part, with common forwarding it as it does the other shared facts. Otherwise the value shape types `multiplicity` as `string` until it moves in Part 4. A second declaration is never written.
9. **Shapes per `modelType`:** `CompoundShape`, `PatternShape`, `KeywordShape`, `PunctuationShape`, `EnumShape`, `SupertypeShape` and `ListShape`, each extending `NodeShape`, beside `AliasShape`, `SlotShape`, `ValueShape` and `NodeMapShape`. `Written<Shape>` writes each out, and `NodeModelNode` is their union, told apart by `modelType`, so a node's type knows its kind (the user, 2026-12-02, on typed narrowing). No new word.

## Task 11 notes

Brainstorm records the DSL model's census here.

Departures from Part 3's list, ruled by brainstorm:

1. `AuthoringRule`, `ToGrammarRule` and `AuthoringRulesToRules` stay in codegen, in `grammar-shapes/authoring-rule.ts`. They accept `RegExp` at authoring and are written over the model's rule types, so the ambient `RustRegex` stays out of the model. The model's `PatternRule` is `PatternRule<V extends string = string>`, the shape `grammar.json` holds.
2. `path-type.ts` and the 12 placeholder interfaces of `dsl/primitives/` stay in codegen, with no task to move them. Part 3's list is the types grammar files read, and no grammar file names these. They are authoring-side types, declared beside their DSL functions.

`SittirRuleFn` moved out of `dsl/wire/wire.ts` into the model's `wire` module; the function `wire` stays in codegen.
