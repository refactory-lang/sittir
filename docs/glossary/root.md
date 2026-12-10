# `packages/codegen/src` — Function Glossary

Per-function reference for `packages/codegen/src/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---


### `packages/codegen/src/engine-loader.ts::loadWebTreeSitter`

```text
/**
 * Dynamic import of web-tree-sitter. The package ships CommonJS with
 * ambiguous default-export shape depending on bundler, so we try the
 * two common locations and throw if neither carries `Parser` + `Language`.
 *
 * This is codegen-run infrastructure: it is consumed by `compiler/generated-metadata`
 * (and, internally, by the corpus validator in `validate/common.ts`). It lives at the
 * top level of `src/` — NOT under `validate/` — for two reasons: the validator
 * surface is relocatable to `packages/tools`, and `codegenSourceHash()` excludes
 * `/src/validate/` from the manifest source hash, so a loader placed there would let
 * edits slip past staleness verification.
 */
```

One wasm binding per web-tree-sitter instance, shared by every loader. `Parser.init()` is not safe to call concurrently: its binding check runs before its await, so two first calls in flight build two bindings, and the second replaces the module-global one that `Language.load` and `setLanguage` use. A Language loaded between the two then reads as ABI version 0. The init promise is therefore stored once, synchronously, on the `Parser` class under `Symbol.for('sittir.web-tree-sitter.init')`, and every caller awaits that one promise. Keying on the class rather than this module's scope keeps the rule when two copies of this module share one web-tree-sitter instance (tools reaches it through the dynamic codegen surface, `generated-metadata` imports it statically), and the slot dies with the instance.

### `packages/codegen/src/polymorph-variant.ts::assertNever`

```text
/**
 * Exhaustiveness helper. Place at the end of every switch on a
 * discriminated union so adding a new variant becomes a compile error
 * here instead of a silent wrong-answer at runtime.
 */
```

### `packages/codegen/src/run-codegen.ts::formatSource`

`content` as the project formats it. `.ts` output goes through oxfmt with the project's own config (`OXFMT_EFFECTIVE_CONFIG`, from `./oxfmt-config.ts`; the repo-root `oxfmt.config.ts` derives from that module rather than the other way around, since a package's `src/` can't reach outside its own `tsconfig.build.json` rootDir once only `dist` is packaged). Generated `.ts` therefore already matches `pnpm run format`'s output, and no formatter ever runs over generated code (oxfmt must never run over `packages/*/src/*` directly; only codegen writes there). If oxfmt reports errors, it warns and returns the content unformatted.

Anything that is not `.ts` comes back unchanged. That includes `node-model.json5`, although it falls in `pnpm run format`'s scope. `loadNodeModel` in `packages/tools/src/validate/common.ts` parses it with strict `JSON.parse`, and oxfmt rewrites JSON5 idiomatically (unquoted keys, single-quoted strings), which is valid JSON5 but not valid JSON. The fix belongs in `loadNodeModel` (a real JSON5 parser) before the file can be formatted too.

A generator outside codegen that compares its output with a committed file, such as the vocabulary feature tool, formats through it as well, so both sides of the comparison are formatted the same way.

### `packages/codegen/src/run-codegen.ts::writeFile`

Writes `content` to `path`, formatted by `formatSource`, creating parent directories as needed. Formatted content holding a character past ASCII is refused (`assertAsciiSource`) before anything is written.

The write is content-aware: it is skipped when the file already holds identical bytes. Generated outputs are rewritten wholesale on every regen even when nothing changed. The mtime bump alone made cargo (release profile, `incremental = false`) recompile entire napi crates, and made every mtime-based freshness signal noisy. Skipping no-op writes keeps mtimes meaningful: unchanged crates fingerprint-match in cargo, so rebuilds and the workspace check finish in seconds on a no-change regen. The skip only works because formatting happens before the comparison. The file on disk is already formatted, so comparing it with unformatted content would never match, and every regen would rewrite every file.

```text
// ---------------------------------------------------------------------------
// Internal helpers — co-located with cli.ts originally
// ---------------------------------------------------------------------------
```

#### body

```text
// Unreadable existing file — fall through and overwrite.
```

### `packages/codegen/src/run-codegen.ts::runTreeSitterGenerate`

```text
/**
 * Run 'tree-sitter generate' in a grammar package's .sittir/ directory
 * (`sittirDirOf`) — produces grammar.json + node-types.json from the
 * grammar entry that .sittir/grammar.js re-exports. The directory comes from the package, never from
 * the working directory, and the CLI is codegen's own tree-sitter-cli, so a
 * package outside the repo needs no CLI of its own.
 */
```

It first refuses a `node` on `PATH` below the floor (`transpile/tree-sitter-cli.ts::assertGrammarRuntimeFloor`). It generates through the conflict loop (`transpile/conflict-driver.ts::generateWithDerivedConflicts`): the grammar's conflicts are derived by generating until tree-sitter reports none, and the last, clean run is the generate whose outputs are kept. An unchanged grammar reuses its saved resolutions in a single run.

### `packages/codegen/src/run-codegen.ts::runStandaloneSteps`

```text
/**
 * Run the explicitly-requested standalone parser-generation steps
 * (`--transpile` / `--ts-generate` / `--compile-parser`) — the override/parser
 * maintenance workflow. Mirrors the old CLI's standalone branch: usable with
 * only `--grammar` (no `--output`/`--nodes`/`--all` required). Runs only the
 * steps whose flag is set, in transpile → tree-sitter generate → compile-parser
 * order.
 */
```

### `packages/codegen/src/run-codegen.ts::runGrammarDiagnosticsPreflight`

Compiles the grammar through the gate (`compile.ts::compileGrammar`) and persists every record the gate saw to
`.sittir/grammar-diagnostics.json`, whether or not it passed (`gatedCompilation`). Records the gate lets through are printed as
non-fatal output by `writeDiagnostics`: info on stdout, every other severity on stderr. A blocked compile throws in a non-interactive run. In an interactive run a confirmation adds
the blocked codes to the allow set and compiles again, until the compile passes or the user declines; the
returned `PreflightOutcome` carries the allow set and the passing compilation for `generate()` to reuse.
`injectedDiagnostics` replaces the compile with a fixed record list (test seam) and `confirm` replaces the stdin
prompt. The injected list is written nowhere, so a test that gates an arbitrary grammar never reaches a real package's
`grammar-diagnostics.json`.

#### body

```text
// enrich() ran as part of producing `rawGrammar` above and attached its
// downgraded parsekind-noninjective diagnostics to that grammar object
// (evaluate propagates them from the enriched base). Read them off
// `rawGrammar`'s own return value — NOT a module-global accumulator — so
// they are correct even on a repeated evaluate() of the same grammar in
// one process, and never interleave across concurrent grammar
// evaluations. They land in the same persisted grammar-diagnostics.json
// as every other grammar diagnostic source.
```

#### body

```text
// Non-blocking (and allow-listed) diagnostics are always surfaced as
// visible, non-fatal output so every collected grammar condition prints
// during `sittir gen`/regen, even when none are blocking.
```

#### body

```text
// Persist the COMPLETE diagnostic set (blocking + non-blocking) — writing
// only `nonBlocking` silently dropped blocking diagnostics from the
// persisted artifact even when the run went on to proceed (allow-listed,
// or confirmed interactively).
//
// Only write when running against a REAL loaded grammar. `injectedDiagnostics`
// is a test-only seam (`cli-grammar-diagnostics.test.ts` injects diagnostics
// for an arbitrary/fake grammar to exercise the gate's allow-list/confirm
// logic in isolation, bypassing real grammar loading) — writing through to
// the tracked `packages/<grammar>/.sittir/grammar-diagnostics.json` in that
// case would contaminate the real artifact with test fixtures. Keep the
// injection seam side-effect-free.
```

### `packages/codegen/src/run-codegen.ts::runCodegenCli`

```text
/**
 * Testable preflight gate entry. Parses `--grammar` and `--allow-diagnostic`
 * from argv and runs the grammar-diagnostics preflight, returning 0 when no
 * blocking diagnostic survives the allow-list (throws `GrammarDiagnosticError`
 * otherwise). Test seams: `env.diagnostics` injects diagnostics (bypasses
 * grammar loading), `env.confirm` overrides the TTY prompt, `env.isTTY`
 * overrides the gate's interactivity decision.
 */
```

### `packages/codegen/src/run-codegen.ts::runCodegen`

```text
/**
 * Core codegen path: generate IR from grammar, write all output files, run the
 * renderable check, rebuild the native binding, and write the manifest. Returns
 * the assembled `NodeMap` so the caller (the cli `gen` orchestrator) can thread
 * it into the tools-side post-generate validation passes (parity fixtures,
 * round-trip probes) — this function no longer runs validation itself, which is
 * what severs the `codegen → tools` dependency.
 *
 * Preconditions (checked by caller or CLI):
 *  - `opts.outputDir` must be set (throws otherwise)
 *  - `opts.all` or `opts.nodes` must be set (throws otherwise)
 *
 * Throws an `Error` (rather than calling `process.exit`) for missing required
 * options, so programmatic callers can handle them. The CLI layer converts
 * these throws to `console.error` + `process.exit(1)`.
 */
```

```text
// ---------------------------------------------------------------------------
// Core codegen function
// ---------------------------------------------------------------------------
```

#### body

```text
// Codegen IS the writer of the per-grammar manifest. Internal validator runs
// invoked from inside this function (e.g. extractParityFixtures uses
// validateReadRenderParse to extract parity fixtures BEFORE the manifest is
// rewritten) would otherwise verify the manifest mid-write — checking the
// codegen process against its own incomplete output, which is meaningless.
// Set the env so `loadLanguageForGrammar` skips verification for these
// internal calls. External callers (validator CLI, probe-validate, etc.) do
// not run this function and therefore do not inherit this env.
```

#### body

```text
// Grammar-diagnostics preflight gate. Blocking diagnostics (canProceed ===
// false) not covered by `allowDiagnostics` throw GrammarDiagnosticError in
// non-interactive mode, or prompt on a TTY. Known-debt diagnostics are
// currently non-blocking (canProceed: true), so this surfaces them without
// halting; --allow-diagnostic remains available for any future blocking code.
```

#### body

```text
// Surface slot-grouping diagnostics from the normalize phase. These are
// non-blocking propose-promotion suggestions; printing them here (after
// generate()) ensures they appear during `sittir gen --all` even when
// the preflight and generate() pipelines are separate.
```

#### body

```text
// Write source files
```

#### body

```text
// Write per-rule `.jinja` files to packages/<grammar>/templates/
// (feature 011). writeJinjaTemplates also deletes stale `.jinja` files
// whose rule kind is no longer in the grammar.
```

#### body

```text
// Static-seam-resolution residue report: how many template boundaries
// the SEQ join resolved statically, how many runtime checks have a
// statically-knowable outcome (derivable — the static-resolution
// candidate pool), and how many genuinely vary per instance (the true
// residue the spec ratchets on). The full per-boundary record list is
// persisted beside the other generated grammar artifacts so a ratchet
// (and a reviewer) can see WHICH sites changed, not just the counts.
```

#### body

```text
// --- grammar-owned Rust render-module emission --- When `--all` is set for
// a supported grammar, also emit hash.rs / hash.ts so the native backend
// and the TS backend can detect template-bundle drift at runtime.
// The hash is computed over the same `.jinja` bodies that were just written
// above — this keeps the TS-side and Rust-side derivations in lockstep.
```

#### body

```text
// Copy the per-kind `.jinja` files into the grammar crate's templates/
// directory so askama's build-time `#[template(path =...)]` can
// resolve them. Stale files (no longer in the generated copy plan) are
// removed so regenerations don't accumulate dead templates.
```

#### body

```text
// Write per-grammar kind_ids.rs (Phase B: KindID runtime migration).
// This file exports one pub const per kind matching the TS-side TSKindId enum.
```

#### body

```text
// Rebuild the corresponding N-API binding so the native render path
// picks up the new templates. Askama compiles templates at the
// crate's build time via proc macro; without a rebuild, native
// baseline collection silently falls back to TS render with the
// previous templates baked in. Opt out with --no-build-native.
```

#### body

```text
// Dev/gate loop can build the napi crate in DEBUG via --native-debug.
// The validate gate only needs a CORRECT .node (AST-match), not an optimized
// one — and the debug profile enables incremental compilation (the release
// profile has `incremental = false`), so a codegen edit → regen recompiles
// only the changed crate + relinks instead of a full from-scratch optimized
// build. The default local build is `build:gate` (optimized, no LTO, so
// validation's deep reads keep optimized stack frames); `build` (`--release`,
// fat LTO) is for CI and production artifacts.
// Explicit opt-in only (--native-debug, not an env var): build-profile
// choice affects the shared, historically-compared validate:native
// numbers, so it must be visible in the invocation, never inherited
// from ambient shell state.
```

#### body

```text
// Workspace-wide compile check — codegen changes in render-module.ts
// affect all three grammars' emitted node.rs. Without a check
// across the whole workspace, breakage in non-targeted grammars
// (e.g. python or typescript) would silently persist until the next
// per-grammar regen. cargo check is incremental: a no-op for the
// crate just rebuilt by napi, and only compiles other crates whose
// source changed since their last build.
//
// Skippable via --no-workspace-check: a multi-grammar driver
// (`regen:all`) runs the check once on the LAST grammar it builds
// instead of once per grammar — the final check still covers the
// whole workspace, the earlier ones were redundant.
```

#### body

```text
// Write node model (the single on-disk metadata source, factory metadata
// included).
```

#### body

```text
// Write suggested overrides log next to grammar.sittir.ts at the
// package root. This is a documentation file — not runnable. `undefined`
// means the emitter has nothing to suggest (emission disabled or empty
// result) — skip the write, and remove any stale file left by a prior
// run so re-enabling the emitter later naturally recreates it.
```

#### body

```text
// Write tests
```

#### body

```text
// Write vitest config
```

#### body

```text
// --- Renderability check: every named kind in node-types.json must be
// reachable by the render dispatch (supertype, leaf, or rule).
// Uses the NodeMap directly for a structural truth check.
```

#### body

```text
// Collected diagnostic: kinds whose CHOICE slot has no grammar field name.
// A naked choice falls back to an unresolvable `content` slot; the author must
// give it an explicit `field('<name>', ...)` in `packages/<lang>/grammar.sittir.ts`.
```

#### body

```text
// Warning-only: these are typically anonymous / alias-target kinds that
// never get rendered as top-level nodes (e.g. `empty_statement`,
// `doc_comment`). If user code DOES call render() on them, it will
// throw — but that's a real consumer bug, not a codegen failure.
```

#### body

```text
// Record the generation in the grammar's local manifest after all bulk writes complete
// and before any validation runs. Always happens regardless of --roundtrip,
// because the manifest needs to track the current on-disk state for any
// downstream validator (this function's roundtrip probes OR the external
// validator CLI). Nothing is written after validation runs.
```

#### body

```text
// Post-regen emit diff: show what THIS run changed in the generated output,
// grouped by emitter, working tree vs HEAD. Convenience only — skipped under
// --no-emit-diff and silently when git is unavailable. Printed here (right
// after the manifest write, before validation) so it reflects the same on-disk
// state the manifest just captured.
```

#### body

```text
// Return the assembled NodeMap so the cli orchestrator can thread it into the
// tools-side post-generate validation passes (parity fixtures, round-trip
// probes) — validation no longer runs inside codegen.
```

### `packages/codegen/src/run-codegen.ts::runFullRegen`

```text
/**
 * The `--all` auto-chain: transpile overrides → tree-sitter generate →
 * compile-parser → runCodegen (which writes all artifacts) → optional native
 * rebuild.
 *
 * Mirror the exact ordering from the old `mainCli` --all path.
 *
 * The `opts.skipTsChain` flag (or pre-set `opts.transpile`/`opts.tsGenerate`
 * flags) suppresses the chain prefix, deferring to whatever state is already
 * on disk — same semantics as the old `--skip-ts-chain` / standalone flags.
 */
```

```text
// ---------------------------------------------------------------------------
// Full regen (--all chain: transpile → ts-generate → compile-parser → runCodegen
// → native rebuild)
// ---------------------------------------------------------------------------
```

#### body

```text
// Set BEFORE any generate/validate work (mirrors the top-level set in cli.ts).
```

#### body

```text
// Auto-chain: with --all, by default run transpile + tree-sitter generate
// + compile-parser BEFORE sittir codegen. This produces fresh
// .sittir/grammar.js, .sittir/src/{grammar,node-types}.json, AND a
// fresh .sittir/parser.wasm — sittir codegen then reads those to emit
// packages/<grammar>/src/*. Opt out with --skip-ts-chain if you only
// want the sittir codegen phase (e.g., rapid iteration when the upstream
// grammar hasn't changed).
//
// parser.wasm MUST be rebuilt alongside grammar.js / node-types.json —
// otherwise validators that consult the override parser (via
// loadLanguageForGrammar) see a stale parser that doesn't know about
// recent `field(...)` / `variant(...)` additions, producing silent
// AST mismatches in round-trip tests.
```

#### body

```text
// Run the core codegen (generate → write all files → renderable → manifest
// → emit-diff → native rebuild (if applicable)). The native rebuild lives
// inside runCodegen (within the shouldEmitRustRender block) so it runs BEFORE
// manifest write — matching the original ordering from mainCli where cargo
// build preceded writeManifestForGrammar. Returns the NodeMap for the
// orchestrator's post-generate validation.
```

It takes the grammar's source fingerprint (`sourceFingerprint`) before the transpile step reads anything, and the generation is recorded against it.

### `packages/codegen/src/run-codegen.ts::withInternalCodegenRun`

```text
Sets `SITTIR_INTERNAL_CODEGEN_RUN=1` for the duration of `fn`, restoring (or
deleting) the prior value in `finally` — reentrant, so a call nested inside
another (`runFullRegen` calling `runCodegen`) restores the outer call's
value rather than clearing the flag out from under it.
```

### `packages/codegen/src/run-codegen.ts::refuseUnlessAllowed`

Prints a batch of blocking diagnostics raised after compilation (dropped tokens, slots read through a hidden helper) and throws a `GrammarDiagnosticError` for those whose code `allowDiagnostics` does not list. An empty batch prints nothing.

### `packages/codegen/src/run-codegen.ts::runNativeBuild`

Builds a grammar's N-API binding from its generated sources: clears the grammar's napi typedef directories (`clearNapiTypedefs`), runs the crate's `build:gate` script (`build:debug` under `nativeDebug`), then, unless `workspaceCheck` is false, the workspace check (`runWorkspaceCheck`). Throws on either failure. `runCodegenInternal` calls it after writing the render module, and `runNativeOnly` without generating.

### `packages/codegen/src/run-codegen.ts::runNativeOnly`

The second half of a multi-grammar regeneration (`gen --native-only`): every grammar is already generated, so only the binding is built (`runNativeBuild`), and the generation is then recorded (`writeManifestForGrammar`), since the build rewrites the grammar's `native/index.d.ts`, a generated file. It records against the generation on record (`recordedGeneration`, read before the build), not the source as it is now, through `recordNativeBuild`, which refuses when a generated file changed since that generation; it refuses to build at all when no generation is on record. A failed build records nothing.

### `packages/codegen/src/run-codegen.ts::runCodegenInternal`

```text
Writes every TS-side derived artifact (grammar/engine/types/factories/wrap/
consts/index, render-bodies.json, seam-census.json, `node-model.json5`,
`node-model-portable.json5` for a grammar that ships a `bindings.scm` (removed
for one that does not),
`nodes.test.ts`, `vitest.config.ts`) BEFORE the Rust render module block
that triggers the native N-API build and `cargo check --workspace` — both
of which `throw` on failure and abort the rest of the function. Writing the
TS-side set first means a native-build failure still leaves a complete,
internally-consistent regen of everything that doesn't depend on the
native toolchain, rather than a partial one where some derived files are
fresh and others are stuck at the previous run's content.
`writeManifestForGrammar` stays the last write in the function regardless —
on a thrown native-build error it's simply never reached, leaving the prior
run's manifest in place rather than one that claims a native build that
didn't happen.
```

The source fingerprint it records against (`sourceFingerprint`) defaults to the one taken as it starts; `runFullRegen` passes the one it took before transpiling.

### `packages/codegen/src/polymorph-variant.ts::PolymorphVariantDescriptor`

```text
/**
 * (source-homonym resolution, decision 6 outcome revision — renamed, not
 * removed.) This field is the descriptor's OWN discriminated-union tag
 * (structurally identical in role to `rule.type`), not the authorship/
 * provenance homonym decision 6 targets: its two values name which of the
 * two shapes below is present. It drives live variant dispatch —
 * `packages/tools/src/validate/common.ts`'s `inferOverrideHelperVariant` /
 * `inferPolymorphVariant` (`switch (desc.definedBy)`) and
 * `read-render-parse.ts`'s `if (desc.definedBy !== 'override') continue` —
 * and the JSON serialized into node-model.json5 is this union's wire
 * format, so there is no compile-time narrowing once round-tripped.
 * Renamed from `source` → `definedBy` (decision 7 small cleanup b) so the
 * stem no longer collides with the provenance vocabulary.
 */
```

`'enrich'` when every arm of the descriptor's kind came from enrich's
automatic variant stamping, with no `variant()` override touching any of
them; `'override'` otherwise. `factory-map.ts`'s `collectVariantAdoptedBranches`
computes it by ANDing every one of the kind's `VariantChild.definedBy`
values.

```text
/**
 * Descriptor telling validators how to stamp `$variant` on a derived
 * polymorph config when the caller didn't supply it (read-derived
 * shapes, `.from()` Loose wrappers). Serialized into node-model.json5's
 * `polymorphVariants` section; consumed by `nodeToConfig` via
 * `validate/common.ts`.
 *
 * Lives in codegen — not `@sittir/types` — because the descriptor is
 * codegen/validator-internal. Consumers of `@sittir/types` should never
 * see it.
 */
```

### `packages/codegen/src/run-codegen.ts::CodegenOptions`

```text
/**
 * The library-facing option shape for both `runCodegen` and `runFullRegen`.
 * Generalizes the old `CodegenConfig` + `CliArgs` from cli.ts.
 */
```

### `packages/codegen/src/run-codegen.ts::grammar`

```text
/** Grammar name (rust, typescript, python). */
```

### `packages/codegen/src/run-codegen.ts::outputDir`

```text
/** Output directory for generated TS files (e.g. packages/rust/src). */
```

### `packages/codegen/src/run-codegen.ts::all`

```text
/** Generate full native render-module artifacts (equivalent to --all). */
```

### `packages/codegen/src/run-codegen.ts::testsDir`

```text
/** Output directory for test files (default: ../tests relative to outputDir). */
```

### `packages/codegen/src/run-codegen.ts::compileParsers`

The regen's wasm step: sittir's `parser.wasm` from the sources `generate` just wrote, then the upstream judge (`ensureUpstreamWasm`), which is rebuilt only when the upstream grammar changed.

### `packages/codegen/src/run-codegen.ts::compileParser`

```text
/** Compile override grammar to .sittir/parser.wasm (standalone step). */
```

### `packages/codegen/src/run-codegen.ts::transpile`

```text
/** Transpile grammar.sittir.ts to .sittir/grammar.js (standalone step). */
```

### `packages/codegen/src/run-codegen.ts::tsGenerate`

```text
/** Run 'tree-sitter generate' in .sittir/ (standalone step). */
```

### `packages/codegen/src/run-codegen.ts::skipTsChain`

```text
/** Skip the auto transpile + tree-sitter generate chain that --all normally runs. */
```

### `packages/codegen/src/run-codegen.ts::buildNative`

```text
/**
	 * Whether to rebuild the N-API binding after native emit (default: true).
	 * Set to `false` to skip cargo rebuild (--no-build-native).
	 */
```

### `packages/codegen/src/run-codegen.ts::workspaceCheck`

```text
/**
	 * Whether to run `cargo check --workspace` after the native rebuild
	 * (default: true). Set to `false` (--no-workspace-check) in multi-grammar
	 * drivers for all but the LAST grammar — the final check covers the whole
	 * workspace, making the earlier per-grammar checks redundant.
	 */
```

### `packages/codegen/src/run-codegen.ts::noEmitDiff`

```text
/** Suppress the post-regen emit-diff report (--no-emit-diff). */
```

### `packages/codegen/src/run-codegen.ts::CodegenOptions::allowDiagnostics`

```text
/** List of diagnostic messages to allow (passed from CLI allowlist). */
```

### `packages/codegen/src/oxfmt-config.ts::OXFMT_EFFECTIVE_CONFIG`

```text
/**
 * The effective config for formatting a single `.ts` file's content via
 * oxfmt's programmatic `format()` API. That API does not auto-discover
 * `.editorconfig` the way oxfmt's CLI does, so `.editorconfig`'s
 * `indent_style = tab` rule for `.ts` files (repo-wide, `root = true`,
 * unambiguous) is merged in by hand here.
 */
```

### `packages/codegen/src/oxfmt-config.ts::module`

```text
/**
 * Canonical oxfmt formatting settings — single source of truth for both the
 * repo-root `oxfmt.config.ts` (consumed by `pnpm run format` / oxfmt's CLI)
 * and `writeFile()`'s in-pipeline formatting of generated `.ts` output
 * (`run-codegen.ts`).
 *
 * Lives inside `packages/codegen/src` — not the repo root — so it ships
 * with the package's own `dist` output and resolves correctly for real
 * installed/published consumers. A repo-root-relative import from a
 * package's `src/` reaches outside that package's `tsconfig.build.json`
 * `rootDir`, and Node can't resolve it once only `dist` is packaged.
 */
```

### `packages/codegen/src/oxfmt-config.ts::OXFMT_CONFIG::ignorePatterns`

#### body

```text
// Ad-hoc probes and debug scripts — see scratch/README.md. Nothing
// there gates a commit, so the formatter has no business rewriting it.
```

#### body

```text
// Producer-owned serialization: collect-baseline.ts emits a strict
// 4-space-indent contract — a formatter pass here breaks refresh diffs.
```

### `packages/codegen/src/run-codegen.ts::module`

```text
/**
 * Codegen library surface — programmatic entry points for running the codegen
 * pipeline without going through the CLI argument parser.
 *
 * `runCodegen`    — core path: generate IR → write all output files → renderable
 *                   check → manifest write → optional emit-diff → optional roundtrip.
 * `runFullRegen`  — `--all` chain: transpile → tree-sitter generate →
 *                   compile-parser → runCodegen → optional native rebuild.
 *
 * Error handling: instead of calling `process.exit()` (as the CLI does for
 * missing arguments), these functions throw `Error` with the same messages.
 * The CLI caller catches and converts to `process.exit(1)`.
 */
```

### `packages/codegen/src/run-codegen.ts::PreflightOutcome`

The allow set a preflight ends with, and the compilation that passed the gate with it (absent on the injected test seam).

### `packages/codegen/src/run-codegen.ts::GatedCompilation`

`gatedCompilation`'s result: every record the gate saw, the blocked ones, and the compilation when it passed.

### `packages/codegen/src/run-codegen.ts::gatedCompilation`

One gated compile for the preflight, with the generated top layer's fixpoint checked (`compiler/compile.ts::compileGrammar`'s `checkGeneratedLayers`), so every regeneration checks the layer it compiles: the compilation when it passes, or the blocked records and every record the gate saw when it throws `GrammarDiagnosticError`. Writes `grammar-diagnostics.json` into the package's `.sittir/` either way.

### `packages/codegen/src/run-codegen.ts::writePortableTyped`

Writes the typed portable module and its tsconfig into a `.sittir` directory, the grammar map into the package's `src`, and the map's fit assertion to `PORTABLE_FITS_TEST`. When the source is undefined it removes all four files instead.

### `packages/codegen/src/run-codegen.ts::portableBuildTypeDiagnostics`

Type-checks a grammar's written portable build module with tsrs, through its own tsconfig in `.sittir` (`PORTABLE_BUILD_TSCONFIG`, which includes only the module), and returns one `portable-emit-type` warning per error in the module, by line. Errors in the files it imports are left to the workspace type-check. Generation writes these rows beside the emitter's own into `grammar-diagnostics.json`, after the module is on disk.

### `packages/codegen/src/run-codegen.ts::PORTABLE_BUILD_TSCONFIG`

The tsconfig in a grammar's `.sittir` directory that type-checks only its portable build module (`portableBuildTypeDiagnostics`). Generation writes it and removes it when the grammar emits no build module.

### `packages/codegen/src/index.ts::module`

```text
/**
 * @sittir/codegen — public surface.
 *
 * The five-phase pipeline (evaluate → link → normalize → assemble → emit)
 * is exposed as `generate`.
 */
```

### `packages/codegen/src/grammars.ts::module`

The grammar registry. The set of grammars is discovered from disk — every `packages/<name>/` holding a `grammar.sittir.ts` is a grammar — so adding a grammar package is the whole registration; no list of grammar names exists anywhere else. Package, crate and upstream locations are derived from the name here and nowhere else.

### `packages/codegen/src/grammars.ts::BASE_ENTRY`

The per-package file that names the upstream grammar (`base.ts`). It is the
one place a grammar's upstream package is written down: `grammar.sittir.ts`
imports the base from it, and the shape emitter reads its `import raw from
'<upstream grammar.js>'` line to find the matching `src/grammar.json`, so a
grammar's runtime base and its type-level shape cannot name different sources.
`base.ts` is loaded by Node type stripping (through tree-sitter's grammar
run), so it holds only erasable syntax. It is a source input of the
generated manifest (`grammarSourceInputs`).

### `packages/codegen/src/grammars.ts::GRAMMAR_TSCONFIG`

Each grammar package's type-check config for its entry. It extends the root config of the same name, which turns on `erasableSyntaxOnly`, and includes only the entry, so the check covers exactly the files tree-sitter loads through Node's type stripping. The root config also turns `noUncheckedIndexedAccess` off: `$` is a proxy that answers every rule name, and some names exist only through `$` itself (alias targets and supertypes the config mints), so the DSL symbol types carry a string index fallback that the flag would type `| undefined`.

### `packages/codegen/src/grammars.ts::GRAMMAR_TYPECHECK_SCRIPT`

The package script that type-checks the entry with `GRAMMAR_TSCONFIG`. It stays out of `type-check`, because a grammar may carry errors up to its recorded ceiling.

### `packages/codegen/src/grammars.ts::GRAMMAR_TYPECHECK_CEILING`

Each grammar package's type-check ceiling: a file-to-maximum map in the same shape as `examples/generated-typecheck-ceiling.json`. An entry is a count, or a `{ max, issue }` pair for errors a tracking issue owns. The grammar type-check ratchet fails above a ceiling; a count below it lowers the ceiling in the same change.

### `packages/codegen/src/grammars.ts::grammarPackages`

Every grammar package under `packages/`, sorted by name, each resolved by `grammarPackage`. Cached for the process: packages are not created mid-run.

### `packages/codegen/src/grammars.ts::allGrammars`

Every grammar on disk. The set a user-supplied grammar name is checked against (CLI `--grammar` choices, `isGrammar`, `assertGrammar`), and the set `regen:all` regenerates: a validator that loads any grammar first checks its generated output against its sources (`assertGeneratedManifestsClean`), so a codegen change stales every grammar, stable or not.

### `packages/codegen/src/grammars.ts::stableGrammars`

The grammars whose `package.json` sets `"sittir": { "stable": true }` — the default set wherever a command runs "every grammar": `validate counts`, censuses, benches, baseline ratchets and the per-grammar test sweeps. A newly bootstrapped grammar is generatable and validatable by name but stays out of the default gates until it is marked stable.

### `packages/codegen/src/grammars.ts::isStableGrammar`

Whether a grammar package on disk is marked stable (`stableGrammars`). A name with no package is not stable.

### `packages/codegen/src/grammars.ts::upstreamPackage`

The dependency name a grammar package declares for its upstream tree-sitter grammar: `tree-sitter-<name>`. A grammar whose upstream publishes under another name (or not on npm) declares it under this name with an `npm:` alias or a git spec.

### `packages/codegen/src/grammars.ts::UPSTREAM_WASM`

The upstream judge's file name in a grammar's `.sittir` directory, shared by the regen that writes it and the validators that read it.


### `packages/codegen/src/grammars.ts::UPSTREAM_GENERATION_CONFLICTS`

The conflict pairs an upstream grammar needs declared for tree-sitter to generate it at all, by grammar name. The upstream judge's staged grammar adds them to the unmodified upstream rules; the grammar sittir builds does not declare them, because it resolves the construct differently. Typescript lists the two its `using` syntax needs under the pinned javascript.
### `packages/codegen/src/grammars.ts::grammarRequire`

`packageRequire` for the grammar's own package directory.

### `packages/codegen/src/grammars.ts::packageRequire`

A `require` rooted at a grammar package, so the upstream grammar resolves through the grammar package's own dependencies rather than through whatever happens to be hoisted next to codegen.

### `packages/codegen/src/grammars.ts::grammarPackage`

The one resolver of a grammar package: its name, its directory (`packages/<name>` unless given), its `stable`
flag from `package.json`'s `sittir.stable` (false when the package has no manifest), and its declared
`sittir.displayName`, which `grammarDisplayName` prefers over the name's casing. Every path into a package —
the entry, `.sittir/`, the parser tables, node types, grammar.json, the upstream `require` — derives from the
package's `dir`, so a package outside the repo (a bootstrap in a temp directory) runs the same pipeline.

### `packages/codegen/src/grammars.ts::sittirDirOf`

A grammar package's `.sittir/` directory: the transpiled grammar, tree-sitter's output and the persisted
diagnostics.

### `packages/codegen/src/grammars.ts::GRAMMAR_ENTRY`

The file name of a package's authored layer, layer 1, and the marker that makes a directory under `packages/` a grammar package (`grammarPackages`).

### `packages/codegen/src/grammars.ts::BINDINGS_MODULE`

The file name of a package's generated layer, beside its `grammar.sittir.ts`. `bindings-inventory --write` writes it from `bindings.scm` and the vocabulary (`bindings/module.ts::printBindingsModule`); where it exists it is the package's top layer.

### `packages/codegen/src/grammars.ts::GRAMMAR_LAYERS`

The layers a package's grammar is evaluated at: `sittir`, the authored layer 1, and `top`, the layer tree-sitter and codegen build from. Each names one file (`layerPath`), so choosing a layer is choosing the file to import; nothing in the environment changes what a file evaluates to.

### `packages/codegen/src/grammars.ts::GrammarLayer`

One of `GRAMMAR_LAYERS`.

### `packages/codegen/src/grammars.ts::topLayerPath`

A package's top layer: its generated `grammar.bindings.ts` where it commits one, and its `grammar.sittir.ts` otherwise. `.sittir/grammar.js` re-exports it (`transpile/transpile-overrides.ts::transpileOverrides`), and codegen evaluates it unless the caller asks for layer 1.

### `packages/codegen/src/grammars.ts::layerPath`

The file of one of a package's layers: `grammar.sittir.ts` for `sittir`, `topLayerPath` for `top`. Layer 1 imports nothing above it, so evaluating it never loads the generated layer: a stale or broken generated layer cannot stop the inventory that regenerates it from layer 1.

### `packages/codegen/src/grammars.ts::nativeBindingDir`

Where a grammar's native binding is built and loaded from: `packages/<name>/native`, inside the grammar package, because that package is what ships the binaries. It holds the napi loader (`NATIVE_LOADER`), its typings (`NATIVE_TYPINGS`) and one `<nativeBinaryName>.<platform suffix>.node` per built target. The crate (`nativeCrateDir`) holds only Rust sources and the private manifest napi reads its settings from. `nativeBindingRelDir` is the same path relative to the repo root, for messages and manifests. Every reader of the binding — the build script, the emitted `backend.ts`, the generated-file manifest, the freshness and staleness checks, the pack check — takes the location from here.

### `packages/codegen/src/grammars.ts::NATIVE_LOADER`

The loader's file name. It is CommonJS (`.cjs`) because the grammar package is an ES module package and napi's loader is written with `require`; `backend.ts` loads it through `createRequire`.

### `packages/codegen/src/grammars.ts::NATIVE_TARGETS`

The targets a release ships a binary for. One list feeds the crate manifest's `napi.targets` and the release pack check, so a target cannot be declared in one and forgotten in the other.

### `packages/codegen/src/grammars.ts::sourceAliases`

Vite/vitest aliases mapping each workspace package's `exports` entries (`@sittir/<pkg>` and `@sittir/<pkg>/<subpath>`) to the matching `src/` file, derived by rewriting the `import` target's `./dist/…js` to `src/…ts`. Entries whose source file does not exist are dropped. Sorted longest-first because a string alias also matches `find + '/'` prefixes.

### `packages/codegen/src/grammars.ts::grammarTypePrefix`

The prefix generated TypeScript type names take from a grammar's name: its first letter capitalized (`rust` → `Rust`, `typescript` → `Typescript`), as in `RustNode`, `RustAPI` and the upstream tree-sitter config's `camelcase`. Unlike `grammarDisplayName` it reads no manifest, so every type name stays stable whatever display name a package declares.

### `packages/codegen/src/grammars.ts::languageApiName`

The name of a grammar's language API type, `<Prefix>API` (`RustAPI`, `TypescriptAPI`), from the same type prefix as the grammar's node union (`RustNode`). The engine and index emitters declare and export it under this name; bootstrap's `LanguageApis` entry imports it by the same name.

### `packages/codegen/src/grammars.ts::grammarDisplayName`

The grammar's display name, used where a generated artifact names the grammar in a type or prose (the native crate's `<Name>Grammar`): the package's declared `sittir.displayName` (`typescript` → `TypeScript`), else PascalCase derived from the name (`scm` → `Scm`, `my_lang` → `MyLang`). A package that does not exist yet, as during bootstrap, takes the derived form.

### `packages/codegen/src/grammars.ts::grammarNodeTypeName`

The name of a grammar's node union, `<Prefix>Node` (`RustNode`, `TypescriptNode`). The types emitter declares it, the engine emitter types the language API's `node` with it, and the portable surface types each guard's node by it, all through this one name.

### `packages/codegen/src/grammars.ts::PORTABLE_TABLE_FILE`

Where a grammar package keeps its portable build table, beside the generated build module: `portable/table.ts`. The build hook's loader, the tools' delimiter spellings and the grammar-internals module list read the table there.

### `packages/codegen/src/grammars.ts::parserNameOf`

The name tree-sitter generates a grammar's parser under, which names its C entry point and can differ from the package name. It is the `name` in the package's generated `grammar.json`. Before one exists it is the `name` in the upstream `grammar.json` at the path of the package's `tree-sitter.json` entry, because that config can spell the name differently (C#'s says `c-sharp`, its grammar `c_sharp`). An upstream with no `grammar.json` gives the entry's name, and a package with no upstream config gives the package name. A name pinned only by the wire layer is not visible until the first generate.

### `packages/codegen/src/grammars.ts::grammarNameAt`

The `name` of the `grammar.json` at a path.

### `packages/codegen/src/grammars.ts::upstreamDirOf`

The real directory of the upstream package a grammar package depends on, found by walking `node_modules` up from the package. It does not use `require.resolve`, because that also searches `NODE_PATH`, and pnpm's bin shims put every hoisted package there, so a package with no upstream dependency would read another grammar's.

### `packages/codegen/src/grammars.ts::GRAMMAR_SHAPE_EMIT_SCRIPT`

The script that writes a grammar's shape and upstream declaration, relative to the repository root. It takes grammar names as arguments (`shapePackages`).

### `packages/codegen/src/grammars.ts::PORTABLE_FITS_TEST`

The generated type test asserting that a grammar's portable map fits the vocabulary (`V.Assert<V.Fits<Map>>`), relative to the grammar package. It is one of the portable type tests (`PORTABLE_TYPE_TESTS`), so the package type-check leaves it out: a grammar whose map still has misfits type-checks, and the misfit ratchet counts them instead (`portableMisfits`). The conformance mirror checks it with the other portable type tests.

### `packages/codegen/src/corpus.ts::CORPUS_ROOT`

`packages/codegen/fixtures/`. Each grammar owns `<grammar>/upstream/` (the
upstream `test/corpus/*.txt` files, verbatim, plus `SOURCE.json`) and
`<grammar>/local.txt` (entries sittir authored, in the same format). Nothing
under `upstream/` is edited by hand; a fix to an upstream entry is a
`local.txt` entry or a refetch. The reader lives in codegen because the
join-seams derivation reads corpus sources as witnesses; the validators and
the fetch tool import it from `@sittir/codegen/corpus`.

### `packages/codegen/src/corpus.ts::parseCorpus`

Splits a tree-sitter test corpus file into entries exactly as the
`tree-sitter test` harness (cli/src/test.rs) does, so the validators see the
bytes the parser was tested on:

- A header is a `===` line, the name line (plus attribute lines), and a
  closing `===` line. Only headers whose suffix (text after the `=` run)
  equals the first header's suffix count, and only dividers with that
  suffix split input from expected tree.
- When a body holds several matching `---` dividers, the one with the most
  hyphens splits it (the line ending doesn't count); on a tie, the last, as
  the harness's `max_by_key` returns the last of equal maxima.
- The input is the bytes from the header's end to the divider, minus one
  trailing `\n` (and a `\r` before it). A typical entry therefore reads as
  `"\n<source>\n"`; the leading newline stays, and a token that needs its
  line end (a shebang) keeps it.

Entries are dropped, not counted, when they carry `:error`, when their
expected tree holds `(ERROR` or `(MISSING` (intentional error tests), when
`:language(x)` names a grammar other than `grammar` (the validator loads a
single parser per grammar), or when the input is blank.

### `packages/codegen/src/corpus.ts::loadCorpusEntries`

A grammar's corpus: every `upstream/*.txt` under
`packages/codegen/fixtures/<grammar>/` in name order, then that directory's
`local.txt` (sittir-authored entries). A grammar with no entries throws,
naming `sittir tool fetch-corpus --grammar <grammar>`; an empty corpus
would otherwise report a passing 0/0 run.

### `packages/codegen/src/corpus.ts::CorpusEntry`

One corpus test: its header name and its input bytes as `parseCorpus`
cuts them (the expected tree is not kept).

### `packages/codegen/src/corpus.ts::corpusDir`

The directory that holds `grammar`'s corpus: its fetched upstream files (`upstreamCorpusDir`) and its sittir-authored entries (`localCorpusPath`), both derived from it. Generation reads no corpus for a grammar without one (`join-seams/index.ts::corpusSourcesOf`).

### `packages/codegen/src/generate.ts::compileForGeneration`

The compile whose result generation emits from: `compileGrammar`, after refusing stale grammar bindings for a package it reads them from (`bindings/module.ts::assertPackageBindingsFresh`). `generate` and `run-codegen.ts`'s gated compile both go through it, since the latter hands its compilation to the former. A caller of `compileGrammar` itself does not get the check, and `generate` trusts a compilation it is handed: freshness is checked where the compilation is made.

### `packages/codegen/src/generate.ts::generate`

```text
/**
 * Generate typed factory code using the new five-phase pipeline.
 *
 * evaluate(grammar.js) → link → normalize → assemble → adapter → emitters
 */
```

The compile-and-emit body runs inside a `try`/`finally` around the
`addUnnamedChoiceListener` registration: `removeUnnamedChoiceListener()` used
to run only on the success path, so a thrown diagnostic (or any other
mid-generate failure) left that closure registered in
`collect-slots.ts`'s `_extraUnnamedChoiceListeners` forever — a leak that
grows by one stale listener per failed `generate()` call in a long-lived
process (a watch daemon, a test run that retries).

The node model is serialized after the emitters' walk, not before it: the
site-preference resolution that walk runs (`collectSitePreferences`) stamps
each list's `resolvedDelimiterArm` on the model, and the serialized
`defaultDelimiter` must be that stamped arm, the default the options table
renders with, not the fallback an unstamped list reports.

The bindings are checked against the grammar's composed vocabulary before the
portable emit (`vocabularyDiagnostics`), so a claim on a path the vocabulary
does not declare stops the run before anything is built from it.

The build table's pick diagnostics pass the same gate. `portable-presence-unflagged` and `portable-preset-stepless` are errors (`REFUSED_PORTABLE_CODES`), so a route that seats a presence slot as a slot, or a claim whose preset takes no step, stops the run at gen, where no build would otherwise refuse it; every other pick diagnostic is a warning.

#### body

```text
// Diagnostics accumulator for the Assemble→Project gate, threaded into
// phase contexts so pipeline diagnostics flow here.
```

#### body

```text
// forward unnamed-choice-slot events to the DiagnosticSink in addition to the
// module-global accumulator (drainUnnamedChoiceSlots still works).
// addUnnamedChoiceListener does NOT replace the primary warner, so tests that
// install spies via setUnnamedChoiceWarner are unaffected.
```

#### body

```text
// Resolve grammar.js path
```

#### body

```text
// Use grammar.sittir.ts if it exists (grammar extension), else base grammar.js
```

#### body

```text
// Phase 1: Evaluate
```

#### body

```text
// Phase 2: Link — pass the include filter so derivation passes know
// whether to mutate the rule tree or only log to the sidecar. Also
// thread the pipeline's live `diagnostics` sink — without this,
// Link-phase diagnostics (e.g. `non-literal-separator`) land in a
// throwaway sink `link()` discards internally and never reach the
// surfacing code below.
```

#### body

```text
// Authoritative inline list from the compiled grammar.json (if present).
// `raw.inline` only contains what the overrides callback explicitly
// returns — base-grammar string items in `previous` are silently dropped
// by evaluate's normalize() pass (which only handles symbol-ref objects).
// Reading grammar.json directly gives us the full merged inline list that
// tree-sitter itself used when compiling the parser.
// Loaded BEFORE normalize so inlineRefs in computeSimplifiedRules can inline
// auto-synthesized helpers (e.g., _type_arguments_repeat1) that tree-sitter
// expands at parse time.
//TODO: Pull into evaluate() so the inline list is available to link() and normalize() without a separate read.
// Fail loudly on dangling inline names — tree-sitter warns about only
// the FIRST undefined inline rule per run and silently drops the rest.
```

#### body

```text
// Inline-DECISION set for the simplify pass: which grammar.inline kinds
// inlineRefs should substitute. The gate is "in grammar.inline AND
// modelType is NOT a supertype / keyword / token". Supertypes are typed
// unions referenced by name (inlining them explodes a clean union into its
// alternatives at a seq position → non-canonical choice-at-seq); keyword /
// token helpers are leaf lexemes that must stay as scalar slot refs. The
// remaining inline kinds — auto-synthesized group-lift helpers (`branch`)
// and the hidden structural helpers tree-sitter expands at parse time — ARE
// inlined so sittir's derivation matches the flat parser output.
//
// NOTE: this is a SEPARATE set from `inlineKinds` above, which the emitters
// use as the "skip emitting this inlined kind" list (emitters/shared.ts).
// Filtering that list would un-skip supertypes/keywords and emit phantom
// concrete kinds — so the decision set is kept distinct.
// TODO: Pull this into simplify() so that inlineKinds is available to the simplify pass without a separate read.
```

#### body

```text
// Phase 3: Normalize — build a NormalizeCtx carrying the inline-decision set
// and polymorph skip-set; pass it to normalizeGrammar so the simplify phase
// can read them off ctx (ctx threading).
```

#### body

```text
// tracePhaseRules('simplify', simplified.rules); — `simplified` doesn't exist yet;
// simplify() is still called inside assemble() below. Re-enable once the TODO
// below is implemented (simplify() hoisted out and called here directly).
//TODO: call simplify here and pass the simplified grammar to assemble() so the pipeline is evaluate → link → normalize → simplify → assemble → emitters. Currently simplify() is called inside assemble(). The pipeline should be refactored to call simplify() here and pass the simplified grammar to assemble().
```

#### body

```text
// Phase 4: Assemble — caller-owned ctx: built from `normalized` via the
// canonical factory, threading the pipeline's live DiagnosticSink.
```

#### body

```text
// Assemble→Project gate. Nothing emits `fail` yet, so the sink is empty
// and this never throws.
```

#### body

```text
// Surface accumulated compiler-phase warnings — e.g. the link-phase
// `non-literal-separator` warning — to the author. `fail` diagnostics
// already halted the pipeline via assertCompilation above.
//
// Deliberately scoped to `severity === 'warning'` AND `scope ===
// 'compiler'` — NOT "every non-`fail` diagnostic". Empirically (all 3
// real grammars), the sink already carries a pre-existing `info`-severity
// `unnamed-choice-slot` entry, forwarded into this SAME shared sink and
// already drained by its own `console.warn` path (`addUnnamedChoiceListener`
// below). Reprinting it here via a blanket `!== 'fail'` filter would
// duplicate that output on every real-grammar run — not silent, contrary
// to this diagnostic's design. (`content-collision` is a separate case:
// `warning`-severity, but it never reaches this sink at all — it lives in
// `simplify.ts`'s own `_slotGroupingDiagnostics` accumulator, drained
// independently into `GeneratedFiles.slotGroupingDiagnostics` below, so it
// isn't part of this filter's job to begin with.) `warning` + `scope:
// 'compiler'` is the exact vocabulary this task introduces; nothing else
// emits at that severity/scope pair today.
```

#### body

```text
// The root kind is the rule record's FIRST rule (tree-sitter convention,
// preserved through every phase); it types the engine root.
// Trivia kinds are used to type the `$trivia` positions in utils.ts.
```

#### body

```text
// Kinds evaluate synthesized on the sittir side only (provenance
// 'evaluate-synthesized') have no parser symbol — tree-sitter's execution
// never registers them. Warn-and-skip at emit time is correct.
```

#### body

```text
// Prune determined slots — a required singular slot with exactly one
// possible value leaves the slot record (no storage, node, wrap,
// accessor, or from() surface) and renders as template text. Runs
// BEFORE node-model emission (so the serialized fields match the wire)
// and before hydration — unresolved refs resolve by name here.
```

#### body

```text
// Phase 5a: Serialize the unhydrated NodeMap. `node-model.json5` is
// JSON-stringified, so it MUST run BEFORE `hydrateSlotRefs` wires the
// slot graph cyclically. Capture the result here; the rest of the emit
// phase reads the hydrated form.
```

#### body

```text
// Phase 5b: Hydrate slot refs in place. After this, every
// `slot.values[*].node` is a fully-resolved `AssembledNode` — emitters
// read `.kind` / `.modelType` directly without the per-call-site
// `isUnresolvedRef` fallback ternary. Throws on unresolvable refs.
```

#### body

```text
// Phase 5b½: Compute slot taxonomy (singleSlot vs multiSlot) on each
// branch/group node. Runs after hydration so parameterless-kind refs
// resolve through the hydrated slot graph.
```

#### body

```text
// Phase 5b¾: Compute SCC over the singular node-reference graph.
// Render-module's per-slot and supertype enum emitters consult
// `nodeMap.scc.sameSCC(variantKind, ownerKind)` to decide Box vs
// inline for each variant — Box only when the variant can reach the
// enum's owner kind through singular (non-Vec) references. Runs
// after slot-class computation since the SCC walks slot graphs.
```

#### body

```text
// Phase 5c: Emit — every emitter consumes the hydrated NodeMap directly.
// The ir-namespace keys are populated on each AssembledNode during
// assemble() (see resolveIrKeys), so emitters read node.irKey
// directly. No side-channel map plumbing, no NodeMap→Hydrated adapter.
```

#### body

```text
// Single-loop orchestrator: factory/from/wrap share ONE iteration
// over nodeMap.nodes; other emitters run their own internal loops
// via emitAll. See emitters/emit.ts for architecture.
//TODO: Only input should be the NodeMap and normalized.rules (for render emission); all other inputsgeneratedIdTables, inlineKinds, etc.) should be read off the NodeMap
```

#### body

```text
// The stamped `root` role types the engine's raw root and its wrapped surface.
```

#### body

```text
// drain slot-grouping diagnostics accumulated during the normalize phase
```

#### body

```text
// Clean up the unnamed-choice listener to avoid double-forwarding on
// subsequent generate() calls in long-lived processes.
```

### `packages/codegen/src/generate.ts::collectEvaluateSynthesizedKinds`

```text
/**
 * Collect kinds whose root rule body evaluate injected (render-only rules,
 * visible externals, the body-pattern-group fallback, synthetic rule
 * injection). Most have no parser symbol; a visible external does.
 *
 * @remarks
 * Each synthesized rule's name is in `raw.evaluateSynthesized`; the result is
 * that set limited to kinds with a catalog root. An emitter first looks the
 * kind up in the parser catalog and emits it when it is there; only a kind
 * missing from the parser catalog is classified by this set, the same
 * as inline-list kinds: warn and skip, never throw.
 *
 * @param raw - The evaluated grammar, which carries the rule catalog.
 * @returns A `ReadonlySet<string>` of synthesized kind names.
 */
```

### `packages/codegen/src/trace.ts::tracePhaseRules`

```text
/**
 * Emit the shape of each traced kind from a rules map after a pipeline
 * phase. Rules listed in `SITTIR_TRACE` that don't exist in the current
 * map are silently skipped — the same rule set won't necessarily exist
 * in every phase (Link may classify a kind into a synthetic type;
 * Normalize may inline single-use hidden rules, removing the entry).
 */
```

### `packages/codegen/src/trace.ts::traceAssembleNodes`

```text
/**
 * Emit NodeMap-level state (post-Assemble) for each traced kind. The
 * structure is different from raw rules — branches carry fields/children
 * derivations, polymorphs carry forms — so we format the essentials
 * rather than full JSON (which pulls in parent-map cycles).
 */
```

### `packages/codegen/src/generate.ts::is`

```text
/** is.ts — per-grammar kind guards (`is`). */
```

### `packages/codegen/src/generate.ts::kindIds`

```text
/** kind_ids.rs — per-grammar numeric KindId constants for the Rust render crate */
```

### `packages/codegen/src/generate.ts::nodeMap`

```text
/** The intermediate NodeMap — available for inspection */
```

### `packages/codegen/src/generate.ts::generatedIdTables`

```text
/** Generated ID tables (from parser.c) — exposed for CLI callers that need
	 *  to pass them to Rust-render emitters such as render-module emission. */
```

### `packages/codegen/src/generate.ts::renderModule`

```text
/** Grammar-owned Rust render-module outputs, when requested by the caller. */
```

### `packages/codegen/src/generate.ts::slotGroupingDiagnostics`

```text
/**
	 * Slot-grouping diagnostics accumulated during the normalize phase.
	 * Surfaced by runCodegen() via stderr so propose-promotion suggestions
	 * print during `sittir gen --all` without requiring a separate preflight run.
	 */
```

### `packages/codegen/src/generate.ts::strict`

```text
/**
	 * Emit runtime validation in leaf factories (regex check against
	 * the grammar's declared pattern). Default `false` — enum
	 * factories always validate, keywords have nothing to check, but
	 * leaf patterns can diverge from JS RegExp syntax (Unicode
	 * property escapes without the `u` flag, PCRE-only features) so
	 * opt-in avoids surprising the non-strict call sites.
	 */
```

### `packages/codegen/src/generate.ts::emitRenderModule`

```text
/** Emit grammar-owned Rust render-module artifacts in emit.ts. */
```

### `packages/codegen/src/generate.ts::module`

```text
/**
 * compiler/generate.ts — pipeline entry point.
 *
 * Pipeline: evaluate → link → normalize → assemble → emitters.
 */
```

```text
// exposed via GeneratedFiles
```

### `packages/codegen/src/trace.ts::module`

```text
/**
 * Permanent diagnostic trace logging for the compiler pipeline.
 *
 * Enable by setting `SITTIR_TRACE=<kind1>,<kind2>,...` in the environment.
 * Each listed kind is emitted as structured JSON after every pipeline
 * phase (Evaluate, Link, Normalize, Assemble), letting authors see exactly
 * where a rule changes shape — or fails to.
 *
 *   SITTIR_TRACE=import_statement,_import_list npx tsx cli.ts --grammar python --all
 *
 * Noise-free when unset: the env-var lookup is O(1) and returns early.
 */
```

### `packages/codegen/src/generate.ts::compileFromPackage`

The gated compile `generate` runs when the caller passes no compilation:
the package's own id tables, then `compileGrammar` on that package.

### `packages/codegen/src/generate.ts::GeneratedFiles::builderNamespaceFiles`

The generated builder namespace and builder module files, by path, for the grammar.

### `packages/codegen/src/generate.ts::GeneratedFiles::portableBuild`

The generated portable build module source, when the grammar emits one.

### `packages/codegen/src/generate.ts::GeneratedFiles::emitDiagnostics`

The diagnostics emit raised for the grammar: an accessor name that holds more than one value class, a disagreement between the bindings and the vocabulary, and the portable build's picks.

### `packages/codegen/src/generate.ts::GeneratedFiles::portableTyped`

The typed portable module for the grammar, or undefined when the grammar has no routes input.
