# Sittir metadata and overlays Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put every fact sittir introduces in an opaque bag that only the surface and the emitters can read, make a compiler read of it a compile error, and emit the wiring as overlay files.

**Architecture:** A new `emitters/surface/` derives naming, builder paths, routes, sub-factories and groups after compile and writes them to `OpaqueFacts` bags on nodes and the node map. The compiler is its own composite TS project that lists no emitter file, so tsrs refuses a compiler import of the surface (TS6307). Rule facts move into the existing `RuleMetadata` bag under its layering gate.

**Tech Stack:** TypeScript (ESM, `.ts` imports), tsrs 0.20.1 (TypeScript 7.1.0-beta), vitest, the sittir regen and validate tooling.

**Spec:** `docs/superpowers/specs/2026-12-07-sittir-metadata-overlays-design.md`

**Status:** Drafted 2026-12-07 by sittir-design. Phase 1 (Tasks 1–6) is ready for sittir-implement, which rebases it over the rule-library branch. Phase 2 is Tasks 7–8. Phase 3 is Task 9, a measurement whose result goes to the user; its code tasks are written from that ruling. Phase 4 is Tasks 10–11.

## Global Constraints

- Each phase is its own PR, and every phase leaves `pnpm run validate:history` unchanged against its base, numbers compared row by row.
- Phases 1 and 3: `pnpm run regen:all --force` leaves `git status --short -- packages/*/src packages/*/.sittir rust/crates` empty.
- Phase 2: the same, except each grammar's `.sittir/src/grammar.json`, whose diff only moves keys from `annotations` to `metadata`. `parser.c` is byte-identical.
- Phase 4: the generated diff only moves declarations between files (Task 11's check).
- No generated file is hand-edited. Regen runs after the last codegen edit of a task.
- Hand-written source under `packages/codegen/src/` carries no explanatory comments. Every exported declaration a task adds, moves or renames gets its glossary entry in the same commit, through `mcp__infigraph__doc_entry`. `emitters/surface/` files go in a new `docs/glossary/emitters-surface.md`.
- A test that pins a moved internal is updated to the new place. Under the refactor invariant, the gates are the byte-identical regen and `validate history`, not internal tests.
- No API rows: no call path or exported runtime name of a grammar package changes in any phase.
- Commands run from the repo root. The suite is `pnpm exec vitest run packages/codegen packages/tools`. The workspace type-check is `pnpm type-check`, and lint is `pnpm lint`.

## Review Focus

1. **The naming fixpoint.** A kind whose type name collides with another's must get the same rename it gets today (`_Name`, `Name2`). The surface's naming must also keep the claimed-`ir`-key order (supertypes first, then the two phases). Task 4's regen gate covers the stable grammars only, so Task 4 adds a unit test on a hand-built map with one collision of each of the three shapes.
2. **A node with no bag.** A node minted after `deriveSurface` ran, or read before it, must fail loudly, not read `undefined` as "no builder". Task 4's `surfaceOf` throws on an unwritten bag, and a test pins it.
3. **The comment builder.** A grammar with no `ir.comment` key (rust's `line_comment`/`block_comment`) must keep `defaultTriviaForm` returning `undefined`, as today. Task 4 moves the lookup unchanged, and its regen covers rust.
4. **A second `deriveSurface`.** The generate step runs once per grammar, but tools call compile and emit helpers directly. A second write to a node bag throws (Task 4 test).
5. **`grammar-diagnostics.json` order.** The render-as-entry records must keep their place among the other records. Task 5's regen covers `.sittir/grammar-diagnostics.json` byte for byte.

## Rebase onto the rule-library branch

Sittir-implement starts on master and rebases over the rule-library branch when it lands. The branch edits these Phase 1 files (merge base aa46866db, branch head 14a5ff0bf):

| file | the branch's change | Phase 1 task |
|---|---|---|
| `compiler/model/sub-factories.ts` | `elementsSeatOf` (+5 lines) | 2 (moved), 4 |
| `compiler/model/wrapper-chain.ts` | 8 lines | 2 (moved) |
| `compiler/generate.ts` | 26 lines: the bindings input, the diagnostics sink | 2 (moved) |
| `compiler/model/trivia.ts` | `emptyForms` rewritten over a ctx (71 lines) | 4 |
| `compiler/model/node-map.ts` | 354 lines, slot derivation and separators; none in `kindIdentityOf` or the naming fields | 4 |
| `compiler/assemble.ts` | 50 lines outside `resolveIrKeys` and `resolveCollidingNames` | 4 |
| `compiler/compile.ts` | `staleExpectEntries` (5 lines) | 4 |
| `compiler/diagnostics/grammar-diagnostics.ts` | 37 lines | 5 |
| `compiler/diagnostics/catalog-coverage.ts` | 9 lines | 4 |
| `emitters/shared.ts`, `emitters/node-common.ts` | 142 and 0 lines | 3 |
| `emitters/*` readers of `typeName`, `factoryName`, `irKey` | `factories.ts` 173, `from.ts` 111, `templates.ts` 560, `wrap.ts` 145 lines | 4 |

- `compiler/model/ir-surface.ts` is unchanged on the branch.
- The branch's hidden-copy work changes which type and kind-id names exist (the renames plan's § V intro). Those names are surface naming after Task 4, so a regen after the rebase must match the branch's own regen byte for byte.
- Item 24's copies (`dsl/wire/wire.ts`, `dsl/primitives/copy.ts`) touch the rule bag, so they rebase under Phase 2, not Phase 1.
- `bindings/routes.ts` (+110 lines) holds the bindings' routes, not the `ir` routes, and no Phase 1 task touches it.
- Task 2 is a rename-only commit so that git carries the branch's edits across the moves.

---

## Phase 1 — the node surface

### Task 1: The compiler's TS project

**Files:**
- Create: `packages/codegen/tsconfig.compiler.json`

**Interfaces:**
- Produces: the check `pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json`. Tasks 2–6 shrink its errors, and Task 6 puts it in codegen's `type-check` script.

- [ ] **Step 1: Write the project**

```json
{
	"extends": "./tsconfig.json",
	"compilerOptions": {
		"composite": true,
		"incremental": true,
		"rootDir": "..",
		"tsBuildInfoFile": "./tsconfig.compiler.tsbuildinfo"
	},
	"include": ["src", "../common/src", "../types/src"],
	"exclude": [
		"**/__tests__", "**/*.test.ts", "**/*.test-d.ts",
		"src/emitters",
		"src/index.ts", "src/run-codegen.ts", "src/compiler/generate.ts", "src/compiler/trace.ts",
		"src/validate", "src/scripts/emit-diff.ts",
		"src/bindings/index.ts", "src/bindings/input.ts",
		"src/bootstrap/pinned.ts", "src/bindings/pinned-reader.child.ts", "src/bindings/pinned-reader.ts", "src/bindings/pinned-vocabulary.ts", "src/bindings/pinned-typescript.ts"
	]
}
```

`noEmit` comes from the root tsconfig. `*.tsbuildinfo` is gitignored. `common` and `types` are listed because the root `paths` resolve `@sittir/common` and `@sittir/types` to their sources. The pinned-reader files and `bootstrap/pinned.ts` load built grammar packages and already have their own project (`tsconfig.pinned-types.json`).

- [ ] **Step 2: Run it, and see it fail**

Run: `pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json`
Expected: exit 2, only TS6307 errors (32 at 95a63aef1). Every one names a file under `src/emitters/`. The first importers are `bindings/read.ts`, `compiler/assemble.ts`, `compiler/diagnostics/grammar-diagnostics.ts`, `compiler/model/join-seams/file.ts` and `compiler/model/render-rules.ts`. tsrs reports each unlisted file once, so the other census edges (spec §5's table) show as those are cut.

- [ ] **Step 3: Commit**

```bash
git add packages/codegen/tsconfig.compiler.json
git commit -m "build(codegen): the compiler as its own TS project, which lists no emitter"
```

### Task 2: Moves

**Files:**
- Move: `compiler/model/{ir-surface,sub-factories,wrapper-chain,spliced-envelopes}.ts` → `emitters/surface/` under the same names
- Move: `compiler/generate.ts` → `src/generate.ts`; `compiler/trace.ts` → `src/trace.ts`
- Move: `emitters/overlays/portable/emit-input.ts` → `bindings/portable-emit-input.ts`
- Move: `emitters/record-lines.ts` → `util/record-lines.ts`
- Modify: every importer's import path; `packages/codegen/tsconfig.compiler.json`'s exclude (the generate step's two paths become `src/generate.ts` and `src/trace.ts`); `tools/src/codegen-surface.ts`'s module map
- Glossary: rekey each moved declaration's entry into its new directory's file (`emitters-surface.md`, `root.md`, `bindings.md`, `util.md`)

**Interfaces:**
- Produces: the paths later tasks name.

- [ ] **Step 1: Move each file with `git mv`, and update only import paths** (the lsp-refactor skill's `move-file` updates importers)
- [ ] **Step 2: Check that nothing but paths changed**

Run: `git diff -M --stat HEAD` and `git diff -M -U0 HEAD -- packages/codegen/src packages/tools/src`
Expected: every moved file shows as a rename. Every hunk of the second command changes an `import` line, a tsconfig exclude path or a `codegen-surface.ts` module path, and nothing else.

- [ ] **Step 3: Type-check and run the suite**

Run: `pnpm type-check && pnpm exec vitest run packages/codegen packages/tools`
Expected: type-check exit 0; the suite has the same failures as the base (compare first failure lines).

- [ ] **Step 4: Commit, renames only**

```bash
git commit -m "refactor(codegen): move the surface modules to emitters/surface and the generate step to src"
```

### Task 3: The helpers the compiler calls leave `emitters/`

**Files:**
- Create: `packages/codegen/src/compiler/model/field-storage.ts`. From `emitters/shared.ts`: `computeFieldStorageInfo`, `resolveFieldStorageInfo`, `isTextEnum`, and the `classifyFieldStorageInfo` and `classifyValueStorage` they call.
- Create: `packages/codegen/src/compiler/model/slot-kinds.ts`. From shared: `slotKindNames`, `expandAndDedupeContentTypes`, `unresolvedEnumTextsOf` with `enumArmsOf` and `unresolvedEnumTexts`. From `emitters/node-common.ts`: `classifySlot`, `classifySlotForEmit`, `slotElementKinds`, `buildSupertypeNodeSet`, `supertypeNodeKinds`.
- Create: `packages/codegen/src/util/ordinal.ts`: `compareOrdinal`
- Modify: `packages/codegen/src/util/identifier-shape.ts`: add `isValidIdent`
- Modify: the importers in spec §5's table, the emitters that called the moved helpers, `compiler/scc.ts`, `compiler/model/reserved-wordsets.ts`

**Interfaces:**
- Produces: `buildSupertypeNodeSet(nodeMap: NodeMap): Map<string, ReadonlySet<string>>`, keyed by the supertype's **kind**. The slot classification's supertype tag carries `supertypeKind: string` in place of `supertypeName`. `findSupertypeKindByTypeName` goes, and an emitter that prints the name reads it from the surface (Task 4).
- `KindEnumEntry` (`emitters/kind-discriminant.ts`) is a kind-id table row. `reserved-wordsets.ts` takes the fields it reads from `GeneratedKindEntry` (`dsl/symbol-table.ts`) instead.

- [ ] **Step 1: Write the failing test** `packages/codegen/src/compiler/model/__tests__/slot-kinds.test.ts`

```ts
it('keys a supertype set by kind', async () => {
	const { nodeMap } = await emitReadyModel('python');
	const sets = buildSupertypeNodeSet(nodeMap);
	expect(sets.get('expression')?.has('binary_operator')).toBe(true);
	expect(sets.has('Expression')).toBe(false);
});
```

- [ ] **Step 2: Run it, and see it fail**

Run: `pnpm exec vitest run packages/codegen/src/compiler/model/__tests__/slot-kinds.test.ts`
Expected: FAIL. The module doesn't exist yet.

- [ ] **Step 3: Move the helpers and key supertype lookups by kind.** `scc.ts` drops its `kindOfTypeName` map, and `slotElementKinds` looks the supertype up by kind.
- [ ] **Step 4: Run the test, the compiler project and the suite**

Run: `pnpm exec vitest run packages/codegen/src/compiler/model/__tests__/slot-kinds.test.ts && pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json; pnpm exec vitest run packages/codegen packages/tools`
Expected: the test passes. The project shows no TS6307 from `assemble.ts`, `token-interior.ts`, `scc.ts`, `accessor-classes.ts`, `reserved-wordsets.ts`, `render-rules.ts`, `join-seams/file.ts` or `transpile/conflict-resolutions-file.ts`. The suite has the base's failures only.

- [ ] **Step 5: Regen and compare**

Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates`
Expected: empty.

- [ ] **Step 6: Commit** (glossary entries moved with their declarations)

```bash
git commit -m "refactor(codegen): the helpers the compiler calls move out of emitters; supertype sets keyed by kind"
```

### Task 4: The surface bag

**Files:**
- Create: `packages/codegen/src/emitters/surface/naming.ts`
  - from `compiler/model/node-map.ts`: `nameNode`, `irKeyOfTypeName`, `FACTORY_NAME_RESERVED`, `prepareKindForPascalCase`, `rawFactoryNameOf`, `configTypeNameOf`, `fromInputTypeNameOf`, `fromFunctionNameOf`;
  - from `compiler/assemble.ts`: `resolveIrKeys`, `preclaimSupertypeIrKeys`, `partitionNodesIntoIrKeyPhases`, `assignIrKeyWithFallback`, `shortenIrKey`, `resolveCollidingNames`, and the three `renameColliding*` functions with their naming events.
- Create: `packages/codegen/src/emitters/surface/surface.ts`: `SurfaceFacts`, `surfaceOf`, `deriveSurface`, `readFacts` (moved from `compiler/opaque-facts.ts`).
- Create: `packages/codegen/src/emitters/surface/trivia.ts`: `COMMENT_IR_KEY`, `defaultTriviaForm`, `spelledTriviaTable`, `siblingLeads`, `emptyForms` and their types, from `compiler/model/trivia.ts`.
- Modify: `compiler/model/node-map.ts`
  - `AssembledNodeBase` loses `typeName`, `factoryName`, `irKey`, `typeKey`, `builderPath`, `builderPathAlternates` and the `fromFunctionName` getter, and gains `readonly metadata: OpaqueFacts`, created empty.
  - `KindIdentity` and `KindIdentityCtx` lose `typeName`, `factoryName` and `irKey`.
  - The constructors that set a factory name (the compound's seated `_` kinds, the list's, the punctuation's unbuildable clear) leave it to the surface.
  - `isBuilderTextLeaf` and `isBuilderlessPunctuationLeaf` move to `emitters/surface/naming.ts`.
- Modify: `compiler/types.ts` (`NodeMap` loses `irSurface` and gains `readonly metadata: OpaqueFacts`); `compiler/compile.ts` (the `stampIrSurface` call goes); `compiler/assemble.ts` (the naming calls and line 865's `factoryName ??=` go); `compiler/diagnostics/catalog-coverage.ts` (the hidden-public arm is named by kind); `emitters/surface/ir-surface.ts` (`stampIrSurface` becomes part of `deriveSurface`, and `resolveBuilderPaths` writes the bag); `src/generate.ts` (calls `deriveSurface` after `compileGrammar`); every emitter and `src/validate/rule-lookup.ts` read; `tools/src/codegen-surface.ts` and `tools/src/validate/common.ts` (`readFacts`'s new path)
- Test: `packages/codegen/src/emitters/surface/__tests__/surface.test.ts`, `packages/codegen/src/compiler/__tests__/surface-opacity.test.ts` (`@ts-expect-error` lines, which the workspace type-check checks, as `opaque-facts.test.ts` does)

**Interfaces:**
- Consumes: Task 3's kind-keyed supertype sets.
- Produces:
  ```ts
  interface SurfaceFacts {
  	readonly typeName: string;
  	readonly factoryName: string | undefined;
  	readonly irKey: string | undefined;
  	readonly typeKey: string | undefined;
  	readonly builderPath: readonly string[] | undefined;
  	readonly builderPathAlternates: readonly (readonly string[])[] | undefined;
  }
  function surfaceOf(node: AssembledNode): SurfaceFacts; // throws when deriveSurface hasn't written the node
  function irSurfaceOf(nodeMap: NodeMap): IrSurface;    // reads NodeMap.metadata
  function deriveSurface(compilation: Compilation): void; // compile.ts's Compilation; writes once, and a second call on the same map throws
  ```
  `rawFactoryNameOf`, `configTypeNameOf`, `fromInputTypeNameOf` and `fromFunctionNameOf` take `SurfaceFacts`.
- `deriveSurface` runs naming in today's order: identity names, the whitespace-arm names, `resolveCollidingNames`, `resolveIrKeys`, then `stampIrSurface`'s plan, builder paths and unexported-key clearing.

- [ ] **Step 1: Write the failing tests**

`surface.test.ts`:
```ts
it('names a collision the way assemble did', () => {
	const compilation = compilationWithCollisions();
	deriveSurface(compilation);
	expect(typeNamesOf(compilation.nodeMap)).toEqual({ foo: 'Foo', _foo: '_Foo', Bar: 'Bar', bar: 'Bar2', _baz: 'Baz', __baz: 'Baz2' });
});
it('refuses a read before the surface is written', () => {
	expect(() => surfaceOf(compilationWithCollisions().nodeMap.nodes.get('foo')!)).toThrow(/surface/);
});
it('refuses a second write', () => {
	const compilation = compilationWithCollisions();
	deriveSurface(compilation);
	expect(() => deriveSurface(compilation)).toThrow(/surface/);
});
```
`compilationWithCollisions()` is a hand-built compilation of six compound kinds: visible `foo`, hidden `_foo`, visible `Bar` and `bar`, and hidden `_baz` and `__baz`, inserted in that order. `typeNamesOf` maps each kind to `surfaceOf(node).typeName`. The expected names are today's rules:
- `renameCollidingHiddenKinds`: a hidden kind beside a visible one becomes `_<Type>`;
- `renameCollidingVisibleKinds`: visible kinds sorted by `compareOrdinal`; the first keeps the name, the rest take `<Type>2`, `<Type>3`, …;
- `renameCollidingHiddenOnlyKinds`: the same, in insertion order.

`surface-opacity.test.ts`:
```ts
declare const node: AssembledNode;
// @ts-expect-error
node.typeName;
// @ts-expect-error
node.irKey;
// @ts-expect-error
node.metadata.typeName;
declare const nodeMap: NodeMap;
// @ts-expect-error
nodeMap.irSurface;
```

- [ ] **Step 2: Run them, and see them fail**

Run: `pnpm exec vitest run packages/codegen/src/emitters/surface/__tests__/surface.test.ts; pnpm --dir packages/codegen exec tsrs --noEmit`
Expected: FAIL. `deriveSurface` doesn't exist, and tsrs reports TS2578 (unused `@ts-expect-error`) on `node.typeName`, `node.irKey` and `nodeMap.irSurface`.

- [ ] **Step 3: Move naming and paths into the surface, give nodes and the map their bags, and delete the fields.** tsrs then lists every reader, and each becomes `surfaceOf(node).<fact>` or `irSurfaceOf(nodeMap)`. A compiler-side reader is a boundary error (spec §4): `scc.ts` was Task 3's, catalog-coverage names by kind, and trivia's readers moved.
- [ ] **Step 4: Run the tests and the suite**

Run: `pnpm exec vitest run packages/codegen/src/emitters/surface && pnpm --dir packages/codegen exec tsrs --noEmit && pnpm exec vitest run packages/codegen packages/tools`
Expected: the new tests pass, and tsrs is clean. The suite has the base's failures, plus the tests that asserted names on the node map (`compiler/__tests__/assemble.test.ts`'s naming cases, `alias-storages`, `bootstrap-upstream`, `ir-surface`). Each of those is moved to read `surfaceOf` after `deriveSurface`, then passes.

- [ ] **Step 5: Regen, compare, validate**

Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
Expected: the status is empty, and `validate history` shows no row change against the base run.

- [ ] **Step 6: Commit**

```bash
git commit -m "refactor(codegen): naming, builder paths and the ir surface move to emitters/surface, behind node and map bags"
```

### Task 5: The render-as-entry check runs on the surface side

**Files:**
- Modify: `compiler/diagnostics/grammar-diagnostics.ts` (`collectGrammarDiagnosticsForGrammar` drops the `renderAsEntryMissingDiagnostics(…textlessLeafKinds(…))` term); `src/generate.ts` (runs it after `deriveSurface`, before the diagnostics are written); `compiler/diagnostics/grammar-diagnostics.ts`'s writer (takes the surface-side records at the position the term held)
- Test: `packages/codegen/src/__tests__/render-as-entry-order.test.ts`

**Interfaces:**
- Produces: `renderAsEntryRecords(nodeMap: NodeMap, linked: LinkedGrammar, raw: RawGrammar): GrammarDiagnostic[]` in `emitters/surface/diagnostics.ts`.

- [ ] **Step 1: Write the failing test.** For a fixture grammar with one textless leaf that lacks a render-as entry, the written records list equals the base commit's, record by record.
- [ ] **Step 2: Run it, and see it fail** (the function doesn't exist)
- [ ] **Step 3: Move the check.** Blocking is decided the same way: the records join `grammarDiagnostics` before `blockedRecords` is evaluated for emission.
- [ ] **Step 4: Run the test, the compiler project and the regen**

Run: `pnpm exec vitest run packages/codegen/src/__tests__/render-as-entry-order.test.ts && pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json; pnpm run regen:all --force && git status --short -- packages/*/.sittir`
Expected: the test passes. The compiler project has no TS6307 from `grammar-diagnostics.ts`, and the status is empty.

- [ ] **Step 5: Commit**

```bash
git commit -m "refactor(codegen): the render-as-entry check runs after the surface is derived"
```

### Task 6: The wall stands

**Files:**
- Modify: `packages/codegen/package.json`: `"type-check": "tsrs --noEmit && tsrs -p tsconfig.compiler.json"`
- Test: `packages/codegen/src/__tests__/compiler-project.test.ts`

- [ ] **Step 1: Write the test**

```ts
it('the compiler project lists no emitter and runs in type-check', () => {
	const project = readJson('packages/codegen/tsconfig.compiler.json');
	expect(project.compilerOptions.composite).toBe(true);
	expect(project.exclude).toContain('src/emitters');
	expect(readJson('packages/codegen/package.json').scripts['type-check']).toContain('tsrs -p tsconfig.compiler.json');
});
```

- [ ] **Step 2: Run the compiler project**

Run: `pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json`
Expected: exit 0. Any TS6307 left is a census edge this plan missed. Cut it the way Task 3 or Task 4 cut its class, then rerun.

- [ ] **Step 3: Prove the wall.** Add `import { surfaceOf } from '../emitters/surface/surface.ts';` to `compiler/link.ts` and rerun. Expected: TS6307 naming `emitters/surface/surface.ts`. Remove the line.
- [ ] **Step 4: Wire it in, then run the phase gates**

Run: `pnpm exec vitest run packages/codegen/src/__tests__/compiler-project.test.ts && pnpm type-check && pnpm lint && pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys && pnpm exec vitest run packages/codegen packages/tools`
Expected: all pass. The glossary-keys count is not above its ceiling, and the suite has the base's failures only.

- [ ] **Step 5: Final regen and validate**

Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
Expected: the status is empty, and there is no row change.

- [ ] **Step 6: Commit**

```bash
git commit -m "build(codegen): type-check runs the compiler project, so a compiler import of an emitter fails"
```

---

## Phase 2 — the rule bag

Starts after the rule-library branch has merged. The branch adds `RuleBase.spelledFields`, `ChoiceRule.literalArmIsText` and the normalized `inAbsentBranch`. Task 7's first step classifies each one by spec §1's rule, and a sittir fact among them joins Task 8's list.

### Task 7: The gate covers every reader; `reservedWordsets` leaves the bag

**Files:**
- Modify: `packages/codegen/src/dsl/__tests__/rule-metadata-layering.test.ts`. `RESTRICTED_NAMES` becomes every export of `dsl/rule-metadata.ts` except `makeRuleMetadata`, the `with*` writers and `withRuleMetadata` (Task 8).
- Modify: `packages/codegen/src/types/rule.ts` (`RuleBase` gains `readonly reservedWordsets?: readonly string[]`); `dsl/rule-metadata.ts` (`reservedWordsets`, `reservedWordsetsOf` and `withReservedWordsets` go; `GLOBAL_WORDSET` moves to `compiler/model/reserved-wordsets.ts`; `normalizeEnumMembers` moves to `dsl/rule-patterns.ts`); the writers and the four readers (link, flatten, collect-slots, node-map)

- [ ] **Step 1: Classify the branch's new rule fields** (above), and write the result into this task.
- [ ] **Step 2: Extend the gate, and see it fail**

Run: `pnpm exec vitest run packages/codegen/src/dsl/__tests__/rule-metadata-layering.test.ts`
Expected: FAIL. It lists link, flatten, collect-slots and node-map (`reservedWordsetsOf`), and `compiler/diagnostics` (`placementOf`, a sanctioned reader that joins the allowed set). The bindings readers of the group-lift helpers (`grammar-bindings.ts`, `input.ts`) were allowlisted before; they stay allowlisted, since that isn't re-ruled here.
- [ ] **Step 3: Move `reservedWordsets` to the rule field, and make the allowed set `dsl/**`, `compiler/diagnostics/**`, `emitters/**`, tests, and the bindings allowlist**
- [ ] **Step 4: Run the gate and the suite, regen** (Phase 2's gate in Global Constraints)
- [ ] **Step 5: Commit**

### Task 8: The variant and surface facts move into the bag

**Files:**
- Modify: `dsl/rule-metadata.ts`. `RuleMetadataShape` gains `variant`, `variantOf`, `definedBy`, `default`, `variantArms`, `flattened`, `tokenForm` and `emptyChoices`. The writer `withRuleMetadata(meta: unknown, facts: Partial<RuleMetadataShape>): RuleMetadata` replaces `withPlacement`, and `mergeRuleMetadata(a: unknown, b: unknown): RuleMetadata` reads nothing.
- Modify: `types/rule.ts`. `RuleAnnotations` loses those keys and `coOptional`; the normalized phase gains `readonly coOptional?: { readonly required: boolean }`. `RuleBase` loses `variantArms`.
- Modify: the DSL writers (`variant()`, enrich's automatic variants, the transform hoists, `arm.default`, `flatten()`, token forms, the `emptyChoices` rewrites); normalize's `buildSeq`; the compiler readers in spec §3's table; `KindIdentity.variantOf` (it moves to `SurfaceFacts`)
- Test: `packages/codegen/src/compiler/__tests__/rule-bag-opacity.test.ts` (`@ts-expect-error` lines, checked by `pnpm --dir packages/codegen exec tsrs --noEmit`)

- [ ] **Step 1: Check the scaffold push.** For typescript, compare `public_field_definition`'s variant children in `.sittir/src/grammar.json` with the model's (`emitReadyModel('typescript')`). If they differ, the push moves into wire. If they agree, it is re-derived from the minted-kind arms in link. Record which, with the two lists, in this step.
- [ ] **Step 2: Write the failing test**

```ts
declare const rule: Rule<'link'>;
// @ts-expect-error
rule.annotations?.variant;
// @ts-expect-error
rule.annotations?.variantOf;
// @ts-expect-error
rule.variantArms;
```

- [ ] **Step 3: Run `pnpm --dir packages/codegen exec tsrs --noEmit`, and see TS2578 on the three lines** (the keys exist today)
- [ ] **Step 4: Move the keys and re-express the compiler readers per spec §3**
- [ ] **Step 5: Run the test, the gate, the suite and the compiler project; regen and validate.** Expected: Phase 2's gate, in Global Constraints.
- [ ] **Step 6: Commit**

---

## Phase 3 — hoisted groups

### Task 9: Measure whether read and render need the seated group

- [ ] **Step 1: List each hoisted group per stable grammar.** For each, give its kind, whether `.sittir/src/grammar.json` holds it as a visible rule (tree-sitter makes it a node) or a hidden one, and whether the parser issues it a kind id.
- [ ] **Step 2: Build a scratch variant** in a throwaway worktree off the Phase 2 head. In it, normalize inlines every hidden hoisted group as tree-sitter does. Run `validate:native` and `validate history --diff` against the base run.
- [ ] **Step 3: Report to brainstorm** for the user. The report gives:
  - per grammar, the groups;
  - the read-render-parse rows that move and the first failing case of each;
  - the generated API declarations that disappear.

  Nothing is committed but the report under `docs/superpowers/probes/`. The phase's code tasks are written from the user's ruling on it.

---

## Phase 4 — the overlay files

### Task 10: Emit `factories/overlays/`

**Files:**
- Modify: `packages/codegen/src/emitters/overlays/build-table.ts` and `polymorphs.ts`, so they emit `factories/overlays/routes.ts` (`Routes`, and the route functions `combinators.ts` holds today), `factories/overlays/groups.ts` (the group namespaces) and `factories/overlays/ir.ts` (`Ir`, `buildTable`). `factories/build-table.ts` and `combinators.ts` are no longer emitted.
- Modify: the importers of the old paths: the grammar package `ir.ts` and `api.ts` templates, the READMEs and the examples. Not checked: whether the portable builders import `build-table.ts` directly. Step 1 checks.
- Test: the emitter snapshot tests that name the old files.

- [ ] **Step 1: List every import of `factories/build-table` and `factories/combinators`** across `packages/` and `examples/`.
- [ ] **Step 2: Write the failing test.** Generate typescript, then check that `factories/overlays/{routes,groups,ir}.ts` exist, that `factories/build-table.ts` doesn't, and that `ir.declaration` has type `Overlay.Group<Table, 'declaration'>`.
- [ ] **Step 3: Emit the split.** The types are named `Overlay.Routes<Table>` and `Overlay.Group<Table, K>`, and everything stays generic over `Table`.
- [ ] **Step 4: Run the type tests and the README snippets.** `pnpm run type-check:examples` and `tests/acceptance/readme-snippets.test.ts` pass.
- [ ] **Step 5: Commit**

### Task 11: The split moved, and changed nothing

**Files:**
- Create: `packages/tools/src/scripts/declaration-moves.ts`. It takes two trees and lists each exported declaration's (name, normalized text) per file.

- [ ] **Step 1: Run it on the base regen and the head regen.**
  - Expected: every declaration from the old files appears exactly once in the new files.
  - The type-name changes `Routes` → `Overlay.Routes` and the group spellings are the only text changes, and they are listed.
  - No other generated file differs.
- [ ] **Step 2: Run `validate:native` and `validate history`.** Expected: no row change.
- [ ] **Step 3: Commit**
