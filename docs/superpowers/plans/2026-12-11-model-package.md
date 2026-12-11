# The Model Package Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One private package, `@sittir/model`, declares the rule model, the node model's shapes and the tooling model once, and every package that reads one of them imports it from there.

**Architecture:**
- **Part 1** creates `packages/model` and teaches the pinned type check to read it from the workspace. It then moves the tooling model's types: the types of the files codegen writes that another package reads, except the record and the types that name a rule type.
- **Part 2** declares the node model's shapes. The node-model classes implement them, the serializer writes their members, and the record's types are the shapes written out. It replaces the metadata plan's Tasks 18–19.
- **Part 3** splits the tree walkers out of `rule.ts`, then moves the rule model, with the tooling types that name a rule type.

**Tech Stack:** TypeScript (ESM, erasable syntax only, `.ts` imports), the pnpm workspace, tsrs, vitest, tsx, the pinned type check (`bootstrap/pinned-types.ts`), Infigraph's `doc_entry rekey`, and the lsp-refactor skill for moves.

**Spec:** `docs/superpowers/specs/2026-12-11-model-package-design.md` (approved by the user, 2026-12-11).

**Status:** approved by the user, 2026-12-11 ("Approve"); not started. Executor: `sittir-implement`, all three parts in order, after its metadata Tasks 16–17 PR (the user, 2026-12-11: "Implement all three"). Each part is one PR. `@sittir/codegen` and `@sittir/cli` are private on master as of 8a7ece38a, so Part 1 can start. Part 3 starts once `Multiplicity` is declared in `@sittir/common` on master, at a time brainstorm names, when few codegen branches are open.

## Global Constraints

- `@sittir/model` is private, at `packages/model`. Its manifest depends on `@sittir/common` and `@sittir/types` and on no other package, and no published package depends on it.
- One export per module, and no index module. Each export's `types`, `import` and `default` resolve to the module's `.ts` source. Every module uses erasable syntax only.
- Each module keeps the file name of the codegen module its declarations came from.
- No module re-exports a declaration of the package, inside the package or outside it: a moved declaration has one import path.
- Nothing the runtime imports, no compiler pass, and no function that walks or rewrites a tree of rules goes into the package.
- Generated output is byte-identical, except `packages/*/.sittir/node-model.json5` in Part 2, where key names change and no value does.
- Hand-written source in `packages/model/src/` carries no comments. Each moved declaration's glossary entry moves with `doc_entry rekey`, and a new exported declaration gets its entry in `docs/glossary/packages-model-src.md` in the same PR.
- Names come from words the model already uses. A name that needs a new word goes to the user, through brainstorm.
- Comments, glossary entries and commit messages cite no PR, task or plan number.
- Each part gates once, at its final head: targeted probes, `sittir validate history` +0 −0 on every grammar, and the full unit suite, with any new failure isolated by stash-and-rerun. Intermediate commits run the checks their steps name.

## Review Focus

1. **Tree-sitter's CLI loads the rule model through the workspace link.** `.sittir/grammar.js` runs the DSL with Node stripping the types, and in Part 3 the DSL imports `@sittir/model/rule`. Expected: Node resolves the link to `packages/model/src/rule.ts`, strips it, and `tree-sitter generate` writes what it wrote before. Pinned by Task 12, Step 5.
2. **A pin bump that includes `packages/model`.** Expected: the pinned type check still reads the model from the workspace, not from the pinned copy. Pinned by Task 2's `pinnedTypePaths` test.
3. **A value imported from the model under vitest** (Part 3's rule-type constants). Expected: it resolves to the source. Pinned by Task 12, Step 5.
4. **A class member whose written form differs from its type:** a `Set`, a `Map`, a node reference or a `RegExp`. Expected: the record holds the form the written-out type names. Pinned by Task 8's serializer test.
5. **A reader outside TypeScript** (the Rust parity test, CI's `built-text.mjs`) that reads a renamed key. Expected: it reads the new name. Pinned by Task 8, Step 4.

---

## Part 1: The package, and the tooling model's files

### Task 1: The tooling model's census

**Files:**
- None. The census goes to brainstorm, who records it under "Task 1 notes" at the end of this plan, on master.

The census lists, for each input, the declaration (file and line), its readers outside codegen, and its sort.

**Inputs:**
1. Each data file codegen writes under `packages/<grammar>/.sittir/`, except `node-model.json5`: `grammar-diagnostics.json`, `join-seams.json`, `node-model-portable.json5`, `parser.json`, `render-bodies.json`, `resolutions.json`, `seam-census.json` and `upstream.json`. For each file, it lists the writer, the type the file is written with, and each reader outside codegen (TypeScript, Rust, CI scripts, tests), with that reader's own copy of the type, if it has one.
2. Each of `packages/tools/src/codegen-surface.ts`'s 25 type re-exports.
3. Each type that a module outside codegen imports from codegen's source by relative path.

**Sorts,** one per declaration:
- **Tooling, Part 1:** the type of a file in input 1 that a package other than codegen reads, with every codegen declaration it names.
- **Tooling, Part 3:** the same, when the declaration, or one it names, is a rule type.
- **Node model, Part 2:** the node map, a node, a slot or a value, and the facts the record's readers rebuild.
- **Stays in codegen:** a type that only a codegen function returns or takes (a phase or loader type), or the type of a file that only codegen reads.
- **Stop for review:** a tooling declaration that names a loaded parser, a tree-sitter type, a function or a node-model class.

**Rows brainstorm has settled.** The census confirms these and doesn't sort them again:

| declaration | declared in | sort |
|---|---|---|
| `Body`, `BodyNode`, `TextNode`, `SlotNode`, `SpaceNode`, `AdjacentNode`, `SeamNode`, `WordSeamNode`, `IndentNode`, `DedentNode`, `TokenSeamNode`, `IfArm`, `IfNode`, `RepeatNode` | `emitters/render-body.ts` | tooling, Part 1: `render-bodies.json`, read by `tools/src/validate/render-bodies.ts` |
| `JoinArm` | `compiler/model/join-seams/index.ts` | tooling, Part 1, with `TextNode` and `SlotNode`, which name it |
| `GrammarDiagnostic`, `Diagnostic`, `Severity` | `types/diagnostics.ts` | tooling, Part 3: `grammar-diagnostics.json`, and `GrammarDiagnostic` names `Rule` and `RuleId` |
| `GeneratedIdTables` | `dsl/symbol-table.ts` | stays: a loader's result, which holds the built parser |
| `ParserLanguage`, `ParsedTree`, `TreeParser`, `RawNodeEntry`, `LlvmTool`; `RawGrammar`, `LinkedGrammar`, `SimplifiedGrammar`, `AssembledNodeMap`, `Compilation` | `engine-loader.ts`, `validate/node-types-loader.ts`, `scripts/native-binary-freshness.ts`; the phases' signatures | stay: loader and phase types |
| `NodeMap`, `AssembledNode`, `DelimiterFacetRole`, `SerializedNodeModel`, `FactoryShape`, `FactorySlotMeta`, `PolymorphVariantDescriptor`, `PolymorphVariantMap` | `compiler/`, `emitters/`, `polymorph-variant.ts` | node model, Part 2 |

- [ ] **Step 1: Write the census**, with the inputs and sorts above.
- [ ] **Step 2: Send it to `sittir-brainstorm` and stop.** Brainstorm reviews it, takes any sort in question to the user, and records it. Tasks 3–4 move what it sorts into Part 1.

### Task 2: The pinned type check reads the model from the workspace

**Files:**
- Modify: `packages/codegen/src/bootstrap/pinned-types.ts`. `pinnedTypeEscapes`' local rule also admits a file that `@sittir/model` owns, when tsc's reason is an import of a `@sittir/model/` specifier or a relative import. The package's name is one exported constant, here.
- Modify: `packages/codegen/src/bootstrap/bootstrap.ts`. `pinnedTypePaths` leaves out the package that constant names.
- Test: `packages/codegen/src/bootstrap/__tests__/pinned-types.test.ts`, `packages/codegen/src/bootstrap/__tests__/bootstrap.test.ts`.

- [ ] **Step 1: Write the failing tests,** with the existing tests' checkout fixtures:
  - `pinnedTypeEscapes` returns no escape for `<checkout>/packages/model/src/render-body.ts`, listed as `Imported via '@sittir/model/render-body' from file '<checkout>/packages/codegen/src/emitters/render-body.ts'`. It returns none for a model file that another model file imports by a relative path.
  - It still returns an escape for a file of another `@sittir/*` package outside the pin, imported by its package specifier.
  - `pinnedTypePaths`, over a checkout whose `packages/model/package.json` names `@sittir/model` with an existing `types` target, has no `@sittir/model` key, and still maps the other packages.
- [ ] **Step 2: Run them, and see the first and third fail.**
  Run: `pnpm exec vitest run packages/codegen/src/bootstrap`
- [ ] **Step 3: Implement both changes.**
- [ ] **Step 4: Run the tests and the pinned check.**
  Run: `pnpm exec vitest run packages/codegen/src/bootstrap && pnpm run type-check:pinned-types`
  Expected: green.
- [ ] **Step 5: Commit**
  ```bash
  git commit -m "fix(bootstrap): the pinned type check reads @sittir/model from the workspace"
  ```

### Task 3: The package, with the render bodies

**Files:**
- Create: `packages/model/package.json`:
  - name `@sittir/model`, `"private": true`, `"type": "module"`, and common's `engines`;
  - scripts `build` (`tsrs --build tsconfig.build.json`), `type-check` (`tsrs --noEmit`) and `clean`;
  - dependencies `@sittir/common` and `@sittir/types`, each `workspace:*`;
  - one export: `"./render-body": { "types": "./src/render-body.ts", "import": "./src/render-body.ts", "default": "./src/render-body.ts" }`.
- Create: `packages/model/tsconfig.json` and `packages/model/tsconfig.build.json`, as common's. The build config references types' and common's.
- Create: `packages/model/src/render-body.ts`, with the declarations of Task 1's first two rows.
- Modify the repo's configuration:
  - `tsconfig.json`: paths gain `"@sittir/model/*": ["./packages/model/src/*.ts"]`, and the references gain `./packages/model/tsconfig.build.json`, before codegen's;
  - `packages/codegen/tsconfig.build.json` and `packages/tools/tsconfig.build.json`: a reference to `../model/tsconfig.build.json`;
  - `packages/codegen/tsconfig.compiler.json`: `include` gains `../model/src`;
  - `packages/codegen/package.json` and `packages/tools/package.json`: the dependency `"@sittir/model": "workspace:*"`;
  - `pnpm-lock.yaml`, from `pnpm install`;
  - `rules/comment-audit.yml`: `files` gains `packages/model/src/**`;
  - `packages/tools/src/validate/glossary-keys.ts`: `GLOSSARY_TREES` gains `packages/model/src`;
  - `CLAUDE.md`: the trees the glossary covers gain `packages/model/src/`.
- Create: `docs/glossary/packages-model-src.md`, with the module's entry and the moved entries.
- Modify: `emitters/render-body.ts` and `compiler/model/join-seams/index.ts` (the declarations leave), each importer (`find_all_references` on each declaration), and `packages/tools/src/codegen-surface.ts` (`RenderBody` goes, and its readers import `Body`).
- Test: Create `packages/tools/tests/model-package.test.ts`.

**Interfaces:**
- Produces: `@sittir/model/render-body`, exporting the declarations of Task 1's first two rows under their current names.

- [ ] **Step 1: Write the failing guards** in `model-package.test.ts`:
  - `packages/model/package.json` is private. Its `dependencies` are exactly `@sittir/common` and `@sittir/types`, and no other `@sittir/*` package is in any of its dependency fields.
  - No `.ts` module under `packages/*/src`, `packages/*/tests` or `packages/*/scripts` re-exports a declaration that a `packages/model/src` module declares. That excludes an `export … from` naming `@sittir/model/…` or a model file by relative path, and an `export` list that names a binding imported from either.
  - `packages/tools/src/codegen-surface.ts` re-exports no type that a `packages/model/src` module declares.
- [ ] **Step 2: Run it, and see the manifest guard fail.**
  Run: `pnpm exec vitest run packages/tools/tests/model-package.test.ts`
- [ ] **Step 3: Create the package and its configuration, and run `pnpm install`.**
- [ ] **Step 4: Move the declarations** into `packages/model/src/render-body.ts`. Every importer imports them from `@sittir/model/render-body`.
- [ ] **Step 5: Move the glossary entries** with `doc_entry rekey` (`packages/codegen/src/emitters/render-body.ts::Body` becomes `packages/model/src/render-body.ts::Body`, and so on) into `docs/glossary/packages-model-src.md`.
- [ ] **Step 6: Run the checks.**
  Run: `pnpm exec vitest run packages/tools/tests/model-package.test.ts packages/codegen/src/bootstrap && pnpm run type-check && pnpm run type-check:pinned-types && pnpm run check:published && pnpm run lint && pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`
  Expected: green, and the count of undocumented declarations doesn't rise.
- [ ] **Step 7: Prove the published guard once.** Add `"@sittir/model": "workspace:*"` to `@sittir/common`'s dependencies, run `pnpm run check:published`, see it fail naming `@sittir/model`, and revert.
- [ ] **Step 8: Commit**
  ```bash
  git commit -m "feat(model): @sittir/model, a private package for the model's facts, holds the render bodies"
  ```

### Task 4: The census's other Part 1 rows

**Files:**
- Create: `packages/model/src/<module>.ts` for each other row that Task 1 sorts into Part 1, with its export in `packages/model/package.json`.
- Modify: each importer; the codegen module the declarations leave; `codegen-surface.ts`; and each reader's own copy of the type, which goes. A copy that adds facts keeps only what it adds, over the model's type.
- Modify: `docs/glossary/packages-model-src.md` (the rekeyed entries).

- [ ] **Step 1: Move one module's declarations, and remove its readers' copies.**
- [ ] **Step 2: Run the checks.**
  Run: `pnpm run type-check && pnpm exec vitest run packages/tools/tests/model-package.test.ts`, then the readers' tests the census names.
  Expected: green.
- [ ] **Step 3: Commit, and repeat from Step 1 for the next module.**
  ```bash
  git commit -m "refactor(model): <file>'s type has one declaration, in @sittir/model"
  ```

### Task 5: Part 1's gate and PR

- [ ] **Step 1: Regenerate and compare.**
  Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates`
  Expected: no change.
- [ ] **Step 2: Validate.**
  Run: `pnpm run validate:native && pnpm run validate:history`
  Expected: +0 −0 on every grammar.
- [ ] **Step 3: Run the unit suite.**
  Run: `pnpm test`
  Expected: the base's failures only. A new failure is isolated by stash-and-rerun before it is accepted.
- [ ] **Step 4: Run Codex's adversarial review.** Its findings and their dispositions go in the PR body.
- [ ] **Step 5: Open the PR.** Its body lists the census rows it moved and the gate's numbers. Tick Tasks 1–5 and the Status line, and report to brainstorm.

## Part 2: The node model's shapes and the record

This part replaces the metadata plan's Tasks 18–19. It starts once Part 1 has merged. If a shape names `Multiplicity`, it also waits until `Multiplicity` is declared in `@sittir/common` on master.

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

- [ ] **Step 1: Write the census.**
- [ ] **Step 2: Send it to `sittir-brainstorm` and stop.** A name that needs a new word goes to the user.

### Task 7: The shapes, which the classes implement

**Files:**
- Create: `packages/model/src/node-model.ts`, with its export in the manifest:
  - the shapes;
  - one key list per shape, checked both ways against the shape's keys at compile time: every entry is a key, and every key is an entry;
  - the mapped type that writes a shape out;
  - the record's types, which are the shapes written out.
- Modify: `compiler/model/node-map.ts`: each node-model class implements its shape.
- Modify: `compiler/types.ts`: `NodeMap` extends the map's shape.
- Modify: `docs/glossary/packages-model-src.md`, with an entry for each new declaration.

**Interfaces:**
- Produces, from `@sittir/model/node-model`: the shapes and key lists Task 6 names; `NodeModelRecord`, `NodeModelNode`, `NodeModelSlot`, `NodeModelValue`, `NodeModelAlias` and `NodeModelEntry`.

- [ ] **Step 1: Declare the shapes, their key lists and the record's types.**
- [ ] **Step 2: Add the `implements` clauses and `NodeMap`'s `extends`.**
  Run: `pnpm exec tsrs -p packages/codegen/tsconfig.json --noEmit`
  Expected: green.
- [ ] **Step 3: Prove the check once.** Change one class member's type to one its shape refuses, see tsrs fail on that class, and revert.
- [ ] **Step 4: Commit**
  ```bash
  git commit -m "refactor(model): the node model's shapes, which the node-model classes implement"
  ```

### Task 8: The serializer writes the shapes' members

**Files:**
- Modify: `emitters/node-model.ts`. One serializer writes each shape's key list from the class instance, each value in its written form. `serializeNode`, `serializeSlot`, `serializeValue` and `SerializedNodeModel` go. No exclusions list is written.
- Modify the readers to the shapes' member names: `bindings/input.ts`, `bindings/facts.ts`, `tools/src/validate/common.ts`, `rust/crates/sittir-parity-tests/tests/read_census.rs`, `scripts/ci/paired-refs/built-text.mjs`, and the tests that read the file (Task 6's list).
- Test: `emitters/__tests__/node-model-serializer.test.ts`.

- [ ] **Step 1: Write the failing test.** For python:
  - every key of every written node, slot and value is in its shape's key list;
  - a node's written record equals the serializer's output for its class instance;
  - each value's JSON kind (string, number, boolean, array or object) is the one the written-out type names.
- [ ] **Step 2: Run it, and see it fail.**
  Run: `pnpm exec vitest run packages/codegen/src/emitters/__tests__/node-model-serializer.test.ts`
- [ ] **Step 3: Write the serializer, and move the readers to the new key names.**
- [ ] **Step 4: Run the tests, the Rust parity test and `built-text.mjs`'s test.**
  Run: `pnpm exec vitest run packages/codegen packages/tools && cargo test -p sittir-parity-tests && node --test scripts/ci/paired-refs/built-text.test.mjs`
  Expected: green, and the base's failures only.
- [ ] **Step 5: Regenerate, compare and validate.**
  Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
  Expected: only `packages/*/.sittir/node-model.json5` changes, and no row moves. In the record's diff:
  - every removed key comes back under its shape's member name;
  - every added key is a member that Task 6 lists;
  - no value changes under a key that kept its name.

  Any other change is a stop for review.
- [ ] **Step 6: Commit**
  ```bash
  git commit -m "refactor(codegen): node-model.json5 is the node model's shapes written out"
  ```

### Task 9: The readers read the record's types and facts

**Files:**
- Modify: `bindings/input.ts`. The record's types come from `@sittir/model/node-model`, and its own declarations of them go.
- Modify: `bindings/facts.ts`. `ModelNode` and `ModelSlot` keep only the facts they add over the record's types.
- Modify: `tools/src/validate/common.ts`. `parseNodeModel` reads the record's facts instead of rebuilding them, and `ParsedNodeModel` and `ParsedModelNode` keep only what they add over the record's types.
- Modify: `emitters/node-model-read.ts`. A helper goes when the record now holds its fact.
- Test: the tools suite. Every `LoadedNodeModel` table is unchanged, for every grammar with a record.

- [ ] **Step 1: Write the comparison.** Before the change, dump every `LoadedNodeModel` table, for every grammar with a record, to a scratch file.
- [ ] **Step 2: Move the readers.**
- [ ] **Step 3: Compare.** Expected: every table is equal. A difference is a stop for review.
- [ ] **Step 4: Run the type check and the suite.**
  Run: `pnpm run type-check && pnpm test`
  Expected: the base's failures only.
- [ ] **Step 5: Commit**
  ```bash
  git commit -m "refactor(tools): the record's readers read its types and facts from @sittir/model"
  ```

### Task 10: Part 2's gate and PR

- [ ] **Step 1: Run Task 5's Steps 1–4.** The one exception is Step 1's expected output: only `packages/*/.sittir/node-model.json5` changes, as Task 8, Step 5 compared it.
- [ ] **Step 2: Open the PR.** Tick Tasks 6–10 and the Status line here, and mark the metadata plan's Tasks 18–19 as replaced by this part. Report to brainstorm.

## Part 3: The rule model

This part starts once `Multiplicity` is declared in `@sittir/common` on master, at a time brainstorm names, when few codegen branches are open. After it merges, each codegen branch still open merges master, resolving import lines only.

### Task 11: The tree walkers leave `rule.ts`

**Files:**
- Create: `packages/codegen/src/types/rule-trees.ts`. These move from `rule.ts`:
  - `transitiveParseKinds`, with `TransitiveSubtypeRef`;
  - `collectFieldNames`, with `walkFieldNames`;
  - `replaceAtPath`, with `replaceAtPathRec`.
- Modify: their importers, and `docs/glossary/types.md` (the entries rekeyed).

- [ ] **Step 1: Move them** with the lsp-refactor skill's move-symbol.
- [ ] **Step 2: Run the type check and codegen's tests.**
  Run: `pnpm exec tsrs -p packages/codegen/tsconfig.json --noEmit && pnpm exec vitest run packages/codegen`
  Expected: green, and the base's failures only.
- [ ] **Step 3: Commit**
  ```bash
  git commit -m "refactor(codegen): the rule tree walkers live in rule-trees.ts"
  ```

### Task 12: The rule model moves

**Files:**
- Move: `packages/codegen/src/types/rule.ts`, `rule-types.ts`, `spacing.ts` and `rule-annotations-brand.ts` to `packages/model/src/`, under the same names. The manifest gains the exports `./rule`, `./rule-types`, `./spacing` and `./rule-annotations-brand`.
- Modify: `packages/model/src/rule.ts`.
  - It imports `Multiplicity` from the `@sittir/common` subpath that declares it. Its own `Multiplicity` goes, and so does every re-export of it, `compiler/model/node-map.ts`'s included.
  - `export type { RuleAnnotations }` goes. Its importers import from `@sittir/model/rule-annotations-brand`.
- Move: the rows that Task 1 sorts into Part 3. `GrammarDiagnostic`, `Diagnostic` and `Severity` go from `types/diagnostics.ts` to `packages/model/src/diagnostics.ts`. `compiler/diagnostics/grammar-diagnostics.ts`' re-export of `GrammarDiagnostic` goes, and so does `codegen-surface.ts`' entry.
- Modify: every importer. That is about 425 import lines across codegen, plus the importers outside it, such as the tools package's tests. Each `// @rule-type-consts` tag stays on its import line.
- Modify: the glossary. The moved entries go from `docs/glossary/types.md` to `docs/glossary/packages-model-src.md`, rekeyed.

- [ ] **Step 1: Move the files** with the lsp-refactor skill's file move, which rewrites each importer's relative path.
- [ ] **Step 2: Rewrite each specifier the move wrote** to `@sittir/model/<module>`, in one scripted pass that keeps each `// @rule-type-consts` tag. The script goes in the PR body.
- [ ] **Step 3: Move Part 3's tooling rows, and remove the re-exports.**
- [ ] **Step 4: Run the checks.**
  Run: `pnpm run type-check && pnpm exec vitest run packages/tools/tests/model-package.test.ts && pnpm run type-check:pinned-types && pnpm run lint && pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`
  Expected: green.
- [ ] **Step 5: Probe the run-time loaders** before the full regen.
  - Tree-sitter's CLI: `pnpm exec tsx packages/cli/src/cli.ts gen --grammar python --all --output packages/python/src` succeeds, and `git status --short -- packages/python` shows no change.
  - vitest: `pnpm exec vitest run packages/tools/src/__tests__/render-pipeline-optimization.test.ts`, which imports the rule-type constants, passes.
- [ ] **Step 6: Commit**
  ```bash
  git commit -m "refactor(model): the rule model moves to @sittir/model"
  ```

### Task 13: Part 3's gate and PR

- [ ] **Step 1: Run Task 5's Steps 1–4.**
- [ ] **Step 2: Open the PR.** Tick Tasks 11–13 and the Status line. Report to brainstorm, who tells each open codegen branch to merge master once it lands.

---

## Task 1 notes

Brainstorm records the tooling model's census here.

## Task 6 notes

Brainstorm records the shapes' census here.
