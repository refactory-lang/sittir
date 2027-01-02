# Emitters on the Pinned Builders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every generated `.ts` and `.rs` file comes out of an emitter that runs in the pinned child process and builds its module through the pinned grammar builders, with every generated file byte-identical to today's.

**Architecture:**
- **The generator** computes each module's emit input: plain data, from the NodeMap.
- **The pinned child** gets a new mode, `emit`. It picks the module's emitter from a table typed by module key, builds the module through `@semmetree/typescript`'s or `@semmetree/rust`'s builders from the pinned build, renders it with the pinned engine, and returns the text.
- **Order of work:** modules move over one group per PR, smallest first. Rust comes after `@semmetree/rust` joins the pin. Before any of that, two censuses report the files and the constructs the builders can't yet express.

**Tech Stack:** TypeScript (ESM, `.ts` imports), tsx, the pinned child process (`bindings/read.ts`, `bindings/pinned-reader.child.ts`), the pinned build (`bootstrap.json`, `semmetree bootstrap`), oxfmt, vitest, tsrs.

**Spec:** `docs/superpowers/specs/2026-12-09-emitters-on-pinned-builders-design.md` (approved by the user, 2026-12-09).

**Status:** Task 1 done (2026-12-10): its census is in Task 1 notes, and it added Task 22b. Task 22 is out: the vocabulary generator isn't migrated (the user, 2026-12-10, "Leave it out"). Task 5 done: the `emit` mode, with the portable build as its first module. Task 6 done: the four small modules. Task 7 done: the three engine modules. Task 8 done: the consts and options modules. Task 9 done: the type guards. Task 10 done: the three type modules are built from emit inputs through the pinned builders, with text only at the factory-sourced fields that Task 10 names. Task 11 done: the client utils module. Task 16 done: the node tests. Task 21 done: the grammar shapes. The other tasks from 2 on keep their own checkboxes. Executor: smtree-implement, one task per PR unless a task says otherwise. They start once the model package plan's Part 2 merges (the user, 2026-12-11: "After model Part 2"), with that plan's Part 3 fitted in between them. Each PR ticks its task and this line. Task 18 done: the five small Rust modules. Task 19 done: the render options. Task 20 done: the render module. Task 22b done: the bindings modules. Task 23 done: the factory-source rebuilds.

## Global Constraints

**Output**
- What a generated file says doesn't change; its layout may. A difference from today's text is one of layout, and a render option reproduces today's layout: rendered with it, the file is byte-identical to today's. TypeScript is compared after oxfmt; Rust as written. A layout no render option reproduces is a gap, and its fix is that render option, added upstream.

**Emitters**
- **No fallback.** An emitter never falls back to a string, a parsed snippet or a verbatim node.
- **No facts in the emitter.** An emitter never reaches the NodeMap, and decides no fact its emit input doesn't state.
- **The split rule.** Everything in a module that depends on what it is generated from (the grammar, or the vocabulary or source file a tool generates from) comes from its emit input. What every module of its kind spells the same way is the emitter's own.
- **Builders.** Emitters use the pinned engine's default builders, wrapped by `pinnedGapsOf`, as the portable emitter does.

**No table at run time**
- Generated code reads no generated table at run time (the user, 2026-12-23: "I don't like using generated tables at run time"). What the generator knows at a call is written there as code. Task 14b does this for the loose builders, and Tasks 6 and 7 of `docs/superpowers/plans/2026-11-13-portable-generated-builders.md` for the portable ones. No emitter adds a table.

**Emit inputs**
- Emit inputs are plain data: strings, numbers, booleans, arrays and plain objects.
- They never hold the source text of a construct: a type, an expression or a statement.
- Their modules take shared types from `@semmetree/model` and from the files `EMITTER_INPUTS` lists (`packages/codegen/src/bootstrap/pinned-types.ts`), such as `@semmetree/types/query-plan`. The pinned type check reads those from the workspace, as it reads codegen's own files (model package spec, "The end state"). It reads every other `@semmetree/*` type from the pinned build, so an input takes one only for a value the emitter writes out as it comes, as it does a `StructureRow`.

**Gaps**
- A construct the pinned builders can't express is `emit-pinned-gap`. It halts generation. A layout of today's text that no render option of the pinned renderer reproduces is a layout gap, which the census finds (Task 4).
- The fix lands in the grammar package on master, then a pin bump. Nothing works around it.

**Generation**
- Generated source stays ASCII.
- No generation step reads facts back out of generated text. The one exception is the bundle hash, over `node.rs` and `options.rs` as written.
- The `emit` memo keeps one entry per grammar and module, replaced when its emit input or its emitter changes. A request names no output file, so a run that writes to another folder reads the same entry.

**Repo rules**
- Hand-written source under `packages/codegen/src/` and `packages/tools/src/` carries no explanatory comments.
- Every new exported declaration gets its `docs/glossary/` entry in the same PR, and `semmetree tool glossary-keys` must not rise.
- No spec, plan, PR or task numbers in code, comments or docs.
- Generated files are never hand-edited.

**Verification** (every PR, the working standards' three-way rule): targeted probes; `pnpm run validate:native` then `pnpm run validate:history`, every row unchanged; `pnpm test`, any new failure isolated by stash-and-rerun.

## Review Focus

1. **A module with nothing to say for a grammar.** Examples: `consts.ts` with no interiors or bitflags, `kinds.ts` or `reparse-hosts.ts` absent. The emitter must write exactly today's text, or no file where today there is none. Tested by the recipe's step 6 (an empty-input case) and Task 6.
2. **Non-ASCII text in a fact**, such as a grammar literal or a regex pattern. It must escape exactly as today's string emitter escapes it, `\u` form included. Tested in Task 8.
3. **A gap mid-run.** `emit-pinned-gap` halts generation before any file is written, so no grammar is left half-regenerated. Tested in Task 5.
4. **A memo slot written by another branch.** Worktrees share the main checkout's `scratchpad/bootstrap/<sha>/reads`. An entry whose input hash differs re-runs the emitter; it never returns the other branch's text. Tested in Task 5.
5. **A grammar without bindings.** It has no portable modules, so its portable files are removed as today, never emitted empty. Tested in Task 17.

---

## The module recipe

Tasks 6–23 each move one group of modules. Each follows these steps, with the names its task gives.

- [ ] **Step 1: Baseline.** From the branch base:
  - Run `SMTREE_REGEN_FORCE=1 pnpm run regen:all`, then `git status --porcelain -- packages rust`. Expected: empty.
  - For each of the eight grammars, time a cold run: `/usr/bin/time -p pnpm exec tsx packages/cli/src/cli.ts gen --grammar <g> --all --output packages/<g>/src`.
  - Run `pnpm run validate:native` for the `validate:history` baseline.
- [ ] **Step 2: The emit input type.** In `packages/codegen/src/emitters/inputs/<group>.ts`, declare `<Name>EmitInput` for each module, following the split rule. Add each module key to `EmitInputs` (Task 5).
- [ ] **Step 3: Write the failing fact test.** In `packages/codegen/src/emitters/__tests__/<group>-input.test.ts`:
  - `<name>EmitInput(<fixture>)` equals a literal expected input.
  - The fixture is the node map the emitter's string tests use today. The assertions are the facts those tests assert.
  - Run `pnpm exec vitest run packages/codegen/src/emitters/__tests__/<group>-input.test.ts`. Expected: FAIL, `<name>EmitInput` is not defined.
- [ ] **Step 4: The generator side, still writing strings.**
  - Replace `emit<Name>(…): string` with `<name>EmitInput(…): <Name>EmitInput` in the emitter's file, and `<name>Text(input: <Name>EmitInput): string`.
  - `<name>Text` reads only the input: that proves the input carries every fact.
  - Run the fact test. Expected: PASS.
  - Regenerate as in step 1. Expected: `git status --porcelain -- packages rust` empty.
  - Commit: `refactor(codegen): <group> reads its emit input`.
- [ ] **Step 5: The emitter.** In `packages/codegen/src/emitters/pinned/<group>.ts`, write `emit<Name>: PinnedEmitter<'<key>'>` and register it in `EMITTERS` (Task 5). It builds the module root through the builders it is given.
- [ ] **Step 6: The spelling test.** In `packages/codegen/src/emitters/pinned/__tests__/<group>.test.ts`, run the emitter through the pinned build (Task 5's `emitThroughPin`).
  - **A small input:** the rendered text equals the literal text `<name>Text` gives for it.
  - **The empty input** (Review Focus 1): the same check on an input with nothing to say.
- [ ] **Step 7: Wire it.**
  - In `packages/codegen/src/generate.ts`, the module's text comes from `(await emitGenerated(grammar, { module: '<key>', input })).text`.
  - Delete `<name>Text`, and the string-assertion tests that steps 3 and 6 now cover.
- [ ] **Step 8: Gate.**
  - `pnpm run type-check:pinned-types` exits 0.
  - Regenerate as in step 1. Expected: `git status --porcelain -- packages rust` empty in all eight grammars.
  - `pnpm run validate:native && pnpm run validate:history`: every row unchanged.
  - `pnpm test`: no new failure.
  - Time each grammar's cold run as in step 1, and record both times per grammar in the PR body.
  - `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`: no rise.
- [ ] **Step 9: A gap stops the task.** If step 8 halts on `emit-pinned-gap`:
  - Leave the branch as it is and report the module, the construct and the pin to smtree-brainstorm.
  - The fix lands upstream in its own PR, then a pin bump as in Task 4. The task resumes on the new pin.
- [ ] **Step 10: Commit and PR.**
  - Commit: `refactor(codegen): <group> through the pinned builders`.
  - Tick the task in this plan and update the Status line.
  - Open the PR from a new branch off `master`.

A file Task 1's census lists that no task below names goes to the task that moves its writer.

A fact one module's emit input needs from another module's emitter (Task 1 notes, emit order) is computed by the generator side, from the node map, before either module moves. Tasks 7, 10, 11, 16 and 17 come before the modules whose facts they read today.

---

### Task 1: Census of the generated files

Report only, before any code. The report goes to smtree-brainstorm and into this task's notes.

**Files:**
- Modify: this plan (Task 1's notes)

- [x] **Step 1: List the files.** For each grammar in `allGrammars()`, list every `.ts` and `.rs` file under `generatedRootsFor(grammar)` (`packages/codegen/src/scripts/generated-manifest.ts`). Leave out napi's `index.d.ts` and loader. Add the three tools generators' outputs:
  - `packages/types/src/vocabulary/*` from `packages/tools/src/vocabulary`;
  - `packages/codegen/src/grammar-shapes/grammar-shape.*.ts`;
  - `examples/*.generated.ts`.
- [x] **Step 2: Name each file's writer.** For each file, name the emitter code that writes it today (`generate.ts` and `run-codegen.ts` show which result field each comes from). Give its line count per grammar and the task below it belongs to.
- [x] **Step 3: List the emit order.** List the modules whose emit input needs another module's facts:
  - `src/factories/raw.ts` needs `src/factories/objects.ts`'s builder names;
  - `src/render/hash.rs` and `src/hash.ts` need `src/render/node.rs` and `src/render/options.rs`;
  - any other the census finds.
- [x] **Step 4: Report.** Send the table to smtree-brainstorm, and paste it here under "Task 1 notes".

### Task 1 notes

Taken at master `70489f2d3`. `<g>` is `packages/<grammar>`, `<crate>` is `rust/crates/semmetree-<grammar>`. Cells are line counts; `-` means the grammar has no such file. 40 module paths, 304 files, 1995398 lines.

| file | writer (`emitters/`) | task | csharp | go | java | python | regex | rust | scm | typescript |
|---|---|---|---|---|---|---|---|---|---|---|
| `<g>/src/portable/build.ts` | `pinned child, mode portableBuild` | 5 | - | 2386 | 27991 | 92161 | - | 114644 | - | 130471 |
| `<g>/src/descriptor.ts` | `index-file.ts::emitDescriptor` | 6 | 29 | 36 | 36 | 36 | 29 | 36 | 29 | 36 |
| `<g>/src/index.ts` | `index-file.ts::emitIndex` | 6 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 |
| `<g>/src/reparse-hosts.ts` | `reparse-hosts.ts::emitReparseHosts` | 6 | - | - | 23 | 39 | - | 39 | - | 42 |
| `<g>/vitest.config.ts` | `config.ts::emitConfig` | 6 | 13 | 13 | 13 | 12 | 12 | 12 | 12 | 12 |
| `<g>/src/api.ts` | `engine.ts::emitApi` | 7 | 57 | 63 | 54 | 55 | 48 | 62 | 49 | 63 |
| `<g>/src/backend.ts` | `engine.ts::emitBackend` | 7 | 214 | 214 | 214 | 214 | 214 | 214 | 214 | 214 |
| `<g>/src/render-engine.ts` | `engine.ts::emitRenderEngine` | 7 | 50 | 50 | 50 | 50 | 50 | 50 | 50 | 50 |
| `<g>/src/consts.ts` | `consts.ts::emitConsts` | 8 | 89 | 157 | 114 | 166 | 14 | 130 | 12 | 116 |
| `<g>/src/options.ts` | `options.ts::emitOptions` | 8 | 16 | 16 | 16 | 18 | 16 | 19 | 16 | 29 |
| `<g>/src/is.ts` | `is.ts::emitIs` | 9 | 2577 | 1544 | 1887 | 2114 | 480 | 2595 | 319 | 2684 |
| `<g>/src/kinds.ts` | `types.ts::emitTypesModules` | 10 | 621 | 302 | 382 | 368 | 100 | 488 | 80 | 511 |
| `<g>/src/types-internal.ts` | `types.ts::emitTypesModules` | 10 | 312 | 109 | 187 | 222 | 11 | 261 | 48 | 204 |
| `<g>/src/types.ts` | `types.ts::emitTypesModules` | 10 | 31878 | 14298 | 18115 | 18802 | 3164 | 28189 | 2680 | 27364 |
| `<g>/src/utils.ts` | `client-utils.ts::emitClientUtils` | 11 | 5071 | 2159 | 2710 | 2707 | 437 | 3941 | 384 | 4343 |
| `<g>/src/factories/loose.ts` | `overlays/builder-namespace.ts::builderNamespaceFiles` | 12 | 438 | 257 | 221 | 264 | 67 | 423 | 61 | 310 |
| `<g>/src/factories/overlays/groups.ts` | `overlays/builder-namespace.ts::builderNamespaceFiles` | 12 | 95 | 67 | 35 | 30 | 16 | 121 | 20 | 89 |
| `<g>/src/factories/overlays/ir.ts` | `overlays/builder-namespace.ts::builderNamespaceFiles` | 12 | 2834 | 790 | 1021 | 2645 | 387 | 1249 | 156 | 1935 |
| `<g>/src/factories/overlays/routes.ts` | `overlays/builder-namespace.ts::builderNamespaceFiles` | 12 | 7071 | 1254 | 1827 | 6212 | 1020 | 1469 | 306 | 3292 |
| `<g>/src/factories/strict.ts` | `overlays/builder-namespace.ts::builderNamespaceFiles` | 12 | 438 | 252 | 221 | 263 | 67 | 419 | 58 | 310 |
| `<g>/src/ir-strict.ts` | `overlays/builder-namespace.ts::builderNamespaceFiles` | 12 | 12 | 12 | 12 | 12 | 12 | 12 | 12 | 12 |
| `<g>/src/ir.ts` | `overlays/builder-namespace.ts::builderNamespaceFiles` | 12 | 12 | 12 | 12 | 12 | 12 | 12 | 12 | 12 |
| `<g>/src/factories/coerce.ts` | `from.ts::FromEmitter` | 13 | 14957 | 6620 | 7962 | 9957 | 1810 | 13411 | 1352 | 13562 |
| `<g>/src/factories/objects.ts` | `factories.ts::finalize` | 14 | 25104 | 13184 | 14872 | 17642 | 2628 | 24787 | 1870 | 25439 |
| `<g>/src/factories/raw.ts` | `factories.ts::finalizeDispatch` | 14 | 619 | 361 | 401 | 435 | 123 | 561 | 83 | 583 |
| `<g>/src/factories/records.ts` | `factories.ts::finalizeRecords` | 14 | 34364 | 16361 | 20028 | 21402 | 3359 | 31910 | 2453 | 35475 |
| `<g>/src/wrap.ts` | `wrap.ts::WrapEmitter` | 15 | 30452 | 17256 | 18819 | 23377 | 3157 | 31237 | 2468 | 30903 |
| `<g>/tests/nodes.test.ts` | `test.ts::emitTests` | 16 | 6157 | 2836 | 3339 | 4968 | 986 | 4122 | 517 | 5663 |
| `<g>/src/portable/index.ts` | `overlays/portable/surface.ts` | 17 | - | 3501 | 4177 | 5744 | - | 11136 | - | 8957 |
| `<g>/src/portable/map.ts` | `overlays/portable/typed.ts` | 17 | - | 9827 | 12317 | 39881 | - | 67726 | - | 66517 |
| `<g>/src/portable/table.ts` | `overlays/portable/index.ts` | 17 | - | 114310 | 14307 | 22455 | - | 58189 | - | 43185 |
| `<crate>/src/lib.rs` | `native-crate.ts::nativeCrateFiles` | 18 | 166 | 166 | 166 | 166 | 166 | 166 | 166 | 166 |
| `<crate>/src/render/field_ids.rs` | `field-id-rust.ts::emitFieldIdRust` | 18 | 110 | 51 | 84 | 78 | 17 | 96 | 19 | 88 |
| `<crate>/src/render/kind_ids.rs` | `kind-id-rust.ts::emitKindIdRust` | 18 | 1276 | 638 | 795 | 775 | 230 | 1017 | 191 | 1084 |
| `<crate>/src/render/mod.rs` | `render-module.ts::libRsContents` | 18 | 12 | 12 | 12 | 12 | 12 | 12 | 12 | 12 |
| `<crate>/src/render/options.rs` | `render-options-rs.ts` | 19 | 13941 | 4610 | 8525 | 7208 | 441 | 11271 | 1137 | 10356 |
| `<crate>/src/render/hash.rs` | `render-module.ts::emitHashFiles` | 20 | 10 | 10 | 10 | 10 | 10 | 10 | 10 | 10 |
| `<crate>/src/render/node.rs` | `render-module.ts::emitRenderModule` | 20 | 61682 | 29236 | 38441 | 40159 | 7372 | 55328 | 6128 | 58806 |
| `<g>/src/hash.ts` | `render-module.ts::emitHashFiles` | 20 | 8 | 8 | 8 | 8 | 8 | 8 | 8 | 8 |
| `<g>/src/records.ts` | `render-module.ts::emitRenderModule` | 20 | 1291 | 648 | 777 | 701 | 129 | 1040 | 116 | 1226 |

**Tool generators.**

| files | writer | count, lines | task |
|---|---|---|---|
| `codegen/src/grammar-shapes/grammar-shape.<g>.ts` | `grammar-shapes/emit-grammar-shape.ts` | 8, 55491 | 21 |
| `codegen/src/grammar-shapes/upstream/**/grammar.d.ts` | the same, `emitUpstreamDeclarationSource` | 8, 32 | none names it; goes to 21 |
| `types/src/vocabulary/**` and `<g>/tests/vocabulary-restated.test-d.ts` (python, rust, typescript) | `tools/src/vocabulary/index.ts::generate` | 209, 15660 | none: out (Task 22) |
| `examples/*.generated.ts` | `tools/src/emit/factory-source.ts` | 6, 1986 | 23 |
| `tools/tests/emit/__generated__/*.generated.ts` | the same | 12, 1209 | none names it; goes to 23 |

**Generated `.ts` and `.rs` outside the roots Step 1 lists.**

| files | writer | task |
|---|---|---|
| `<crate>/build.rs` | `native-crate.ts::nativeCrateFiles` | 18 |
| `<g>/tests/map-fits.portable.test-d.ts` (go, java, python, rust, typescript) | `overlays/portable/typed.ts` | 17 |
| `<g>/.smtree/portable.typed.ts` (git-ignored) | the same | 17 |
| `<g>/grammar.bindings.ts` (go, java, python, rust, typescript; 657 lines) | `semmetree tool bindings-inventory --write` | **none** |

`native/index.d.ts` is left out, as Step 1 says.

**Emit order.** A module on the left needs a fact another module's emit produces today.

| module | needs | task |
|---|---|---|
| `factories/raw.ts` | `objects.ts`'s builder names and forms, read from its text | 14 |
| `render/hash.rs`, `src/hash.ts` | the texts of `render/node.rs` and `render/options.rs` | 20 |
| `render/node.rs` | its own declarations, read back from an unboxed text pass for sizes, boxing and bridges | 20 |
| `factories/overlays/*` | reachability scanned from emitted lines | 12 |
| `api.ts`, `render-engine.ts` | `WrapEmitter.rootTreeTypeName` | 7, before 15 |
| `types.ts` | the builder namespace's `entryRows` and `wires` | 10, before 12 |
| `utils.ts` | `FactoryEmitter.structure`, filled as the factory modules are walked | 11, before 14 |
| `tests/nodes.test.ts`, `portable/*` | the template emitter's render bodies | 16, 17 |

For the rows whose task comes before the task of the module they need, the fact has to be computed by the generator side before either module moves.

**For review.**
1. `grammar.bindings.ts` is a generated `.ts` file that no task names and that the goal covers. It needs a task, or the goal says it is out. **Ruled** (brainstorm, 2026-12-10): it is in, since the spec's goal covers every generated module and its non-goals leave out only files other tools generate. Task 22b moves it.
2. 204 of the vocabulary generator's 209 files are hand-written files in which it rewrites heritage clauses in place (`restatedSources`). An emitter that builds the whole module would have to carry the hand-written content in its emit input, which the emit-input rules forbid (no source text of a construct). Task 22 needs a ruling: it builds only the clauses, or these files stay as they are. **Ruled** (the user, 2026-12-10, "Leave it out"): the vocabulary generator stays as it is, all 209 files, outside the migration.
3. Tasks 6 and 12 both name `ir.ts`, `ir-strict.ts`, `factories/loose.ts` and `factories/strict.ts`. Their one writer is `builderNamespaceFiles`, so the table puts them in 12. **Agreed** (brainstorm, 2026-12-10); Task 6 no longer names them.

### Task 2: The pin moves to master and holds `@semmetree/rust`

Its own PR, gated as a pin bump.

**Files:**
- Modify: `bootstrap.json` (`sha`: the PR's base commit on master, full 40 digits)
- Modify: `packages/codegen/src/bootstrap/bootstrap.ts` (`BOOTSTRAP_PACKAGES = ['scm', 'typescript', 'rust'] as const`)
- Modify: `packages/codegen/src/bootstrap/pinned.ts` (`PinnedBuild.rust: typeof import('@semmetree/rust')`, imported from `packages/rust/dist/index.js`)
- Modify: `.github/actions/bootstrap/action.yml` (the description names the three packages)
- Modify: `docs/glossary/bootstrap.md` (`BOOTSTRAP_PACKAGES`, `PinnedBuild`)
- Test: `packages/codegen/src/bootstrap/__tests__/bootstrap.test.ts`, `packages/codegen/src/bootstrap/__tests__/pinned.test.ts`

**Interfaces:**
- Produces: `PinnedBuild.rust`, which later tasks use for `@semmetree/rust`'s pinned engine.

- [x] **Step 1: Write the failing tests.**
  - `bootstrapSteps(sha, dir)` includes `pnpm -C packages/rust run build` and `pnpm -C rust/crates/semmetree-rust run build`.
  - `isBootstrapped(dir)` is false for a marker naming only `scm typescript`.
  - In `pinned.test.ts`, the probe loads `pinned.rust`.
- [x] **Step 2: Run them.** `pnpm exec vitest run packages/codegen/src/bootstrap`. Expected: FAIL on all three.
- [x] **Step 3: Implement the package list and `PinnedBuild.rust`.**
- [x] **Step 4: Build and check.**
  - `pnpm exec tsx packages/cli/src/cli.ts bootstrap`: it builds the new pin.
  - The bootstrap tests pass.
  - `pnpm exec vitest run packages/codegen/src/bindings` passes. The bindings read to the same facts, patterns and round trip.
  - `SMTREE_REGEN_FORCE=1 pnpm run regen:all` leaves `git status --porcelain -- packages rust` empty.
- [x] **Step 5: Commit and PR.** `build(bootstrap): the pin moves to master and holds @semmetree/rust`. Removing the old pin's tree under `scratchpad/bootstrap/` is the user's call. Say so in the PR body.

**Status:** done. Since 2026-12-24 the pin is dd69e2f711dfdda6a68bfef5cc9d9000666ad659, which has the first vocabulary PR; the emitters use its builder, form and slot names, and the cast at `genericTypesIn` is gone. The first pin was 7a088b4923bada884603e9a60a7b281b460d28fc. Its tree under `scratchpad/bootstrap/` stays until every open branch has merged the new pin, and removing it is the user's call. The first pin's generated surface reads a list slot as its items and renames some kinds and slots, so the pinned vocabulary and facts readers and the portable emitter follow it in this change; a forced regeneration leaves every generated file unchanged.

### Task 3: Census of pinned gaps

A diagnostic tool plus its report, before any emitter is written.

**Files:**
- Create: `packages/tools/src/census/rebuild-gaps.ts`
- Create: `packages/cli/src/commands/tool/rebuild-gaps.ts`
- Modify: `packages/cli/src/commands/tool/index.ts` (register in `toolModules`)
- Modify: `packages/tools/src/index.ts` (`export { run as rebuildGaps, type RebuildGapsOptions }`)
- Modify: `docs/glossary/`, `docs/cli-command-glossary.md` (regenerated)
- Test: `packages/tools/tests/rebuild-gaps.test.ts`

**Interfaces:**
- Produces: `run(opts: RebuildGapsOptions): Promise<number>`, with `RebuildGapsOptions { grammar?: GrammarName; file?: string; json?: boolean }`.
- Produces: `gapsOf(items: readonly RebuildItem[], rebuild: (item: RebuildItem) => RebuiltItem): RebuildReport`. Its totals reconcile: `items === equal + refused.length + differing.length`. The types:
  - `RebuildItem { readonly file: string; readonly index: number; readonly language: 'typescript' | 'rust'; readonly source: string }`
  - `RebuiltItem = { readonly rendered: string } | { readonly refused: string }`
  - `RebuildReport { readonly items: number; readonly equal: number; readonly refused: readonly { file: string; index: number; message: string }[]; readonly differing: readonly { file: string; index: number; line: number; expected: string; actual: string }[] }`

- [x] **Step 1: Write the failing tests.** Drive `gapsOf` with a fake `rebuild`:
  - an item whose render equals its source counts as `equal`;
  - an item whose rebuild throws is listed in `refused` with the thrown message;
  - a `.rs` item whose render differs is listed in `differing` with its first differing line;
  - totals reconcile.
- [x] **Step 2: Run them.** `pnpm exec vitest run packages/tools/tests/rebuild-gaps.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement.**
  - **The unit** is each top-level item of each file Task 1 lists, parsed with the typescript engine for `.ts` and the rust engine for `.rs`.
  - **The rebuild** goes through the builders from the item's own parse, as the factory round-trip validator rebuilds a fixture (`validate/common.ts::buildFactoryNodeFromReference`), with the item's trivia.
  - **The comparison** for `.ts` is `formatSource` of the rendered item against `formatSource` of the item's source; for `.rs`, exact bytes.
  - Follow the tool conventions in `.claude/project-workflow.md` ("Diagnostic tools").
- [x] **Step 4: Run the tests.** Expected: PASS. Then the tools build, lint, glossary keys and CLI glossary.
- [x] **Step 5: Run the census.** Run `pnpm exec tsx packages/cli/src/cli.ts tool rebuild-gaps --grammar <g> --json` for all eight grammars, on this task's branch (based on master after Task 2 merged).
  - The report names the workspace commit and the pin.
  - It lists any change to `packages/{common,typescript,rust}` or `rust/crates/semmetree-{core,typescript,rust}` between them (`git diff --stat <pin>..HEAD -- …`).
- [x] **Step 6: Report.** Send smtree-brainstorm the gaps grouped by construct, with item counts and files, and the Rust layout differences grouped by construct. Paste the summary under "Task 3 notes". Commit and PR the tool: `feat(tools): rebuild-gaps census`.

**Status:** done, in its PR. The tool is `semmetree tool rebuild-gaps`; the rebuild runs in the pinned child as the `rebuildFile` mode, since the pinned build's engine returns typed arena nodes that the wrapped-tree dispatch of `buildFactoryNodeFromReference` cannot read.

### Task 3 notes

Taken at the pin `7a088b492`, workspace `02a7bebbe` plus this task; no change to `packages/{common,typescript,rust}` or `rust/crates/semmetree-{core,typescript,rust}` since the pin. 296 generated files, 73,612 top-level items: equal 20,218, refused 50,248, differing 3,146. The walker reads each item's slots by the pinned `querySlots` accessors and builds from the children built the same way; a kind with no slots is built from its source text, a list node from its items as arguments. Counts below are items.

Refused, by cause:

| items | files | cause |
|---|---|---|
| 15,215 | 48 `.rs` | no builder for `VisibilityModifierPub` |
| 10,925 | 16 `.rs` | no builder for `ImplItemPositiveClause` |
| 8,529 | 16 `.rs` | no builder for `AttributeInput` |
| 2,674 | 8 `.rs` | no builder for `AttributedTypeParameter` |
| 1,172 | 8 `.rs` | no builder for `AttributedParameter` |
| 7,297 | 97 `.ts` | no builder for `NumberDecimal` |
| 1,470 | 10 `.ts` | `_template_chars`: a pattern arm kind (`<kind>_arm1`, `comment_arm2`, `term`, `class_range`, ...) has no `$with` |
| 1,273 | 9 `.ts` | no builder for `FormalParametersElementsReceiverGroup` |
| 1,179 | 198 `.ts` | no builder for `ImportStatementClauseFrom` |
| 294, 40, 8, 8 | 42, 32, 8, 8 `.ts` | no builder for `ExportStatementDefaultFromClauseFrom`, `...StarFrom`, `...NsFrom`, `ExportStatementDefaultDeclarationDefaultKw` |
| 98 | 22 `.ts` | `escape_sequence.content: text must be a string` (an escape's text arrives as a config) |
| 8 + 8 | `.ts`, `.rs` | `CatchClauseGroup`; `Argument`, `UseWildcardGroup`, `ExpressionStatementWithSemi` |
| 21 files | `factories/objects.ts`, `factories/records.ts`, `types.ts` of go, java, python, regex, rust, scm, typescript | the pinned typescript parser refuses the file: a template-literal type with an escaped backslash before `${` (`` `\\${string}` ``), which `tsc` accepts. A grammar variance between tree-sitter and the compiler, so a grammar patch (Task 4) |

Not checked: whether each "no builder" kind needs a builder upstream or a mapping in the walker to its parent's builder. The pinned `build` has no entry named for these kinds (`visibilityModifier`, `attributeItem` and the like exist, the arm kinds do not). Task 4 rules each.

Differing (3,146), by cause of the first differing line:
- 2,128 `.rs` items: a `macro!{ ... }` invocation (`records_codec!`, the render nodes) whose token tree the render writes on one line without the spaces the source has;
- 88 `.rs` items: a leading `::` path spelled `use::path`, losing the space after `use`;
- 897 `.ts` items: an object type or literal the render writes across lines where the source writes it on one line; the formatter keeps the break;
- 32 `.ts` items: the reverse, the render writing on one line what the source breaks; and one item the render replaces with its neighbour (a doc comment before an `export type`).

Not measured: trivia. The rebuild passes none of the item's comments or blank lines through, so a `.ts` item with a leading comment compares by its code.


### Task 4: Close the census's gaps upstream

Scoped by Task 3's report: smtree-brainstorm adds one step per gap class here when the report lands.
- Each fix lands in the grammar package on master (a builder, the renderer or a render option), through the grammar workflow, with its own gates.
- **Layout** (the user, 2026-12-12: "i'm okay if the format of the emitted code changes"): emitters write the renderer's defaults and pass no render options, except typescript's one-line object-type sites (Step 5). A default that is wrong against the reference (rustfmt, tsc's printer) is fixed at the default, as an API row. The census keeps one render-option table per grammar and renders each differing item a second time with it. An item equal under the table is reproduced and listed with the options it needed; `differing` counts only the gaps.
- **A broken struct literal or pattern's trailing comma** (after the layout PR). rustfmt writes the comma in a broken struct expression or struct pattern unless its last element is the base (`..b`) or rest (`..`), after which rustc refuses one. The layout PR defaults those field lists to `None`. To reach rustfmt, the base and rest become the list's final seat in rust's grammar. That's a design row, `accepts-invalid-syntax` if upstream takes `S { ..b, }` (not checked), and the list mechanism's final-seat stamp tells the render to write no trailing separator after a final-seat element. Then the default returns to `TrailingIfBroken`, and an explicit `Trailing` is refused after a base or rest. Owners: smtree-design for the row, smtree-engine-api for the stamp, after the tooling PR that builds the final-seat list merges.
- **Width and run defaults, after the layout PR** (2026-12-13). The layout PR's census found no width and no run default that lower `differing`: rust has 2,475 differing items with no width, 4,008 at 120, 4,403 at 100 and 5,043 at 80; typescript has 2,495 with none and 2,811 at 100. Its rust references are the emitters' own unwrapped output, and it compares one top-level item at a time. So emitters pass no width yet. A step here first bumps the census's pin to references a width can be judged against: today the pin can't take a width without losing whole files. Then rust's width is chosen starting from rustfmt's `max_width` (100), and run defaults against a comparison of whole modules. Not checked: whether width 100 output is closer to rustfmt than output with no width.
- **Layout options and token-tree content** (the user, 2026-12-13). The layout the census can't reproduce with existing sites gets render options from one design written from today's model (now the [formatting spec](../specs/2026-12-25-formatting-design.md), approved 2026-12-13), for built output only ("Fresh design from today's code"; "Let's not worry about reformat. Or layout deviations"): run options and width for lists, while typescript object types take the one-line sites (Step 5). A macro body's whitespace is content, not layout ("Content, like string text"; `specs/2026-10-09-trivia-table-design.md` § 1): the emitter states it inline among a token tree's tokens, from its template, only where it differs from the seam default, in the form smtree-design gives it (the user, 2026-12-13: "built in-line with the other tokens"). A module whose census needs one of these waits until the pinned renderer has it.
- Two rebuilds stay, one per build they check (the user, 2026-12-14: "Drop the step"). The typed walker (`bindings/pinned-rebuild.ts`) rebuilds typescript and rust through the pinned build, for the census. The wrapped-tree dispatch in `packages/tools/src/validate/common.ts` rebuilds through the workspace's factories in every grammar, for the factory-storage validator, `exercise` and `emit-factory-source`.
- A builder form that leaves one slot takes that slot's value directly (the user's rule; [builders](../specs/2026-12-25-builders-design.md#6-forms)). The pin bump that takes it also migrates the emitters' calls to those forms.
- After the last fix, one pin bump as in Task 2, without the package-list change.
- A gap whose upstream fix the user rules out is recorded here, and its module stays out of the migration until it is ruled on.

- [x] **Step 1: Rule each "no builder" kind.** Every one is the walker's: the pinned `build` has no entry for an arm kind, and the parent's builder resolves an arm from a bag tagged with its kind id (`{ $type: <kind id>, ...slots }`), so `bindings/pinned-rebuild.ts` hands the parent that bag, or the kind's text when it has no slots, and a builder whose only slot is text takes that text. No builder goes upstream. Refused items fall from 50,248 to 1,803 and equal items rise from 20,218 to 47,933 (see Task 4 notes).
- [x] **Step 2: A typescript grammar patch for the 21 files.** Witness: `tsc` accepts `` `\\${string}` ``. Red: those 21 files parse in the pinned typescript parser. Gates: the typescript grammar workflow's. The cause was `template_literal_type`, whose repeat omitted `escape_sequence` although `template_string` has it: any escape in a template literal type was an error (`` `\\` `` too). The patch is `reauthored('rejects-valid-syntax', ...)` in `packages/typescript/grammar.smtree.ts`, with three witnesses. Red first: `packages/typescript/tests/template-literal-type-escape.test.ts` (four sources fail before it). The patch moves two counts: typescript's claimed kinds with a per-value raw arm rise from 65 to 66 (`template_literal_type` is now claimed through an opaque raw arm as `template_string` and the two quoted strings already are, since it holds an `escape_sequence`, which the typed portable module doesn't read; the user granted the rise). Its retirement: the engine-api item that reads a string's escapes portably takes the opaque arm off all four kinds, so the count falls below 65 (owner: engine-api), and the delimited census's `guard-excludes-closer` from 9 to 10 (the leaf is the escape sequence's content, closer a backtick, `unguarded` still 0). After it, all 21 files parse in the workspace parser; the census reads the pinned build, so its 21 parse failures stay until the pin bumps.
- [x] **Step 3: A leading `::` takes the space before it** (19,986 items in 32 files). The space is the one after `use`, `impl` or `=` (the user, 2026-12-12: "that can be recorded as the space after use"). A literal token that can be its kind's first writes its literal default at cascade strength, stamped by codegen, so that declared space wins and the `::` joining two segments stays tight (the user: "D: edge strength"). Keyword word defaults and explicit preference rows stay declared. Red: `packages/rust/tests/leading-path-separator.test.ts`. The qualifying sites of all eight grammars: rust's `::` in `qualified_identifier`, `scoped_use_list` and `use_wildcard_group`, each an API row; typescript's leading `|` in `union_type` and `&` in `intersection_type`, whose default is `space` and moves no render. Workspace census: rust's `differing` 22,348 → 8,926.
- [ ] **Step 4: The Rust layout of a macro invocation's token tree** (1,923 items), **a bracketed list** (380), **a call** (24), the derive list's `, ::a` and the 35 others the census leaves. A token tree's body is built as token nodes, never handed over as text. Probed: no strength or per-kind site reproduces them. A token tree's gaps share one separator space, so `, ::b` and `clippy::u` can't be told apart, and a bracketed list breaks by width (14 of 6,704 nodes byte-identical with existing sites). A token tree's whitespace becomes content the emitter states, and a bracketed list takes the layout design's width option.
- [ ] **Step 5: The typescript layout of an object type or literal** (1,461 items in 87 files) and the 67 others, probed against the existing sites after oxfmt. Probed: one-line sites reproduce 4,469 of 4,766 differing items and break 1,080 that match, since today's emitters choose per node. No rule produces today's choice, which follows which type each template writes, so object types render with the existing one-line sites, which the emitters supply. The 1,377 items whose template expanded a type that fits become one line, accepted (the user, 2026-12-13: "One option, accept the rest").
- [x] **Step 6: `_template_chars` takes a `$` that no `{` follows** (1,766 items in 18 files): the builder refuses the text of a template string such as `the $type tag`. The source was `renderAs`'s declaration of the external token in `packages/typescript/grammar.smtree.ts`, which excluded every `$`; it now excludes only a `$` that opens a substitution. The census reads the pinned build, so these items stay refused until the pin bumps; `packages/typescript/tests/template-chars-dollar.test.ts` is the red and the green.
- [x] **Step 7: A `UseWildcard`'s arm group** (16 items): the parent's builder takes the arm as its argument, not under a key named for the group; the walker does that for a node whose only slot holds an arm. Eight of the sixteen items then render; the other eight reach `raw_string_literal_start.prefix: text must be a string: undefined`, a Rust raw string whose `prefix` is empty.
- [x] **Step 8: Withdrawn** (the user, 2026-12-14: "Drop the step"). The walker can't take the wrapped-tree dispatch's place: it reads the pinned build in two grammars and returns text, and the dispatch's callers check the workspace's factories, whose factory-storage rows are baselined validator rows.
- [x] **Step 9: A raw string keeps its leading whitespace.** tree-sitter-rust's scanner skips whitespace before it scans `RAW_STRING_LITERAL_CONTENT`, so the content read from `br"  lead"` is `lead` and the rebuild writes `br"lead"`, another value. The fix scans a raw string's content before that skip, as a patch the rust grammar package carries. The patch path follows typescript's `common/scanner.h`. The package keeps a tracked copy of upstream's scanner, `packages/rust/scanner.c`, whose header names the upstream package and version it was copied from and lists each change, with its cause word and witness. `copyExternalScannerSources` takes the package's copy in place of upstream's when one exists. Gen refuses, naming both versions, when a tracked copy's header names a version other than the installed upstream's; that covers typescript's copy too. Upstream's package stays unpatched, because it is the judge every witness is read against. Red: a rust test that reads `br"  lead"` and rebuilds it equal. Owner: smtree-implement, after the model package's Part 4.
- [ ] **Step 10: A one-element tuple keeps its comma.** `(u8,)` rebuilds as `(u8)` and `let (y,)` as `let (y)`, which changes the type and the pattern. Types close with the vocabulary plan's Y18 row, part (3) (the user, 2026-12-13: "(a) (T) is type.parenthesized"; a one-element tuple keeps its comma). Patterns need the same row, `(p)` read as a parenthesized pattern (rustc's `PatKind::Paren`), an API row smtree-design brings to the user. Both reach the census at the pin bump that takes the vocabulary PR.


### Task 4 notes

Taken at the pin `7a088b492`, workspace `a71667f89` plus Step 1; no change to the pinned packages since. Same 296 files and 73,612 items as Task 3's notes. Equal 47,933, refused 1,803, differing 23,876.

The arm kinds Task 3 listed as "no builder" (`VisibilityModifierPub`, `ImplItemPositiveClause`, `AttributeInput`, `AttributedTypeParameter`, `AttributedParameter`, `NumberDecimal`, `FormalParametersElementsReceiverGroup`, `ImportStatementClauseFrom`, the `ExportStatementDefaultFrom…` kinds, `CatchClauseGroup`, `Argument`, `ExpressionStatementWithSemi`) rebuild through the parent. The engine says what it needs when handed a bare config: `a bag in this list needs a $type tag naming one of [...]`, and the tag is the kind's numeric id.

Refused (1,803):

| items | files | cause |
|---|---|---|
| 1,766 | 18 `.ts` | `_template_chars: text does not match pattern`: a template string whose text holds a `$` with no `{` after it (every one is the text of a generated factory's message) |
| 16 | 16 `.rs` | `UseWildcardGroup`: the parent's builder takes no key named for the group |
| 21 | | the rest, each one item |

Differing (23,876), by cause of the first differing line:

| items | files | cause |
|---|---|---|
| 19,986 | 32 `.rs` | a leading `::` path loses the space before it (`use ::a::B` as `use::a::B`, `impl ::a::B` as `impl::a::B`, `, ::a` as `,::a`, `= ::a` as `=::a`); the same tokens either way |
| 1,923 | 8 `.rs` | a macro invocation's token tree written on one line |
| 380 | 8 `.rs` | a bracketed list (`&[None, None, ...]`) written on one line where the source breaks it |
| 24 | 8 `.rs` | a call written on one line |
| 35 | | other `.rs` |
| 1,461 | 87 `.ts` | an object type or literal written across lines or on one line against the source; the formatter keeps the break |
| 67 | | other `.ts` |

Not measured: trivia, as in Task 3's notes.

### Task 5: The `emit` mode

The portable build emitter moves in as its first module. `portable/build.ts` stays byte-identical in all eight grammars.

**Files:**
- Create: `packages/codegen/src/emitters/inputs/index.ts`
- Move: `packages/codegen/src/bindings/portable-emit-input.ts` → `packages/codegen/src/emitters/inputs/portable-build.ts`
- Create: `packages/codegen/src/emitters/pinned/index.ts`
- Move: `packages/codegen/src/emitters/overlays/portable/emit/build.ts` → `packages/codegen/src/emitters/pinned/portable-build.ts`
- Move: `packages/codegen/src/emitters/overlays/portable/emit/engine.ts` → `packages/codegen/src/emitters/pinned/engine.ts`, which gains `pinnedRustEngine` and `PinnedRustBuilders`
- Move: `packages/codegen/src/emitters/overlays/portable/emit/__tests__/*` → `packages/codegen/src/emitters/pinned/__tests__/`
- Modify: `packages/codegen/src/bindings/read.ts` (the mode `emit` replaces `portableBuild`; `EMITTERS_ENTRY` replaces `EMITTER_ENTRY`; `emitModule`)
- Modify: `packages/codegen/src/bindings/pinned-reader.child.ts` (`READS.emit`)
- Modify: `packages/codegen/src/bindings/pinned-memo.ts` (the `slot` argument)
- Modify: `packages/codegen/src/generate.ts` (`emitGenerated`; the portable build module through it)
- Modify: `packages/codegen/tsconfig.json` (exclude `src/emitters/pinned`)
- Modify: `packages/codegen/tsconfig.pinned-types.json` (include `src/emitters/pinned` and `src/emitters/inputs`)
- Modify: every occurrence of `portable-emit-pinned-gap` (search the repo), which becomes `emit-pinned-gap`
- Modify: `docs/glossary/` (rekey the moved declarations; entries for the new ones)
- Test: `packages/codegen/src/bindings/__tests__/pinned-memo.test.ts`, `packages/codegen/src/emitters/pinned/__tests__/emit-mode.test.ts`

**Interfaces:**
- Produces, in `packages/codegen/src/emitters/inputs/index.ts`:
  - `interface EmitInputs { 'src/portable/build.ts': PortableEmitInput<PortableBuildTable> }`. Module keys are paths relative to the grammar package or crate; each later task adds its keys.
  - `type EmitModule = keyof EmitInputs`
  - `interface EmitRequest<M extends EmitModule = EmitModule> { readonly module: M; readonly input: EmitInputs[M] }`; a request names no output file, so the memo keeps one entry per grammar and module whatever folder a run writes to.
  - `type EmitCode = PortableEmitCode` (with `'emit-pinned-gap'` in place of `'portable-emit-pinned-gap'`)
  - `interface EmitDiagnostic { readonly code: EmitCode; readonly module: EmitModule; readonly message: string; readonly path?: string; readonly slot?: string }`
  - `interface EmitOutput { readonly text?: string; readonly diagnostics: readonly EmitDiagnostic[] }`. `text` is absent when a gap stopped the module.
- Produces, in `packages/codegen/src/emitters/pinned/index.ts`:
  - `type PinnedEmitter<M extends EmitModule> = (build: M extends \`${string}.rs\` ? PinnedRustBuilders : PinnedBuilders, input: EmitInputs[M], pin: string) => EmitBuilt`
  - `interface EmitBuilt { readonly root: object; readonly diagnostics: readonly EmitDiagnostic[] }`
  - `const EMITTERS: { readonly [M in EmitModule]: PinnedEmitter<M> }`
  - `emitInProcess<M extends EmitModule>(request: EmitRequest<M>): Promise<EmitOutput>`. It opens the engine of the key's language for the call and disposes it, as the portable emitter does now. A `PinnedGap` becomes an `emit-pinned-gap` diagnostic, with `text` absent.
- Produces, in `packages/codegen/src/bindings/read.ts`:
  - `emitModule<M extends EmitModule>(grammar: string, request: EmitRequest<M>): Promise<EmitOutput>`, which is `runPinned('emit', request)` with the memo slot of the grammar and the module.
- Produces, in `packages/codegen/src/bindings/pinned-memo.ts`:
  - `PinnedMemo.read<T>(mode: string, input: string, run: () => Promise<T>, slot?: string): Promise<T>`. With a slot, the entry is `<mode>/<sha256(slot)>.json` and holds `{ reader, input: sha256(input), value }`. A hit needs both to match; a miss overwrites the entry.
- Produces, in `packages/codegen/src/emit-generated.ts`:
  - `emitGenerated<M extends EmitModule>(grammar: string, request: EmitRequest<M>): Promise<Emitted>`, with `interface Emitted { readonly text: string; readonly diagnostics: readonly EmitDiagnostic[] }`.
  - It throws `GrammarDiagnosticError` with `emit-pinned-gap` (`severity: 'error'`, `canProceed: false`) when `text` is absent or any diagnostic has that code.
  - It returns the other diagnostics, which `generate()` reports as it reports the portable module's today.
- Produces, in `packages/codegen/src/emitters/pinned/__tests__/support.ts`:
  - `emitThroughPin<M extends EmitModule>(module: M, input: EmitInputs[M]): EmitOutput`. It runs `emitInProcess` in a child process under `tsconfig.pinned.json` and waits for it (`spawnSync`), as `ascii-text.test.ts` runs its probe.

- [x] **Step 1: Write the failing memo tests.**
  - Two reads with inputs `a` then `b` under one slot leave exactly one file in `<dir>/emit/`, and the second runs its `run`.
  - A third read with `b` returns the stored value without running. This covers Review Focus 4.
  - A read whose stored `reader` differs re-runs.
- [x] **Step 2: Write the failing emit-mode tests.**
  - `emitThroughPin('src/portable/build.ts', <a small PortableEmitInput>)` returns the text today's `portableBuild` mode returns for it.
  - An emitter that throws `PinnedGap` yields `{ diagnostics: [{ code: 'emit-pinned-gap', … }] }` with no `text`.
  - `generate()` for a grammar whose emit reports a gap rejects before `run-codegen.ts` writes any file (Review Focus 3).
- [x] **Step 2b: Keep the typescript red case.** `emitters/pinned/__tests__/builders.test-d.ts` moves with the directory. It still fails `pnpm run type-check:pinned-types` if its `@ts-expect-error` is removed: the misspelled slot is a type error under the pin.
- [x] **Step 3: Run them.** `pnpm exec vitest run packages/codegen/src/bindings packages/codegen/src/emitters/pinned`. Expected: FAIL.
- [x] **Step 4: Implement the Interfaces above.** Do the moves with `git mv` so history follows. The `readerDigest` entries are `pinned-reader.child.ts` and `emitters/pinned/index.ts`.
- [x] **Step 5: Gate.** As the recipe's step 8. Also, after two regenerations with an emitter edit between them, `scratchpad/bootstrap/<sha>/reads/emit/` holds one file per emitted output file.
- [x] **Step 6: Commit and PR.** `refactor(codegen): the emit mode, with the portable build as its first module`.

### Task 6: Small modules

Done. The four modules' text changes in layout only, the renderer's defaults.

The recipe, for:

| module key | written today by | emit input |
|---|---|---|
| `vitest.config.ts` | `emitters/config.ts::emitConfig` | `ConfigEmitInput` |
| `src/index.ts`, `src/descriptor.ts` | `emitters/index-file.ts::emitIndex`, `emitDescriptor` | `IndexEmitInput`, `DescriptorEmitInput` |
| `src/reparse-hosts.ts` | `emitters/reparse-hosts.ts::emitReparseHosts` | `ReparseHostsEmitInput` |

Review Focus 1: a grammar without reparse hosts still writes no `reparse-hosts.ts`. The input is absent, and no emit is requested.

### Task 7: The engine modules

The recipe, for `src/render-engine.ts`, `src/api.ts` and `src/backend.ts` (`emitters/engine.ts::emitRenderEngine`, `emitApi`, `emitBackend`).

Done. The pinned builders express all three; the generated text changes in layout only.

### Task 8: Consts and options

The recipe, for `src/consts.ts` (`emitters/consts.ts`, `emitters/interior.ts`) and `src/options.ts` (`emitters/options.ts`).
- **Review Focus 2:** the fact test includes a token interior whose regex holds a non-ASCII character. The spelling test asserts the same `\u` escape today's `asciiJson` writes.
- **The bitflag dedupe** (`seen` by const name) and the sort happen in `constsEmitInput`.

### Task 9: Type guards

Done. The pinned builders express the module; the generated text changes in layout only.

The recipe, for `src/is.ts` (`emitters/is.ts`, `emitters/membership.ts`).

### Task 10: The type modules

The recipe, for `src/types.ts`, `src/types-internal.ts` and `src/kinds.ts` (`emitters/types.ts::emitTypesModules`, `emitters/kind-discriminant.ts`).

**Status:** `src/kinds.ts` is done, in its own PR: its emit input is the enum's members and the `ERROR` member's name, and the generated text changes in layout only. `src/types.ts` and `src/types-internal.ts` are built together by one 1700-line pass whose output is assembled as lines, so they move in four PRs (A to D) that each turn sections into declarations built from a shared plain-data type expression model; the sections not yet moved are verbatim items the pinned emitter reads into nodes, and the last PR deletes that item kind. A is done: the leaf maps, the kind-id lookups, the scoped kind enums, the leaf and token aliases and the supertype namespaces. B is done: the interfaces with all their members, the slot and field hints, and the supertype unions are declarations built from the type expression model, with a verbatim type left only at the three factory-sourced fields. C is done: the namespaces and their surface interfaces. D is done: the imports and header come from the model and the verbatim item kind is gone. The remaining parts:

- **B (done):** the interfaces with all their members, slot and field hints included since a hint is a member of its interface, plus the supertype unions. B carries a transitional `verbatimType` leaf, gone from the interface, hint and union path when B merges, except the three factory-sourced fields D names. One may exist only transiently, inside a printer called with text, or in the types module's emit input until B and C convert its producers; no other emitter's input ever stores one.
- **C (done):** the namespace interfaces and the `Config`, `Bound`, `Loose` and `BuildArgs` sugar, the `*Ns` and surface interfaces, the namespace map and its key tables, the option hints and layout aliases, the per-kind `For` aliases and the grammar type map. An interface item names the types it extends and may be unexported; a namespace item holds aliases, interfaces and nested namespaces; an alias takes type parameters with constraints; a member may carry a doc comment. The surface interfaces read `BuiltTypeSurface` in `factories.ts`, which the factory and wrap emitters also read, so the text it writes stays text until Task 14 converts it: the surface's main type (`mainType`), its member lines (`members`, carried as an interface item's `verbatimMembers` and read by the pinned renderer as an interface body), its `buildArgs` and `looseArgs`, and the member types of a kind's `Options`, which `constructionFieldElementType` writes.
- **D (done):** `src/types-internal.ts`, the imports derived from the model, and deleting the verbatim section kind. D proves that no emit input holds a verbatim section or a `verbatimType`, except the types module's input at exactly these named fields, which carry the text `factories.ts` writes: `SlotSetter.input`, the separated list surface's `elemType` and the list view's `element`; `BuiltTypeSurface`'s `mainType`, `buildArgs` and `looseArgs`, as the main type at the `$type`, `$snapshot` and shapes sites and in the surface interfaces' extends clauses, and as the `BuildArgs` and `LooseArgs` aliases; the member types of a kind's `Options`; and, as `verbatimMembers`, `BuiltTypeSurface`'s `members`. The none-remains test asserts it over every module's emit input and names those fields, site by site, so a `verbatimType` or member text anywhere else fails it. The leaf itself stays while `factories.ts` and `wrap.ts` pass element text to the shared printers (`arrayTypeOf`, `slotListTypeOf`), and Task 15 deletes it.

### Task 11: Client utils

The recipe, for `src/utils.ts` (`emitters/client-utils.ts`).

**Status:** done.

### Task 12: The builder namespace and the builder modules

The recipe, for every file `overlays/builder-namespace.ts` returns: `src/factories/overlays/{routes,groups,ir}.ts`, the builder modules `src/factories/loose.ts` and `strict.ts`, and `src/ir.ts` and `src/ir-strict.ts`. Their writers are `overlays/builder-namespace.ts`, `overlays/polymorphs.ts`, `overlays/refines.ts`, `overlays/module.ts` and `ir.ts` (`irEntryModule`).
**Status:** the wiring references (`Ref`, `Decl`, the seat parents) hold a value expression and a type expression, with the names each refers to (`refs`); reachability follows those names. `routes.ts`, `groups.ts` and `ir.ts` are emit inputs: imports derived from the names the declarations and combinator text refer to, interfaces and aliases with type parameters, a `builderNamespace` item for the function in `ir.ts`, and `export type { … }`. Left as text: in the three overlay modules, the sub-builder function types (`verbatimType` at `Routes` members), the verbatim values of the `ir.ts` locals (from `valueStorageExpr`) and the combinator bodies (`combinators`). Task 14 converts those with the factory modules, and the none-remains test for these modules names each site and then asserts none. `loose.ts`, `strict.ts`, `ir.ts` and `ir-strict.ts` are emit inputs too: an export from the coercers or the raw factories, imports derived from the names the seated builder text refers to, an exported constant item with a type and a value expression for the two entries, and type-only import specifiers. The seated builder text of the loose and strict modules stays one named text field, listed beside the combinator bodies in the none-remains test; Task 14 converts both. The text import filters (`usedImports`, `semmetreeTypesImport`) are deleted.

- **Facts from text, replaced:** each declaration's emit input carries `refs: readonly string[]`, the names its value refers to, set where the value is decided.
- `referencedDecls` and `tokens` compute reachability over `refs`. The `REFERENCE` scans of emitted lines are deleted.

### Task 13: Coercers

The recipe, for `src/factories/coerce.ts` (`emitters/from.ts`).

**Shape (ruled):** the module's emit input is an ordered item list, written through the types-module emitter.
- **Tables** (the interned kind lists and site maps, the leaf registry, the wrap tables, the bare-routing tables, the from-map, the slot keys) are structured constant items: a name, a type expression and a value expression. Arrow-function table values stay in a named text field, listed site by site in the none-remains test, unless they come from a few patterns, which become a small union. Task 14b removes them all.
- **Coercer functions** stay named text in Task 13. Their signatures come from helpers that return whole declarations, so they move to Task 14 with those helpers.
- **Fixed helpers** (identical in every grammar) are one named text field on the emitter's side; the helpers that differ per grammar (`_resolveOne` and `_resolveOneLeaf` in two versions, `_resolveScalar`, `_wrapWithChildren`) are in the input.
- **Imports** are derived from the model, after the change that adds a name to `pruneUnusedImports`' list in `from.ts` is on master; its test (an import is present exactly when the grammar needs it) keeps passing against the derived imports.
- Task 13 stays token-identical in every grammar.
- **Verified on a native build.** The five tests that `c9dab5067` left unverified (`nested-option-routes.test.ts`, `factory-ergonomics.test.ts`, `claim-outside-base-read.test.ts`) pass after typescript, python, rust and go were rebuilt, and the full codegen suite passes at `b1c7c9d12`.

### Task 14: The factory modules

**Status:** the coercer signatures are data, except the fold coercers'. `FactorySurface` and `RefusingParams` hold parameter lists, the signature helpers return signatures, and the coercer module's seat, keyword, string-leaf, field-resolver, spelled, refusing and options functions are function items whose types are type expressions, with no `verbatimType` leaf in any grammar. A labelled tuple member is its own form, `tupleParameter`. Left as text (implement's read of master, 2026-12-29): the fold coercers and the strict factories' `foldBuiltType`, which wait for the change that replaces the conditional type a fold result is written with; the coercer blocks that are still strings, with `LOOSE_CONFIG_GUARD` and `ARGS_HELPER` (Task 14b replaced the fixed and per-grammar helpers, the leaf registry and the optioned-rows values, and `TableMarks` is gone); and the whole factory half below: the element chain, the builder parameters, and `raw.ts`, whose `finalizeDispatch` reads the text of the objects and the records modules. Not checked: whether the pinned builders can express all of `objects.ts` and `records.ts`, and what replaces the fold result's conditional type.

The recipe, for:
- `src/factories/objects.ts`, `records.ts`, `data.ts`, `setters.ts` and `drafts.ts`, all written by the factory emitter as joined strings: `emitters/factories.ts`, `record-construction.ts`, `boundary-arms.ts`, `built-from-text.ts`, `envelope-claims.ts`, `data-constructors.ts`, `place.ts`, `slot-functions.ts`, `inputs/coerce.ts`, `pinned/coerce.ts`, `surface/diagnostics.ts`;
- then `src/factories/raw.ts`.

**Facts from text, replaced:**
- The element chain that writes `SlotSetter.input`, `elemType` and the list view's `element` returns type expressions: about 34 functions (22 in `factories.ts`, 7 in `shared.ts`) from `fieldElementType` to `arrayTypeOf` and `slotListTypeOf`, with about 65 call sites that print them. The surface's `mainType`, `members`, `buildArgs` and `looseArgs` and the `Options` member types are converted the same way, from the one `BuiltTypeSurface` derivation. The types module's named exceptions to the none-remains test go with it, and the test then asserts none at all.
- `raw.ts`'s emit input lists the builder names and forms (`function` or `const`) from `objects.ts`'s emit input. `finalizeDispatch` no longer reads `objects`.
- Each builder's parameters are structured: `{ name, type, optional, default? }`. Whether a body reads `config` is a field, so `renameUnusedConfigParam`, `declarationParams`, `relax` and the signature `.replace` calls are deleted. The same goes for the optional rewrite in `shared.ts`.

- **The fixed coercer helpers leave text** with Task 14b, which replaces most of them. They were first written once in `@semmetree/common`, taking each module's tables, at 2.1 to 2.6 kB more per grammar and loose builds 1.3 to 1.4 % slower (two equal trees differed by 0.6 to 0.8 %). The user closed that change, since it kept the tables (2026-12-23).

- **The coercer signatures.** The shared signature helpers (`refusingParam`, `declaredOverload`, `withEmptyOverload`, `seatFunction`) return a structured signature (name, type parameters, overloads, parameters, return type) that every caller prints: 37 calls (`from.ts` 12, `factories.ts` 14, `polymorphs.ts` 5, `shared.ts` 6). Each constraint, parameter type and return type a text helper writes is a `verbatimType` leaf until that helper is converted; a type that is already plain is structured at once. The none-remains test lists the coercer functions as text until they are converted, and counts the leaves by helper; the counts only fall, and Task 14 is done when they reach zero. The helpers' own change, Task 14b, comes after the structured signatures.

**Signature order of work** (each step token-identical in all eight grammars):
1. `FactorySurface` holds parameter lists (label, optional, rest, type, initializer) in place of `params`, `looseParams`, `rowParams`, `rowLooseParams` and `args`, printed where they are written. `appendParam`, `withTrailingOptions`, `withLeadingOptions`, `declarationParams` and `relax` work on the lists, so their regular expressions go.
2. `RefusingParams` holds its type parameters and parameter list as data, with the refusal as its own part of a parameter's type. `withTrailingParam` and `optionalRefusing` stop matching their own printed text (`OPTIONAL_REFUSING`, `REQUIRED_REFUSING`), and `plainParams` takes a list.
3. `declaredOverload`, `withEmptyOverload` and `seatFunction` return signatures; `factories.ts`, `from.ts`, `polymorphs.ts` and `shared.ts` print them.

May split into two PRs (objects and records, then raw) if the diff passes review size.

### Task 14b: The loose builders without run-time tables

**Status:** done, in its PR. Refused bigints and `0` are built now, and a `$type` config goes where a node of its kind goes; the PR lists every difference.

**Ruled** (the user, 2026-12-23): "I don't like using generated tables at run time", then, for this module, "Close it, generate code". The portable builders already follow the rule ([portable API spec, section 9](../specs/2026-12-25-portable-api-design.md#9-the-generated-code)). It replaces Task 13's **Tables** and Task 14's shared copy of the fixed helpers, which still read them.

**Today.** A loose builder turns a value's kind id into a kind name and looks for the name in the slot's list. If it isn't there, a second table says which one-slot kind of the slot takes it. The builder is then found by name in a third. The generator knows each of these answers when it writes the call.

**End state**
- **`src/factories/coerce.ts` holds imports, types and functions.** No top-level constant is an object, an array, a `Map` or a `Set`. These go: the leaf registry, the text kinds by rank, the text leaves of an envelope, the affixed and slotless text kinds, `_fromMap` and `_FromMap`, `_fromOptioned`, `_slotKeys`, the four keyword-branch tables, `_KIND_ID_STORED`, `_BARE_ACCEPTS`, `_ENUMS_OF_MEMBER`, the four wrap tables with `_wrapWithChildren`'s switch on a name, the interned kind lists (`_K…`, `_super_…`), the refused words (`_S…`) and the member lists (`_members…`).
- **One function per distinct slot.** Slots share a function when they take the same: the same leaf and branch kinds, stored kind ids, default, refused words, members refused by text, and meaning of an empty array. It takes the value and the slot's name, for its errors. It is named after the supertype where the kinds are one (`_resolve_expression`), and numbered by first use elsewhere (`_resolve0`), as the lists are today.
- **Where a node goes in a slot is worked out once.** The placement functions that the setters and the strict builders use (`emitters/place.ts`, from `nodePlacementsAt`) answer it for the loose builders too: a slot's function ends in a call of its placement function, for a node it was given and for one it has just built.
- **The part for `$type` configs** is a function of its own, shared by slots that take the same kinds, whatever else they differ in.
- **What it does.** A `switch` on the kind id serves a stored kind id and, in its own function, a `$type` config, and each `case` calls the coercer or builder directly. The slot's fixed texts and patterns are tried in today's order, one `if` each. Refused members are `case`s. A slot with one kind calls that kind's coercer directly.
- **Kind names stand in error text only.** The keys an error calls stray come from a destructuring of the config, not from a list of keys.
- **Numbers and booleans** go through one function per module, which calls the literal builders directly.
- **Refused words** become one function per distinct list, a `switch` on the text that returns the reason, in a module the package doesn't export (`src/refused-words.ts`). The portable builders import the same functions: the removal of the portable build table wrote the module, for the words `src/portable/build.ts` refuses, and this task adds the lists only the loose builders have.
- **No table from another module either** (the user asked for it again, 2026-12-25). `coerce.ts` doesn't import `TOKEN_INTERIORS`: a kind's coercer matches its own regular expression and hands the named groups to its builder. The pairs of text and kind id that a helper searches on each call become `case`s, and a coercer reads its option keys by name. `KIND_NAMES` stays for error texts, read only once a call has failed, until the user decides about the tables that are left.
- **No new export,** here or in `@semmetree/common`.
- **A bundle holds what it reaches.** Today it holds everything, for three reasons, and only the first is a table. `_fromOptioned` is built by a call at the top level, which a bundler must keep, with every coercer it names. `coerce.ts` holds the whole of `raw.ts` in one constant (`const F = RawBuilders as PlainBuilders<…>`), so it keeps every builder. And each builder in `raw.ts` is picked from the whole storage module (`backend().buildModule`), inside a top-level call. So `coerce.ts` calls the builders through its import, each `raw.ts` builder names its own function of the builder module of the engine in scope (`raw.ts` imports no storage's module), and its top-level call is marked `/* @__PURE__ */`.

Sizes on `master` at 98bdbfd90, distinct slots out of all calls:

| grammar | several kinds | one branch kind | one leaf kind | tables in the module, kB |
|---|---|---|---|---|
| typescript | 79 of 309 | 56 of 161 | 7 of 56 | 78 of 580 |
| rust | 65 of 255 | 67 of 199 | 8 of 49 | 82 of 563 |
| python | 57 of 224 | 55 of 107 | 3 of 26 | 62 of 411 |
| csharp | 65 of 364 | 73 of 139 | 21 of 100 | 105 of 655 |
| java | 55 of 215 | 52 of 123 | 4 of 29 | 47 of 346 |
| go | 32 of 182 | 41 of 78 | 4 of 35 | 37 of 293 |
| scm | 10 of 28 | 4 of 7 | 4 of 11 | 5 of 58 |
| regex | 9 of 15 | 7 of 15 | 7 of 18 | 9 of 80 |

**Time today.** One text given where an expression goes, against a node of the same name, in object storage, on a build of the tree merged as 09205e1a9 (µs per call, `semmetree-evidence/loose-builders/text-cost.mjs`):

| | csharp | rust | typescript | python | go | java |
|---|---|---|---|---|---|---|
| text | 12.6 | 8.2 | 5.9 | 4.3 | 2.5 | 2.1 |
| node | 0.12 | 0.12 | 0.12 | 0.13 | 0.12 | 0.12 |

Nearly all of the text's time goes to `_resolveBareText`, which tries every text kind of the grammar (45 in csharp) against the slot's list of kinds. A slot's own function tries only the texts and patterns that slot takes, so each should come below 1 µs. The PR reports the same row.

**Behaviour.** Every input builds what it builds today, and what is refused today is refused. One exception, which the [builders spec](../specs/2026-12-25-builders-design.md) already states: at a slot that takes numbers, a number that isn't one of the slot's own kind ids is a number. Today the loose builder first looks for any kind of the slot that could hold a kind of that id, which in all eight grammars gives 41 answers, each a bare Python tuple nobody asked for: `assignmentUntyped({ name: 'x', value: kinds.WildcardPattern })` writes `x = _,`, and so does `value: 287`. Both write `x = 287` now. At run time the two can't be told apart, so the types refuse the constant: a loose slot that takes numbers refuses every kind constant it doesn't hold, and still takes a plain number of the same value (issue 1707, which this task closes; the user, 2026-12-25). The PR lists both as rows for the user. A refusal's text may change: it names the slot and what the slot takes, in place of a helper's name. This is the one task whose generated file says something else than before, so the constraint that only layout moves doesn't apply to `coerce.ts`.

**Readers of today's tables, outside the module**
- `packages/tools/src/validate/from.ts` and `packages/tools/src/grammar-internals.ts` read `_fromMap`. They take a kind's coercer from the module's exports, by the name the model stamps (`fromFunctionName`), which `node-model.json5` then carries.
- `packages/codegen/tests/option-keys-one-source.test.ts` reads `_slotKeys`. It builds with each option key instead.
- Tests that read the emitted text or `_fromMap`: `packages/codegen/src/emitters/__tests__/from-*.test.ts`, `hoisted-form-from.test.ts`, `lexed-options-adapter.test.ts` and `packages/tools/tests/{grammar-internals,validate-from,shared-display-validation}.test.ts`, `packages/tools/tests/probe/separated-list-flank-capture.test.ts`. They pin what is built.
- `docs/factory-surface-issues.md` names `_leafRegistry` in "The loose rebuild is the loose gate", and says in "The contract" that today's modules read tables. Both sentences change with the PR.

**The emit input** states, for each function, what each input becomes: the kind ids taken as they are; for each one-slot kind, its coercer and the ids its slot takes; the ids that several of them take; the texts and patterns in order, each with its builder; the refused words and members with their reasons; the default's coercer; and what an empty array is. The emitter spells the function from that, so no line of these functions is text. The facts come from the derivations that fill the tables today (`slotResolverKinds`, `bareAccepts`, `wordSiteOf`, `shadowedTextIdPairs`, `defaultArmKindOf`, `leafTextChecks`, `scalarResolutionOf`, `collectWrapChildrenEntries`), each read once per slot.

- [x] **Step 1: Record today's answers.** In all eight grammars, every coercer and field resolver runs on: `undefined`, `null`, `[]`; a node of every kind and every kind id; every fixed text, one text per pattern, each refused word and each refused member; `true` and `false`; numbers and bigints, negative, fractional and with an exponent; a `$type` config for every kind, and a config without a tag; arrays of one and of two. The record holds what is built (kind and text) or that it was refused. Start from the probes that compared the shared helpers with `master` (44,620 inputs).
- [x] **Step 2: The failing test.** In every grammar, the top-level statements of `coerce.ts` are imports, types and functions.
- [x] **Step 3: The facts and the emitter,** as above.
- [x] **Step 4: Gate.** Step 1's record is equal, refusal texts aside. Then the recipe's step 8, the validation report row for row.
- [x] **Step 5: A bundle holds what it reaches,** in a commit of its own, tests first. In each grammar, a bundle of one strict builder and a bundle of one coercer hold no builder and no coercer the first one doesn't reach. For python today, minified: `buildGlobalStatement` alone is 334 kB, 268 of them `objects.ts`, and `coerceToGlobalStatement` alone is 517 kB, where all coercers together are 538 kB. `.claude/architecture.md` calls the IR namespaces tree-shakeable, which is true only from here on.
  - **The builder half is done, in a PR of its own, ahead of the task.** Each `raw.ts` builder names its own function of the builder module in scope and its call is marked pure; `packages/tools/tests/builder-tree-shake.test.ts` holds it in every grammar. The builder constants (kind ids, one short line each) stay in a bundle, because reading a member of the kind-id enum isn't provably free of effects.
  - **The coercer half is done with the task.** The same test bundles one coercer in every grammar.
- [x] **Step 6: Measure, for the PR text.** Per grammar, the built module minified and gzipped, and step 5's two bundles. Loose builds in both storages against `master`, beside `master` against itself. If a grammar's module grows or a loose build is slower than two equal trees differ, the numbers go to smtree-brainstorm before the PR.

### Task 15: Wrap

The recipe, for `src/wrap.ts` (`emitters/wrap.ts`, `node-members.ts`, `node-projection.ts`, `node-projection-cache.ts`, `node-common.ts`).
- **The `verbatimType` leaf is deleted here.** Task 14 and this task convert the last callers that pass the shared printers text (`factories.ts`, then `wrap.ts`). The leaf goes with them, and the none-remains test then asserts that the type expression model has no such variant.

### Task 16: Node tests

The recipe, for `tests/nodes.test.ts` (`emitters/test.ts::emitTests`).
- **Facts from text, replaced:** each test block's emit input carries `knownFailure?: string`.
- When it is set, the emitter writes the `// known-failing:` comment and `describe.skip`. The line rewrite is deleted.
- **Drop the wrapper at the bump that brings the fix.** `pinned/tests.ts` wraps the destructured `build` parameter in `t.lhsExpression(…)`: the parameter builder refuses a bare object pattern at render. `master` places it since 2026-12-24, so with a pin that has that change the form is `t.requiredParameter({ name: t.objectPattern(t.pairPattern({ key: 'build', value: 'ir' })) })`.

**Status:** done, in its PR. The eight generated test files are byte-identical.


### Task 17: The portable modules

The recipe, for:
- `src/portable/index.ts` (`overlays/portable/surface.ts`);
- `src/portable/table.ts` (the build table, `overlays/portable/index.ts`);
- `src/portable/map.ts`, `.smtree/portable.typed.ts` and the fits test (`overlays/portable/typed.ts`, `overlays/portable/grammar-map.ts`).

Review Focus 5: a grammar without bindings requests no portable emit, and its portable files are removed as `run-codegen.ts` removes them today. A test runs `generate()` for such a grammar and asserts no `emit` request names a portable module.

### Task 18: Small Rust modules

**Status:** done, in its PR. `field_ids.rs` and `mod.rs` are byte-identical; `kind_ids.rs`, `build.rs` and `src/lib.rs` hold the same tokens and comments, with the renderer's layout. In `src/lib.rs` the blank lines inside `records_codec!{…}` are lost with its line breaks (Task 4, Step 4), `#![recursion_limit= "256"]` is issue 1532, and a parameterless closure is written `| |`. No native build ran locally: the tokens match, so CI compiles the crates.

The recipe, on `@semmetree/rust`'s pinned builders, for:
- `src/render/kind_ids.rs` (`emitters/kind-id-rust.ts`);
- `src/render/field_ids.rs` (`emitters/field-id-rust.ts`);
- `src/render/mod.rs` (`render-module.ts::libRsContents`);
- `build.rs` and `src/lib.rs` (`emitters/native-crate.ts::nativeCrateFiles`, whose `Cargo.toml` and `package.json` stay strings as data files).

Each spelling test compares tokens, comments, inner attributes and blank lines. Line breaks follow the renderer's defaults (Task 4, Layout), so the `.rs` files may change, and this task's gate then includes the regeneration and the native builds.

**Waits for the pin bump that takes the first vocabulary PR, and Tasks 19 and 20 with it** (brainstorm, 2026-12-23). A bump before that PR would follow the renames twice. At the pin `7a088b492` the builders refuse nothing in the five files, and 3,549 of 3,637 items come back equal. The other 88 are the same 11 in each grammar, checked again on `master`'s builders the same day:

| items | file | difference | closes with |
|---|---|---|---|
| 3 | `field_ids.rs`, `kind_ids.rs` | no space before a leading `::` (`use::semmetree_core`) | the bump: `master` writes the space (Task 4, Step 3) |
| 1 | `src/lib.rs` | `#![recursion_limit= "256"]` | rust's attribute, still wrong on `master`, `#[a = "x"]` as well once edited. The `=` leads a choice arm, and such a token has no address before it to declare a space on, so the way seams are placed changes first (an issue of its own) |
| 1 | `kind_ids.rs` | the comment after `1 => "identifier",` | nothing: the builders write it, and the census attaches no comments |
| 1 | `build.rs` | a blank line | nothing, for the same reason |
| 4 | `build.rs`, `src/lib.rs` | line breaks in a parameter list, `unsafe { … }`, a method chain and `napi_engine!(…)` | layout, which may differ |
| 1 | `src/lib.rs` | the body of `records_codec!{…}` on one line | Task 4, Step 4 |

The first Rust emitter adds rust's red case in `emitters/pinned/__tests__/rust-builders.test-d.ts`: a misspelled slot in an `@semmetree/rust` builder call is a type error under `pnpm run type-check:pinned-types`.

### Task 19: Render options

**Status:** done, in its PR. The eight `options.rs` files hold the same tokens and comments, with long tables on one line; `hash.rs` and `hash.ts` change with them. The bundle hash for `options.rs` is now taken in `generate.ts` after the builders write it. Token trees inside `assert_eq!` are written `spacing [i]` and `| site |`. No native build ran locally.

The recipe, for `src/render/options.rs` (`emitters/render-options-rs.ts`).

### Task 20: The render module

**Status:** done, in its PRs. `hash.rs`, `hash.ts`, `records.ts` and all of `node.rs` are written from data; no part of it arrives as Rust text. The items inside `records_codec!` are built, rendered and read back inside the macro with the pinned engine, since a macro's braces hold tokens (an issue asks for one builder call that does this). Through each PR `node.rs` kept its tokens, string literals and comments in all eight grammars, except what the compiler finds unused, which is gone: the `*_node_to_any` bridges, the render functions of leaf enums, five imports and most of the lint allowances. Lines break at 330 columns, a width every generated signature but two fits, because a list that fits before an overflowing text breaks in the wrong place (filed as an issue).

The recipe, for `src/render/node.rs`, then `src/render/hash.rs`, `packages/<g>/src/hash.ts` and `packages/<g>/src/records.ts`. The writers are `render-module.ts`, `render-body.ts`, `boxed-payloads.ts`, `record-layout.ts` and `render-module-paths.ts`.

**Facts from text, replaced:**
- **Declarations.** `node.rs`'s emit input carries every struct and enum, with field and variant types as `RustTypeInput { readonly name: string; readonly args: readonly RustTypeInput[] }`.
- **Sizes and boxing.** `boxedPayloadsOf(declarations, payloads)` and `nodeSizesOf(declarations)` take the declarations from that input, and `declarationsOf(nodeRs)` is deleted. `renderNodeSupport` runs once: it decides the declarations, then the boxing over them, with no unboxed text pass.
- **Size assertions.** `exactSizeAssertions` takes `nodeSizesOf`'s map.
- **Bridges.** The input lists only the `*_node_to_any` bridges a call names, and `pruneUnreferencedBridges` is deleted.
- **The bundle hash.** `computeBundleHash` runs over the texts `emitGenerated` returns for `node.rs` and `options.rs`. `hash.rs` and `hash.ts` are emitted after them, with the hash as their input.

### Task 21: Grammar shapes

The recipe, for `packages/codegen/src/grammar-shapes/grammar-shape.<g>.ts` (`grammar-shapes/emit-grammar-shape.ts`). Module key: `grammar-shape.ts`. The gate is the shapes regenerated with the same tokens and comments, in place of the grammar regeneration. Their layout may change (Task 4, Layout): eight object literals the string emitter breaks are written on one line where they fit.

Done. The eight shapes hold the same tokens as before; the render writes a short object on one line. `emitGenerated` and `Emitted` moved from `generate.ts` to `emit-generated.ts`, so the shape script and generation share them without a cycle; that module and `emit-grammar-shape.ts` are outside the compiler type-check project.

### Task 22: The vocabulary generator

**Out** (the user, 2026-12-10, "Leave it out"). The vocabulary generator's emitters seeded the vocabulary; the tool keeps writing and checking its 209 files as it does today (spec, Non-goals).

### Task 22b: The bindings modules

**Status:** done, in its PR. The five files are formatted like every other generated module (ruled 2026-12-25): the builders break lines in other places than the old writer did, so the unformatted text could not stay byte-identical at any width. Old and new, both formatted, differ by one blank line after the imports, and all eight grammars regenerate with no change.

The recipe, for `packages/<g>/grammar.bindings.ts` in go, java, python, rust and typescript (`packages/tools/src/inventory/index.ts::bindingsModule`, run by `semmetree tool bindings-inventory --write`). Module key: `grammar.bindings.ts`. The tool calls `emitModule`, which this task exports from `packages/codegen/src/bindings/index.ts` (`@semmetree/codegen/bindings`).
- tree-sitter's CLI runs the file through `.smtree/grammar.js`, with Node stripping its types, so it keeps to erasable syntax. Byte-identical output already holds it there.
- The gate is `pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --write` leaving the five files byte-identical, then the recipe's step 8.
- **Waits for the pin bump with Tasks 18 to 20** (brainstorm, 2026-12-23). The files are written unformatted, and on today's pin `renames` and the default export come out on one line, about forty entries long in go. The new pin's width option breaks them; what still differs then is ruled with the task.

### Task 23: Factory-source rebuilds

**Status:** done, in its PR. All 18 rebuild files keep their tokens and comments; the one change of spelling is `—`, written `\u2014` in the two Rust examples. `format-source.ts::formatSource` is the one formatter, and it throws.

The recipe, for `examples/*.generated.ts` (`packages/tools/src/emit/factory-source.ts`). Module key: `examples/rebuild.ts`. The emit input is the rebuild's calls and configs as data. The gate is `pnpm run gen:examples` with the same tokens and comments, then `pnpm run type-check:generated-examples`. Layout may change here too. The examples are written unformatted today, and the renderer writes an object literal on one line, so their text first goes through the formatter call the other generated TypeScript goes through. That call exists twice (`run-codegen.ts::formatSource`, `emit-grammar-shape.ts::formattedSource`) and becomes one function that throws on an error.

### Task 24: Only emitted text reaches a `.ts` or `.rs` file

**Files:**
- Modify: `packages/codegen/src/run-codegen.ts` (`writeModule`, `writeData`)
- Modify: `packages/codegen/src/emit-generated.ts` (`Emitted.text` is `EmittedText`)
- Modify: the tools generators' writes, all but the vocabulary generator's, which stays as it is (Task 22)
- Delete: the string helpers no caller is left with. Find them with infigraph's `detect_dead_code`.
- Modify: `packages/tools/src/probe/stages.ts`, which reads a kind's interface out of `emitTypes`'s text with a regex; it reads the declaration from the types module's emit input and `emitTypes` and the text printer of the type items are then deleted.
- Test: `packages/codegen/src/__tests__/emitted-text.test-d.ts`

**Interfaces:**
- Produces: `type EmittedText = string & { readonly [emittedBrand]: true }`. Only `emitGenerated` makes one.
- Produces: `writeModule(path: \`${string}.ts\` | \`${string}.rs\`, content: EmittedText): Promise<void>` and `writeData(path: string, content: string): Promise<void>`.

- [ ] **Step 1: Write the failing type test.**
  - `writeModule('x.ts', 'text')` is a type error (`// @ts-expect-error`).
  - `writeModule('x.ts', (await emitGenerated(…)).text)` type-checks.
- [ ] **Step 2: Implement.** Every `.ts` and `.rs` write moves to `writeModule`. A remaining string-built module is a type error, which can't happen once Tasks 6–23 are done.
- [ ] **Step 3: Gate.** As the recipe's step 8, plus `pnpm run type-check`. Then commit and PR: `refactor(codegen): only emitted text reaches a generated module`.
