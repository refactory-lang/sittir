# Sittir metadata and overlays Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put every DSL-provided fact in one opaque bag per object, compute whatever is downstream of it on the surface side, make a compiler import of the surface a compile error, and emit the wiring as overlay files.

**Architecture:** A new `emitters/surface/` computes the `ir` surface, builder paths and exportedness after compile, and writes them to `OpaqueFacts` bags on nodes and the node map. Naming stays on the model. The compiler is its own composite TS project that lists no surface-side file, so tsrs refuses a compiler import of the surface (TS6307). A rule's one bag is `annotations`, under its layering gate. The bindings compiler, and later the render seams and preferences, move to the surface side.

**Tech Stack:** TypeScript (ESM, `.ts` imports), tsrs 0.20.1 (TypeScript 7.1.0-beta), vitest, the sittir regen and validate tooling.

**Spec:** `docs/superpowers/specs/2026-12-07-sittir-metadata-overlays-design.md`

**Status:**
- Drafted 2026-12-07 by sittir-design, and amended the same day for the user's rulings on provenance, bindings, one bag and naming.
- Phase 1 (Tasks 1–6) is done on its own PR against master, with no dependency on the rule-library branch. Task 4 was rewritten because naming stays on the model; Tasks 1–3, 5 and 6 stood. Phase 2 is built on master now, as Phase 1 was (brainstorm, 2026-12-08: the rule-library branch is days from merging); whichever of the two lands second rebases over the other.
- Phase 2 is Tasks 7–8, one PR on `feat/metadata-rule-bag`. Task 7 is done. Task 8 is carried whole in this PR, as the user chose on 2026-12-08: 8a (one bag, `annotations`) is done, and 8b's first part (`coOptional` and the render keys become fields) is done, both with byte-identical generated output. 8b is done as well: the rule bag is an opaque brand the rule passes carry unread, and assembly reads it through the arm facts. The generated moves are the `definedBy: "enrich"` labels in `grammar.json` and nine polymorph parents in `node-model.json5`; `parser.c`, factories, types and the crates are byte-identical. Task 8 is ready for review.
- Phase 3 is Task 9: a measurement whose result goes to the user. Its code tasks are written from that ruling.
- Phase 4 is Tasks 10–11.
- Phase 5, the bindings compiler, is Task 12.
- Phase 6, render seams and preferences, is Task 13: a sizing.

## Global Constraints

- Each phase is its own PR, and every phase leaves `pnpm run validate:history` unchanged against its base, numbers compared row by row.
- Phases 1, 3, 5 and 6: `pnpm run regen:all --force` leaves `git status --short -- packages/*/src packages/*/.sittir rust/crates` empty.
- Phase 2: the same, except each grammar's `.sittir/src/grammar.json`, whose diff only moves `fieldSource`, `symbolSource` and `aliasSource` from `metadata` into `annotations`. `parser.c` is byte-identical.
- Phase 4: the generated diff only moves declarations between files (Task 11's check).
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

- [ ] **Step 1: Check the scaffold push.** For typescript, compare `public_field_definition`'s variant children in `.sittir/src/grammar.json` with the model's (`emitReadyModel('typescript')`). Record both lists in this step.
  - If they differ, the push moves into wire.
  - If they agree, it is re-derived in link from the minted-kind arms.
- [ ] **Step 2: Write the failing test**

```ts
declare const rule: Rule<'link'>;
// @ts-expect-error
rule.annotations?.variant;
// @ts-expect-error
rule.annotations?.coOptional;
// @ts-expect-error
rule.metadata;
```

- [ ] **Step 3: Run `pnpm --dir packages/codegen exec tsrs --noEmit`, and see TS2578 on the three lines** (the keys exist today)
- [ ] **Step 4: Make `annotations` the one bag, and re-express the compiler readers per spec §3**
- [ ] **Step 5: Run the test, the gate, the suite and the compiler project; regen and validate.** Expected: Phase 2's gate, in Global Constraints. In each `grammar.json`, `metadata` blocks are gone and their keys appear in `annotations`.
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

---

## Phase 5 — the bindings compiler

Starts after the rule-library branch has merged. Spec §8 sizes it.

### Task 12: `bindings/` leaves the compiler's project

**Files:**
- Modify: `packages/codegen/tsconfig.compiler.json`. `exclude` gains `src/bindings` and `src/scripts/generated-manifest.ts`, and loses the per-file `src/bindings/*` entries.
- Modify: `compiler/compile.ts:45–46`. The `assertPackageBindingsFresh` call and its `bound` guard go.
- Modify: `src/generate.ts`. Before `compileGrammar`, it calls `assertPackageBindingsFresh(pkg)` when `readsGrammarBindings(pkg, evaluation)`.
- Modify: the layering gate. `bindings/**` joins the allowed readers, and the `grammar-bindings.ts` and `input.ts` allowlist goes.
- Test: `packages/codegen/src/__tests__/compiler-project.test.ts`, which gains `expect(project.exclude).toContain('src/bindings')`.

- [ ] **Step 1: Add the assertion, and see it fail**

Run: `pnpm exec vitest run packages/codegen/src/__tests__/compiler-project.test.ts`
Expected: FAIL on `src/bindings`.

- [ ] **Step 2: List `compileGrammar`'s callers** (`search` with `regex=true` for `compileGrammar\(`). Each one other than `generate.ts` loses the freshness assert. Name each in the PR, saying whether the generated-output check covers it.
- [ ] **Step 3: Move the call, and widen the exclude and the gate**
- [ ] **Step 4: Run the compiler project, the gate and the suite; regen and validate**

Run: `pnpm --dir packages/codegen exec tsrs -p tsconfig.compiler.json && pnpm exec vitest run packages/codegen packages/tools && pnpm run regen:all --force && git status --short -- packages/*/src packages/*/.sittir rust/crates && pnpm run validate:native && pnpm run validate:history`
Expected: tsrs exit 0, and the suite has the base's failures only. The status is empty, and `validate history` shows no row change.

- [ ] **Step 5: Commit**

```bash
git commit -m "build(codegen): the bindings compiler leaves the compiler's project; generate asserts bindings freshness"
```

---

## Phase 6 — render seams and preferences

### Task 13: Size the move

- [x] **Step 1: List what moves and what stays.** Cover `resolveRenderRules`' seam resolution, `stampStaticSpacing` and `collectSitePreferences`, with every caller and every compiler-side importer of `render-rules.ts` and `site-preferences.ts`. For each export, say which ones read the options block and which compiler passes use them.
- [x] **Step 2: Propose the split.** The derived facts become fields of the render rules the passes produce. `default` and `origin`, and the slot stamps `optionDefaultArm`, `optionDefaultKind` and `registeredOption`, become surface facts. Give the files and the edges cut.
- [ ] **Step 3: Report to brainstorm.** The phase's tasks are written from the ruling.

**Sizing** (design, 2026-12-07, at 7b6d36edc; read from the code, nothing run).

- **The passes run only from emitters.**
  - `resolveRenderRules` and `stampStaticSpacing` are called only from `emitters/emit.ts`. `stampStaticSpacing` already lives in `emitters/templates.ts`.
  - `collectSitePreferences` is called only from `emitters/emit.ts`, `render-module.ts` and `options.ts`.
- **Three modules form a closed cluster, and they move to `emitters/surface/` whole:**
  - `compiler/model/render-rules.ts`: 1202 lines, 32 exports;
  - `compiler/model/site-preferences.ts`: 334 lines, 10 exports;
  - `compiler/model/site-addresses.ts`: 287 lines, 11 exports.

  No compiler-side file imports their exports, except each other and the two diagnostics below. `render-rules.ts` and `site-preferences.ts` read the options block (two reads each), and `site-addresses.ts` resolves its declarations.
- **The edges to cut:**

| site | what it reads | the cut |
|---|---|---|
| `compiler/diagnostics/grammar-diagnostics.ts`: `indentDiagnostics`, `undeclaredSeparatorDiagnostics` | the options block; `SitePreferencesConfig`, `undeclaredSeparatorSites` | both join Task 5's surface-side diagnostics, and their records keep their place |
| `compiler/model/delimiter-facets.ts`: `stampDelimiterFacets` | `registeredOption`, `optionDefaultArm` | moves with the cluster. Its only caller is `site-preferences.ts`. `stampDelimiterTokens` (assemble) and `delimiterOwners` (delimited) stay |
| node-map: `AbstractAssembledCompound.configSlots`, and through it `soleSlot`, `innerGaps` and `innerSite` | `registeredOption` | become surface functions. Every reader runs after compile: the emitters, sub-factories, and trivia's `innerKinds`/`innerRegions`, which only emitters call |
| node-map: `AssembledSupertype.optionDefaultSubtype` | `optionDefaultArm`, with variant labels | a surface function. Its readers are `emitters/from.ts` and `emitters/overlays/portable/build.ts` |
| `compiler/link.ts:911`, `options: renameRecord(raw.options)` | applies link's rename record to the options block | the surface applies the rename record where it reads the options, as with `renameOwner` in spec §3. Not checked: whether a compile pass reads the renamed options |

- **No write-back.** `collectSitePreferences` writes `registeredOption`, `optionDefaultArm` and `optionDefaultKind` on slots, and `optionDefaultArm` on supertypes, after compile. Those fields go. As with Task 4's exported kinds, the surface keeps a site-preferences record in the map's bag. Its readers are about 25 sites in the emitters, plus `wrapper-chain.ts`, which is already on the surface after Task 2.
- **Render facts.** `spacing`, `arm` and `edgeLiterals` become fields of the render rules `resolveRenderRules` returns, and `default` and `origin` become surface facts on them. Phase 2's interim move of all five keys to render-rule fields stands. The `RenderRule` type of the compiled model stays in the compiler; only seam resolution moves.
- **Size:**
  - 3 modules moved (1823 lines);
  - 1 function split off `delimiter-facets.ts`;
  - 5 node-map getters reworked as surface functions;
  - 4 stamp fields replaced by the map record (about 30 read sites);
  - 2 diagnostics moved;
  - 1 rename application in link moved.
- **Order.** The rule-library branch edits `render-rules.ts` (+291 lines) and `site-preferences.ts` (+31), so Phase 6 starts after the branch merges, and after Phase 1 (which provides Task 5's diagnostics module and the map bag). Its gate is the byte-identical regen.

