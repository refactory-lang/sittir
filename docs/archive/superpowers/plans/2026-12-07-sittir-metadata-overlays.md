# Sittir metadata and overlays Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Put every DSL-provided fact in one opaque bag per object, and let only assembly and the model read it.
- Hydrate every node fully, so that `node-model.json5` is the node map's serialized state.
- Make a compiler import of an emitter a compile error.
- Emit the wiring as overlay files.

**Architecture:**
- A rule's one bag is `annotations`. Its layering gate admits the DSL layer, compiler diagnostics, assembly and the model; the rule passes carry it unread.
- The model works out every fact computed from it, and so does compile's last pass (`deriveSurface`: the `ir` surface, builder paths, exportedness), into typed fields on nodes and the node map.
- A node holds no rule tree. Only the renderer builds templates from the node map's render table.
- The compiler is its own composite TS project that lists no emitter, so tsrs refuses a compiler import of an emitter (TS6307).
- The bindings compiler, and later the render seams and preferences, move out of the compiler.

Phase 1 put the surface facts in `OpaqueFacts` bags under `emitters/surface/`; Phase 7 turns them into fields of the model.

**Tech Stack:** TypeScript (ESM, `.ts` imports), tsrs 0.20.1 (TypeScript 7.1.0-beta), vitest, the sittir regen and validate tooling.

**Spec:** `docs/superpowers/specs/2026-12-07-sittir-metadata-overlays-design.md`

**Status:**
- Drafted 2026-12-07 by sittir-design, and amended the same day for the user's rulings on provenance, bindings, one bag and naming.
- Phase 1 (Tasks 1–6) is done on its own PR against master, with no dependency on the rule-library branch. Task 4 was rewritten because naming stays on the model; Tasks 1–3, 5 and 6 stood. Phase 2 is built on master now, as Phase 1 was (brainstorm, 2026-12-08: the rule-library branch is days from merging); whichever of the two lands second rebases over the other.
- Phase 2 is Tasks 7–8, one PR on `feat/metadata-rule-bag`. Task 7 is done. Task 8 is carried whole in this PR, as the user chose on 2026-12-08: 8a (one bag, `annotations`) is done, and 8b's first part (`coOptional` and the render keys become fields) is done, both with byte-identical generated output. 8b is done as well: the rule bag is an opaque brand the rule passes carry unread, and assembly reads it through the arm facts. The generated moves are the `definedBy: "enrich"` labels in `grammar.json` and nine polymorph parents in `node-model.json5`; `parser.c`, factories, types and the crates are byte-identical. Phase 2 merged as 1db3245b2.
- Phase 3 is Tasks 9 and 9b: the measurement (done 2026-12-08), then hoisting from structure and cycles, merged as 7ff32e9e8 (2026-12-09).
- Phase 4 is Tasks 10–11.
- Phase 5, the bindings compiler, is Task 12: done.
- Phase 6, render seams and preferences, is Task 13: a sizing, done 2026-12-10 on a clean annotations check.
- Phase 7, the node model as the hydrated node, is Tasks 14–19. It was drafted 2026-12-08 from the node-model census, after the user's rulings that day: the bag opens at `AssembledNode`, the node is fully hydrated, and the renderer keeps the node map's table. Task 14 is a measurement that cuts Tasks 15–17. It was measured at `70489f2d3` (census §9). On design's review (2026-12-10), §4's last pass stays at compile's end, and the two stamps that landed after compile move into compile as Task 14b, before Task 15. Tasks 18–19 are replaced by the model package plan's Part 2 (`plans/2026-12-11-model-package.md`, Tasks 6–10), which follows the model package spec (the user, 2026-12-11); Phase 7 here ends at Task 17.

## Global Constraints

- Each phase is its own PR, and every phase leaves `pnpm run validate:history` unchanged against its base, numbers compared row by row.
- Phases 1, 3, 5 and 6: `pnpm run regen:all --force` leaves `git status --short -- packages/*/src packages/*/.sittir rust/crates` empty.
- Phase 2: the same, except each grammar's `.sittir/src/grammar.json`, whose diff only moves `fieldSource`, `symbolSource` and `aliasSource` from `metadata` into `annotations`. `parser.c` is byte-identical.
- Phase 4: the generated diff only moves declarations between files (Task 11's check).
- Phase 7: Tasks 15–17 hold the Phase 1 gate. The record's generated diff is the model package plan's to bound.
- No generated file is hand-edited. Regen runs after the last codegen edit of a task.
- Hand-written source under `packages/codegen/src/` carries no explanatory comments. Every exported declaration a task adds, moves or renames gets its glossary entry in the same commit, through `mcp__infigraph__doc_entry`. `emitters/surface/` files go in a new `docs/glossary/emitters-surface.md`.
- A test that pins a moved internal is updated to the new place. Under the refactor invariant, the gates are the byte-identical regen and `validate history`, not internal tests.
- No API rows: no call path or exported runtime name of a grammar package changes in any phase.
- Commands run from the repo root. The suite is `pnpm exec vitest run packages/codegen packages/tools`. The workspace type-check is `pnpm type-check`, and lint is `pnpm lint`.

## Review Focus

1. **The cleared key.** A reader that saw `undefined` for a node the `ir` plan doesn't export must still see `undefined`, now through `exportedIrKeyOf`. `irKey` stays on the model, so tsrs can't find these readers. Task 4 rechecks the census and tests an unexported keyed node, and its regen covers the emitted files.
2. **A node with no bag.** A node minted after `deriveSurface` ran, or read before it, must fail loudly, not read `undefined` as "no builder". Task 4's `surfaceOf` throws on an unwritten bag, and a test pins it.
3. **The comment builder.** A grammar with no exported `ir.comment` key (rust's `line_comment`/`block_comment`) must keep `defaultTriviaForm` returning `undefined`, as today. Task 4's lookup reads `exportedIrKeyOf`, and its regen covers rust.
4. **A second `deriveSurface`.** The generate step runs once per grammar, but tools call compile and emit helpers directly. A second write to a node bag throws (Task 4 test).
5. **`grammar-diagnostics.json` order.** The render-as-entry records must keep their place among the other records. Task 5's regen covers `.sittir/grammar-diagnostics.json` byte for byte.

## Rebase onto the rule-library branch

Phase 1 was built on master and went to its own PR; the rule-library branch merges over it, or it over the branch, whichever lands second. The branch edits these Phase 1 files (merge base aa46866db, branch head 14a5ff0bf):

| file | the branch's change | Phase 1 task |
|---|---|---|
| `compiler/model/sub-factories.ts` | `elementsSeatOf` (+5 lines) | 2 (moved), 4 |
| `compiler/model/wrapper-chain.ts` | 8 lines | 2 (moved) |
| `compiler/generate.ts` | 26 lines: the bindings input, the diagnostics sink | 2 (moved) |
| `compiler/model/trivia.ts` | `emptyForms` rewritten over a ctx (71 lines). `emptyForms` stays; Task 4 moves the comment lookups and `siblingLeads` | 4 |
| `compiler/model/node-map.ts` | 354 lines of slot derivation and separators. None touch the builder-path fields or `splicedEnvelope` | 4 |
| `compiler/compile.ts` | `staleExpectEntries` (5 lines) | 4 |
| `compiler/diagnostics/grammar-diagnostics.ts` | 37 lines | 5 |
| `emitters/shared.ts`, `emitters/node-common.ts` | 142 and 0 lines | 3 |
| `emitters/node-model.ts`, `emitters/test.ts`, `emitters/is.ts` | 11, 89 and 10 lines | 4 |

- `compiler/model/ir-surface.ts` is unchanged on the branch.
- The branch's hidden-copy work changes which type and kind-id names exist (the renames plan's § V intro). Naming stays on the model, so the branch's regen and Phase 1's regen after the rebase must agree byte for byte.
- Item 24's copies (`dsl/wire/wire.ts`, `dsl/primitives/copy.ts`) touch the rule bag, so they rebase under Phase 2, not Phase 1.
- `bindings/` is Phase 5's, after the branch merges. The branch edits `bindings/routes.ts` (+110 lines) and `emitters/overlays/portable/read-tests.ts` heavily, and no Phase 1 task touches either.
- Task 2 is a rename-only commit so that git carries the branch's edits across the moves.

---

## Phase 1 — the node surface

### Task 1: The compiler's TS project

**Files:**
- Create: `packages/codegen/tsconfig.compiler.json`

**Interfaces:**
- Produces: the check `pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json`. Tasks 2–6 shrink its errors, and Task 6 puts it in codegen's `type-check` script.

- [x] **Step 1: Write the project**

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

- [x] **Step 2: Run it, and see it fail**

Run: `pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json`
Expected: exit 2, only TS6307 errors (32 at 95a63aef1). Every one names a file under `src/emitters/`. The first importers are `bindings/read.ts`, `compiler/assemble.ts`, `compiler/diagnostics/grammar-diagnostics.ts`, `compiler/model/join-seams/file.ts` and `compiler/model/render-rules.ts`. tsrs reports each unlisted file once, so the other census edges (spec §5's table) show as those are cut.

- [x] **Step 3: Commit**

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

- [x] **Step 1: Move each file with `git mv`, and update only import paths** (the lsp-refactor skill's `move-file` updates importers)
- [x] **Step 2: Check that nothing but paths changed**

Run: `git diff -M --stat HEAD` and `git diff -M -U0 HEAD -- packages/codegen/src packages/tools/src`
Expected: every moved file shows as a rename. Every hunk of the second command changes an `import` line, a tsconfig exclude path or a `codegen-surface.ts` module path, and nothing else.

- [x] **Step 3: Type-check and run the suite**

Run: `pnpm type-check && pnpm exec vitest run packages/codegen packages/tools`
Expected: type-check exit 0; the suite has the same failures as the base (compare first failure lines).

- [x] **Step 4: Commit, renames only**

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
- Produces: `buildSupertypeNodeSet(nodeMap: NodeMap): Map<string, ReadonlySet<string>>`, keyed by the supertype's **kind**. The slot classification's supertype tag carries `supertypeKind: string` in place of `supertypeName`. `findSupertypeKindByTypeName` goes, and an emitter that prints the name reads the supertype node's `typeName`.
- `KindEnumEntry` (`emitters/kind-discriminant.ts`) is a kind-id table row. `reserved-wordsets.ts` takes the fields it reads from `GeneratedKindEntry` (`dsl/symbol-table.ts`) instead.

- [x] **Step 1: Write the failing test** `packages/codegen/src/compiler/model/__tests__/slot-kinds.test.ts`

```ts
it('keys a supertype set by kind', async () => {
	const { nodeMap } = await emitReadyModel('python');
	const sets = buildSupertypeNodeSet(nodeMap);
	expect(sets.get('expression')?.has('binary_operator')).toBe(true);
	expect(sets.has('Expression')).toBe(false);
});
```

- [x] **Step 2: Run it, and see it fail**

Run: `pnpm exec vitest run packages/codegen/src/compiler/model/__tests__/slot-kinds.test.ts`
Expected: FAIL. The module doesn't exist yet.

- [x] **Step 3: Move the helpers and key supertype lookups by kind.** `scc.ts` drops its `kindOfTypeName` map, and `slotElementKinds` looks the supertype up by kind.
- [x] **Step 4: Run the test, the compiler project and the suite**

Run: `pnpm exec vitest run packages/codegen/src/compiler/model/__tests__/slot-kinds.test.ts && pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json; pnpm exec vitest run packages/codegen packages/tools`
Expected: the test passes. The project shows no TS6307 from `assemble.ts`, `token-interior.ts`, `scc.ts`, `accessor-classes.ts`, `reserved-wordsets.ts`, `render-rules.ts`, `join-seams/file.ts` or `transpile/conflict-resolutions-file.ts`. The suite has the base's failures only.

- [x] **Step 5: Regen and compare**

Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates`
Expected: empty.

- [x] **Step 6: Commit** (glossary entries moved with their declarations)

```bash
git commit -m "refactor(codegen): the helpers the compiler calls move out of emitters; supertype sets keyed by kind"
```

### Task 4: The surface bag

Naming stays on the model (spec §1). What moves is what's computed from DSL-provided metadata: the `ir` surface, builder paths and exportedness.

**Files:**
- Create: `packages/codegen/src/emitters/surface/surface.ts`. It holds `SurfaceFacts`, `surfaceOf`, `exportedIrKeyOf` and `deriveSurface`; `irSurfaceOf` and `IrSurface`, moved from `emitters/surface/ir-surface.ts`; and `readFacts`, moved from `compiler/opaque-facts.ts`.
- Create: `packages/codegen/src/emitters/surface/trivia.ts`: `COMMENT_IR_KEY`, `defaultTriviaForm`, `spelledTriviaTable` and `siblingLeads`, with their types, from `compiler/model/trivia.ts`. `emptyForms` stays where it is.
- Modify: `compiler/model/node-map.ts`. `AssembledNodeBase` loses `builderPath` and `builderPathAlternates`, and gains `readonly metadata: OpaqueFacts`, created empty. `AssembledNonterminal` loses `splicedEnvelope`.
- Modify: `compiler/types.ts`. `NodeMap` loses `irSurface` and gains `readonly metadata: OpaqueFacts`.
- Modify: `compiler/compile.ts`. The `stampIrSurface` call becomes `stampReservedWordsets`, which `stampIrSurface` ran first.
- Modify: `emitters/surface/ir-surface.ts`. `stampIrSurface`'s body becomes `deriveSurface`'s, with no `irKey` clear. `IrSurface` gains `exported: ReadonlySet<string>` (kinds, from `exportedNodesOf`) and `splicedEnvelopes: ReadonlyMap<AssembledNonterminal, string>`. `resolveBuilderPaths` writes each node's bag.
- Modify: `emitters/surface/spliced-envelopes.ts`. `stampSplicedEnvelopes` returns the map for `IrSurface`, and `splicedEnvelopeOf(slot, nodeMap)` reads it.
- Modify: `src/generate.ts` and `__tests__/helpers/emit-ready-model.ts`, which call `deriveSurface` after `compileGrammar`.
- Modify the readers:
  - builder paths and `irSurface`: `emitters/is.ts` (3), `emitters/node-model.ts` (8), `emitters/overlays/portable/build.ts` (1), `emitters/test.ts` (2), `tools/src/census/hoisted.ts` (1), `tools/src/validate/common.ts` (4);
  - the cleared key, through `exportedIrKeyOf` (spec §4's table): `emitters/node-model.ts`, `emitters/test.ts`, `tools/src/validate/common.ts`, `tools/src/probe/stages.ts`, and the moved trivia lookups;
  - `tools/src/codegen-surface.ts`'s module map.
- Test: `packages/codegen/src/emitters/surface/__tests__/surface.test.ts`; `packages/codegen/src/compiler/__tests__/surface-opacity.test.ts`, whose `@ts-expect-error` lines the workspace type-check checks, as `opaque-facts.test.ts` does.

**Interfaces:**
- Produces:
  ```ts
  interface SurfaceFacts {
  	readonly builderPath: readonly string[] | undefined;
  	readonly builderPathAlternates: readonly (readonly string[])[] | undefined;
  }
  function surfaceOf(node: AssembledNode): SurfaceFacts; // throws when deriveSurface hasn't written the node
  function irSurfaceOf(nodeMap: NodeMap): IrSurface;    // reads NodeMap.metadata; throws before deriveSurface
  function exportedIrKeyOf(node: AssembledNode, nodeMap: NodeMap): string | undefined;
  function deriveSurface(compilation: Compilation): void; // compile.ts's Compilation; a second call on the same map throws
  ```

- [x] **Step 1: Write the failing tests**

`surface.test.ts`:
```ts
it('keeps an unexported key on the model and hides it from the surface', async () => {
	const { nodeMap } = await emitReadyModel('typescript');
	const { exported } = irSurfaceOf(nodeMap);
	const unexported = [...nodeMap.nodes.values()].filter((node) => node.irKey !== undefined && !exported.has(node.kind));
	expect(unexported.length).toBeGreaterThan(0);
	for (const node of unexported) expect(exportedIrKeyOf(node, nodeMap)).toBeUndefined();
});
it('refuses a read before the surface is written', async () => {
	const { nodeMap } = await compileGrammar({ package: grammarPackage('python') });
	expect(() => surfaceOf(nodeMap.nodes.get('module')!)).toThrow(/surface/);
	expect(() => irSurfaceOf(nodeMap)).toThrow(/surface/);
});
it('refuses a second write', async () => {
	const compilation = await compileGrammar({ package: grammarPackage('python') });
	deriveSurface(compilation);
	expect(() => deriveSurface(compilation)).toThrow(/surface/);
});
```

`surface-opacity.test.ts`:
```ts
declare const node: AssembledNode;
// @ts-expect-error
node.builderPath;
// @ts-expect-error
node.metadata.builderPath;
declare const nodeMap: NodeMap;
// @ts-expect-error
nodeMap.irSurface;
```

- [x] **Step 2: Run them, and see them fail**

Run: `pnpm exec vitest run packages/codegen/src/emitters/surface/__tests__/surface.test.ts; pnpm --dir packages/codegen exec tsrs --noEmit`
Expected: FAIL. `deriveSurface` doesn't exist, and tsrs reports TS2578 (unused `@ts-expect-error`) on `node.builderPath` and `nodeMap.irSurface`.

- [x] **Step 3: Move the derivation, give nodes and the map their bags, and delete the fields.** tsrs lists every reader of the deleted fields.
  - tsrs can't list the readers of the cleared key, because `irKey` stays. Spec §4's table is that list, taken from a census at 0ee8b04a3. Before editing, rerun `search` with `regex=true` for `\.irKey\b` over `packages/codegen/src` and `packages/tools/src`. A reader that runs after compile and isn't in the table is a stop for review.
  - `tupleSeatOf` runs both inside the derivation, before the point where the key used to be cleared, and from emitters, after it. Probe it first: for every node of the stable grammars, compare its result with the keys intact and with unexported keys cleared. If the results are equal, it reads `node.irKey` everywhere. If they differ, stop for review.
- [x] **Step 4: Run the tests and the suite**

Run: `pnpm exec vitest run packages/codegen/src/emitters/surface && pnpm --dir packages/codegen exec tsrs --noEmit && pnpm exec vitest run packages/codegen packages/tools`
Expected: the new tests pass and tsrs is clean. The suite has the base's failures, plus any test that read builder paths or `irSurface` on the node map. Each of those reads them through `surfaceOf` or `irSurfaceOf` after `deriveSurface`, and then passes.

- [x] **Step 5: Regen, compare, validate**

Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
Expected: the status is empty, and `validate history` shows no row change against the base run. A generated diff here means some reader saw a different key than before. It is a stop for review, not a revert.

- [x] **Step 6: Commit**

```bash
git commit -m "refactor(codegen): the ir surface, builder paths and exportedness move to emitters/surface, behind node and map bags"
```

### Task 5: The render-as-entry check runs on the surface side

**Files:**
- Modify: `compiler/diagnostics/grammar-diagnostics.ts` (`collectGrammarDiagnosticsForGrammar` drops the `renderAsEntryMissingDiagnostics(…textlessLeafKinds(…))` term); `src/generate.ts` (runs it after `deriveSurface`, before the diagnostics are written); `compiler/diagnostics/grammar-diagnostics.ts`'s writer (takes the surface-side records at the position the term held)
- Test: `packages/codegen/src/__tests__/render-as-entry-order.test.ts`

**Interfaces:**
- Produces: `renderAsEntryRecords(nodeMap: NodeMap, linked: LinkedGrammar, raw: RawGrammar): GrammarDiagnostic[]` in `emitters/surface/diagnostics.ts`.

- [x] **Step 1: Write the failing test.** For a fixture grammar with one textless leaf that lacks a render-as entry, the written records list equals the base commit's, record by record.
- [x] **Step 2: Run it, and see it fail** (the function doesn't exist)
- [x] **Step 3: Move the check.** Blocking is decided the same way: the records join `grammarDiagnostics` before `blockedRecords` is evaluated for emission.
- [x] **Step 4: Run the test, the compiler project and the regen**

Run: `pnpm exec vitest run packages/codegen/src/__tests__/render-as-entry-order.test.ts && pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json; pnpm run regen:all --force && git status --short -- packages/*/.sittir`
Expected: the test passes. The compiler project has no TS6307 from `grammar-diagnostics.ts`, and the status is empty.

- [x] **Step 5: Commit**

```bash
git commit -m "refactor(codegen): the render-as-entry check runs after the surface is derived"
```

### Task 6: The wall stands

**Files:**
- Modify: `packages/codegen/package.json`: `"type-check": "tsrs --noEmit && tsrs -p tsconfig.compiler.json"`
- Test: `packages/codegen/src/__tests__/compiler-project.test.ts`

- [x] **Step 1: Write the test**

```ts
it('the compiler project lists no emitter and runs in type-check', () => {
	const project = readJson('packages/codegen/tsconfig.compiler.json');
	expect(project.compilerOptions.composite).toBe(true);
	expect(project.exclude).toContain('src/emitters');
	expect(readJson('packages/codegen/package.json').scripts['type-check']).toContain('tsrs -p tsconfig.compiler.json');
});
```

- [x] **Step 2: Run the compiler project**

Run: `pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json`
Expected: exit 0. Any TS6307 left is a census edge this plan missed. Cut it the way Task 3 or Task 4 cut its class, then rerun.

- [x] **Step 3: Prove the wall.** Add `import { surfaceOf } from '../emitters/surface/surface.ts';` to `compiler/link.ts` and rerun. Expected: TS6307 naming `emitters/surface/surface.ts`. Remove the line.
- [x] **Step 4: Wire it in, then run the phase gates**

Run: `pnpm exec vitest run packages/codegen/src/__tests__/compiler-project.test.ts && pnpm type-check && pnpm lint && pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys && pnpm exec vitest run packages/codegen packages/tools`
Expected: all pass. The glossary-keys count is not above its ceiling, and the suite has the base's failures only.

- [x] **Step 5: Final regen and validate**

Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
Expected: the status is empty, and there is no row change.

- [x] **Step 6: Commit**

```bash
git commit -m "build(codegen): type-check runs the compiler project, so a compiler import of an emitter fails"
```

---

## Phase 2 — the rule bag

Built on master, not after the rule-library branch (brainstorm, 2026-12-08). The branch adds `RuleBase.spelledFields`, `ChoiceRule.literalArmIsText` and the normalized `inAbsentBranch`. They are classified by spec §1's provenance rule where the two meet: in this phase's PR if the branch has merged first, else in a follow-up commit right after the branch merges, by sittir-implement. A DSL-provided fact among them joins Task 8's list.

### Task 7: The gate covers every reader; `reservedWordsets` leaves the bag

**Files:**
- Modify: `packages/codegen/src/dsl/__tests__/rule-metadata-layering.test.ts`. `RESTRICTED_NAMES` becomes every export of `dsl/rule-metadata.ts` except `makeRuleMetadata` and the `with*` writers.
- Modify: `packages/codegen/src/types/rule.ts`. `RuleBase` gains `readonly reservedWordsets?: readonly string[]`.
- Modify: `compiler/model/node-map.ts`. `AssembledNonterminal` gains the same field and loses `ruleMetadata`, which carried only reserved wordsets (`collect-slots.ts:304`).
- Modify: `dsl/rule-metadata.ts`. `reservedWordsets`, `reservedWordsetsOf` and `withReservedWordsets` go. `GLOBAL_WORDSET` moves to `compiler/model/reserved-wordsets.ts`, and `normalizeEnumMembers` to `dsl/rule-patterns.ts`.
- Modify: the writers and the four readers: link, flatten, collect-slots and node-map.

- [ ] **Step 1: Classify the branch's new rule fields** (above), and write the result into this task. Deferred: the rule-library branch has not merged, so its three fields are classified in a follow-up commit after it does.
- [x] **Step 2: Extend the gate, and see it fail**

Run: `pnpm exec vitest run packages/codegen/src/dsl/__tests__/rule-metadata-layering.test.ts`
Expected: FAIL. It lists:
- link, flatten, collect-slots and node-map, for `reservedWordsetsOf`;
- `compiler/diagnostics`, for `placementOf`. Diagnostics is a sanctioned reader and joins the allowed set.

The bindings readers of the group-lift helpers (`grammar-bindings.ts`, `input.ts`) stay on the allowlist until Phase 5.
- [x] **Step 3: Move `reservedWordsets` to the fields.** The allowed set becomes `dsl/**`, `compiler/diagnostics/**`, `emitters/**`, the tests and the bindings allowlist.
- [x] **Step 4: Run the gate and the suite, then regen.** Expected: byte-identical, since the reserved wordsets aren't written to `grammar.json`.
- [x] **Step 5: Commit**

### Task 8: One bag: `annotations`

**Files:**
- Rename: `types/rule-metadata-brand.ts` → `types/rule-annotations-brand.ts`, holding the brand `RuleAnnotations`.
- Merge: `dsl/rule-metadata.ts` into `dsl/annotations.ts`.
  - `RuleAnnotationsShape` holds `fieldSource`, `symbolSource`, `aliasSource`, `placement`, `variant`, `variantOf`, `default`, `flattened`, `tokenForm` and `emptyChoices`. `hoisted` joins it in Phase 3.
  - `withAnnotations` stays the writer.
  - `readAnnotations(rule: unknown): RuleAnnotationsShape | undefined` is the reader.
  - `mergeAnnotations(a: unknown, b: unknown): RuleAnnotations` reads nothing.
  - The gate test is renamed `annotations-layering.test.ts`.
- Modify: `types/rule.ts`.
  - `RuleBase.metadata` goes, and `RuleBase.annotations` is typed `RuleAnnotations`.
  - The normalized phase gains `readonly coOptional?: { readonly required: boolean }`.
  - The render-rule type gains `spacing`, `arm`, `edgeLiterals`, `default` and `origin` under their own names. Phase 6 moves the last two to the surface.
- Modify:
  - every writer of `metadata` (the DSL's field, symbol and alias edits, enrich, `withPlacement`);
  - `dsl/builders.ts`' `buildSeq`, which writes `coOptional` to the field;
  - `render-rules.ts`' `whitespaceChoice` and its readers (`render-rules.ts:381–515`, `trivia.ts:123`, `node-map.ts:782`), which use the fields.
- Modify: the compiler readers in spec §3's variant table, each re-expressed as that table says.
  - `definedBy` and `KindIdentity.variantOf` become surface facts: `SurfaceFacts` gains `variantOf`.
  - The node's `annotations` getter goes. `emitters/test.ts:152` and `155` and `ir-surface.ts:121` read `tokenForm` through `readAnnotations(node.rule)`.
- Test: `packages/codegen/src/compiler/__tests__/rule-bag-opacity.test.ts`, with `@ts-expect-error` lines checked by `pnpm --dir packages/codegen exec tsrs --noEmit`.

- [x] **Step 1: Check the scaffold push.** For typescript, compare `public_field_definition`'s variant children in `.sittir/src/grammar.json` with the model's (`emitReadyModel('typescript')`). Record both lists in this step.
  - If they differ, the push moves into wire.
  - If they agree, it is re-derived in link from the minted-kind arms.
- [x] **Step 2: Write the failing test**

```ts
declare const rule: Rule<'link'>;
// @ts-expect-error
rule.annotations?.variant;
// @ts-expect-error
rule.annotations?.coOptional;
// @ts-expect-error
rule.metadata;
```

- [x] **Step 3: Run `pnpm --dir packages/codegen exec tsrs --noEmit`, and see TS2578 on the three lines** (the keys exist today)
- [x] **Step 4: Make `annotations` the one bag, and re-express the compiler readers per spec §3**
- [x] **Step 5: Run the test, the gate, the suite and the compiler project; regen and validate.** Expected: Phase 2's gate, in Global Constraints. In each `grammar.json`, `metadata` blocks are gone and their keys appear in `annotations`.
- [x] **Step 6: Commit**

---

## Phase 3 — hoisted groups

### Task 9: Measure whether read and render need the seated group

**Status:** done 2026-12-08. The report is `docs/superpowers/probes/2026-12-08-hoisted-groups-measurement.md`: every hoisted group is a node the parser makes, and inlining the hidden ones moves nothing. The user ruled "Settled: keep hoisting", and that hoisting is informed by structure and by whether enrich inserted the rule to disambiguate a choice (spec §6).

- [x] **Step 1: List each hoisted group per stable grammar.** For each, give its kind, whether `.sittir/src/grammar.json` holds it as a visible rule (tree-sitter makes it a node) or a hidden one, and whether the parser issues it a kind id.
- [x] **Step 2: Build a scratch variant** in a throwaway worktree off the Phase 2 head. In it, normalize inlines every hidden hoisted group as tree-sitter does. Run `validate:native` and `validate history --diff` against the base run.
- [x] **Step 3: Report to brainstorm** for the user. The report gives:
  - per grammar, the groups;
  - the read-render-parse rows that move and the first failing case of each;
  - the generated API declarations that disappear.

  Nothing is committed but the report under `docs/superpowers/probes/`. The phase's code tasks are written from the user's ruling on it.


### Task 9b: Hoisting from structure and enrich's provenance, not a flag a rule pass reads

**Executor:** sittir-implement, from `master` after Phase 2 merges, as one PR.

**Status:** done, merged as 7ff32e9e8 (2026-12-09). Steps 1–2: linked rules are byte-identical before and after for all eight grammars, regen changes no generated file and `validate history` rows do not move. Step 2b: cycles that share members are cut together, and an `inline:` entry that reaches itself is refused (spec §6). Step 3: the flag stays written, since its one remaining reader is ruled.

- [x] **Step 1: Census of `hoisted`.** List every writer (`group()`, enrich's lifts, link's `applyGroupOverrides`) and every reader, each with what it decides. Classify each against spec §6's two facts: structure (a visible rule or alias in the grammar the parser read) or a cycle (a hidden rule whose reference sits in a cycle keeps a group, whoever made the cycle). The DSL layer's own readers may stay. A rule-pass or model use that is neither is named for a ruling.
- [x] **Step 2: Remove the structural reads.** Normalize's `inlineSingleUseHidden` exemption and link's reads of `hoisted` go. A group seats when the grammar holds it as a visible rule or a visible alias, and a hidden rule inlines. Run regen, `validate:native` and `validate history --diff` — Expected: no generated file changes, history +0 −0, as the measurement showed for the exemption. Also dump the rules link writes for each grammar before and after, and compare them — Expected: identical. The rules link writes do not change shape (the user, 2026-12-08: "I just hope that doesn't change the way the linked rule is written"). A difference stops the task for review, even where generated files come out the same.
- [x] **Step 2b: Cycles.** Find the cycle fact once, where link already finds it for the reference it keeps, and stamp it. Normalize keeps a group whose reference sits in a cycle, and assembly seats it, both from that stamp. Test: enrich, then link, normalize and assemble on a recursive hidden `_chain` with an optional clause referring back to it, so `__chain_optional1` seats as on master; and the same shape written by hand in the grammar, with no enrich, also seats.
- [x] **Step 3: The flag itself.** If no reader of `hoisted` is left, the writers stop writing it. Otherwise the remaining readers are listed in the PR body with the ruling each needs. Left: assembly's `seatedOf`, which reads `group()`'s authored mark for the surface view outside cycles (the user, 2026-12-08: "Assembly reads the authored mark").
---

## Phase 4 — the overlay files

### Task 10: Emit `factories/overlays/`

**Status:** done 2026-12-09. `Ir` and `buildTable` are in `overlays/ir.ts`, `Routes` and the route functions in `overlays/routes.ts`, and the group namespace types (`Groups`, `Group`) in `overlays/groups.ts`; group values stay spelled in `buildTable`. typescript's `ir.declaration` is a `Routes` entry, not a group (its groups are `expression`, `primaryExpression`, `type`, `primaryType` and `layout`), so Step 2's test asserts `expression`.

**Files:**
- Modify: `packages/codegen/src/emitters/overlays/build-table.ts` and `polymorphs.ts`, so they emit `factories/overlays/routes.ts` (`Routes`, and the route functions `combinators.ts` holds today), `factories/overlays/groups.ts` (the group namespaces) and `factories/overlays/ir.ts` (`Ir`, `buildTable`). `factories/build-table.ts` and `combinators.ts` are no longer emitted.
- Modify: the importers of the old paths: the grammar package `ir.ts` and `api.ts` templates, the READMEs and the examples. Not checked: whether the portable builders import `build-table.ts` directly. Step 1 checks.
- Test: the emitter snapshot tests that name the old files.

- [x] **Step 1: List every import of `factories/build-table` and `factories/combinators`** across `packages/` and `examples/`.
- [x] **Step 2: Write the failing test.** Generate typescript, then check that `factories/overlays/{routes,groups,ir}.ts` exist, that `factories/build-table.ts` doesn't, and that `ir.declaration` has type `Overlay.Group<Table, 'declaration'>`.
- [x] **Step 3: Emit the split.** The types are named `Overlay.Routes<Table>` and `Overlay.Group<Table, K>`, and everything stays generic over `Table`.
- [x] **Step 4: Run the type tests and the README snippets.** `pnpm run type-check:examples` and `tests/acceptance/readme-snippets.test.ts` pass.
- [x] **Step 5: Commit**

### Task 11: The split moved, and changed nothing

**Status:** done 2026-12-09, over all eight grammars. Every exported declaration appears once; `Ir` is identical once each `Overlay.Group` is expanded; `buildTable` differs only in line wrapping; the tables and `ir` modules differ only in their import path. `validate:native` rows and the collected baseline are identical on the base commit and on the head.

**Files:**
- Create: `packages/tools/src/scripts/declaration-moves.ts`. It takes two trees and lists each exported declaration's (name, normalized text) per file.

- [x] **Step 1: Run it on the base regen and the head regen.**
  - Expected: every declaration from the old files appears exactly once in the new files.
  - The type-name changes `Routes` → `Overlay.Routes` and the group spellings are the only text changes, and they are listed.
  - No other generated file differs.
- [x] **Step 2: Run `validate:native` and `validate history`.** Expected: no row change.
- [x] **Step 3: Commit**

---

## Phase 5 — the bindings compiler

Starts after the rule-library branch has merged. Spec §8 sizes it.

### Task 12: `bindings/` leaves the compiler's project

**Status:** done. Two things differ from the files below. The assert is in `generate.ts::compileForGeneration`, which `generate` and `run-codegen.ts`'s gated compile both call: `gen` compiles in `run-codegen.ts` and hands that compilation to `generate`, so an assert only beside `generate`'s own compile would never run for it. `src/scripts/verify-manifests-cli.ts` also leaves the compiler's project, since it imports the manifest script.

**Files:**
- Modify: `packages/codegen/tsconfig.compiler.json`. `exclude` gains `src/bindings` and `src/scripts/generated-manifest.ts`, and loses the per-file `src/bindings/*` entries.
- Modify: `compiler/compile.ts:45–46`. The `assertPackageBindingsFresh` call and its `bound` guard go.
- Modify: `src/generate.ts`. Before `compileGrammar`, it calls `assertPackageBindingsFresh(pkg)` when `readsGrammarBindings(pkg, evaluation)`.
- Modify: the layering gate. `bindings/**` joins the allowed readers, and the `grammar-bindings.ts` and `input.ts` allowlist goes.
- Test: `packages/codegen/src/__tests__/compiler-project.test.ts`, which gains `expect(project.exclude).toContain('src/bindings')`.

- [x] **Step 1: Add the assertion, and see it fail**

Run: `pnpm exec vitest run packages/codegen/src/__tests__/compiler-project.test.ts`
Expected: FAIL on `src/bindings`.

- [x] **Step 2: List `compileGrammar`'s callers** (`search` with `regex=true` for `compileGrammar\(`). Each one other than `generate.ts` loses the freshness assert. Name each in the PR, saying whether the generated-output check covers it.
- [x] **Step 3: Move the call, and widen the exclude and the gate**
- [x] **Step 4: Run the compiler project, the gate and the suite; regen and validate**

Run: `pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json && pnpm exec vitest run packages/codegen packages/tools && pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
Expected: tsrs exit 0, and the suite has the base's failures only. The status is empty, and `validate history` shows no row change.

- [x] **Step 5: Commit**

```bash
git commit -m "build(codegen): the bindings compiler leaves the compiler's project; generate asserts bindings freshness"
```

---

## Phase 6 — render seams and preferences

### Task 13: Size the move

- [x] **Step 1: List what moves and what stays.** Cover `resolveRenderRules`' seam resolution, `stampStaticSpacing` and `collectSitePreferences`, with every caller and every compiler-side importer of `render-rules.ts` and `site-preferences.ts`. For each export, say which ones read the options block and which compiler passes use them.
- [x] **Step 2: Place the passes.** This was first proposed as a move to `emitters/surface/`, with the stamps in a map bag. It was placed again on 2026-12-08 under spec §1's amended line and §9: option registration is the model's, at compile; seam resolution is the renderer's; the stamps stay on the model.
- [x] **Step 3: Report to brainstorm.** The report is the placement below. Any tasks left in the phase are written from the ruling on it.
  - **Ruled (brainstorm, 2026-12-08):** the gate check stays. The annotations gate's import matcher runs over `site-preferences.ts`, `site-addresses.ts` and `render-rules.ts` without its directory exemption, together with a scan for direct `.annotations` reads. The phase closes on a clean report, and a bag read found there is a finding for review, not a pass.
  - **First run (design, 2026-12-08, on the rule-bag branch):** the three modules are clean once Phase 2's render-rule fields land. The one finding is Phase 2's: the arm facts were moved out of the model into a DSL reader that 11 files call. §3 keeps them on the model, so Phase 2 moves them back to stamps before it merges. The check is rerun after that.
  - **Rerun (implement, 2026-12-10, master `70489f2d3`):** clean. `render-rules.ts`, `site-preferences.ts` and `site-addresses.ts` import nothing from `dsl/annotations.ts` and name neither `annotations` nor `ruleMetadata`. The phase closes with the placement below; no task is added. Only the three modules' own text was checked, not what their imports read.

**Placement** (design, 2026-12-08, against spec §9; read from master `db926947c` and the rule-library branch's `registerOptions`; nothing run).

- **Option registration is at compile.** The rule-library branch moves it there: `registerOptions` runs right after assembly and stamps `registeredOption`, `optionDefaultArm` and `optionDefaultKind`, and `collectSitePreferences` registers nothing. Those stamps are model facts and stay where they are. There is no map bag and no record outside the model.
- **`configSlots`, `soleSlot`, `innerGaps` and `innerSite` stay on the model.** They read `registeredOption`, so Phase 7 stamps them after `registerOptions` (spec §4).
- **`AssembledSupertype.optionDefaultSubtype`** reads `optionDefaultArm` and variant labels, both model facts, so it stays on the model.
- **The render facts.** `spacing`, `arm` and `edgeLiterals`, and a whitespace arm's `default` and `origin`, are fields of the render rules `resolveRenderRules` returns. Phase 2's interim move made them so.
- **The cluster stays.** `render-rules.ts`, `site-preferences.ts` and `site-addresses.ts` stay in `compiler/model/`, inside the compiler's project. `stampDelimiterFacets` stays with its caller, `collectSitePreferences`.
- **The diagnostics stay.** `indentDiagnostics` and `undeclaredSeparatorDiagnostics` are compiler diagnostics, and those may read the options block.
- **Link's `renameRecord(raw.options)`** applies link's rename record to the options block, a grammar-level table, not a rule's bag, so it stays. Not checked: whether a compile pass reads the renamed options.
- **What is left.** Nothing moves. The ruling decides whether Phase 6 closes with this placement or keeps one check: the annotations gate over the three modules (spec §9's unchecked line).

---

## Phase 7 — the node model is the hydrated node

Spec §1 and §4: a node is fully hydrated and holds no rule tree, the model works out every fact the record holds, and `node-model.json5` is the node map's serialized form, less ids and cycle guards. The node-model census (`docs/superpowers/notes/2026-12-08-node-model-census.md`) lists every read and every fact. Phase 7 starts after Phase 2 and the rule-library branch merge. Tasks 15–17 edit the files Phase 2 edits (`node-map.ts`, `assemble.ts`, link), and the branch moves option registration to compile (`registerOptions`), which Tasks 14 and 15 build on.

Gates:
- Tasks 15–17 and 19: the regen is byte-identical (the Phase 1 gate) and `validate history` is unchanged.
- Task 18: the generated diff holds only each grammar's `.sittir/node-model.json5`, and `validate history` is unchanged.

### Task 14: Measure the moves

Nothing is committed but the result, which is appended to the census note as its §9 and sent to design. Tasks 15–17 are cut from it.

**Status:** measured at `70489f2d3`, and reviewed by design on 2026-12-10. Census §9a found `configSlots` reading a stamp written after compile, and the factory map and `defaultDelimiter` reading site preferences, against spec §4's last pass. Both stamps need no renderer, so Task 14b moves them into compile, and Tasks 15–17 are cut from §9 below.

- [x] **Step 1: Imports.** For each computation in spec §4's table, and for each module in `emitters/surface/`, list:
  - its imports from `emitters/` outside `emitters/surface/`, with Infigraph `get_file_deps`;
  - whether it reads an option registration (`registeredOption`, `optionDefaultArm`, `optionDefaultKind`, which `registerOptions` stamps at compile) or a stamp `collectSitePreferences` writes after compile (a spacing site's default, `delimiterFacets`);
  - whether it reads the renderer's tables (`resolveRenderRules`' output, join stamps).
- [x] **Step 2: Construction order.** For each getter in census §7c, say whether it reads another node: a value's node, `storageNodeOf` of another kind, the node map, or a cycle guard (`#computing`). Say also whether it reads an option registration or a stamp `collectSitePreferences` writes.
- [x] **Step 3: Separators.** Over the five grammars, check that for every list, `separatorRule !== undefined` equals `separatorCandidateKindNames.length > 0`.
  Expected: equal everywhere. A list where they differ is a stop for review.
- [x] **Step 4: Report.** One table per step. Stop rules:
  - a computation that can't leave `emitters/` without pulling an emitter in is a stop for review;
  - a getter that reads an option registration joins the four the census names, and is stamped after `registerOptions`;
  - a getter that reads a stamp `collectSitePreferences` writes is stamped after it.

### Task 14b: One time for the model's stamps

**Status:** done. The stamps are moved, a single root's pair ranks by the longer address and emit refuses the rest. Step 1's one read in the window is none: `registerOptions` reaches none of the seven. `delimiterOf` was already assembly's (`stampDelimiterTokens`), so only `delimiterRole` was late; census §9 is corrected. The regen has no generated diff, no row moves and no committed grammar is refused. The two-root case is tested on compiled typescript.

The two stamps that today land after compile move into compile, so every fact the model holds has one answer once `compileGrammar` returns.

**Ruled** (design, 2026-12-10, on implement's report that compile's stamped list arm can differ from emit's): compile resolves the options block without the render rules' spacing sites, so typescript's `item:/separator` and `item:/separator/kind` both reach only the kind site there, and declaration order picks `comma` where emit, seeing every site, gives the preference-address spec's `semi`. Compile is the departure. The fix ranks a single root's pair as that spec's "Resolving: scope by site set" does ("Within a single root the rule degenerates to the longer path winning"), and refuses at emit any pair that only spacing sites rank. Plain depth for every tie is not taken, since the spec defines specificity "on the site set rather than on path length" for two roots. Resolving once at compile against every site would need the joins and `stampStaticSpacing` at compile, against §9's placement, so it isn't queued.

**Files:**
- Modify: `compiler/model/site-preferences.ts`.
  - `registerOptions` also stamps each resolved list site's arm: a delimiter site's onto the list's `resolvedDelimiterArm`, a separator site's onto `resolvedSeparatorArm`. It reads the same `resolveSitePreferences(config, false)` result it registers from, with undeclared separator sites left out (`isUndeclaredSeparator`), as `collectSitePreferences` does today.
  - `collectSitePreferences` stamps nothing: it returns the sites. `stampResolvedDefaults` goes.
- Modify: `compiler/model/site-addresses.ts::resolveLabels`. Where two declarations reach the identical set of the sites a resolution sees, and one's address has the other's as its prefix (`isPrefixOf`, wildcards included), the longer one ranks after it and wins. The longer address's sites always lie within the shorter's, so compile and emit can't disagree on such a pair. A binding against a declaration keeps the glossary's rule, the declaration winning, and pairs from different roots keep today's order. `registerOptions`, the render-rule pass and `collectSitePreferences` all rank this way.
- Modify: `site-preferences.ts::collectSitePreferences` refuses with `option-address-invalid`, naming both addresses, any site whose arm differs from the arm compile stamped (a list's delimiter or separator) or registered (a choice site). The message says the pair ranks only through spacing sites, which compile doesn't see, so one address must extend the other.
- Scope (working standard 7): `registerOptions`' choice-site registrations have had the same two resolutions all along, so they are in the fix and in the test.
- Modify: wherever `registerOptions` is called at compile (`compiler/diagnostics/grammar-diagnostics.ts::collectGrammarDiagnosticsForGrammar`, and the test helper `__tests__/helpers/linked.ts::assembleUnsurfaced`). `stampDelimiterFacets(nodeMap)` runs right after it.
- Modify the glossary entries: `registerOptions`, `collectSitePreferences`, `stampResolvedDefaults` (delete), `stampDelimiterFacets`, `AssembledList::resolvedDelimiterArm`, `AssembledList::resolvedSeparatorArm`, `separatorRequired` ("stamped once resolution has run" becomes "stamped by `registerOptions`").
- Test: `compiler/__tests__/compile-stamps.test.ts`.

- [x] **Step 1: Readers before the new place.** With Infigraph `find_all_references`, list every reader of `configSlots`, `soleSlot`, `delimiterOf`, `delimiterRole`, `delimiterFacets`, `resolvedDelimiterArm` and `resolvedSeparatorArm` that runs between assembly and the new `stampDelimiterFacets` call, `registerOptions` included.
  Expected: none. A reader there is a stop for review: it reads today's earlier answer.
- [x] **Step 2: Write the failing test.** After `compileGrammar` alone (no emit), for python and rust:
  - python `string_start`'s and rust `raw_string_literal_start`'s `configSlots` names are `['prefix']` (census §9a, item 1);
  - for every list over the eight grammars, `resolvedDelimiterArm` and `resolvedSeparatorArm` equal what `collectSitePreferences` resolves for the list's sites after the renderer's rules exist;
  - implement's repro, as a unit test: typescript `object_type_content` with `'item:/separator': preference('comma')` beside `item:/separator/kind` resolves `semi` from compile alone and from emit. It is red before the ranking change;
  - a two-root pair that ties at compile and differs only through spacing sites is refused at emit with `option-address-invalid`;
  - over the eight grammars, every choice site's registered arm equals `collectSitePreferences`' arm.
- [x] **Step 3: Run it, and see it fail.**
  Run: `pnpm exec vitest run packages/codegen/src/compiler/__tests__/compile-stamps.test.ts`
  Expected: FAIL. `configSlots` is `[]` for both kinds, and no list holds an arm.
- [x] **Step 4: Move the stamps.** As in Files.
- [x] **Step 5: Run the test, tsrs and the suite.** Task 15's commands. Expected: the test passes, tsrs is clean, the suite has the base's failures only.
- [x] **Step 6: Regen, compare, validate.** Task 15's commands.
  Expected: no generated diff, no row moves and no refusal. A diff from a single-root tie that declaration order decides today, or a refusal in a committed grammar, stops for review. Today the surface reads `configSlots`' earlier answer for the two kinds and the emitters the later one (census §9a, item 1), so a diff in python `string_start`'s or rust `raw_string_literal_start`'s surface output is the earlier answer going away: a stop for review, with the diff.
- [x] **Step 7: Commit**
  ```bash
  git commit -m "refactor(codegen): a list's declared arms and the delimiter facets are stamped at compile"
  ```

### Task 15: Hydrate the node

**Status:** done, merged in `9e40ba34e`. No node holds a rule tree. Three things differ from the steps below. `configSlots`, `soleSlot` and the compound's `parameterless` are stamped by one pass, `stampConfigFacts`, that `completeNodeMap` runs after `hydrateSlotRefs`: at the points named below, slot references are still unresolved. A read before the pass throws. `innerGaps`' tree comes from the node map's table through its context, and a hand-built test map holds an empty template for each node. The discovery tools read a compound's rule from the render table and a leaf's or a list's from the simplified one, and print what they printed before. The regen has no generated diff and no row moves.

**Files:**
- Modify: `compiler/model/node-map.ts`.
  - The constructors keep no tree.
  - `rule`, `simplifiedRule`, `renderRule`, `separatorRule`, `separatorTokenArms`, `annotations` and `diagnosticRule` go. `ruleMetadata` is no longer a member (census §9a, item 4).
  - Each getter in census §7c becomes a field, stamped where census §9c places it:
    - `configSlots` and `soleSlot` read other nodes, `registeredOption` and the delimiter facets. They are stamped by a pass after `stampDelimiterFacets`, at compile.
    - The compound's `parameterless` reads other nodes behind a cycle guard (`#computing`). The pass in `assemble.ts` after every node exists, beside `stampFixedWordFolds`, stamps it, and a node met again while its own value is computing reads as the guard reads today.
    - `innerGaps` and `innerSite` are methods taking a context (census §9a, item 4). They read their tree from the node map's kind table, as the assembly passes do (census §7c), and stay methods.
    - `writtenWordOf` and `separatorRequired` are functions. `writtenWordOf` reads its owner's render rule from `nodeMap.normalizedRules`. `separatorRequired` reads `resolvedSeparatorArm`, which Task 14b stamps at compile.
    - Every other §7c getter reads only its own node, so its constructor stamps it.
- Modify: `compiler/assemble.ts`, `compiler/model/delimited.ts`, `delimiter-facets.ts`, `full-form.ts` and `site-preferences.ts`, and `compiler/simplify.ts`. Their reads of another kind's tree read `nodeMap.normalizedRules[kind]`, or the `simplifiedRules` table assembly already passes.
- Modify the emitters (census §7a):
  - the 10 `separatorRule !== undefined` reads become `separatorCandidateKindNames.length > 0`, which census §9d found equal for every list;
  - `templates.ts`' three `?? node.renderRule` fallbacks go;
  - `emitSymbol`'s helper check reads `ctx.rules[name]`;
  - the 7 per-node reads read the stamped facts. Each new field's name is the name of the getter or function that computes it today (`fieldTaggedLiterals`, `interiorOf`'s tree, and so on). A fact with no name yet is named in Task 14's report, and the name is checked against the glossary before use.
- Modify the tools: `discover/assemble-shape-census.ts`, `classify.ts` and `separated-lists.ts` read `compilation.normalized` by kind.
- Test: `compiler/__tests__/node-hydration.test.ts`.

- [x] **Step 1: Write the failing test.**
  ```ts
  it('holds no rule tree on any node, slot or value', async () => {
  	for (const grammar of ['typescript', 'rust', 'python']) {
  		const { nodeMap } = await emitReadyModel(grammar);
  		for (const node of nodeMap.nodes.values()) expect(ruleObjectsReachableFrom(node)).toEqual([]);
  	}
  });
  ```
  `ruleObjectsReachableFrom` walks own properties, through slots, values and arrays. It reports any object whose `type` is a rule type and that holds a rule's `id`. It doesn't follow a reference to another node. The helper is the test's own.
  Also add a `@ts-expect-error` row for each of `node.renderRule`, `node.simplifiedRule`, `node.rule` and `list.separatorRule`.
- [x] **Step 2: Run it, and see it fail.**
  Run: `pnpm exec vitest run packages/codegen/src/compiler/__tests__/node-hydration.test.ts`
  Expected: FAIL. Every compound reports its `simplifiedRule` and `renderRule`.
- [x] **Step 3: Hydrate.** tsrs lists every reader of the deleted members. Census §7 is the expected list, and a reader it doesn't name is a stop for review.
- [x] **Step 4: Run the test, tsrs and the suite.**
  Run: `pnpm exec vitest run packages/codegen/src/compiler/__tests__/node-hydration.test.ts && pnpm --dir packages/codegen exec tsrs --noEmit && pnpm exec vitest run packages/codegen packages/tools`
  Expected: the test passes, tsrs is clean, and the suite has the base's failures only.
- [x] **Step 5: Regen, compare, validate.**
  Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
  Expected: the status is empty and no row moves. A generated diff is a stop for review.
- [x] **Step 6: Commit**
  ```bash
  git commit -m "refactor(codegen): a node holds no rule tree; its constructor stamps the facts read from them"
  ```

### Task 16: The model's last pass

**Files:**
- Move, rename-only, as its own commit: `emitters/surface/{surface,ir-surface,sub-factories,wrapper-chain,spliced-envelopes,trivia}.ts` move to `compiler/model/`. Move their glossary entries from `docs/glossary/emitters-surface.md` to `docs/glossary/compiler-model.md` with `doc_entry rekey`.
  - The functions `deriveSurface` and `sub-factories` reach in `emitters/shared` (14) and `emitters/kind-discriminant` (6) move with them (census §9b), in the same commit. Each keeps its name and its module's file name, under `compiler/model/`, and its emitter callers import it from there. Before the move, print the names with the census §9 walk, one line per function, into the commit message.
  - A reached function that reads an emitter-only type or table is a stop for review.
- Keep: `emitters/surface/diagnostics.ts` stays with the emitters, beside the render-as-entry check (spec §4).
- Modify: `compiler/compile.ts`. `compileGrammar` calls `deriveSurface` last. After Task 14b, nothing it reaches reads a stamp written after compile (census §9b's two stamp columns, both now written at compile).
- Modify: `src/generate.ts` and `__tests__/helpers/emit-ready-model.ts`, which no longer call it.
- Modify: `compiler/model/node-map.ts`. `AssembledNodeBase` gains `builderPath`, `builderPathAlternates` and `exported`, and loses `metadata`. Each new member is a getter over a write-once private slot, and it throws before `deriveSurface` writes it.
- Modify: `compiler/types.ts`. `NodeMap` gains `irSurface` and loses `metadata`.
- Delete: `surfaceOf`, `irSurfaceOf`, `readFacts`, and the node's and map's `OpaqueFacts`. The slot bag's one writer is the tools' synthetic slots (`origin`). Not checked whether a compiler writer remains: Step 3's tsrs run lists any. If none remains, `origin` becomes a slot field and `OpaqueFacts` goes.
- Modify the readers: `exportedIrKeyOf(node)` drops its `nodeMap` argument and reads `node.exported`. Every `surfaceOf` and `irSurfaceOf` reader reads the field.
- Test: `surface.test.ts` moves beside its module and reads fields. `surface-opacity.test.ts` becomes the throw rows: a read before the pass throws, and a second `deriveSurface` throws.

**Status:** done. `completeNodeMap` ends with `deriveSurface`, so `compileGrammar` and the surface-side check of a blocked diagnosis both return a surfaced map. The node, map and slot fact bags are gone; the tools' synthetic slot holds `origin` as a field. `compileSurfaced` is deleted. The regen has no generated diff.

- [x] **Step 1: Write the failing test.** In python's compilation (`compileGrammar({ package: grammarPackage('python') })`), the `module` node has `builderPath` set, and `nodeMap.irSurface.exported` holds `module`.
- [x] **Step 2: Run it, and see it fail.** Run: `pnpm exec vitest run packages/codegen/src/compiler/model/__tests__/surface.test.ts`. Expected: FAIL, because `compileGrammar` doesn't derive the surface.
- [x] **Step 3: Move, wire, delete the bags.** Commit the rename-only move first.
- [x] **Step 4: Run the tests, tsrs and the suite.** These are Task 15's commands. Expected: green, and the base's failures only.
- [x] **Step 5: Regen, compare, validate.** These are Task 15's commands. Expected: no generated diff and no row moves.
- [x] **Step 6: Commit**
  ```bash
  git commit -m "refactor(codegen): compile ends with the surface pass, which writes node and map fields instead of bags"
  ```

### Task 17: The record's facts land on the model

**Files:**
- Modify, for each row of spec §4's table: the computation moves into the model's last pass, at compile, and writes its field. The emitter functions census §9b counts for the row move with it into `compiler/model/`, keeping their names. A function two rows reach moves with the first row that reaches it, and the later row imports it from there:
  - `layout`, `spelledTrivia`, `reservedWordsets`: none;
  - the factory map: `factory-map` 7, `shared` 12, `interior` 36, `render-options-rs` 2;
  - `bareAccepts`, `textLeavesThrough`: `from` 5, `shared` 17, `kind-discriminant` 2;
  - `shownAs`: `node-model` 1, and the factory map's `fieldAliasMap`, so it follows the factory map's row;
  - `interiorPart`: `interior` 15, `shared` 1;
  - `defaultDelimiter`: `factories` 1;
  - a slot's `chain`: none;
  - `seat`, `elementSeats`: `shared` 46, `factories` 37, `interior` 13, `overlays/polymorphs` 5, `kind-discriminant` 3, `refine-emit` 3, `node-model` 1.
- Modify: the emitters that computed or read the fact. They read the field. `buildNodeModel` reads the fields and still writes today's keys, so `node-model.json5` doesn't change in this task.
- Modify: `emitters/factory-map.ts`. `buildFactoryMap` runs once, in the last pass, and the factory map is the fields. Its emitter callers read the fields.
- Test: `compiler/__tests__/record-facts.test.ts`. For each table row, the python model holds the fact on the object spec §4 names.

**Status:** done, one commit per row, with no generated diff. Departures from the steps:
- `defaultDelimiter` is a getter on `AssembledList` over `resolvedDelimiterArm`, not a stored copy.
- The record's `registered`, `optionDefault` and `separator` are derived by the record builder from facts the slot and the list already hold. The slot holds `valueSource` and `blank`. Task 18 drops the `separator` key, and its readers read the list.
- The check that a shown storage has a node stays with the record builder.
- `factoryArgumentsOf` and `takesDirectParam` split the factory's slot decision from its type text, which the `seat` row needed.
- Refusals the surface pass raises now fire while the model is built instead of at first emit: an unsupported or ambiguous lexed interior, a group key that spells its own seat, and a numeric slot that is no part of a decimal spelling. `compileGrammar` keeps the grammar's records on such a refusal, so `grammar-diagnostics.json` is still written.

- [x] **Step 1: Write the failing test.** Take one assertion per row from python's current `node-model.json5`, for example `module`'s `builderPath`, a list's `defaultDelimiter` and a slot's `chain`.
- [x] **Step 2: Run it, and see it fail.**
- [x] **Step 3: Move each computation.** Make one commit per table row, each regen-checked. The factory map's row comes before `shownAs`'s.
- [x] **Step 4: Run the tests, tsrs and the suite.** Expected: green, and the base's failures only.
- [x] **Step 5: Regen, compare, validate.** Expected: no generated diff, `node-model.json5` included.
- [x] **Step 6: Commit** (one per row)

### Task 18: One serializer

**Replaced** by the model package plan, Part 2 (Tasks 8 and 9).

**Replaced** by the model package plan's Part 2 (`plans/2026-12-11-model-package.md`), where the record is the node model's declared shapes written out, with no exclusions list. Nobody executes this task; its text stays as the record of what Part 2 replaces.

**Files:**
- Modify: `emitters/node-model.ts`.
  - One serializer writes the map, each node, each slot and each value: every own field, and every getter that takes no argument.
  - It writes a reference to another node as that node's kind name.
  - It leaves out the members named in `RECORD_EXCLUSIONS`, the ids and cycle guards of spec §1, and nothing else.
  - `serializeNode`, `serializeSlot` and `serializeValue` go.
- Modify the readers to the class's names. They are `bindings/input.ts` (`NodeModelNode`), `bindings/facts.ts`, `tools/src/validate/common.ts` (`parseNodeModel`), `rust/crates/sittir-parity-tests/tests/read_census.rs`, `scripts/ci/paired-refs/built-text.mjs`, and the tests that `JSON.parse` the file (census §1).
- Test: `emitters/__tests__/node-model-serializer.test.ts`.

- [ ] **Step 1: Write the failing test.** For each model class, every member is either written by the serializer or in `RECORD_EXCLUSIONS`. A python node's record equals the serializer's output for the class instance.
- [ ] **Step 2: Run it, and see it fail.**
- [ ] **Step 3: Write the serializer and move the readers.**
- [ ] **Step 4: Run the tests, tsrs, the suite and the Rust parity test.**
  Run: `pnpm exec vitest run packages/codegen packages/tools && cargo test -p sittir-parity-tests`
  Expected: green, and the base's failures only.
- [ ] **Step 5: Regen, compare, validate.**
  Run: `pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
  Expected: the status lists only `packages/*/.sittir/node-model.json5`, and no row moves. In the record diff:
  - every removed key reappears under its class name;
  - every added key is a class fact;
  - no value changes under a key that kept its name.
  Any other change is a stop for review.
- [ ] **Step 6: Commit**
  ```bash
  git commit -m "refactor(codegen): node-model.json5 is the node map's serialized state"
  ```

### Task 19: The tools read the record's facts

**Replaced** by the model package plan, Part 2 (Tasks 8 and 9).

**Replaced** by the model package plan's Part 2 (`plans/2026-12-11-model-package.md`, Task 9). Nobody executes this task.

**Files:**
- Modify: `tools/src/validate/common.ts`. `parseNodeModel`'s rebuilt facts (`flagTokens`, `delimiterFacets`, `slotDefaults`, `relaxes`, `factorySlots`, `isLeafKind`; census §4, item 1) read the record's fields. `factorySlotMetaOf` reads the slot's facts.
- Modify: `emitters/node-model-read.ts`. Any helper whose fact the record now holds goes.
- Test: the tools suite. `LoadedNodeModel`'s tables are unchanged for the five grammars, which is checked by comparing each table's JSON before and after.

- [ ] **Step 1: Write the comparison.** Before the change, dump every `LoadedNodeModel` table for the five grammars to a scratch file.
- [ ] **Step 2: Read the fields.**
- [ ] **Step 3: Compare.** Expected: every table is equal. A difference is a stop for review.
- [ ] **Step 4: Run the suite and `validate history`.** Expected: the base's failures only, and no row moves.
- [ ] **Step 5: Commit**
  ```bash
  git commit -m "refactor(tools): the node-model reader reads the record's facts instead of deriving them again"
  ```
